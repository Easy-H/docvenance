// CSV 파일을 표로 만든다. 정렬과 필터는 site.js가 붙인다.
import { esc, Problem } from './text.js';

const NUMBER = /^[+\-−]?(\d[\d,]*)?\.?\d+(e[+-]?\d+)?%?$/i;

export function decode(data) {
  for (const encoding of ['utf-8', 'euc-kr']) {  // euc-kr은 CP949까지 읽는다. 한국어 엑셀이 저장한 CSV
    try {
      return new TextDecoder(encoding, { fatal: true }).decode(data);
    } catch { /* 다음 것으로 읽는다 */ }
  }
  throw new Problem('글자를 읽을 수 없습니다(UTF-8이나 CP949로 저장하세요)');
}

/** 따옴표로 감싼 칸에는 쉼표, 줄바꿈, 겹쳐 적은 따옴표가 들 수 있다. */
export function parse(text, comma) {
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

/** name은 파일 이름, href는 내려받을 주소. 행은 limit개까지만 넣고(false면 모두) 나머지는 내려받게 한다. 읽을 수 없으면 Problem을 낸다. */
export function render(data, name, href, limit) {
  const max = limit === false ? Infinity : limit;
  const rows = parse(decode(data), name.toLowerCase().endsWith('.tsv') ? '\t' : ',').filter(r => r.some(c => c.trim()));
  if (!rows.length) throw new Problem('내용이 없습니다');
  const cols = rows.reduce((n, r) => Math.max(n, r.length), 0);
  const [top, ...body] = rows.map(r => [...r, ...Array(cols - r.length).fill('')]);
  const style = top.map((_, c) => body.some(r => r[c].trim()) && body.every(r => !r[c].trim() || NUMBER.test(r[c].trim())) ? ' style="text-align:right"' : '');
  const line = (tag, r) => `<tr>${r.map((c, i) => `<${tag}${style[i]}>${esc(c)}</${tag}>`).join('')}</tr>`;
  const comma = n => n.toLocaleString('en-US');
  const more = body.length > max ? `<span class="csv-more">전체 ${comma(body.length)}행 중 처음 ${comma(max)}행</span>` : '';
  return `<div class="file-tools">${more}<a href="${esc(href)}" download="${esc(name)}">CSV 내려받기</a></div>`
    + `<div class="csv-scroll" tabindex="0"><table class="csv-data"><thead>${line('th', top)}</thead>\n<tbody>`
    + body.slice(0, max).map(r => line('td', r)).join('\n') + '</tbody></table></div>\n';
}
