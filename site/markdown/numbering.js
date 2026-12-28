// 이름을 붙인 그림, 표, 수식, 절에 번호를 매기고 참조와 참고문헌을 정한다.
import * as bib from '../data/bib.js';
import { esc, githubSlug, squeeze, W } from '../shared/text.js';
import { blockInfo } from './blocks.js';
import { captionTokens, figureClose, figureOpen, htmlBlock, lineOf, plainInline, setMeta, warnOf } from './core.js';
import { openFile, soleLink } from './embeds.js';
import { linkTarget } from './files.js';
import { MARK, ONLY_MARK, takeMark } from './refs.js';
import { tr } from '../shared/i18n.js';

/** 제목마다 겹치지 않는 주소를 준다(가, 가-1, …). */
export function slugger() {
  const seen = new Map();
  return text => {
    const base = githubSlug(text), n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return n ? `${base}-${n}` : base;
  };
}

/** 절 제목이 쓸 주소(build/body.js의 addHeadingIds와 같은 규칙). */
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

// 캡션의 종류(안에서 쓰는 이름) → 화면에 보일 글
const KINDS = { 그림: 'ref.figure', 그래프: 'ref.chart', 표: 'ref.table' };

export function numberRule(state) {
  const { env, tokens } = state;
  if (!env.xref) return;
  const { xref } = env, warn = warnOf(env);
  const counts = { 그림: 0, 그래프: 0, 표: 0, 식: 0 };
  const numbered = kind => Object.hasOwn(counts, kind ?? '') && (env.number_captions?.[kind] ?? true);
  const sections = [0, 0, 0, 0, 0];  // H2~H6
  const titles = new Map();  // 번호 대신 제목으로 가리키는 절

  /** 참조에 나올 글. 번호를 끈 종류(off)는 절처럼 설명으로 가리킨다. */
  const place = (kind, label, caption) => ({ text: label || tr('cite.title', { title: caption }), why: '', off: label ? '' : kind });

  /** 이름을 등록하고 번호를 매긴다. kind가 null이면 가리킬 수 없고, why는 그 까닭이다. */
  function add(name, kind, line, { why = '', caption = '' } = {}) {
    let label = null;
    if (numbered(kind)) {
      const n = ++counts[kind];
      label = kind === '식' ? `${tr('ref.equation')} (${n})` : `${tr(KINDS[kind])} ${n}`;
    }
    if (name && xref.has(name)) warn(`${env.md}: ${line}행: 이미 쓴 이름 ${name}`, `${name}-2처럼 다른 이름을 붙입니다`);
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
        xref.get(name).text = number ? tr('ref.sectionNumber', { n: number }) : tr('ref.section');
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
      const say = (why, fix) => warn(`${env.md}: ${t.map ? `${lineOf(t)}행: ` : ''}참조 ${src}: ${why}`, fix);
      const both = keys.find(k => xref.has(k) && refs.has(k)), missing = keys.find(k => !xref.has(k) && !refs.has(k));
      if (both) {
        say(`${both}이라는 이름이 문서와 참고문헌에 모두 있습니다`);
      } else if (missing) {
        say(`${missing}: 그런 이름이나 참고문헌이 없습니다`, `이름은 {#${missing}}처럼 붙인 것, 인용 키는 참고문헌 파일에 있는 것을 적습니다. 글자 그대로 보이려면 \\[@${missing}]`);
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
    xref.get(name).text = tr('cite.title', { title: plainInline(inline.children, env).trim() });
  }
  if (cited.length) {
    const rows = bib.sort(refs, cited).map(k => `<li id="ref-${esc(k)}">${bib.full(refs.get(k), env.suffix.get(k))}</li>\n`).join('');
    // 저자가 문서 끝에 「참고문헌」 제목을 적어 두었으면 그 아래에, 없으면 제목을 만들어 넣는다.
    const last = out[out.findLastIndex(t => t.type === 'heading_open') + 1]?.content.trim() ?? '';
    const written = out.some(t => t.type === 'heading_open') && /^(참고\s?(문헌|자료)|references|bibliography)$/i.test(last.replace(MARK, ''));
    const at = out.findIndex(t => t.type === 'footnote_block_open');
    out.splice(at < 0 ? out.length : at, 0, htmlBlock(`${written ? '' : `<h2>${tr('ref.references')}</h2>\n`}<ul class="references">\n${rows}</ul>\n`));
  }
}
