// 화면 코드 assets/site.js를 만든다. 원본은 ../assets/site/에 기능별로 나눠 두고, 파일 이름 순서대로 빈 줄 하나를 두고 잇는다.
// 파일마다 함수 하나로 감싸 이름이 섞이지 않는다. 함께 쓰는 것은 window.rsUi(화면 기능, 20번부터)와 window.rsKit(펼친 파일, 10번대)에 둔다.
// 다른 파일의 것은 첫머리에서 꺼내 쓰므로, 정의하는 파일의 번호가 더 앞이어야 한다.
import { readdirSync, readFileSync } from 'node:fs';
import { join as path } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PARTS = fileURLToPath(new URL('../assets/site/', import.meta.url));

export const screenCode = () => readdirSync(PARTS).filter(f => f.endsWith('.js')).sort()
  .map(f => readFileSync(path(PARTS, f), 'utf8')).join('\n');
