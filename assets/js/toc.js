(function () {
  var toc = document.querySelector('.toc'), heads = document.querySelectorAll('.prose h2[id]');
  if (toc && heads.length > 2) {
    var ol = toc.querySelector('ol');
    heads.forEach(function (h) {
      var li = document.createElement('li'), a = document.createElement('a');
      a.href = '#' + h.id; a.textContent = h.textContent; li.appendChild(a); ol.appendChild(li);
    });
    toc.hidden = false;
  }
  document.querySelectorAll('.prose table').forEach(function (t) {
    var w = document.createElement('div'); w.className = 'scroll'; w.tabIndex = 0;
    t.parentNode.insertBefore(w, t); w.appendChild(t);
  });
  document.querySelectorAll('.prose img').forEach(function (i) {
    i.loading = 'lazy';
    var a = document.createElement('a'); a.href = i.src; a.title = 'Open full size';
    i.parentNode.insertBefore(a, i); a.appendChild(i);
  });
})();
