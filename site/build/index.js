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
import * as size from '../output/size.js';
import { withFix } from '../shared/report.js';
import { Problem } from '../shared/text.js';
import { captionKinds, loadBibliography } from './config.js';
import { dataChanges, readDocuments, renderBodies } from './documents.js';
import { printMessages, summarize, writeSiteFiles } from './outputs.js';
import { finishPages, hasMap, writePages } from './pages.js';
import { loadExtras, loadProject } from './project.js';
import { fillSnaps } from './snaps.js';
import { lastCommits } from './sources.js';
import { HERE, loadTemplate, shellOf } from './template.js';
import { language } from '../shared/i18n.js';

const list = v => typeof v === 'string' ? [v] : v;
const nfc = s => s.normalize('NFC');

/** 문서 폴더(docs)로 사이트 한 벌을 out에 만든다. 잘못이 하나라도 있으면 false를 돌려준다.
 *  endpoint: 제안 접수처 주소. 비우면 configure.yaml의 feedback을 따른다.
 *  feedback: 이미 정한 제안 방법(currentFeedback). 옛 커밋을 만들 때도 지금의 설정을 쓰게 editions/가 준다.
 *  base: 견줄 커밋. 적으면 그 뒤로 바뀐 데이터를 쓴 절을 알린다.
 *  stills가 false면 인쇄용 정적 그림을 만들지 않는다.  quiet: 잘못과 알림만 적는다.
 *  stage: 판의 상태(editions/가 넣는다). {kind, …}. result: 적으면 만든 것의 정보를 담는다.
 *  legacy: 옛 커밋을 다시 만든다(config.js의 loadMetadata). sized: 사이트 크기를 알린다. */
export async function build({ docs, repo, endpoint = '', out, base = null, stills = true, quiet = false, log = 'all', stage = null, result = null, legacy = false, sized = !stage, feedback = null }) {
  docs = resolve(docs);
  out = resolve(out);
  if (!statSync(docs, { throwIfNoEntry: false })?.isDirectory()) throw new Problem(`${docs} 폴더가 없습니다`);
  if ((docs + sep).startsWith(out + sep)) throw new Problem(`${out}에는 문서가 있어 사이트를 만들 수 없습니다(만들기 전에 비우는 폴더입니다)`);
  const warnings = [], notices = [], snaps = [];  // warnings: 하나라도 있으면 빌드가 실패한다  notices: 알리기만 한다
  const warn = (w, fix) => warnings.push(withFix(w, fix)), notice = w => notices.push(w);
  const isStable = stage?.kind === 'stable', isBeta = stage?.kind === 'beta', ref = stage?.ref ?? 'main';

  // 한 번의 빌드에서 단계마다 더해 가며 함께 쓰는 값
  const job = { docs, out, repo, endpoint, feedback, stage, isStable, isBeta, ref, legacy, warn, notice, warnings, notices, snaps };
  Object.assign(job, loadProject(job));
  Object.assign(job, loadExtras(job));
  const { cfg, site, mdList, other, titles, aliases, aliasText } = job, { files } = site;
  job.siteName = String(cfg.title || titles.get('README.md') || repo.split('/')[1]);
  job.tree = site.tree();
  Object.assign(job, loadTemplate(job));

  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  cpSync(path(HERE, 'assets'), path(out, 'assets'), { recursive: true });
  if (language() === 'ko') rmSync(path(out, 'assets/en.js'));
  for (const f of other) cpSync(path(docs, f), path(out, f), { preserveTimestamps: true, dereference: true });

  const commits = lastCommits(docs);
  job.refs = loadBibliography(list(cfg.bibliography), docs, warn);
  job.commitOf = md => commits.get(nfc(md)) ?? null;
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
  if (sized) size.report(out, false, { notice, warn, say: quiet ? () => {} : s => console.log(s) });

  if (base) report(review(docs, base, docsRead, { number_sections: cfg.number_sections, number_captions: captionKinds(cfg), bib: job.refs }), notice, s => console.log(s));

  printMessages(job, log);
  if (!quiet) console.log(`${mdList.length}개 문서, ${other.length}개 파일 → ${out}`);
  if (result) Object.assign(result, summarize(job, docsRead, shell));
  return !warnings.length;
}
