// BibTeX 파일을 읽고, 본문 인용(홍길동, 2024)과 참고문헌 목록의 글을 만든다. 외부 패키지를 쓰지 않는다.
import { compareAll, esc, Problem, squeeze, W, words } from '../shared/text.js';
import { language, tr } from '../shared/i18n.js';

const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').map((m, i) => [m, String(i + 1)]);
const ACCENTS = { '"': '\u0308', "'": '\u0301', '`': '\u0300', '^': '\u0302', '~': '\u0303', '=': '\u0304', '.': '\u0307',
  u: '\u0306', v: '\u030c', H: '\u030b', c: '\u0327', k: '\u0328', r: '\u030a', d: '\u0323', b: '\u0331' };
const LETTERS = { ss: 'ß', o: 'ø', O: 'Ø', l: 'ł', L: 'Ł', ae: 'æ', AE: 'Æ', oe: 'œ', OE: 'Œ', aa: 'å', AA: 'Å', i: 'ı', j: 'ȷ' };
const LETTER = new RegExp(`\\\\(${Object.keys(LETTERS).sort((a, b) => b.length - a.length).join('|')})(?![A-Za-z])(?:\\{\\}|\\s+)?`, 'g');
const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3]/;
/** 한글·한자·가나 문헌의 저자를 잇는 말. 가나가 있거나 일본어 사이트의 한자 문헌은 일본어로 적는다. */
const joiners = text => !/[\uac00-\ud7a3]/.test(text) && (/[\u3040-\u30ff]/.test(text) || language() === 'ja')
  ? { and: '・', more: 'ほか' } : { and: '·', more: ' 외' };
const RAW = new Set(['url', 'doi', 'howpublished', 'author', 'editor']);  // 글로 다듬지 않고 두는 항목(이름은 나눈 뒤에 다듬는다)

/** i부터 읽어 짝이 맞는 닫는 글자의 자리. 없으면 -1. */
function closing(s, i, close) {
  let depth = 0;
  for (; i < s.length; i++) {
    const c = s[i];
    if (c === '\\') { i++; continue; }
    if (c === close && depth === 0) return i;
    if (c === '{') depth++;
    else if (c === '}' && --depth < 0) return -1;
  }
  return -1;
}

/** LaTeX 표기를 글로 바꾼다. */
function plain(s) {
  const accent = (mark, letter) => (letter + ACCENTS[mark]).normalize('NFC');
  return squeeze(s
    .replace(/\\(["'`^~=.])\s*\{?\\?([A-Za-z])\}?/g, (_, mark, letter) => accent(mark, letter))
    .replace(/\\([uvHckrdb])(?:\s*\{\\?([A-Za-z])\}|\s+([A-Za-z]))/g, (_, mark, a, b) => accent(mark, a ?? b))
    .replace(LETTER, (_, name) => LETTERS[name])
    .replace(/\\[A-Za-z]+\s*(?=\{)/g, '')  // \emph{…} → …
    .replace(/(?<!\\)~/g, ' ')
    .replace(/(?<!\\)[{}]/g, '')
    .replace(/\\([&%$#_{}~])/g, '$1')
    .replaceAll('---', '—').replaceAll('--', '–').replaceAll('``', '“').replaceAll("''", '”'));
}

/** 정규식을 그 자리에서만 맞춰 본다. */
function at(regex, s, i) {
  regex.lastIndex = i;
  return regex.exec(s);
}

/** [인용 키 → {type, 항목…}, 잘못된 점] */
export function parse(text) {
  const entries = new Map(), errors = [], strings = new Map(MONTHS);

  function value(s, i) {
    const parts = [];
    for (;;) {
      i += at(/\s*/y, s, i)[0].length;
      if (s[i] === '{' || s[i] === '"') {
        const end = closing(s, i + 1, s[i] === '{' ? '}' : '"');
        if (end < 0) throw new Problem('괄호나 따옴표가 닫히지 않았습니다');
        parts.push(s.slice(i + 1, end));
        i = end + 1;
      } else {
        const m = at(/[^\s,#{}"=]+/y, s, i);
        if (!m) throw new Problem('값이 없습니다');
        parts.push(strings.get(m[0].toLowerCase()) ?? m[0]);
        i += m[0].length;
      }
      const more = at(/\s*#/y, s, i);
      if (!more) return [parts.join(''), i];
      i += more[0].length;
    }
  }

  const start = /@\s*([A-Za-z]+)\s*([{(])/g;
  for (let m; (m = start.exec(text));) {
    const kind = m[1].toLowerCase(), line = text.slice(0, m.index).split('\n').length;
    const from = start.lastIndex, end = closing(text, from, m[2] === '{' ? '}' : ')');
    if (end < 0) {
      errors.push(`${line}행: @${kind}의 괄호가 닫히지 않았습니다`);
      break;
    }
    start.lastIndex = end + 1;
    if (kind === 'comment' || kind === 'preamble') continue;
    let body = text.slice(from, end), key;
    const fields = {};
    try {
      if (kind !== 'string') {
        const comma = body.indexOf(',');
        key = (comma < 0 ? body : body.slice(0, comma)).trim();
        body = comma < 0 ? '' : body.slice(comma + 1);
        if (!new RegExp(`^[${W}][${W}:./+-]*$`, 'u').test(key)) throw new Problem(`인용 키를 쓸 수 없습니다: '${key}'`);
      }
      for (let pos = 0; /[^\s,]/.test(body.slice(pos));) {
        const f = at(new RegExp(`[\\s,]*([${W}:+-]+)\\s*=`, 'uy'), body, pos);
        if (!f) throw new Problem(`읽을 수 없는 항목: '${body.slice(pos).trim().slice(0, 30)}'`);
        const [v, next] = value(body, pos + f[0].length);
        const name = f[1].toLowerCase();
        fields[name] = RAW.has(name) || kind === 'string' ? v.trim() : plain(v);
        pos = next;
      }
    } catch (e) {
      if (!(e instanceof Problem)) throw e;
      errors.push(`${line}행: ${e.message}`);
      continue;
    }
    if (kind === 'string') for (const [k, v] of Object.entries(fields)) strings.set(k, v);
    else if (entries.has(key)) errors.push(`${line}행: 이미 있는 인용 키 ${key}`);
    else entries.set(key, { type: kind, ...fields });
  }
  return [entries, errors];
}

/** 저자 항목을 [[성, 이름]]으로 나눈다. 단체와 한글·한자 이름은 [전체, '']이다. */
function names(raw) {
  const list = [], out = [];
  let depth = 0, word = '';
  for (const part of raw.split(/(\s+|[{}])/)) {  // 중괄호 밖의 and에서만 나눈다
    depth += (part === '{') - (part === '}');
    if (part === 'and' && depth === 0) {
      list.push(word);
      word = '';
    } else word += part;
  }
  for (let n of [...list, word]) {
    n = n.trim();
    if (!n) continue;
    if (n.startsWith('{') && closing(n, 1, '}') === n.length - 1) {
      out.push([plain(n), '']);
    } else if (n.includes(',')) {
      const parts = n.split(',').map(plain), last = parts[0], first = parts.at(-1);
      out.push(CJK.test(last) ? [last + first.replaceAll(' ', ''), ''] : [last, first]);
    } else if (CJK.test(n)) {
      out.push([n.length <= 6 ? plain(n).replaceAll(' ', '') : plain(n), '']);
    } else {
      const w = words(plain(n));
      let cut = w.findIndex((x, k) => k && k < w.length - 1 && /^\p{Ll}/u.test(x));  // van, de 같은 말은 성에 붙인다
      if (cut < 0) cut = Math.max(w.length - 1, 0);
      out.push([w.slice(cut).join(' '), w.slice(0, cut).join(' ')]);
    }
  }
  return out;
}

export function year(e) {
  const raw = e.year || e.date || '';
  return raw.match(/\d{4}/)?.[0] ?? (raw || tr('bib.noYear'));
}

const people = e => names(e.author || e.editor || '');

/** 본문 인용에 쓰는 저자 이름. */
export function short(e) {
  const who = people(e);
  if (!who.length) {
    const title = [...(e.title ?? tr('bib.noTitle'))];
    return title.length > 21 ? `「${title.slice(0, 20).join('')}…」` : `「${title.join('')}」`;
  }
  const lasts = who.map(n => n[0]), korean = CJK.test(lasts[0]);
  if (lasts.length > 2 || lasts.at(-1) === 'others') return korean ? lasts[0] + joiners(who.flat().join('') + (e.title ?? '')).more : `${lasts[0]} et al.`;
  return lasts.join(korean ? joiners(who.flat().join('') + (e.title ?? '')).and : ' & ');
}

/** 저자와 연도가 같은 문헌에 a, b를 붙인다. */
export function suffixes(entries, keys) {
  const groups = Map.groupBy(sort(entries, keys), k => short(entries.get(k)) + '\0' + year(entries.get(k)));
  return new Map([...groups.values()].filter(g => g.length > 1).flatMap(g => g.map((k, i) => [k, String.fromCharCode(97 + i % 26)])));
}

/** 한글·한자 문헌을 먼저, 그 안에서 저자, 연도, 제목 순서로. */
export function sort(entries, keys) {
  const order = k => {
    const e = entries.get(k);
    const who = people(e).map(n => n.join(' ')).join(' ') || e.title || '';
    return [CJK.test(who.slice(0, 1)) ? 0 : 1, who.toLowerCase(), year(e), e.title ?? ''];
  };
  return [...new Set(keys)].sort((a, b) => compareAll(order(a), order(b)));
}

function link(e) {
  const doi = (e.doi ?? '').replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)/i, '').replaceAll('\\', '');
  const url = (doi ? `https://doi.org/${doi}` : (e.url || e.howpublished || '').replace(/\\([&%$#_~])/g, '$1')).replace(/^\\url\{(.*)\}$/, '$1');
  return /^https?:\/\//.test(url) ? `<a href="${esc(url)}">${esc(url)}</a>` : '';
}

/** 참고문헌 목록의 한 줄(HTML). */
export function full(e, suffix = '') {
  let who = people(e);
  const more = who.at(-1)?.[0] === 'others';
  if (more) who = who.slice(0, -1);
  const korean = CJK.test(who.length ? who[0][0] : e.title ?? '');
  const y = year(e) + suffix, title = e.title ?? tr('bib.noTitle');
  const where = e.journal || e.journaltitle || e.booktitle || '';
  const volume = e.volume ?? '', issue = e.number || e.issue || '', pages = (e.pages ?? '').replace(/(?<=\d)-(?=\d)/g, '–');
  const vol = volume && issue ? `${volume}(${issue})` : volume || issue;
  let house = e.publisher || e.school || e.institution || e.organization || e.howpublished || '';
  house = /^(\\url|https?:)/.test(house) ? '' : plain(house);
  const tail = (vol && `${esc(vol)}`), page = pages && `, ${esc(pages)}`;
  let parts;
  if (korean) {
    const { and, more: others } = joiners(who.flat().join('') + (e.title ?? ''));
    const head = who.map(n => n[0]).join(and) + (more ? others : '');
    parts = [who.length ? `${esc(head)}(${esc(y)})` : '', where || !['book', 'proceedings'].includes(e.type) ? `「${esc(title)}」` : `『${esc(title)}』`];
    if (!who.length) parts[1] += `(${esc(y)})`;
    if (where) parts.push(`『${esc(where)}』${tail && ' ' + tail}${page}`);
  } else {
    const initials = s => words(s).map(w => w.split('-').filter(Boolean).map(p => [...p][0] + '.').join('-')).join(' ');
    const all = who.map(([a, b]) => b ? `${a}, ${initials(b)}` : a);
    const head = more ? all.join(', ') + ', et al.' : all.length > 1 ? all.slice(0, -1).join(', ') + ', & ' + all.at(-1) : all.join('');
    const t = where ? esc(title) : `<em>${esc(title)}</em>`;
    parts = [who.length ? `${esc(head)} (${esc(y)})` : '', who.length ? t : `${t} (${esc(y)})`];
    if (where) parts.push(`${e.booktitle && !e.journal ? 'In ' : ''}<em>${esc(where)}</em>${tail && ', ' + tail}${page}`);
  }
  parts.push(esc(house), esc(e.note ?? ''));
  const text = parts.flatMap((p, i) => p ? [i ? p.replace(/\.+$/, '') : p] : []).join('. ');
  return [(text + '.').replace(/\.(<\/em>)?\.$/, (_, close = '') => close + '.'), link(e)].filter(Boolean).join(' ');
}
