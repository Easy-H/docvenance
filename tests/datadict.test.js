// 데이터 사전(datapackage.json): 열 설명 보이기와 값 검사.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { expect } from 'playwright/test';
import { browserTest, choose } from './browser.js';
import { check } from '../site/data/datadict.js';
import { commit, maker, read, serve, writeFiles } from './helpers.js';

const table = text => { const [names, ...rows] = text.split('\n').map(l => l.split(',')); return { names, rows }; };
const one = (field, ...values) => check({ names: ['가'], rows: values.map(v => [v]) }, { fields: [{ name: '가', ...field }] });
const pack = (...resources) => JSON.stringify({ resources });

test('자료형을 본다', () => {
  for (const [field, good, bad] of [
    [{ type: 'integer' }, ['1', '-20', '+3'], ['1.5', '1,000', '열']],
    [{ type: 'integer', groupChar: ',' }, ['1,000'], ['x']],
    [{ type: 'number' }, ['1', '.5', '-1.', '1e-3', 'NaN', '-INF'], ['1,5', '5%', '--1']],
    [{ type: 'number', decimalChar: ',', groupChar: '.' }, ['1.234,5'], ['1,2,3']],
    [{ type: 'number', bareNumber: false }, ['95%', '€ 1.5', '-3원'], ['없음']],
    [{ type: 'boolean' }, ['true', '0'], ['예']],
    [{ type: 'boolean', trueValues: ['예'], falseValues: ['아니오'] }, ['예', '아니오'], ['true']],
    [{ type: 'date' }, ['2024-02-29'], ['2025-02-29', '2025.1.1', '2025-1-1']],
    [{ type: 'time' }, ['09:30:00'], ['9:30', '25:00:00']],
    [{ type: 'datetime' }, ['2024-01-26T15:00:00Z', '2024-01-26T15:00:00.300-05:00'], ['2024-01-26 15:00']],
    [{ type: 'year' }, ['2024'], ['24']], [{ type: 'yearmonth' }, ['2024-12'], ['2024-13']],
    [{ type: 'date', format: '%d/%m/%y' }, ['1/2/24'], []], [{ type: 'geopoint' }, ['90, 45'], []], [{}, ['아무 글'], []], [{ type: '모름' }, ['글'], []],
  ]) {
    assert.deepEqual(one(field, ...good, ''), [], JSON.stringify(field));
    for (const v of bad) assert.equal(one(field, v).length, 1, `${JSON.stringify(field)} ${v}`);
  }
});

test('규칙을 본다', () => {
  const rule = (type, constraints) => (...v) => one({ type, constraints }, ...v);
  assert.deepEqual(rule('number', { minimum: 0, maximum: 1 })('0', '1.0', '5.49', '-1', '2', '3', '4'), ['「가」 열: 1보다 큰 값 4개(4행 5.49, 6행 2, 7행 3, …)', '「가」 열: 0보다 작은 값 1개(5행 -1)']);
  assert.deepEqual(rule('integer', { exclusiveMinimum: 0, exclusiveMaximum: 3 })('0', '1', '3'), ['「가」 열: 0 이하인 값 1개(2행 0)', '「가」 열: 3 이상인 값 1개(4행 3)']);
  assert.equal(rule('date', { minimum: '2024-01-01' })('2023-12-31', '2024-01-01').length, 1);
  assert.equal(rule('datetime', { maximum: '2024-01-01T00:00:00Z' })('2024-01-01T01:00:00+09:00', '2024-01-01T00:00:01Z')[0].match(/1개/)?.length, 1);
  assert.deepEqual(rule('string', { required: true, unique: true })('a', '', 'a'), ['「가」 열: 빈 칸 1개(3행)', '「가」 열: 겹치는 값 1개(4행 a)']);
  assert.equal(rule('string', { pattern: '[A-Z]{2}|\\d' })('AB', '1', 'ABC').length, 1);  // 글 전체가 맞아야 한다
  assert.match(rule('string', { pattern: '(' })('a')[0], /pattern을 읽을 수 없습니다/);
  assert.match(rule('integer', { minimum: '많이' })('1')[0], /minimum를 읽을 수 없습니다/);
  assert.equal(rule('integer', { enum: [1, '2'] })('1', '2', '3').length, 1);
  assert.equal(rule('string', { minLength: 2, maxLength: 3 })('가', '𠀀𠀁𠀂', '가나다라').length, 2);
  assert.equal(one({ type: 'string', categories: [{ value: 'a', label: '가' }, 'b'] }, 'a', 'b', 'c').length, 1);
  assert.deepEqual(check(table('가\nNA\n-'), { fields: [{ name: '가', type: 'number' }], missingValues: ['NA', { value: '-', label: '모름' }] }), []);
  assert.equal(one({ type: 'number', missingValues: ['NA'] }, 'NA', '').length, 1);  // 적으면 빈 칸은 빈 값이 아니다
});

test('열과 행을 가리는 열을 본다', () => {
  const data = table('가,나\n1,x\n1,y\n1.0,x\n,x'), fields = [{ name: '가', type: 'number' }, { name: '나' }];
  assert.deepEqual(check(data, { fields, primaryKey: ['가', '나'] }), ['「가」, 「나」: 겹치는 행 1개(4행 1.0, x)', '「가」, 「나」: 행을 가리는 열의 빈 칸 1개(5행)']);
  assert.equal(check(data, { fields, uniqueKeys: [['가']] }).length, 1);
  assert.equal(check(data, { fields: [fields[0]], primaryKey: '나' }).length, 2);  // 적지 않은 열로 가려도 된다
  const said = (names, fieldsMatch) => check(data, { fields: names.map(name => ({ name })), fieldsMatch }).length;
  assert.deepEqual([said(['나', '가']), said(['가']), said(['가'], 'subset'), said(['가', '나', '다']), said(['가', '나', '다'], ['superset']), said(['가', '다'], 'partial'), said(['다'], 'partial')], [0, 1, 0, 1, 0, 0, 1]);
});

const FIELDS = [{ name: '팀' }, { name: '승률', title: 'WPCT', type: 'number', description: '승 ÷ <경기>', constraints: { minimum: 0, maximum: 1 } }];
const DOC = '# 가\n\n[표](data/a.csv)\n\n[그래프](g.vl.json)\n', GRAPH = '{"data": {"url": "data/a.csv"}, "mark": "bar"}', CSV = '팀,승률\n삼성,0.5\n';

test('표와 그래프에 열 설명을 붙이고, 어긋난 값을 알린다', async () => {
  const make = maker(), args = ['--no-stills'];
  const plain = await make({ 'README.md': DOC, 'g.vl.json': GRAPH, 'data/a.csv': CSV }, args);
  assert.ok(!plain.page().includes('data-dict'));
  const r = await make({ 'data/datapackage.json': pack({ path: 'a.csv', description: '설명 & 출처', schema: { fields: FIELDS, missingValues: ['', { value: 'NA', label: '조사 안 함' }] } }) }, args);
  const page = r.page();
  assert.deepEqual([r.code, r.said.includes('알림')], [0, false], r.said);
  assert.equal(page.split('<details class="data-dict"><summary>열 설명</summary><p>설명 &amp; 출처</p>').length, 3);
  assert.ok(page.includes('<dt>승률 <span>WPCT</span></dt><dd><p>승 ÷ &lt;경기&gt;</p><p class="data-rule">수 · 0 이상 · 1 이하</p></dd>'));
  assert.ok(page.includes('<th style="text-align:right" title="WPCT: 승 ÷ &lt;경기&gt;">승률</th>') && page.includes('값이 없다는 표시: NA(조사 안 함)'));
  assert.ok(read(r.out, 'assets/search.json').includes('WPCT'));
  const bad = await make({ 'data/a.csv': '팀,승률\n삼성,5.49\n' }, args);
  assert.equal(bad.code, 0);  // 알리기만 한다
  assert.ok(bad.said.includes('data/a.csv: 「승률」 열: 1보다 큰 값 1개(2행 5.49)'), bad.said);
});

test('가까운 설명을 쓰고, 다른 파일에 적은 열과 여러 데이터를 읽는다', async () => {
  const r = await maker()({
    'README.md': '# 가\n\n[표](data/a.csv)\n\n[그래프](g.vl.json)\n', 'data/a.csv': 'x\n1\n', 'b.json': '[{"y": 1}, {"y": "둘"}]',
    'g.vl.json': '{"layer": [{"data": {"url": "data/a.csv"}, "mark": "bar"}, {"data": {"url": "b.json"}, "mark": "line"}]}',
    'datapackage.json': pack({ path: 'data/a.csv', schema: { fields: [{ name: 'x', title: '먼 것' }] } }, { path: ['b.json'], schema: 's.json' }),
    'data/datapackage.json': pack({ path: './a.csv', schema: { fields: [{ name: 'x', title: '가까운 것' }] } }), 's.json': '{"fields": [{"name": "y", "type": "integer", "title": "와이"}]}',
  }, ['--no-stills']);
  assert.equal(r.code, 0, r.stderr);
  assert.ok(!r.page().includes('먼 것') && r.page().includes('<summary>열 설명: a.csv</summary>') && r.page().includes('<summary>열 설명: b.json</summary>'));
  assert.ok(r.said.includes('b.json: 「y」 열: 정수가 아닌 값 1개(2행 둘)'), r.said);
});

test('다른 데이터를 가리키는 값이 그 데이터에 있는지 본다', async () => {
  const fk = (fields, resource, to) => ({ fields, reference: { ...(resource !== undefined && { resource }), fields: to } });
  const regions = { name: 'regions', path: 'regions.csv', schema: { fields: [{ name: '코드' }, { name: '연도', type: 'integer' }, { name: '상위' }], foreignKeys: [fk('상위', undefined, '코드')] } };
  const files = { 'README.md': '# 가\n', 'data/regions.csv': '코드,연도,상위\nA1,1900,\nA2,1910,A1\n', 'data/pop.csv': '지역,연도\nA1,1900.0\nA2,1900\n,1900\nA9,1910\n' };
  const run = async (foreignKeys, more = {}, target = regions, extra = []) => {
    const pop = { name: 'pop', path: 'pop.csv', schema: { fields: [{ name: '지역' }, { name: '연도', type: 'number' }], foreignKeys } };
    const r = await maker()({ ...files, 'data/datapackage.json': pack(target, pop, ...extra), ...more }, ['--no-stills']);
    assert.equal(r.code, 0, r.said);  // 알리기만 한다
    return r.said.split('\n').filter(l => l.startsWith('알림: data/')).map(l => l.slice('알림: data/'.length));
  };
  assert.deepEqual(await run([fk(['지역'], 'regions', ['코드'])]), ['pop.csv: 「지역」: data/regions.csv의 「코드」에 없는 값 1개(5행 A9)']);
  // 값의 조합을 통째로 보고, 표기만 다른 수(1900.0)는 같은 값이다
  assert.deepEqual(await run([fk(['지역', '연도'], 'regions', ['코드', '연도'])]), ['pop.csv: 「지역」, 「연도」: data/regions.csv의 「코드」, 「연도」에 없는 값 2개(3행 A2, 1900, 5행 A9, 1910)']);
  assert.deepEqual(await run([], { 'data/regions.csv': '코드,연도,상위\nA1,1900,B1\n' }), ['regions.csv: 「상위」: data/regions.csv의 「코드」에 없는 값 1개(2행 B1)']);
  // 나눠 둔 파일은 모두 합쳐서 찾는다
  assert.deepEqual(await run([fk('지역', 'regions', '코드')], { 'data/more.csv': '코드,연도,상위\nA9,1910,A1\n' }, { ...regions, path: ['regions.csv', 'more.csv'] }), []);

  const cannot = '「지역」: foreignKeys를 검사하지 못했습니다. ', first = async (...a) => (await run(...a)).find(l => l.startsWith('pop.csv'));
  assert.equal(await first([fk('지역', '없음', '코드')]), `pop.csv: ${cannot}이름이 없음인 데이터가 없습니다`);
  assert.equal(await first([fk('지역', 'regions', '번호')]), `pop.csv: ${cannot}data/regions.csv에 「번호」 열이 없습니다`);
  assert.equal(await first([fk('지역', 'regions', ['코드', '연도'])]), `pop.csv: ${cannot}fields와 reference.fields에 같은 수의 열을 적어야 합니다`);
  assert.equal(await first([fk('지역', 'gone', '코드')], {}, regions, [{ name: 'gone', path: 'gone.csv' }]), `pop.csv: ${cannot}data/gone.csv를 읽을 수 없습니다`);
  assert.equal(await first([fk('지역', 'far', '코드')], {}, regions, [{ name: 'far', path: 'https://example.com/a.csv' }]), `pop.csv: ${cannot}가리킨 데이터가 저장소 안의 파일이 아닙니다`);
  for (const broken of [[null], [3], [{}], [{ fields: '지역' }], 'x']) assert.match(await first(broken), /foreignKeys를 검사하지 못했습니다/);
});

test('잘못 적은 datapackage.json도 빌드를 막지 않는다', async () => {
  const run = async (text, more = {}) => {
    const r = await maker()({ 'README.md': '# 가\n\n[표](a.csv)\n', 'a.csv': 'x;y\n1;2\n', 'datapackage.json': text, ...more }, ['--no-stills']);
    assert.equal(r.code, 0, r.said);
    return r.said;
  };
  for (const text of ['{', '[]', '{"resources": 3}']) assert.match(await run(text), /datapackage\.json: 읽을 수 없습니다/);
  const said = await run(pack(null, 3, {}, { path: 3 }, { path: '../밖.csv' }, { path: 'https://example.com/a.csv' }, { path: '없음.csv' }, { path: '_뺀 것.csv' }, { path: 'a.csv', schema: 'https://example.com/s.json' },
    { path: 'a.csv', schema: { fields: [null, 3, { name: 1 }] , primaryKey: 'z' }, dialect: { delimiter: ';' } }), { '_뺀 것.csv': 'x' });
  assert.deepEqual([said.includes('데이터 파일이 없습니다: 없음.csv'), said.includes('뺀 것'), said.includes('열을 적은 파일을 읽을 수 없습니다')], [true, false, true], said);
  assert.equal(said.match(/알림:/g).length, 2, said);
});

browserTest('열 설명은 접혀 있고, 옛 판에서는 그때의 설명을 보이며, 펼쳐 둔 것만 인쇄한다', async open => {
  const make = maker(), files = title => ({ 'README.md': DOC + title, 'g.vl.json': GRAPH, 'data/a.csv': CSV, 'configure.yaml': `version: "${title === '옛 이름' ? 1 : 2}"\n`,
    'data/datapackage.json': pack({ path: 'a.csv', schema: { fields: [FIELDS[0], { ...FIELDS[1], title }] } }) });
  let r;
  for (const title of ['옛 이름', '새 이름']) {
    writeFiles(make.docs, files(title));
    commit(make.docs, title);
    r = await make({}, ['--no-stills', '--archive', join(make.top, 'archive')]);
    assert.equal(r.code, 0, r.said);
  }
  const page = await open('', { network: true }), url = (await serve(r.out)).replace(/repo\/$/, 'out/');
  await page.goto(`${url}v/1/`);
  await expect(page.locator('article .csv-table .data-dict dl')).toContainText('옛 이름');
  await page.goto(url);
  const dict = page.locator('article .csv-table .data-dict');
  await expect(dict.locator('dl')).toBeHidden();
  await expect(dict).toBeHidden();  // 설명 옆의 메뉴에서 편다
  await choose(page.locator('figure.csv-table'), '열 설명');
  await expect(dict.locator('dl')).toContainText('새 이름');
  await dict.locator('summary').click();
  await expect(dict.locator('dl')).toBeHidden();
  await page.emulateMedia({ media: 'print' });
  await expect(dict).toBeHidden();
  await page.emulateMedia({ media: 'screen' });
  await choose(page.locator('figure.csv-table'), '열 설명');
  await page.emulateMedia({ media: 'print' });
  await expect.poll(() => dict.locator('dl').evaluate(e => e.checkVisibility({ contentVisibilityAuto: true }) && e.getBoundingClientRect().height > 20)).toBe(true);
});
