// 두 목록에서 같은 부분을 찾는다. 파이썬 difflib의 SequenceMatcher(autojunk=False)와 같은 결과를 낸다.

/** [['equal' | 'change', i1, i2, j1, j2], …]. 글(문자열)의 배열 두 개를 받는다. */
export function opcodes(a, b) {
  const where = new Map();
  b.forEach((x, j) => where.has(x) ? where.get(x).push(j) : where.set(x, [j]));

  /** a[alo:ahi]와 b[blo:bhi]에서 가장 길게 이어진 같은 부분 */
  function longest(alo, ahi, blo, bhi) {
    let best = [alo, blo, 0], before = new Map();
    for (let i = alo; i < ahi; i++) {
      const now = new Map();
      for (const j of where.get(a[i]) ?? []) {
        if (j < blo) continue;
        if (j >= bhi) break;
        const k = (before.get(j - 1) ?? 0) + 1;
        now.set(j, k);
        if (k > best[2]) best = [i - k + 1, j - k + 1, k];
      }
      before = now;
    }
    return best;
  }

  const queue = [[0, a.length, 0, b.length]], blocks = [];
  while (queue.length) {
    const [alo, ahi, blo, bhi] = queue.pop(), [i, j, k] = longest(alo, ahi, blo, bhi);
    if (!k) continue;
    blocks.push([i, j, k]);
    if (alo < i && blo < j) queue.push([alo, i, blo, j]);
    if (i + k < ahi && j + k < bhi) queue.push([i + k, ahi, j + k, bhi]);
  }
  blocks.sort((x, y) => x[0] - y[0]);

  const out = [];
  let i = 0, j = 0;
  for (const [ai, bj, size] of [...blocks, [a.length, b.length, 0]]) {
    if (i < ai || j < bj) out.push(['change', i, ai, j, bj]);
    if (size && out.at(-1)?.[0] === 'equal') [out.at(-1)[2], out.at(-1)[4]] = [ai + size, bj + size];  // 이어진 것은 하나로
    else if (size) out.push(['equal', ai, ai + size, bj, bj + size]);
    [i, j] = [ai + size, bj + size];
  }
  return out;
}
