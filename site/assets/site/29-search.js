(function () {
  var $ = window.rsUi.$, body = window.rsUi.body, ROOT = window.rsUi.ROOT;

  // ------------------------------------------------------------ 검색
  var input = $('[data-search]');
  var results = $('[data-search-results]');
  var index = null;
  var topbar = $('.topbar');
  var searchOpen = $('[data-search-open]'); // 좁은 화면에서만 보인다

  function openSearch() {
    topbar.classList.add('search-open');
    searchOpen.setAttribute('aria-expanded', 'true');
    input.focus();
  }
  function closeSearch(refocus) {
    if (!topbar.classList.contains('search-open')) return;
    topbar.classList.remove('search-open');
    searchOpen.setAttribute('aria-expanded', 'false');
    input.value = '';
    show([], '');
    if (refocus) searchOpen.focus();
  }
  searchOpen.addEventListener('click', openSearch);
  $('[data-search-close]').addEventListener('click', function () { closeSearch(true); });

  function loadIndex() {
    if (index) return Promise.resolve(index);
    return fetch(ROOT + 'assets/search.json?v=' + body.dataset.ver).then(function (r) { return r.json(); }).then(function (d) { return (index = d); });
  }

  // 소문자로 바꾸되 글자 수를 지킨다(찾은 위치를 원래 글에 그대로 쓴다).
  function fold(s) {
    var low = s.toLowerCase();
    return low.length === s.length ? low : s.replace(/[A-Z]/g, function (c) { return c.toLowerCase(); });
  }
  function split(q) {
    return fold(q).split(/\s+/).filter(function (t, i, all) { return t && all.indexOf(t) === i; });
  }
  // 글에서 찾은 말이 있는 곳들 [시작, 끝]. 겹치면 하나로 합친다.
  function spots(text, terms) {
    var low = fold(text), found = [];
    terms.forEach(function (t) {
      for (var i = low.indexOf(t); i >= 0; i = low.indexOf(t, i + t.length)) found.push([i, i + t.length]);
    });
    found.sort(function (a, b) { return a[0] - b[0]; });
    return found.reduce(function (out, s) {
      var last = out[out.length - 1];
      if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]); else out.push(s);
      return out;
    }, []);
  }
  function marked(el, text, terms) {
    var at = 0;
    spots(text, terms).forEach(function (s) {
      var m = document.createElement('mark'); m.textContent = text.slice(s[0], s[1]);
      el.append(text.slice(at, s[0]), m);
      at = s[1];
    });
    el.append(text.slice(at));
    return el;
  }
  function snippet(text, terms) {
    var first = spots(text, terms)[0];
    var s = first ? Math.max(0, first[0] - 30) : 0, e = (first ? first[1] : 30) + 50;
    return (s ? '…' : '') + text.slice(s, e) + (e < text.length ? '…' : '');
  }

  // 같은 대상의 다른 표기(configure.yaml의 search_aliases). 적은 그대로 찾은 것 뒤에 다른 표기로 찾은 것을 덧붙인다.
  var aliases = null, meant = {}; // meant: 여러 대상을 가리키는 표기 → 읽는 사람이 고른 대상
  function loadAliases() {
    if (aliases || !body.dataset.aliases) return Promise.resolve(aliases = aliases || []);
    return fetch(ROOT + 'assets/aliases.json?v=' + body.dataset.aliases).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; }).then(function (d) { return (aliases = d); });
  }
  // {hits: 다른 표기로 찾은 것, ask: 어느 대상인지 물을 것 [{word, names}]}. seen은 이미 보인 절이다.
  function searchAliases(docs, terms, seen) {
    var ask = [], known = function (t) { return aliases.filter(function (names) { return names.some(function (n) { return fold(n) === t; }); }); };
    var phrase = terms.join(' ');
    if (terms.length > 1 && known(phrase).length) terms = [phrase]; // 띄어 쓴 이름
    var sets = [{ terms: [], notes: [] }];
    terms.forEach(function (t) {
      var found = known(t);
      if (found.length > 1 && !meant[t]) { ask.push({ word: t, all: found }); found = []; }
      var names = found.length ? (meant[t] || found[0]) : [], next = [];
      sets.forEach(function (s) {
        next.push({ terms: s.terms.concat(t), notes: s.notes });
        names.forEach(function (n) { if (fold(n) !== t) next.push({ terms: s.terms.concat(fold(n)), notes: s.notes.concat(rsT('search.alias', { word: t, name: n })) }); });
      });
      sets = next.slice(0, 60);
    });
    var hits = [];
    sets.filter(function (s) { return s.notes.length; }).forEach(function (s) {
      docs.map(function (d) { return searchDoc(d, s.terms); }).filter(Boolean).sort(function (a, b) { return b.score - a.score; }).forEach(function (h) {
        h.parts = h.parts.filter(function (p) { var id = h.d.u + '#' + p.id; return seen[id] ? false : (seen[id] = true); });
        h.terms = s.terms; h.note = s.notes.join(', ');
        if (h.parts.length) hits.push(h);
      });
    });
    return { hits: hits, ask: ask };
  }

  // 문서 하나에서 보여 줄 절을 고른다. 찾는 말이 문서 어딘가에 모두 있어야 한다.
  function searchDoc(d, terms) {
    var title = fold(d.t), whole = fold(d.x);
    var has = function (text) { return terms.filter(function (t) { return text.indexOf(t) >= 0; }); };
    if (has(title + '\n' + whole).length < terms.length) return null;
    var count = function (text) { return terms.reduce(function (n, t) { return n + text.split(t).length - 1; }, 0); };
    var parts = (d.s || [['', '', 0]]).map(function (s, i, all) {
      var text = d.x.slice(s[2], i + 1 < all.length ? all[i + 1][2] : undefined).trim();
      var name = i ? s[1] : d.t, low = fold(text);
      if (text === name || text.indexOf(name + ' ') === 0) text = text.slice(name.length).trim(); // 제목은 따로 보인다
      // 문서 제목에만 있는 말은 문서 첫머리에서만 센다.
      var own = has(i ? low : title + '\n' + low).length;
      return { id: s[0], name: s[1], text: text, own: own,
        all: own > 0 && has(title + '\n' + low).length === terms.length,
        score: count(low) + 10 * has(fold(name)).length };
    });
    var best = parts.filter(function (p) { return p.all; });
    // 찾는 말이 여러 절에 흩어져 있으면 가장 많이 나오는 절 하나를 보인다.
    if (!best.length) best = parts.filter(function (p) { return p.own; }).sort(function (a, b) { return b.own - a.own || b.score - a.score; }).slice(0, 1);
    best.sort(function (a, b) { return b.score - a.score; });
    return { d: d, parts: best.slice(0, 3), score: 10 * has(title).length + count(whole) };
  }

  var chosen = -1, shown = null; // 방향키로 고른 결과, 지금 목록을 만든 검색어
  function choose(n) {
    var all = results.querySelectorAll('[role="option"]');
    chosen = n;
    all.forEach(function (li, i) { li.setAttribute('aria-selected', i === n ? 'true' : 'false'); });
    if (all[n]) { input.setAttribute('aria-activedescendant', all[n].id); all[n].scrollIntoView({ block: 'nearest' }); }
    else input.removeAttribute('aria-activedescendant');
  }
  function toggle(open) {
    results.hidden = !open;
    input.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (!open) choose(-1);
  }

  function show(hits, q, more) {
    more = more || { hits: [], ask: [] };
    results.innerHTML = '';
    shown = q; choose(-1);
    var terms = split(q), n = 0;
    if (!terms.length) { toggle(false); return; }
    if (!hits.length && !more.hits.length && !more.ask.length) {
      var li = document.createElement('li');
      li.className = 'empty'; li.textContent = rsT('search.none');
      results.append(li);
    }
    var add = function (h) {
      var words = h.terms || terms;
      h.parts.forEach(function (part) {
        var li = document.createElement('li');
        li.id = 'search-' + n++; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false');
        var a = document.createElement('a');
        a.tabIndex = -1;
        // find는 도착한 페이지가 읽고 주소에서 바로 지운다.
        a.href = ROOT + h.d.u + '?find=' + encodeURIComponent(h.terms ? words.join(' ') : q) + (part.id ? '#' + encodeURIComponent(part.id) : '');
        a.append(marked(document.createElement('strong'), h.d.t, words));
        if (part.name) { var s = marked(document.createElement('span'), part.name, words); s.className = 'sec'; a.append(s); }
        a.append(marked(document.createElement('span'), snippet(part.text, words), words));
        if (h.note) { var why = document.createElement('span'); why.className = 'alias'; why.textContent = h.note; a.append(why); }
        li.append(a); results.append(li);
      });
    };
    hits.slice(0, 12).forEach(add);
    // 하나의 표기가 여러 대상을 가리키면 어느 것인지 고르게 한다.
    more.ask.forEach(function (x) {
      x.all.forEach(function (names) {
        var li = document.createElement('li'), a = document.createElement('a'), strong = document.createElement('strong'), rest = document.createElement('span');
        li.id = 'search-' + n++; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false');
        a.tabIndex = -1; a.href = '#'; a.className = 'pick-name';
        a.pickName = function () { meant[x.word] = names; };
        strong.textContent = rsT('search.findAs', { name: names[0] });
        rest.textContent = rsT('search.ambiguous', { word: x.word, names: names.join(', ') });
        a.append(strong, rest); li.append(a); results.append(li);
      });
    });
    more.hits.slice(0, 12).forEach(add);
    toggle(true);
  }

  function search() {
    Promise.all([loadIndex(), loadAliases()]).then(function (got) {
      var docs = got[0];
      var q = input.value.trim(), terms = split(q);
      if (q === shown) { toggle(!!terms.length); return; }
      var hits = terms.length ? docs.map(function (d) { return searchDoc(d, terms); }).filter(Boolean)
        .sort(function (a, b) { return b.score - a.score; }) : [], seen = {};
      hits.forEach(function (h) { h.parts.forEach(function (p) { seen[h.d.u + '#' + p.id] = true; }); });
      show(hits, q, terms.length ? searchAliases(docs, terms, seen) : null);
    });
  }
  input.addEventListener('input', function () { meant = {}; search(); });
  input.addEventListener('focus', function () { if (input.value.trim()) search(); });
  input.addEventListener('keydown', function (e) {
    if (e.isComposing) return; // 한글이나 한자를 조합하는 중에 누른 키
    if (e.key === 'Escape') { input.value = ''; show([], ''); closeSearch(true); return; }
    var links = results.hidden ? [] : results.querySelectorAll('a');
    if (!links.length) return;
    if (e.key === 'Enter') { e.preventDefault(); links[Math.max(chosen, 0)].click(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); choose((chosen + 1) % links.length); }
    if (e.key === 'ArrowUp') { e.preventDefault(); choose(chosen > 0 ? chosen - 1 : links.length - 1); }
  });
  // 지금 문서 안의 결과면 새로 열지 않고 그 자리로 간다(펼친 그래프와 웹 페이지에서 바꿔 둔 값이 남는다). 비교를 보는 중이면 새로 연다.
  results.addEventListener('click', function (e) {
    var a = e.target.closest('a');
    if (a && a.pickName) { e.preventDefault(); a.pickName(); shown = null; input.focus(); search(); return; }
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    if (a.pathname !== location.pathname || body.classList.contains('tm-old')) return;
    e.preventDefault();
    var q = new URLSearchParams(a.search).get('find');
    history.pushState(null, '', location.pathname + a.hash);
    toggle(false); closeSearch(false); input.blur();
    findInPage(q);
  });

  // ------------------------------------------------------------ 찾은 말 칠하기
  // 본문을 고치지 않는 CSS Custom Highlight로 칠한다. 지원하지 않는 브라우저에서는 이동만 한다.
  var painted = window.Highlight && window.CSS && CSS.highlights;
  function clearFind() { if (painted) CSS.highlights.delete('rs-find'); }

  function findInPage(q) {
    var article = $('article.markdown'), terms = split(q || ''), nodes = [], text = '';
    clearFind();
    var walk = document.createTreeWalker(article, NodeFilter.SHOW_TEXT, { acceptNode: function (n) {
      return n.parentElement.closest('.anchor, .page-meta, .byline, .cited-by, .cite-figure, .fig-menu, dialog, script, style, svg, .math, .mermaid, [hidden]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    } });
    while (walk.nextNode()) { nodes.push({ node: walk.currentNode, at: text.length }); text += walk.currentNode.data; }
    var k = 0;
    var ranges = spots(text, terms).map(function (s) {
      var r = document.createRange();
      while (k + 1 < nodes.length && nodes[k + 1].at <= s[0]) k++;
      r.setStart(nodes[k].node, s[0] - nodes[k].at);
      while (k + 1 < nodes.length && nodes[k + 1].at < s[1]) k++;
      r.setEnd(nodes[k].node, s[1] - nodes[k].at);
      return r;
    });
    if (painted && ranges.length) {
      var paint = new Highlight();
      ranges.forEach(function (r) { paint.add(r); });
      CSS.highlights.set('rs-find', paint);
    }

    var id = decodeURIComponent(location.hash.slice(1));
    var start = id && document.getElementById(id);
    // 바로 옮긴다. 부드럽게 움직이는 동안에는 찾은 말의 위치를 잴 수 없다.
    if (start) start.scrollIntoView({ behavior: 'instant' }); else scrollTo({ top: 0, behavior: 'instant' });
    // 절이 길어 찾은 말이 화면 밖에 있으면 거기까지 내려간다. 접힌 「코드 보기」 안에만 있으면 편다.
    var heads = Array.prototype.slice.call(article.querySelectorAll('h1[id], h2[id], h3[id], h4[id], h5[id], h6[id], .footnotes'));
    var next = heads.filter(function (h) {
      return start ? !h.contains(start) && start.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING : h.tagName !== 'H1';
    })[0];
    var inside = ranges.filter(function (r) {
      return (!start || r.comparePoint(start, 0) <= 0) && (!next || r.comparePoint(next, 0) > 0);
    });
    var seen = function (r) { return r.getClientRects().length > 0; };
    var target = inside.filter(seen)[0];
    if (!target && inside[0]) {
      var folded = inside[0].startContainer.parentElement.closest('details:not([open])');
      if (folded) { folded.open = true; target = seen(inside[0]) ? inside[0] : null; }
    }
    if (!target) return;
    var box = target.getBoundingClientRect();
    if (box.top < topbar.offsetHeight || box.bottom > innerHeight) scrollTo({ top: scrollY + box.top - innerHeight / 3, behavior: 'instant' });
  }

  (function () {
    var here = new URL(location.href), q = here.searchParams.get('find');
    if (q === null) return;
    // 복사하거나 인용할 주소에 검색어가 남지 않게 한다.
    here.searchParams.delete('find');
    history.replaceState(history.state, '', here);
    var moved = false, events = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    var stop = function () { moved = true; };
    events.forEach(function (n) { addEventListener(n, stop, { passive: true }); });
    var go = function () {
      events.forEach(function (n) { removeEventListener(n, stop); });
      if (!moved) findInPage(q); // 읽는 사람이 이미 움직였으면 화면을 옮기지 않는다
    };
    // 수식과 그림이 자리를 잡은 뒤에 옮긴다.
    if (document.readyState === 'complete') go(); else addEventListener('load', function () { setTimeout(go); });
  })();

  document.addEventListener('click', function (e) {
    if (e.target.closest('.search, [data-search-open]')) return;
    toggle(false);
    closeSearch(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') clearFind();
    if (e.key === '/' && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
      e.preventDefault();
      if (searchOpen.offsetParent) openSearch(); else input.focus();
    }
  });
})();
