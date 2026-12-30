// 사이트의 화면 언어(configure.yaml의 language). 읽는 사람이 보는 글만 바꾼다. 빌드 경고와 명령의 안내는 한국어다.
// 글은 ../locales/<언어>.json에 키마다 적고, 코드에서는 tr('키')로, 틀에서는 {{키}}로 부른다. 화면 코드(site.js의 rsT)는 빌드가 만든 assets/strings.js를 읽는다.
// 키가 빠지거나 남은 언어 파일은 tests/language.test.js가 잡는다. 그래도 빠진 글은 영어, 한국어 순서로 보인다.
import { readFileSync } from 'node:fs';

export const LANGUAGES = ['ko', 'en', 'ja'];
const DICTS = Object.fromEntries(LANGUAGES.map(l => [l, JSON.parse(readFileSync(new URL(`../locales/${l}.json`, import.meta.url), 'utf8'))]));
let current = 'ko';

export const setLanguage = language => { current = LANGUAGES.includes(language) ? language : 'ko'; };
export const language = () => current;

/** 지금 언어의 모든 글 {키: 글}. */
export const strings = () => ({ ...DICTS.ko, ...DICTS.en, ...DICTS[current] });

/** 지금 언어의 글. {이름} 자리에는 values의 값을 넣는다. */
export function tr(key, values) {
  const found = DICTS[current][key] ?? DICTS.en[key] ?? DICTS.ko[key] ?? key;
  return values ? found.replace(/\{(\w+)\}/g, (whole, name) => values[name] ?? whole) : found;
}

/** 틀(template.html)의 {{키}}를 지금 언어의 글로 바꾼다. */
export const translateMarkup = html => html.replace(/\{\{([\w.]+)\}\}/g, (whole, key) => tr(key));
