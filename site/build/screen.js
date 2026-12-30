// 화면 코드 assets/site.js를 만든다. 원본은 ../assets/site/에 기능별로 나눠 두고, 파일 이름 순서대로 빈 줄 하나를 두고 잇는다.
// 조각은 함수 하나를 함께 이루므로(20-page.js에서 열고 31-feedback.js에서 닫는다) 이은 것만 온전한 JavaScript다.
import { readdirSync, readFileSync } from 'node:fs';
import { join as path } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PARTS = fileURLToPath(new URL('../assets/site/', import.meta.url));

export const screenCode = () => readdirSync(PARTS).filter(f => f.endsWith('.js')).sort()
  .map(f => readFileSync(path(PARTS, f), 'utf8')).join('\n');
