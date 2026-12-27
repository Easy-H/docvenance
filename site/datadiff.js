// 표와 그래프의 데이터가 커밋마다 어떻게 바뀌었는지 견준다. 결과는 _data/<파일>.json에 두고, 독자가 데이터 수정일을 누르면 내려받는다.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join as path } from 'node:path';
import { decode, parse } from './csvtable.js';
import { isObject, loose, Problem, sha256 } from './text.js';
import * as timemachine from './timemachine.js';

const VERSIONS = 10;  // 최근에 바뀐 것을 이만큼 보인다
const SHOWN = 100;    // 한 번에 바뀐 값, 더한 행, 뺀 행을 저마다 이만큼 담는다
const BIG = 2_000_000;  // 이보다 큰 파일은 견주지 않는다

const cell = v => v === undefined || v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v).trim();

/** 파일 내용을 {names: 열 이름, rows}로. 표가 아니면 null. 이름이 같은 열은 뒤의 것에 번호를 붙인다. */
function table(data, file) {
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
    name ||= `${i + 1}번째 열`;
    const n = (seen.get(name) ?? 0) + 1;
    seen.set(name, n);
    return n > 1 ? `${name} (${n})` : name;
  });
  return { names, rows };
}

/** 표기만 다른 수(1과 1.0)는 같은 값이다. */
const same = (a, b) => a === b || a !== '' && b !== '' && /^[+-]?[\d.]/.test(a) && Number(a) === Number(b);

const keysOf = (rows, columns) => {
  const out = new Map();
  for (const r of rows) {
    const key = JSON.stringify(columns.map(c => r[c]));
    if (out.has(key) || columns.every(c => r[c] === '')) return null;  // 행을 가려내지 못한다
    out.set(key, r);
  }
  return out;
};

/** 두 표에서 같은 행을 가려낼 열. 왼쪽부터 이은 열(하나부터 다섯까지)과 다른 열 하나씩 가운데 가장 많은 행이 짝지어지는 것을 고른다. 같으면 앞의 것이다. */
function matchRows(a, b, common) {
  const pairs = common.map(name => [a.names.indexOf(name), b.names.indexOf(name)]);
  const choices = [];
  for (let n = 1; n <= Math.min(5, pairs.length); n++) choices.push(pairs.slice(0, n));
  choices.push(...pairs.slice(1).map(p => [p]));
  let best = null;
  for (const choice of choices) {
    const before = keysOf(a.rows, choice.map(p => p[0])), after = before && keysOf(b.rows, choice.map(p => p[1]));
    if (!after) continue;
    const matched = [...after.keys()].filter(k => before.has(k)).length;
    if (!best || matched > best.matched) best = { matched, before, after, key: choice };
  }
  // 절반도 짝짓지 못하는 열은 행의 이름이 아니라 우연히 겹치지 않은 값이다.
  return best && best.matched * 2 >= Math.min(a.rows.length, b.rows.length) ? best : null;
}

/** 두 표의 차이. 같으면 changed, added, removed가 0이고 열도 그대로다. */
export function compareTables(a, b) {
  const common = a.names.filter(n => b.names.includes(n));
  const out = { key: [], columns: { added: b.names.filter(n => !common.includes(n)), removed: a.names.filter(n => !common.includes(n)), renamed: [] }, names: b.names, oldNames: a.names };
  const found = common.length ? matchRows(a, b, common) : null;
  let changed = [], added, removed, rows = 0;
  if (found) {
    const matched = [...found.after].filter(([k]) => found.before.has(k)).map(([k, r]) => [found.before.get(k), r]);
    // 값이 모두 같은 열은 이름만 바꾼 것이다.
    for (const from of [...out.columns.removed]) {
      const i = a.names.indexOf(from), to = matched.length && out.columns.added.find(n => matched.every(([x, y]) => same(x[i], y[b.names.indexOf(n)])) && matched.some(([x]) => x[i] !== ''));
      if (!to) continue;
      out.columns.renamed.push([from, to]);
      out.columns.removed = out.columns.removed.filter(n => n !== from);
      out.columns.added = out.columns.added.filter(n => n !== to);
    }
    const compared = common.map(n => [n, a.names.indexOf(n), b.names.indexOf(n)]);
    out.key = found.key.map(([, i]) => b.names[i]);
    for (const [x, y] of matched) {
      const cells = compared.filter(([, i, j]) => !same(x[i], y[j])).map(([n, i, j]) => [found.key.map(([, k]) => y[k]), n, x[i], y[j]]);
      if (cells.length) rows++;
      changed.push(...cells);
    }
    added = [...found.after].filter(([k]) => !found.before.has(k)).map(([, r]) => r);
    removed = [...found.before].filter(([k]) => !found.after.has(k)).map(([, r]) => r);
  } else {
    // 행을 가려낼 열이 없으면, 양쪽에 똑같이 있는 행을 지우고 남은 것을 더하고 뺀 행으로 본다.
    const text = r => JSON.stringify(r), left = new Map();
    for (const r of a.rows) left.set(text(r), [...(left.get(text(r)) ?? []), r]);
    added = b.rows.filter(r => !left.get(text(r))?.pop());
    removed = [...left.values()].flat();
  }
  return { ...out, counts: { changed: changed.length, rows, added: added.length, removed: removed.length },
    changed: changed.slice(0, SHOWN), added: added.slice(0, SHOWN), removed: removed.slice(0, SHOWN) };
}

/** 데이터 파일의 바뀐 기록을 만들어 두고 그 주소를 돌려주는 함수를 만든다. 보일 것이 없으면 빈 글을 돌려준다.
 *  hidden은 time_machine.hide_commits, seen에는 본 커밋을 모은다. */
export function recorder(docs, out, hidden, seen) {
  const made = new Map();
  const make = file => {
    if (!/\.(csv|tsv|json)$/i.test(file) || /\.v[lg]\.json$/i.test(file)) return '';
    const all = timemachine.revisions(docs, file);
    for (const v of all) seen.add(v.sha);
    const list = [];  // 최신부터. 견줄 앞의 것까지 하나 더 모은다
    for (const v of all.filter((v, i) => !i || !hidden.some(h => v.sha.startsWith(h)))) {
      const data = timemachine.show(docs, v.sha, v.path);
      if (!data || data.length > BIG) break;
      if (list.at(-1)?.data.equals(data)) list.pop();
      if (list.length > VERSIONS) break;
      list.push({ ...v, data });
    }
    const tables = list.map(v => table(v.data, v.path)), versions = [];
    for (let i = 0; i + 1 < list.length && i < VERSIONS; i++) {
      if (!tables[i] || !tables[i + 1]) break;
      const { sha, date, title } = list[i];
      versions.push({ sha, date, title, ...compareTables(tables[i + 1], tables[i]) });
    }
    if (!versions.length) return '';
    const text = JSON.stringify({ file: file.split('/').at(-1), more: list.length > VERSIONS, versions });
    const name = `_data/${sha256(file).slice(0, 12)}.json`;
    mkdirSync(path(out, '_data'), { recursive: true });
    writeFileSync(path(out, name), text);
    return `${name}?h=${sha256(text).slice(0, 8)}`;
  };
  return file => {
    if (!made.has(file)) made.set(file, make(file));
    return made.get(file);
  };
}
