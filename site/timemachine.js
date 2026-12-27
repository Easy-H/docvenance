// 문서 타임머신: Git 기록에서 문서의 이전 판을 꺼내 사이트에서 보고 비교하게 한다.
//
// - 판마다 <페이지>/_history/<커밋>.json에 본문과 「바로 앞 판과 비교」를 담고, 목록은 _history/index.json에 둔다.
//   독자가 버튼을 누르거나 ?v=<커밋> 주소로 들어왔을 때만 내려받는다.
// - 비교는 HTML을 나무로 읽어 문단, 목록 항목, 표의 행끼리 짝을 짓고, 짝끼리는 낱말로 견준다.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join as path } from 'node:path';
import { opcodes } from './matcher.js';
import { loose, sha256, squeeze, unesc, words } from './text.js';

const MAJOR = 0.5;  // 낱말의 절반 넘게 바뀌면 「크게 재구성됨」
const MINOR = 30;   // 더하고 뺀 글자가 이만큼 이하면 「작은 수정」


// ---------------------------------------------------------------- Git 기록

/** git의 출력. git이 없거나 실패하면 null. */
export function git(docs, ...args) {
  try {
    return execFileSync('git', ['-C', docs, '-c', 'core.quotepath=off', ...args], { maxBuffer: 2 ** 30, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
}

export const show = (docs, sha, file) => git(docs, 'show', `${sha}:./${file}`);

/** 파일이 바뀐 커밋을 최신부터: {sha, date, title, path}. 이름이 바뀌기 전까지 따라간다. */
export function revisions(docs, file) {
  const log = git(docs, 'log', '--follow', '--relative', '--name-status', '--format=%x01%H%x1f%cI%x1f%s', '--', file);
  const out = [];
  for (const part of log ? loose(log).split('\x01').slice(1) : []) {
    const [head, ...rest] = part.split('\n');
    const [sha, date, ...subject] = head.split('\x1f');
    const status = rest.find(r => r.includes('\t'));
    if (!status || status.startsWith('D')) continue;
    out.push({ sha, date, title: subject.join('\x1f').replace(/^[a-z]+(\([^)]*\))?!?:\s*/, ''), path: status.split('\t').at(-1) });
  }
  return out;
}

/** 문서의 판을 최신부터. 내용이 그대로인 커밋(이름만 바꿈)은 뺀다. */
export function history(docs, file) {
  const out = [];
  for (const v of revisions(docs, file)) {
    const data = show(docs, v.sha, v.path);
    if (!data) continue;
    const version = { ...v, source: loose(data).replaceAll('\r\n', '\n') };
    if (out.at(-1)?.source === version.source) out.pop();
    out.push(version);
  }
  return out;
}


// ---------------------------------------------------------------- 비교

const set = s => new Set(s.split(' '));
const VOID = set('area base br col embed hr img input link meta source track wbr');
const BLOCK = set('p ul ol li table thead tbody tr th td div figure figcaption section blockquote h1 h2 h3 h4 h5 h6 pre hr details summary dl dt dd');
const SPLIT = set('ul ol table thead tbody tr');  // 안에 <del>을 바로 둘 수 없어 자식마다 표시한다
const GONE = /<(div|span) class="tm-gone".*?<\/\1>/gs;
const noTags = (s, to = '') => s.replace(/<[^>]+>/g, to);
const noIds = s => s.replace(/ id="[^"]*"/g, '');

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
      .replace(/ (id|aria-label|data-id)="[^"]*"/g, '')
      .replace(/href="#[^"]*"/g, 'href="#"')
      .replace(/\/(blob|raw|tree)\/[0-9a-f]{40}\//g, '/'));
  }

  get words() {
    return this.#words ??= new Count(words(unesc(noTags(this.key, ' '))));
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

/** old[start:end]에서 n과 가장 비슷한 옛 덩어리의 자리. 충분히 비슷하지 않으면 -1. */
function mateOf(old, start, end, n) {
  let best = -1, score = SPLIT.has(n.tag) && n.tag !== 'tr' ? 0.05 : 0.35;  // 표와 목록은 틀을 맞추고 안에서 견준다
  for (let i = start; i < end; i++) {
    const o = old[i];
    if (o.tag !== n.tag || n.atomic || o.atomic) continue;
    const total = n.words.total + o.words.total, same = total ? 2 * o.words.common(n.words) / total : 1;
    if (same > score) [best, score] = [i, same];
  }
  return best;
}

export class Diff {
  constructor(old, now) {
    this.words = this.chars = 0;  // 더하고 뺀 낱말과 글자
    const a = read(old), b = read(now);
    this.same = a.key === b.key && goneText(old) === goneText(now);  // 화면에 보이는 글이 같다
    this.html = this.#kids(a, b);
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

  #kids(a, b) {
    const hasBlock = n => n.kids.some(k => BLOCK.has(k.tag));
    if (!hasBlock(a) && !hasBlock(b)) return this.#inline(a, b);
    const old = group(a), now = group(b), out = [];
    for (const [op, i1, i2, j1, j2] of opcodes(old.map(n => n.key), now.map(n => n.key))) {
      if (op === 'equal') {
        out.push(...now.slice(j1, j2).map(n => n.raw));
        continue;
      }
      let at = i1;
      const removed = end => out.push(...old.slice(at, end).map(o => this.#mark(o, 'del')));
      for (const n of now.slice(j1, j2)) {
        const mate = (i2 - i1) * (j2 - j1) <= 40_000 ? mateOf(old, at, i2, n) : -1;
        if (mate < 0) {
          out.push(this.#mark(n, 'ins'));
          continue;
        }
        removed(mate);
        out.push(n.start + this.#kids(old[mate], n) + (n.tag[0] === '#' ? '' : `</${n.tag}>`));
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
        const parts = text.match(/\s*\S+\s*/g)?.map(w => ({ key: w.trim(), ins: w, del: w }));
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
        this.#tally(new Count(words(unesc(noTags(part.map(t => t.key).join(' '), ' ')))));
        out.push(`<${how}>${part.map(t => t[how]).join('')}</${how}>`);
      }
    }
    return out.join('');
  }
}


// ---------------------------------------------------------------- 판 데이터

/** versions: 최신부터 {sha, date, title, html, codes}. 목록 파일의 해시를 돌려준다. */
export function write(folder, versions, libs) {
  mkdirSync(folder, { recursive: true });
  const index = versions.map((v, i) => {
    const data = { html: v.html }, before = versions[i + 1];
    let label = 'first';
    if (before) {
      const d = new Diff(before.html, v.html), sameCode = before.codes.join('\0') === v.codes.join('\0');
      label = d.ratio > MAJOR ? 'major' : d.chars <= MINOR && sameCode ? 'minor' : '';
      if (label !== 'major') data.diff = d.html;
      if (d.same && sameCode) data.same = true;
    }
    const text = JSON.stringify(data);
    writeFileSync(path(folder, `${v.sha.slice(0, 10)}.json`), text);
    return { v: v.sha.slice(0, 10), date: v.date, title: v.title, label, h: sha256(text).slice(0, 8) };
  });
  const text = JSON.stringify({ versions: index, libs });
  writeFileSync(path(folder, 'index.json'), text);
  return sha256(text).slice(0, 8);
}
