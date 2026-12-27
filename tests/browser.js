// 브라우저 테스트가 함께 쓰는 것. Chrome으로 예제 사이트를 연다.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { exampleSite, serve } from './helpers.js';

const site = await exampleSite(), url = await serve(site.out);
export { site };

/** 페이지를 여는 함수를 테스트에 넘긴다. 바깥 주소(CDN, GitHub API)는 막고, network를 적은 테스트만 연다. */
export function browserTest(name, run) {
  test(name, async () => {
    // Chrome은 테스트마다 새로 연다. Mac의 Chrome은 켜고 20초쯤 지나면 업데이터를 띄우는데,
    // 그 뒤에는 업데이터가 끝날 때까지 browser.close()가 돌아오지 않는다.
    const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] }), errors = [];
    try {
      await run(async (path = '', { network = false, ...options } = {}) => {
        // 움직임을 끈다. 부드러운 스크롤이 이어지는 동안에는 마우스를 올린 링크가 밑에서 빠져나간다.
        const context = await browser.newContext({ viewport: { width: 1200, height: 700 }, reducedMotion: 'reduce', ...options });
        if (!network) await context.route(u => !u.href.startsWith(url), route => route.abort());
        const page = await context.newPage();
        page.on('pageerror', e => errors.push(e.message));
        await page.goto(url + path);
        return page;
      });
    } finally {
      await Promise.race([browser.close(), new Promise(done => setTimeout(done, 5000).unref())]);
    }
    assert.deepEqual(errors, []);
  });
}

/** 그림의 「⋯」 메뉴에서 하나를 누른다. */
export async function choose(figure, name) {
  await figure.locator('.fig-more').click();
  await figure.locator('.fig-list').getByRole('button', { name }).click();
}

export const address = page => decodeURIComponent(page.url());
export const SEARCH = '[data-search]', RESULTS = '.search-results li';

export async function search(page, text) {
  await page.fill(SEARCH, text);
  await page.locator(RESULTS).first().waitFor();
}
