// 타임머신: 표만 고친 판, 병합한 PR, 인용한 주소를 다시 열었을 때.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { expect } from 'playwright/test';
import { filesIn } from '../site/archive.js';
import { browserTest } from './browser.js';
import { build as runBuild, commit, git, maker, read, serve, writeFiles } from './helpers.js';

const csv = n => `지역,인구\n가,${n}\n`, md = text => `# 글\n\n${text}\n\n[지역별 인구](data/a.csv)\n`;
const BASE = { 'README.md': md('처음'), 'data/a.csv': csv(10), 'configure.yaml': 'time_machine: true\n' };

/** 하루에 하나씩 커밋하는 저장소 */
function repo() {
  const make = maker();
  let day = 0;
  const save = (files, message = '고침') => {
    writeFiles(make.docs, files);
    commit(make.docs, message, `2026-01-${String(++day).padStart(2, '0')}T12:00:00Z`);
    return head();
  };
  const head = () => git(make.docs, 'rev-parse', 'HEAD').toString().slice(0, 10);
  const build = async () => {
    const r = await make({}, ['--no-stills']);
    assert.equal(r.code, 0, r.stderr);
    return r;
  };
  return { make, save, head, build, git: (...args) => git(make.docs, ...args) };
}
const versions = (r, page = '.') => existsSync(join(r.out, page, '_history')) ? JSON.parse(read(r.out, page, '_history/index.json')).versions : [];
const htmlOf = (r, v) => JSON.parse(read(r.out, '_history', `${v}.json`)).html;
const value = html => html.match(/<td[^>]*>(\d+)<\/td>/)[1];
const pinned = r => r.page().match(/인용한 판: [^)]*\?v=(\w+)\)/)[1];

test('표만 고쳐도 판이 생기고, 판마다 그때의 값이 나온다', async () => {
  const { save, build } = repo();
  const a = save({ ...BASE, '딴 글.md': '# 딴 글\n' });
  assert.equal(pinned(await build()), a);
  const b = save({ 'data/a.csv': csv(20) });
  assert.equal(pinned(await build()), b);
  const c = save({ 'README.md': md('설명 고침') }), both = save({ 'README.md': md('함께 고침'), 'data/a.csv': csv(30) });
  save({ '딴 글.md': '# 딴 글\n\n더함\n' });
  const r = await build();
  assert.deepEqual(versions(r).map(v => [v.v, v.what]), [[both, undefined], [c, undefined], [b, '데이터 수정'], [a, undefined]]);
  assert.deepEqual([a, b, c, both].map(v => value(htmlOf(r, v))), ['10', '20', '20', '30']);
  assert.equal(versions(r, '딴 글').length, 2);  // 표를 쓰지 않는 문서
  assert.match(r.page(), /최종 수정 <time datetime="2026-01-04">/);
});

test('열 설명과 참고문헌도 보이는 글이 달라질 때만 판이 된다', async () => {
  const { save, build } = repo(), pack = (text, more = {}) => JSON.stringify({ ...more, resources: [{ path: 'data/a.csv', schema: { fields: [{ name: '인구', description: text }] } }] });
  const book = title => `@book{k, title={${title}}, year={2000}}\n`;
  save({ ...BASE, 'README.md': md('글[@k]'), '딴 글.md': '# 딴 글\n', 'datapackage.json': pack('만 명'), 'r.bib': book('첫 책'), 'configure.yaml': 'time_machine: true\nbibliography: r.bib\n' });
  save({ 'datapackage.json': pack('천 명') });
  save({ 'datapackage.json': pack('천 명', { title: '이름' }) });  // 보이지 않는다
  save({ 'r.bib': book('둘째 책') });
  save({ 'r.bib': `${book('둘째 책')}@book{z, title={인용하지 않은 책}}\n` });
  const r = await build(), list = versions(r);
  assert.deepEqual(list.map(v => v.what), ['참고문헌 수정', '데이터 수정', undefined]);
  assert.deepEqual(list.map(v => [htmlOf(r, v.v).includes('천 명'), htmlOf(r, v.v).includes('둘째 책')]), [[true, true], [true, false], [false, false]]);
  assert.equal(versions(r, '딴 글').length, 0);
});

test('파일의 이름만 바꾸면 판이 늘지 않고, 그 뒤에 고친 표를 따라간다', async () => {
  const { save, build, git } = repo();
  save({ ...BASE, 'README.md': '# 처음\n', '글/가.md': md('긴 본문을 적는다').replace('data/', '../data/') });
  git('mv', '글/가.md', '글/나.md');
  save({});
  save({ 'data/a.csv': csv(20) });
  const r = await build();
  assert.deepEqual(versions(r, '글/나').map(v => v.what), ['데이터 수정', undefined]);
});

test('병합한 PR의 판에는 배포된 때의 표가 나온다', async () => {
  const { make, save, build, git, head } = repo();
  save(BASE);
  const main = git('branch', '--show-current').toString().trim();
  git('switch', '-q', '-c', 'pr');
  const doc = save({ 'README.md': md('PR에서 고침') });
  git('switch', '-q', main);
  const data = save({ 'data/a.csv': csv(20) });
  git('merge', '-q', '--no-ff', '-m', 'Merge pull request #1 from a/pr', '-m', 'fix: 설명을 고침', 'pr');
  let r = await build();
  assert.equal(pinned(r), doc);  // 전에 나눠 준 주소도 그대로다
  assert.deepEqual([value(htmlOf(r, doc)), value(htmlOf(r, data))], ['20', '20']);

  // 두 갈래에서 같은 문서를 고치면, 합친 글은 어느 커밋에도 없고 병합에만 있다.
  const long = (a, b) => `${md(a)}${'\n사이 글\n'.repeat(5)}\n${b}\n`;
  save({ 'README.md': long('앞', '뒤') });
  git('switch', '-q', '-c', 'pr2');
  save({ 'README.md': long('앞을 고침', '뒤') });
  git('switch', '-q', main);
  save({ 'README.md': long('앞', '뒤를 고침') });
  git('merge', '-q', '--no-ff', '-m', 'Merge pull request #2 from a/pr2', '-m', 'fix: 앞을 고침', 'pr2');
  r = await build();
  assert.equal(pinned(r), head());
  assert.equal(versions(r)[0].title, '앞을 고침');
  assert.ok(['앞을 고침', '뒤를 고침'].every(s => htmlOf(r, head()).includes(s)));

  // 원격의 main을 당겨 온 병합에서는 원격 쪽이 이미 배포된 것이다.
  const far = save({ 'data/a.csv': csv(30), 'README.md': md('원격') });
  git('switch', '-q', '-c', 'local', 'HEAD~1');
  save({ 'data/b.csv': csv(1), 'README.md': md('원격').replace('원격', '내 것') });
  save({ 'README.md': md('원격') });
  save({ 'data/a.csv': csv(40) });
  git('merge', '-q', '--no-ff', '-X', 'ours', '-m', "Merge branch 'main' of https://github.com/owner/repo", main);
  r = await build();
  assert.equal(value(htmlOf(r, far)), '30');
  assert.ok(make.docs);
});

test('판마다 그때의 저자, DOI, 라이선스가 나온다', async () => {
  const { save, build } = repo(), config = more => `time_machine: true\n${more}`, about = (r, v) => JSON.parse(read(r.out, '_history', `${v}.json`)).about;
  const a = save({ ...BASE, 'configure.yaml': config('authors: [김연구]\n'), '딴 글.md': '---\nauthors: [임꺽정]\ndoi: 10.1000/own\nlicense: MIT\n---\n\n# 딴 글\n' });
  assert.equal(pinned(await build()), a);
  const b = save({ 'configure.yaml': config('authors: [이연구]\n') });
  assert.equal(pinned(await build()), b);
  const c = save({ 'configure.yaml': config('authors: [이연구]\ndoi: 10.1000/x\nlicense: CC-BY-4.0\n') });
  save({ 'configure.yaml': config('license: CC-BY-4.0\n'), 'CITATION.cff': 'authors: [{family-names: 이, given-names: 연구}]\ndoi: 10.1000/x\n' });  // 적는 자리만 옮겼다
  save({ 'configure.yaml': config('license: CC-BY-4.0\nfeed: false\n') });
  const broken = save({ 'configure.yaml': 'authors: {가: [' });
  const odd = save({ 'configure.yaml': config('authors: {name: 가}\n') });
  const last = save({ 'configure.yaml': config('license: CC-BY-4.0\n'), 'data/a.csv': csv(20) });
  const r = await build(), list = versions(r);
  assert.deepEqual(list.map(v => [v.v, v.what]), [[last, '데이터 수정'], [odd, '저자 정보 수정'], [broken, '저자 정보 수정'], [c, '저자 정보 수정'], [b, '저자 정보 수정'], [a, undefined]]);
  assert.deepEqual([a, b, c].map(v => about(r, v).byline.replace(/<[^>]+>/g, '').trim()), ['김연구', '이연구', '이연구']);
  assert.ok(!about(r, b).items && about(r, c).items.includes('DOI 10.1000/x') && about(r, c).items.includes('CC BY 4.0'));
  assert.ok(about(r, a).cite.startsWith('김연구. 「글」') && about(r, a).cite.endsWith(`(인용한 판: https://owner.github.io/repo/?v=${a})`));
  assert.match(about(r, c).cite, /2026-01-01 수정/);  // 문서는 고치지 않았다
  assert.ok(about(r, a).bibtex.includes('author = {김연구}'));
  assert.equal(versions(r, '딴 글').length, 0);  // 저자 정보를 따로 적은 문서
});

test('폴더 하나만 사이트로 만들어도 저장소 맨 위의 CITATION.cff가 바뀐 것을 안다', async () => {
  const { make, save } = repo(), cff = name => `authors: [{name: ${name}}]\n`;
  save({ 'site-docs/README.md': '# 글\n', 'site-docs/configure.yaml': 'time_machine: true\n', 'CITATION.cff': cff('김연구') });
  save({ 'CITATION.cff': cff('이연구') });
  const r = await runBuild(join(make.docs, 'site-docs'), make.out, ['--no-stills']);
  assert.equal(r.code, 0, r.stderr);
  const list = versions({ out: make.out });
  assert.deepEqual(list.map(v => JSON.parse(read(make.out, '_history', `${v.v}.json`)).about.byline.match(/author">(.*?)</)[1]), ['이연구', '김연구']);
});

test('PR에서 숨긴 커밋의 값은 그 PR의 다른 판에도 나오지 않는다', async () => {
  const { save, build, git } = repo();
  save(BASE);
  const main = git('branch', '--show-current').toString().trim();
  git('switch', '-q', '-c', 'pr');
  const doc = save({ 'README.md': md('PR에서 고침') }), secret = save({ 'data/a.csv': csv(777).replace('가', '비밀') });  // 숫자만으로는 커밋 해시와 우연히 겹친다
  git('switch', '-q', main);
  git('merge', '-q', '--no-ff', '-m', '병합', 'pr');
  save({ 'data/a.csv': csv(30) });
  assert.match(htmlOf(await build(), doc), /비밀.*777/s);
  save({ 'configure.yaml': `time_machine: {enabled: true, hide_commits: ["${secret}"]}\n` });
  const r = await build(), list = versions(r);
  assert.deepEqual(list.map(v => value(htmlOf(r, v.v))), ['30', '10', '10']);
  assert.equal(list[1].v, doc);
  assert.ok(filesIn(r.out).filter(f => /^_(history|data)\//.test(f)).every(f => !read(r.out, f).includes('비밀')));
});

browserTest('인용한 주소를 다시 열면 그때의 표로 가고, 열 수 없으면 계속 알린다', async open => {
  const { make, save, build } = repo(), page = await open('', { network: true, permissions: ['clipboard-read', 'clipboard-write'] }), filler = '채움 글이다. '.repeat(700);
  const copied = async () => {  // 표의 「인용」에서 복사한 주소
    const at = (await serve((await build()).out)).replace(/repo\/$/, 'out/');
    await page.goto(at);
    await page.locator('figure', { hasText: '지역별 인구' }).getByRole('button', { name: '인용' }).click();
    await page.locator('#cite-figure [data-copy]').nth(1).click();
    return page.evaluate(() => navigator.clipboard.readText());
  };
  const text = s => md(`${s}\n\n${filler}`);
  save({ ...BASE, 'README.md': text('처음') });
  const a = await copied();
  const second = save({ 'data/a.csv': csv(20) }), b = await copied();
  save({ 'README.md': text('설명 고침') });
  const now = (await serve((await build()).out)).replace(/repo\/$/, 'out/');
  assert.notEqual(new URL(a).search, new URL(b).search);
  const again = url => page.goto('about:blank').then(() => page.goto(now + new URL(url).search + new URL(url).hash));
  for (const [url, want] of [[a, '10'], [b, '20']]) {
    await again(url);
    await expect(page.locator('body')).toHaveClass(/tm-old/);
    await expect(page.locator('article table td').last()).toHaveText(want);
    await expect(page.locator('article table')).toBeInViewport();
  }
  await page.click('[data-tm]');
  await expect(page.locator('.tm-tag', { hasText: '데이터 수정' })).toHaveCount(1);

  writeFiles(make.docs, { 'configure.yaml': `time_machine: {enabled: true, hide_commits: ["${second}"]}\n` });
  const r = await build();
  assert.ok(!versions(r).some(v => v.v === second));
  assert.ok(!existsSync(join(r.out, '_history', `${second}.json`)));
  await again(b);
  const alert = page.locator('.tm-bar[role="alert"]');
  await expect(alert).toContainText(`${second})이 없어 최신 판을 보입니다`);
  await page.click('[data-tm]');
  await page.locator('.tm-list button').last().click();
  await expect(page.locator('body')).toHaveClass(/tm-old/);
  await expect(alert).toHaveCount(0);
});

browserTest('옛 판에서는 저자와 인용문도 그때의 것이고, 최신 판으로 가면 되돌린다', async open => {
  const { save, build } = repo(), page = await open('', { network: true }), config = more => `time_machine: true\n${more}`;
  const a = save({ ...BASE, 'configure.yaml': config('') }), b = save({ 'configure.yaml': config('authors: [김연구]\ndoi: 10.1000/old\n') });
  save({ 'configure.yaml': config('authors: [이연구, 박연구]\nlicense: CC-BY-4.0\n') });
  await page.goto((await serve((await build()).out)).replace(/repo\/$/, 'out/') + `?v=${b}`);
  const names = page.locator('.byline .author'), meta = page.locator('.page-meta'), cite = page.locator('#cite p');
  await expect(names).toHaveText(['김연구']);
  await expect(meta).toContainText('DOI 10.1000/old');
  await expect(meta).not.toContainText('CC BY');
  await page.click('[data-cite]');
  await expect(cite).toContainText(`김연구. 「글」`);
  await expect(cite).toContainText(`?v=${b}`);
  await page.keyboard.press('Escape');
  await page.click('[data-tm]');
  await page.locator(`.tm-list [data-v="${a}"]`).click();
  await expect(names).toHaveCount(0);
  await page.locator('.tm-bar button', { hasText: '최신 판으로' }).click();
  await expect(names).toHaveText(['이연구', '박연구']);
  await expect(meta).toContainText('CC BY 4.0');
  await expect(meta).not.toContainText('DOI');
  await expect(cite).toContainText('이연구, 박연구. 「글」');
  assert.ok(await page.evaluate(() => document.querySelector('.byline').nextElementSibling.matches('.page-meta')));
});
