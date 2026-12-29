// 발행한 판이 있는 사이트: 기본 주소에는 마지막 판을, /beta/에는 지금 원고를 두고, v/에 지난 판을 넣는다.
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join as path } from 'node:path';
import { build } from '../build/index.js';
import { esc, join } from '../shared/text.js';
import { copyArchive, filesIn } from './archive.js';
import { applyNotices, copyPage, liveBeta, linkSince, noticeLinks, relink, rootIndex, sinceRelease, writeGone, writePages } from './assemble.js';
import { DETAIL, json, read } from './common.js';
import { linkCompare } from './compare.js';
import { atCommit, buildStable } from './publish.js';
import { setLanguage } from '../shared/i18n.js';

/** 베타를 out에 만든다. {good, from: 베타를 만든 커밋, current: 지금의 문서와 정정} */
async function buildBeta({ options, folder, latest, record, head, temp, out, noticesOnly, say }) {
  const { docs } = options, current = {};
  // 기본 주소에 있는 문서. 베타의 「정식 판 보기」가 가리킨다.
  const detail = json(path(folder, latest.dir, DETAIL));
  const stable = new Map([...Object.entries(detail.hidden ?? {}), ...Object.entries(detail.pages).map(([page, d]) => [d.md, page])]);
  // 정식 판에 그 번역 사이트가 없을 수 있다. 판을 낸 뒤에 처음 번역한 때다.
  const releasedIn = (prefix, page) => existsSync(path(folder, latest.dir, prefix, page, 'index.html'));
  const stage = { kind: 'beta', stable, releasedIn, betaUrl: '' };
  // 공지만 낼 때는 지금의 원고를 먼저 만들어, 정정과 철회와 사이트 주소를 얻는다.
  const notices = {};
  let from = head;
  if (noticesOnly) {
    await build({ ...options, out: path(temp, 'now'), quiet: true, stills: false, result: notices, stage });
    const live = await liveBeta(docs, notices.url);
    if (!live) say('공개된 사이트에서 마지막 베타를 읽지 못해, 마지막 판을 발행한 때의 것을 씁니다', true);
    from = live ?? record.beta ?? head;
  }
  const run = dir => build({ ...options, docs: dir, out, quiet: true, result: current, legacy: from !== head, stage: { ...stage, ref: from === head ? 'main' : from } });
  const good = from === head ? await run(docs) : await atCommit(docs, from, run);
  say(sinceRelease(docs, latest, from, detail, current.docs, out));
  if (noticesOnly && from !== head) {  // 지금의 정정과 철회만 가져온다
    // 사유 문서만 지금의 것으로 바꾼다. 다른 문서는 마지막 베타 그대로 둔다.
    const copied = new Set(), kept = new Map(current.docs.map(d => [d.md, d.page]));
    for (const c of notices.corrected) {
      const page = notices.pageOf(c.notice);
      if (current.docs.some(d => d.page === page && d.md !== c.notice)) continue;  // 다른 문서의 자리는 덮지 않는다
      for (const prefix of ['', ...Object.keys(notices.translated).map(l => `${l}/`)]) copyPage(path(temp, 'now'), out, prefix ? join(prefix, page) : page);
      copied.add(c.notice);
    }
    const pageOf = md => (copied.has(md) ? null : kept.get(md)) ?? notices.pageOf(md);
    Object.assign(current, { corrected: notices.corrected, pageOf, title: notices.title, docs: notices.docs, translated: notices.translated });
  }
  return { good, from, current };
}

/** 마지막 판의 사이트를 out에 만들고, 베타와 지난 판을 넣고, 지금의 정정과 철회를 덧붙인다. */
async function assemble({ options, folder, latest, record, beta, current }) {
  const { out } = options;
  current.repo = options.repo;
  const rebuilt = await buildStable(options, record, latest, out, { notices: current.corrected.length > 0 });
  setLanguage(rebuilt.result.language);  // 판본 목록과 색인은 기본 주소의 화면(마지막 판)의 언어로 쓴다
  cpSync(path(folder, latest.dir, DETAIL), path(out, DETAIL));
  for (const file of filesIn(path(folder, latest.dir)).filter(f => f.endsWith('_diff.json') || f.startsWith('_data/'))) {
    mkdirSync(dirname(path(out, file)), { recursive: true });
    cpSync(path(folder, latest.dir, file), path(out, file));
    // 고정본의 비교는 v/<판>/에서 본 주소이므로, 함께 쓰는 파일은 기본 주소에서 다시 잇는다.
    if (file.endsWith('_diff.json')) relink(path(out, file), join('v', latest.dir, dirname(file)), dirname(file));
  }
  linkCompare(out, record.editions.at(-2)?.dir, rebuilt.result.libs);
  cpSync(beta, path(out, 'beta'), { recursive: true, preserveTimestamps: true });
  for (const file of filesIn(path(out, 'beta')).filter(f => f.endsWith('index.html'))) {
    const at = path(out, 'beta', file), text = read(at);
    if (text.includes(' data-beta-link="')) writeFileSync(at, text.replace(/ data-beta-link="/, ` data-beta-link="${esc(current.url)}beta/`));
  }
  copyArchive(folder, out);
  const links = noticeLinks(out, record, current);
  writePages(out, record, rebuilt.result.shell, current, rebuilt.result.libs);
  for (const e of record.editions.slice(0, -1)) linkSince(path(out, 'v', e.dir), e.dir);
  writeGone(out, record, rebuilt.result.shell, current);
  const published = new Map(rebuilt.result.docs.map(d => [d.md, d.page]));
  applyNotices(out, current.corrected, latest.version, current, links, md => published.get(md) ?? null);
  rmSync(path(out, DETAIL));
  for (const e of record.editions) applyNotices(path(out, 'v', e.dir), current.corrected, e.version, current, links);
  rootIndex(out, latest, rebuilt.result.ownLlms);
  if (!rebuilt.result.llms) rmSync(path(out, 'llms.txt'), { force: true });
  return rebuilt;
}

/** 마지막 판(latest)과 베타로 사이트를 만든다. 베타에 잘못이 있으면 good이 false다. {good, from} */
export async function buildReleased({ options, folder, latest, record, head, noticesOnly, say }) {
  const temp = mkdtempSync(path(tmpdir(), 'rs-beta-'));
  try {
    const beta = path(temp, 'beta');
    const { good, from, current } = await buildBeta({ options, folder, latest, record, head, temp, out: beta, noticesOnly, say });
    if (noticesOnly) record.beta = from;
    const rebuilt = await assemble({ options, folder, latest, record, beta, current });
    // 옛 원고는 고칠 수 없으므로, 그때의 잘못으로 배포를 막지 않는다.
    if (!rebuilt.good) say(`${latest.version} 판의 원고에 지금 빌더가 알리는 잘못이 있습니다(배포는 계속합니다)`, true);
    return good;
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
