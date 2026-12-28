// 만든 사이트 전체의 크기를 재서 알린다. GitHub Pages에 올릴 수 있는 크기는 1GB까지다.
import { appendFileSync, readFileSync, statSync } from 'node:fs';
import { join as path } from 'node:path';
import { filesIn } from '../editions/archive.js';
import { esc, sha256, suffix } from '../shared/text.js';

const NEAR = 700_000_000, LIMIT = 1_000_000_000;
const DATA = new Set(['.csv', '.tsv', '.json', '.geojson', '.topojson', '.kml', '.gpx', '.ipynb', '.xlsx', '.xml', '.zip']);
const IMAGE = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.svg', '.tif', '.tiff']);
const INDEX = new Set(['assets/search.json', 'assets/aliases.json', 'v/index.json', 'llms.txt', 'sitemap.xml', 'feed.xml', 'data-feed.xml']);
const CODE = /(^|\/)(site\.js|style\.css|map\.js|land\.json)$/;

const mb = n => `${(n / 1e6).toFixed(1)}MB`, total = list => list.reduce((sum, f) => sum + f.size, 0);

function kindOf(p) {
  if (/(^|\/)_history\//.test(p)) return '타임머신';
  if (/(^|\/)_run\//.test(p)) return '정적 그림';
  if (INDEX.has(p)) return '색인과 피드';
  if (/^(assets|v)\//.test(p) && CODE.test(p)) return '화면 코드';
  const ext = suffix(p);
  return ext === '.html' ? 'HTML' : ext === '.md' ? 'Markdown' : DATA.has(ext) ? '데이터' : IMAGE.has(ext) ? '이미지' : '기타';
}

/** 내용이 같은 파일의 묶음. 하나만 남겼을 때 줄어드는 크기가 큰 것부터. 크기가 같은 것만 내용을 읽는다. */
function repeated(out, files) {
  const same = [...Map.groupBy(files.filter(f => f.size), f => f.size).values()].filter(l => l.length > 1);
  return same.flatMap(l => [...Map.groupBy(l, f => sha256(readFileSync(path(out, f.path)))).values()]).filter(l => l.length > 1)
    .map(l => ({ path: l[0].path, count: l.length, extra: l[0].size * (l.length - 1) })).sort((a, b) => b.extra - a.extra);
}

/** archived는 판을 보관하며 만들었는가. 1GB를 넘으면 warn으로 빌드를 실패시켜 배포를 막는다. */
export function report(out, archived, { notice, warn, say }) {
  const files = filesIn(out).map(p => ({ path: p, size: statSync(path(out, p)).size, old: archived && p.startsWith('v/'), kind: kindOf(p) }));
  const all = total(files), old = total(files.filter(f => f.old)), near = all >= NEAR;
  say(`사이트 크기 ${mb(all)}(${archived ? `보관한 판 ${mb(old)}` : '보관한 판 제외'})`);

  const big = near ? files.toSorted((a, b) => b.size - a.size).slice(0, 10) : [], twice = near ? repeated(out, files).slice(0, 10) : [];
  for (const f of big) say(`  ${mb(f.size)} ${f.path}`);
  for (const r of twice) say(`  같은 파일 ${r.count}개, ${mb(r.extra)} 겹침: ${r.path}`);
  if (all > LIMIT) warn(`사이트가 ${mb(all)}입니다. GitHub Pages 사이트는 1GB까지라 배포할 수 없습니다. 내려받기 전용 자료부터 사이트에서 빼세요`);
  else if (near) notice(`사이트가 ${mb(all)}입니다. GitHub Pages 사이트는 1GB까지입니다`);

  if (!process.env.GITHUB_STEP_SUMMARY) return;
  const cell = s => esc(s).replace(/[\\|`*_[\]]/g, '\\$&'), table = (head, rows) => `| ${head.join(' | ')} |\n|${' --- |'.repeat(head.length)}\n${rows.map(r => `| ${r.join(' | ')} |\n`).join('')}\n`;
  const kinds = [...Map.groupBy(files, f => f.kind)].sort((a, b) => total(b[1]) - total(a[1]));
  const row = (name, list) => [name, mb(total(list.filter(f => !f.old))), ...(archived ? [mb(total(list.filter(f => f.old)))] : [])];
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## 사이트 크기: ${mb(all)}\n\n${archived ? '' : '보관한 판은 넣지 않은 크기입니다.\n\n'}`
    + table(['종류', '최신 사이트', ...(archived ? ['보관한 판'] : [])], [...kinds.map(([kind, list]) => row(kind, list)), row('합계', files)])
    + (big.length ? `### 가장 큰 파일\n\n${table(['파일', '크기'], big.map(f => [cell(f.path), mb(f.size)]))}` : '')
    + (twice.length ? `### 내용이 같은 파일\n\n이미 보관한 판의 파일은 인용한 주소가 바뀌지 않게 그대로 둡니다.\n\n${table(['파일', '개수', '겹친 크기'], twice.map(r => [cell(r.path), r.count, mb(r.extra)]))}` : ''));
}
