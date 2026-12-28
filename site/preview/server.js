// 만든 사이트를 이 컴퓨터 안에서만 열리는 주소로 보인다. 정적 그림을 만들 때(jssnap.js)와 미리보기(preview.js), 테스트가 쓴다.
import { createReadStream, readFileSync, statSync } from 'node:fs';
import http from 'node:http';
import { extname, join, sep } from 'node:path';
import { unquote } from '../shared/text.js';

const TYPES = {
  html: 'text/html', htm: 'text/html', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', geojson: 'application/json', xml: 'text/xml', txt: 'text/plain', md: 'text/markdown',
  csv: 'text/csv', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', pdf: 'application/pdf',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', flac: 'audio/flac', mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', wasm: 'application/wasm', woff2: 'font/woff2',
};
const info = file => statSync(file, { throwIfNoEntry: false });

/** root()의 폴더를 보이는 서버. change(html, 요청)으로 페이지를 보내기 전에 고칠 수 있고, first(요청, 응답)이 참을 돌려주면 거기서 끝낸다. */
export function createServer(root, { change = html => html, first = () => false } = {}) {
  return http.createServer((req, res) => {
    if (first(req, res)) return;
    const [path, query] = req.url.split('?'), base = root();
    let file = join(base, unquote(path)), stat = !file.includes('\0') && (file + sep).startsWith(base + sep) ? info(file) : null;
    if (stat?.isDirectory()) {
      if (!path.endsWith('/')) {
        res.writeHead(301, { Location: `${path.replace(/^\/+/, '/')}/${query ? '?' + query : ''}` }).end();
        return;
      }
      file = join(file, 'index.html');
      stat = info(file);
    }
    if (!stat?.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('없는 주소입니다');
      return;
    }
    const type = TYPES[extname(file).slice(1).toLowerCase()] ?? 'application/octet-stream';
    const headers = { 'Content-Type': /^text|json|javascript/.test(type) ? `${type}; charset=utf-8` : type, 'Cache-Control': 'no-cache' };
    if (type === 'text/html') {
      res.writeHead(200, headers).end(change(readFileSync(file, 'utf8'), req));
      return;
    }
    // Safari는 나눠 받을 수 없는 소리와 영상을 재생하지 않는다.
    const range = req.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
    let start = 0, end = stat.size - 1;
    if (range && (range[1] || range[2])) {
      start = range[1] ? Number(range[1]) : Math.max(0, stat.size - Number(range[2]));
      if (range[1] && range[2]) end = Math.min(end, Number(range[2]));
      if (start > end) {
        res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` }).end();
        return;
      }
      headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`;
    }
    res.writeHead(headers['Content-Range'] ? 206 : 200, { ...headers, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 });
    if (req.method === 'HEAD' || !stat.size) res.end();
    else createReadStream(file, { start, end }).on('error', () => res.destroy()).pipe(res);
  });
}

/** 이 컴퓨터에서만 받는다. 받기 시작한 포트를 돌려준다. */
export const listen = (server, port = 0) => new Promise((done, fail) => {
  server.once('error', fail);
  server.listen(port, '127.0.0.1', () => done(server.address().port));
});
