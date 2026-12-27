// 문서에 펼친 파일과, 빌드가 Chrome으로 만드는 정적 그림을 본다.
import assert from 'node:assert/strict';
import { appendFileSync, cpSync, existsSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { before, test } from 'node:test';
import { Archive } from '../site/archive.js';
import { take } from '../site/jssnap.js';
import { build, commit, exampleSite, maker, read, SITE, tempDir, writeFiles } from './helpers.js';

let site;
before(async () => { site = await exampleSite(); });

const count = (s, part) => s.split(part).length - 1;
const has = (s, ...parts) => { for (const part of parts) assert.ok(s.includes(part), `${part}이(가) 없습니다:\n${s.slice(0, 2000)}`); };
/** 이름(id)이 붙은 그림이나 표 */
function figure(page, name, kind = 'fig') {
  const start = page.indexOf(`<figure class="${kind}" id="${name}">`);
  assert.ok(start >= 0, `${name}이(가) 없습니다`);
  return page.slice(start, page.indexOf('</figure>', start));
}
/** 그 페이지를 보관한 판의 폴더 */
const keptWith = page => join(site.out, 'v', readdirSync(join(site.out, 'v')).find(v => existsSync(join(site.out, 'v', v, page))));
/** 보관한 페이지가 가리키는, 여러 판이 함께 쓰는 파일의 이름들 */
const sharedWith = page => [...read(keptWith(page), page, 'index.html').matchAll(/(?:href|src)="(?:\.\.\/)+(_objects\/[^"?#]+)/g)].map(m => decodeURIComponent(m[1])).filter(f => existsSync(join(site.out, 'v', f))).map(f => f.split('/').at(-1));

test('문단에 혼자 있는 파일을 펼친다', () => {
  const page = site.page('기능');
  has(figure(page, '값-목록', 'csv-table'), '<strong class="cap-n">표 1:</strong> <strong>값</strong> 목록</figcaption>', 'href="../data/표.csv" download="표.csv"');
  const place = figure(page, '주요-유적');
  has(place, 'href="../data/유적.geojson" download', '그림 1:</strong> 주요 유적', 'alt="지도: 졸본, 국내성"');  // 인쇄와 스크립트가 없을 때 쓸 그림
  assert.equal(count(place, 'class="js-snap'), 2);
  has(page, 'data-preview="map">지도 파일</a>');
  assert.ok(existsSync(join(site.out, 'assets/map.js')));
  assert.ok(existsSync(join(keptWith('기능'), 'data/유적.geojson')));
  assert.ok(sharedWith('기능').includes('site.js'));
});

test('그래프와 웹 페이지', () => {
  const page = site.page('기능'), graph = figure(page, '이름별-값'), frame = figure(page, '기준-바꾸기');
  has(graph, '그래프 1:</strong> 이름별 값', 'data-preview="graph"', '<svg');
  assert.equal(count(graph, 'class="js-snap'), 2);
  has(frame, '그래프 2:</strong> 기준 바꾸기', 'target="_blank" rel="noopener">따로 열기');
  assert.match(frame, /_run\/page\d+-1-light\.png/);
  has(page, 'data-preview="graph">그래프 파일</a>', 'data-preview="page">페이지 파일</a>');
  for (const f of ['charts/값.vl.json', 'charts/기준.html', 'data/표.csv']) assert.ok(existsSync(join(keptWith('기능'), f)), f);
});

test('악보, 구조식, Vega', () => {
  const page = site.page('형식');
  for (const [name, kind, label, link] of [['짧은-가락', 'score', '그림 1', '악보 파일'], ['짧은-노래', 'score', '그림 2', '악보 파일'],
    ['약의-구조', 'mol', '그림 3', '구조식 파일(SMILES)'], ['원-그래프', 'graph', '그래프 1', '그래프 파일(Vega)']]) {
    const shown = figure(page, name);
    has(shown, `data-preview="${kind}"`, `${label}:</strong>`, `${link} 내려받기`);
    assert.ok(count(shown, 'class="js-snap') === 2 && count(shown, '<svg') >= 2, name);
  }
  has(page, '아스피린');
  assert.equal(count(page, 'data-preview="score">악보 파일</a>'), 1);
  for (const f of ['files/가락.abc', 'files/노래.musicxml', 'files/약.smi', 'charts/원.vg.json', 'data/표.csv']) assert.ok(existsSync(join(keptWith('형식'), f)), f);
});

test('관계도, 지도, 3D 모델, PDF, 소리와 영상', () => {
  const page = site.page('자료');
  for (const [name, kind, label, link] of [['인물-관계', 'dot', '그림 1', '그래프 파일(Graphviz) 내려받기'], ['가-구역', 'map', '그림 2', 'TopoJSON 내려받기'], ['답사-지점', 'map', '그림 3', 'KML 내려받기'],
    ['걸은-길', 'map', '그림 4', 'GPX 내려받기'], ['돌기둥', 'model', '그림 5', '3D 파일 내려받기'], ['탑-모형', 'model', '그림 6', '3D 파일 내려받기'],
    ['단백질-나선', 'model', '그림 7', '3D 파일 내려받기'], ['두-쪽-문서', 'pdf', '', 'PDF 열기']]) {
    const shown = figure(page, name);
    has(shown, `data-preview="${kind}"`, link);
    assert.equal(count(shown, 'class="js-snap'), 2, name);
    if (label) has(shown, `${label}:</strong>`);
    else assert.ok(!shown.includes('cap-n'));  // 자료에는 번호를 붙이지 않는다
    assert.match(shown, kind === 'dot' ? /<svg/ : new RegExp(`_run/${kind}\\d+-1-dark\\.png`));
  }
  assert.ok(!page.includes('data-wait'));
  for (const [name, tag, file] of [['짧은-소리', 'audio', '소리.mp3'], ['짧은-영상', 'video', '영상.mp4']]) {
    const shown = figure(page, name);
    has(shown, `<${tag} controls preload="metadata"`, `src="../files/${file}"`);
    assert.ok(!shown.includes('js-run'));
  }
  for (const f of ['files/소리.mp3', 'files/영상.mp4', 'files/관계.dot', 'files/걸은 길.gpx', 'files/탑.glb']) assert.ok(existsSync(join(keptWith('자료'), f)), f);
  for (const name of [/^두 쪽\.pdf$/, /^pdf\d+-1-dark\.png$/]) assert.ok(sharedWith('자료').some(f => name.test(f)), String(name));
});

test('큰 3D 모델은 누를 때 불러온다', async () => {
  const n = 110_000, stl = Buffer.alloc(84 + 50 * n);
  stl.writeUInt32LE(n, 80);
  for (let i = 0; i < n; i++) {
    // 겹치지 않게 흩어 놓는다. 겹치면 그래픽 카드가 없는 컴퓨터(GitHub Actions)에서 그리는 데 몇 분이 걸린다.
    const x = i % 400, y = Math.floor(i / 400);
    [0, 0, 1, x, y, 0, x + .5, y, 0, x, y + .5, 0].forEach((v, k) => stl.writeFloatLE(v, 84 + 50 * i + 4 * k));
  }
  const r = await maker()({ 'README.md': '# 가\n\n[큰 것](a.stl)\n', 'a.stl': stl });
  assert.ok(r.code === 0 && r.page().includes('data-wait="6"') && count(r.page(), 'class="js-snap') === 2, r.said);
});

test('끝나지 않는 페이지는 포기하고 나머지 페이지의 그림을 만든다', async () => {
  const dir = tempDir(), page = (n, script) => `<!doctype html><meta charset="utf-8"><div class="js-run" data-snap="${n}"><div class="run-out"></div></div><script>addEventListener("load", () => { ${script} })</script>`;
  writeFiles(dir, { 'stuck/index.html': page(0, 'for (;;);'),
    'fine/index.html': page(1, "const b = document.querySelector('.js-run'); b.querySelector('.run-out').textContent = '됨'; b.classList.add('ready')") });
  const start = Date.now(), result = await take(dir, new Map([['stuck', [0]], ['fine', [1]]]), 'a/b', 6);
  assert.equal(result.get(0).error, '6초 안에 끝나지 않았습니다');
  assert.deepEqual([result.get(1).light, result.get(1).dark], ['됨', '됨']);
  assert.ok(Date.now() - start < 45_000);
});

test('그림을 만들지 않으면 자리 표시도 남지 않는다', async () => {
  const r = await maker()({ 'README.md': '# 가\n\n[곳](a.geojson)\n', 'a.geojson': '{"type": "Point", "coordinates": [127, 37]}' }, ['--no-stills']);
  assert.ok(r.code === 0 && r.page().includes('data-preview="map"') && !/rs-snap|data-snap|js-snap/.test(r.page()), r.said);
});

test('잘못된 관계도, 지도, 3D 모델, PDF', async () => {
  const bad = { 'a.pdf': '글', 'b.dot': '글', 'c.topojson': '{"type": "FeatureCollection"}', 'd.kml': '<gpx/>', 'e.gpx': '<gpx>', 'f.stl': '글', 'g.glb': '글', 'h.pdb': '글',
    'i.mp4': 'version https://git-lfs.github.com/spec/v1\n', 'j.mp3': '' };
  const r = await maker()({ 'README.md': '# 가\n\n' + [...Object.keys(bad), 'k.gv'].map(f => `[${f}](${f})\n\n`).join(''), ...bad, 'k.gv': 'graph { a -> b }' });
  assert.equal(r.code, 0, r.stderr);
  has(r.said, ...Object.keys(bad).map(f => `${f}을(를) 펼치지 못해`), 'Git LFS', '관계도(23행)의 대기 그림을 만들지 못했습니다');
});

test('잘못된 악보와 구조식', async () => {
  const files = { 'a.abc': '글', 'b.musicxml': '<svg/>', 'c.mxl': 'x', 'd.smi': '가나다', 'e.vg.json': '{"mark": "bar"}', 'f.abc': 'X:1\nK:C\n[[ C|\n', 'g.smi': 'CC(((' };
  const r = await maker()({ 'README.md': '# 가\n\n' + Object.keys(files).map(f => `[${f}](${f})\n\n`).join(''), ...files });
  assert.equal(r.code, 0, r.stderr);
  has(r.said, ...Object.keys(files).slice(0, 5).map(f => `${f}을(를) 펼치지 못해`), '악보(13행)에서 오류가 났습니다', '구조식(15행)의 대기 그림을 만들지 못했습니다: CC(((');
});

test('잘못된 그래프와 웹 페이지', async () => {
  const r = await maker()({ 'README.md': '# 가\n\n[아님](a.vl.json)\n\n[오류](b.html)\n\n[보통](c.json)\n', 'a.vl.json': '{"a": 1}', 'c.json': '{"mark": "bar"}', 'b.html': '<p>글</p><script>없는함수()</script>' });
  assert.equal(r.code, 0, r.stderr);
  has(r.said, 'a.vl.json을(를) 펼치지 못해', '웹 페이지(5행)에서 오류가 났습니다', '없는함수');
  has(r.page(), 'data-preview="text">보통</a>');
  assert.equal(count(r.page(), '<figure'), 1);
});

test('그래프의 데이터 파일이 없으면 빌드를 막는다', async () => {
  const r = await maker()({ 'README.md': '# 가\n\n[그래프](g.vl.json)\n', 'g.vl.json': '{"mark": "bar", "data": {"url": "없음.csv"}}' }, ['--no-stills']);
  assert.equal(r.code, 1);
  has(r.stderr, '데이터 파일이 없습니다: 없음.csv');
});

test('정적 그림은 만들 때마다 같다', async () => {
  // 다르면 본문이 그대로여도 배포할 때마다 새 판이 생긴다.
  const docs = join(tempDir(), 'docs');
  cpSync(site.docs, docs, { recursive: true });
  for (const name of ['.git', '기능.md', 'README.md', '숨김.md', '긴 글.md', 'cases']) rmSync(join(docs, name), { recursive: true });
  writeFileSync(join(docs, 'configure.yaml'), 'title: 시험\n');
  const pages = [];
  for (const name of ['a', 'b']) {
    const out = join(docs, '..', name), r = await build(docs, out);
    assert.equal(r.code, 0, r.stderr);
    // PNG로 찍은 것은 색이 조금 달라질 수 있어 판을 비교할 때 뺀다(archive.js의 MAP_STILL).
    pages.push(['형식', '자료'].map(page => read(out, page, 'index.html').replace(/(\.png)\?v=\w+/g, '$1')));
  }
  assert.deepEqual(pages[0], pages[1]);
});

test('지도의 그림만 달라지면 새 판을 만들지 않는다', async () => {
  const make = maker(), archive = join(make.top, 'archive'), place = lat => `{"type": "Point", "coordinates": [127, ${lat}]}`;
  await make({ 'README.md': '# 가\n\n[곳](a.geojson)\n', 'a.geojson': place(37) }, ['--no-stills']);
  commit(make.docs, '첫 판');
  const text = (await make({}, ['--archive', archive])).page();
  assert.match(text, /_run\/map1-1-light\.png\?v=/);
  // 다시 찍은 그림이 눈에 보이지 않게 달라진 것처럼, 저장된 판의 비교값이 그림에 기대지 않는지 본다.
  const vault = new Archive(archive, make.out, { sha: 'f'.repeat(40), date: '2026-01-01' }, SITE, new Set(['a.geojson']));
  const body = text.slice(text.indexOf('<article'), text.lastIndexOf('</article>')), none = new Set();
  const { version } = vault.version('.', body, none);
  for (const still of readdirSync(join(make.out, '_run'))) appendFileSync(join(make.out, '_run', still), 'x');
  assert.deepEqual(vault.version('.', body.replace(/\?v=[0-9a-f]{10}/g, '?v=0123456789'), none), { version, isNew: false });
  writeFileSync(join(make.out, 'a.geojson'), place(38));
  assert.ok(vault.version('.', body, none).isNew);
});

test('정적 그림을 만들지 못했다고 새 판을 만들지 않는다', async () => {
  const make = maker(), archive = join(make.top, 'archive'), graph = value => `{"mark": "bar", "data": {"values": [{"a": ${value}}]}, "encoding": {"x": {"field": "a", "type": "quantitative"}}}`;
  const versions = () => JSON.parse(read(archive, 'index.json'))['.'], index = join(archive, 'index.json');
  await make({ 'README.md': '# 가\n\n[그래프](a.vl.json)\n', 'a.vl.json': graph(1) }, ['--no-stills']);
  commit(make.docs, '첫 판');
  const steps = async (files, args = []) => {
    const r = await make(files, ['--archive', archive, ...args]);
    assert.equal(r.code, 0, r.said);
    return versions().length;
  };
  assert.equal(await steps({}, ['--no-stills']), 1);
  assert.equal(await steps({}), 2);  // 그림 없이 보관한 판은 그림을 만들면 온전한 판을 더한다
  const { source, ...old } = versions()[1];
  writeFileSync(index, JSON.stringify({ '.': [versions()[0], old] }));  // source가 없던 때에 보관한 판
  assert.equal(await steps({}), 2);
  assert.equal(versions()[1].source, source);
  assert.equal(await steps({ 'b.md': '# 나\n\n[그래프](a.vl.json)\n' }, ['--no-stills']), 2);  // 다른 문서는 이 문서의 판에 영향을 주지 않는다
  assert.equal(await steps({ 'a.vl.json': graph(2) }, ['--no-stills']), 3);  // 내용이 바뀐 것은 그대로 알아챈다
});

test('어떤 링크를 펼치는가', async () => {
  const r = await maker()({ 'README.md': `# 가

## 겹침

[겹침](a.csv)

[탭](b.tsv){#내표}

자료: [글과 함께](a.csv)

- [목록](a.csv)

> [인용문](a.csv)

[둘](a.csv)
[이상](b.tsv)

[코드](c.py)

[문서](d.md)

[깨짐](bad.geojson)

[표 1](#겹침-1), [표 2](#내표)

\`\`\`geojson
{"type": "Point", "coordinates": [127, 37]}
\`\`\`
`, 'a.csv': 'x,y\n1,2\n', 'b.tsv': 'x\ty\n1\t2\n', 'c.py': 'x = 1\n', 'd.md': '# 라\n', 'bad.geojson': '{"a": 1}' });
  const page = r.page();
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual([...page.matchAll(/<figure class="[\w-]+" id="([^"]*)">/g)].map(m => m[1]), ['겹침-1', '내표']);  // 절 제목의 주소는 그대로다
  assert.equal(count(page, 'class="csv-data"'), 2);
  has(page, '<td style="text-align:right">2</td>', '>깨짐</a>');
  has(r.said, 'bad.geojson을(를) 펼치지 못해');
  assert.equal(count(page, 'class="js-run" data-preview="map"'), 1);
});
