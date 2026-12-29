// 두 본문의 비교: 표의 칸과 행.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Diff, MAJOR } from '../site/editions/diff.js';

const tableOf = (head, ...rows) => `<table>\n<thead><tr>${head.map(x => `<th>${x}</th>`).join('')}</tr></thead>\n<tbody>${rows.map(r => `<tr>${r.map(x => `<td>${x}</td>`).join('')}</tr>`).join('\n')}</tbody></table>`;
/** 견준 표의 행마다 칸의 글. 바뀐 칸은 -옛+새로 적는다. */
const cellsIn = html => [...html.matchAll(/<tr>(.*?)<\/tr>/gs)].map(([, row]) => [...row.matchAll(/<t[hd]>(.*?)<\/t[hd]>/gs)]
  .map(([, cell]) => cell.replace(/<del>(.*?)<\/del>/g, '-$1').replace(/<ins>(.*?)<\/ins>/g, '+$1')));

test('표에서 바뀐 값은 그 칸에 보이고, 열을 더하거나 빼도 다른 열이 밀리지 않는다', () => {
  let d = new Diff(tableOf(['지역', '인구'], ['가', '10'], ['나', '7']), tableOf(['지역', '인구'], ['가', '20'], ['나', '7']));
  assert.deepEqual(cellsIn(d.html), [['지역', '인구'], ['가', '-10+20'], ['나', '7']]);
  d = new Diff(tableOf(['지역', '면적', '인구'], ['가', '3', '10']), tableOf(['지역', '인구', '비고'], ['가', '20', '새'], ['다', '5', '끝']));
  assert.deepEqual(cellsIn(d.html), [['지역', '-면적', '인구', '+비고'], ['가', '-3', '-10+20', '+새'], ['+다', '', '+5', '+끝']]);
});

test('200행이 넘는 표의 값이 모두 바뀌어도 행끼리 견준다', () => {
  const rows = (n, v) => Array.from({ length: n }, (_, i) => [`r${i}`, `x${i}`, `y${i}`, `z${i}`, `${v}${i}`]);
  const head = ['n', 'a', 'b', 'c', 'd'];
  const d = new Diff(tableOf(head, ...rows(500, 'old')), tableOf(head, ...rows(500, 'new')));
  assert.ok(d.ratio < MAJOR, String(d.ratio));
  assert.deepEqual(cellsIn(d.html)[500], ['r499', 'x499', 'y499', 'z499', '-old499+new499']);
  // 앞의 행을 많이 빼도 남은 행을 찾는다.
  const cut = new Diff(tableOf(head, ...rows(500, 'old')), tableOf(head, ...rows(500, 'new').slice(150)));
  assert.deepEqual(cellsIn(cut.html).at(-1), ['r499', 'x499', 'y499', 'z499', '-old499+new499']);
});
