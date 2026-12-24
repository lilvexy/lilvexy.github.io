(function () {
  var group = document.querySelector('.filter');
  if (group) {
    group.hidden = false;
    group.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      group.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
      document.querySelectorAll('.casebook li').forEach(function (li) {
        li.hidden = b.dataset.kind !== '' && li.dataset.kind !== b.dataset.kind;
      });
    });
  }
  var q = document.getElementById('q');
  if (q) {
    q.closest('.search').hidden = false;
    q.addEventListener('input', function () {
      var words = q.value.toLowerCase().split(/\s+/).filter(Boolean), shown = 0;
      document.querySelectorAll('.posts li').forEach(function (li) {
        var text = li.textContent.toLowerCase();
        li.hidden = !words.every(function (w) { return text.indexOf(w) > -1; });
        if (!li.hidden) shown++;
      });
      document.getElementById('none').hidden = shown > 0;
    });
  }
})();
