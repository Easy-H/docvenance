// 문서 저장소의 Markdown 문서로 정적 사이트를 만든다.
//
// 이 파일은 빌드의 순서만 정한다.
//   project.js   설정과 문서를 읽고 사이트의 주소와 목차(site.js)를 정한다
//   template.js  ../template.html에 모든 페이지가 함께 쓰는 값을 채운다
//   documents.js Markdown(../markdown/)을 읽어 본문 HTML을 만든다
//   pages.js     문서마다 페이지를 쓰고 머리말(meta.js), 역링크(backlinks.js)를 덧붙인다
//   outputs.js   검색 색인, 피드, llms.txt 같은 사이트 전체의 파일을 쓴다
// 화면 코드는 ../assets/에 있다.
//
// 주소 규칙
// - README.md        → 그 폴더/index.html
// - 폴더/문서.md      → 폴더/문서/index.html
//
// 목차
// - 폴더 구조를 따른다. 폴더의 README.md가 그 폴더의 첫 페이지이고, README의 H1이 절 이름이 된다.
// - README가 없는 폴더는 FOLDER_NAMES의 이름을, 거기에도 없으면 폴더 이름을 쓴다.
// - 순서는 README.md가 링크한 차례다. 링크하지 않은 것은 뒤에 이름순으로 둔다.
// - 페이지 이름은 문서의 H1이다. 저장소 맨 위 README는 「소개」로 둔다.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join as path, resolve, sep } from 'node:path';
import * as datadict from '../data/datadict.js';
import { report, review } from '../data/usage.js';
import { shareTranslations } from '../output/share.js';
import * as size from '../output/size.js';
import { withFix } from '../shared/report.js';
import { Problem } from '../shared/text.js';
import { captionKinds, loadBibliography } from './config.js';
import { dataChanges, readDocuments, renderBodies } from './documents.js';
import { printMessages, summarize, writeSiteFiles } from './outputs.js';
import { finishPages, hasMap, writePages } from './pages.js';
import { loadExtras, loadProject } from './project.js';
import { PARTS, screenCode } from './screen.js';
import { fillSnaps } from './snaps.js';
import { lastCommits } from './sources.js';
import { HERE, loadTemplate, shellOf } from './template.js';
import { setLanguage, strings } from '../shared/i18n.js';
import { reportTranslations } from './translations.js';

const list = v => typeof v === 'string' ? [v] : v;
const nfc = s => s.normalize('NFC');

/** 문서 폴더(docs)로 사이트 한 벌을 out에 만든다. 잘못이 하나라도 있으면 false를 돌려준다.
 *  endpoint: 제안 접수처 주소. 비우면 configure.yaml의 feedback을 따른다.
 *  feedback: 이미 정한 제안 방법(currentFeedback). 옛 커밋을 만들 때도 지금의 설정을 쓰게 editions/가 준다.
 *  base: 견줄 커밋. 적으면 그 뒤로 바뀐 데이터를 쓴 절을 알린다.
 *  stills가 false면 인쇄용 정적 그림을 만들지 않는다.  quiet: 잘못과 알림만 적는다.
 *  stage: 판의 상태(editions/가 넣는다). {kind, …}. result: 적으면 만든 것의 정보를 담는다.
 *  legacy: 옛 커밋을 다시 만든다(config.js의 loadMetadata). sized: 사이트 크기를 알린다. */
export async function build({ docs, repo, endpoint = '', out, base = null, stills = true, quiet = false, log = 'all', stage = null, result = null, legacy = false, sized = !stage, feedback = null, lang = '' }) {
  docs = resolve(docs);
  out = resolve(out);
  if (!statSync(docs, { throwIfNoEntry: false })?.isDirectory()) throw new Problem(`${docs} 폴더가 없습니다`);
  if ((docs + sep).startsWith(out + sep)) throw new Problem(`${out}에는 문서가 있어 사이트를 만들 수 없습니다(만들기 전에 비우는 폴더입니다)`);
  const warnings = [], notices = [], snaps = [];  // warnings: 하나라도 있으면 빌드가 실패한다  notices: 알리기만 한다
  // 번역 사이트의 알림은 번역 파일의 이름으로 적는다.
  let named = w => w;
  const warn = (w, fix) => warnings.push(withFix(named(w), fix)), notice = w => notices.push(named(w));
  const isStable = stage?.kind === 'stable', isBeta = stage?.kind === 'beta', ref = stage?.ref ?? 'main';

  // 한 번의 빌드에서 단계마다 더해 가며 함께 쓰는 값
  const job = { docs, out, repo, endpoint, feedback, stage, isStable, isBeta, ref, legacy, lang, warn, notice, warnings, notices, snaps };
  Object.assign(job, loadProject(job));
  Object.assign(job, loadExtras(job));
  const { cfg, site, mdList, other, titles, aliases, aliasText } = job, { files } = site;
  if (lang) named = w => w.replace(/^([^:\n]+\.md):/, (_, md) => `${site.file(md)}:`);
  job.siteName = String(cfg.title || titles.get('README.md') || repo.split('/')[1]);
  job.tree = site.tree();
  Object.assign(job, loadTemplate(job));

  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  cpSync(path(HERE, 'assets'), path(out, 'assets'), { recursive: true, filter: f => resolve(f) !== resolve(PARTS) });
  writeFileSync(path(out, 'assets/site.js'), screenCode());
  writeFileSync(path(out, 'assets/strings.js'), `window.rsStrings = ${JSON.stringify(strings())};\n`);  // 화면 코드가 읽는 글
  for (const f of other) cpSync(path(docs, f), path(out, f), { preserveTimestamps: true, dereference: true });

  const commits = lastCommits(docs);
  job.refs = loadBibliography(list(cfg.bibliography), docs, warn);
  job.commitOf = md => commits.get(nfc(site.file(md))) ?? null;
  job.commitOf.original = md => commits.get(nfc(md)) ?? null;
  if (!lang) reportTranslations(site.translations, mdList, p => commits.get(nfc(p)) ?? null, notice);
  if (stage) {
    const taken = ['beta', 'v', 'versions'].filter(d => [...mdList, ...other].some(p => p.split('/')[0] === d));
    if (taken.length) warn(`맨 위에 ${taken.join(', ')} 폴더가 없어야 합니다(판본의 주소로 씁니다)`);
  }
  // 목차에서 뺀 문서는 사이트맵과 피드에도 넣지 않는다. 문서 저장소에 같은 이름의 파일이 있으면 그것을 그대로 둔다.
  job.hasFeed = !isBeta && cfg.feed && mdList.some(md => !site.hidden.has(md) && job.commitOf(md));

  job.read = rel => files.has(rel) ? readFileSync(path(docs, rel)) : null;
  datadict.checkAll(other, job.read, p => existsSync(path(docs, p)), notice);

  const docsRead = readDocuments(job);
  job.changes = dataChanges(job, docsRead);
  renderBodies(job, docsRead);

  if (aliases.length) writeFileSync(path(out, 'assets/aliases.json'), aliasText);
  writePages(job, docsRead);
  await fillSnaps(out, repo, snaps, notice, stills);
  if (!hasMap(docsRead)) {
    for (const name of ['map.js', 'land.json']) rmSync(path(out, 'assets', name));  // 지도가 없는 사이트에는 넣지 않는다
  }
  finishPages(job, docsRead);
  const shell = shellOf(job);
  writeSiteFiles(job, docsRead, shell);

  // 번역이 있는 언어마다 한 벌 더 만든다. 원문 사이트와 같은 알림은 한 번만 적는다.
  const translated = {};
  for (const other of lang ? [] : site.translations.keys()) {
    if (existsSync(path(out, other))) {
      warn(`맨 위에 ${other} 폴더가 없어야 합니다(번역의 주소로 씁니다)`);
      continue;
    }
    const made = translated[other] = {};
    await build({ docs, repo, endpoint, out: path(out, other), stills, quiet: true, log: 'none', stage: stage && { ...stage, prefix: `${other}/` }, result: made, legacy, sized: false, feedback, lang: other });
    warnings.push(...made.warnings.filter(w => !warnings.includes(w)));
    notices.push(...made.notices.filter(w => !notices.includes(w)));
  }
  setLanguage(cfg.language);  // 부른 쪽(editions/)은 원문 사이트의 언어로 덧붙인다
  const made = Object.entries(translated), summary = summarize(job, docsRead, shell);
  shareTranslations(out, made.map(([l]) => l), new Set([summary, ...made.map(([, t]) => t)].flatMap(t => [...t.fixed])), job.cssFiles);
  // 판을 보관할 때 번역 사이트에 남은 파일도 제자리에 둔다.
  for (const [l, t] of made) for (const f of t.fixed) summary.fixed.add(`${l}/${f}`);
  if (sized) size.report(out, false, { notice, warn, say: quiet ? () => {} : s => console.log(s) });

  if (base) report(review(docs, base, docsRead, { number_sections: cfg.number_sections, number_captions: captionKinds(cfg), bib: job.refs }), notice, s => console.log(s));

  printMessages(job, log);
  if (!quiet) console.log(`${mdList.length}개 문서, ${other.length}개 파일 → ${out}`);
  if (result) Object.assign(result, summary, { notices, translated });
  return !warnings.length;
}
