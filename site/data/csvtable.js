// CSV 파일을 표로 만든다. 정렬과 필터는 site.js가 붙인다.
import { esc, isObject, loose, Problem } from '../shared/text.js';
import { tr } from '../shared/i18n.js';

const NUMBER = /^[+\-−]?(\d[\d,]*)?\.?\d+(e[+-]?\d+)?%?$/i;

function decode(data) {
  for (const encoding of ['utf-8', 'euc-kr']) {  // euc-kr은 CP949까지 읽는다. 한국어 엑셀이 저장한 CSV
    try {
      return new TextDecoder(encoding, { fatal: true }).decode(data);
    } catch { /* 다음 것으로 읽는다 */ }
  }
  throw new Problem('글자를 읽을 수 없습니다(UTF-8이나 CP949로 저장하세요)');
}

/** 따옴표로 감싼 칸에는 쉼표, 줄바꿈, 겹쳐 적은 따옴표가 들 수 있다. */
function parse(text, comma) {
  const rows = [];
  let row = [], cell = '', quoted = false, fresh = true;  // fresh: 칸의 첫 글자
  const endCell = () => { row.push(cell); cell = ''; fresh = true; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += c; i++; } else quoted = false;
    } else if (c === '"' && fresh) {
      quoted = true;
      fresh = false;
    } else if (c === comma) {
      endCell();
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      endCell();
      rows.push(row);
      row = [];
    } else {
      cell += c;
      fresh = false;
    }
  }
  if (!fresh || row.length) {
    endCell();
    rows.push(row);
  }
  return rows;
}

const cell = v => v === undefined || v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v).trim();

/** 파일 내용을 {names: 열 이름, rows}로. 표가 아니면 null. 이름이 같은 열은 뒤의 것에 번호를 붙인다. */
export function table(data, file) {
  let head, rows;
  try {
    if (/\.json$/i.test(file)) {
      const list = JSON.parse(loose(data));
      if (!Array.isArray(list) || !list.length || !list.every(isObject)) return null;
      head = [...new Set(list.flatMap(Object.keys))];
      rows = list.map(x => head.map(k => cell(x[k])));
    } else {
      const all = parse(decode(data), /\.tsv$/i.test(file) ? '\t' : ',').filter(r => r.some(c => c.trim()));
      if (!all.length) return null;
      head = all[0];
      const width = Math.max(...[head.length, ...new Set(all.map(r => r.length))]);
      head = Array.from({ length: width }, (_, i) => cell(head[i]));
      rows = all.slice(1).map(r => head.map((_, i) => cell(r[i])));
    }
  } catch (e) {
    if (e instanceof Problem || e instanceof SyntaxError) return null;
    throw e;
  }
  const seen = new Map(), names = head.map((name, i) => {
    name ||= tr('csv.columnNumber', { n: i + 1 });
    const n = (seen.get(name) ?? 0) + 1;
    seen.set(name, n);
    return n > 1 ? `${name} (${n})` : name;
  });
  return { names, rows };
}

/** name은 파일 이름, href는 내려받을 주소. 행은 limit개까지만 넣고(false면 모두) 나머지는 내려받게 한다. hints(열 이름 → 뜻)는 머리글에 마우스를 올리면 뜬다. key는 행을 가려내는 열의 자리이고, 있으면 행마다 인용할 수 있다(site.js). 읽을 수 없으면 Problem을 낸다. */
export function render(data, name, href, limit, hints = new Map(), key = []) {
  const max = limit === false ? Infinity : limit;
  const rows = parse(decode(data), name.toLowerCase().endsWith('.tsv') ? '\t' : ',').filter(r => r.some(c => c.trim()));
  if (!rows.length) throw new Problem('내용이 없습니다');
  const cols = rows.reduce((n, r) => Math.max(n, r.length), 0);
  const [top, ...body] = rows.map(r => [...r, ...Array(cols - r.length).fill('')]);
  const style = top.map((_, c) => body.some(r => r[c].trim()) && body.every(r => !r[c].trim() || NUMBER.test(r[c].trim())) ? ' style="text-align:right"' : '');
  const hint = c => hints.has(c.trim()) ? ` title="${esc(hints.get(c.trim()))}"` : '';
  const line = (tag, r) => `<tr>${r.map((c, i) => `<${tag}${style[i]}${tag === 'th' ? hint(c) : ''}>${esc(c)}</${tag}>`).join('')}</tr>`;
  const comma = n => n.toLocaleString('en-US');
  const more = body.length > max ? `<span class="csv-more">${tr('csv.truncated', { total: comma(body.length), shown: comma(max) })}</span>` : '';
  return `<div class="file-tools">${more}<a href="${esc(href)}" download="${esc(name)}">${tr('csv.download')}</a></div>`
    + `<div class="csv-scroll" tabindex="0"${key.length ? ` data-key="${key.join()}"` : ''}><table class="csv-data"><thead>${line('th', top)}</thead>\n<tbody>`
    + body.slice(0, max).map(r => line('td', r)).join('\n') + '</tbody></table></div>\n';
}
