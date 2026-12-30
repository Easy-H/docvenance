(function () {
  var $ = window.rsUi.$, body = window.rsUi.body, addToMenu = window.rsUi.addToMenu, setupFilters = window.rsUi.setupFilters, setupSort = window.rsUi.setupSort;

  // ------------------------------------------------------------ 그래프의 데이터 보기
  // 그래프 파일(Vega-Lite, Vega)에 적힌 데이터를 표로 보인다. 단추는 빌더가 아니라 여기서 붙인다. 본문의 HTML이 바뀌면 보관하는 문서마다 새 판이 생긴다.
  var ROW_LIMIT = Number(body.dataset.csvRows) || Infinity;

  // 그래프 파일 안의 데이터 목록 [{name, url, values, format}]과, 그래프가 그것을 계산해 쓰는지(computed)
  function graphSources(spec, base) {
    var list = [], seen = {}, computed = false;
    var add = function (d, name) {
      if (!d || typeof d !== 'object') return;
      var format = d.format || {};
      if (typeof d.url === 'string') {
        var url = new URL(d.url, base), type = format.type || (/\.(csv|tsv|json)$/i.exec(url.pathname) || [])[1];
        if (!type || !/^(csv|tsv|dsv|json)$/i.test(type) || seen[url.href + JSON.stringify(format)]) return; // 지도의 TopoJSON 등은 표가 아니다
        seen[url.href + JSON.stringify(format)] = true;
        list.push({ name: decodeURIComponent(url.pathname.split('/').pop()), url: url.href, type: type.toLowerCase(), format: format });
      } else if (d.values !== undefined) {
        list.push({ name: name || d.name || '', values: d.values, type: (format.type || 'json').toLowerCase(), format: format });
      }
    };
    (function walk(x) {
      if (Array.isArray(x)) { x.forEach(walk); return; }
      if (!x || typeof x !== 'object') return;
      Object.keys(x).forEach(function (k) {
        var v = x[k];
        if (k === 'values') return; // 데이터의 행
        if (k === 'datasets' && v) { Object.keys(v).forEach(function (n) { add({ values: v[n] }, n); }); return; }
        if (k === 'transform' ? Array.isArray(v) && v.length : /^(aggregate|bin|timeUnit)$/.test(k) && v) computed = true;
        if (k === 'data') (Array.isArray(v) ? v : [v]).forEach(function (d) { add(d); });
        walk(v);
      });
    })(spec);
    return { list: list, computed: computed };
  }

  // 데이터 하나의 행. 첫 행은 머리글이다.
  function graphRows(source) {
    var text = source.url ? fetch(source.url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }) : Promise.resolve(source.values);
    return text.then(function (got) {
      if (source.type !== 'json') return window.rsCsvRows(String(got), source.type === 'tsv' ? '\t' : source.type === 'dsv' ? source.format.delimiter : ',');
      if (typeof got === 'string') got = JSON.parse(got);
      if (source.format.property) got = source.format.property.split('.').reduce(function (o, k) { return o && o[k]; }, got);
      var items = (Array.isArray(got) ? got : [got]).map(function (x) { return x && typeof x === 'object' ? x : { data: x }; }), names = [];
      items.forEach(function (x) { Object.keys(x).forEach(function (k) { if (names.indexOf(k) < 0) names.push(k); }); });
      return names.length ? [names].concat(items.map(function (x) {
        return names.map(function (k) { return x[k] === undefined || x[k] === null ? '' : typeof x[k] === 'object' ? JSON.stringify(x[k]) : String(x[k]); });
      })) : [];
    });
  }

  // 펼친 CSV(csvtable.js)와 같은 모양으로 만든다. 정렬과 필터도 같은 코드가 붙인다.
  function graphTable(source, rows) {
    var box = document.createElement('div'), tools = document.createElement('div'), scroll = document.createElement('div'), table = document.createElement('table');
    box.className = 'csv-table'; tools.className = 'file-tools'; scroll.className = 'csv-scroll'; scroll.tabIndex = 0; table.className = 'csv-data';
    var total = rows.length - 1, shown = rows.slice(1, ROW_LIMIT + 1);
    if (total > shown.length) {
      var more = document.createElement('span');
      more.className = 'csv-more';
      more.textContent = rsT('csv.truncated', { total: total.toLocaleString(), shown: shown.length.toLocaleString() });
      tools.append(more);
    }
    if (source.url) {
      var link = document.createElement('a');
      link.href = source.url; link.download = source.name; link.textContent = rsT('file.downloadNamed', { name: source.name });
      tools.append(link);
    }
    var number = /^[+\-−]?(\d[\d,]*)?\.?\d+(e[+-]?\d+)?%?$/i;
    var right = rows[0].map(function (_, c) {
      var filled = shown.map(function (r) { return (r[c] || '').trim(); }).filter(Boolean);
      return filled.length > 0 && filled.every(function (v) { return number.test(v); });
    });
    var fill = function (tr, tag, r) {
      rows[0].forEach(function (_, c) {
        var cell = document.createElement(tag);
        cell.textContent = r[c] === undefined ? '' : r[c];
        if (right[c]) cell.style.textAlign = 'right';
        tr.append(cell);
      });
    };
    fill(table.createTHead().insertRow(), 'th', rows[0]);
    var tbody = table.createTBody();
    shown.forEach(function (r) { fill(tbody.insertRow(), 'td', r); });
    scroll.append(table);
    box.append(tools, scroll);
    return box;
  }

  document.querySelectorAll('.js-run[data-preview="graph"]').forEach(function (box) {
    var figure = box.closest('figure'), url = box.rsFile || $('.file-tools a', box).href;
    window.rsJson(url).then(function (spec) {
      var found = graphSources(spec, url);
      if (!found.list.length) return;
      var button = document.createElement('button'), panel = null;
      button.type = 'button'; button.className = 'graph-data-button'; button.textContent = rsT('data.view'); button.setAttribute('aria-expanded', 'false');
      var say = function (open) {
        button.setAttribute('aria-expanded', String(open));
        button.textContent = rsT(open ? 'data.hide' : 'data.view');
      };
      button.addEventListener('click', function () {
        if (panel) {
          panel.hidden = !panel.hidden;
          say(!panel.hidden);
          return;
        }
        var mine = panel = document.createElement('div');
        panel.className = 'graph-data';
        say(true);
        (figure && figure.rsMenu ? figure : box).append(panel);
        var note = function (text) {
          var p = document.createElement('p');
          p.className = 'graph-data-note'; p.setAttribute('role', 'status'); p.textContent = text;
          return p;
        };
        panel.append(note(rsT('data.loading')));
        Promise.all(found.list.map(function (s) { return graphRows(s).then(function (rows) { return rows.length ? graphTable(s, rows) : ''; }); })).then(function (tables) {
          tables = tables.filter(Boolean);
          mine.replaceChildren.apply(mine, tables.length ? tables : [note(rsT('data.empty'))]);
          if (tables.length && found.computed) mine.prepend(note(rsT('data.computed')));
          setupFilters();
          setupSort();
        }).catch(function (e) {
          console.error(e);
          mine.replaceChildren(note(rsT('data.failed')));
          panel = null;
          say(false);
          button.addEventListener('click', function () { mine.remove(); }, { once: true });
        });
      });
      if (figure && figure.rsMenu) addToMenu(figure, button, 0); else $('.file-tools', box).prepend(button);
    }).catch(function () { /* 그래프를 그리는 쪽이 오류를 알린다 */ });
  });

  // ------------------------------------------------------------ 오른쪽 목차: 지금 읽는 절 표시
  var tocLinks = Array.prototype.slice.call(document.querySelectorAll('.toc a'));
  if (tocLinks.length && 'IntersectionObserver' in window) {
    var heads = tocLinks.map(function (a) { return document.getElementById(decodeURIComponent(a.hash.slice(1))); }).filter(Boolean);
    var spy = new IntersectionObserver(function (entries) {
      var current = heads.filter(function (h) { return h.getBoundingClientRect().top < innerHeight * 0.35; }).pop() || heads[0];
      document.querySelectorAll('.toc a, .fab-toc a').forEach(function (a) { a.classList.toggle('active', decodeURIComponent(a.hash.slice(1)) === current.id); });
    }, { rootMargin: '0px 0px -60% 0px' });
    heads.forEach(function (h) { spy.observe(h); });
  }
})();
