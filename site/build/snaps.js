// 펼친 파일의 대기 그림을 페이지에 채운다.
import { readFileSync, writeFileSync } from 'node:fs';
import { join as path } from 'node:path';
import { take } from '../preview/jssnap.js';
import { replaceOnce } from '../shared/text.js';

// ---------------------------------------------------------------- 정적 그림

/** 펼친 파일의 대기 그림을 Chrome으로 만들어, 이미 써 둔 페이지의 자리 표시와 바꾼다. stills가 false면 자리 표시만 지운다. 그림이 빠진 페이지를 돌려준다. */
export async function fillSnaps(out, repo, snaps, notice, stills) {
  const pages = Map.groupBy(snaps.keys(), n => snaps[n].page), incomplete = new Set();
  const results = stills && snaps.length ? await take(out, pages, repo) : null;
  for (const [page, numbers] of pages) {
    const dest = path(out, page, 'index.html');
    let text = readFileSync(dest, 'utf8');
    for (const n of numbers) {
      const s = snaps[n], r = results?.get(n), where = `${s.md}: ${s.what}(${s.line}행)`;
      if (r?.note) notice(`${where}에서 오류가 났습니다: ${r.note}`);
      if (r?.error) notice(`${where}의 대기 그림을 만들지 못했습니다: ${r.error}`);
      if (!r || r.error) incomplete.add(page);
      const shown = r && !r.error ? `<div class="run-fallback run-auto"><div class="js-snap run-light">${r.light}</div><div class="js-snap run-dark">${r.dark}</div></div>` : '';
      text = replaceOnce(replaceOnce(text, `<!--rs-snap:${n}--><!--/rs-snap:${n}-->`, shown), ` data-snap="${n}"`, '');
    }
    writeFileSync(dest, text);
  }
  return incomplete;
}
