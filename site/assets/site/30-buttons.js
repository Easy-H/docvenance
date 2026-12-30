(function () {
  var $ = window.rsUi.$;

  // ------------------------------------------------------------ 오른쪽 아래 버튼: 목차, 맨 위, 맨 아래
  var tocBtn = $('[data-fab-toc-btn]');
  var tocPanel = $('[data-fab-toc]');
  var pageToc = $('.toc');
  if (pageToc && pageToc.innerHTML.trim()) {
    tocPanel.innerHTML = pageToc.innerHTML;
    tocBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      tocPanel.hidden = !tocPanel.hidden;
      tocBtn.setAttribute('aria-expanded', String(!tocPanel.hidden));
    });
    tocPanel.addEventListener('click', function (e) {
      if (e.target.closest('a')) { tocPanel.hidden = true; tocBtn.setAttribute('aria-expanded', 'false'); }
    });
    document.addEventListener('click', function (e) {
      if (!tocPanel.hidden && !e.target.closest('.fab')) { tocPanel.hidden = true; tocBtn.setAttribute('aria-expanded', 'false'); }
    });
  } else {
    tocBtn.hidden = true;
  }

  // 좁은 화면: 버튼을 하나로 접어 두고 누르면 펼친다(넓은 화면에서는 CSS가 늘 펼쳐 둔다).
  var fab = $('[data-fab]');
  var menuBtn = $('[data-fab-menu]');
  function setFabOpen(open) {
    fab.classList.toggle('open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.title = rsT(open ? 'fab.close' : 'fab.open');
    menuBtn.setAttribute('aria-label', menuBtn.title);
    if (!open) { tocPanel.hidden = true; tocBtn.setAttribute('aria-expanded', 'false'); }
  }
  menuBtn.addEventListener('click', function () { setFabOpen(!fab.classList.contains('open')); });
  document.addEventListener('click', function (e) {
    // 목차에서 고르거나 제안하기를 열거나 바깥을 누르면 접는다. 맨 위·맨 아래는 이어서 누를 수 있게 둔다.
    if (fab.classList.contains('open') && (!e.target.closest('.fab') || e.target.closest('.fab-toc a, .fb-open'))) setFabOpen(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !fab.classList.contains('open')) return;
    if (fab.contains(document.activeElement)) menuBtn.focus();
    setFabOpen(false);
  });

  var topBtn = $('[data-fab-top]');
  var bottomBtn = $('[data-fab-bottom]');
  topBtn.addEventListener('click', function () { scrollTo({ top: 0 }); });
  bottomBtn.addEventListener('click', function () { scrollTo({ top: document.documentElement.scrollHeight }); });
  function updateScrollButtons() {
    var y = scrollY, max = document.documentElement.scrollHeight - innerHeight;
    topBtn.classList.toggle('dim', y < 40);
    bottomBtn.classList.toggle('dim', y > max - 40);
  }
  addEventListener('scroll', updateScrollButtons, { passive: true });
  addEventListener('resize', updateScrollButtons);
  updateScrollButtons();
})();
