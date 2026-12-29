// diff.js가 쓰는 것만 담은 브라우저용 shared/text.js. 원본은 Node의 모듈을 불러와 브라우저에서 읽을 수 없다.
const box = document.createElement('textarea');
export const unesc = s => { box.innerHTML = s; return box.value; };
export const words = s => s.split(/\s+/).filter(Boolean);
export const squeeze = s => words(s).join(' ');
