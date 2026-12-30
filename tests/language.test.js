// 화면 언어(configure.yaml의 language). 영어 사이트에는 문서에 적은 것 말고 한글이 없어야 하고, 사전에 빠진 글이 없어야 한다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { expect } from 'playwright/test';
import { filesIn } from '../site/editions/archive.js';
import { Diff } from '../site/editions/diff.js';
import { LANGUAGES } from '../site/shared/i18n.js';
import { screenCode } from '../site/build/screen.js';
import { commit, maker, read, ROOT, serve, writeFiles } from './helpers.js';

const HANGUL = /\p{Script=Hangul}/u;
const source = name => readFileSync(join(ROOT, 'site', name), 'utf8');

const locale = name => JSON.parse(readFileSync(join(ROOT, 'site/locales', `${name}.json`), 'utf8'));
const code = () => filesIn(join(ROOT, 'site')).filter(f => f.endsWith('.js') || f === 'template.html');

test('언어 파일은 키와 {자리}가 같고, 코드는 있는 키만 쓰며, 안 쓰는 키가 없다', () => {
  const ko = locale('ko'), places = text => [...text.matchAll(/\{\w+\}/g)].map(String).sort();
  for (const other of LANGUAGES.filter(l => l !== 'ko').map(locale)) {
    assert.deepEqual(Object.keys(other), Object.keys(ko));
    for (const key of Object.keys(ko)) assert.deepEqual(places(other[key]), places(ko[key]), key);
    assert.deepEqual(Object.values(other).filter(text => HANGUL.test(text)), []);
  }
  const all = code().map(f => source(f).replace(/^\s*(\/\/|\*|\/\*\*).*$/gm, '')).join('\n');
  assert.deepEqual([...all.matchAll(/\b(?:tr|rsT)\('([^'\\]*)'|\{\{([\w.]+)\}\}/g)].map(m => m[1] ?? m[2]).filter(key => !Object.hasOwn(ko, key)), []);
  // 표를 거쳐 부르는 키도 있으므로, 따옴표나 {{ }} 안에 적혀 있으면 쓰는 것으로 본다.
  assert.deepEqual(Object.keys(ko).filter(key => !all.includes(`'${key}'`) && !all.includes(`{{${key}}}`)), []);
});

test('화면 코드와 틀에는 언어 파일 밖의 한국어가 없다', () => {
  // 접수처가 돌려주는 말과 GitHub 라벨 이름은 주고받는 값이라 코드에 적는다.
  const sent = new Set([...Object.entries(locale('ko')).filter(([key]) => key.startsWith('relay.') || key === 'feedback.failed').map(([, text]) => text), '제안']);
  const found = [];
  for (const [file, code] of [['assets/site/', screenCode()], ['assets/map.js', source('assets/map.js')]]) {
    const text = code.replace(/^\s*(\/\/|\*|\/\*\*).*$/gm, '').replace(/(^|[;{}),]\s*)\/\/.*$|\/\*.*?\*\//gm, '$1').replace(/\/(\\.|\[[^\]]*\]|[^/\n\s\\[])+\/[gimu]*(?=[.,)])/g, '0');
    for (const [, , said] of text.matchAll(/(['"])((?:\\.|(?!\1)[^\\\n])*)\1/g)) if (HANGUL.test(said) && !sent.has(said)) found.push(`${file}: ${said}`);
  }
  const markup = source('template.html').replace(/<!--[^]*?-->|<script>[^]*?<\/script>/g, '');
  found.push(...markup.split('\n').filter(line => HANGUL.test(line)));
  assert.deepEqual(found, []);
});

const FILES = {
  'configure.yaml': 'language: en\nversion: "1"\nbibliography: refs.bib\nnumber_sections: true\ncorrections:\n  - {doc: README.md, type: correction, date: 2026-01-02, notice: notice.md}\n',
  'refs.bib': '@book{kim, author = {Kim, Minsu}, title = {Population}, publisher = {Press}}\n',
  'README.md': '# Population study\n\n## Method {#method}\n\n10 people[^1] lived here [@kim], see [@method] and [@pop].\n\n> [!NOTE]\n> Read this.\n\n- [x] counted\n\n[Population](data/a.csv) {#pop}\n\n[Table 9](#pop)\n\n![A map](a.svg)\n\n[^1]: Counted twice.\n',
  'notice.md': '# What was fixed\n\nSee [the study](README.md).\n',
  'data/a.csv': 'code,people\nA,10\n',
  'a.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>\n',
  'datapackage.json': JSON.stringify({ resources: [{ path: 'data/a.csv', schema: { fields: [{ name: 'code' }, { name: 'people', title: 'People', type: 'integer', constraints: { minimum: 0, required: true } }], primaryKey: 'code' } }] }),
};

/** 판 1을 발행하고, 고친 판 2를 발행한 뒤, 베타를 둔 영어 사이트 */
async function englishSite() {
  const make = maker(), { docs, out, top } = make, args = ['--archive', join(top, 'archive'), '--no-stills', '--endpoint', 'https://relay.example.com'];
  writeFiles(docs, FILES);
  commit(docs, 'one');
  await make({}, args);
  await make({ 'data/a.csv': 'code,people\nA,20\n', 'README.md': FILES['README.md'].replace('10 people', '20 people'), 'configure.yaml': FILES['configure.yaml'].replace('"1"', '"2"') }, []);
  commit(docs, 'two');
  const result = await make({}, args);
  assert.equal(result.code, 0, result.said);
  return { out, docs };
}

let site;
const english = () => site ??= englishSite();

test('영어 사이트의 페이지, 색인, 피드, Markdown에는 한글이 없다', async () => {
  const { out } = await english();
  const found = filesIn(out).filter(f => /\.(html|md|txt|xml|json)$/.test(f) && !/(^|\/)assets\//.test(f))
    .flatMap(f => read(out, f).replace(/<!--[^]*?-->|<script>[^]*?<\/script>| id="[^"]*"/g, '').split('\n').filter(line => HANGUL.test(line)).map(line => `${f}: ${line.match(/.{0,60}\p{Script=Hangul}.{0,60}/u)[0]}`));
  assert.deepEqual(found.slice(0, 20), []);
  const page = read(out, 'index.html');
  assert.match(page, /<html lang="en"/);
  assert.match(page, /assets\/strings\.js\?v=\w+"><\/script>\n<script src="\.\/assets\/site\.js/);
  assert.match(page, /Table 1:/);
  assert.match(page, />Table 1<\/a>/);
  assert.match(page, /Section 1/);
});

test('영어 사이트의 화면 동작도 영어다', async () => {
  const { out } = await english(), base = (await serve(join(out, 'x'))).replace(/repo\/$/, ''), browser = await chromium.launch({ channel: 'chrome' }), errors = [];
  try {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    page.on('pageerror', e => errors.push(e.message));
    await page.route(u => !u.href.startsWith(new URL(base).origin), route => route.abort());
    for (const at of [base, base.replace(/$/, 'beta/'), base + 'v/1/']) {
      await page.goto(at);
      await expect(page.locator('.figure-more').first().or(page.locator('[data-fb-open]'))).toBeAttached();
      await page.fill('[data-search]', 'zzzz');
      await expect(page.locator('[data-search-results]')).toContainText('No documents found.');
      const said = await page.evaluate(() => [...document.querySelectorAll('body *')].filter(el => !el.closest('script, style'))
        .flatMap(el => [el.getAttribute('aria-label'), el.getAttribute('title'), el.getAttribute('placeholder'), ...[...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent)])
        .filter(text => text && /\p{Script=Hangul}/u.test(text)));
      assert.deepEqual(said, [], at);
    }
  } finally {
    await browser.close();
  }
  assert.deepEqual(errors, []);
});

test('language를 잘못 적으면 알린다. 적지 않으면 한국어다', async () => {
  const make = maker();
  const bad = await make({ 'README.md': '# 가\n', 'configure.yaml': 'language: fr\n' }, ['--no-stills']);
  assert.equal(bad.code, 1);
  assert.match(bad.said, /language에는 ko, en, ja 가운데 하나를 적습니다: fr/);
  const plain = await make({ 'configure.yaml': '' }, ['--no-stills']);
  assert.equal(plain.code, 0, plain.said);
  assert.match(plain.page(), /<html lang="ko"/);
  assert.match(read(plain.out, 'assets/strings.js'), /"cite\.button":"인용"/);
});

test('일본어 사이트는 화면의 글, 번호, 참고문헌이 일본어고 한글이 없다', async () => {
  const make = maker();
  const result = await make({
    'configure.yaml': 'language: ja\nbibliography: refs.bib\nnumber_sections: true\ntheme: {font: serif}\n',
    'refs.bib': '@book{y, author = {山田, 太郎 and 佐藤, 花子}, title = {人口の研究}, publisher = {出版社}, year = 2020}\n',
    'README.md': '# 人口の研究\n\n## 方法\n\n詳しくは[表9](#pop)と[@y]を参照。\n\n[人口](a.csv) {#pop}\n',
    'a.csv': 'code,people\nA,10\n',
  }, ['--no-stills']);
  assert.equal(result.code, 0, result.said);
  const page = result.page();
  assert.match(page, /<html lang="ja"/);
  assert.match(page, />表 1<\/a>/);
  assert.match(page, /山田太郎・佐藤花子/);
  assert.match(page, /参考文献/);
  assert.match(page, /:lang\(ja\) \{ --font-body: "Noto Serif JP"/);
  assert.doesNotMatch(page.replace(/<!--[^]*?-->|<script>[^]*?<\/script>|<style>[^]*?<\/style>/g, ''), HANGUL);
});

test('띄어 쓰지 않는 일본어도 바뀐 낱말만 표시한다', () => {
  const diff = new Diff('<p>この町の人口は十人です。</p>', '<p>この町の人口は二十人です。</p>');
  assert.match(diff.html, /^<p>この町の人口は/);
  assert.match(diff.html, /です。<\/p>$/);
  assert.ok(diff.ratio < 0.5, String(diff.ratio));
});
