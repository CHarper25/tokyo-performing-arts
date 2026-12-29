// Loaded by the small pages that each show, play, venue and so on has (show/ID/index.html, written by
// build/pages.py). Those pages do not name a version of the site's code themselves, so that they need not all
// be rewritten whenever the code changes. This asks for the current version first, then loads the code.
(function () {
  var show = function () { var w = document.getElementById('wait'); if (w) w.remove(); };
  var start = function (v) {
    var q = v ? '?v=' + v : '', css = document.createElement('link'), js = document.createElement('script');
    css.rel = 'stylesheet'; css.href = 'style.css' + q; css.onload = css.onerror = show; document.head.appendChild(css);
    js.src = 'app.js' + q; document.body.appendChild(js);
    setTimeout(show, 3000);
  };
  fetch('version.json', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (v) { start(v.app); }, function () { start(''); });
})();
