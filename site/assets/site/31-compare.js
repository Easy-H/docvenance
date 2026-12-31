(function () {
  var $ = window.rsUi.$, body = window.rsUi.body, REPO = window.rsUi.REPO, DOC = window.rsUi.DOC, setupFilters = window.rsUi.setupFilters, setupMenus = window.rsUi.setupMenus, setupSort = window.rsUi.setupSort;

  // ------------------------------------------------------------ 앞 판과 비교
  // 정식 판에서 버튼을 누를 때 그 문서의 비교(_diff.json)를 불러온다. 지금 본문은 떼어 두었다가 그대로 되돌린다(독자가 바꾼 값도 남는다).
  (function () {
    var opener = $('[data-compare]'), article = $('article.markdown');
    var make = function (tag, cls, text) { var el = document.createElement(tag); if (cls) el.className = cls; if (text) el.textContent = text; return el; };
    // 타임머신의 주소(?v=커밋)로 들어오면, 지금 보이는 것이 그 판이 아니라는 것을 알린다.
    var wanted = new URLSearchParams(location.search).get('v');
    if (wanted && /^[0-9a-f]{7,40}$/i.test(wanted) && $('.page-meta', article)) {
      var gone = make('p', 'tm-bar', rsT('version.gone', { version: wanted.slice(0, 10) }) + ' ');
      var at = make('a', '', rsT('version.viewOnGithub'));
      at.href = 'https://github.com/' + REPO + '/blob/' + wanted + '/' + DOC.split('/').map(encodeURIComponent).join('/');
      gone.setAttribute('role', 'alert'); gone.append(at); $('.page-meta', article).after(gone);
    }
    var KEEP = '.byline, .page-meta, .cite, .tm-bar, .old-version, .beta-note';
    var live = null, bar = null, nav = null, data = null, hold = null, changes = [], at = 0;
    var libs = null;
    // 지금 문서에 수식이나 다이어그램이 없어도 이전 판에 있으면 그때 불러온다.
    var loading = {};
    // 지난 판과 견주는 페이지(_compare/)가 본문을 넣은 뒤에 부른다. 표와 그림을 살리고 바뀐 곳을 옮겨 다니게 한다.
    window.rsViewDiff = function (at, found) {
      libs = found;
      bar = at;
      body.classList.add('tm-old');
      nav = navBox();
      bar.append(nav);
      setToc(toc());
      changes = findChanges();
      nav.hidden = !changes.length;
      decorate();
      if (changes.length) go(0);
    };
    if (!opener) return;
    libs = JSON.parse(opener.dataset.libs);
    function library(name) {
      return loading[name] = loading[name] || Promise.all(Object.keys(libs[name]).map(function (url) {
        return new Promise(function (done) {
          var css = /\.css$/.test(url), el = document.createElement(css ? 'link' : 'script');
          if (css) { el.rel = 'stylesheet'; el.href = url; } else el.src = url;
          el.integrity = libs[name][url]; el.crossOrigin = 'anonymous';
          el.onload = el.onerror = done;
          document.head.appendChild(el);
        });
      }));
    }
    function decorate() {
      setupMenus();
      setupFilters();
      setupSort();
      if ($('.math:not(.rendered)', article)) (window.katex ? Promise.resolve() : library('math')).then(window.rsRenderMath);
      if ($('pre.mermaid', article)) (window.mermaid ? Promise.resolve() : library('mermaid')).then(window.rsRenderMermaid);
      if ($('.js-run', article)) window.rsRenderEmbeds(); // 그래프, 지도 같은 펼친 파일. 그릴 라이브러리는 거기서 불러온다
    }

    // 바뀐 곳: 같은 문단·항목·행 안의 표시는 한 곳이다. 사이에 그대로인 내용이 없으면
    // 같은 표나 목록에서 이어진 표시와, 뺀 글 바로 뒤에 더한 글도 한 곳으로 묶는다.
    function findChanges() {
      var UNIT = 'p, li, tr, figcaption, h1, h2, h3, h4, h5, h6', LIST = 'table, ul, ol', groups = [], last = null;
      article.querySelectorAll('ins, del').forEach(function (el) {
        if (el.closest(KEEP) || el.parentElement.closest('ins, del') || !(el.textContent.trim() || el.firstElementChild)) return;
        var joined = false;
        if (last) {
          var unit = el.closest(UNIT);
          joined = !!unit && unit === last.closest(UNIT);
          var list = el.closest(LIST);
          var replaced = el.tagName === 'INS' && groups[groups.length - 1].every(function (x) { return x.tagName === 'DEL'; });
          if (!joined && (replaced || (list && list === last.closest(LIST)))) {
            var range = document.createRange();
            range.setStartAfter(last); range.setEndBefore(el);
            var between = range.cloneContents();
            between.querySelectorAll(KEEP + ', .anchor, .footnote-backref').forEach(function (x) { x.remove(); });
            joined = !between.textContent.trim() && !between.querySelector('img, svg, hr');
          }
        }
        if (joined) groups[groups.length - 1].push(el); else groups.push([el]);
        last = el;
      });
      return groups;
    }
    function release() { if (hold) hold(); hold = null; }
    function go(i) {
      release();
      article.querySelectorAll('.tm-now').forEach(function (el) { el.classList.remove('tm-now'); });
      at = (i + changes.length) % changes.length;
      changes[at].forEach(function (el) { el.classList.add('tm-now'); });
      nav.firstChild.textContent = rsT('compare.position', { total: changes.length, at: at + 1 });
      var target = changes[at][0];
      var show = function () {
        target.style.scrollMarginTop = bar.offsetHeight + 'px'; // 위에 붙는 막대에 가리지 않게
        target.scrollIntoView({ block: 'start', inline: 'nearest' });
      };
      show();
      // 다이어그램과 수식이 늦게 그려져 자리가 밀리면 다시 맞춘다. 독자가 움직이면 그만둔다.
      if (!window.ResizeObserver) return;
      var watch = new ResizeObserver(show), events = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
      var timer = setTimeout(release, 3000);
      hold = function () {
        watch.disconnect(); clearTimeout(timer);
        events.forEach(function (e) { removeEventListener(e, release, true); });
      };
      events.forEach(function (e) { addEventListener(e, release, { capture: true, passive: true }); });
      watch.observe(article);
    }
    function navBox() {
      var box = make('div', 'tm-nav'), text = make('span');
      text.setAttribute('role', 'status');
      box.append(text);
      [[rsT('compare.previous'), '↑', -1], [rsT('compare.next'), '↓', 1]].forEach(function (d) {
        var b = make('button', '', d[1] + ' ' + d[0]);
        b.type = 'button'; b.setAttribute('aria-label', d[0]);
        b.addEventListener('click', function () { go(at + d[2]); });
        box.append(b);
      });
      return box;
    }

    function clear(into) {
      var top = true;
      Array.prototype.slice.call(article.childNodes).forEach(function (n) {
        if (n.nodeType === 1 && n.matches(KEEP)) { top = false; return; }
        if (into) (top ? into.head : into.tail).appendChild(n); else n.remove();
      });
    }
    function toc() {
      var ul = make('ul');
      article.querySelectorAll('h2[id], h3[id]').forEach(function (h) {
        if (h.closest('del')) return;
        var copy = h.cloneNode(true);
        copy.querySelectorAll('.anchor, .footnote-ref, del').forEach(function (x) { x.remove(); });
        var li = make('li', 'l' + h.tagName[1]), a = make('a', '', copy.textContent.trim());
        a.href = '#' + h.id; li.append(a); ul.append(li);
      });
      return ul.children.length ? '<p class="toc-title">' + rsT('nav.onThisPage') + '</p>' + ul.outerHTML : '';
    }
    function setToc(html) { [$('.toc'), $('[data-fab-toc]')].forEach(function (el) { if (el) el.innerHTML = html; }); }
    function restore() {
      release();
      changes = [];
      if (!live) return;
      clear();
      article.prepend(live.head);
      article.append(live.tail);
      setToc(live.toc);
      live = null;
      bar.remove(); bar = null;
      body.classList.remove('tm-old');
      opener.setAttribute('aria-pressed', 'false');
    }
    function show() {
      live = { head: document.createDocumentFragment(), tail: document.createDocumentFragment(), toc: ($('.toc') || {}).innerHTML || '' };
      clear(live);
      var t = document.createElement('template');
      t.innerHTML = data.html || '';
      // 제목은 정보 줄 위에 둔다. 지워진 옛 제목도 새 제목 바로 아래에 붙인다.
      var titles = document.createDocumentFragment();
      for (var h1 = t.content.firstElementChild; h1 && h1.tagName === 'H1' && (!titles.children.length || h1.querySelector(':scope > del:only-child')); h1 = t.content.firstElementChild) titles.append(h1);
      bar = make('div', 'tm-bar');
      var text = make('span', '', data.from + ' → ' + data.to + (data.major ? ' · ' + rsT('compare.restructured') : ''));
      text.setAttribute('role', 'status');
      var before = make('a', '', rsT('editions.textOf', { version: data.from })), back = make('button', '', rsT('compare.toText'));
      before.href = opener.dataset.from; back.type = 'button';
      back.addEventListener('click', function () { restore(); opener.focus({ preventScroll: true }); });
      nav = navBox();
      bar.append(text, nav, before, back);
      // 크게 바뀐 문서는 색칠하지 않고 지금 본문을 그대로 보인다.
      if (data.major) {
        article.prepend(live.head.cloneNode(true));
        article.append(live.tail.cloneNode(true));
      } else {
        article.prepend(titles);
        article.append(t.content);
      }
      $('.page-meta', article).after(bar);
      body.classList.add('tm-old');
      opener.setAttribute('aria-pressed', 'true');
      setToc(toc());
      changes = data.major ? [] : findChanges();
      nav.hidden = !changes.length;
      if (!data.major) decorate();
      if (changes.length) go(0);
    }
    opener.setAttribute('aria-pressed', 'false');
    opener.addEventListener('click', function () {
      if (live) return restore();
      (data ? Promise.resolve(data) : fetch(new URL('_diff.json', location.href)).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }))
        .then(function (d) { data = d; if (!live) show(); })
        .catch(function () {
          var p = make('p', 'tm-bar', rsT('compare.failed'));
          p.setAttribute('role', 'alert'); $('.page-meta', article).after(p);
          setTimeout(function () { p.remove(); }, 6000);
        });
    });
  })();

  // ------------------------------------------------------------ 베타 링크
  if ($('[data-beta-link]')) $('[data-beta-link]').addEventListener('click', function () {
    var button = this, url = button.dataset.betaLink, done = function (label) {
      button.textContent = label;
      setTimeout(function () { button.textContent = rsT('editions.copyBetaLink'); }, 1500);
    };
    var show = function () { window.prompt(rsT('editions.betaLink'), url); };
    if (!navigator.clipboard) return show();
    navigator.clipboard.writeText(url).then(function () { done(rsT('action.copied')); }, show);
  });
})();
