"""펼친 파일(지도, 그래프, 악보, 구조식, 3D 모델, PDF, 웹 페이지)을 빌드할 때 Chrome에서 열어 정적 그림으로 꺼낸다. build.py가 사이트를 다 만든 뒤 부른다.

- 만든 사이트를 이 컴퓨터 안에서만 열리는 임시 서버로 띄우고 실제 페이지를 연다. 상대 경로가 배포본과 똑같이 통한다.
- 페이지마다 밝은·어두운 테마로 한 번씩 연다.
- SVG는 그대로 꺼내고, 지도와 웹 페이지처럼 HTML로 옮길 수 없는 것은 PNG로 찍어 _run/에 둔다.
- 그림을 꺼내도 페이지에는 같은 id가 생기지 않게 이름을 바꾼다. 스크립트와 이벤트 속성은 빼고, 입력 칸은 누를 수 없게 한다."""
from __future__ import annotations

import contextlib
import functools
import hashlib
import importlib.util
import os
import re
import signal
import subprocess
import sys
import threading
import time
import urllib.parse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

MAC = sys.platform == 'darwin'
TIMEOUT = 60  # 한 페이지를 여는 데서 그림이 모두 나올 때까지(초)

# HTML로 옮길 수 없는 요소에 번호를 붙이고 개수를 돌려준다.
MARK = '''n => {
  const out = document.querySelector(`.js-run[data-snap="${n}"] > .run-out`);
  let k = 0;
  out.querySelectorAll('*').forEach(el => {
    if (!(el.matches('canvas, .rs-map, .rs-3d, iframe, video, object, embed, img[src^="blob:"]') || el.shadowRoot)) return;
    if (el.parentElement.closest('[data-snap-shot]')) return;
    el.setAttribute('data-snap-shot', k++);
  });
  return k;
}'''

EXTRACT = r'''([n, prefix, shots]) => {
  const out = document.querySelector(`.js-run[data-snap="${n}"] > .run-out`);
  const copy = out.cloneNode(true);
  const from = [...out.querySelectorAll('*')], to = [...copy.querySelectorAll('*')];
  const ids = new Set(from.map(el => el.id).filter(Boolean));
  const rename = s => s.replace(/url\((["']?)#([^"')]+)\1\)/g, (m, q, id) => ids.has(id) ? `url(${q}#${prefix}${id}${q})` : m);
  from.forEach((el, i) => {
    const c = to[i];
    if (el.matches('script')) { c.remove(); return; }
    if (el.hasAttribute('data-snap-shot')) {
      const src = shots[el.getAttribute('data-snap-shot')];
      if (!src) { c.remove(); return; }
      const img = document.createElement('img');
      img.src = src;
      img.alt = el.getAttribute('aria-label') || el.getAttribute('alt') || '';
      img.style.cssText = `width: ${el.getBoundingClientRect().width}px; max-width: 100%; height: auto`;
      c.replaceWith(img);
      return;
    }
    // 화면에서 바뀐 값은 속성에 남지 않으므로 옮겨 적는다.
    if (el.matches('input')) { c.setAttribute('value', el.value); c.toggleAttribute('checked', el.checked); }
    if (el.matches('textarea')) c.textContent = el.value;
    if (el.matches('option')) c.toggleAttribute('selected', el.selected);
    if (el.matches('input, select, textarea, button')) c.setAttribute('disabled', '');
    // 좁은 화면에서 잘리지 않고 줄어들려면 viewBox가 있어야 한다.
    if (el.matches('svg') && !el.parentElement.closest('svg') && !el.hasAttribute('viewBox')) {
      const w = el.width.baseVal.value, h = el.height.baseVal.value;
      if (w && h) c.setAttribute('viewBox', `0 0 ${w} ${h}`);
    }
    for (const a of [...c.attributes]) {
      if (/^on/i.test(a.name)) c.removeAttribute(a.name);
      else if (a.name === 'id') c.id = prefix + a.value;
      else if (/^(xlink:)?href$/.test(a.name) && a.value[0] === '#' && ids.has(a.value.slice(1))) a.value = '#' + prefix + a.value.slice(1);
      else if (/^(for|list|aria-(labelledby|describedby|controls))$/.test(a.name)) a.value = a.value.split(/\s+/).map(v => ids.has(v) ? prefix + v : v).join(' ');
      else if (a.value.includes('url(')) a.value = rename(a.value);
    }
    if (el.matches('style')) c.textContent = rename(el.textContent).replace(/#([\w-]+)(?=[^{}]*\{)/g, (m, id) => ids.has(id) ? '#' + prefix + id : m);
  });
  return copy.innerHTML;
}'''

DONE = '''() => [...document.querySelectorAll('.js-run[data-snap]')].every(b => b.classList.contains('ready') || b.dataset.error !== undefined)'''
SETTLE = '''async () => {
  const wait = Promise.all([...document.querySelectorAll('.js-run[data-snap] img')].map(i => i.decode().catch(() => {})));
  await Promise.race([Promise.all([wait, document.fonts.ready]), new Promise(r => setTimeout(r, 5000))]);
  await new Promise(r => setTimeout(r, 400));
}'''
FRAME = '''n => { const f = document.querySelector(`.js-run[data-snap="${n}"][data-preview="page"] iframe`); return f && f.src; }'''
STATE = '''n => {
  const b = document.querySelector(`.js-run[data-snap="${n}"]`);
  if (b.dataset.error !== undefined) return b.dataset.error || '알 수 없는 오류';
  if (!b.classList.contains('ready')) return 'timeout';
  return b.querySelector('.run-out').childNodes.length ? null : '결과가 없습니다';
}'''


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class Server(ThreadingHTTPServer):
    request_queue_size = 128  # 기본값 5로는 파일이 많은 페이지에서 접속이 끊길 수 있다


def launch(p):
    """설치된 Chrome을 쓰고, 없으면 playwright가 내려받은 Chromium을 쓴다."""
    args = ['--enable-unsafe-swiftshader']  # 그래픽 카드가 없는 컴퓨터(GitHub Actions)에서도 3D를 그린다
    try:
        return p.chromium.launch(channel='chrome', args=args)
    except Exception:
        return p.chromium.launch(args=args)


def give_up() -> None:
    """Playwright의 도우미 프로세스와 그것이 띄운 Chrome을 끝낸다. 페이지가 멈추면 Playwright의 함수가 돌아오지 않으므로 바깥에서 끊어야 한다."""
    children = lambda *args: subprocess.run(['pgrep', '-P', *args], capture_output=True, text=True).stdout.split()
    for driver in children(str(os.getpid()), '-f', 'run-driver'):
        for pid in [*children(driver), driver]:
            with contextlib.suppress(ProcessLookupError):
                os.kill(int(pid), signal.SIGKILL)


@contextlib.contextmanager
def at_most(seconds: float):
    """안의 일이 이 시간을 넘기면 Playwright를 끊는다. 돌려주는 목록은 끊었을 때만 차 있다."""
    late: list[bool] = []
    timer = threading.Timer(seconds, lambda: (late.append(True), give_up()))
    timer.daemon = True
    timer.start()
    try:
        yield late
    finally:
        timer.cancel()


def take(out: Path, pages: dict[str, list[int]], repo: str) -> dict[int, dict]:
    """pages: 페이지 폴더(맨 위는 '.') → 블록 번호들. 돌려주는 값: 블록 번호 → {'light': HTML, 'dark': HTML} 또는 {'error': 까닭}"""
    everything = [n for ns in pages.values() for n in ns]
    if not importlib.util.find_spec('playwright'):
        return {n: {'error': 'playwright가 없습니다(pip install playwright)'} for n in everything}

    server = Server(('127.0.0.1', 0), functools.partial(Quiet, directory=str(out)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    origin = f'http://127.0.0.1:{server.server_port}/'
    result: dict[int, dict] = {n: {'page': page} for page, ns in pages.items() for n in ns}
    todo, again = list(pages.items()), set()
    try:
        while todo:
            why = session(out, todo, repo, origin, result)
            if not why:
                continue  # 다 했거나, Chrome을 새로 열 때가 되었다
            page, numbers = todo[0]
            if why == 'closed' and page not in again:
                again.add(page)  # Chrome이 꺼졌으면 새로 열어 한 번 더 한다
                for n in numbers:
                    result[n] = {'page': page}
                continue
            todo.pop(0)
            for n in numbers:
                result[n] = {'page': page, 'error': 'Chrome이 꺼졌습니다' if why == 'closed' else f'{TIMEOUT}초 안에 끝나지 않았습니다' if why == 'late' else why}
            if why not in ('closed', 'late'):  # Chrome을 열 수 없다
                for page, numbers in todo:
                    for n in numbers:
                        result[n]['error'] = why
                break
    finally:
        server.shutdown()
        server.server_close()
    # 저자가 만든 절대 주소에 임시 서버 주소가 남지 않게 한다.
    roots = {page: '../' * (0 if page == '.' else page.count('/') + 1) or './' for page in pages}
    for r in result.values():
        for theme in ('light', 'dark'):
            if theme in r:
                r[theme] = r[theme].replace(origin, roots[r['page']])
    return result


def session(out: Path, todo: list, repo: str, origin: str, result: dict) -> str | None:
    """Chrome을 한 번 열어 todo를 앞에서부터 처리하고 뺀다. 맨 앞의 페이지를 마치지 못했으면 'late'(멈춤), 'closed'(Chrome이 꺼짐), 또는 오류 문구를 돌려준다."""
    from playwright.sync_api import sync_playwright
    why, done, closing = None, False, contextlib.ExitStack()
    try:
        with closing, sync_playwright() as p:
            try:
                browser = launch(p)
            except Exception as e:
                return f'Chrome을 열지 못했습니다: {str(e).strip().splitlines()[0]}'
            born = time.monotonic()
            contexts = {}
            for theme in ('light', 'dark'):
                c = contexts[theme] = browser.new_context(viewport={'width': 1280, 'height': 900}, device_scale_factor=2,
                                                          color_scheme=theme, locale='ko-KR')
                c.add_init_script(f"try {{ localStorage.setItem('rs-theme', '{theme}') }} catch (e) {{}}")
                # 제안 목록은 그림과 상관없다. 빌드가 GitHub API 횟수를 쓰지 않게 막는다.
                c.route(re.compile(r'^https://api\.github\.com/repos/' + re.escape(repo) + r'/issues\?labels='), lambda r: r.abort())
            # Mac의 Chrome은 켜고 20초쯤 지나면 업데이터를 띄우고, 더 지나면 스스로 꺼진다. 그 전에 새로 연다.
            while todo and not (MAC and time.monotonic() - born > 12):
                with at_most(TIMEOUT * 1.5) as late:
                    try:
                        visit(contexts, *todo[0], out, origin, result, late)
                    except Exception:
                        why = 'closed'
                if late:
                    why = 'late'
                elif not why and not browser.is_connected():
                    why = 'closed'
                if why:
                    break
                todo.pop(0)
            # 업데이터가 이미 떴으면 Playwright는 그것까지 끝나야 Chrome이 닫혔다고 본다. 그림은 다 꺼냈으므로 기다리지 않는다.
            done = True
            closing.enter_context(at_most(5))
            if why != 'late':  # 끊은 뒤에는 Playwright의 함수가 돌아오지 않는다
                browser.close()
    except Exception:
        if not done:
            raise
    return why


def visit(contexts: dict, page: str, numbers: list[int], out: Path, origin: str, result: dict, late: list) -> None:
    """한 페이지를 두 테마로 열어 그림을 꺼낸다."""
    url = origin + ('' if page == '.' else urllib.parse.quote(page) + '/')
    deadline = time.monotonic() + TIMEOUT
    tabs, errors = {}, []
    try:
        # 두 테마를 함께 열어 기다리는 시간을 줄인다.
        for theme, c in contexts.items():
            tabs[theme] = c.new_page()
            tabs[theme].on('pageerror', lambda e: errors.append(e))
            tabs[theme].goto(url, wait_until='commit')
        for theme, tab in tabs.items():
            snap(tab, theme, numbers, deadline, out / page / '_run', result)
    except Exception as e:
        why = str(e).strip().splitlines()[0]
        if late or 'has been closed' in why:
            raise  # 이 페이지의 오류가 아니라 Playwright를 끊었거나 Chrome이 꺼진 것이다
        for n in numbers:
            result[n].setdefault('error', why)
    for tab in tabs.values():
        tab.close()
    # 틀에 넣은 웹 페이지 안에서 난 오류는 그 파일의 주소로 가린다.
    for n in numbers:
        src = result[n].pop('src', None)
        hit = next((e for e in errors if src and src in (e.stack or '')), None)
        if hit:
            result[n]['note'] = hit.message


def snap(tab, theme: str, numbers: list[int], deadline: float, folder: Path, result: dict) -> None:
    left = lambda: max(1, (deadline - time.monotonic()) * 1000)
    tab.wait_for_load_state('domcontentloaded', timeout=left())
    try:
        tab.wait_for_function(DONE, timeout=left())
    except Exception:
        pass  # 끝나지 않은 블록만 아래에서 오류로 적는다
    tab.evaluate(SETTLE)
    # 이름에는 페이지 안의 순서를 쓴다. 다른 문서가 바뀌어도 이 페이지의 결과가 달라지지 않는다.
    for at, n in enumerate(numbers, 1):
        result[n]['src'] = tab.evaluate(FRAME, n)
        error = tab.evaluate(STATE, n)
        if error:
            result[n].setdefault('error', f'{TIMEOUT}초 안에 끝나지 않았습니다' if error == 'timeout' else error)
            continue
        shots = []
        for k in range(tab.evaluate(MARK, n)):
            el = tab.locator(f'.js-run[data-snap="{n}"] [data-snap-shot="{k}"]')
            box = el.bounding_box()
            if not box or not box['width'] or not box['height']:
                shots.append(None)
                continue
            png = el.screenshot(animations='disabled', timeout=10000, style='.topbar, .fab, .leaflet-control-zoom { display: none !important; }')
            folder.mkdir(parents=True, exist_ok=True)
            kind = el.evaluate("e => e.closest('.js-run').dataset.preview")  # archive.py가 지도와 웹 페이지의 그림을 이름으로 가린다
            name = f'{kind}{at}-{k + 1}-{theme}.png'
            (folder / name).write_bytes(png)
            shots.append(f'_run/{name}?v={hashlib.sha256(png).hexdigest()[:10]}')
        if words := tab.evaluate("n => document.querySelector(`.js-run[data-snap=\"${n}\"] > .run-out`).dataset.warn", n):
            result[n]['note'] = words
        result[n][theme] = tab.evaluate(EXTRACT, [n, f's{at}{theme[0]}-', shots])
