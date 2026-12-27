// 연구 저장소의 Markdown 문서로 정적 사이트를 만든다.
//
// 템플릿은 이 폴더의 template.html, 화면 코드는 assets/, Markdown 문법은 markdown.js에 있다.
//
// 주소 규칙
// - README.md        → 그 폴더/index.html
// - 폴더/문서.md      → 폴더/문서/index.html
//
// 목차
// - 폴더 구조를 따른다. 폴더의 README.md가 그 폴더의 첫 페이지이고, README의 H1이 절 이름이 된다.
// - README가 없는 폴더는 FOLDER_NAMES의 이름을, 거기에도 없으면 폴더 이름을 쓴다.
// - 페이지 이름은 문서의 H1이다. 저장소 맨 위 README는 「소개」로 둔다.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join as path, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Archive, filesIn, MAP_MARK } from './archive.js';
import * as bib from './bib.js';
import * as feed from './feed.js';
import { take } from './jssnap.js';
import * as llms from './llms.js';
import { checkBlocks, fileKind, gone, linkTarget, MD, missingFootnotes, parse, plainInline, plainTitle, REMOVED, render, resolveLinks, slugger, urlsIn } from './markdown.js';
import { table } from './csvtable.js';
import * as datadict from './datadict.js';
import { recorder } from './datadiff.js';
import * as corrections from './corrections.js';
import * as paper from './paper.js';
import { compare, compareAll, esc, isObject, isOutside, join, loose, normal, parent, parseYaml, Problem, quote, readText, relative, replaceOnce, sha256,
  squeeze, stripFootnoteMarks, stripTags, suffix, unesc, unquote } from './text.js';
import * as size from './size.js';
import * as timemachine from './timemachine.js';
import { evidence, filesFrom, report, review, scan } from './usage.js';

const HERE = dirname(fileURLToPath(import.meta.url));

const FOLDER_NAMES = {
  cases: '사례', sources: '자료', primary: '1차 사료', literature: '연구 문헌', data: '데이터', analysis: '분석', fetch: '수집',
};

const SKIP = new Set(['.git', '.github', 'node_modules', '__pycache__', '.venv', '_build', 'site', 'configure.yaml']);

// 연구 저장소 맨 위의 configure.yaml에서 읽는 설정(없으면 기본값)
const CONFIG_KEYS = {
  title: null,            // 사이트 이름. 없으면 README.md의 H1
  home: null,             // 첫 화면으로 쓸 문서. 없으면 README.md
  authors: [],            // 저자. 이름이나 {name, orcid, affiliation}. 비우면 저자를 뺀다. authors, doi, license는 적지 않으면 CITATION.cff에서 읽는다
  doi: null,              // DOI. 문서 머리말에서 바꿀 수 있다(authors, license도)
  license: null,          // CC-BY-4.0 같은 이름이나 {name, url}
  bibliography: [],       // 참고문헌 BibTeX 파일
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
  nav: {
    hide: [],             // 목차에서 뺄 문서(페이지는 만든다)
    folders: {},          // README 없는 폴더의 표시 이름
    order: [],            // 절(폴더) 순서. 적지 않은 폴더는 뒤에 이름순
  },
  time_machine: {
    enabled: false,       // true면 문서의 이전 판을 사이트에서 볼 수 있다
    hide: [],             // 타임머신을 만들지 않을 문서
    hide_commits: [],     // 보이지 않을 판(커밋 해시 앞 7자 이상, 따옴표로 감싼다)
  },
  backlinks: true,        // false면 이 문서를 언급한 문서와 같은 문헌을 인용한 문서를 보이지 않는다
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

const KATEX = 'https://cdn.jsdelivr.net/npm/katex@0.19.2/dist';
const MATH_CSS = `<link rel="stylesheet" href="${KATEX}/katex.min.css" `
  + 'integrity="sha384-pHXqrv3W6LFGpC4ffQEL90CJmTBI3rdcCWFOTfFiHrD3lMEY5zC3v4hYBhS2YGIi" crossorigin="anonymous">';
const MATH_JS = `<script src="${KATEX}/katex.min.js" `
  + 'integrity="sha384-e3vlPAvhDRdkx+oYeJja1PD+npQ2/+zdMck4nH0/fqHOCK2iDt9S3/RYjeuZwKFJ" crossorigin="anonymous"></script>\n'
  + '<script>window.rsRenderMath && window.rsRenderMath();</script>';
const MERMAID_JS = '<script src="https://cdn.jsdelivr.net/npm/mermaid@13.0.0/dist/mermaid.min.js" '
  + 'integrity="sha384-TxQHtmX41zT7+Usuq2Lc2q3Scx8O5jnvSSzQp9Gc4i6ikEsihcZ8gi3eLehP3b5F" crossorigin="anonymous"></script>\n'
  + '<script>window.rsRenderMermaid && window.rsRenderMermaid();</script>\n';
const EMBED_START = '<script>window.rsRenderEmbeds && window.rsRenderEmbeds();</script>';

const META_MARK = '<!--rs-meta-->';
const BACKLINKS_MARK = '<!--rs-backlinks-->';  // 템플릿에서 본문 바로 뒤

// 모든 페이지의 푸터에 붙는다. configure.yaml의 footer가 있으면 그 옆에 놓인다.
const POWERED_BY = '<p class="powered-by">Powered by <a href="https://github.com/Easy-H/research-site-kit" '
  + 'target="_blank" rel="noopener">research-site-kit</a></p>';

const nfc = s => s.normalize('NFC');
const list = v => typeof v === 'string' ? [v] : v;
const blobUrl = (repo, commit, p, kind = 'blob') => `https://github.com/${repo}/${kind}/${commit}/${quote(p)}`;
const write = (file, text) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};


// ---------------------------------------------------------------- 정적 그림

/** 펼친 파일의 대기 그림을 Chrome으로 만들어, 이미 써 둔 페이지의 자리 표시와 바꾼다. stills가 false면 자리 표시만 지운다. 그림이 빠진 페이지를 돌려준다. */
async function fillSnaps(out, repo, snaps, notice, stills) {
  const pages = Map.groupBy(snaps.keys(), n => snaps[n].page), incomplete = new Set();
  const results = stills && snaps.length ? await take(out, pages, repo) : null;
  for (const [page, numbers] of pages) {
    const dest = path(out, page, 'index.html');
    let text = readFileSync(dest, 'utf8');
    for (const n of numbers) {
      const s = snaps[n], r = results?.get(n), where = `${s.md}: ${s.what}(${s.line}행)`;
      if (r?.note) notice(`${where}에서 오류가 났습니다: ${r.note}`);
      if (r?.error) notice(`${where}의 대기 그림을 만들지 못했습니다: ${r.error}`);
      if (!r || r.error) incomplete.add(page);
      const shown = r && !r.error ? `<div class="run-fallback run-auto"><div class="js-snap run-light">${r.light}</div><div class="js-snap run-dark">${r.dark}</div></div>` : '';
      text = replaceOnce(replaceOnce(text, `<!--rs-snap:${n}--><!--/rs-snap:${n}-->`, shown), ` data-snap="${n}"`, '');
    }
    writeFileSync(dest, text);
  }
  return incomplete;
}


// ---------------------------------------------------------------- 문서 모으기

/** 문서와 그 밖의 파일. 폴더 이름부터 견주는 순서로 늘어놓는다. */
function collect(docs) {
  const md = [], other = [];
  const walk = folder => {
    for (const { name } of readdirSync(path(docs, folder), { withFileTypes: true }).sort((a, b) => compare(a.name, b.name))) {
      if (SKIP.has(name) || /^[._]/.test(name)) continue;
      const p = join(folder, name), stat = statSync(path(docs, p), { throwIfNoEntry: false });
      if (stat?.isDirectory()) walk(p);
      else if (stat?.isFile()) (name.endsWith('.md') ? md : other).push(p);
    }
  };
  walk('.');
  return { md, other };
}

/** 한 자리에 둘 이상을 쓰게 되면 멈춘다. 나중에 쓴 것만 남아 글이나 파일이 말없이 사라지기 때문이다. */
function checkPages(site, mdList) {
  const pages = Map.groupBy(mdList, md => join(site.page(md), 'index.html')), clashes = [];
  for (const [dest, from] of pages) {
    if (site.files.has(dest)) from.push(dest);  // 저장소에 있는 HTML 파일
    if (from.length > 1) clashes.push([`${dest}에 둘 이상을 쓸 수 없습니다.`, ...from.map(f => `  ${f}`)].join('\n'));
  }
  if (clashes.length) throw new Problem(`${clashes.join('\n')}\n하나의 이름을 바꾸거나 합친 뒤 다시 빌드하세요.`);
}

/** 파일마다 마지막으로 바뀐 커밋: 경로 → {sha, date, time}. git 기록이 없거나 일부만 받았으면 비어 있다. */
function lastCommits(docs) {
  const out = new Map();
  // 일부만 받은 기록(shallow)에서는 모든 파일이 마지막 커밋에 바뀐 것처럼 나오므로 쓰지 않는다.
  if (timemachine.git(docs, 'rev-parse', '--is-shallow-repository')?.toString().trim() !== 'false') return out;
  const log = timemachine.git(docs, 'log', '--relative', '--name-only', '--format=%x01%H %cs %cI');
  for (const commit of log ? loose(log).split('\x01').slice(1) : []) {
    const [head, ...names] = commit.split('\n'), [sha, date, time] = head.split(' ');
    for (const name of names.filter(Boolean).map(nfc)) if (!out.has(name)) out.set(name, { sha, date, time });
  }
  return out;
}

/** 지금 커밋의 {sha, date}. */
function headCommit(docs) {
  const [sha, date] = timemachine.git(docs, 'log', '-1', '--format=%H %cs')?.toString().trim().split(' ') ?? [];
  return sha ? { sha, date } : null;
}

/** 저장소 안에서 문서 폴더가 있는 자리. prefix는 저장소 맨 위에서 본 경로(맨 위면 '')이고, kindOf(경로)는 저장소에 있는 파일이면 'blob', 폴더면 'tree', 없으면 undefined다. */
function repoPlace(docs) {
  const prefix = timemachine.git(docs, 'rev-parse', '--show-prefix')?.toString().trim() ?? '';
  let known = null;
  const kindOf = p => {
    if (!known) {  // 폴더 밖을 가리키는 링크가 있을 때만 읽는다. 무시하는 파일은 GitHub에 없으므로 뺀다
      known = new Map([['.', 'tree']]);
      const top = timemachine.git(docs, 'rev-parse', '--show-toplevel')?.toString().replace(/\n$/, '');
      const files = top ? loose(timemachine.git(top, 'ls-files', '-co', '--exclude-standard', '-z') ?? Buffer.alloc(0)).split('\0') : [];
      for (const f of files.filter(Boolean).map(nfc)) {
        known.set(f, 'blob');
        for (let d = parent(f); !known.has(d); d = parent(d)) known.set(d, 'tree');
      }
    }
    return known.get(nfc(p));
  };
  return { prefix, kindOf };
}

function loadBibliography(paths, docs, warn) {
  const refs = new Map();
  for (const p of paths) {
    if (!statSync(path(docs, p), { throwIfNoEntry: false })?.isFile()) {
      warn(`configure.yaml: bibliography 파일 ${p}가 없습니다`);
      continue;
    }
    const [entries, errors] = bib.parse(readText(path(docs, p)));
    for (const e of errors) warn(`${p}: ${e}`);
    for (const [key, entry] of entries) {
      if (refs.has(key)) warn(`${p}: 다른 파일에도 있는 인용 키 ${key}`);
      else refs.set(key, entry);
    }
  }
  return refs;
}

/** 검색에서 함께 찾을 표기 [[대표 표기, 다른 표기, …]]. 첫 열은 대상의 식별자, 둘째 열은 대표 표기, 나머지는 다른 표기다. 식별자가 같은 행은 합친다. */
function loadAliases(file, docs, warn, notice) {
  if (file === null) return [];
  const ok = typeof file === 'string' && !isOutside(file) && /\.(csv|tsv)$/i.test(file) && !normal(file).startsWith('..');
  if (!ok || !statSync(path(docs, file), { throwIfNoEntry: false })?.isFile()) {
    warn(`configure.yaml: search_aliases에는 저장소 안의 CSV 파일 하나를 적습니다: ${file}`);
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

/** 문서가 링크한 그래프와 웹 페이지가 쓰는 저장소 안의 파일. 판을 보관할 때 함께 담는다. */
export function linkedFiles(md, source, docs, files) {
  const links = parse(source).flatMap(t => t.type === 'inline' ? t.children : []).filter(c => c.type === 'link_open').map(c => linkTarget(c.attrGet('href'), md)?.path);
  return filesFrom(links.filter(p => p && ['graph', 'page'].includes(fileKind(p))), p => files.has(p), p => readFileSync(path(docs, p)));
}

/** 펼친 표나 그래프가 보이는 데이터 파일들. 그래프는 그것이 읽는 파일이고, 값을 직접 적었으면 그래프 파일이다. 저장소 밖의 데이터를 읽으면 언제 바뀌었는지 알 수 없으므로 비어 있다. */
function dataFiles(p, docs, files) {
  if (fileKind(p) === 'csv') return [p];
  if (fileKind(p) !== 'graph') return [];
  const text = loose(readFileSync(path(docs, p))), urls = urlsIn(JSON.parse(text));
  if (urls.some(isOutside)) return [];
  if (urls.length) return urls.map(u => linkTarget(unesc(u).split(/[?#]/)[0], p)?.path).filter(f => files.has(f));
  return /"(values|datasets)"\s*:/.test(text) ? [p] : [];
}

/** 펼친 표와 그래프의 내려받기 링크 뒤에, 데이터가 마지막으로 바뀐 날짜를 넣는다. changes(파일)은 바뀐 값을 담은 파일의 주소다(datadiff.js). */
function addDataDates(text, page, site, docs, commitOf, changes) {
  return text.replace(/(<div class="file-tools">(?:<span class="csv-more">[^<]*<\/span>)?<a href="([^"]*)" download[^>]*>[^<]*<\/a>)(<\/div>)/g, (whole, start, href, end) => {
    const p = join(page, unquote(unesc(href)));
    if (!site.files.has(p)) return whole;
    const found = dataFiles(p, docs, site.files).map(f => ({ f, commit: commitOf(f) }));
    if (!found.length || found.some(x => !x.commit)) return whole;  // 커밋하지 않은 파일
    const sorted = [...new Map(found.map(x => [x.f, x])).values()].sort((a, b) => new Date(b.commit.time) - new Date(a.commit.time)), { f, commit } = sorted[0];
    const records = sorted.map(x => changes(x.f)).filter(Boolean).join(' ');
    return `${start}<span class="data-date">데이터 <a href="${esc(blobUrl(site.repo, 'main', site.source(f), 'commits'))}" target="_blank" rel="noopener" title="${esc(f.split('/').at(-1))}의 변경 이력"${records && ` data-changes="${esc(records)}"`}><time datetime="${commit.date}">${commit.date}</time></a> 수정</span>${end}`;
  });
}


// ---------------------------------------------------------------- 설정

/** 문서 폴더나 저장소 맨 위의 CITATION.cff에서 읽은 저자, DOI, 라이선스. 폴더 하나만 사이트로 만들어도 이 파일은 저장소 맨 위에 있다. */
function loadCff(docs, notice) {
  const top = timemachine.git(docs, 'rev-parse', '--show-toplevel')?.toString().replace(/\n$/, '');
  const file = [docs, top].filter(Boolean).map(d => path(d, 'CITATION.cff')).find(f => existsSync(f));
  return file ? paper.fromCff(loose(readFileSync(file)), notice) : {};
}

/** 그때의 configure.yaml과 CITATION.cff에 적힌 저자, DOI, 라이선스. read(경로)는 그때의 파일이다. 지금 고칠 수 없는 것이므로 잘못은 알리지 않는다. */
function oldInfo(read, places, data) {
  const quiet = () => {}, yaml = f => {
    try {
      const raw = parseYaml(loose(read(f) ?? Buffer.alloc(0)));
      return isObject(raw) ? raw : {};
    } catch {
      return {};
    }
  };
  try {
    const { authors, doi, license } = yaml('configure.yaml'), cfg = { authors, doi, license }, cff = places.map(p => read(p)).find(Boolean);
    for (const [k, v] of Object.entries(cff ? paper.fromCff(loose(cff), quiet) : {})) cfg[k] ??= v;
    return paper.read({ ...cfg, authors: cfg.authors ?? [] }, data, '', quiet);
  } catch {  // 적은 꼴이 잘못되어 그때도 사이트를 만들 수 없었다
    return { authors: [], doi: null, license: null };
  }
}

/** configure.yaml을 읽어 기본값과 합친다. 적지 않은 저자, DOI, 라이선스는 CITATION.cff에서 읽는다. 모르는 키는 경고만 한다. */
function loadConfig(docs, warn, notice) {
  const file = path(docs, 'configure.yaml');
  let raw = {};
  try {
    raw = existsSync(file) ? parseYaml(readText(file)) ?? {} : {};
  } catch (e) {
    warn(`configure.yaml을 읽지 못했습니다: ${e.message.split('\n')[0]}`);
  }
  if (!isObject(raw)) {
    warn('configure.yaml에는 「이름: 값」을 적습니다');
    raw = {};
  }
  for (const [k, v] of Object.entries(loadCff(docs, notice))) raw[k] ??= v;
  if (typeof raw.time_machine === 'boolean') raw.time_machine = { enabled: raw.time_machine };
  const kinds = Object.keys(CONFIG_KEYS.number_captions), given = raw.number_captions;
  if (typeof given === 'boolean') {
    raw.number_captions = Object.fromEntries(kinds.map(k => [k, given]));
  } else if (given != null && !(isObject(given) && Object.values(given).every(v => typeof v === 'boolean'))) {
    warn(`configure.yaml: number_captions에는 true나 false, 또는 ${kinds.join(', ')}별로 true나 false를 적습니다`);
    delete raw.number_captions;
  }
  const limit = raw.csv_row_limit;
  if (limit != null && limit !== false && !(Number.isSafeInteger(limit) && limit > 0)) {
    warn('configure.yaml: csv_row_limit에는 1 이상의 정수나 false를 적습니다');
    delete raw.csv_row_limit;
  }

  const merge = (defaults, given, where) => {
    if (!isObject(given)) {
      warn(`configure.yaml: ${where.slice(0, -1)}에는 「이름: 값」을 적습니다`);
      given = {};
    }
    for (const k of Object.keys(given)) if (!Object.hasOwn(defaults, k)) warn(`configure.yaml: 알 수 없는 설정 ${where}${k}`);
    return Object.fromEntries(Object.entries(defaults).map(([k, d]) => [k, isObject(d) && k !== 'folders' ? merge(d, given[k] || {}, `${where}${k}.`) : given[k] ?? d]));
  };
  return merge(CONFIG_KEYS, raw, '');
}

const captionKinds = ({ number_captions: { table, graph, figure } }) => ({ 표: table, 그래프: graph, 그림: figure });

function themeStyle(theme) {
  const soft = (color, percent, base) => [`--accent: ${color}`, `--accent-soft: color-mix(in srgb, ${color} ${percent}%, ${base})`];
  const accentDark = theme.accent_dark || theme.accent;
  const rules = theme.accent ? soft(theme.accent, 14, '#ffffff') : [], dark = accentDark ? soft(accentDark, 22, '#0f1117') : [];
  if (FONTS[theme.font]) rules.push(`--font-body: ${FONTS[theme.font]}`);
  if (theme.content_width) rules.push(`--content-width: ${theme.content_width}`);
  let css = rules.length ? `:root { ${rules.join('; ')}; }\n` : '';
  if (dark.length) {
    const d = dark.join('; ') + ';';
    css += `:root[data-theme="dark"] { ${d} }\n@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { ${d} } }\n`;
  }
  return css ? `<style>\n${css}</style>` : '';
}

/** 사이트의 절대 주소. 끝에 /를 붙인다. */
function siteUrl(cfg, repo) {
  if (cfg.url) return cfg.url.replace(/\/+$/, '') + '/';
  const [owner, name] = repo.split('/'), host = `${owner.toLowerCase()}.github.io`;
  return name.toLowerCase() === host ? `https://${host}/` : `https://${host}/${name}/`;
}


// ---------------------------------------------------------------- 문서의 정보

const h1 = text => text.split('\n').find(line => line.startsWith('# '))?.slice(2).replace(/\[\^[^\]\s]+\]/g, '').trim() || null;

/** 문서 앞부분의 문단과 목록 글. 제목, 표, 코드, 각주는 뺀다. */
function description(source, env, limit = 150) {
  const tokens = parse(source, env);
  let text = '', skip = 0;
  for (const [i, t] of tokens.entries()) {
    if (['table_open', 'footnote_block_open'].includes(t.type)) skip++;
    else if (['table_close', 'footnote_block_close'].includes(t.type)) skip--;
    else if (t.type === 'inline' && tokens[i - 1]?.type === 'paragraph_open' && !skip) {
      text = `${text} ${squeeze(plainInline(t.children, env))}`.trim();
      const letters = [...text];
      if (letters.length > limit) return letters.slice(0, limit).join('').trimEnd() + '…';
    }
  }
  return text;
}

/** 메신저와 SNS에 주소를 붙였을 때 나오는 제목과 설명. */
function linkPreview(title, siteName, desc, url) {
  const tags = [['property', 'og:type', 'article'], ['property', 'og:locale', 'ko_KR'], ['property', 'og:site_name', siteName],
    ['property', 'og:title', title], ['property', 'og:url', url], ['name', 'twitter:card', 'summary'],
    ...(desc ? [['name', 'description', desc], ['property', 'og:description', desc]] : [])];
  return tags.map(([kind, key, value]) => `<meta ${kind}="${key}" content="${esc(value)}">`).join('\n');
}

const TEX = { '\\': '\\textbackslash{}', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}' };
const texEscape = s => s.replace(/[\\~^&%$#_{}]/g, c => TEX[c] ?? '\\' + c);

/** 사람이 읽을 인용문에 쓰는 주소. 한글은 그대로 두고 공백, 괄호처럼 주소를 끊는 글자만 바꾼다. */
const readableUrl = url => url.replace(/[\0-\x7f]/g, c => quote(c, ':/?=-._~'));

/** {text: 인용문, bibtex, parts}. parts는 그림과 표의 인용문을 만들 조각이다(site.js). source는 저장소 맨 위에서 본 문서의 경로다. 문서는 계속 바뀌므로 지금 판을 가리키는 주소도 넣는다. 보관한 판(version)이 없으면 GitHub의 원문이다. */
function citation({ md, source, title, siteName, authors, url, repo, commit, doi, version }) {
  version ||= commit ? `https://github.com/${repo}/blob/${commit.sha}/${source}` : '';
  const parts = {
    head: [...(authors.length ? [authors.map(paper.bare).join(', ')] : []), `「${title}」`].join('. '),
    rest: [...(siteName !== title ? [`『${siteName}』`] : []), ...(commit ? [`${commit.date} 수정`] : []), ...(doi ? [`https://doi.org/${doi}`] : [])].join('. '),
    url: readableUrl(url), version: version && readableUrl(version),
  };
  const text = [parts.head, parts.rest, parts.url].filter(Boolean).join('. ') + (version ? ` (인용한 판: ${parts.version})` : '');

  // LaTeX에서 한글 주소가 깨지지 않게 BibTeX에는 %로 바꾼 주소를 넣는다.
  const quoted = u => quote(u, ':/?=');
  const fields = [];
  if (authors.length) fields.push(['author', `{${authors.join(' and ')}}`]);
  fields.push(['title', `{{${texEscape(title)}}}`]);
  if (siteName !== title) fields.push(['howpublished', `{${texEscape(siteName)}}`]);
  if (commit) {
    const [year, month] = commit.date.split('-');
    fields.push(['year', `{${year}}`], ['month', 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')[month - 1]]);
  }
  if (doi) fields.push(['doi', `{${doi}}`]);
  fields.push(['url', `{${quoted(url)}}`]);
  if (version) fields.push(['note', `{Version: \\url{${quoted(version)}}}`]);
  // 같은 저장소의 문서끼리 겹치지 않게 경로로 만든 값을 붙인다.
  const key = [repo.split('/')[1], ...(commit ? [commit.date.slice(0, 4)] : []), sha256(md).slice(0, 6)].join('-');
  return { text, bibtex: `@misc{${key},\n${fields.map(([k, v]) => `  ${k} = ${v}`).join(',\n')}\n}`, parts: { ...parts, key } };
}

/** 제목 아래의 저자 줄과, 정보 줄의 DOI와 라이선스. 타임머신은 data-about이 붙은 것을 그때의 것으로 바꾼다(site.js). */
const aboutHtml = info => ({ byline: paper.byline(info), items: paper.items(info).map(x => x.replace(/^<\w+/, '$& data-about')).join('') });

/** 제목 아래에 놓는 저자, 최종 수정일, 변경 이력, 원문 링크, 인용 정보, 인쇄 버튼. seen은 지금 판의 {name, url}이다. */
function pageMeta({ source, repo, commit, cite, info, history, seen, retracted }) {
  const link = (kind, text) => `<a href="${esc(blobUrl(repo, 'main', source, kind))}" target="_blank" rel="noopener">${text}</a>`;
  const about = aboutHtml(info), items = [
    ...(commit ? [`<span>최종 수정 <time datetime="${commit.date}">${commit.date}</time></span>`, link('commits', '변경 이력')] : []),
    ...(history ? [`<button type="button" aria-haspopup="dialog" data-tm="${history}">타임머신</button>`] : []),
    link('blob', '원문 보기'), about.items,
    '<button type="button" aria-haspopup="dialog" data-cite>인용</button>', '<button type="button" data-print>인쇄·PDF</button>'];
  const copy = (extra = '') => `<button type="button" data-copy${extra}>복사</button>`;
  const close = '<button class="icon-btn" type="button" aria-label="닫기" data-close><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/></svg></button>';
  return `${about.byline}<div class="page-meta" data-version="${esc(seen.name)}" data-version-url="${esc(seen.url)}">${items.join('')}</div>\n`
    + `<dialog class="fb cite" id="cite" aria-labelledby="cite-title" data-parts="${esc(JSON.stringify(cite.parts))}"><div class="fb-head"><strong id="cite-title">이 문서 인용하기</strong>${close}</div>`
    + `<div>${retracted ? '<div class="retracted"><strong>철회된 문서입니다.</strong> 인용하기 전에 철회한 까닭을 확인하세요.</div>' : ''}<strong>인용문</strong>${copy(' autofocus')}<p>${esc(cite.text)}</p></div>`
    + `<div><strong>BibTeX</strong>${copy()}<pre>${esc(cite.bibtex)}</pre></div></dialog>\n`;
}


// ---------------------------------------------------------------- 본문 다듬기

const HEADING = /<h([1-6])((?: data-(?:id|n)="[^"]*")*)>(.*?)<\/h\1>/gs;

/** {body, toc: [{level, slug, text}]} */
function addHeadingIds(body) {
  const toc = [], next = slugger();
  body = body.replace(HEADING, (_, level, attrs, inner) => {
    const given = Object.fromEntries([...attrs.matchAll(/data-(id|n)="([^"]*)"/g)].map(m => [m[1], m[2]]));  // {#이름}과 절 번호(markdown.js가 넣는다)
    let text = stripTags(stripFootnoteMarks(inner)).trim();
    const slug = given.id ?? next(text);
    if (given.n) {
      text = `${given.n} ${text}`;
      inner = `<span class="sec-n">${given.n}</span> ${inner}`;
    }
    if (level === '2' || level === '3') toc.push({ level, slug, text });
    return `<h${level} id="${esc(slug)}">${inner}<a class="anchor" href="#${esc(slug)}" aria-hidden="true">#</a></h${level}>`;
  });
  return { body, toc };
}


// ---------------------------------------------------------------- 사이트의 주소와 목차

/** 한 번의 빌드에서 바뀌지 않는 것: 저장소 이름, 문서와 파일, 설정, 주소 규칙 */
class Site {
  constructor(repo, place, cfg, titles, md, other) {
    Object.assign(this, { repo, place, cfg, titles, md: new Set(md), files: new Set(other), home: null });
    this.dirs = new Set();
    for (const f of [...md, ...other]) for (let d = parent(f); d !== '.'; d = parent(d)) this.dirs.add(d);
    this.url = siteUrl(cfg, repo);
    this.hidden = new Set(cfg.nav.hide.map(normal));
  }

  /** 문서 폴더에서 본 경로 → 저장소 맨 위에서 본 경로. 저장소 밖이면 '..'로 시작한다. */
  source(p) {
    return join(this.place.prefix, p);
  }

  /** GitHub에 있는 파일의 주소 */
  github(p, commit = 'main', kind = 'blob') {
    return blobUrl(this.repo, commit, this.source(p), kind);
  }

  /** 문서의 페이지 폴더 */
  page(md) {
    if (this.home && md === this.home) return '.';
    if (this.home && md === 'README.md') return 'readme';
    return basename(md) === 'README.md' ? parent(md) : md.replace(/\.md$/, '');
  }

  pageUrl(md) {
    const page = this.page(md);
    return this.url + (page === '.' ? '' : page + '/');
  }

  /** page 폴더에서 그 문서로 가는 상대 주소(끝에 /). */
  linkTo(md, page) {
    const r = relative(this.page(md), page);
    return r === '.' ? './' : r + '/';
  }

  /** 상대 링크를 사이트 주소로 바꾼다. missing(경로)이 있으면 찾을 수 없는 링크를 그 주소로 잇고 경고하지 않는다.
   *  문서 폴더 밖의 파일은 사이트에 없으므로 GitHub의 그 파일로 잇는다. */
  rewriteLinks(body, src, { warn = () => {}, page = this.page(src), missing } = {}) {
    const target = (rel, attr) => {
      if (this.md.has(rel)) return this.linkTo(rel, page);
      if (this.dirs.has(rel) && this.md.has(join(rel, 'README.md'))) return this.linkTo(join(rel, 'README.md'), page);
      if (this.files.has(rel)) return relative(rel, page);
      if (this.dirs.has(rel)) return this.github(rel, 'main', 'tree');
      const outside = this.source(rel).startsWith('..');
      if (missing) return outside ? '#' : missing(rel);
      const kind = outside || !rel.startsWith('..') ? null : this.place.kindOf(this.source(rel));
      if (!kind) return null;
      return this.source(rel) === '.' ? `https://github.com/${this.repo}` : this.github(rel, 'main', attr === 'src' ? 'raw' : kind);
    };
    return body.replace(/(href|src)="([^"]*)"/g, (whole, attr, value) => {
      const url = unesc(value);
      if (!url || url[0] === '#' || isOutside(url)) return whole;
      const cut = url.indexOf('#'), rel = join(parent(src), unquote(cut < 0 ? url : url.slice(0, cut))), known = rel.startsWith('..') || this.md.has(rel) || this.dirs.has(rel) || this.files.has(rel);
      const to = target(rel, attr);
      if (to === null) {
        warn(`${src}: 찾을 수 없는 링크 ${url}`);
        return whole;
      }
      return `${attr}="${esc(to + (known && to !== '#' && cut >= 0 && cut < url.length - 1 ? url.slice(cut) : ''))}"`;
    }).replace(/<a href="(https?:\/\/[^"]*)"/g, '<a href="$1" target="_blank" rel="noopener"');  // 바깥 링크는 새 탭으로
  }

  /** [{title, md 또는 null, children}] */
  tree() {
    const folders = { ...FOLDER_NAMES, ...this.cfg.nav.folders }, order = this.cfg.nav.order.map(String);
    const shown = [...this.md].filter(p => !this.hidden.has(p));
    const item = (md, title = this.titles.get(md)) => ({ title, md, children: [] });
    const walk = (dir, top) => {
      const inside = shown.filter(p => top || p.startsWith(dir + '/')).map(p => ({ p, rest: top ? p : p.slice(dir.length + 1) }));
      // 확장자를 뺀 이름으로 정렬해 본문(x.md)이 보조 문서(x-연구-자료.md)보다 앞에 온다.
      const items = inside.filter(({ p, rest }) => !rest.includes('/') && rest !== 'README.md' && p !== this.home)
        .map(({ p }) => p).sort((a, b) => compare(a.slice(0, -3), b.slice(0, -3))).map(p => item(p));
      if (top && shown.includes('README.md') && this.home !== 'README.md') items.unshift(item('README.md', '소개'));
      if (top && this.home && shown.includes(this.home)) items.unshift(item(this.home));
      const sections = [];
      for (const name of [...new Set(inside.filter(({ rest }) => rest.includes('/')).map(({ rest }) => rest.split('/')[0]))].sort(compare)) {
        const sub = join(dir, name), readme = join(sub, 'README.md'), children = walk(sub, false);
        if (shown.includes(readme)) sections.push({ name, title: this.titles.get(readme), md: readme, children });
        else if (children.length) sections.push({ name, title: String(folders[name] ?? name), md: null, children });
      }
      // 절은 configure.yaml의 nav.order 순서, 나머지는 보이는 이름 순서(예: 1차 사료, 연구 문헌)로 둔다.
      const rank = ({ name, title }) => [order.includes(name) ? order.indexOf(name) : order.length, title];
      return [...items, ...sections.sort((a, b) => compareAll(rank(a), rank(b)))];
    };
    return walk('.', true);
  }

  navHtml(tree, current) {
    const page = this.page(current);
    const contains = items => items.some(x => x.md === current || contains(x.children));
    const walk = items => items.map(({ title, md, children }) => {
      const link = md ? `<a href="${this.linkTo(md, page)}"${md === current ? ' aria-current="page"' : ''}>${esc(title)}</a>` : `<span>${esc(title)}</span>`;
      if (!children.length) return `<li>${link}</li>`;
      return `<li class="section"><details${md === current || contains(children) ? ' open' : ''}><summary>${link}</summary><ul>${walk(children)}</ul></details></li>`;
    }).join('');
    return `<ul>${walk(tree)}</ul>`;
  }
}

function tocHtml(toc) {
  if (!toc.length) return '';
  return `<p class="toc-title">이 문서의 목차</p><ul>${toc.map(({ level, slug, text }) => `<li class="l${level}"><a href="#${esc(slug)}">${esc(text)}</a></li>`).join('')}</ul>`;
}


// ---------------------------------------------------------------- 이전 판

/** <link>, <script> 태그의 주소 → 무결성 해시. */
const tagUrls = tags => Object.fromEntries([...tags.matchAll(/(?:href|src)="([^"]+)"\s+integrity="([^"]+)"/g)].map(m => [m[1], m[2]]));

/** 문서의 판을 최신부터 렌더링한다. 문서가 그대로여도 펼친 표나 참고문헌이 바뀌어 보이는 글이 달라졌으면 한 판이다. seen에는 본 커밋을 모은다.
 *  저자, DOI, 라이선스도 그때의 것을 읽고, 달라졌으면 판이다.
 *  판의 sha는 그 판을 부르는 커밋이고, at은 그것이 배포된 상태다(timemachine.js의 mainline). 표와 참고문헌은 at의 것을 읽는다. */
function oldVersions(site, md, docs, seen, tables, { steps, stepOf }, show, siteName) {
  const { cfg } = site, all = [], up = site.place.prefix.replace(/[^/]+\//g, '../'), ABOUT = ['configure.yaml', ...new Set(['CITATION.cff', `${up}CITATION.cff`])];
  const draw = (v, before = null) => {
    const reads = new Set([v.path]), read = rel => {
      reads.add(nfc(rel));
      return show(v.at, rel);
    };
    const blob = (p, kind) => site.github(p, v.at, kind), own = site.github(v.path, v.sha), [data, text] = paper.frontMatter(v.source), refs = new Map();
    for (const f of text.includes('[@') ? list(cfg.bibliography) : []) {
      for (const [k, e] of bib.parse(loose(read(f) ?? Buffer.alloc(0)))[0]) if (!refs.has(k)) refs.set(k, e);
    }
    const env = { xref: new Map(), number_sections: cfg.number_sections, number_captions: captionKinds(cfg), csv_row_limit: cfg.csv_row_limit, bib: refs, md: v.path, docs: tables,
      read, fileLink: rel => blob(rel, 'raw'), old: { url: own, before } };
    const tokens = parse(text, env);
    resolveLinks(tokens, env);
    const body = addHeadingIds(render(tokens, env)).body.replace(/<img\b[^>]*>/g, m =>
      gone(own, { tag: 'span', alt: unesc(m.match(/\balt="([^"]*)"/)?.[1] ?? '').trim() }));
    const html = site.rewriteLinks(body, v.path, { page: site.page(md), missing: blob });
    for (const f of ABOUT) reads.add(f);
    const info = oldInfo(rel => show(v.at, rel), ABOUT.slice(1), data);
    // key와 who는 보이는 것이 같은지 볼 때 쓴다. 본문의 주소에는 커밋이 들어 있어 뺀다.
    return { ...v, html, reads, info, name: plainTitle(h1(text) ?? basename(v.path, '.md')), key: html.replace(/ (href|src|data-key)="[^"]*"/g, ''), who: JSON.stringify(info), codes: parse(text).filter(t => t.type === 'fence' && REMOVED.test(t.info)).map(t => t.content) };
  };
  const textOf = (sha, p) => {
    const data = show(sha, p);
    return data && loose(data).replaceAll('\r\n', '\n');
  };

  // PR에서 숨긴 커밋이 있으면 병합한 상태에 그 내용이 들어 있으므로, 그 PR의 판은 저마다의 커밋에서 읽고 병합은 보이지 않는다.
  const hidden = cfg.time_machine.hide_commits.map(c => String(c).toLowerCase()), isHidden = sha => hidden.some(h => sha.startsWith(h));
  const closed = new Set(hidden.length ? [...stepOf].filter(([sha]) => isHidden(sha)).map(([, i]) => i) : []);
  const commits = Map.groupBy(timemachine.revisions(docs, nfc(md)).toReversed(), c => stepOf.get(c.sha));
  let now = null, edited = '';  // 앞 상태의 본문과, 문서를 마지막으로 고친 때
  for (let i = Math.min(...commits.keys()); i < steps.length; i++) {
    const step = steps[i], own = commits.get(i) ?? [], dirty = now ? [...now.reads].filter(f => step.touched.has(f)) : [];
    if (!own.length && !dirty.length) continue;
    let look = !own.length || step.merge;
    for (const { sha, date, title, path } of own) {
      seen.add(sha);
      const source = textOf(sha, path);
      if (!source && source !== '') continue;
      if (source === now?.source) {  // 이름만 바꿈
        now.path = path;
        look = true;
        continue;
      }
      edited = date;
      now = draw({ sha, date, edited, title, path, source, at: closed.has(i) ? sha : step.sha });
      all.push({ ...now });
    }
    // 데이터만 바뀌었거나, 여러 갈래가 합쳐져 커밋 하나하나와 다른 글이 되었을 수 있다.
    const source = now && look ? textOf(step.sha, now.path) : null;
    if (source === null) continue;
    const { sha, date, title } = step, next = draw({ sha, date, edited: source === now.source ? edited : date, title, path: now.path, source, at: sha });
    if (next.key !== now.key || next.who !== now.who) {
      seen.add(sha);
      if (source === now.source) next.what = next.key === now.key ? '저자 정보 수정' : dirty.every(f => f.endsWith('.bib') || ABOUT.includes(f)) ? '참고문헌 수정' : '데이터 수정';
      edited = next.edited;
      all.push({ ...next });
    }
    now = next;
  }
  const versions = all.reverse().filter((v, i) => !i || !isHidden(v.sha) && !(v.sha === steps[stepOf.get(v.sha)].sha && closed.has(stepOf.get(v.sha))));
  for (const v of versions) {
    const { text, bibtex } = citation({ md, source: site.source(v.path), title: v.name, siteName, authors: v.info.authors.map(a => a.name), url: site.pageUrl(md), repo: site.repo,
      commit: { sha: v.sha, date: v.edited.slice(0, 10) }, doi: v.info.doi, version: `${site.pageUrl(md)}?v=${v.sha.slice(0, 10)}` });
    v.about = { ...aboutHtml(v.info), cite: text, bibtex };
  }
  // 없앤 블록이 바로 앞 판과 달라졌는지 적는다.
  return versions.map((v, i) => v.codes.length && versions[i + 1] ? { ...v, html: draw(v, versions[i + 1].codes).html } : v);
}


// ---------------------------------------------------------------- 역링크

const PLACES = /<h([1-6]) id="([^"]*)">(.*?)<\/h\1>|<li id="(fn(\d+))"|(<a class="ref-cite"[^>]*>[^<]*<\/a>)|<a\b[^>]*?\bhref="([^"]*)"/gs;
const CITE = /<a class="ref-cite" href="#ref-([^"]*)">([^<]*)<\/a>/g;

/** 완성된 본문에서 {docs: 가리킨 문서 → 절 목록, cites: 인용한 문헌의 키 → 인용한 자리 목록}. 절은 {slug, name}이고 첫 제목 앞이면 둘 다 비어 있다.
 *  인용한 자리는 {id: citeIds가 붙이는 이름, name: 절 이름, at: 쪽수 같은 말}이다. yearOf(키)는 본문 인용에 나오는 연도다. */
function mentions(body, page, mdOf, yearOf) {
  const docs = new Map(), cites = new Map(), top = { slug: '', name: '' };
  let here = top;
  const cite = html => {
    for (const [, k, text] of html.matchAll(CITE)) {
      const key = unesc(k), said = unesc(text), year = yearOf(key), from = said.startsWith(year) ? 0 : said.indexOf(`, ${year}`) + 2;
      if (!cites.has(key)) cites.set(key, []);
      cites.get(key).push({ id: citeId(key, cites.get(key).length + 1), name: here.name, at: said.slice(from + year.length).replace(/^, /, '') });
    }
  };
  for (const [, level, id, inner, note, n, cited, href] of body.matchAll(PLACES)) {
    let urls = [href ?? ''];
    if (cited) cite(cited);
    if (level) {
      here = level === '1' ? top : { slug: unesc(id), name: stripTags(stripFootnoteMarks(inner.replace(/<a class="anchor".*?<\/a>/gs, ''))).trim() };
      urls = [...inner.matchAll(/href="([^"]*)"/g)].map(m => m[1]);  // 제목 안에 건 링크도 센다.
      cite(inner);
    } else if (note) {
      here = { slug: note, name: `각주 ${n}` };
      urls = [];
    }
    for (const url of urls.map(u => unesc(u))) {
      const path = unquote(url.split(/[?#]/)[0]);
      if (!path.endsWith('/') || isOutside(url)) continue;
      const key = mdOf.get(join(page, path));
      if (!key) continue;
      if (!docs.has(key)) docs.set(key, []);
      if (!docs.get(key).includes(here)) docs.get(key).push(here);
    }
  }
  return { docs, cites };
}

const citeId = (key, n) => `cite-${key}-${n}`;

/** 본문의 인용마다 이름을 붙인다. 번호는 mentions와 같이 문헌마다 나온 순서다. */
function citeIds(text) {
  const seen = new Map();
  return text.replace(CITE, (whole, k) => {
    seen.set(k, (seen.get(k) ?? 0) + 1);
    return whole.replace('<a ', `<a id="${citeId(k, seen.get(k))}" `);
  });
}

/** 이 문서를 언급한 문서 목록. found는 [{url, title, places}]. */
function backlinksHtml(found) {
  if (!found.length) return '';
  const rows = found.map(({ url, title, places }) => {
    const named = places.filter(p => p.slug);
    const links = named.slice(0, 3).map(p => `<a href="${esc(url)}#${esc(quote(p.slug))}">${esc(p.name)}</a>`).join(', ');
    return `<li><a href="${esc(url)}">${esc(title)}</a>${links && `<span> › ${links}${named.length > 3 ? ` 외 ${named.length - 3}곳` : ''}</span>`}</li>\n`;
  }).join('');
  return `<section class="backlinks" aria-labelledby="backlinks-title">\n<h2 id="backlinks-title">이 문서를 언급한 문서</h2>\n<ul>\n${rows}</ul>\n</section>`;
}

/** 문헌 아래에 붙는, 이 문서와 다른 문서에서 인용한 자리. */
function citedByHtml(own, others) {
  const links = (url, places) => places.map(({ id, name, at }) => `<a href="${esc(url)}#${esc(quote(id))}">${esc([name || '첫머리', at].filter(Boolean).join(', '))}</a>`).join(' · ');
  return (own.length ? `<span class="cited-by">인용한 곳: ${links('', own)}</span>` : '')
    + (others.length ? `<span class="cited-by">이 문헌을 인용한 다른 문서: ${others.map(({ url, title, places }) => `<a href="${esc(url)}">${esc(title)}</a> › ${links(url, places)}`).join(', ')}</span>` : '');
}


// ---------------------------------------------------------------- 검색

/** 검색 색인의 한 문서. u 주소, t 제목, x 본문, s 절 목록([앵커, 절 제목, x에서 시작하는 곳]).
 *  보관한 지난 판(v/)의 site.js도 이 색인을 읽으므로 u, t, x의 뜻은 바꾸지 않는다. */
function searchEntry(url, title, body) {
  const clean = s => squeeze(stripTags(stripFootnoteMarks(s).replaceAll('aria-hidden="true">#</a>', '></a>')));
  body = body.replace(/<table class="csv-data">.*?<\/table>/gs, '').replace(/<!--rs-nb-->.*?<!--\/rs-nb-->/gs, '');
  const marks = [...body.matchAll(/<h([1-6]) id="([^"]*)">(.*?)<\/h\1>/gs)].filter(m => m.index).map(m => ({ at: m.index, slug: unesc(m[2]), name: clean(m[3]) }));
  const notes = body.match(/<section class="footnotes".*?<li id="([^"]*)"/s);
  if (notes) marks.push({ at: notes.index, slug: unesc(notes[1]), name: '각주' });
  marks.sort((a, b) => a.at - b.at);
  marks.unshift({ at: 0, slug: '', name: '' });
  let text = '';
  const sections = marks.map(({ at, slug, name }, i) => {
    const part = clean(body.slice(at, marks[i + 1]?.at));
    if (text && part) text += ' ';
    const start = text.length;
    text += part;
    return [slug, name, start];
  });
  return { u: url, t: title, x: text, s: sections };
}


// ---------------------------------------------------------------- 빌드

/** 문서 폴더(docs)로 사이트를 out에 만든다. 잘못이 하나라도 있으면 false를 돌려준다.
 *  endpoint: 제안 접수처 주소. 비우면 제안하기 버튼을 넣지 않는다.  archive: 지난 판을 모아 둔 폴더. 적으면 바뀐 문서의 판을 더하고 사이트의 v/에 넣는다.
 *  base: 견줄 커밋. 적으면 그 뒤로 바뀐 데이터를 쓴 절을 알린다.
 *  stills가 false면 인쇄용 정적 그림을 만들지 않는다.  quiet: 잘못과 알림만 적는다. */
export async function build({ docs, repo, endpoint = '', out, archive = null, base = null, stills = true, quiet = false }) {
  docs = resolve(docs);
  out = resolve(out);
  if (!statSync(docs, { throwIfNoEntry: false })?.isDirectory()) throw new Problem(`${docs} 폴더가 없습니다`);
  if ((docs + sep).startsWith(out + sep)) throw new Problem(`${out}에는 문서가 있어 사이트를 만들 수 없습니다(만들기 전에 비우는 폴더입니다)`);
  const warnings = [], notices = [], snaps = [];  // warnings: 하나라도 있으면 빌드가 실패한다  notices: 알리기만 한다
  const warn = w => warnings.push(w), notice = w => notices.push(w);
  const cfg = loadConfig(docs, warn, notice), tm = cfg.time_machine;

  const { md: mdList, other } = collect(docs);
  const front = new Map(), sources = new Map(), titles = new Map();
  for (const md of mdList) {
    const [data, text] = paper.frontMatter(readText(path(docs, md)));
    front.set(md, data);
    sources.set(md, text);
    titles.set(md, h1(text) ?? basename(md, '.md'));
  }
  const site = new Site(repo, repoPlace(docs), cfg, titles, mdList, other), { files } = site;
  if (cfg.home) {
    site.home = normal(cfg.home);
    if (!site.md.has(site.home)) {
      warn(`configure.yaml: home 문서 ${site.home}가 없습니다`);
      site.home = null;
    }
  }
  checkPages(site, mdList);
  if (!mdList.some(md => site.page(md) === '.')) notice('첫 화면이 없습니다. README.md를 만들거나 configure.yaml의 home에 첫 화면으로 쓸 문서를 적으세요');
  for (const [name, hide] of [['nav', cfg.nav.hide], ['time_machine', tm.hide]]) {
    for (const h of hide) if (!site.md.has(normal(h))) warn(`configure.yaml: ${name}.hide의 ${h}가 없습니다`);
  }
  for (const c of tm.hide_commits) {
    if (typeof c !== 'string' || !/^[0-9a-f]{7,40}$/i.test(c)) warn(`configure.yaml: time_machine.hide_commits에는 커밋 해시를 7자 이상, 따옴표로 감싸 적습니다: ${c}`);
  }
  const corrected = corrections.read(cfg.corrections, site.md, warn), about = Map.groupBy(corrected, c => c.doc);
  // 사용자 CSS와, 그 안에서 부르는 글꼴과 이미지. 판을 보관할 때 함께 담는다.
  let css = null;
  if (cfg.theme.css !== null) {
    const given = cfg.theme.css;
    if (typeof given !== 'string' || isOutside(given) || suffix(given) !== '.css') warn('configure.yaml: theme.css에는 저장소 안의 .css 파일 하나를 적습니다');
    else if (!files.has(normal(given))) warn(`configure.yaml: theme.css 파일 ${given}가 없습니다(_나 .으로 시작하는 파일과 폴더는 사이트에 넣지 않습니다)`);
    else css = normal(given);
  }
  const aliases = loadAliases(cfg.search_aliases, docs, warn, notice), aliasText = JSON.stringify(aliases);
  const cssFiles = css ? [...filesFrom([css], p => files.has(p), p => readFileSync(path(docs, p)))].sort(compare) : [];
  const siteName = String(cfg.title || titles.get('README.md') || repo.split('/')[1]), tree = site.tree();
  const footer = (cfg.footer ? `<div>${MD.render(cfg.footer)}</div>` : '') + POWERED_BY;
  // 배포마다 바뀌는 자산 주소(브라우저가 예전 CSS·JS를 쓰지 않게)
  const digest = createHash('sha256').update(JSON.stringify(cfg));
  for (const f of filesIn(path(HERE, 'assets')).sort(compare)) digest.update(readFileSync(path(HERE, 'assets', f)));
  for (const f of cssFiles) digest.update(readFileSync(path(docs, f)));
  const ver = digest.digest('hex').slice(0, 10);
  let template = readFileSync(path(HERE, 'template.html'), 'utf8');
  // 접수처가 없으면 제안하기 버튼과 모달을 넣지 않는다.
  if (!endpoint) template = template.replace(/[ \t]*<!-- feedback:start -->[^]*?<!-- feedback:end -->\n?/g, '');

  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  cpSync(path(HERE, 'assets'), path(out, 'assets'), { recursive: true });
  for (const f of other) cpSync(path(docs, f), path(out, f), { preserveTimestamps: true, dereference: true });

  const commits = lastCommits(docs), refs = loadBibliography(list(cfg.bibliography), docs, warn);
  const commitOf = md => commits.get(nfc(md)) ?? null;
  let vault = null;
  if (archive) {
    const head = headCommit(docs);
    if ([...mdList, ...other].some(p => p.split('/')[0] === 'v')) warn('지난 판을 보관하려면 맨 위에 v 폴더가 없어야 합니다(보관한 판의 주소로 씁니다)');
    else if (!head) warn('지난 판을 보관하려면 git 저장소여야 합니다');
    else vault = new Archive(resolve(archive), out, head, site.url, files);
  }
  // 목차에서 뺀 문서는 사이트맵과 피드에도 넣지 않는다. 문서 저장소에 같은 이름의 파일이 있으면 그것을 그대로 둔다.
  const hasFeed = cfg.feed && mdList.some(md => !site.hidden.has(md) && commitOf(md));

  const read = rel => files.has(rel) ? readFileSync(path(docs, rel)) : null;
  datadict.checkAll(other, read, p => existsSync(path(docs, p)), notice);

  // 다른 문서의 번호를 참조할 수 있게, 모든 문서를 읽어 번호를 매긴 다음 본문을 만든다.
  const tables = new Map(), docsRead = mdList.map(md => {
    const source = sources.get(md), page = site.page(md), title = plainTitle(titles.get(md));
    const env = { xref: new Map(), docs: tables, number_sections: cfg.number_sections, number_captions: captionKinds(cfg), csv_row_limit: cfg.csv_row_limit, warn, notice, bib: refs,
      read, has: rel => files.has(rel) || site.md.has(rel) || site.dirs.has(rel), page, md, snaps };
    checkBlocks(md, source, warn);
    for (const mark of missingFootnotes(source)) warn(`${md}: 내용이 없는 각주 ${mark}`);
    const tokens = parse(source, env);
    tables.set(md, { title, xref: env.xref });
    return { md, source, page, title, env, tokens };
  });
  for (const d of docsRead) Object.assign(d, scan(d.tokens, d.env, p => files.has(p), read));
  // 데이터가 바뀐 소식. 숨긴 커밋은 빼고, 목차에서 뺀 문서에만 쓰인 데이터는 알리지 않는다.
  const changes = [], usedIn = Map.groupBy(docsRead.filter(d => !site.hidden.has(d.md)).flatMap(d => [...new Set(d.uses.map(u => u.file))].map(file => ({ file, d }))), x => x.file);
  for (const [file, list] of hasFeed ? usedIn : []) {
    if (!commitOf(file)) continue;  // 커밋하지 않은 파일
    const pages = list.map(({ d }) => ({ title: d.title, url: quote(site.pageUrl(d.md), ':/') }));
    for (const v of timemachine.revisions(docs, file)) {
      if (v.how === 'renamed' || tm.hide_commits.some(c => v.sha.startsWith(String(c).toLowerCase()))) continue;
      changes.push({ ...v, file: v.path, pages, url: `https://github.com/${repo}/commit/${v.sha}` });
    }
  }
  const bodies = new Map();
  for (const d of docsRead) {
    resolveLinks(d.tokens, d.env);
    const { body, toc } = addHeadingIds(render(d.tokens, d.env));
    for (const slug of new Set([...body.matchAll(/<h[1-6] id="([^"]+)"/g)].map(m => m[1]))) {
      if (d.env.xref.has(slug) && body.split(` id="${slug}"`).length > 2) warn(`${d.md}: 이름 ${slug}: 절 제목의 주소와 겹칩니다`);
    }
    d.toc = toc;
    d.body = site.rewriteLinks(body, d.md, { warn });
    bodies.set(d.md, d.body);
  }
  for (const { env } of docsRead) {
    for (const { md, name, where } of env.places ?? []) if (!bodies.get(md).includes(` id="${esc(name)}"`)) notice(`${where}${md}에 ${name}이라는 자리가 없습니다`);
  }

  /** 어느 페이지나 같은 값. root는 사이트 맨 위로 가는 상대 주소다. */
  const common = root => ({
    site_name: esc(siteName), root, ver, aliases: aliases.length ? sha256(aliasText).slice(0, 8) : '', repo: esc(repo), endpoint: esc(endpoint.replace(/\/+$/, '')), csv_rows: cfg.csv_row_limit || '', repo_url: esc(`https://github.com/${repo}`),
    theme_style: themeStyle(cfg.theme), default_theme: ['light', 'dark'].includes(cfg.theme.default) ? cfg.theme.default : '', html_class: cfg.theme.animation ? '' : ' no-motion',
    footer: `<footer class="site-footer">${footer}${corrected.length ? `<p class="feed-link"><a href="${root}${corrections.PAGE}/">정정과 철회</a></p>` : ''}${hasFeed ? `<p class="feed-link"><a href="${root}feed.xml">Atom 피드</a></p>` : ''}${changes.length ? `<p class="feed-link"><a href="${root}data-feed.xml">데이터 피드</a></p>` : ''}</footer>`,
    custom_css: css ? `<link rel="stylesheet" href="${root}${esc(quote(css))}?v=${ver}">` : '',
  });
  const feedLink = root => (hasFeed ? `\n<link rel="alternate" type="application/atom+xml" title="${esc(siteName)}" href="${root}feed.xml">` : '')
    + (changes.length ? `\n<link rel="alternate" type="application/atom+xml" title="${esc(siteName)}: 데이터 변경" href="${root}data-feed.xml">` : '');
  if (aliases.length) writeFileSync(path(out, 'assets/aliases.json'), aliasText);
  const fill = (text, values) => text.replace(/\$(?:\{(\w+)\}|(\w+))/g, (_, a, b) => values[a ?? b]);
  for (const d of docsRead) {
    const { md, page, title, body, source, env } = d, data = front.get(md), commit = d.commit = commitOf(md);
    const hasMath = body.includes('class="math '), root = page === '.' ? './' : '../'.repeat(page.split('/').length);
    d.info = paper.read(cfg, data, Object.keys(data).length ? md : 'configure.yaml', warn);
    d.authors = d.info.authors.map(a => paper.bare(a.name));
    d.url = quote(site.pageUrl(md), ':/');
    d.summary = description(source, { number_sections: cfg.number_sections, bib: refs, md, xref: new Map() });
    d.extra = linkedFiles(md, source, docs, files);
    // 제목 바로 아래에 둔다. 제목으로 시작하지 않는 문서면 맨 위에 둔다.
    const cut = body.startsWith('<h1') ? body.indexOf('</h1>') + '</h1>\n'.length : 0;
    const values = {
      ...common(root), title: esc(titles.get(md)), toc: tocHtml(d.toc), nav: site.navHtml(tree, md),
      link_preview: linkPreview(title, siteName, d.summary, d.url) + paper.head(d.info, title, d.url, commit?.date)
        + feedLink(root),
      content: body.slice(0, cut) + META_MARK + body.slice(cut),
      doc_path: esc(site.source(md)), math_css: hasMath ? MATH_CSS : '',
      math_js: (hasMath ? MATH_JS : '') + (body.includes('<pre class="mermaid">') ? MERMAID_JS : '') + (body.includes('class="js-run"') ? EMBED_START : ''),
    };
    write(path(out, page, 'index.html'), fill(template, values));
    d.search = searchEntry(page === '.' ? '' : page + '/', titles.get(md), body);
  }

  const incomplete = await fillSnaps(out, repo, snaps, notice, stills);
  if (![...bodies.values()].some(body => body.includes(MAP_MARK))) {
    for (const name of ['map.js', 'land.json']) rmSync(path(out, 'assets', name));  // 지도가 없는 사이트에는 넣지 않는다
  }

  // 이 문서를 언급한 문서와, 같은 문헌을 인용한 문서. 목차에서 뺀 문서가 언급한 것은 세지 않는다.
  const linked = new Map(), cited = new Map();
  if (cfg.backlinks) {
    const mdOf = new Map(docsRead.map(d => [d.page, d.md]));
    for (const d of docsRead) {
      const found = mentions(d.body, d.page, mdOf, key => bib.year(refs.get(key)) + (d.env.suffix?.get(key) ?? ''));
      d.cites = found.cites;
      if (site.hidden.has(d.md)) continue;
      for (const [all, some] of [[linked, found.docs], [cited, found.cites]]) {
        for (const [key, places] of some) all.set(key, [...(all.get(key) ?? []), { md: d.md, title: d.title, places }]);
      }
    }
  }
  // 인용 정보에는 이 본문의 판이 들어가므로, 본문이 완성된 뒤에 넣는다.
  const seen = new Set(), libs = { math: tagUrls(MATH_CSS + MATH_JS), mermaid: tagUrls(MERMAID_JS) }, tmHidden = tm.hide.map(normal);
  const line = tm.enabled && commits.size ? timemachine.mainline(docs) : null, showOnce = line && timemachine.reader(docs, line);
  // 정정한 판의 주소. 보관한 판, 타임머신의 판, GitHub의 그 커밋 순서로 찾는다.
  const past = new Map(), versionUrl = page => (md, c) => {
    const at = site.page(md), kept = vault?.index[at]?.find(v => v.version.startsWith(c.slice(0, 10)) || v.commit.startsWith(c));
    if (kept) return quote(relative(join('v', kept.version, at), page)) + '/';
    const seen = past.get(md)?.find(v => v.sha.startsWith(c));
    return seen ? `${site.linkTo(md, page)}?v=${seen.sha.slice(0, 10)}` : `https://github.com/${repo}/tree/${c}`;
  };
  const linksFrom = page => ({ version: versionUrl(page), link: md => `<a href="${esc(quote(site.linkTo(md, page)))}">${esc(plainTitle(titles.get(md)))}</a>` });
  const record = recorder(docs, out, tm.hide_commits.map(c => String(c).toLowerCase()), seen);
  // AI 도구가 페이지에서 Markdown과 llms.txt를 찾게 한다. 저장소에 llms.txt를 직접 두었으면 그것을 그대로 둔다.
  const discovery = page => cfg.llms ? `<link rel="alternate" type="text/markdown" href="index.md">\n<link rel="describedby" href="${page === '.' ? '' : '../'.repeat(page.split('/').length)}llms.txt">\n` : '';
  const titleText = md => plainTitle(titles.get(md));
  for (const d of docsRead) {
    const { md, page, title, commit, info } = d, dest = path(out, page, 'index.html');
    let history = '', now = '', text = readFileSync(dest, 'utf8'), pinned = '';
    // 기록이 일부만 있으면(commits가 비면) 만들지 않는다.
    let rows = false;  // 인용한 판에서도 표의 행을 찾을 수 있는가. 이 기능이 없던 때에 보관한 판에서는 찾지 못한다
    const rowKeys = html => (html.match(/ data-key="[\d,]+"/g) ?? []).join();
    const open = tm.enabled && commits.size && !tmHidden.includes(md);  // 옛 내용을 보여도 되는 문서
    if (open) {
      const versions = oldVersions(site, md, docs, seen, tables, line, showOnce, siteName);
      past.set(md, versions);
      if (versions.length > 1) history = timemachine.write(path(out, page, '_history'), versions, libs);
      // 판이 하나뿐이어도 나중에 바뀌면 이 주소로 지금 판이 열린다.
      now = versions[0]?.sha ?? commit?.sha ?? '';
      rows = !!versions.length && rowKeys(versions[0].html) === rowKeys(d.body);
      if (now) pinned = `${site.pageUrl(md)}?v=${now.slice(0, 10)}`;
    }
    let kept = null;
    if (vault) {
      kept = vault.version(page, text.slice(text.indexOf('<article'), text.lastIndexOf('</article>')), d.extra, { body: d.body, incomplete: incomplete.has(page), text });
      pinned = vault.url(page, kept.version);
      rows = kept.isNew || rowKeys(vault.html(page, kept.version)) === rowKeys(d.body);
    }
    const cite = citation({ md, source: site.source(md), title, siteName, authors: info.authors.map(a => a.name), url: site.pageUrl(md), repo, commit, doi: info.doi, version: pinned });
    if (rows && rowKeys(d.body)) cite.parts.rows = true;
    // 문장을 골라 보낸 제안에 남길 판. 판의 주소가 없으면 GitHub의 그 커밋으로 잇는다.
    const sha = now || commit?.sha;
    const version = sha ? { name: sha.slice(0, 7), url: quote(pinned || `https://github.com/${repo}/blob/${sha}/${site.source(md)}`, ':/?=%') } : { name: '', url: '' };
    // 정정한 사실을 적는 것만으로는 새 판이 생기지 않게, 본문의 판을 정한 뒤에 넣는다.
    const said = about.get(md) ?? [];
    text = replaceOnce(text, META_MARK, corrections.banner(said, linksFrom(page)) + pageMeta({ source: site.source(md), repo, commit, cite, info, history, seen: version, retracted: said.some(c => c.type === 'retraction') }));
    // 본문의 판을 정한 뒤에 넣는다. 날짜를 적는 것만으로는 새 판이 생기지 않는다.
    text = addDataDates(text, page, site, docs, commitOf, open ? record : () => '');
    if (kept?.isNew) vault.save(page, kept.version, replaceOnce(text, BACKLINKS_MARK, ''), [...d.extra, ...cssFiles]);
    // 다른 문서가 바뀌었다고 이 문서의 새 판이 생기지 않게, 판을 정하고 보관한 뒤에 넣는다.
    const others = found => (found ?? []).filter(x => x.md !== md).map(x => ({ ...x, url: site.linkTo(x.md, page) }));
    text = replaceOnce(text, BACKLINKS_MARK, evidence(d, docsRead, site, read, cfg.backlinks) + backlinksHtml(others(linked.get(md))));
    if (cfg.backlinks) text = citeIds(text).replace(/(<li id="ref-([^"]+)">.*?)(<\/li>)/g, (_, row, key, end) => row + citedByHtml(d.cites.get(unesc(key)) ?? [], others(cited.get(unesc(key)))) + end);
    // 보관한 판이 지금의 Markdown을 가리키지 않게, 보관한 뒤에 넣는다.
    writeFileSync(dest, replaceOnce(text, '</head>', `${discovery(page)}</head>`));
    if (cfg.llms) write(path(out, llms.markdownPath(page)), llms.page(site, d, { url: d.url, version: cite.parts.version, said, title: titleText }));
  }
  // 보관한 판이 이 페이지를 가리키므로, 판을 보관하면 알린 것이 없어도 만든다.
  if (corrected.length || vault) {
    const page = corrections.PAGE, links = linksFrom(page), summaries = new Map(docsRead.map(d => [d.md, d.summary]));
    const groups = [...about].filter(([md]) => !site.hidden.has(md)).map(([md, list]) => ({ id: corrections.anchorOf(site.page(md)), title: site.md.has(md) ? links.link(md) : esc(md), list }));
    const plainTemplate = template.replace(/[ \t]*<!-- feedback:start -->[^]*?<!-- feedback:end -->\n?/g, '');
    write(path(out, page, 'index.html'), replaceOnce(fill(plainTemplate, { ...common('../'), endpoint: '', title: '정정과 철회', toc: '', nav: site.navHtml(tree, `${page}.md`), link_preview: feedLink('../'),
      content: corrections.pageBody(groups, links, md => summaries.get(md)), doc_path: '', math_css: '', math_js: '' }), BACKLINKS_MARK, ''));
  }
  if (tm.enabled && commits.size) {
    for (const c of tm.hide_commits) {
      if (typeof c === 'string' && ![...seen].some(s => s.startsWith(c.toLowerCase()))) warn(`configure.yaml: time_machine.hide_commits의 ${c}는 문서나 데이터의 판이 아닙니다`);
    }
  }
  vault?.publish();
  writeFileSync(path(out, 'assets/search.json'), JSON.stringify(docsRead.filter(d => !site.hidden.has(d.md)).map(d => d.search)));
  const shown = docsRead.filter(d => !site.hidden.has(d.md));
  if (cfg.llms && files.has('llms.txt')) {
    if (corrected.length) notice('llms.txt를 직접 두었으므로 정정과 철회가 자동으로 적히지 않습니다. 정정 이력(_corrections/) 링크를 적어 두세요');
  } else if (cfg.llms) {
    const byMd = new Map(shown.map(d => [d.md, d])), inOrder = items => items.flatMap(x => [...(x.md ? [byMd.get(x.md)] : []), ...inOrder(x.children)]);
    writeFileSync(path(out, 'llms.txt'), llms.index(site, { siteName, summary: docsRead.find(d => d.page === '.')?.summary, docs: inOrder(tree), about, title: titleText,
      bibliography: list(cfg.bibliography).map(normal), corrections: corrected.length ? corrections.PAGE : null, read }));
  }
  if (!files.has('sitemap.xml')) writeFileSync(path(out, 'sitemap.xml'), feed.sitemap(shown));
  if (hasFeed && !files.has('feed.xml')) {
    writeFileSync(path(out, 'feed.xml'), feed.atom(shown.filter(d => d.commit), siteName, quote(site.url, ':/'), repo.split('/')[0]));
  }
  if (changes.length && !files.has('data-feed.xml')) writeFileSync(path(out, 'data-feed.xml'), feed.dataAtom(changes, siteName, quote(site.url, ':/'), repo.split('/')[0]));
  writeFileSync(path(out, '.nojekyll'), '');
  size.report(out, !!vault, { notice, warn, say: quiet ? () => {} : s => console.log(s) });

  if (base) report(review(docs, base, docsRead, { number_sections: cfg.number_sections, number_captions: captionKinds(cfg), bib: refs }), notice, s => console.log(s));

  const github = !!process.env.GITHUB_ACTIONS;
  for (const w of notices) console.log(github ? `::warning::${w}` : `알림: ${w}`);  // GitHub Actions에서는 실행 요약에 경고로 보인다.
  for (const w of warnings) {
    console.error('경고:', w);
    // 실행 요약과 PR의 Checks에 오류로 보인다.
    if (github) console.log('::error::' + w.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A'));
  }
  if (!quiet) console.log(`${mdList.length}개 문서, ${other.length}개 파일 → ${out}`);
  return !warnings.length;
}
