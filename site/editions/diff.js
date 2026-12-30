// 두 본문의 HTML을 견준다. 문단, 목록 항목, 표의 행끼리 짝을 짓고, 짝끼리는 낱말로 견준다. 정식 판끼리의 비교(editions/compare.js)에 쓴다.
import { opcodes } from './matcher.js';
import { squeeze, unesc, words } from '../shared/text.js';

export const MAJOR = 0.5;  // 낱말의 절반 넘게 바뀌면 「크게 재구성됨」

// ---------------------------------------------------------------- 비교

const set = s => new Set(s.split(' '));
const VOID = set('area base br col embed hr img input link meta source track wbr');
const BLOCK = set('p ul ol li table thead tbody tr th td div figure figcaption section blockquote h1 h2 h3 h4 h5 h6 pre hr details summary dl dt dd');
const SPLIT = set('ul ol table thead tbody tr');  // 안에 <del>을 바로 둘 수 없어 자식마다 표시한다
const GONE = /<(div|span) class="tm-gone".*?<\/\1>/gs;
const noTags = (s, to = '') => s.replace(/<[^>]+>/g, to);
const noIds = s => s.replace(/ id="[^"]*"/g, '');

// ---------------------------------------------------------------- 그림
// 그림 파일만 바뀌면 본문의 HTML은 같다. 판 기록의 해시를 <img>에 적어 다르게 만든다.

const IMG = /<img\b[^>]*>/gi;
const SRC = /(\ssrc=)(["'])(.*?)\2/i;

/** 페이지(at)의 그림 주소가 가리키는 파일(사이트 맨 위에서 본 경로). 바깥 주소면 null. */
function imageFile(at, src) {
  if (!src || /^([a-z][a-z0-9+.-]*:|#|\/)/i.test(src)) return null;
  const dir = at === '.' ? '' : at.split('/').map(encodeURIComponent).join('/') + '/';
  try {
    return decodeURIComponent(new URL(src.replaceAll('&amp;', '&'), `http://site/${dir}`).pathname.slice(1));
  } catch {
    return null;
  }
}

export const imageFiles = (at, body) => (body.match(IMG) ?? []).map(tag => imageFile(at, tag.match(SRC)?.[3])).filter(Boolean);

/** 두 본문의 <img>에 견줄 정보를 적어 [옛 본문, 새 본문]을 돌려준다. before와 after는 판 기록의 images({파일: {hash, path}})다.
 *  옛 그림에는 옛 파일의 주소(address(path))도 적어, 뺀 그림이 새 파일을 보이지 않게 한다. 그림을 기록하기 전의 판과는 견주지 않는다. */
export function markImages([was, wasAt], [now, nowAt], before, after, address) {
  if (!before || !after) return [was, now];
  const mark = (body, at, old) => body.replace(IMG, tag => {
    const file = imageFile(at, tag.match(SRC)?.[3]), mine = (old ? before : after)[file];
    if (!mine) return tag;
    const hash = before[file] && after[file] ? ` data-hash="${mine.hash.slice(0, 12)}"` : '';
    return tag.replace(/^<img/i, () => `<img${hash}${old ? ` data-old="${address(mine.path).replaceAll('&', '&amp;').replaceAll('"', '&quot;')}"` : ''}`);
  });
  return [mark(was, wasAt, true), mark(now, nowAt, false)];
}

/** 뺀 그림의 주소를 옛 파일의 것으로 바꾼다. */
const useOld = html => html.replace(IMG, tag => {
  const old = tag.match(/ data-old="([^"]*)"/)?.[1];
  return old === undefined ? tag : tag.replace(/ data-old="[^"]*"/, '').replace(SRC, (_, name, q) => `${name}${q}${old}${q}`);
});

/** 낱말마다 몇 번 나오는가. */
class Count extends Map {
  constructor(list = []) {
    super();
    for (const w of list) this.set(w, (this.get(w) ?? 0) + 1);
    this.total = list.length;
  }

  common(other) {
    let n = 0;
    for (const [w, k] of this) n += Math.min(k, other.get(w) ?? 0);
    return n;
  }
}

const rawOf = kids => kids.map(k => typeof k === 'string' ? k : k.raw).join('');

// 일본어는 띄어 쓰지 않으므로, 가나와 한자가 이어진 곳은 낱말로 더 나눈다. 띄어 쓰는 글은 그대로다.
const UNSPACED = /([\u3000-\u30ff\u3400-\u9fff\uff00-\uff9f々]+)/;
const segmenter = new Intl.Segmenter('ja', { granularity: 'word' });
/** 띄어 쓴 한 덩이를 견줄 낱말로. 이어 붙이면 원래 글이 된다. */
const pieces = word => word.split(UNSPACED).flatMap((run, i) => i % 2 ? Array.from(segmenter.segment(run), s => s.segment) : run ? [run] : []);
const tokens = text => words(text).flatMap(pieces);

class Node {
  #raw; #key; #words;

  constructor(tag, start = '') {
    Object.assign(this, { tag, start, kids: [] });
  }

  // 나무를 다 읽은 뒤에 부르므로 한 번 만든 것을 다시 쓴다.
  get raw() {
    return this.#raw ??= this.start + rawOf(this.kids) + (VOID.has(this.tag) || this.tag[0] === '#' ? '' : `</${this.tag}>`);
  }

  /** 견줄 때 쓰는 글. 번호와 이름, 커밋이 든 주소처럼 내용이 아닌 것은 지운다. */
  get key() {
    return this.#key ??= squeeze(this.raw.replace(GONE, '<gone>')
      .replace(/<sup class="footnote-ref">.*?<\/sup>/gs, '<fn>')
      .replace(/ <a [^>]*class="footnote-backref".*?<\/a>|<a class="anchor".*?<\/a>/gs, '')
      .replace(/ (id|aria-label|data-id|data-key|data-old)="[^"]*"/g, '')
      .replace(/href="#[^"]*"/g, 'href="#"')
      .replace(/\/(blob|raw|tree)\/[0-9a-f]{40}\//g, '/'));
  }

  get words() {
    return this.#words ??= new Count(tokens(unesc(noTags(this.key, ' '))));
  }

  get atomic() {
    return this.tag === 'pre' || this.tag === 'hr' || /class="(math|tm-gone|eq)\b/.test(this.start);
  }
}

/** HTML을 나무로 읽는다. 주석은 뺀다. 닫지 않은 태그는 바깥 태그가 닫힐 때 닫힌다. */
function read(text) {
  const root = new Node('#root'), stack = [root];
  const token = /<!--[^]*?-->|<![^>]*>|<\?[^>]*>|<\/([a-z][^\s/>]*)[^>]*>|<([a-z][^\s/>]*)(?:"[^"]*"|'[^']*'|[^'">])*>|[^<]+|</gi;
  for (let m; (m = token.exec(text));) {
    const [all, end, start] = m;
    if (end) {
      const i = stack.findLastIndex((n, k) => k && n.tag === end.toLowerCase());
      if (i > 0) stack.length = i;
    } else if (start) {
      const node = new Node(start.toLowerCase(), all);
      stack.at(-1).kids.push(node);
      if (VOID.has(node.tag) || all.endsWith('/>')) continue;
      stack.push(node);
      if (node.tag === 'script' || node.tag === 'style') {  // 안의 <는 태그가 아니다
        const rest = text.slice(token.lastIndex), close = rest.search(new RegExp(`</${node.tag}`, 'i'));
        const inside = close < 0 ? rest : rest.slice(0, close);
        if (inside) node.kids.push(inside);
        token.lastIndex += inside.length;
      }
    } else if (!/^<[!?]/.test(all)) {
      stack.at(-1).kids.push(all);
    }
  }
  return root;
}

/** 그림과 코드 자리에 보이는 글. key는 이 자리를 견주지 않는다. */
const goneText = text => [...text.matchAll(GONE)].map(m => noTags(m[0])).join('\0');

/** 블록 자식은 그대로, 그 사이의 글은 한 덩어리(#inline)로 묶는다. */
function group(node) {
  const out = [];
  for (const k of node.kids) {
    if (BLOCK.has(k.tag)) {
      out.push(k);
      continue;
    }
    if (out.at(-1)?.tag !== '#inline') out.push(new Node('#inline'));
    out.at(-1).kids.push(k);
  }
  return out.filter(n => n.tag !== '#inline' || n.raw.trim());
}

/** old의 ranges([시작, 끝]) 안에서 n과 가장 비슷한 옛 덩어리의 자리. 충분히 비슷하지 않으면 -1. */
function mateOf(old, ranges, n, columns) {
  const mine = shared(n, 1, columns);
  let best = -1, score = SPLIT.has(n.tag) && n.tag !== 'tr' ? 0.05 : 0.35;  // 표와 목록은 틀을 맞추고 안에서 견준다
  for (const [start, end] of ranges) {
    for (let i = start; i < end; i++) {
      const o = old[i];
      if (o.tag !== n.tag || n.atomic || o.atomic) continue;
      const theirs = shared(o, 0, columns), total = mine.total + theirs.total, same = total ? 2 * theirs.common(mine) / total : 1;
      if (same > score) [best, score] = [i, same];
    }
  }
  return best;
}

/** 짝을 찾을 범위. 바뀐 덩어리가 많으면(큰 표) 다 견주지 않고, 이어지는 자리와 끝에서 센 자리의 둘레만 본다. */
function near(at, end, left, all) {
  if (all <= 40_000) return [[at, end]];
  const tail = end - left;  // 뒤에서부터 맞추면 짝이 있을 자리
  return [[at, Math.min(end, at + 100)], [Math.max(at, tail - 50), Math.min(end, tail + 50)]];
}

// ---------------------------------------------------------------- 표
// 값이 바뀐 칸은 낱말이 하나도 겹치지 않으므로, 행 안의 칸은 비슷한 정도가 아니라 열로 짝짓는다.

const cellsOf = row => row.kids.filter(k => k.tag === 'td' || k.tag === 'th');
const joined = node => node.kids.some(k => k.tag && /\s(col|row)span=/i.test(k.start));
const firstRow = node => node.tag === 'tr' ? node : node.kids.reduce((found, k) => found ?? (k.kids ? firstRow(k) : null), null);

/** 짝을 찾을 때 볼 낱말. 열이 달라진 표의 행은 두 표에 모두 있는 열의 것만 본다. side는 옛 것이면 0, 새것이면 1이다. */
function shared(node, side, columns) {
  if (node.tag !== 'tr' || !columns || columns.list.every(p => p[0] !== null && p[1] !== null)) return node.words;
  const cells = cellsOf(node);
  if (cells.length !== (side ? columns.now : columns.old)) return node.words;
  const paired = columns.list.filter(([i, j]) => i !== null && j !== null).map(p => cells[p[side]].key);
  return new Count(tokens(unesc(noTags(paired.join(' '), ' '))));
}

/** 두 표의 머리글로 정한 열의 짝 [[옛 열, 새 열], …]. 없는 쪽은 null이다. */
function columnsOf(a, b) {
  const [old, now] = [a, b].map(table => {
    const row = firstRow(table);
    return row && !joined(row) ? cellsOf(row).map(c => squeeze(noTags(c.key, ' '))) : null;
  });
  if (!old || !now) return null;
  const out = [];
  for (const [op, i1, i2, j1, j2] of opcodes(old, now)) {
    if (op === 'equal' || i2 - i1 === j2 - j1) {  // 같은 수가 바뀌었으면 이름을 고친 것으로 본다
      for (let k = 0; k < j2 - j1; k++) out.push([i1 + k, j1 + k]);
    } else {
      for (let i = i1; i < i2; i++) out.push([i, null]);
      for (let j = j1; j < j2; j++) out.push([null, j]);
    }
  }
  return { list: out, old: old.length, now: now.length };
}

export class Diff {
  constructor(old, now) {
    this.words = this.chars = 0;  // 더하고 뺀 낱말과 글자
    const a = read(old), b = read(now);
    this.same = a.key === b.key && goneText(old) === goneText(now);  // 화면에 보이는 글이 같다
    this.html = useOld(this.#kids(a, b));
    const total = a.words.total + b.words.total;
    this.ratio = total ? this.words / total : 0;
  }

  #tally(count) {
    this.words += count.total;
    for (const [w, n] of count) this.chars += [...w].length * n;
  }

  /** 더하거나 뺀 덩어리. 뺀 것은 이름(id)이 겹치지 않게 지운다. */
  #mark(node, how, counted = false) {
    if (!counted) this.#tally(node.words);
    const clean = how === 'del' ? noIds : s => s;
    let inner;
    if (SPLIT.has(node.tag)) {
      inner = node.kids.map(k => typeof k === 'string' ? k : this.#mark(k, how, true)).join('');
    } else if (BLOCK.has(node.tag) && node.tag !== 'figure' && !node.atomic) {
      const body = clean(rawOf(node.kids));
      inner = body.trim() ? `<${how}>${body}</${how}>` : body;
    } else {
      return `<${how}>${clean(node.raw)}</${how}>`;
    }
    return clean(node.start) + inner + `</${node.tag}>`;
  }

  /** 행을 열끼리 견준다. 칸 수가 머리글과 다르거나 칸을 합친 행은 null. */
  #row(a, b, columns) {
    const old = cellsOf(a), now = cellsOf(b);
    if (!columns || joined(a) || joined(b) || old.length !== columns.old || now.length !== columns.now) return null;
    return columns.list.map(([i, j]) => {
      if (i === null) return this.#mark(now[j], 'ins');
      if (j === null) return this.#mark(old[i], 'del');
      return old[i].key === now[j].key ? now[j].raw : now[j].start + this.#kids(old[i], now[j]) + `</${now[j].tag}>`;
    }).join('\n');
  }

  /** 더하거나 뺀 행. 열이 달라졌으면 없는 열의 자리를 비워 둔다. */
  #wholeRow(row, how, columns) {
    const cells = cellsOf(row), side = how === 'ins' ? 1 : 0;
    if (!columns || columns.list.every(([i, j]) => i !== null && j !== null) || cells.length !== (side ? columns.now : columns.old)) return this.#mark(row, how);
    this.#tally(row.words);
    return row.start + columns.list.map(pair => pair[side] === null ? '<td></td>' : this.#mark(cells[pair[side]], how, true)).join('\n') + '</tr>';
  }

  #kids(a, b, columns = null) {
    if (b.tag === 'table') columns = columnsOf(a, b);
    if (b.tag === 'tr') {
      const row = this.#row(a, b, columns);
      if (row !== null) return row;
    }
    const whole = (node, how) => node.tag === 'tr' ? this.#wholeRow(node, how, columns) : this.#mark(node, how);
    const hasBlock = n => n.kids.some(k => BLOCK.has(k.tag));
    if (!hasBlock(a) && !hasBlock(b)) return this.#inline(a, b);
    const old = group(a), now = group(b), out = [];
    for (const [op, i1, i2, j1, j2] of opcodes(old.map(n => n.key), now.map(n => n.key))) {
      if (op === 'equal') {
        out.push(...now.slice(j1, j2).map(n => n.raw));
        continue;
      }
      let at = i1;
      const removed = end => out.push(...old.slice(at, end).map(o => whole(o, 'del')));
      for (const [k, n] of now.slice(j1, j2).entries()) {
        const mate = mateOf(old, near(at, i2, j2 - j1 - k, (i2 - i1) * (j2 - j1)), n, columns);
        if (mate < 0) {
          out.push(whole(n, 'ins'));
          continue;
        }
        removed(mate);
        out.push(n.start + this.#kids(old[mate], n, columns) + (n.tag[0] === '#' ? '' : `</${n.tag}>`));
        at = mate + 1;
      }
      removed(i2);
    }
    return out.join('\n');
  }

  /** 글을 낱말로 견준다. 링크나 굵은 글씨 같은 것은 통째로 하나로 본다. */
  #inline(a, b) {
    const split = node => {
      const out = [];
      let text = '';
      const flush = () => {
        const parts = text.match(/\s*\S+\s*/g)?.flatMap(chunk => pieces(chunk.trim()).map((word, i, all) => {
          // 앞뒤 빈칸은 첫 낱말과 마지막 낱말에 붙인다.
          const w = (i ? '' : chunk.match(/^\s*/)[0]) + word + (i < all.length - 1 ? '' : chunk.match(/\s*$/)[0]);
          return { key: word, ins: w, del: w };
        }));
        out.push(...(parts ?? (text ? [{ key: ' ', ins: text, del: text }] : [])));
        text = '';
      };
      for (const k of node.kids) {
        if (typeof k === 'string') {
          text += k;
          continue;
        }
        flush();
        out.push({ key: k.key, ins: k.raw, del: noIds(k.raw) });
      }
      flush();
      return out;
    };
    const old = split(a), now = split(b), out = [];
    for (const [op, i1, i2, j1, j2] of opcodes(old.map(t => t.key), now.map(t => t.key))) {
      if (op === 'equal') {
        out.push(...now.slice(j1, j2).map(t => t.ins));
        continue;
      }
      for (const [how, part] of [['del', old.slice(i1, i2)], ['ins', now.slice(j1, j2)]]) {
        if (!part.length) continue;
        this.#tally(new Count(tokens(unesc(noTags(part.map(t => t.key).join(' '), ' ')))));
        out.push(`<${how}>${part.map(t => t[how]).join('')}</${how}>`);
      }
    }
    return out.join('');
  }
}
