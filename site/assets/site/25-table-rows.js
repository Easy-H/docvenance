(function () {
  var $ = window.rsUi.$;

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

  window.rsUi.rowValues = rowValues;
  window.rsUi.setupRows = setupRows;
})();
