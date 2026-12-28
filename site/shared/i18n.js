// 사이트의 화면 언어(configure.yaml의 language). 읽는 사람이 보는 글만 바꾼다. 빌드 경고와 명령의 안내는 한국어다.
// 코드에는 한국어를 그대로 적고 tr()로 감싼다. 다른 언어의 사전은 ../assets/에 있고 화면 코드(site.js의 rsT)도 같은 것을 읽는다.
// 사전에 없는 글은 한국어로 나온다. 빠진 것은 tests/language.test.js가 잡는다.
import '../assets/en.js';

export const LANGUAGES = ['ko', 'en'];
let current = 'ko';

export const setLanguage = language => { current = LANGUAGES.includes(language) ? language : 'ko'; };
export const language = () => current;

/** 지금 언어의 글. {이름} 자리에는 values의 값을 넣는다. */
export function tr(text, values) {
  const found = current === 'ko' ? text : globalThis.rsEn[text] ?? text;
  return values ? found.replace(/\{(\w+)\}/g, (whole, key) => values[key] ?? whole) : found;
}

/** 틀(template.html)처럼 HTML에 적힌 한국어를 바꾼다. 태그와 따옴표 사이의 글마다 사전에서 찾는다. */
export const translateMarkup = html => current === 'ko' ? html
  : html.replace(/[^<>"\n]*\p{Script=Hangul}[^<>"\n]*/gu, found => found.replace(found.trim(), () => tr(found.trim())));
