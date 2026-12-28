// AI 도구가 읽는 llms.txt(https://llmstxt.org/)와, 문서마다의 공개용 Markdown(<페이지>/index.md)을 만든다.
// 문서에 적은 글을 그대로 쓰고 새로 요약하지 않는다. 사이트에서 보이지 않는 주석은 빼고, 상대 링크는 내놓는 자리에 맞춘다.
import * as bib from '../data/bib.js';
import { linkTarget, parse } from '../markdown/index.js';
import { isObject, isOutside, join, loose, parent, quote, relative, squeeze, stripTags, unesc } from '../shared/text.js';
import { tr } from '../shared/i18n.js';

/** 문서의 공개용 Markdown이 놓이는 자리. page는 문서의 페이지 폴더다. */
export const markdownPath = page => join(page, 'index.md');

/** 한글은 그대로 두고 공백, 괄호처럼 링크를 끊는 글자만 바꾼다. */
const address = p => p.replace(/[\0-\x7f]/g, c => quote(c, ':/?=-._~'));

const label = s => squeeze(s).replace(/[\\[\]]/g, '\\$&');
const link = (text, url) => `[${label(text)}](${url})`;

/** 코드, 주석, 링크의 주소를 차례로 찾는다. 코드 블록은 부르기 전에 덜어 낸다. */
const PARTS = new RegExp([
  /(?<!`)(`+)(?!`)(?:(?!\n[ \t]*\n)[^])*?(?<!`)\1(?!`)/,          // 1: 줄 안의 코드
  /<!--[^]*?-->|^[ \t]{0,3}<!--(?![^]*-->)[^]*/,                   // 주석. 줄 첫머리에서 닫지 않은 것은 끝까지다
  /\\\[[^\]\n]*\]\([^)\n]*\)|\\[^]/,                                // 이스케이프해 링크가 아닌 것
  /(\]\([ \t]*\n?[ \t]*)(<[^<>\n]*>|(?:\\.|\((?:\\.|[^()\s])*\)|[^()\s\\])+)/,       // 2, 3: [글](주소)
  /^([ \t]{0,3}\[(?!\^)(?:\\.|[^\]\\\n])+\]:[ \t]*)(<[^<>\n]*>|\S+)(.*)$/,          // 4, 5, 6: [이름]: 주소
  /(<[a-z][^<>]*?\s(?:href|src)=)("[^"]*"|'[^']*')/,               // 7, 8: HTML의 href, src
].map(r => r.source).join('|'), 'gim');

/** source의 주석을 빼고 링크의 주소를 rewrite(주소)로 바꾼다. 코드 안은 그대로 둔다. */
export function publicMarkdown(source, rewrite) {
  const lines = source.split('\n');
  const code = parse(source).filter(t => (t.type === 'fence' || t.type === 'code_block') && t.map).map(t => t.map);
  const clean = text => text.replace(PARTS, (whole, tick, open, dest, def, to, rest, attr, value) => {
    if (tick) return whole;
    if (open) return open + (dest[0] === '<' ? `<${rewrite(dest.slice(1, -1))}>` : rewrite(dest));
    if (def) return to === '#' ? '' : def + (to[0] === '<' ? `<${rewrite(to.slice(1, -1))}>` : rewrite(to)) + rest;  // [//]: # (메모)는 주석이다
    if (attr) return attr + value[0] + rewrite(value.slice(1, -1)) + value[0];
    return whole.startsWith('\\') ? whole : '';
  }).replace(/\n{3,}/g, '\n\n');
  const out = [];
  let at = 0;
  for (const [start, end] of [...code, [lines.length, lines.length]]) {
    if (start < at) continue;
    if (start > at) out.push(clean(lines.slice(at, start).join('\n')));
    if (end > start) out.push(lines.slice(start, end).join('\n'));
    at = end;
  }
  return out.join('\n').trim() + '\n';
}

/** 공개용 Markdown에 적는 링크의 주소. site는 build/site.js의 Site다. 찾을 수 없는 것은 그대로 둔다(빌드가 따로 알린다). */
function rewriter(site, md, page) {
  return url => {
    const plain = unesc(url);
    if (!plain || plain[0] === '#' || isOutside(plain)) return url;
    const rel = site.canon(linkTarget(plain, md).path), cut = plain.indexOf('#'), hash = cut < 0 ? '' : plain.slice(cut);
    const doc = [rel, join(rel, 'README.md')].find(p => site.md.has(p));
    if (doc) return address(relative(markdownPath(site.page(doc)), page)) + hash;
    if (site.files.has(rel)) return address(relative(rel, page)) + hash;
    if (site.dirs.has(rel)) return site.github(rel, 'main', 'tree');
    const kind = site.source(rel).startsWith('..') ? null : site.place.kindOf(site.source(rel));
    return kind ? site.github(rel, 'main', kind) + hash : url;
  };
}

/** 참고문헌 한 항목의 HTML을 글로. 링크의 주소가 글에 없으면 뒤에 적는다. */
const referenceText = html => unesc(stripTags(html.replace(/<a [^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/g, (_, url, text) => url.includes(text) ? url : `${text} (${url})`)));

/** 본문이 인용한 문헌의 목록. 본문의 [@키]가 무엇인지 알 수 있게 붙인다. */
function references(d, source) {
  const keys = new Set(d.tokens.flatMap(t => t.type === 'inline' ? t.children : [])
    .filter(c => c.type === 'xref' && c.meta.mode === 'cite').flatMap(c => c.meta.items.map(x => x.key)));
  if (!keys.size) return '';
  const last = source.match(/^#{1,6} .*$/gm)?.at(-1) ?? '', written = /(참고\s?(문헌|자료)|references|bibliography)\s*$/i.test(last);
  return `\n${written ? '' : `## ${tr('참고문헌')}\n\n`}${bib.sort(d.env.bib, [...keys])
    .map(k => `- [@${k}] ${referenceText(bib.full(d.env.bib.get(k), d.env.suffix.get(k)))}`).join('\n')}\n`;
}

/** llms.txt와 index.md에 적는 판의 상태. */
export const status = ({ kind, version }) => kind === 'stable' ? tr('정식 판본 {version}. 인용 전에 정정·철회 이력을 확인해 주세요.', { version })
  : tr(kind === 'beta' ? '베타 · 작성 중인 문서입니다. 내용과 데이터가 바뀔 수 있습니다.' : '베타 · 아직 정식 판본이 없습니다.');

const TYPES = { correction: '정정한 문서입니다', retraction: '철회된 문서입니다' };

/** <페이지>/index.md의 글. d는 build/documents.js가 읽은 문서, info는 {url, version: 인용한 판의 주소, said: 정정과 철회, title(문서)}이다. */
export function page(site, d, { url, version, said, title, status: state = '', marker = false }) {
  const to = rewriter(site, d.md, d.page), authors = d.authors.join(', ');
  const notes = [...said].sort((a, b) => (b.type === 'retraction') - (a.type === 'retraction')).map(c =>
    `**${tr(TYPES[c.type])}** (${c.date}). ${tr('사유:')} ${link(title(c.notice), address(relative(markdownPath(site.page(c.notice)), d.page)))}`
    + (c.replacement ? ` · ${tr('대신 볼 문서:')} ${link(title(c.replacement), address(relative(markdownPath(site.page(c.replacement)), d.page)))}` : ''));
  const { doi, license } = d.info;
  if (state) notes.unshift(state);
  notes.push(`${tr('웹 페이지:')} ${url}`, ...(version ? [`${tr('인용한 판:')} ${version}`] : []));
  const about = [...(authors ? [`${tr('저자:')} ${authors}`] : []), ...(d.commit ? [`${tr('최종 수정:')} ${d.commit.date}`] : []),
    ...(doi ? [`DOI: https://doi.org/${doi}`] : []), ...(license ? [`${tr('라이선스:')} ${license[0]}`] : [])];
  if (about.length) notes.push(about.join(' · '));
  const head = (marker ? '<!--rs-corrections-->' : '') + notes.map(n => `> ${n}`).join('\n>\n') + '\n';
  const body = publicMarkdown(d.source.replace(/\r\n?/g, '\n'), to) + references(d, d.source);
  // 제목으로 시작하는 문서는 제목 아래에 넣는다.
  const cut = body.startsWith('# ') ? body.indexOf('\n') + 1 : 0;
  return cut ? `${body.slice(0, cut)}\n${head}${body.slice(cut)}` : `${head}\n${body}`;
}

/** 데이터 파일들의 열을 적은 datapackage.json과 그것이 가리키는 schema 파일. */
function dictionaries(site, data, read) {
  const found = new Set();
  for (const file of data) {
    for (let dir = parent(file); ; dir = parent(dir)) {
      const at = join(dir, 'datapackage.json');
      let pack = null;
      try {
        if (site.files.has(at)) pack = JSON.parse(loose(read(at)));
      } catch {}  // 잘못 적은 것은 datadict.js가 알린다
      const resource = isObject(pack) && Array.isArray(pack.resources) ? pack.resources.find(r => isObject(r) && [r.path].flat().some(p => typeof p === 'string' && join(dir, p) === file)) : null;
      if (resource) {
        found.add(at);
        const schema = typeof resource.schema === 'string' && !isOutside(resource.schema) ? join(dir, resource.schema) : null;
        if (site.files.has(schema)) found.add(schema);
        break;
      }
      if (dir === '.') break;
    }
  }
  return [...found];
}

/** 발행한 뒤에 철회한 문서를 llms.txt의 「문서」에서 「철회된 문서」로 옮기고, 그 문서에만 쓴 자료를 뺀다.
 *  detail은 그 판의 기록({pages: {페이지: {data: 쓴 파일}}}), pages는 철회한 문서의 페이지다. */
export function retract(text, detail, pages) {
  // 자료는 발행하며 함께 쓰는 자리로 옮기므로, 주소 대신 링크의 글(원래 경로)로 찾는다.
  const gone = pages.map(p => `](${address(markdownPath(p))})`), used = new Set(Object.entries(detail.pages).flatMap(([page, d]) => pages.includes(page) ? [] : d.data));
  const data = pages.flatMap(page => detail.pages[page]?.data ?? []).filter(f => !used.has(f)).map(f => `- [${label(f)}](`);
  const [head, ...sections] = text.split(/\n(?=## )/), moved = [];
  const kept = sections.map(section => {
    const [name, ...rows] = section.trimEnd().split('\n').filter(Boolean);
    const rest = rows.filter(line => {
      if (name === `## ${tr('문서')}` && gone.some(url => line.split(': ')[0].endsWith(url))) return !moved.push(line);
      return !(name === `## ${tr('근거 자료')}` && data.some(start => line.startsWith(start)));
    });
    return { name, rows: rest };
  });
  if (moved.length) {
    const at = kept.find(s => s.name === `## ${tr('철회된 문서')}`);
    if (at) at.rows.push(...moved);
    else kept.push({ name: `## ${tr('철회된 문서')}`, rows: moved });
  }
  return head.trimEnd() + '\n' + kept.filter(s => s.rows.length).map(s => `\n${s.name}\n\n${s.rows.join('\n')}\n`).join('');
}

/** llms.txt의 글. docs는 목차에 보이는 문서를 목차의 순서로 늘어놓은 것이고, corrections는 정정 이력 페이지의 폴더(없으면 null)다. */
export function index(site, { status: state = '', siteName, summary, docs, about, title, bibliography, corrections, read }) {
  const entry = d => {
    const said = (about.get(d.md) ?? []).map(c => `${tr(c.type === 'retraction' ? '철회' : '정정')}(${c.date}), ${tr('사유:')} ${link(title(c.notice), address(markdownPath(site.page(c.notice))))}`);
    const notes = squeeze([...said, d.summary].filter(Boolean).join(' · '));
    return `- ${link(d.title, address(markdownPath(d.page)))}${notes ? `: ${notes}` : ''}`;
  };
  const retracted = d => (about.get(d.md) ?? []).some(c => c.type === 'retraction');
  const file = p => `- ${link(p, address(p))}`;
  const data = [...new Set(docs.filter(d => !retracted(d)).flatMap(d => d.uses.map(u => u.file)))].filter(f => site.files.has(f)).sort();
  const cite = [...['CITATION.cff', ...bibliography].filter(f => site.files.has(f)).map(file),
    ...(corrections ? [`- ${link(tr('정정과 철회'), `${corrections}/`)}`] : [])];
  const section = (name, rows) => rows.length ? `\n## ${name}\n\n${rows.join('\n')}\n` : '';
  return `# ${squeeze(siteName)}\n\n${summary ? `> ${squeeze(summary)}\n\n` : ''}`
    + `${state || tr('지금 공개된 문서다. 내용은 바뀔 수 있으므로, 인용할 때는 각 문서 첫머리의 「인용한 판」 주소를 확인한다.')}${corrections ? ` ${tr('정정과 철회 이력도 함께 확인한다.')}` : ''}\n`
    + section(tr('문서'), docs.filter(d => !retracted(d)).map(entry))
    + section(tr('근거 자료'), [...data, ...dictionaries(site, data, read)].map(file))
    + section(tr('인용과 검증'), cite)
    + section(tr('철회된 문서'), docs.filter(retracted).map(entry));
}
