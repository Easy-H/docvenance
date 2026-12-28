// 판본: configure.yaml의 version(metadata의 CITATION.cff에 있으면 그것)으로 정식 판을 발행하고, 그 뒤의 수정은 /beta/에 둔다.
//
// - 판 번호가 없고 발행한 적도 없으면 판을 관리하지 않는 보통 사이트를 만든다.
// - 판 번호는 있는데 아직 발행하지 못했으면, 기본 주소에 작업본을 「베타」로 보인다. /beta/는 기본 주소로 안내만 한다.
// - 처음 쓰는 version이면 그 커밋의 사이트를 한 벌 만들어 <보관 폴더>/<판>/에 고정한다(<사이트>/v/<판>/).
// - 기본 주소는 마지막 판의 커밋을 지금 빌더로 다시 만든 것이고, /beta/는 지금 커밋이다.
// - 판끼리의 비교는 발행할 때 한 번만 만든다. 정정과 철회의 안내는 배포할 때마다 지금의 것을 덧붙인다.
//
// version.js 판 번호 · publish.js 발행 · compare.js 비교 · freeze.js 고정 · release.js 마지막 판과 베타 모으기(assemble.js)
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join as path, resolve } from 'node:path';
import { currentFeedback } from '../build/config.js';
import { build } from '../build/index.js';
import * as size from '../output/size.js';
import { git } from '../shared/gitlog.js';
import { esc, Problem } from '../shared/text.js';
import { copyArchive, filesIn, verify } from './archive.js';
import { place, writeStubs } from './assemble.js';
import { json, read, RECORD, write } from './common.js';
import { publishNew, publishTagged, reusable } from './publish.js';
import { buildReleased } from './release.js';
import { versionAt, versionNote } from './version.js';

export { versionAt, versionNote } from './version.js';

/** 판 번호는 있지만 아직 발행한 판이 없는 사이트. 기본 주소의 것이 베타다. */
async function buildUnpublished(options, folder, quiet) {
  const { out } = options, result = {};
  const good = await build({ ...options, quiet, result, stage: { kind: 'unpublished', betaUrl: '' } });
  // 베타 링크의 주소는 사이트 주소가 정해진 뒤에 안다.
  for (const file of filesIn(out).filter(f => f.endsWith('index.html'))) {
    const at = path(out, file), text = read(at);
    if (text.includes(' data-beta-link="')) writeFileSync(at, text.replace(/ data-beta-link="/, ` data-beta-link="${esc(result.url)}beta/`));
  }
  writeStubs(out, ['', ...Object.keys(result.translated).map(l => `${l}/`)].flatMap(prefix => result.docs.map(d => prefix ? path(prefix, d.page) : d.page)));
  copyArchive(folder, out);
  return good;
}

/** 배포할 사이트를 만든다. folder는 발행한 판과 기록을 두는 폴더다.
 *  local이면 태그를 보고 발행한 판부터 다시 만든다(미리 보기).
 *  publish가 false면 새 판을 내지 않는다(저장할 권한이 없다). noticesOnly면 베타를 마지막으로 성공한 커밋으로 만들고, 지금의 정정과 철회만 반영한다. */
export async function deploy({ archive, publish = true, noticesOnly = false, local = false, quiet = false, ...options }) {
  const docs = resolve(options.docs), out = resolve(options.out), folder = resolve(archive);
  // 지난 판의 커밋으로 다시 만드는 화면도 지금의 접수처를 쓴다.
  Object.assign(options, { docs, out, feedback: currentFeedback(docs, options.endpoint) });
  const head = git(docs, 'log', '-1', '--format=%H')?.toString().trim();
  if (!head) throw new Problem('판을 관리하려면 git 저장소여야 합니다');
  mkdirSync(folder, { recursive: true });
  if (!local) verify(folder);  // 판을 읽고 발행하기 전에 확인한다. 미리 보기의 폴더는 아래에서 다시 만들 수 있다.
  let record = { editions: [], ...json(path(folder, RECORD), {}) };
  const notes = [], say = (text, warning = false) => {
    notes.push(text);
    if (warning && process.env.GITHUB_ACTIONS) console.log(`::warning::${text}`);
    else if (!quiet || warning) console.log(text);
  };

  if (local && record.editions.length && !reusable(docs, record, head)) {
    rmSync(folder, { recursive: true, force: true });
    mkdirSync(folder, { recursive: true });
    record = { editions: [] };
  }
  if (local && !record.editions.length) await publishTagged(options, folder, record, say);

  const now = versionAt(docs, head);
  if (now.file && !now.off) say(versionNote(now));
  if (now.off) {
    // 직접 끈 것이 아니면, 설정을 옮기지 않았을 수 있어 경고한다.
    if (record.editions.length) say('판 번호가 없어 새 판을 내지 않습니다. 이미 낸 판은 그대로 둡니다', !now.file);
  } else if (!now.version && (record.editions.length || now.why)) say(`새 판의 발행을 보류합니다. ${now.why ?? ''}`, true);
  const reused = record.editions.find(e => e.version === now.version);
  if (reused && reused !== record.editions.at(-1)) say(`${now.version}은(는) 이미 발행한 번호입니다: v/${reused.dir}/`, true);


  if (!noticesOnly) {
    if (publish) record.scanned = await publishNew(options, folder, record, head, say) ?? undefined;
    else if (now.version && !reused) say(`${now.version} 판을 발행하지 않았습니다. 판을 저장하려면 배포 워크플로에 contents: write 권한이 있어야 합니다`, true);
  }
  const latest = record.editions.at(-1);
  let good;

  if (!latest && now.off) {  // 판을 관리하지 않는다
    good = await build({ ...options, quiet, sized: false });
    copyArchive(folder, out);
  } else if (!latest) {
    good = await buildUnpublished(options, folder, quiet);
  } else {
    good = await buildReleased({ options, folder, latest, record, head, noticesOnly, say });
  }
  place(out);
  if (latest && !quiet) console.log(`${latest.version} 판과 베타 → ${out}`);  // 베타를 임시 폴더에서 만들므로 여기서 알린다

  if (good && !noticesOnly) record.beta = head;
  if (latest) {
    const text = JSON.stringify(record, null, 1) + '\n';
    if (publish) writeFileSync(path(folder, RECORD), text);
    write(path(out, 'v', RECORD), text);  // 다음에 공지만 낼 때 마지막 베타를 여기서 읽는다
  }
  const problems = [];
  size.report(out, true, { notice: t => say(t, true), warn: t => problems.push(t), say: quiet ? () => {} : t => console.log(t) });
  for (const p of problems) {
    console.error('경고:', p);
    if (process.env.GITHUB_ACTIONS) console.log(`::error::${p}`);
  }
  if (process.env.GITHUB_STEP_SUMMARY && notes.length) writeFileSync(process.env.GITHUB_STEP_SUMMARY, `## 판본\n\n${notes.map(n => `- ${esc(n)}`).join('\n')}\n\n`, { flag: 'a' });
  return good && !problems.length;
}
