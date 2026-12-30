(function () {
  var $ = window.rsUi.$;

  // ------------------------------------------------------------ 모달(인용, 제안하기)
  // 닫기 버튼, 바깥 누르기, Esc로 닫는다. 닫을 때도 사라지는 움직임을 보여 준 뒤 닫는다.
  function modal(dialog, closeBtn) {
    var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var timer = 0;
    function close() {
      if (!dialog.open) return;
      dialog.classList.remove('shown');
      if (reduced) { dialog.close(); return; }
      dialog.classList.add('closing');
      clearTimeout(timer);
      timer = setTimeout(function () { dialog.close(); dialog.classList.remove('closing'); }, 220);
    }
    closeBtn.addEventListener('click', close);
    // 안에서 글을 끌어 고르다 바깥에서 손을 떼도 닫히지 않게, 바깥에서 누르기 시작했을 때만 닫는다.
    var outside = false;
    dialog.addEventListener('pointerdown', function (e) { outside = e.target === dialog; });
    dialog.addEventListener('click', function (e) { if (e.target === dialog && outside) close(); });
    dialog.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
    return {
      open: function () {
        if (dialog.open) return;
        dialog.classList.remove('closing');
        dialog.showModal();
        requestAnimationFrame(function () { dialog.classList.add('shown'); });
      },
      close: close,
    };
  }

  // ------------------------------------------------------------ 인용 정보
  // 정정과 철회를 모은 페이지에는 인용과 인쇄 버튼이 없다.
  if ($('[data-cite]')) $('[data-cite]').addEventListener('click', modal($('#cite'), $('#cite [data-close]')).open);
  if ($('[data-print]')) $('[data-print]').addEventListener('click', function () { window.print(); });
  function setupCopy(root) { root.querySelectorAll('[data-copy]').forEach(function (button) {
    button.addEventListener('click', function () {
      var source = button.nextElementSibling;
      var done = function (label) {
        button.textContent = label;
        setTimeout(function () { button.textContent = rsT('action.copy'); }, 1500);
      };
      // 클립보드를 쓸 수 없으면 직접 복사할 수 있게 글을 선택해 준다.
      var select = function () { getSelection().selectAllChildren(source); done(rsT('action.selected')); };
      if (!navigator.clipboard) return select();
      navigator.clipboard.writeText(source.textContent).then(function () { done(rsT('action.copied')); }, select);
    });
  }); }
  setupCopy(document);

  window.rsUi.modal = modal;
  window.rsUi.setupCopy = setupCopy;
})();
