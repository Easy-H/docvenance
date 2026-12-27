// 표와 그래프의 데이터가 커밋마다 어떻게 바뀌었는지 견준다. 결과는 _data/<파일>.json에 두고, 독자가 데이터 수정일을 누르면 내려받는다.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join as path } from 'node:path';
import { table } from './csvtable.js';
import * as datadict from './datadict.js';
import { sha256 } from './text.js';
import * as timemachine from './timemachine.js';

const VERSIONS = 10;  // 최근에 바뀐 것을 이만큼 보인다
const SHOWN = 100;    // 한 번에 바뀐 값, 더한 행, 뺀 행을 저마다 이만큼 담는다
const BIG = 2_000_000;  // 이보다 큰 파일은 견주지 않는다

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

/** datapackage.json에 적은 기본 키로 행을 짝짓는다. 값이 비었거나 겹치는 행은 짝을 알 수 없으므로 loose에 [뺀 행, 더한 행]으로 둔다. */
function matchKey(a, b, names) {
  const at = names.map(n => [a.names.indexOf(n), b.names.indexOf(n)]), id = (r, side) => JSON.stringify(at.map(p => r[p[side]]));
  const sides = [a, b].map(({ rows }, side) => Map.groupBy(rows, r => id(r, side)));
  const bad = new Set(sides.flatMap((m, side) => [...m].filter(([, rows]) => rows.length > 1 || at.some(p => rows[0][p[side]] === '')).map(([k]) => k)));
  const [before, after] = sides.map(m => new Map([...m].filter(([k]) => !bad.has(k)).map(([k, [r]]) => [k, r])));
  const loose = [a, b].map(({ rows }, side) => rows.filter(r => bad.has(id(r, side))));
  return { before, after, key: at, loose };
}

/** 똑같은 행을 지우고 남은 [뺀 행, 더한 행] */
function leftover(before, after) {
  const text = r => JSON.stringify(r), left = new Map();
  for (const r of before) left.set(text(r), [...(left.get(text(r)) ?? []), r]);
  const added = after.filter(r => !left.get(text(r))?.pop());
  return [[...left.values()].flat(), added];
}

/** 두 표의 차이. 같으면 changed, added, removed가 0이고 열도 그대로다. keys는 [앞의 표, 뒤의 표]에 적은 기본 키(열 이름 목록, 없으면 빈 목록)다.
 *  앞의 표에 적지 않았으면 뒤의 것을 쓴다. declared는 적은 키로 짝지었는가, note는 적은 키를 그대로 쓰지 못한 까닭이다. */
export function compareTables(a, b, [oldKey, newKey] = [[], []]) {
  const common = a.names.filter(n => b.names.includes(n));
  const out = { key: [], columns: { added: b.names.filter(n => !common.includes(n)), removed: a.names.filter(n => !common.includes(n)), renamed: [] }, names: b.names, oldNames: a.names };
  const declared = newKey.length > 0 && newKey.every(n => common.includes(n)), notes = [];
  if (oldKey.length && JSON.stringify(oldKey) !== JSON.stringify(newKey)) notes.push(`기본 키가 바뀜: ${oldKey.join(', ')} → ${newKey.join(', ') || '없음'}`);
  if (newKey.length && !declared) notes.push(`기본 키로 적은 열이 두 판에 모두 있지 않음: ${newKey.filter(n => !common.includes(n)).join(', ')}`);
  const found = declared ? matchKey(a, b, newKey) : common.length ? matchRows(a, b, common) : null;
  if (found?.loose?.some(rows => rows.length)) notes.push('기본 키가 비었거나 겹치는 행은 더한 행과 뺀 행으로 보임');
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
    if (found.loose) {
      const [gone, more] = leftover(...found.loose);
      removed.push(...gone);
      added.push(...more);
    }
  } else {
    // 행을 가려낼 열이 없으면, 양쪽에 똑같이 있는 행을 지우고 남은 것을 더하고 뺀 행으로 본다.
    [removed, added] = leftover(a.rows, b.rows);
  }
  return { ...out, declared, note: notes.join(' · '), counts: { changed: changed.length, rows, added: added.length, removed: removed.length },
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
    const keys = list.map(v => datadict.primaryKeyOf(datadict.find(v.path, p => timemachine.show(docs, v.sha, p))));
    for (let i = 0; i + 1 < list.length && i < VERSIONS; i++) {
      if (!tables[i] || !tables[i + 1]) break;
      const { sha, date, title } = list[i];
      versions.push({ sha, date, title, ...compareTables(tables[i + 1], tables[i], [keys[i + 1], keys[i]]) });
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
