// 문서의 Markdown을 읽고 HTML로 바꾼다. GitHub과 같은 표준(CommonMark + 표·취소선·자동 링크)에
// 수식, 각주, 알림 상자, 체크리스트, 상호 참조와 인용, 파일 펼치기를 더한다.
import MarkdownIt from 'markdown-it';
import footnotes from 'markdown-it-footnote';
import { SaxesParser } from 'saxes';
import * as bib from './bib.js';
import * as csvtable from './csvtable.js';
import * as datadict from './datadict.js';
import dollarmath from './dollarmath.js';
import * as notebook from './notebook.js';
import { decode, esc, githubSlug, isObject, isOutside, join, loose, parent, parseJson, Problem, quote, relative, squeeze, stripFootnoteMarks, stripTags,
  suffix, unquote, W, words } from './text.js';

// 수식: 빌더는 TeX를 그대로 span/div.math에 담고, 브라우저에서 KaTeX가 그린다(수식이 있는 페이지만 KaTeX를 불러온다).
export const MD = new MarkdownIt('commonmark', { html: true, linkify: true }).enable(['table', 'strikethrough', 'linkify']).use(dollarmath).use(footnotes);
MD.linkify.set({ fuzzyLink: true });  // https:// 없이 적은 주소(example.com)도 링크로 만든다
// 각주: GitHub과 같이 [^이름]과 [^이름]: 내용만 받는다(GitHub에 없는 ^[내용]은 받지 않는다).
MD.disable('footnote_inline');
const rules = MD.renderer.rules;
const Token = MD.parse('가', {})[0].constructor;

export const parse = (text, env = {}) => MD.parse(text, env);
export const render = (tokens, env) => MD.renderer.render(tokens, MD.options, env);
const renderInline = (children, env) => MD.renderer.renderInline(children, MD.options, env);
/** 줄 안의 내용을 표시 없는 글로. */
export const plainInline = (children, env) => stripTags(stripFootnoteMarks(renderInline(children, env)));
export const plainTitle = title => stripTags(MD.renderInline(title)).trim();

const token = (type, tag, nesting, props = {}) => Object.assign(new Token(type, tag, nesting), props);
const htmlBlock = (content, level = 0) => token('html_block', '', 0, { content, block: true, level });
const setMeta = (t, props) => { t.meta = { ...t.meta, ...props }; };
const lineOf = t => t.map ? t.map[0] + 1 : 0;
const nothing = () => {};
const warnOf = env => env.warn ?? nothing;
const noticeOf = env => env.notice ?? nothing;

const plainFence = rules.fence;
rules.fence = (tokens, idx, options, env, self) => {
  const t = tokens[idx], label = t.meta?.label;
  const { kind, opts } = blockInfo(t.info);
  if (kind === 'math') return equation(t.content, opts.id, label);
  if (kind === 'mermaid') {
    // Mermaid(순서도, xychart 등): 원문을 pre.mermaid에 담고 브라우저에서 Mermaid가 그린다.
    const pre = `<pre class="mermaid">${esc(t.content)}</pre>`;
    return Object.keys(opts).length ? figure(pre, opts, label) : pre + '\n';
  }
  if (REMOVED.test(t.info) && env.old) {
    const changed = env.old.before !== null && !env.old.before.includes(t.content);
    return `<div class="tm-fig">${gone(env.old.url, { changed })}</div>\n`;
  }
  if (t.info.trim().toLowerCase() === 'geojson' && env.xref) {
    // GitHub과 같이 블록에 적은 GeoJSON을 지도로 그린다.
    try {
      checkGeojson(t.content);
      return embedBox(env, { kind: 'map', line: lineOf(t), text: t.content });
    } catch (e) {
      if (!(e instanceof Problem)) throw e;
      warnOf(env)(`${env.md}: geojson 블록(${lineOf(t)}행): ${e.message}`);
    }
  }
  return plainFence(tokens, idx, options, env, self);
};

const noteOf = t => ({ n: t.meta.id + 1, sub: t.meta.subId || 0 });

rules.footnote_ref = (tokens, idx) => {
  const { n, sub } = noteOf(tokens[idx]);
  return `<sup class="footnote-ref"><a href="#fn${n}" id="fnref${n}${sub ? `-${sub + 1}` : ''}" aria-label="각주 ${n}">${n}</a></sup>`;
};
rules.footnote_anchor = (tokens, idx) => {
  // 같은 각주를 여러 번 달았으면 되돌아가는 링크도 그만큼 나온다. 뒤의 글자는 iOS가 이모지로 바꾸지 않게 한다.
  const { n, sub } = noteOf(tokens[idx]);
  return ` <a href="#fnref${n}${sub ? `-${sub + 1}` : ''}" class="footnote-backref" `
    + `aria-label="각주 ${n}을 단 곳으로 돌아가기">\u21a9\ufe0e${sub ? `<sup>${sub + 1}</sup>` : ''}</a>`;
};
rules.footnote_block_open = () => '<section class="footnotes" aria-label="각주">\n<ol>\n';


// 알림 상자: GitHub과 같이 첫 줄이 > [!NOTE]인 인용문. 다른 요소 안에 있거나 내용이 없으면 보통 인용문으로 둔다.
const ALERTS = { NOTE: '참고', TIP: '도움말', IMPORTANT: '중요', WARNING: '주의', CAUTION: '경고' };

function alertRule({ tokens }) {
  for (let i = tokens.length - 3; i >= 0; i--) {
    const start = tokens[i], inline = tokens[i + 2];
    if (start.type !== 'blockquote_open' || start.level || inline.type !== 'inline') continue;
    const kind = inline.content.split('\n')[0].match(/^\[!(\w+)\][ \t]*$/)?.[1].toUpperCase();
    const alone = !inline.content.includes('\n');  // 첫 문단이 [!NOTE]뿐이면 그 문단을 없앤다
    if (!Object.hasOwn(ALERTS, kind ?? '') || alone && tokens[i + 4].type === 'blockquote_close') continue;
    const end = tokens.find((t, k) => k > i && t.type === 'blockquote_close' && t.level === start.level);
    start.tag = end.tag = 'div';
    start.attrSet('class', `alert alert-${kind.toLowerCase()}`);
    const title = htmlBlock(`<p class="alert-title">${ALERTS[kind]}</p>\n`, start.level + 1);
    if (alone) {
      tokens.splice(i + 1, 3, title);
      continue;
    }
    inline.children = inline.children.slice(inline.children.findIndex(t => ['softbreak', 'hardbreak'].includes(t.type)) + 1);
    inline.content = inline.content.slice(inline.content.indexOf('\n') + 1);
    tokens.splice(i + 1, 0, title);
  }
}


// 체크리스트: GitHub과 같이 - [ ]와 - [x]로 시작하는 목록 항목. 읽는 사람이 바꿀 수는 없다.
function taskRule({ tokens }) {
  tokens.forEach((t, i) => {
    const inline = tokens[i + 2];
    if (t.type !== 'list_item_open' || inline?.type !== 'inline' || tokens[i + 1].type !== 'paragraph_open') return;
    const m = inline.content.match(/^\[([ xX])\][ \t]+(?=\S)/), first = inline.children[0];
    if (!m || first.type !== 'text' || !first.content.startsWith(m[0].trimEnd())) return;
    const done = m[1] !== ' ';
    first.content = first.content.slice(3).trimStart();
    inline.children.unshift(token('html_inline', '', 0, { content: `<input type="checkbox" disabled${done ? ' checked' : ''} aria-label="${done ? '완료' : '미완료'}"> ` }));
    t.attrSet('class', 'task');
  });
}


// 상호 참조: 이름을 붙인 그림, 표, 수식, 절에 문서 순서대로 번호를 매기고, 본문의 [@이름]을 「그림 1」 같은 링크로 바꾼다.
//   ![설명](그림.png){#fig-map}      표 다음 문단의 ": 설명 {#tbl-a}"      $$ … $$ (eq-a)      ## 제목 {#sec-a}
//   mermaid의 id=… caption="…", ```math id=…
// 같은 [@키]가 참고문헌(configure.yaml의 bibliography)에 있으면 (홍길동, 2024) 같은 인용이 되고, 인용한 문헌의 목록이 문서 끝에 붙는다.
//   [@kim2024]   [@kim2024, 12쪽; @lee2023]   홍길동[-@kim2024](연도만)
// 다른 문서의 것은 보통 링크([그림 1](문서.md#이름))로 가리킨다(resolveLinks).
// env에 xref가 있을 때(문서 본문을 만들 때)만 동작한다.
const MARK = new RegExp(`\\s*\\{#([${W}-]+)\\}\\s*$`, 'u');
const ONLY_MARK = new RegExp(`^${MARK.source}`, 'u');
const REF = /\[(-?@[^[\]\n]+)\](?!\()/y;
const REF_ITEM = new RegExp(`^\\s*(-?)@([${W}][${W}:./+-]*)\\s*(?:,\\s*(.+?))?\\s*$`, 'u');

function refRule(state, silent) {
  if (!state.env.xref) return false;
  REF.lastIndex = state.pos;
  const m = REF.exec(state.src);
  const parts = m?.[1].split(';').map(p => p.match(REF_ITEM));
  if (!parts?.every(Boolean)) return false;
  if (!silent) state.push('xref', '', 0).meta = { src: m[0], items: parts.map(p => ({ key: p[2], onlyYear: !!p[1], at: p[3] })) };
  state.pos += m[0].length;
  return true;
}

rules.xref = (tokens, idx, options, env) => {
  const { mode, src, items } = tokens[idx].meta;
  if (mode === 'ref') {
    const { text } = env.xref.get(items[0].key);
    return `<a class="xref${text.startsWith('「') ? ' xref-title' : ''}" href="#${esc(items[0].key)}">${esc(text)}</a>`;
  }
  if (mode === 'cite') {
    return `(${items.map(({ key, onlyYear, at }) => {
      const e = env.bib.get(key);
      const text = (onlyYear ? '' : bib.short(e) + ', ') + bib.year(e) + (env.suffix.get(key) ?? '') + (at ? `, ${at}` : '');
      return `<a class="ref-cite" href="#ref-${esc(key)}">${esc(text)}</a>`;
    }).join('; ')})`;
  }
  return esc(src);
};

/** 글 끝의 {#이름}을 떼어 내고 이름을 돌려준다. */
function takeMark(inline) {
  const last = inline.children.at(-1), m = last?.type === 'text' ? last.content.match(MARK) : null;
  if (!m) return null;
  last.content = last.content.slice(0, m.index);
  if (!last.content) inline.children.pop();
  return m[1];
}

const captionLabel = label => label ? `<strong class="cap-n">${label}:</strong> ` : '';

const captionTokens = (children, label) => [
  token('figcaption_open', 'figcaption', 1, { block: true }),
  token('inline', '', 0, { children: [token('html_inline', '', 0, { content: captionLabel(label) }), ...children], block: true }),
  token('figcaption_close', 'figcaption', -1, { block: true })];

const figureOpen = (name, kind = 'fig') => token('figure_open', 'figure', 1, { attrs: [['class', kind], ...(name ? [['id', name]] : [])], block: true });
const figureClose = () => token('figure_close', 'figure', -1, { block: true });

// 파일 펼치기: 문단에 저장소 안의 펼칠 수 있는 파일(PREVIEWS 가운데 EMBEDS에 있는 종류)을 가리키는 링크만 있으면
// 그 자리에 표, 지도, 그래프, 악보, 3D 모델, 영상 등으로 보인다.
// 링크의 글이 설명이 되고 번호가 붙는다. 이름은 링크의 글로 만들며, 끝에 {#이름}을 적으면 그것을 쓴다.
// 글과 함께 있거나 목록, 인용문 안에 있는 링크는 그대로 둔다.
/** 문단에 링크 하나만 있으면(끝의 {#이름}은 있어도 된다) 그 링크. */
function soleLink(inline) {
  const kids = inline.children.filter(c => c.type !== 'text' || c.content.trim());
  if (kids.at(-1)?.type === 'text' && ONLY_MARK.test(kids.at(-1).content)) kids.pop();
  if (kids.length < 3 || kids[0].type !== 'link_open' || kids.at(-1).type !== 'link_close') return null;
  return kids.slice(1).some(c => ['link_open', 'image'].includes(c.type)) ? null : kids[0];
}

// 펼칠 수 있는 파일. 종류 → [캡션의 종류, 알림에 쓸 이름, 파일 링크의 글]. 「자료」에는 번호를 붙이지 않는다.
const EMBEDS = {
  csv: ['표', '표', ''], map: ['그림', '지도', 'GeoJSON 내려받기'],
  graph: ['그래프', '그래프', '그래프 파일(Vega-Lite) 내려받기'], page: ['그래프', '웹 페이지', '따로 열기'],
  score: ['그림', '악보', '악보 파일 내려받기'], mol: ['그림', '구조식', '구조식 파일(SMILES) 내려받기'],
  dot: ['그림', '관계도', '그래프 파일(Graphviz) 내려받기'], model: ['그림', '3D 모델', '3D 파일 내려받기'],
  pdf: ['자료', 'PDF', 'PDF 열기'], audio: ['자료', '소리', '소리 파일 내려받기'], video: ['자료', '영상', '영상 파일 내려받기'], notebook: ['자료', '노트북', ''],
};
const LINK_WORDS = { '.vg.json': '그래프 파일(Vega) 내려받기', '.topojson': 'TopoJSON 내려받기', '.kml': 'KML 내려받기', '.gpx': 'GPX 내려받기' };
const BIG = 50_000_000;  // 이보다 큰 파일을 펼치면 알린다. 저장소와 보관한 판마다 들어간다
const HEAVY = 5_000_000;  // 노트북이 페이지에 이보다 많이 더하면 알린다
const WAIT = 5_000_000;  // 이보다 큰 3D 모델은 읽는 사람이 단추를 눌러야 불러온다(site.js의 미리보기도 같은 값을 쓴다)

const PREVIEWS = Object.fromEntries(Object.entries({
  csv: '.csv .tsv', map: '.geojson .topojson .kml .gpx', page: '.html .htm', dot: '.dot .gv', score: '.abc .musicxml .mxl', mol: '.smi',
  model: '.stl .glb .pdb', pdf: '.pdf', notebook: '.ipynb', audio: '.mp3 .m4a .ogg .opus .wav .flac', video: '.mp4 .m4v .webm',
  image: '.png .jpg .jpeg .gif .svg .webp .avif', text: '.txt .json .py .r .js .ts .css .sh .sql .yaml .yml .toml .bib .tex .log .xml',
}).flatMap(([kind, ends]) => ends.split(' ').map(end => [end, kind])));

/** 미리보기의 종류(data-preview). 없으면 undefined. */
export const fileKind = path => /\.v[lg]\.json$/i.test(path) ? 'graph' : PREVIEWS[suffix(path)];

/** JSON 안의 "url" 값(Vega-Lite의 데이터와 이미지). */
export function urlsIn(value) {
  if (Array.isArray(value)) return value.flatMap(urlsIn);
  if (isObject(value)) return Object.entries(value).flatMap(([k, v]) => k === 'url' && typeof v === 'string' ? [v] : urlsIn(v));
  return [];
}

// 펼칠 파일이 그 형식이 맞는지 본다. 아니면 Problem을 낸다.
const must = (good, message) => { if (!good) throw new Problem(message); };

function checkGeojson(text) {
  const data = parseJson(text);
  must(isObject(data) && ['features', 'geometry', 'coordinates', 'geometries'].some(k => k in data), 'GeoJSON이 아닙니다');
}

/** XML 맨 바깥 요소의 이름. */
function xmlRoot(data) {
  const text = data[0] === 0xff && data[1] === 0xfe ? new TextDecoder('utf-16le').decode(data)
    : data[0] === 0xfe && data[1] === 0xff ? new TextDecoder('utf-16be').decode(data) : loose(data);
  const parser = new SaxesParser({ xmlns: true });
  let root;
  parser.on('opentag', tag => { root ??= tag.local; });
  parser.on('error', e => { throw new Problem(`XML이 아닙니다: ${e.message}`); });
  parser.write(text).close();
  must(root, 'XML이 아닙니다');
  return root;
}

const CHECKS = {
  map(data, path) {
    const kind = suffix(path);
    if (kind === '.kml' || kind === '.gpx') return must(xmlRoot(data) === kind.slice(1), `${kind.slice(1).toUpperCase()}이 아닙니다`);
    if (kind === '.geojson') return checkGeojson(decode(data));
    const spec = parseJson(decode(data));
    must(isObject(spec) && spec.type === 'Topology' && isObject(spec.objects) && Object.keys(spec.objects).length, 'TopoJSON이 아닙니다');
  },
  graph(data, path, env) {
    const spec = parseJson(decode(data));
    if (/\.vg\.json$/i.test(path)) must(isObject(spec) && 'marks' in spec, 'Vega 그래프가 아닙니다');
    else must(isObject(spec) && ['$schema', 'mark', 'layer', 'facet', 'repeat', 'concat', 'hconcat', 'vconcat', 'spec'].some(k => k in spec), 'Vega-Lite 그래프가 아닙니다');
    for (const url of urlsIn(spec)) {
      const found = linkTarget(url, path);
      if (found && !env.read(found.path)) warnOf(env)(`${env.md}: ${path}: 데이터 파일이 없습니다: ${url}`);
    }
  },
  score(data, path) {
    const kind = suffix(path);
    if (kind === '.mxl') return must(data.subarray(-65557).includes('PK\x05\x06'), '압축된 MusicXML이 아닙니다');
    if (kind === '.abc') return must(['X', 'K'].every(field => new RegExp(`^${field}:`, 'm').test(decode(data))), 'ABC 악보가 아닙니다(X:와 K: 줄이 있어야 합니다)');
    must(['score-partwise', 'score-timewise'].includes(xmlRoot(data)), 'MusicXML 악보가 아닙니다');
  },
  mol(data) {
    const lines = decode(data).split('\n').filter(line => line.trim()).map(line => words(line)[0]);
    must(lines.length, '비어 있습니다');
    const bad = lines.find(s => !/^[A-Za-z0-9@+\-[\]()=#$:/\\.%*~]+$/.test(s));
    must(!bad, `SMILES가 아닙니다: ${bad}`);
  },
  dot(data) {
    const text = decode(data).replace(/\/\*[^]*?\*\/|\/\/[^\n]*|^\s*#[^\n]*/gm, ' ');
    must(/^\s*(strict\s+)?(di)?graph\b[^{]*\{/i.test(text), 'Graphviz 그래프가 아닙니다(graph나 digraph로 시작해야 합니다)');
  },
  model(data, path) {
    const kind = suffix(path);
    const text = (from, to) => data.toString('latin1', from, to);
    const good = kind === '.glb' ? text(0, 4) === 'glTF' : kind === '.pdb' ? /^(ATOM {2}|HETATM)/m.test(text())
      : text(0, 5).toLowerCase() === 'solid' || data.length > 84 && data.readUInt32LE(80) > 0 && data.length >= 84 + 50 * data.readUInt32LE(80);
    must(good, `${kind.slice(1).toUpperCase()} 파일이 아닙니다`);
  },
  pdf(data) {
    must(data.subarray(0, 1024).includes('%PDF-'), 'PDF가 아닙니다');
  },
};

/** 그래프가 읽는 데이터 파일들의 「열 설명」. */
function graphDict(data, path, env) {
  const files = [...new Set(urlsIn(JSON.parse(decode(data))).map(url => linkTarget(url, path)?.path).filter(Boolean))];
  return files.map(f => datadict.render(datadict.find(f, env.read), files.length > 1 ? f.split('/').at(-1) : '')).join('');
}

/** 펼칠 파일을 가리키는 문단이면 {kind: 캡션의 종류, inside: 내용}. 읽을 수 없는 파일은 알리고 링크로 둔다. */
function openFile(inline, line, env) {
  const link = env.read ? soleLink(inline) : null;
  const href = link?.attrGet('href'), path = link ? linkTarget(href, env.md)?.path : null;
  const kind = path && fileKind(path);
  if (!Object.hasOwn(EMBEDS, kind ?? '')) return null;
  const data = env.read(path);
  if (!data) return null;  // 없는 파일은 rewriteLinks가 알린다
  try {
    must(data.toString('latin1', 0, 23) !== 'version https://git-lfs', 'Git LFS에 둔 파일은 받지 않습니다. 저장소에 바로 올리세요');
    if (kind === 'csv') {
      const dict = datadict.find(path, env.read);
      return { kind: '표', inside: htmlBlock(csvtable.render(data, path.split('/').at(-1), env.fileLink ? env.fileLink(path) : href, env.csv_row_limit, datadict.hints(dict), datadict.primaryKeyOf(dict).length ? datadict.keyColumns(dict, csvtable.table(data, path)) : []) + datadict.render(dict)) };
    }
    if (kind === 'notebook') {
      if (env.old) return { kind: '자료', top: true, inside: htmlBlock(gone(env.old.url) + '\n') };
      // 노트북 안의 상대 주소는 노트북이 있는 폴더를 기준으로 한다. 없는 파일이면 알리고 링크를 뺀다.
      const missing = new Set(), link = url => {
        const { path: to, name } = linkTarget(url, path);
        if (env.has?.(to)) return quote(relative(to, parent(env.md))) + (name ? `#${quote(name)}` : '');
        missing.add(unquote(url));
        return null;
      };
      const html = notebook.render(data, path.split('/').at(-1), href, link);
      if (missing.size) noticeOf(env)(`${env.md}: ${line}행: ${path}: 노트북 안의 링크가 가리키는 파일이 없어 링크를 뺐습니다: ${[...missing].join(', ')}`);
      if (html.length > HEAVY) noticeOf(env)(`${env.md}: ${line}행: ${path}은(는) 페이지에 ${Math.round(html.length / 1e6)}MB를 더합니다. 출력의 그림을 줄이거나 필요 없는 출력을 지우는 것이 좋습니다`);
      return { kind: '자료', top: true, inside: htmlBlock(html) };
    }
    CHECKS[kind]?.(data, path, env);
    must(data.length, '비어 있습니다');
    if (data.length > BIG) noticeOf(env)(`${env.md}: ${line}행: ${path}은(는) ${Math.floor(data.length / 1e6)}MB입니다. 저장소와 보관한 판마다 들어가니 줄이는 것이 좋습니다`);
    const dict = kind === 'graph' && !env.old ? graphDict(data, path, env) : '';
    return { kind: EMBEDS[kind][0], inside: token('embed', '', 0, { meta: { kind, href, line, size: data.length, dict }, block: true }) };
  } catch (e) {
    if (!(e instanceof Problem)) throw e;
    noticeOf(env)(`${env.md}: ${line}행: ${path}을(를) 펼치지 못해 링크로 둡니다: ${e.message}`);
    return null;
  }
}

/** 소리와 영상은 브라우저의 재생기로, 나머지(지도, 그래프, 악보, 구조식, 3D 모델, PDF, 웹 페이지)는 스크립트로 보인다.
 *  브라우저에서 보이고(site.js의 EMBEDS), 인쇄와 스크립트가 없을 때 쓸 그림은 빌드가 만든다(build.js의 fillSnaps). */
function embedBox(env, { kind, line, href = null, text = '', size = 0, dict = '' }) {
  if (env.old) return gone(env.old.url) + '\n';
  const [, what, link] = EMBEDS[kind];
  let name, tools;
  if (href) {
    name = unquote(href.split('#')[0]).split('/').at(-1);
    const how = kind === 'page' || kind === 'pdf' ? 'target="_blank" rel="noopener"' : 'download';
    const said = Object.entries(LINK_WORDS).find(([end]) => name.toLowerCase().endsWith(end))?.[1] ?? link;
    tools = `<div class="file-tools"><a href="${esc(href)}" ${how}>${said}</a></div>`;
  }
  if (kind === 'audio' || kind === 'video') {
    // 종이에는 재생기 대신 파일 이름을 찍는다.
    return `<div class="rs-media"><${kind} controls preload="metadata"${kind === 'video' ? ' playsinline' : ''} src="${esc(href)}"></${kind}>`
      + `<p class="print-only">${what} 파일: ${esc(name)}</p>${tools}</div>\n`;
  }
  let attrs = ` data-preview="${kind}"`, inner = '<div class="run-out"></div>';
  if (kind === 'model' && size > WAIT) attrs += ` data-wait="${Math.round(size / 1e6)}"`;
  if (!href) attrs += ` data-geojson="${esc(text)}"`;
  if (env.snaps) {
    const n = env.snaps.push({ page: env.page, md: env.md, line, what }) - 1;
    attrs += ` data-snap="${n}"`;
    inner += `<!--rs-snap:${n}--><!--/rs-snap:${n}-->`;
  }
  return `<div class="js-run"${attrs}>${inner}${tools ?? ''}${dict}</div>\n`;
}

rules.embed = (tokens, idx, options, env) => embedBox(env, tokens[idx].meta);

/** 제목마다 겹치지 않는 주소를 준다(가, 가-1, …). */
export function slugger() {
  const seen = new Map();
  return text => {
    const base = githubSlug(text), n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return n ? `${base}-${n}` : base;
  };
}

/** 절 제목이 쓸 주소(build.js의 addHeadingIds와 같은 규칙). */
function headingSlugs(tokens, env) {
  const slug = slugger();
  return new Set(tokens.flatMap((t, i) => t.type === 'heading_open' && !t.attrGet('data-id') ? [slug(plainInline(tokens[i + 1].children, env))] : []));
}

/** mermaid 원문이 순서도 같은 그림이 아니라 수치를 그리는 차트인가. 앞의 설정(---)과 주석(%%)은 건너뛴다. */
function isChart(code) {
  const lines = code.replace(/^\s*---\n[^]*?\n---[ \t]*\n/, '').split('\n').map(line => line.trim());
  return /^(xychart|pie)\b/.test(lines.find(line => line && !line.startsWith('%%')) ?? '');
}

const plain = children => squeeze(children.map(c => c.content || (c.type === 'softbreak' ? ' ' : '')).join(''));

function numberRule(state) {
  const { env, tokens } = state;
  if (!env.xref) return;
  const { xref } = env, warn = warnOf(env);
  const counts = { 그림: 0, 그래프: 0, 표: 0, 식: 0 };
  const numbered = kind => Object.hasOwn(counts, kind ?? '') && (env.number_captions?.[kind] ?? true);
  const sections = [0, 0, 0, 0, 0];  // H2~H6
  const titles = new Map();  // 번호 대신 제목으로 가리키는 절

  /** 참조에 나올 글. 번호를 끈 종류(off)는 절처럼 설명으로 가리킨다. */
  const place = (kind, label, caption) => ({ text: label || `「${caption}」`, why: '', off: label ? '' : kind });

  /** 이름을 등록하고 번호를 매긴다. kind가 null이면 가리킬 수 없고, why는 그 까닭이다. */
  function add(name, kind, line, { why = '', caption = '' } = {}) {
    let label = null;
    if (numbered(kind)) {
      const n = ++counts[kind];
      label = kind === '식' ? `식 (${n})` : `${kind} ${n}`;
    }
    if (name && xref.has(name)) warn(`${env.md}: ${line}행: 이미 쓴 이름 ${name}`);
    else if (name) xref.set(name, kind ? place(kind, label, caption) : { text: null, why });
    return label;
  }

  const out = [], unnamed = [];  // unnamed: 펼친 파일과 이미지 가운데 이름을 적지 않은 것
  let table = 0;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i], next = tokens[i + 1], line = lineOf(t);
    let opened;
    if (t.type === 'fence') {
      const { kind, opts: { id, caption } } = blockInfo(t.info);
      if (kind === 'math' && id) setMeta(t, { label: add(id, '식', line) });
      else if (kind === 'mermaid' && caption) setMeta(t, { label: add(id, isChart(t.content) ? '그래프' : '그림', line, { caption }) });
      else if (kind === 'mermaid' && id) add(id, null, line, { why: 'caption이 없어 번호가 없습니다' });
    } else if (t.type === 'math_block_label') {
      if (new RegExp(`^[${W}-]+$`, 'u').test(t.info)) setMeta(t, { label: add(t.info, '식', line) });
      else warn(`${env.md}: ${line}행: 수식 이름에는 글자, 숫자, _, -만 쓸 수 있습니다: ${t.info}`);
    } else if (t.type === 'heading_open' && t.tag !== 'h1') {
      const depth = Number(t.tag[1]) - 2;
      sections[depth]++;
      sections.fill(0, depth + 1);
      const number = env.number_sections ? sections.slice(0, depth + 1).join('.') : '';
      if (number) t.attrSet('data-n', number);
      const name = takeMark(next);
      if (name) {
        t.attrSet('data-id', name);
        add(name, null, line);
        xref.get(name).text = number ? `${number}절` : '절';
        if (!number) titles.set(name, next);
      }
    } else if (t.type === 'table_open') {
      table = out.length;
    } else if (t.type === 'table_close' && next?.type === 'paragraph_open') {
      // 표 바로 다음 문단이 ": 설명 {#이름}"이면 그 표의 설명이다. 표의 설명은 위에 둔다.
      const inline = tokens[i + 2], first = inline.children[0];
      const name = first?.type === 'text' && first.content.startsWith(':') ? takeMark(inline) : null;
      if (name) {
        first.content = first.content.slice(1).trimStart();
        const label = add(name, '표', lineOf(next), { caption: plain(inline.children) });
        out.splice(table, 0, figureOpen(name), ...captionTokens(inline.children, label));
        out.push(t, figureClose());
        i += 3;
        continue;
      }
    } else if (t.type === 'paragraph_open' && !t.level && next.children.length && (opened = openFile(next, line, env))) {
      const { kind, inside, top = kind === '표' } = opened, name = takeMark(next);
      const kids = next.children.filter(c => c.type !== 'link_open' && c.type !== 'link_close'), caption = plain(kids);
      const label = add(name, kind, line, { caption });
      const box = figureOpen(name, kind === '표' ? 'csv-table' : 'fig');
      if (!name) unnamed.push({ box, kind, caption, label });
      (env.embeds ??= []).push({ box, path: linkTarget(soleLink(next).attrGet('href'), env.md).path, label, caption });
      out.push(box, ...(top ? [...captionTokens(kids, label), inside] : [inside, ...captionTokens(kids, label)]), figureClose());
      i += 2;
      continue;
    } else if (t.type === 'paragraph_open' && next.children.length) {
      // 이미지 하나만 있는 문단은 대괄호 안의 글을 설명으로 단다. 끝에 {#이름}을 적으면 그 이름을 쓴다.
      // 글이 없는 이미지, 링크를 건 이미지(배지 등), 목록이나 인용문 안의 이미지는 {#이름}이 있을 때만 그렇게 한다.
      const rest = next.children.filter(c => c.type !== 'image' && !c.type.startsWith('link_') && c.content.trim());
      const images = next.children.filter(c => c.type === 'image');
      const marked = rest.length === 1 && rest[0] === next.children.at(-1) && ONLY_MARK.test(rest[0].content);
      const alone = !rest.length && !t.level && !next.children.some(c => c.type === 'link_open');
      const kids = [...(images[0]?.children ?? [])], caption = plain(kids);
      if (images.length === 1 && (marked || alone && caption)) {
        const name = marked ? takeMark(next) : null, label = add(name, '그림', line, { caption }), box = figureOpen(name);
        if (!name) unnamed.push({ box, kind: '그림', caption, label });
        out.push(box, next, ...captionTokens(kids, label), figureClose());
        i += 2;
        continue;
      }
    }
    out.push(t);
  }
  state.tokens = out;
  const taken = unnamed.length ? headingSlugs(out, env) : null;
  for (const { box, kind, caption, label } of unnamed) {
    const base = githubSlug(caption) || githubSlug(label ?? kind);
    let name = base;
    for (let n = 1; taken.has(name) || xref.has(name); n++) name = `${base}-${n}`;
    box.attrSet('id', name);
    xref.set(name, place(kind, label, caption));
  }
  const refs = env.bib ?? new Map(), cited = [];
  for (const t of out) {
    for (const c of t.type === 'inline' ? t.children : []) {
      if (c.type !== 'xref') continue;
      const { items, src } = c.meta, keys = items.map(x => x.key);
      const say = why => warn(`${env.md}: ${t.map ? `${lineOf(t)}행: ` : ''}참조 ${src}: ${why}`);
      const both = keys.find(k => xref.has(k) && refs.has(k)), missing = keys.find(k => !xref.has(k) && !refs.has(k));
      if (both) {
        say(`${both}이라는 이름이 문서와 참고문헌에 모두 있습니다`);
      } else if (missing) {
        say(`${missing}: 그런 이름이나 참고문헌이 없습니다`);
      } else if (keys.every(k => refs.has(k))) {
        c.meta.mode = 'cite';
        cited.push(...keys);
      } else if (keys.length > 1 || items[0].onlyYear || items[0].at) {
        say('그림, 표, 수식, 절은 하나씩 이름만 적습니다');
      } else if (!xref.get(keys[0]).text) {
        say(xref.get(keys[0]).why);
      } else {
        c.meta.mode = 'ref';
      }
    }
  }
  if (cited.length) env.suffix = bib.suffixes(refs, cited);
  for (const [name, inline] of titles) {  // 제목 안의 참조까지 정해진 뒤에 글로 만든다
    xref.get(name).text = `「${plainInline(inline.children, env).trim()}」`;
  }
  if (cited.length) {
    const rows = bib.sort(refs, cited).map(k => `<li id="ref-${esc(k)}">${bib.full(refs.get(k), env.suffix.get(k))}</li>\n`).join('');
    // 저자가 문서 끝에 「참고문헌」 제목을 적어 두었으면 그 아래에, 없으면 제목을 만들어 넣는다.
    const last = out[out.findLastIndex(t => t.type === 'heading_open') + 1]?.content.trim() ?? '';
    const written = out.some(t => t.type === 'heading_open') && /^(참고\s?(문헌|자료)|references|bibliography)$/i.test(last.replace(MARK, ''));
    const at = out.findIndex(t => t.type === 'footnote_block_open');
    out.splice(at < 0 ? out.length : at, 0, htmlBlock(`${written ? '' : '<h2>참고문헌</h2>\n'}<ul class="references">\n${rows}</ul>\n`));
  }
}

MD.inline.ruler.before('link', 'xref', refRule);
MD.core.ruler.push('alert', alertRule);
MD.core.ruler.push('task', taskRule);
MD.core.ruler.push('number', numberRule);


// 링크: 저장소 안의 문서나 파일을 가리키는 보통 링크에 미리보기의 종류(data-preview)를 붙인다. 내용은 site.js가 띄운다.
// 글이 [그림 1](문서.md#fig-map)처럼 번호로 끝나고 번호 붙은 것을 가리키면 실제 번호로 바꾼다.
// 다른 문서의 번호를 알아야 하므로 모든 문서를 읽은 뒤(env의 docs)에 부른다.
const NUMBERED = '(?:(?:그림|그래프|표) ?\\d+|식 ?\\(?\\d+\\)?|\\d+(?:\\.\\d+)*절)';
const ENDS_NUMBERED = new RegExp(`${NUMBERED}\\s*$`), IS_NUMBERED = new RegExp(`^${NUMBERED}$`);

/** 문서에 적은 상대 링크 → {path: 저장소 맨 위에서 본 경로, name: # 뒤의 이름}. 바깥 주소면 null. */
export function linkTarget(href, md) {
  if (!href || isOutside(href)) return null;
  const cut = href.indexOf('#'), path = cut < 0 ? href : href.slice(0, cut);
  return { path: path ? join(parent(md), unquote(path)) : md, name: cut < 0 ? '' : unquote(href.slice(cut + 1)) };
}

export function resolveLinks(tokens, env) {
  for (const t of tokens) {
    const kids = t.type === 'inline' ? t.children : [];
    kids.forEach((c, k) => {
      const found = c.type === 'link_open' ? linkTarget(c.attrGet('href'), env.md) : null;
      if (!found) return;
      const { path, name } = found;
      const md = [path, join(path, 'README.md')].find(p => env.docs.has(p));
      if (!md) {
        if (fileKind(path) && fileKind(path) !== 'notebook' && !path.startsWith('..')) c.attrSet('data-preview', fileKind(path));
        return;
      }
      c.attrSet('data-preview', 'doc');
      if (!name) return;
      const where = `${env.md}: ${t.map ? `${lineOf(t)}행: ` : ''}`;
      (env.places ??= []).push({ md, name, where });
      const to = env.docs.get(md).xref.get(name), real = to?.text ?? '', word = kids[k + 1];
      const written = word.type === 'text' && kids[k + 2].type === 'link_close' ? word.content.match(ENDS_NUMBERED) : null;
      if (written && to?.off) {
        noticeOf(env)(`${where}${written[0].trim()}이라고 적은 링크가 번호를 끈 ${to.off}을(를) 가리킵니다: ${real}`);
        if (md === env.md) c.attrSet('class', 'xref xref-title');
        return;
      }
      if (!written || !IS_NUMBERED.test(real)) return;
      if (md === env.md) c.attrSet('class', 'xref');
      const bare = s => s.replace(/[\s()]/g, '');
      if (bare(written[0]) !== bare(real)) noticeOf(env)(`${where}${written[0].trim()}이라고 적은 링크를 실제 번호인 ${real}(으)로 바꿨습니다`);
      word.content = word.content.slice(0, written.index) + real;
    });
  }
}


function equation(tex, name, label) {
  const math = `<div class="math block">\n${esc(tex)}</div>`;
  return label ? `<div class="eq" id="${esc(name)}">${math}<span class="eq-n">${label.replace('식 ', '')}</span></div>\n` : math + '\n';
}

rules.math_block_label = (tokens, idx) => equation(tokens[idx].content, tokens[idx].info, tokens[idx].meta?.label);

/** 내용([^이름]: …)이 없는 각주 표시. 코드 안의 것은 세지 않는다. */
export const missingFootnotes = source => parse(source).flatMap(t => t.type === 'inline' ? t.children : [])
  .flatMap(c => c.type === 'text' ? c.content.match(/\[\^[^\]\s]+\]/g) ?? [] : []);


// 머리글에 옵션(id=… caption="…")을 적을 수 있는 코드 블록
const BLOCK_OPTIONS = { mermaid: ['id', 'caption'], math: ['id'] };
// 코드를 실행하던 블록. 이제 실행하지 않는다. 이전 판에서는 그림이 있던 자리만 보인다.
export const REMOVED = /^\s*(?:python\s+run|js\s+run|js\s+static)(?=\s|$)/i;

/** 셸처럼 따옴표를 읽어 낱말로 나눈다. 따옴표가 닫히지 않았으면 null. */
function shellWords(s) {
  const out = [];
  let word = null, open = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (open) {
      if (c === open) open = '';
      else word += c === '\\' && open === '"' && /["\\]/.test(s[i + 1] ?? '') ? s[++i] : c;
    } else if (/\s/.test(c)) {
      if (word !== null) out.push(word);
      word = null;
    } else {
      word ??= '';
      if (c === '"' || c === "'") open = c;
      else if (c === '\\') {
        if (++i === s.length) return null;
        word += s[i];
      } else word += c;
    }
  }
  if (word !== null) out.push(word);
  return open ? null : out;
}

/** 코드 블록 머리글(mermaid id=… caption="…")을 {kind, opts, errors}로 읽는다. 해당하는 블록이 아니면 kind가 null이다. */
export function blockInfo(info) {
  const m = info.trim().match(/^(mermaid|math)(?:\s+(.*))?$/i);
  if (!m) return { kind: null, opts: {}, errors: [] };
  const kind = m[1].toLowerCase(), opts = {}, errors = [], list = shellWords(m[2] ?? '');
  if (!list) return { kind, opts, errors: ['따옴표가 닫히지 않았습니다'] };
  for (const word of list) {
    const [, key, value] = word.match(/^([^=]*)=([^]*)$/) ?? [];
    if (!BLOCK_OPTIONS[kind].includes(key)) errors.push(`모르는 옵션 ${word}`);
    else if (key in opts) errors.push(`${key}를 두 번 적었습니다`);
    else if (!value || key !== 'caption' && !new RegExp(`^[${W}-]+$`, 'u').test(value)) errors.push(`${key}의 값이 잘못되었습니다: '${value}'`);
    else opts[key] = value;
  }
  return { kind, opts, errors };
}

export function checkBlocks(md, source, warn) {
  for (const t of parse(source)) {
    if (t.type !== 'fence') continue;
    const { kind, errors } = blockInfo(t.info), old = t.info.match(REMOVED);
    for (const e of errors) warn(`${md}: ${kind} 블록(${lineOf(t)}행): ${e}`);
    if (old) {
      warn(`${md}: ${squeeze(old[0])} 블록(${lineOf(t)}행)은 이제 실행하지 않습니다. 결과를 파일로 저장해 링크하세요`
        + '(그래프는 .vl.json, 조작하는 화면은 .html, 표는 .csv, 그림은 이미지)');
    }
  }
}

function figure(inner, { id, caption }, label) {
  const tag = caption ? 'figure' : 'div';
  return `<${tag} class="fig"${id ? ` id="${esc(id)}"` : ''}>${inner}${caption ? `<figcaption>${captionLabel(label)}${esc(caption)}</figcaption>` : ''}</${tag}>\n`;
}

/** 이전 판의 그림 자리. 옛 코드는 실행하지 않고 그림도 싣지 않는다. */
export const gone = (url, { changed = false, tag = 'div', alt = '' } = {}) =>
  `<${tag} class="tm-gone">이 자리에 그림이 있었음${alt ? ` 「${alt}」` : ''} · <a href="${esc(url)}">이 판을 GitHub에서 보기</a>`
  + (changed ? ' · <strong>그림 코드가 바뀜</strong>' : '') + `</${tag}>`;
