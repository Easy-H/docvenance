"""tests/_docs의 예제 문서로 사이트를 만들어 두고 테스트에 넘긴다. 실행: python3 -m pytest tests"""
import functools
import http.server
import json
import os
import shutil
import subprocess
import sys
import threading
from pathlib import Path
from types import SimpleNamespace

import pytest

ROOT = Path(__file__).resolve().parent.parent
FILLER = '채움 글이다. ' * 150 + '\n\n'
# 긴 절 끝에 있는 말까지 내려가는지 보는 문서. 확장 한자(𠀀)는 JavaScript에서 두 글자로 센다.
LONG = (f'# 만주 연구\n\n첫머리 𠀀𠀁 글.\n\n## 자료\n\n{FILLER * 4}여기 여**진족**이 있다.\n\n'
        f'## 특수 & 절\n\n{FILLER}누르하치 여진족 Apple\n\n<details><summary>접은 글</summary>\n\n숨은코드말\n\n</details>\n\n## 마지막\n\n홍타이지\n')


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128  # 기본값 5로는 파일이 많은 페이지에서 접속이 끊긴다


def build(docs, out, *args, repo='owner/repo', env=None):
    """(종료 코드, 표준 출력, 표준 오류)"""
    clean = {k: v for k, v in os.environ.items() if k != 'GITHUB_ACTIONS'}
    done = subprocess.run([sys.executable, str(ROOT / 'site/build.py'), '--docs', str(docs), '--repo', repo, '--out', str(out), *map(str, args)],
                          capture_output=True, text=True, encoding='utf-8', env={**clean, 'PYTHONIOENCODING': 'utf-8', **(env or {})})
    return done.returncode, done.stdout, done.stderr


def commit(docs, message):
    # 개발자의 git 설정(서명, 훅)에 영향을 받지 않게 한다.
    env = {**os.environ, 'GIT_CONFIG_GLOBAL': os.devnull, 'GIT_CONFIG_NOSYSTEM': '1',
           **{f'GIT_{w}_{k}': v for w in ('AUTHOR', 'COMMITTER') for k, v in (('NAME', 'test'), ('EMAIL', 'test@example.com'))}}
    for args in (['init', '-q'], ['add', '-A'], ['commit', '-q', '-m', message]):
        subprocess.run(['git', *args], cwd=docs, check=True, env=env)


def versions(archive):
    return {page: len(v) for page, v in json.loads((archive / 'index.json').read_text(encoding='utf-8')).items()}


@pytest.fixture
def make(tmp_path):
    """{경로: 내용}으로 작은 사이트를 만든다."""
    def run(files, *args, **kwargs):
        docs = tmp_path / 'docs'
        for name, text in files.items():
            (docs / name).parent.mkdir(parents=True, exist_ok=True)
            (docs / name).write_text(text, encoding='utf-8')
        code, stdout, stderr = build(docs, tmp_path / 'out', *args, **kwargs)
        return SimpleNamespace(code=code, stdout=stdout, stderr=stderr, docs=docs, out=tmp_path / 'out')
    return run


@pytest.fixture(scope='session')
def site(tmp_path_factory):
    """예제 문서를 두 번 커밋하고(타임머신), 판을 보관하며 만든 사이트. 주소는 GitHub Pages처럼 /repo/ 아래다."""
    top = tmp_path_factory.mktemp('site')
    docs, out, archive = top / 'docs', top / 'www/repo', top / 'archive'
    shutil.copytree(ROOT / 'tests/_docs', docs)
    (docs / '긴 글.md').write_text(LONG, encoding='utf-8')
    commit(docs, '첫 판')
    with (docs / 'README.md').open('a', encoding='utf-8') as f:
        f.write('\n둘째 판에서 더한 말.\n')
    commit(docs, '둘째 판')
    code, stdout, stderr = build(docs, out, '--archive', archive, '--endpoint', 'https://relay.example.com')
    assert code == 0, stderr
    page = lambda name: (out / name / 'index.html').read_text(encoding='utf-8')
    return SimpleNamespace(docs=docs, out=out, archive=archive, page=page, stdout=stdout, stderr=stderr)


@pytest.fixture(scope='session')
def url(site):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass
    server = Server(('127.0.0.1', 0), functools.partial(Quiet, directory=str(site.out.parent)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f'http://127.0.0.1:{server.server_port}/repo/'
    server.shutdown()
