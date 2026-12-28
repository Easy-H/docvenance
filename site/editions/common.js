// 판본의 모듈이 함께 쓰는 파일 이름과 작은 함수.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { esc } from '../shared/text.js';

export const RECORD = 'editions.json';   // 발행 성공 기록: {editions: [{version, dir, commit, date, changes}], scanned, beta}
export const DETAIL = '_edition.json';   // 판마다 다음 비교에 쓰는 본문과 자료

export const ATTR = /\b(href|src)="([^"]*)"/g;
export const MD_LINK = /(\]\()(<[^<>\n]*>|[^()\s]+)/g;

export const read = file => readFileSync(file, 'utf8');
export const write = (file, text) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};
export const json = (file, none) => existsSync(file) ? JSON.parse(read(file)) : none;
export const under = page => page === '.' ? '' : page + '/';
export const up = file => '../'.repeat(file.split('/').length - 1) || './';
export const link = (url, text) => `<a href="${esc(url)}">${esc(text)}</a>`;
