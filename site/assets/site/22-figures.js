(function () {
  var $ = window.rsUi.$;

  // ------------------------------------------------------------ CSV 표 필터
  // 빈칸으로 나눈 낱말이 모두 든 행만 보인다. 정렬은 본문 표와 같은 코드가 한다.
  function setupFilters() { document.querySelectorAll('.csv-table').forEach(function (box) {
    if (box.dataset.ready) return;
    box.dataset.ready = '1';
    var tools = $('.file-tools', box), table = $('.csv-data', box);
    if (!tools || !table) return;
    var cut = $('.csv-more', tools); // 행이 많아 앞부분만 넣은 표
    var rows = Array.prototype.slice.call(table.tBodies[0].rows);
    var texts = rows.map(function (r) { return Array.prototype.map.call(r.cells, function (c) { return c.textContent; }).join('\n').toLowerCase(); });
    var input = document.createElement('input');
    input.type = 'search'; input.placeholder = rsT('csv.filter'); input.setAttribute('aria-label', input.placeholder);
    var count = document.createElement('span');
    count.setAttribute('role', 'status');
    var apply = function () {
      var words = input.value.toLowerCase().split(/\s+/).filter(Boolean), n = 0;
      rows.forEach(function (r, i) {
        r.hidden = !words.every(function (w) { return texts[i].indexOf(w) >= 0; });
        if (!r.hidden) n++;
      });
      count.textContent = (words.length ? n.toLocaleString() + ' / ' : '') + rsT('csv.rows', { n: rows.length.toLocaleString() })
        + (cut && words.length ? ' ' + rsT('csv.searchedFirst', { n: rows.length.toLocaleString() }) : '');
    };
    input.addEventListener('input', apply);
    tools.prepend(input, count);
    apply();
  }); }
  setupFilters();

  // ------------------------------------------------------------ 그림의 메뉴
  // 펼친 파일에 딸린 것(데이터 보기, 열 설명, 인용, 내려받기, 데이터 수정일)을 설명 옆의 「⋯」 하나에 모은다.
  // 「⋯」는 그림에 마우스를 올리거나 키보드로 옮겨 갔을 때만 보이고(마우스가 없는 화면에서는 늘 보인다), 인쇄하지 않는다.
  // 본문의 HTML을 바꾸면 보관하는 문서마다 새 판이 생기므로 여기서 옮긴다. 스크립트가 없으면 빌더가 넣은 자리에 그대로 보인다.
  var openMenu = null;
  function closeMenu(refocus) {
    if (!openMenu) return;
    openMenu.list.hidden = true;
    openMenu.more.setAttribute('aria-expanded', 'false');
    if (refocus) openMenu.more.focus();
    openMenu = null;
  }
  document.addEventListener('click', function (e) { if (openMenu && !openMenu.root.contains(e.target)) closeMenu(); });
  document.addEventListener('focusin', function (e) { if (openMenu && !openMenu.root.contains(e.target)) closeMenu(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && openMenu) closeMenu(true); });

  function newMenu(caption) {
    var root = document.createElement('span'), more = document.createElement('button'), list = document.createElement('span'), number = $('.cap-n', caption);
    root.className = 'fig-menu'; more.className = 'fig-more'; list.className = 'fig-list'; list.hidden = true;
    more.type = 'button'; more.textContent = '⋯'; more.title = rsT('menu.more');
    more.setAttribute('aria-label', rsT('menu.moreFor', { name: number ? number.textContent.replace(/:$/, '') : caption.textContent.trim() }));
    more.setAttribute('aria-expanded', 'false');
    var menu = { root: root, more: more, list: list };
    more.addEventListener('click', function () {
      if (openMenu === menu) return closeMenu();
      closeMenu();
      openMenu = menu;
      list.hidden = false; list.style.left = '';
      more.setAttribute('aria-expanded', 'true');
      var over = list.getBoundingClientRect().right + 8 - document.documentElement.clientWidth;
      if (over > 0) list.style.left = -over + 'px'; // 좁은 화면에서 오른쪽으로 넘치지 않게
    });
    // 누른 것이 창을 열기 전에 닫아야, 그 창을 닫았을 때 「⋯」로 돌아온다.
    list.addEventListener('click', function (e) { if (e.target.closest('button, a')) closeMenu(true); }, true);
    root.append(more, list);
    caption.append(root);
    return menu;
  }
  /** 메뉴에 넣는다. 없으면 만든다. rank가 작은 것이 위에 온다: 0 데이터 보기, 1 열 설명, 2 인용, 3 내려받기, 4 데이터 수정일 */
  function addToMenu(figure, node, rank) {
    var menu = figure.rsMenu = figure.rsMenu || newMenu($('figcaption', figure));
    node.rsRank = rank;
    menu.list.insertBefore(node, Array.prototype.filter.call(menu.list.children, function (x) { return x.rsRank > rank; })[0] || null);
  }
  function setupMenus() { document.querySelectorAll('.markdown figure').forEach(function (figure) {
    var tools = $('.file-tools', figure), caption = $('figcaption', figure);
    if (figure.rsMenu || !tools || !caption) return;
    var run = $('.js-run', figure), link = $('.file-tools > a', figure), date = $('.data-date', tools);
    if (run && link) run.rsFile = link.href;
    if (link) addToMenu(figure, link, 3);
    if (date) addToMenu(figure, date, 4);
    figure.querySelectorAll('.data-dict').forEach(function (dict) {
      var button = document.createElement('button');
      button.type = 'button'; button.textContent = $('summary', dict).textContent;
      button.setAttribute('aria-expanded', String(dict.open));
      dict.addEventListener('toggle', function () { button.setAttribute('aria-expanded', String(dict.open)); });
      button.addEventListener('click', function () {
        dict.open = !dict.open;
        if (dict.open) dict.scrollIntoView({ block: 'nearest' });
      });
      addToMenu(figure, button, 1);
      if (run) figure.append(dict); // 펼쳐도 설명이 그림에서 떨어지지 않게 설명 아래에 둔다
    });
    figure.classList.add('has-menu');
  }); }
  setupMenus();

  window.rsUi.setupFilters = setupFilters;
  window.rsUi.addToMenu = addToMenu;
  window.rsUi.setupMenus = setupMenus;
})();
