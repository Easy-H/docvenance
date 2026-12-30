// 문서 저장소의 configure.yaml(과 metadata의 CITATION.cff)에서 설정을 읽는다.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join as path } from 'node:path';
import * as bib from '../data/bib.js';
import { table } from '../data/csvtable.js';
import * as paper from '../output/paper.js';
import * as gitlog from '../shared/gitlog.js';
import { closest, yamlError, yamlLine } from '../shared/report.js';
import { isObject, isOutside, loose, normal, pagesUrl, parseYaml, readText, squeeze } from '../shared/text.js';
import { LANGUAGES, setLanguage } from '../shared/i18n.js';

// 문서 저장소 맨 위의 configure.yaml에서 읽는 설정(없으면 기본값)
const CONFIG_KEYS = {
  title: null,            // 사이트 이름. 없으면 README.md의 H1
  language: 'ko',         // ko | en | ja. 읽는 사람이 보는 화면의 언어
  home: null,             // 첫 화면으로 쓸 문서. 없으면 README.md
  version: null,          // 판 번호. 새 값으로 올리면 정식 판을 낸다. false면 판을 관리하지 않는다(editions/version.js가 커밋에서 읽는다)
  metadata: null,         // CITATION.cff의 경로. 저자, DOI, 라이선스를 읽고, version이 있으면 위의 값 대신 쓴다
  authors: [],            // 저자. 이름이나 {name, orcid, affiliation}. 비우면 저자를 뺀다. authors, doi, license는 적지 않으면 metadata에서 읽는다
  doi: null,              // DOI. 문서 머리말에서 바꿀 수 있다(authors, license도)
  license: null,          // CC-BY-4.0 같은 이름이나 {name, url}
  bibliography: [],       // 참고문헌 BibTeX 파일
  image: null,            // 링크 미리보기의 공통 그림. 문서에 그림이 있으면 그 문서의 첫 그림을 쓴다
  url: null,              // 사이트 주소. 없으면 https://<주인>.github.io/<저장소>/
  footer: null,           // 모든 페이지 아래에 붙는 Markdown
  theme: {
    accent: null,         // 강조색(링크, 버튼, 현재 위치). 예: "#3949ab"
    accent_dark: null,    // 어두운 테마의 강조색. 없으면 accent
    font: 'sans',         // sans | serif
    content_width: null,  // 본문 폭. 예: 50rem
    default: 'auto',      // auto | light | dark
    animation: true,      // false면 애니메이션을 끈다
    css: null,            // 기본 CSS 뒤에 불러올 저장소 안의 CSS 파일
  },
  exclude: [],            // 사이트에 넣지 않을 파일이나 폴더. nav.hide와 달리 페이지를 만들지 않는다
  nav: {
    hide: [],             // 목차에서 뺄 문서(페이지는 만든다)
    folders: {},          // README 없는 폴더의 표시 이름
    order: [],            // 절(폴더) 순서. 적지 않으면 README.md가 링크한 차례(site.js)
  },
  time_machine: {         // 타임머신은 없어졌다. 전에 적은 설정이 있어도 빌드가 실패하지 않게 받는다
    enabled: false,
    hide: [],
    hide_commits: [],     // 데이터 피드에서 뺄 커밋(해시 앞 7자 이상, 따옴표로 감싼다)
  },
  backlinks: true,        // false면 이 문서를 언급한 문서와 같은 문헌을 인용한 문서를 보이지 않는다
  feedback: {             // 제안하기. 배포할 때는 지난 판의 화면에도 지금의 값을 쓴다(editions/)
    endpoint: null,       // 접수처 주소. 워크플로의 feedback_endpoint(--endpoint)를 적으면 그것이 먼저다
    mode: null,           // github-url이면 접수처 없이 GitHub의 새 이슈 화면을 연다
  },
  corrections: [],        // 정정과 철회. {doc, type, date, notice, versions, replacement}의 목록
  feed: true,             // false면 바뀐 문서와 데이터를 알리는 Atom 피드(feed.xml, data-feed.xml)를 만들지 않는다
  llms: true,             // false면 AI 도구가 읽는 llms.txt와 문서별 Markdown(<페이지>/index.md)을 만들지 않는다
  search_aliases: null,   // 같은 대상의 다른 표기를 적은 CSV. 검색에서 함께 찾는다
  csv_row_limit: 1000,    // 펼친 CSV 표에 넣을 최대 행 수(머리글 제외). false면 모두 넣는다
  number_captions: {      // 캡션 앞의 번호(표 1:, 그래프 1:, 그림 1:). true나 false 하나로 적으면 모두에 적용한다
    table: true,          // 펼친 CSV, Markdown 표
    graph: true,          // 펼친 Vega-Lite와 HTML, 차트를 그리는 mermaid
    figure: true,         // 이미지, 지도, 그 밖의 mermaid
  },
  number_sections: false,  // true면 절 제목(H2부터)에 1, 1.1 같은 번호를 붙인다
};

const FONTS = { serif: '"Noto Serif KR", "Nanum Myeongjo", AppleMyungjo, "Batang", serif' };
const SERIF_JA = '"Noto Serif JP", "Hiragino Mincho ProN", "Yu Mincho", serif';

export function loadBibliography(paths, docs, warn) {
  const at = configAt(docs);
  const refs = new Map();
  for (const p of paths) {
    if (!statSync(path(docs, p), { throwIfNoEntry: false })?.isFile()) {
      warn(`${at('bibliography')}bibliography 파일 ${p}가 없습니다`, '저장소에 있는 파일의 경로를 적습니다. 예: bibliography: refs.bib');
      continue;
    }
    const [entries, errors] = bib.parse(readText(path(docs, p)));
    for (const e of errors) warn(`${p}: ${e}`, '항목은 @book{인용키, title = {제목}, year = {2020}} 꼴로 적고 괄호를 닫습니다');
    for (const [key, entry] of entries) {
      if (refs.has(key)) warn(`${p}: 다른 파일에도 있는 인용 키 ${key}`, '한쪽의 인용 키를 바꿉니다');
      else refs.set(key, entry);
    }
  }
  return refs;
}

/** 검색에서 함께 찾을 표기 [[대표 표기, 다른 표기, …]]. 첫 열은 대상의 식별자, 둘째 열은 대표 표기, 나머지는 다른 표기다. 식별자가 같은 행은 합친다. */
export function loadAliases(file, docs, warn, notice) {
  if (file === null) return [];
  const ok = typeof file === 'string' && !isOutside(file) && /\.(csv|tsv)$/i.test(file) && !normal(file).startsWith('..');
  if (!ok || !statSync(path(docs, file), { throwIfNoEntry: false })?.isFile()) {
    warn(`${configAt(docs)('search_aliases')}search_aliases에는 저장소 안의 CSV 파일 하나를 적습니다: ${file}`, 'search_aliases: names.csv');
    return [];
  }
  const found = table(readFileSync(path(docs, file)), file), all = new Map();
  if (!found || found.names.length < 3) warn(`${file}: 식별자, 대표 표기, 다른 표기를 차례로 적은 표여야 합니다`);
  else found.rows.forEach(([id, ...names], i) => {
    if (id) all.set(id, [...new Set([...(all.get(id) ?? []), ...names.map(squeeze).filter(Boolean)])]);
    else notice(`${file}: ${i + 2}행: 식별자가 없어 뺐습니다`);
  });
  return [...all.values()].filter(names => names.length > 1);
}

// ---------------------------------------------------------------- 설정

/** metadata에 적은 CITATION.cff에서 읽은 저자, DOI, 라이선스.
 *  legacy면 발행한 판을 다시 만드는 것이라, 두 설정이 없던 때의 커밋은 그때처럼 문서 폴더나 저장소 맨 위의 것을 읽는다. */
function loadMetadata(docs, raw, legacy, warn, notice) {
  const read = (file, name) => paper.fromCff(loose(readFileSync(file)), notice, name);
  const top = () => gitlog.git(docs, 'rev-parse', '--show-toplevel')?.toString().replace(/\n$/, '');
  if (!Object.hasOwn(raw, 'metadata')) {
    const file = [docs, top()].filter(Boolean).map(d => path(d, 'CITATION.cff')).find(f => existsSync(f));
    if (!file) return {};
    if (legacy && !Object.hasOwn(raw, 'version')) return read(file, 'CITATION.cff');
    notice('CITATION.cff는 configure.yaml의 metadata에 적어야 읽습니다. 읽지 않으려면 metadata: false를 적습니다');
    return {};
  }
  const ref = raw.metadata;
  if (ref === false || ref == null) return {};
  if (typeof ref !== 'string') {
    warn(`${configAt(docs)('metadata')}metadata에는 CITATION.cff의 경로나 false를 적습니다`, 'metadata: CITATION.cff');
    return {};
  }
  const prefix = gitlog.git(docs, 'rev-parse', '--show-prefix')?.toString().trim() ?? '';
  if (paper.metadataPath(prefix, ref) === null || !existsSync(path(docs, ref))) {
    warn(`${configAt(docs)('metadata')}metadata의 파일이 저장소에 없습니다: ${ref}`, '파일을 올리거나 metadata: false를 적습니다');
    return {};
  }
  return read(path(docs, ref), ref);
}

/** configure.yaml의 keys 자리를 가리키는 알림의 앞부분(「configure.yaml: 3행: 」) */
export function configAt(docs) {
  let text = '';
  try {
    text = readText(path(docs, 'configure.yaml'));
  } catch { /* 없거나 읽지 못한다 */ }
  return (...keys) => `configure.yaml: ${yamlLine(text, keys)}`;
}

/** 제안을 받는 방법: {mode: 'relay' | 'github-url' | '', endpoint}. input(--endpoint)이 configure.yaml보다 먼저다. */
export function feedbackOf({ endpoint, mode } = {}, input, warn = () => {}, at = () => 'configure.yaml: ') {
  if (mode != null && mode !== 'github-url') warn(`${at('feedback', 'mode')}feedback.mode에는 github-url만 적습니다: ${mode}`, 'mode: github-url (접수처를 쓰면 mode 줄을 지우고 endpoint를 적습니다)');
  if (endpoint != null && !(typeof endpoint === 'string' && /^https?:\/\//i.test(endpoint))) {
    warn(`${at('feedback', 'endpoint')}feedback.endpoint에는 https://로 시작하는 접수처 주소를 적습니다: ${endpoint}`, 'endpoint: https://research-site-relay.revulet.workers.dev');
    endpoint = null;
  }
  const relay = (input || endpoint || '').replace(/\/+$/, '');
  return { mode: relay ? 'relay' : mode === 'github-url' ? mode : '', endpoint: relay };
}

/** 지금 원고의 제안 설정. 잘못은 빌드할 때 알린다. */
export function currentFeedback(docs, input) {
  let raw;
  try {
    raw = parseYaml(readText(path(docs, 'configure.yaml')))?.feedback;
  } catch { /* 파일이 없거나 읽지 못한다 */ }
  return feedbackOf(isObject(raw) ? raw : {}, input);
}

/** 템플릿에서 제안하기의 표시 구간을 남기거나 뺀다. mode가 ''이면 제안하기 전체를 뺀다. */
export function feedbackParts(template, mode) {
  const cut = (text, name) => text.replace(new RegExp(`[ \\t]*<!-- ${name}:start -->[^]*?<!-- ${name}:end -->\\n?`, 'g'), '');
  if (!mode) return cut(template, 'feedback');
  return cut(template, mode === 'relay' ? 'github' : 'relay').replace(/[ \t]*<!-- (?:relay|github):(?:start|end) -->\n/g, '');
}

/** configure.yaml을 읽어 기본값과 합친다. 적지 않은 저자, DOI, 라이선스는 metadata에서 읽는다. 모르는 키는 경고만 한다. */
export function loadConfig(docs, warn, notice, legacy) {
  const file = path(docs, 'configure.yaml');
  let raw = {};
  try {
    raw = existsSync(file) ? parseYaml(readText(file)) ?? {} : {};
  } catch (e) {
    const [says, fix] = yamlError(e);
    warn(`configure.yaml: ${says} (설정을 읽지 못했습니다)`, fix);
  }
  if (!isObject(raw)) {
    warn('configure.yaml: 1행: 「이름: 값」을 적습니다', 'title: 사이트 이름');
    raw = {};
  }
  setLanguage(raw.language);  // metadata를 읽을 때부터 쓴다. 잘못 적은 것은 아래에서 알린다
  for (const [k, v] of Object.entries(loadMetadata(docs, raw, legacy, warn, notice))) raw[k] ??= v;
  if (typeof raw.time_machine === 'boolean') raw.time_machine = { enabled: raw.time_machine };
  const at = configAt(docs);
  const kinds = Object.keys(CONFIG_KEYS.number_captions), given = raw.number_captions;
  if (typeof given === 'boolean') {
    raw.number_captions = Object.fromEntries(kinds.map(k => [k, given]));
  } else if (given != null && !(isObject(given) && Object.values(given).every(v => typeof v === 'boolean'))) {
    warn(`${at('number_captions')}number_captions에는 true나 false, 또는 ${kinds.join(', ')}별로 true나 false를 적습니다`, 'number_captions: true');
    delete raw.number_captions;
  }
  const limit = raw.csv_row_limit;
  if (limit != null && limit !== false && !(Number.isSafeInteger(limit) && limit > 0)) {
    warn(`${at('csv_row_limit')}csv_row_limit에는 1 이상의 정수나 false를 적습니다`, 'csv_row_limit: 1000');
    delete raw.csv_row_limit;
  }

  const merge = (defaults, given, where) => {
    if (!isObject(given)) {
      const keys = where.slice(0, -1).split('.');
      warn(`${at(...keys)}${keys.join('.')}에는 「이름: 값」을 적습니다`, `${keys.at(-1)}: 아래 줄에 두 칸 들여 「${Object.keys(defaults)[0]}: 값」`);
      given = {};
    }
    for (const k of Object.keys(given)) {
      if (Object.hasOwn(defaults, k)) continue;
      const like = closest(k, Object.keys(defaults));
      warn(`${at(...where.split('.').filter(Boolean), k)}알 수 없는 설정 ${where}${k}`, like ? `이름을 바꿉니다: ${k} → ${like}` : '그 줄을 지우거나 설정 문서(docs/setup/configuration.md)의 이름으로 바꿉니다');
    }
    return Object.fromEntries(Object.entries(defaults).map(([k, d]) => [k, isObject(d) && k !== 'folders' ? merge(d, given[k] || {}, `${where}${k}.`) : given[k] ?? d]));
  };
  const cfg = merge(CONFIG_KEYS, raw, '');
  if (!LANGUAGES.includes(cfg.language)) {
    warn(`${at('language')}language에는 ${LANGUAGES.join(', ')} 가운데 하나를 적습니다: ${cfg.language}`, 'language: en');
    cfg.language = 'ko';
  }
  return cfg;
}

export const captionKinds = ({ number_captions: { table, graph, figure } }) => ({ 표: table, 그래프: graph, 그림: figure });

export function themeStyle(theme) {
  const soft = (color, percent, base) => [`--accent: ${color}`, `--accent-soft: color-mix(in srgb, ${color} ${percent}%, ${base})`];
  const accentDark = theme.accent_dark || theme.accent;
  const rules = theme.accent ? soft(theme.accent, 14, '#ffffff') : [], dark = accentDark ? soft(accentDark, 22, '#0f1117') : [];
  if (FONTS[theme.font]) rules.push(`--font-body: ${FONTS[theme.font]}`);
  if (theme.content_width) rules.push(`--content-width: ${theme.content_width}`);
  let css = rules.length ? `:root { ${rules.join('; ')}; }\n` : '';
  if (theme.font === 'serif') css += `:where(:root):lang(ja) { --font-body: ${SERIF_JA}; }\n`;
  if (dark.length) {
    const d = dark.join('; ') + ';';
    css += `:root[data-theme="dark"] { ${d} }\n@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { ${d} } }\n`;
  }
  return css ? `<style>\n${css}</style>` : '';
}

/** 사이트의 절대 주소. 끝에 /를 붙인다. */
export function siteUrl(cfg, repo) {
  if (cfg.url) return cfg.url.replace(/\/+$/, '') + '/';
  return pagesUrl(repo);
}
