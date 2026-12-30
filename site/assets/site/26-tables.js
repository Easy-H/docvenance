  // ------------------------------------------------------------ 표의 행
  // 행의 주소는 #<표 이름>-row-<기본 키의 값들>이다. 정렬하거나 행이 늘어도 같은 행을 가리키게, 행 번호는 쓰지 않는다.
  // 값 사이는 -로 잇고, 값 안의 -는 ~1, ~는 ~0으로 적어 다른 행과 주소가 겹치지 않게 한다.
  function rowValues(table, row) {
    return table.closest('.csv-scroll').dataset.key.split(',').map(function (i) { return row.cells[i].textContent.trim(); });
  }
  function rowHash(id, values) {
    return '#' + id + '-row-' + values.map(function (v) {
      return v.replace(/~/g, '~0').replace(/-/g, '~1').replace(/[^\w.~\u0080-\uffff]/g, function (c) { return '%' + ('0' + c.charCodeAt(0).toString(16).toUpperCase()).slice(-2); });
    }).join('-');
  }
  function setupRows(figure, called, cite) {
    var table = $('.csv-scroll[data-key] > .csv-data', figure);
    if (!table) return;
    // 탭으로는 표마다 단추 하나에만 멈추고, 위아래 화살표로 행을 옮긴다.
    Array.prototype.forEach.call(table.tBodies[0].rows, function (row, i) {
      var button = document.createElement('button'), values = rowValues(table, row), name = values.join(', ');
      button.type = 'button'; button.className = 'row-cite'; button.tabIndex = i ? -1 : 0;
      button.title = rsT('row.cite'); button.setAttribute('aria-label', rsT('row.citeOf', { name: called, row: name })); button.setAttribute('aria-haspopup', 'dialog');
      button.addEventListener('click', function () { cite({ hash: rowHash(figure.id, values), name: name }); });
      row.cells[0].prepend(button);
    });
    table.addEventListener('keydown', function (e) {
      var step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (!step || !e.target.matches('.row-cite')) return;
      e.preventDefault();
      var all = Array.prototype.filter.call(table.querySelectorAll('.row-cite'), function (b) { return b.offsetParent; }), next = all[all.indexOf(e.target) + step];
      if (!next) return;
      e.target.tabIndex = -1; next.tabIndex = 0; next.focus();
    });
  }
  // 주소가 가리키는 행으로 간다. 없으면 다른 행으로 가지 않고 까닭을 알린다. top은 위에 붙은 막대의 높이다.
  function showRow(top) {
    document.querySelectorAll('.row-now').forEach(function (x) { x.classList.remove('row-now'); });
    document.querySelectorAll('.row-missing').forEach(function (x) { x.remove(); });
    var hash = location.hash.slice(1);
    try { hash = decodeURIComponent(hash); } catch (e) { /* 그대로 */ }
    if (hash.indexOf('-row-') < 0 || document.getElementById(hash)) return;
    var figure = Array.prototype.filter.call(document.querySelectorAll('article.markdown figure[id]'), function (f) { return hash.indexOf(f.id + '-row-') === 0; })
      .sort(function (a, b) { return b.id.length - a.id.length; })[0];
    var values = hash.slice(figure ? figure.id.length + 5 : hash.indexOf('-row-') + 5).split('-').map(function (v) { return v.replace(/~1/g, '-').replace(/~0/g, '~'); });
    var table = figure && $('.csv-scroll[data-key] > .csv-data', figure);
    var row = table && Array.prototype.filter.call(table.tBodies[0].rows, function (r) { return rowValues(table, r).join('\0') === values.join('\0'); })[0];
    if (row) {
      row.classList.add('row-now');
      row.scrollIntoView({ block: 'center', inline: 'nearest' });
      return;
    }
    var p = document.createElement('p');
    p.className = 'row-missing'; p.setAttribute('role', 'alert');
    p.textContent = rsT('row.notFound', { row: values.join(', ') }) + ' ' + rsT(!figure ? 'row.noTable'
      : !table ? 'row.noKey' : $('.csv-more', figure) ? 'row.hidden' : 'row.notInEdition');
    if (figure) figure.before(p); else { var meta = $('.page-meta'); if (!meta) return; meta.after(p); }
    p.style.scrollMarginTop = (top || 0) + 'px';
    p.scrollIntoView({ block: 'start' });
  }
  addEventListener('hashchange', function () { showRow(); });
  showRow();
  if (document.readyState !== 'complete') addEventListener('load', function () { setTimeout(showRow); });

  // ------------------------------------------------------------ 데이터에서 바뀐 값
  // 정식 판에서 데이터 수정일을 누르면 앞 판에서 어느 값이 바뀌었는지 보인다. 기록(_data/)이 없거나 불러오지 못하면 링크대로 GitHub으로 간다.
  (function () {
    var view = null;
    var make = function (tag, cls, text) { var el = document.createElement(tag); if (cls) el.className = cls; if (text) el.textContent = text; return el; };
    function build() {
      var dialog = make('dialog', 'fb changes'), head = make('div', 'fb-head'), title = make('strong', '', rsT('diff.title')), close = $('#cite [data-close]').cloneNode(true), list = make('div');
      dialog.id = 'changes'; title.id = 'changes-title';
      dialog.setAttribute('aria-labelledby', title.id);
      head.append(title, close);
      dialog.append(head, list);
      body.append(dialog);
      return { list: list, modal: modal(dialog, close) };
    }
    function grid(names, rows, cls) {
      var wrap = make('div', 'changes-table'), table = make('table', cls), top = table.createTHead().insertRow(), tbody = table.createTBody();
      wrap.tabIndex = 0;
      names.forEach(function (n) { top.append(make('th', '', n)); });
      rows.forEach(function (r) { var tr = tbody.insertRow(); r.forEach(function (v) { var td = tr.insertCell(); td.append(v); }); });
      wrap.append(table);
      return wrap;
    }
    var count = function (n) { return n.toLocaleString(); };
    function section(v) {
      var box = make('section'), h = make('h3'), link = make('a', '', v.date.slice(0, 10)), c = v.counts, col = v.columns, said = [];
      link.href = 'https://github.com/' + REPO + '/commit/' + v.sha; link.target = '_blank'; link.rel = 'noopener';
      h.append(link, ' ' + v.title);
      if (c.changed) said.push(rsT('diff.summary', { cells: count(c.changed), rows: count(c.rows) }));
      if (c.added) said.push(rsT('diff.rowsAdded', { n: count(c.added) }));
      if (c.removed) said.push(rsT('diff.rowsRemoved', { n: count(c.removed) }));
      if (col.added.length) said.push(rsT('diff.columnsAdded', { columns: col.added.join(', ') }));
      if (col.removed.length) said.push(rsT('diff.columnsRemoved', { columns: col.removed.join(', ') }));
      col.renamed.forEach(function (r) { said.push(rsT('diff.columnRenamed', { before: r[0], after: r[1] })); });
      box.append(h, make('p', '', said.join(' · ') || rsT('diff.valuesSame')));
      var how = [];
      if (v.key.length) how.push(rsT('diff.comparedBy', { columns: v.key.join(', ') }) + (v.declared ? '' : rsT('diff.autoColumns')));
      if (v.note) how.push(v.note);
      if (how.length) box.append(make('p', 'changes-note', how.join(' · ')));
      var part = function (total, shown, name, table) {
        if (!total) return;
        if (name) box.append(make('h4', '', name));
        box.append(table);
        if (total > shown) box.append(make('p', 'changes-note', rsT('diff.truncated', { total: count(total), shown: count(shown) })));
      };
      part(c.changed, v.changed.length, '', grid(v.key.concat(rsT('diff.column'), rsT('diff.before'), rsT('diff.after')), v.changed.map(function (x) {
        return x[0].concat(x[1], make('del', '', x[2] || rsT('diff.empty')), make('ins', '', x[3] || rsT('diff.empty')));
      })));
      part(c.added, v.added.length, rsT('diff.addedRows'), grid(v.names, v.added, 'added'));
      part(c.removed, v.removed.length, rsT('diff.removedRows'), grid(v.oldNames, v.removed, 'removed'));
      return box;
    }
    document.querySelectorAll('.data-date a[data-changes]').forEach(function (link) {
      link.setAttribute('aria-haspopup', 'dialog');
      link.addEventListener('click', function (e) {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        Promise.all(link.dataset.changes.split(' ').map(function (u) { return window.rsJson(new URL(ROOT + u, location.href).href); })).then(function (files) {
          view = view || build();
          view.list.replaceChildren();
          files.forEach(function (f) {
            view.list.append(make('h2', '', f.file));
            f.versions.forEach(function (v) { view.list.append(section(v)); });
            if (f.more) view.list.append(make('p', 'changes-note', rsT('diff.earlier')));
          });
          var more = make('a', '', rsT('diff.githubHistory'));
          more.href = link.href; more.target = '_blank'; more.rel = 'noopener';
          view.list.append(more);
          view.modal.open();
        }).catch(function (e) { console.error(e); location.href = link.href; });
      });
    });
  })();

  // ------------------------------------------------------------ 표 정렬
  // 본문 표의 머리글을 누르면 오름차순 → 내림차순 → 원래 순서로 바뀐다.
  // 열의 값이 모두 숫자로 시작하면(예: 0.193, −0.267, 9.65(안현민), 17\~30) 숫자로, 아니면 한국어 순서로 정렬한다.
  var NUM = /^[+\-−]?\d[\d,]*(\.\d+)?/;
  var cellNumber = function (text) {
    var m = text.trim().match(NUM);
    return m ? parseFloat(m[0].replace('−', '-').replace(/,/g, '')) : null;
  };
  function setupSort() { document.querySelectorAll('.markdown table').forEach(function (table) {
    if (table.dataset.ready) return;
    table.dataset.ready = '1';
    if (table.closest('.nb')) return; // 칸을 합친 표가 많다
    var tbody = table.tBodies[0];
    var heads = table.tHead ? table.tHead.rows[0].cells : [];
    if (!tbody || tbody.rows.length < 2 || !heads.length) return;
    var original = Array.prototype.slice.call(tbody.rows);
    var state = { col: -1, dir: 0 };
    Array.prototype.forEach.call(heads, function (th, col) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'sort-button';
      while (th.firstChild) button.appendChild(th.firstChild);
      th.appendChild(button);
      // 각주 링크는 버튼 밖에 둔다(누르면 정렬되지 않고 각주로 가게).
      button.querySelectorAll('.footnote-ref').forEach(function (ref) { th.appendChild(ref); });
      th.setAttribute('aria-sort', 'none');
      button.addEventListener('click', function () {
        state.dir = state.col === col ? (state.dir + 1) % 3 : 1;
        state.col = col;
        Array.prototype.forEach.call(heads, function (h, i) {
          h.setAttribute('aria-sort', i === col && state.dir ? (state.dir === 1 ? 'ascending' : 'descending') : 'none');
        });
        var rows = original.slice();
        if (state.dir) {
          var text = function (row) {
            if (!row.cells[col]) return '';
            var cell = row.cells[col].cloneNode(true);
            cell.querySelectorAll('.footnote-ref').forEach(function (ref) { ref.remove(); }); // 각주 번호는 값이 아니다
            return cell.textContent.trim();
          };
          var numeric = rows.every(function (row) { return text(row) === '' || cellNumber(text(row)) !== null; });
          var sign = state.dir === 1 ? 1 : -1;
          rows.sort(function (a, b) {
            var x = text(a), y = text(b);
            // 빈 칸은 방향과 관계없이 맨 뒤에 둔다.
            if (x === '' || y === '') return (x === '') - (y === '');
            var d = numeric ? cellNumber(x) - cellNumber(y) : x.localeCompare(y, document.documentElement.lang, { numeric: true });
            return d * sign || original.indexOf(a) - original.indexOf(b);
          });
        }
        rows.forEach(function (row) { tbody.appendChild(row); });
      });
    });
  }); }
  setupSort();
