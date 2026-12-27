// Jupyter 노트북 펼치기. 만든 HTML을 보고, 마지막에 Chrome으로 한 번 연다.
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { render } from '../site/notebook.js';
import { commit, maker, read, serve } from './helpers.js';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const md = (source, more) => ({ cell_type: 'markdown', metadata: {}, source, ...more });
const code = (source, outputs = [], metadata = {}) => ({ cell_type: 'code', execution_count: 3, metadata, source, outputs });
const show = (data, metadata = {}) => ({ output_type: 'display_data', data, metadata });
const book = (...cells) => JSON.stringify({ nbformat: 4, nbformat_minor: 5, metadata: { language_info: { name: 'python' } }, cells });
const html = (...cells) => render(Buffer.from(book(...cells)), 'a.ipynb', 'a.ipynb', url => url === '있음.csv' ? 'data/있음.csv' : null);
const out = data => html(code('', [show(data)]));

test('글, 코드, 출력', () => {
  const page = html(md(['# 제목\n', '\n', '$x$와 `y`\n\n\\begin{align}\na &= b\n\\end{align}']), code('a < 1\n', [
    { output_type: 'stream', name: 'stdout', text: ['한\n'] }, { output_type: 'stream', name: 'stdout', text: '10%\r100%\n\u001b[31m빨강\u001b[0m <b>' },
    { output_type: 'error', ename: 'E', evalue: 'v', traceback: ['\u001b[1mE\u001b[0m: v'] }]), { cell_type: 'raw', source: '날것' });
  for (const part of ['<div class="nb-h nb-h1" role="heading" aria-level="1">제목</div>', '<span class="math inline">x</span>', '<div class="math block">\n\\begin{align}\na &amp;= b',
    '<code class="language-python">a &lt; 1\n</code>', '[3]</span>', '<pre class="nb-text">한\n100%\n빨강 &lt;b&gt;</pre>', '<pre class="nb-text nb-err">E: v</pre>']) assert.ok(page.includes(part), `${part}\n${page}`);
  assert.ok(!page.includes('<h1') && !page.includes('날것'));
  assert.ok(html(code('x', [{ output_type: 'stream', name: 'stdout', text: 'a\n'.repeat(1001) }])).includes('전체 1,001줄 중 처음 1,000줄'));
});

test('여러 형식으로 담긴 출력에서 고른다', () => {
  const table = '<div><style scoped>.a { color: red }</style><table border="1" class="dataframe"><thead><tr style="text-align: right;"><th></th><th>가</th></tr></thead><tbody><tr><th>0</th><td>1</td></tr></tbody></table></div>';
  const pandas = out({ 'text/html': [table], 'text/plain': '표의 글' });
  assert.ok(pandas.includes('<table><thead><tr style="text-align:right"><th></th><th>가</th></tr>') && !pandas.includes('color') && !pandas.includes('표의 글'));
  const image = html(code('', [show({ 'image/png': PNG + '\n', 'text/plain': '<Figure>' }, { 'image/png': { width: 320.4 } })]));
  assert.ok(image.includes(`<img src="data:image/png;base64,${PNG}" alt="코드의 출력" width="320">`) && !image.includes('Figure'));
  assert.ok(out({ 'image/svg+xml': '<svg onload="alert(1)"/>' }).includes('src="data:image/svg+xml;base64,') );
  assert.ok(out({ 'text/latex': '$\\frac{1}{2}$', 'text/plain': '1/2' }).includes('<span class="math inline">\\frac{1}{2}</span>'));
  for (const live of [{ 'text/html': '<div id="p"></div><script>go()</script>' }, { 'application/vnd.plotly.v1+json': {} }]) {
    const page = out({ ...live, 'text/plain': 'Figure()' });
    assert.ok(page.includes('Figure()') && page.includes('조작하는 출력') && !page.includes('go()'), page);
    assert.ok(out({ ...live, 'image/png': PNG }).includes('<img '));
  }
  assert.ok(out({ 'text/html': '<style>a{}</style><div></div>', 'text/plain': '빈 표' }).includes('빈 표'));
});

test('접어 둔 코드와 출력, 붙여 넣은 그림', () => {
  const page = html(code('x = 1', [show({ 'text/plain': '하나' })], { jupyter: { source_hidden: true } }), code('y', [show({ 'text/plain': '둘' })], { jupyter: { outputs_hidden: true } }),
    md('![그림](attachment:a.png) ![없음](attachment:b.png)', { attachments: { 'a.png': { 'image/png': PNG } } }));
  assert.match(page, /<details><summary>코드 보기<\/summary>\n<div class="nb-in">[^]*?<\/details>\n<div class="nb-out">/);
  assert.match(page, /<details><summary>출력 보기<\/summary>\n<div class="nb-out">/);
  assert.ok(page.includes(`<img src="data:image/png;base64,${PNG}" alt="그림"> 없음`));
});

test('노트북 안의 HTML은 허용한 것만 넣는다', () => {
  const bad = '<script>x1</script><SCRIPT src="//e.com/a.js"></SCRIPT><img src=x onerror=x2><a href="java&#10;script:x3">가</a><a href="&#1;javascript:x4">나</a><a href=" data:text/html,x5">다</a>'
    + '<div onclick="x6" style="position:fixed;background:url(x7)" class="topbar" id="cite">라</div><iframe srcdoc="x8"></iframe><svg><a href="javascript:x9"/></svg><form action="/"><input name=q></form>'
    + '<img src="data:text/html;base64,eA=="><a href="//e.com">마</a><b title=\'"><script>x10</script>\'>바</b><math><mi>x11</mi></math><style>x12</style>';
  const page = html(md(bad), code('', [show({ 'text/html': bad.replace(/<(script|iframe|svg)[^]*?<\/\1>/gi, '') })]));
  const inside = page.slice(page.indexOf('<div class="nb">'), page.indexOf('<!--/rs-nb-->'));
  const tags = [...inside.matchAll(/<([a-z][\w]*)((?:"[^"]*"|[^">])*)>/g)].map(m => [m[1], [...m[2].matchAll(/ ([\w-]+)="/g)].map(a => a[1])]);
  assert.ok(tags.length > 5);
  for (const [tag, attrs] of tags) {
    assert.ok(['div', 'p', 'span', 'b', 'pre', 'code'].includes(tag), `${tag}\n${inside}`);
    for (const a of attrs) assert.ok(['class', 'title', 'aria-label'].includes(a), `${tag} ${a}`);
  }
  assert.ok(!/class="topbar"|id=|javascript:x|x12|x8/.test(inside.replace(/title="[^"]*"/g, '')), inside);
  // 닫지 않거나 잘못 닫은 태그가 밖으로 새지 않는다
  for (const broken of ['</div></div></figure><div><b>', '<table><tr><td>', '<!--', '<a href="', '<details><summary>가']) {
    const shown = html(md(`${broken}\n`), md('끝')), body = shown.slice(0, shown.indexOf('<!--/rs-nb-->'));
    for (const tag of ['div', 'b', 'table', 'td', 'details', 'summary']) assert.equal(body.split(new RegExp(`<${tag}\\b`)).length, body.split(`</${tag}>`).length, `${broken}: ${tag}\n${body}`);
    assert.ok(shown.includes('<p>끝</p>'), broken);
  }
});

test('문서에 펼친다: 상대 주소, 목차, 검색, 판 보관, 읽을 수 없는 파일', async () => {
  const make = maker(), archive = join(make.top, 'archive');
  const files = {
    'README.md': '# 가\n\n[계산](분석/a.ipynb)\n\n[계산 과정](#계산)과 [파일](분석/a.ipynb)\n\n[옛것](old.ipynb)\n\n[깨짐](bad.ipynb)\n', '나.md': '# 나\n', '깊은/다.md': '# 다\n\n[계산](../분석/a.ipynb)\n', '분석/그림 1.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>',
    '분석/a.ipynb': book(md('## 안의 제목\n\n숨은낱말 ![그림](<그림 1.svg>) [나](../나.md#가) [끊김](없음.ipynb) [끊김](없음.ipynb)'), code('print("href=\\"없음.png\\"")')),
    'old.ipynb': '{"nbformat": 3, "worksheets": []}', 'bad.ipynb': '{',
  };
  await make(files);
  commit(make.docs, '첫 판');
  const r = await make({}, ['--archive', archive, '--no-stills']), page = r.page();
  assert.equal(r.code, 0, r.stderr);
  for (const part of ['<figure class="fig" id="계산">\n<figcaption>계산</figcaption>', 'src="분석/그림 1.svg"', '<span>끊김</span>', 'download="a.ipynb">노트북 파일 내려받기</a>', '>옛것</a>', '>깨짐</a>']) assert.ok(page.includes(part), `${part}\n${page.slice(page.indexOf('<article'), page.indexOf('</article>'))}`);
  assert.match(page, /<a href="나\/#%EA%B0%80">나<\/a>/);
  const deep = r.page('깊은/다');  // 주소는 노트북의 폴더를 기준으로 풀고, 문서의 자리에서 적는다
  assert.ok(deep.includes('src="../../분석/그림 1.svg"') && deep.includes('<a href="../../나/#%EA%B0%80">나</a>'));
  assert.equal(r.said.split('없음.ipynb').length, 3);  // 문서마다 한 번
  assert.ok(r.said.includes('old.ipynb을(를) 펼치지 못해') && r.said.includes('bad.ipynb을(를) 펼치지 못해'));
  assert.ok(!page.includes('data-preview="notebook"') && !/class="l2"><a[^>]*>안의 제목/.test(page));
  const [index] = readdirSync(r.out, { recursive: true }).map(String).filter(f => /search.*\.json$|search.*\.js$/.test(f));
  assert.ok(index && read(r.out, index).includes('깨짐') && !read(r.out, index).includes('숨은낱말'));
  const [{ version }] = JSON.parse(read(archive, 'index.json'))['.'];
  for (const f of ['분석/a.ipynb', '분석/그림 1.svg']) assert.ok(existsSync(join(archive, version, f)), f);
});

test('화면: 정렬 단추를 붙이지 않고, 스크립트를 실행하지 않는다', async () => {
  const table = '<table><thead><tr><th>가</th></tr></thead><tbody><tr><td>1</td></tr><tr><td>2</td></tr></tbody></table>';
  const r = await maker()({ 'README.md': '# 가\n\n[계산](a.ipynb)\n', 'a.ipynb': book(md('<img src=x onerror="window.bad=1"><script>window.bad=1</script>'), code('x = "' + 'ㄱ'.repeat(300) + '"', [show({ 'text/html': table })])) });
  assert.equal(r.code, 0, r.stderr);
  const url = (await serve(r.out)).replace(/repo\/$/, 'out/'), browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 700 } });
    await page.goto(url);
    assert.equal(await page.locator('.nb td').count(), 2);
    assert.equal(await page.locator('.nb .sort-button').count(), 0);
    assert.deepEqual(await page.evaluate(() => [window.bad, document.documentElement.scrollWidth <= innerWidth]), [undefined, true]);
    assert.equal(await page.locator('.cite-figure').getAttribute('aria-label'), '「계산」 인용');
  } finally {
    await Promise.race([browser.close(), new Promise(done => setTimeout(done, 5000).unref())]);
  }
});
