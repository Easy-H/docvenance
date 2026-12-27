// 빌더가 만든 파일을 본다. Chrome으로 그림을 만드는 것은 embeds.test.js에, 화면 동작은 browser.test.js에 있다.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { before, test } from 'node:test';
import { SaxesParser } from 'saxes';
import { filesIn } from '../site/archive.js';
import { linkedFiles } from '../site/build.js';
import { build, commit, exampleSite, git, maker, read, ROOT, run, SITE, tempDir, writeFiles } from './helpers.js';

let site;
before(async () => { site = await exampleSite(); });

const section = (html, start, end = '</section>') => html.slice(html.indexOf(start), html.indexOf(end, html.indexOf(start)));
const count = (s, part) => s.split(part).length - 1;
const noTags = s => s.replace(/<[^>]+>/g, '');
const all = (s, regex) => [...s.matchAll(regex)].map(m => m.length > 2 ? m.slice(1) : m[1]);
const versions = archive => Object.fromEntries(Object.entries(JSON.parse(read(archive, 'index.json'))).map(([page, v]) => [page, v.length]));


// ---------------------------------------------------------------- 본문

test('예제에 일부러 틀리게 적은 번호 하나만 알린다', () => {
  assert.ok(site.said.includes('표 7이라고 적은 링크를 실제 번호인 표 1(으)로'));
  assert.equal(count(site.said, 'README.md:'), 1);
});

test('알림 상자, 체크리스트, 참조', () => {
  const page = site.page('기능');
  assert.ok(page.includes('알림이다') && !page.includes('[!NOTE]'));
  assert.equal(count(page, 'type="checkbox" disabled'), 2);
  assert.match(page, /<td[^>]*>10<\/td>/);
  for (const text of ['표 1', '그림 1', '그래프 1']) assert.ok(page.includes(`>${text}</a>`), text);
});

test('다른 문서의 번호를 가리킨다', () => {
  const there = 'cases/건주 여진/';
  assert.deepEqual(all(site.page('.'), /<a href="([^"]*)" data-preview="doc"(?: class="xref")?>([^<]*)<\/a>/g).slice(0, 8), [
    [there + '#fig-map', '그림 1'], [there + '#tbl-a', '건주 표 1'], [there + '#eq-e', '식 (1)'], [there + '#sec-d', '자료 절'],
    ['cases/#fig-s', '그래프 1'], ['cases/#fig-m', '그림 1'], ['./#sec-c', '이 절'], [there, '문서']]);
});

test('파일 링크에 미리보기의 종류를 붙인다', () => {
  assert.deepEqual(Object.fromEntries(all(site.page('.'), /<a href="([^"]*)" data-preview="(csv|text|image)">/g)),
    { 'data/표.csv': 'csv', 'data/엑셀.csv': 'csv', 'data/셈.py': 'text', 'cases/지도.svg': 'image' });
});

test('화학식 확장(site.js)과 KaTeX(build.js)의 버전이 같다', () => {
  const version = read(ROOT, 'site/build.js').match(/npm\/(katex@[\d.]+)\/dist/)[1];
  assert.ok(read(ROOT, 'site/assets/site.js').includes(`${version}/dist/contrib/mhchem.min.js`));
});

test('그래프와 웹 페이지가 쓰는 파일을 따라간다', () => {
  const dir = tempDir(), files = {
    'x/p.html': '<script type="module" src="lib/a.js"></script><style>b{background:url(bg.png)}</style>', 'x/lib/a.js': "import './b.js'; fetch('../../d/v%20w.csv')",
    'x/lib/b.js': '', 'x/bg.png': '', 'd/v w.csv': '', 'd/other.csv': '', 'g.vl.json': '{"layer": [{"data": {"url": "d/other.csv"}}, {"data": {"url": "https://example.com/a.csv"}}]}' };
  writeFiles(dir, files);
  const found = source => linkedFiles('x/doc.md', source, dir, new Set(Object.keys(files)));
  assert.deepEqual(found('[가](p.html)'), new Set(['x/p.html', 'x/lib/a.js', 'x/bg.png', 'x/lib/b.js', 'd/v w.csv']));
  assert.deepEqual(found('[나](../g.vl.json)'), new Set(['g.vl.json', 'd/other.csv']));
});

test('지도가 없는 사이트에는 지도 파일을 넣지 않는다', async () => {
  const r = await maker()({ 'README.md': '# 가\n\n[값](a.csv)\n', 'a.csv': 'x\n1\n' });
  assert.equal(r.code, 0, r.stderr);
  for (const f of ['map.js', 'land.json']) assert.ok(!existsSync(join(r.out, 'assets', f)));
});

test('CSV: 따옴표, 줄바꿈, CP949, 탭', async () => {
  const r = await maker()({ 'README.md': '# 가\n\n[가](a.csv)\n\n[나](b.csv)\n\n[다](c.tsv)\n', 'a.csv': '\ufeff이름,말\r\n"김, 가","큰 ""따옴표""\n둘째 줄"\r\n\r\n나\r\n',
    'b.csv': Buffer.from([0xb0, 0xa1, 0x2c, 0x31, 0x0a]), 'c.tsv': 'a\tb\n1,000\t-2.5%\n' });  // 0xb0a1: 가
  const page = r.page();
  assert.equal(r.code, 0, r.stderr);
  assert.ok(page.includes('<th>이름</th><th>말</th>') && page.includes('<td>김, 가</td><td>큰 &quot;따옴표&quot;\n둘째 줄</td>') && page.includes('<td>나</td><td></td>'));
  assert.ok(page.includes('<th>가</th><th>1</th>') && page.includes('right">1,000</td><td style="text-align:right">-2.5%</td>'));
});

for (const [setting, shown, note] of [
  ['', 1000, '전체 1,001행 중 처음 1,000행'],
  ['csv_row_limit: 2', 2, '전체 1,001행 중 처음 2행'],
  ['csv_row_limit: 1001', 1001, null],
  ['csv_row_limit: false', 1001, null],
]) {
  test(`CSV의 행 수: ${setting || '기본값'}`, async () => {
    const r = await maker()({ 'README.md': '# 가\n\n[값](a.csv)\n', 'a.csv': 'x\n' + '1\n'.repeat(1001), 'configure.yaml': setting + '\n' });
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.page().split('<td').length - 1, shown);
    assert.deepEqual(all(r.page(), /<span class="csv-more">(.*?)<\/span>/g), note ? [note] : []);
  });
}

for (const value of ['0', '-1', '1.5', 'true', '"10"']) {
  test(`잘못된 csv_row_limit: ${value}`, async () => {
    const r = await maker()({ 'README.md': '# 가\n', 'configure.yaml': `csv_row_limit: ${value}\n` });
    assert.equal(r.code, 1);
    assert.ok(r.stderr.includes('csv_row_limit'));
  });
}

const CAPTIONS = `# 가

![배치](a.svg)

![](a.svg)

문장 속 ![작은 것](a.svg) 이미지.

[![배지](a.svg)](https://example.com)

- ![목록](a.svg)

<img src="a.svg" alt="설명 없이">

![이름](a.svg){#fig-b}

\`\`\`mermaid id=flow caption="흐름"
graph LR; A-->B
\`\`\`

\`\`\`mermaid id=bars caption="막대"
---
config: {}
---
%% 주석
xychart-beta
  bar [1, 2]
\`\`\`

[값](a.csv){#tbl-p}

[@fig-b] [@bars] [@tbl-p] [그림 1](#배치)
`;

for (const [setting, captions, links] of [
  ['', ['그림 1: 배치', '그림 2: 이름', '그림 3: 흐름', '그래프 1: 막대', '표 1: 값'], ['그림 2', '그래프 1', '표 1', '그림 1']],
  ['number_captions: false', ['배치', '이름', '흐름', '막대', '값'], ['「이름」', '「막대」', '「값」', '그림 1']],
  ['number_captions: {graph: false}', ['그림 1: 배치', '그림 2: 이름', '그림 3: 흐름', '막대', '표 1: 값'], ['그림 2', '「막대」', '표 1', '그림 1']],
]) {
  test(`캡션의 번호: ${setting || '기본값'}`, async () => {
    const r = await maker()({ 'README.md': CAPTIONS, 'a.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>', 'a.csv': 'x\n1\n', 'configure.yaml': setting + '\n' });
    assert.equal(r.code, 0, r.stderr);
    const page = r.page();
    assert.deepEqual(all(page, /<figcaption>(.*?)<\/figcaption>/gs).map(noTags), captions);
    assert.deepEqual(all(page, /<a [^>]*class="xref[^"]*"[^>]*>(.*?)<\/a>/gs).map(noTags), links);
    assert.ok(page.includes('<figure class="fig" id="배치">'));
    assert.match(page, /id="tbl-p">\s*<figcaption>/);  // 번호를 꺼도 표의 설명은 위에 있다
    assert.equal(r.said.includes('번호를 끈 그림을(를) 가리킵니다'), setting === 'number_captions: false');
  });
}

for (const value of ['yes please', '{figure: 1}', '[table]', '{chart: false}']) {
  test(`잘못된 number_captions: ${value}`, async () => {
    const r = await maker()({ 'README.md': '# 가\n', 'configure.yaml': `number_captions: ${value}\n` });
    assert.equal(r.code, 1);
    assert.ok(r.stderr.includes('number_captions'));
  });
}

test('링크의 글을 실제 번호로 바꾼다', async () => {
  const r = await maker()({ 'b.md': '# 나\n', 'README.md': '# 가\n\n[그림 9](#b) [앞의 그림 1](#a) [**그림 9**](#b) [표](b.md#없음) [밖](https://example.com/a.csv)\n\n'
    + ['a', 'b'].map(x => `\`\`\`mermaid id=${x} caption="${x}"\ngraph LR; A-->B\n\`\`\`\n\n`).join('') });
  const page = r.page();
  assert.equal(r.code, 0, r.stderr);
  assert.ok(page.includes('class="xref">그림 2</a>') && page.includes('class="xref">앞의 그림 1</a>') && page.includes('<strong>그림 9</strong>'));
  assert.ok(r.said.includes('실제 번호인 그림 2') && r.said.includes('b.md에 없음이라는 자리가 없습니다'));
  assert.doesNotMatch(page, /example\.com\/a\.csv"[^>]*data-preview/);
});

test('역링크', () => {
  const page = site.page('cases/건주 여진'), found = noTags(section(page, '<section class="backlinks"'));
  assert.ok(found.includes('소개 › 비교, 각주 1'));
  assert.ok(!found.includes('숨김'));  // nav.hide로 뺀 문서
  const cited = all(page, /<span class="cited-by">(.*?)<\/span>/g);
  assert.ok(cited.length === 3 && cited[0].startsWith('인용한 곳') && cited[1].includes('소개'), cited.join('\n'));
});

test('문헌마다 인용한 자리를 모두 모은다', async () => {
  const make = maker(), files = { 'configure.yaml': 'bibliography: r.bib\nnav: {hide: [숨김.md]}\n', 'r.bib': '@book{k:1, title={책 & 글}, author={홍길동}, year={2020}}\n@book{b, title={딴 책}, author={홍길동}, year={2020}}\n',
    'README.md': '# 가\n\n첫 글[@k:1].\n\n## 서론\n\n한 번[@k:1, 45쪽; @b], 홍길동[-@k:1, 3장]은.\n', '나.md': '# 나\n\n## 절\n\n글[^1].\n\n[^1]: 각주다[@k:1, 7쪽].\n', '숨김.md': '# 숨김\n\n[@k:1]\n' };
  const r = await make(files, ['--no-stills']), rows = page => all(r.page(page), /<li id="ref-k:1">(.*?)<\/li>/g)[0];
  assert.equal(r.code, 0, r.said);
  assert.match(noTags(rows('.')), /인용한 곳: 첫머리 · 서론, 45쪽 · 서론, 3장이 문헌을 인용한 다른 문서: 나 › 각주 1, 7쪽$/);
  assert.ok(!rows('나').includes('숨김') && noTags(rows('숨김')).includes('인용한 곳: 첫머리'));
  for (const [page, url] of [['.', ''], ['나', '../']]) {
    const links = all(rows(page), /href="([^"]*)#([^"]*)"/g);
    assert.ok(links.length >= 4);
    for (const [to, id] of links) assert.ok(r.page(to ? (page === '.' ? '나' : '.') : page).includes(`<a id="${decodeURIComponent(id)}" class="ref-cite"`), to + id);
  }
  const off = await make({ 'configure.yaml': 'bibliography: r.bib\nbacklinks: false\n' }, ['--no-stills']);
  assert.ok(!off.page().includes('cited-by') && !off.page().includes('id="cite-k'));
});

test('역링크를 끈다', async () => {
  const r = await maker()({ 'README.md': '# 가\n\n[나](b.md)\n', 'b.md': '# 나\n', 'configure.yaml': 'backlinks: false\n' });
  assert.ok(r.code === 0 && !r.page('b').includes('class="backlinks"'));
});

test('접수처가 있을 때만 제안하기를 넣는다', async () => {
  assert.ok(site.page('.').includes('data-fb-form'));
  assert.ok(!(await maker()({ 'README.md': '# 가\n' })).page().includes('data-fb-form'));
});


// ---------------------------------------------------------------- 검색 색인

test('검색 색인의 절이 시작하는 곳', () => {
  const index = Object.fromEntries(JSON.parse(read(site.out, 'assets/search.json')).map(d => [d.u, d])), doc = index['긴 글/'];
  assert.deepEqual(doc.s.map(([slug, name, at]) => [slug, doc.x.startsWith(name, at)]), [['', true], ['자료', true], ['특수--절', true], ['마지막', true]]);
  assert.deepEqual(index[''].s.at(-1).slice(0, 2), ['fn1', '각주']);
});

const CFF = `cff-version: 1.2.0
message: 인용
title: 다른 제목
authors:
  - {family-names: 홍, given-names: 길동, orcid: "https://orcid.org/0000-0002-1825-0097", affiliation: 어느 대학교, email: a@example.com}
  - {given-names: Ludwig, name-particle: van, family-names: Beethoven}
  - {name: 어느 연구실}
  - {alias: nick}
identifiers:
  - {type: url, value: "https://example.com"}
  - {type: doi, value: 10.5281/zenodo.1}
license: CC-BY-4.0
preferred-citation: {type: article, title: 논문, doi: 10.1000/other}
`;

test('CITATION.cff에서 저자, DOI, 라이선스를 읽는다', async () => {
  const make = maker(), names = page => all(page, /<span class="author">([^<]*)/g).map(s => s.trim());
  let r = await make({ 'README.md': '# 가\n', '나.md': '---\nauthors: [임꺽정]\n---\n\n# 나\n', 'CITATION.cff': CFF });
  assert.equal(r.code, 0, r.stderr);
  const page = r.page();
  assert.deepEqual(names(page), ['홍길동', 'Ludwig van Beethoven', '어느 연구실', 'nick']);
  for (const part of ['https://orcid.org/0000-0002-1825-0097', '(어느 대학교)', 'DOI 10.5281/zenodo.1<', 'CC BY 4.0', '"@type":"Organization","name":"어느 연구실"',
    'author = {홍길동 and Ludwig van Beethoven and {어느 연구실} and nick}']) assert.ok(page.includes(part), part);
  for (const part of ['10.1000/other', '다른 제목', 'a@example.com']) assert.ok(!page.includes(part), part);
  assert.deepEqual(names(r.page('나')), ['임꺽정']);
  assert.ok(r.page('나').includes('DOI 10.5281/zenodo.1<'));

  r = await make({ 'configure.yaml': 'authors: [일지매]\ndoi: false\n' });  // 적은 것만 우선한다
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(names(r.page()), ['일지매']);
  assert.ok(!r.page().includes('zenodo') && r.page().includes('CC BY 4.0'));
  r = await make({ 'configure.yaml': 'authors: []\nlicense: false\n' });
  assert.ok(!r.page().includes('class="byline"') && !r.page().includes('CC BY 4.0') && r.page().includes('zenodo.1'));
});

test('폴더 하나만 사이트로 만들어도 저장소 맨 위의 CITATION.cff를 읽는다', async () => {
  const top = tempDir();
  writeFiles(top, { 'CITATION.cff': CFF, 'docs/README.md': '# 가\n' });
  commit(top, '첫 판');
  const r = await build(join(top, 'docs'), join(top, 'out'));
  assert.equal(r.code, 0, r.stderr);
  assert.ok(read(top, 'out/index.html').includes('홍길동'));
});

test('CITATION.cff가 잘못되어도 빌드를 막지 않는다', async () => {
  for (const [cff, said] of [['authors: [', '읽지 못했습니다'], ['- a', ''], ['authors: 홍길동\nlicense: [MIT, Apache-2.0]\n', ''],
    ['authors: [{family-names: 홍, orcid: "0000-0000-0000-0000"}, {}]\ndoi: 없음\n', 'ORCID가 잘못되었습니다']]) {
    const r = await maker()({ 'README.md': '# 가\n', 'CITATION.cff': cff });
    assert.equal(r.code, 0, r.stderr);
    assert.ok(r.said.includes(said && 'CITATION.cff') && r.said.includes(said), r.said);
    if (cff.includes('MIT')) assert.ok(r.page().includes('<span data-about>MIT 또는 Apache-2.0</span>'));
  }
});

test('표와 그래프에 데이터가 바뀐 날짜를 적는다', async () => {
  const make = maker(), archive = join(make.top, 'archive'), args = ['--archive', archive, '--no-stills'];
  const graph = data => JSON.stringify({ data, mark: 'bar' }), day = n => `2026-01-0${n}T12:00:00+09:00`;
  const dates = page => Object.fromEntries(all(page, /<figure class="[^"]*" id="([^"]*)">(.*?)<\/figure>/gs).map(([id, inner]) => [id, inner.match(/class="data-date">데이터 <a href="([^"]*)"[^>]*><time datetime="([^"]*)">/)?.slice(1)]));
  const history = f => `https://github.com/owner/repo/commits/main/${f}`;
  writeFiles(make.docs, { 'README.md': '# 가\n\n[표](d/a.csv)\n\n[그래프](c/a.vl.json)\n\n[직접](c/b.vl.json)\n\n[밖](c/c.vl.json)\n\n[식](c/d.vl.json)\n\n[지도](d/m.geojson)\n', 'd/a.csv': 'x\n' + '1\n'.repeat(1001), 'd/b 1.csv': 'x\n1\n',
    'd/m.geojson': '{"type": "Point", "coordinates": [127, 37]}', 'c/a.vl.json': JSON.stringify({ layer: [{ data: { url: '../d/a.csv' }, mark: 'bar' }, { data: { url: '../d/b 1.csv' }, mark: 'line' }] }),
    'c/b.vl.json': graph({ values: [{ x: 1 }] }), 'c/c.vl.json': graph({ url: 'https://example.com/a.csv' }), 'c/d.vl.json': graph({ sequence: { start: 0, stop: 3 } }) });
  commit(make.docs, '첫 판', day(1));
  let r = await make({}, args);
  assert.equal(r.code, 0, r.stderr);
  const first = JSON.parse(read(archive, 'index.json'))['.'];

  writeFiles(make.docs, { 'd/b 1.csv': 'x\n2\n' });
  commit(make.docs, '데이터만 고침', day(3));
  r = await make({}, args);
  assert.deepEqual(dates(r.page()), { 표: [history('d/a.csv'), '2026-01-01'], 그래프: [history('d/b%201.csv'), '2026-01-03'], 직접: [history('c/b.vl.json'), '2026-01-01'], 밖: undefined, 식: undefined, 지도: undefined });
  assert.ok(r.page().includes('최종 수정 <time datetime="2026-01-01">'));
  const second = JSON.parse(read(archive, 'index.json'))['.'];
  assert.deepEqual([first.length, second.length], [1, 2]);
  assert.equal(dates(read(archive, second[0].version, 'index.html')).그래프[1], '2026-01-01');  // 보관한 판에는 그때의 날짜가 남는다
  assert.ok(!read(r.out, 'assets/search.json').includes('2026-01-0'));

  // 내용이 그대로인 채 날짜만 바뀌면 새 판이 생기지 않는다
  writeFiles(make.docs, { 'd/b 1.csv': 'x\n9\n' });
  commit(make.docs, '고쳤다가', day(4));
  writeFiles(make.docs, { 'd/b 1.csv': 'x\n2\n' });
  commit(make.docs, '되돌림', day(5));
  r = await make({}, args);
  assert.equal(dates(r.page()).그래프[1], '2026-01-05');
  assert.equal(JSON.parse(read(archive, 'index.json'))['.'].length, 2);

  r = await make({ 'README.md': '# 가\n\n[새것](d/n.csv)\n', 'd/n.csv': 'x\n1\n' });  // 커밋하지 않은 파일
  assert.deepEqual(dates(r.page()), { 새것: undefined });
});

test('theme.css: 기본 CSS 뒤에 불러오고, 판과 함께 보관한다', async () => {
  const make = maker(), archive = join(make.top, 'archive'), args = ['--archive', archive, '--no-stills'];
  const kept = () => JSON.parse(read(archive, 'index.json'))['.'].map(v => v.version);
  await make({ 'README.md': '# 가\n\n$x$\n', '나/다.md': '# 다\n', 'configure.yaml': 'theme: {css: ./꾸밈/a b.css}\n', '꾸밈/글꼴.woff2': 'f', '꾸밈/안 씀.png': 'p',
    '꾸밈/a b.css': '@import "c.css";\n:root { --bg: #fffdf7; }\n', '꾸밈/c.css': '@font-face { font-family: x; src: url(글꼴.woff2); }\n' }, args);
  commit(make.docs, '첫 판');
  const r = await make({}, args), href = '%EA%BE%B8%EB%B0%88/a%20b.css?v=';
  assert.equal(r.code, 0, r.stderr);
  const page = r.page();
  assert.ok(page.includes(`href="./${href}`) && r.page('나/다').includes(`href="../../${href}`));
  for (const before of ['assets/style.css', 'katex.min.css']) assert.ok(page.indexOf(before) > 0 && page.indexOf(before) < page.indexOf(href));
  const [first] = kept(), old = join(archive, first);
  assert.ok(read(old, 'index.html').includes(`href="./${href}`));
  for (const [f, there] of [['a b.css', true], ['c.css', true], ['글꼴.woff2', true], ['안 씀.png', false]]) assert.equal(existsSync(join(old, '꾸밈', f)), there, f);

  const ver = s => s.match(/data-ver="(\w+)"/)[1];
  writeFiles(make.docs, { '꾸밈/c.css': ':root { --fg: #222222; }\n' });
  commit(make.docs, 'CSS만 고침');
  const next = await make({}, args);
  assert.notEqual(ver(next.page()), ver(page));  // 부른 CSS만 바뀌어도 주소가 바뀐다
  assert.deepEqual(kept(), [first]);
  assert.ok(read(old, '꾸밈/c.css').includes('글꼴'));  // 보관한 판의 CSS는 그대로다
  writeFiles(make.docs, { 'README.md': '# 가\n\n바뀐 글\n' });
  commit(make.docs, '글도 고침');
  await make({}, args);
  assert.equal(kept().length, 2);
  assert.ok(read(archive, kept()[1], '꾸밈/c.css').includes('#222222'));
});

for (const value of ['없음.css', 'https://example.com/a.css', 'README.md', '[a.css]', '_a.css', 'true']) {
  test(`잘못된 theme.css: ${value}`, async () => {
    const r = await maker()({ 'README.md': '# 가\n', 'a.css': '', '_a.css': '', 'configure.yaml': `theme: {css: "${value}"}\n`.replace(/"(\[.*\]|true)"/, '$1') });
    assert.equal(r.code, 1);
    assert.ok(r.stderr.includes('theme.css'));
  });
}

test('보관한 지난 판의 site.js가 지금 색인을 읽을 수 있다', () => {
  for (const d of JSON.parse(read(site.out, 'assets/search.json'))) assert.deepEqual([typeof d.u, typeof d.t, typeof d.x], ['string', 'string', 'string']);
});


// ---------------------------------------------------------------- 사이트맵과 피드

/** XML을 {name, attributes, kids, text}로 읽는다. 문법이 틀리면 오류를 낸다. */
function xml(...file) {
  const root = { kids: [] }, stack = [root], parser = new SaxesParser();
  parser.on('error', e => { throw e; });
  parser.on('opentag', ({ name, attributes }) => {
    const node = { name, attributes, kids: [], text: '' };
    stack.at(-1).kids.push(node);
    stack.push(node);
  });
  parser.on('text', t => { stack.at(-1).text += t; });
  parser.on('closetag', () => stack.pop());
  parser.write(read(...file)).close();
  return root.kids[0];
}
const child = (node, name) => node.kids.find(k => k.name === name);
const locations = out => Object.fromEntries(xml(out, 'sitemap.xml').kids.map(u => [u.kids[0].text, u.kids.slice(1).map(x => x.text)]));

test('사이트맵', () => {
  const found = locations(site.out);
  // 숨김과 보관한 판(v/)은 없다
  assert.deepEqual(new Set(Object.keys(found).map(u => decodeURIComponent(u.replace(SITE, '')))), new Set(['', '기능/', '형식/', '자료/', '긴 글/', 'cases/', 'cases/건주 여진/']));
  for (const [url, dates] of Object.entries(found)) {
    assert.match(url, /^[\x21-\x7e]+$/);
    assert.match(dates.join(), /^\d{4}-\d\d-\d\d$/);
  }
});

test('Atom 피드', () => {
  const root = xml(site.out, 'feed.xml'), entries = root.kids.filter(k => k.name === 'entry'), get = (e, name) => child(e, name).text;
  assert.deepEqual(new Set(entries.map(e => get(e, 'title'))), new Set(['소개', '기능', '여러 형식', '자료 파일', '만주 연구', '사례', '건주 여진 & 부']));
  assert.deepEqual(new Set(entries.map(e => child(e, 'link').attributes.href)), new Set(Object.keys(locations(site.out))));
  const times = entries.map(e => Date.parse(get(e, 'updated')));
  assert.deepEqual(times, times.toSorted((a, b) => b - a));
  assert.match(get(entries[0], 'updated'), /(Z|[+-]\d\d:\d\d)$/);
  assert.equal(get(root, 'updated'), get(entries[0], 'updated'));
  const ids = entries.map(e => get(e, 'id'));
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.match(id, /^tag:owner\.github\.io,\d{4}-\d\d-\d\d:\/repo\//);
  assert.equal(child(child(entries[0], 'author'), 'name').text, '홍길동');
});

test('모든 페이지에서 피드로 이어진다', () => {
  for (const page of filesIn(site.out).filter(f => f.endsWith('index.html'))) {
    const links = all(read(site.out, page), /href="([^"]*\/feed\.xml|feed\.xml)"/g);
    assert.equal(links.length, 2, page);
    for (const x of links) assert.equal(resolve(dirname(join(site.out, page)), x), join(site.out, 'feed.xml'), page);
  }
});

test('기록이 없거나 끄면 피드를 만들지 않는다', async () => {
  const make = maker(), feed = join(make.out, 'feed.xml');
  let r = await make({ 'README.md': '# 가\n' });
  assert.ok(!existsSync(feed) && !r.page().includes('feed.xml'));
  assert.deepEqual(locations(r.out), { [SITE]: [] });
  commit(r.docs, '첫 판');
  await make({});
  assert.ok(existsSync(feed));
  r = await make({ 'configure.yaml': 'feed: false\n' });
  assert.ok(!existsSync(feed));
});

test('저장소에 있는 파일은 그대로 두고, 특이한 글도 올바른 XML이 된다', async () => {
  const make = maker();
  const { docs } = await make({ 'README.md': '# A & B < C\n\n글\x0b "따옴표" 끝\n', 'sitemap.xml': '<내것/>' });
  commit(docs, '첫 판');
  const r = await make({});
  assert.equal(read(r.out, 'sitemap.xml'), '<내것/>');
  assert.equal(child(child(xml(r.out, 'feed.xml'), 'entry'), 'title').text, 'A & B < C');
});


// ---------------------------------------------------------------- 판 보관

test('바뀐 문서의 판만 늘어난다', async () => {
  const top = tempDir(), docs = join(top, 'docs'), archive = join(top, 'archive');
  cpSync(site.docs, docs, { recursive: true });
  cpSync(site.archive, archive, { recursive: true });
  const was = versions(archive);
  appendFileSync(join(docs, 'cases/README.md'), '\n## 새 절\n\n[건주](건주%20여진.md) [@lee]\n');
  commit(docs, '사례만 고침');
  const r = await build(docs, join(top, 'out'), ['--archive', archive, '--endpoint', 'https://relay.example.com']);
  assert.equal(r.code, 0, r.stderr);
  // 건주 여진은 새로 언급됐지만 본문이 그대로이므로 판이 늘지 않는다.
  assert.deepEqual(versions(archive), { ...was, cases: was.cases + 1 });
  for (const old of filesIn(join(top, 'out/v')).filter(f => f.endsWith('index.html'))) {
    assert.doesNotMatch(read(top, 'out/v', old), /class="(backlinks|cited-by)"/);
  }
});

test('저자, DOI, 라이선스, 사이트 이름을 고치면 표시가 달라진 문서만 새 판이 생긴다', async () => {
  const make = maker(), archive = join(make.top, 'archive'), own = '---\nauthors: [임꺽정]\ndoi: 10.1000/own\nlicense: MIT\n---\n\n';
  const step = async (config, ...args) => {
    writeFiles(make.docs, { 'configure.yaml': config });
    commit(make.docs, config);
    const r = await make({}, ['--archive', archive, '--no-stills', ...args]);
    assert.equal(r.code, 0, r.stderr);
    const [version] = JSON.parse(read(archive, 'index.json'))['.'].slice(-1).map(v => v.version);
    assert.ok(r.page().includes(`인용한 판: ${SITE}v/${version}/`));
    return { counts: versions(archive), kept: read(archive, version, 'index.html') };
  };
  writeFiles(make.docs, { 'README.md': '# 가\n', '나.md': `${own}# 나\n` });
  const first = await step('title: 이름\nauthors: [김연구, 박연구]\n');
  assert.deepEqual(first.counts, { '.': 1, 나: 1 });

  const second = await step('title: 이름\nauthors: [이연구, 박연구]\n');
  assert.deepEqual(second.counts, { '.': 2, 나: 1 });  // 저자를 따로 적은 문서는 그대로다
  assert.match(first.kept, /class="author">김연구</);
  assert.match(second.kept, /class="author">이연구</);
  assert.doesNotMatch(second.kept, /김연구/);
  assert.ok(filesIn(archive).some(f => f.endsWith('/index.html') && read(archive, f) === first.kept));  // 앞의 판은 고치지 않는다

  let n = 2;
  for (const config of [
    'authors: [박연구, 이연구]\n',  // 순서
    'authors: [박연구, {name: 이연구, affiliation: 대학}]\n',
    'authors: [박연구, 이연구]\ndoi: 10.1000/a\n',
    'authors: [박연구, 이연구]\ndoi: 10.1000/a\nlicense: CC-BY-4.0\n',
  ]) assert.deepEqual((await step(`title: 이름\n${config}`)).counts, { '.': ++n, 나: 1 }, config);

  // 표시가 같으면 다시 만들거나 적는 자리를 옮겨도 늘지 않는다.
  const same = 'title: 이름\nlicense: CC BY 4.0\n';
  writeFiles(make.docs, { 'CITATION.cff': 'authors: [{name: 박연구}, {name: 이연구}]\ndoi: 10.1000/a\n' });
  const moved = await step(same);
  assert.equal(moved.counts.나, 1);
  assert.deepEqual((await step(`${same}# 주석\n`)).counts, moved.counts);
  assert.deepEqual((await step(same.replace('이름', '새 이름'))).counts, { '.': moved.counts['.'] + 1, 나: 2 });
});


// ---------------------------------------------------------------- 빌드를 막아야 하는 잘못

for (const [text, message] of [
  ['[끊김](없음.md)', '찾을 수 없는 링크'],
  ['[@nokey]', '그런 이름이나 참고문헌이 없습니다'],
  ['각주[^x]', '내용이 없는 각주'],
  ['[끊김](없음.csv)', '찾을 수 없는 링크'],
  ['```python run\n1\n```', 'python run 블록(3행)은 이제 실행하지 않습니다'],
  ['```js run id=a\n1\n```', 'js run 블록(3행)은 이제 실행하지 않습니다'],
  ['- 가\n\n  ```js  static\n  1\n  ```', 'js static 블록(5행)은 이제 실행하지 않습니다'],
  ['```mermaid id=a color=red\npie\n```', '모르는 옵션 color=red'],
  ['```geojson\n{"type": 1\n```', 'JSON이 아닙니다'],
]) {
  test(`빌드를 막는다: ${text.split('\n').filter(x => x.trim()).slice(0, 2).join(' ')}`, async () => {
    const r = await maker()({ 'README.md': `# 가\n\n${text}\n`, 'b.md': '# 나\n\n```mermaid id=fig-x\ngraph LR; A-->B\n```\n\n## 절 {#s}\n' });
    assert.equal(r.code, 1);
    assert.ok(r.stderr.includes(message), r.stderr);
  });
}

test('이전 판에서는 없앤 블록의 자리만 보인다', async () => {
  const make = maker(), block = (kind, code) => `\`\`\`${kind}\n${code}\n\`\`\`\n\n`;
  const r = await make({ 'README.md': '# 가\n\n' + block('python run', 'print(1)') + block('js run', 'display(1)'), 'configure.yaml': 'time_machine: true\n' });
  assert.equal(r.code, 1);
  commit(r.docs, '블록');
  writeFileSync(join(r.docs, 'README.md'), '# 가\n\n' + block('python run', 'print(2)') + block('js run', 'display(1)'));
  commit(r.docs, '코드 고침');
  writeFileSync(join(r.docs, 'README.md'), '# 가\n\n```python\nprint("그냥 코드")\n```\n');
  commit(r.docs, '파일로 옮김');
  const now = await make({});
  assert.equal(now.code, 0, now.stderr);
  const text = filesIn(join(now.out, '_history')).map(f => JSON.parse(read(now.out, '_history', f)).html ?? '').join('\n');
  assert.equal(count(text, '이 자리에 그림이 있었음'), 4);
  assert.equal(count(text, '그림 코드가 바뀜'), 1);
  assert.ok(!text.includes('display(1)') && !text.includes('print(1)') && text.includes('그냥 코드'));
});

test('주소가 겹치면 아무것도 지우기 전에 멈추고, 겹친 파일을 모두 알린다', async () => {
  const make = maker(), archive = join(make.top, 'archive'), args = ['--archive', archive, '--no-stills'];
  writeFiles(make.docs, { 'README.md': '# 처음\n', 'notes.md': '# 하나\n\n첫글\n', 'a.md': '# 가\n' });
  commit(make.docs, '첫 판');
  assert.equal((await make({}, args)).code, 0);
  const state = () => [make.out, archive].map(dir => filesIn(dir).sort().map(f => [f, read(dir, f)])), was = state();

  writeFiles(make.docs, { 'notes/README.md': '# 둘\n\n둘째글\n', 'a/index.html': '<p>원본</p>' });
  commit(make.docs, '겹침');
  let r = await make({}, args, { GITHUB_ACTIONS: 'true' });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /^notes\/index\.html에 .*\n  notes\/README\.md\n  notes\.md$/m);
  assert.match(r.stderr, /^a\/index\.html에 .*\n  a\.md\n  a\/index\.html$/m);
  assert.match(r.stdout, /^::error::.*notes\/README\.md%0A  notes\.md/m);
  assert.deepEqual(state(), was);

  git(make.docs, 'mv', 'notes.md', 'memo.md');
  git(make.docs, 'mv', 'a.md', 'b.md');
  r = await make({}, args);
  assert.equal(r.code, 0, r.stderr);
  const found = JSON.parse(read(r.out, 'assets/search.json'));
  for (const [title, text] of [['하나', '첫글'], ['둘', '둘째글']]) assert.ok(r.page(found.find(d => d.t === title).u).includes(`<p>${text}</p>`));
  assert.equal(read(r.out, 'a/index.html'), '<p>원본</p>');
});

test('home 때문에 옮겨 간 README의 주소도 겹치면 멈춘다', async () => {
  const make = maker(), files = { 'README.md': '# 소개\n', 'readme/README.md': '# 읽기\n', 'a.md': '# 가\n' };
  assert.equal((await make(files, ['--no-stills'])).code, 0);
  const r = await make({ 'configure.yaml': 'home: a.md\n' }, ['--no-stills']);
  assert.equal(r.code, 1);
  assert.match(r.stderr, /^readme\/index\.html에 .*\n  README\.md\n  readme\/README\.md$/m);
});

test('모르는 설정', async () => {
  const r = await maker()({ 'README.md': '# 가\n', 'configure.yaml': 'titel: 오타\n' });
  assert.ok(r.code === 1 && r.stderr.includes('titel'));
});

test('읽을 수 없는 설정 파일', async () => {
  for (const text of ['title: [가\n', '글\n', 'nav: 글\n']) {
    const r = await maker()({ 'README.md': '# 가\n', 'configure.yaml': text });
    assert.ok(r.code === 1 && r.stderr.startsWith('경고: configure.yaml'), r.stderr);
  }
});

test('GitHub에서는 잘못을 실행 요약에 적는다', async () => {
  const r = await maker()({ 'README.md': '# 가\n\n[끊김](%EA%B0%80.md)\n' }, [], { GITHUB_ACTIONS: 'true' });
  assert.equal(r.code, 1);
  assert.equal(r.stdout.split('\n').filter(line => line.startsWith('::error::README.md') && line.includes('%25EA')).length, 1);
});


// ---------------------------------------------------------------- 명령

test('저장소 이름을 git에서 알아낸다', async () => {
  for (const origin of ['https://github.com/some/thing.git', 'git@github.com:some/thing.git', 'https://github.com/some/thing']) {
    const make = maker();
    writeFiles(make.docs, { 'README.md': '# 가\n' });
    commit(make.docs, '첫 판');
    git(make.docs, 'remote', 'add', 'origin', origin);
    const r = await run(['build', make.docs, '--out', make.out]);
    assert.equal(r.code, 0, r.stderr);
    assert.ok(read(make.out, 'index.html').includes('data-repo="some/thing"'), origin);
  }
});

test('기본 폴더에 만든 사이트는 git이 무시한다', async () => {
  const { docs, out } = maker();
  writeFiles(docs, { 'README.md': '# 가\n' });
  commit(docs, '첫 판');
  for (const args of [[], ['--out', out]]) {
    const r = await run(['build', '--repo', 'a/b', ...args], {}, docs);
    assert.equal(r.code, 0, r.stderr);
  }
  assert.ok(existsSync(join(docs, '_build/site/index.html')) && !existsSync(join(out, '.gitignore')));
  assert.equal(git(docs, 'status', '--short').toString(), '');
});

test('저장소의 폴더 하나만 사이트로 만든다', async () => {
  const { top, out } = maker(), repo = join(top, 'repo'), docs = join(repo, '글 모음');
  writeFiles(repo, { 'src/셈.py': 'x = 1\n', 'README.md': '# 저장소\n', 'secret.txt': 'x', '.gitignore': 'secret.txt\n', 'logo.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>' });
  writeFiles(docs, { 'configure.yaml': 'title: 폴더\ntime_machine: true\n', 'a/b.md': '# 나\n\n옛 글 [코드](../../src/셈.py) [밖](../../../밖.md#절)\n',
    'README.md': '# 가\n\n[나](a/b.md) [코드](../src/셈.py#L1) [폴더](../src) [저장소](../README.md) [위](..) ![로고](../logo.svg)\n' });
  commit(repo, '첫 판');
  writeFileSync(join(docs, 'a/b.md'), '# 나\n\n새 글\n');
  commit(repo, '둘째 판');
  let r = await build(docs, out, ['--endpoint', 'https://relay.example.com']);
  assert.equal(r.code, 0, r.stderr);
  const page = read(out, 'index.html'), inner = read(out, 'a/b/index.html'), github = 'https://github.com/owner/repo', dir = encodeURIComponent('글 모음'), code = encodeURIComponent('셈') + '.py';
  for (const url of [`href="${github}/blob/main/src/${code}#L1"`, `href="${github}/tree/main/src"`, `href="${github}" target="_blank" rel="noopener">위`, `href="${github}/blob/main/README.md"`, `src="${github}/raw/main/logo.svg"`, 'href="a/b/"']) assert.ok(page.includes(url), url);
  assert.doesNotMatch(page, /data-preview="(text|image)"/);  // 밖의 파일은 미리 볼 수 없다
  for (const url of [`${github}/blob/main/${dir}/a/b.md`, `${github}/commits/main/${dir}/a/b.md`, 'data-doc="글 모음/a/b.md"', '최종 수정 <time']) assert.ok(inner.includes(url), url);
  assert.ok(!existsSync(join(out, 'src')));
  const old = filesIn(join(out, 'a/b/_history')).map(f => read(out, 'a/b/_history', f)).join('');
  assert.match(old, new RegExp(`${github}/blob/[0-9a-f]{40}/src/${code}`));
  assert.match(old, /<a href=\\?"#\\?"[^>]*>밖/);  // 저장소 밖은 갈 곳이 없다
  // 저장소에 없거나 git이 무시하는 파일, 저장소 밖은 막는다
  writeFiles(docs, { 'README.md': '# 가\n\n[가](../없음.py) [나](../secret.txt) [다](../../docs)\n' });
  r = await build(docs, out);
  assert.equal(r.code, 1);
  assert.equal(count(r.stderr, '찾을 수 없는 링크'), 3);
});

test('첫 화면이 없으면 알린다', async () => {
  const make = maker(), message = '첫 화면이 없습니다';
  assert.ok((await make({ 'a.md': '# 가\n' })).stdout.includes(message));
  assert.ok(!(await make({ 'configure.yaml': 'home: a.md\n' })).said.includes(message));
});

test('잘못 적은 명령은 까닭을 알린다', async () => {
  const make = maker();
  writeFiles(make.docs, { 'README.md': '# 가\n' });
  for (const [args, message] of [
    [['biuld'], '모르는 명령'], [['build', make.docs], '--repo에'], [['build', make.docs, '--ot', 'x'], '--ot'], [['build', join(make.top, '없음'), '--repo', 'a/b'], '폴더가 없습니다'],
    [['build', make.docs, '--repo', 'a/b', '--out', make.docs], '문서가 있어'], [['build', make.docs, '--repo', 'a/b', '--out', make.top], '문서가 있어'],  // 문서를 지우면 안 된다
    [['preview', make.docs, '--port', 'x'], '--port'],
  ]) {
    const r = await run(args);
    assert.equal(r.code, 1, args.join(' '));
    assert.ok(r.stderr.includes(message), r.stderr);
  }
  assert.ok(existsSync(join(make.docs, 'README.md')));
  assert.equal((await run(['--help'])).code, 0);
});


// ---------------------------------------------------------------- 워크플로

test('정적 그림을 만들 문서에만 글꼴을 준비한다', () => {
  // 빠지면 빌드는 성공하지만 인쇄용 그림의 한글이 네모로 나온다.
  const line = read(ROOT, '.github/workflows/build.yml').split('\n').find(x => x.includes('if grep') && x.includes('geojson'));
  const cases = {
    true: ['```geojson', '[지도](../data/a.geojson)', '[그래프](charts/a.vl.json){#a}', '[페이지](charts/a.html)', '[페이지](<charts/가 나.html>)', '[페이지]: charts/a.html',
      '[악보](a.abc)', '[악보](a.musicxml)', '[구조](a.smi)', '[그래프](a.vg.json)', '[문서](a.pdf#page=2)', '[관계](a.dot)', '[길](a.gpx)', '[모형](a.glb)'],
    false: ['[소리](a.mp3)', '[밖](https://example.com/a.pdf)', '[값](a.json)', '[표](a.csv)', '[밖](https://example.com/a.html)', '```js run', 'a.html 파일'],
  };
  for (const [needed, texts] of Object.entries(cases)) {
    for (const text of texts) {
      const dir = tempDir();
      mkdirSync(join(dir, 'docs'));
      writeFileSync(join(dir, 'docs/a.md'), `# 가\n\n${text}\n`);
      assert.equal(String(spawnSync('bash', ['-c', `${line}\n exit 0\nfi\nexit 1`], { cwd: dir, env: { ...process.env, DOCS: 'docs/' } }).status === 0), needed, text);
    }
  }
});


// ---------------------------------------------------------------- 화면 코드

test('site.js에 같은 이름을 두 번 선언하지 않는다', () => {
  // 한 함수 안에 같은 이름을 두 번 선언하면 뒤의 것이 앞의 것을 조용히 덮는다.
  const text = read(ROOT, 'site/assets/site.js'), main = text.slice(text.indexOf('// 문서 사이트의 화면 동작'));
  const names = main.split('\n').flatMap(line => {
    const functions = all(line, /^ {2}function (\w+)/g);
    if (functions.length) return functions;
    return line.startsWith('  var ') && !line.includes('(') ? all(line, /(?:^ {2}var |, )(\w+)(?= = |[,;])/g) : all(line, /^ {2}var (\w+)/g);
  });
  assert.ok(names.length > 20);
  assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), []);
});
