/* Hanzi írásjáték – kliens logika (magyar UI) */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var TOL = 225, N_SAMPLE = 8;
  var INDEX = {}, PROGRESS = {}, SETTINGS = {};
  var cur = null, strokeIdx = 0, hintStep = 0, drawn = [];

  // 永 beágyazott demó (8 alapvonás) – forrás: hanzi-writer-data
  var YONG = {
    s: [
      "M 440 788 Q 497 731 535 718 Q 553 717 562 732 Q 569 748 564 767 Q 546 815 477 828 Q 438 841 421 834 Q 414 831 418 817 Q 421 804 440 788 Z",
      "M 532 448 Q 532 547 546 570 Q 559 589 546 601 Q 524 620 486 636 Q 462 645 413 615 Q 371 599 306 589 Q 290 588 299 578 Q 309 568 324 562 Q 343 558 370 565 Q 406 575 441 587 Q 460 594 467 584 Q 473 566 475 538 Q 482 271 470 110 Q 469 80 459 67 Q 453 61 369 82 Q 342 95 344 79 Q 411 27 450 -13 Q 463 -32 480 -38 Q 490 -42 499 -32 Q 541 16 540 77 Q 533 207 532 403 L 532 448 Z",
      "M 117 401 Q 104 401 102 392 Q 101 385 117 377 Q 163 352 192 363 Q 309 397 320 395 Q 333 392 323 365 Q 280 256 240 205 Q 200 147 126 86 Q 111 73 122 71 Q 132 70 153 80 Q 220 114 275 172 Q 327 224 394 362 Q 404 384 416 397 Q 431 409 422 419 Q 412 432 374 445 Q 353 455 305 434 Q 215 412 117 401 Z",
      "M 567 407 Q 639 452 745 526 Q 767 542 793 552 Q 817 562 806 582 Q 793 601 765 618 Q 740 634 725 632 Q 712 631 715 616 Q 719 582 641 505 Q 601 465 556 420 C 535 399 542 391 567 407 Z",
      "M 556 420 Q 543 436 532 448 C 512 470 515 427 532 403 Q 737 114 799 116 Q 871 126 933 135 Q 960 138 960 145 Q 961 152 930 165 Q 777 217 733 253 Q 678 296 567 407 L 556 420 Z"
    ],
    m: [[[428, 824], [503, 781], [533, 756], [539, 741]],
        [[309, 579], [358, 580], [462, 613], [482, 608], [508, 581], [505, 121], [500, 59], [478, 24], [355, 78]],
        [[110, 391], [149, 384], [198, 387], [322, 418], [339, 417], [367, 402], [345, 333], [273, 208], [201, 129], [125, 78]],
        [[725, 621], [743, 596], [749, 578], [743, 570], [656, 489], [569, 421], [569, 415]],
        [[532, 441], [551, 399], [568, 378], [678, 259], [750, 194], [801, 163], [954, 145]]]
  };

  // ---- y-fordítás ------------------------------------------------------
  // A hanzi-writer-data koordinátái bal alsó origósak, y felfelé nő
  // (pl. 中 4. vonása: [449,823] -> [499,-10], vagyis fentről lefelé),
  // míg a mi SVG-nk (viewBox "0 0 1024 1024") y-lefelé. A hanzi-writer is
  // explicit tükrözéssel rajzol: translate(x, height-y) scale(s, -s).
  // Ezért minden karakteradatot betöltéskor normalizálunk + illesztünk:
  //   * mediánok: számszerű y-fordítás + skála + középzárás (getChar/fitChar)
  //   * kontúr (s) path-ok: ugyanez a transzformáció a <path> elemen (data.t)
  // Az adatfájlokhoz (strokes-*.js) nem nyúlunk.
  //
  // 2. javítás – karakterenkénti határolódoboz-illesztés:
  // a nyers adat SOK karakternél kilóg a [0,1024] dobozból (mérés: 665-ből 525
  // karakternek van koordinátája 0 alatt vagy 1024 fölött; legdurvább: 拿, y=-100),
  // ráadásul nincs skálázás, így egyes karakterek a keret széléről lelógnak.
  // Ezért minden karaktert a saját bbox-ához igazítunk: y-fordítás (y' = 1024 - y)
  // + arányos skálázás + középre zárás, úgy, hogy a geometrián kívül még a
  // vonalvastagság/nyíl (EDGE px) és a PAD (~5%) belső margó is elférjen.
  // Ugyanezt a transzformációt kapja MINDEN medián is (getChar), így a checkStroke
  // ujjpontjai és a mediánok egy térben maradnak.
  var PAD = 51;      // ~5% belső margó (1024 * 0.05)
  var EDGE = 34;     // fél vonalvastagság (62/2) + a hint nyíl sugara
  var NORM = {};
  function pathNums(dstr) {
    var a = dstr.match(/-?\d+(?:\.\d+)?/g) || [], out = [];
    for (var i = 0; i < a.length; i++) out.push(parseFloat(a[i]));
    return out;
  }
  // nyers (y-up) adat -> illesztett (y-down, [PAD, 1024-PAD] belüli) adat
  function fitChar(d) {
    if (!d || !d.m) return null;
    var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    var i, j, p, v;
    for (i = 0; i < d.m.length; i++) {
      for (j = 0; j < d.m[i].length; j++) {
        p = d.m[i][j];
        if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0];
        if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1];
      }
    }
    for (i = 0; i < (d.s || []).length; i++) {
      v = pathNums(d.s[i]);
      for (j = 0; j + 1 < v.length; j += 2) {
        if (v[j] < x0) x0 = v[j]; if (v[j] > x1) x1 = v[j];
        if (v[j + 1] < y0) y0 = v[j + 1]; if (v[j + 1] > y1) y1 = v[j + 1];
      }
    }
    if (!(x1 > x0)) { x0 = 0; x1 = 1024; }
    if (!(y1 > y0)) { y0 = 0; y1 = 1024; }
    var inner = 1024 - 2 * PAD;                       // használható oldalhossz
    var k = Math.min((inner - 2 * EDGE) / (x1 - x0),
                     (inner - 2 * EDGE) / (y1 - y0)); // arányos skála (kétfelé)
    if (!(k > 0)) k = 1;
    var tx = 512 - k * (x0 + x1) / 2;                 // vízszintesen középre
    var ty = 512 + k * (y0 + y1) / 2;                 // y-fordítás + középre
    var m = [];
    for (i = 0; i < d.m.length; i++) {
      var st = [];
      for (j = 0; j < d.m[i].length; j++) {
        p = d.m[i][j];
        st.push([k * p[0] + tx, ty - k * p[1]]);      // y' = ty - k*y  (y-down)
      }
      m.push(st);
    }
    return { s: d.s, m: m, k: k, tx: tx, ty: ty,
             t: 'matrix(' + k + ' 0 0 ' + (-k) + ' ' + tx + ' ' + ty + ')' };
  }
  // régi név, a y-fordítást is beleértve (a y-flip a matrix d eleme: -k)
  function flipChar(d) { return fitChar(d); }
  function getChar(ch) {
    if (!ch) return null;
    if (!Object.prototype.hasOwnProperty.call(NORM, ch)) {
      NORM[ch] = fitChar(window.STROKES && window.STROKES[ch]);
    }
    return NORM[ch];
  }
  // beágyazott demó ugyanebből az adatból, ugyanígy illesztve
  var YONG_F = fitChar(YONG);

  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function loadState() {
    try { PROGRESS = JSON.parse(localStorage.getItem('hanzi_progress') || '{}'); } catch (e) { PROGRESS = {}; }
    try { SETTINGS = JSON.parse(localStorage.getItem('hanzi_settings') || '{}'); } catch (e) { SETTINGS = {}; }
    if (SETTINGS.style !== 'rounded') SETTINGS.style = 'kai';
    if (SETTINGS.grid === undefined) SETTINGS.grid = true;
    if (SETTINGS.order !== 'seq') SETTINGS.order = 'rand';
    if (SETTINGS.level === undefined) SETTINGS.level = '';
  }
  function saveState() {
    localStorage.setItem('hanzi_progress', JSON.stringify(PROGRESS));
    localStorage.setItem('hanzi_settings', JSON.stringify(SETTINGS));
  }

  // ---- index: karakter -> {p, m, l} ----
  function buildIndex() {
    (window.HSK || []).forEach(function (e) {
      if (!e || !e.h) return;
      for (var i = 0; i < e.h.length; i++) {
        var ch = e.h[i];
        if (!/[\u3400-\u4dbf\u4e00-\u9fff]/.test(ch)) continue;
        var cur = INDEX[ch];
        if (!cur) { INDEX[ch] = { p: e.p, m: e.m, l: e.l }; continue; }
        // egyszerűsített: a rövidebb (1 karakteres) szavak jelentése a pontosabb
        if (e.h.length === 1) { cur.p = e.p; cur.m = e.m; }
        if (+e.l < +cur.l) cur.l = e.l;
      }
    });
  }

  function pool() {
    var keys = Object.keys(window.STROKES || {}).filter(function (ch) { return !!INDEX[ch]; });
    if (SETTINGS.level !== '') {
      keys = keys.filter(function (ch) { return String(INDEX[ch].l) === String(SETTINGS.level); });
    }
    if ($('#onlyNew').checked) {
      var t = today();
      keys = keys.filter(function (ch) { return PROGRESS[ch] !== t; });
    }
    return keys;
  }

  // ---- rajzolás ----
  function svgEl(tag, attrs) {
    var el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (var k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  }
  function medianPath(med) {
    return 'M ' + med.map(function (p) { return p[0] + ' ' + p[1]; }).join(' L ');
  }
  function strokeStyleClass() { return SETTINGS.style === 'rounded' ? 'rounded' : 'kai'; }

  function paintGrid() {
    var g = $('#grid');
    g.innerHTML = '';
    if (!SETTINGS.grid) return;
    g.appendChild(svgEl('rect', { x: 4, y: 4, width: 1016, height: 1016, fill: 'none', stroke: '#d9b8bf', 'stroke-width': 6 }));
    g.appendChild(svgEl('line', { x1: 512, y1: 4, x2: 512, y2: 1020, stroke: '#d9b8bf', 'stroke-width': 5, 'stroke-dasharray': '26 20' }));
    g.appendChild(svgEl('line', { x1: 4, y1: 512, x2: 1020, y2: 512, stroke: '#d9b8bf', 'stroke-width': 5, 'stroke-dasharray': '26 20' }));
  }

  function drawStrokeInto(group, data, idx, mode) {
    var el;
    if (SETTINGS.style === 'rounded' || mode === 'guide') {
      el = svgEl('path', {
        d: medianPath(data.m[idx]), fill: 'none',
        stroke: mode === 'guide' ? '#e8d9dc' : '#221111',
        'stroke-width': mode === 'guide' ? 46 : 62,
        'stroke-linecap': 'round', 'stroke-linejoin': 'round'
      });
    } else {
      el = svgEl('path', {
        d: data.s[idx], fill: mode === 'guide' ? '#e8d9dc' : '#221111',
        transform: data.t
      });
    }
    group.appendChild(el);
    return el;
  }

  function loadChar(ch) {
    cur = ch; strokeIdx = 0; hintStep = 0; drawn = [];
    var data = getChar(ch);
    if (!data) return;
    $('#target').textContent = ch;
    $('#done').hidden = true;
    $('#status').textContent = 'Húzd az ujjaddal a következő vonalat! (' + data.m.length + ' vonás)';
    $('#status').className = '';
    $('#ghost').innerHTML = '';
    $('#ink').innerHTML = '';
    $('#fx').innerHTML = '';
    for (var i = 0; i < data.m.length; i++) drawStrokeInto($('#ghost'), data, i, 'guide');
    paintGrid();
    $('#progress').textContent = 'Haladásod: ' + Object.keys(PROGRESS).length + ' karakter gyakorolva.';
  }

  function pick() {
    var keys = pool();
    if (!keys.length) {
      $('#status').textContent = 'Nincs a szűrőknek megfelelő karakter – vegyél vissza a szűrésből.';
      return;
    }
    var pickMode = document.querySelector('input[name=order]:checked').value;
    var ch = pickMode === 'seq' ? keys[0] : keys[Math.floor(Math.random() * keys.length)];
    loadChar(ch);
  }

  // ---- vonal-ellenőrzés ----
  function checkStroke(pts, med) {
    if (pts.length < 4) return 'Túl rövid vonal – húzd végig!';
    var d = function (a, b) { var dx = a[0] - b[0], dy = a[1] - b[1]; return Math.sqrt(dx * dx + dy * dy); };
    if (d(pts[0], med[0]) > TOL) return 'Nem ott kezdődik, ahol kell – nézd meg a piros jelzést!';
    if (d(pts[pts.length - 1], med[med.length - 1]) > TOL) return 'Nem ott végződik, ahol kell!';
    // irány: a medián mentén haladjunk előre
    // (1) rácsapódási arány – ugrások kiszűrése; (2) átlagos haladás a medián
    // index mentén, mert az (1) önmagában a rövid vonalaknál a visszafelé
    // rajzolást is elfogadná.
    var ok = 0;
    for (var i = 1; i < pts.length; i++) {
      var pi = nearestIdx(pts[i - 1], med), qi = nearestIdx(pts[i], med);
      if (qi >= pi - 1) ok++;
    }
    if (ok / (pts.length - 1) < 0.7) return 'Fordítva húztad – figyeld a nyíl irányát!';
    // Irányteszt: a pontok első és utolsó harmadának átlagos medián-indexe.
    // (A régi iN<i0 + back>fwd teszt zajos, rövid vonalnál – pl. a 永 pontja –
    //  hamisan utasította a JÓL húzott vonalat; az átlag robusztusabb.)
    var h = Math.max(2, Math.floor(pts.length / 3)), a = 0, b = 0;
    for (var q = 0; q < h; q++) {
      a += nearestIdx(pts[q], med);
      b += nearestIdx(pts[pts.length - 1 - q], med);
    }
    if (b / h < a / h - 0.25) return 'Fordítva húztad – figyeld a nyíl irányát!';
    return null;
  }
  function nearestIdx(p, med) {
    var best = 0, bd = Infinity;
    for (var i = 0; i < med.length; i++) {
      var dx = p[0] - med[i][0], dy = p[1] - med[i][1], dd = dx * dx + dy * dy;
      if (dd < bd) { bd = dd; best = i; }
    }
    return best;
  }

  // ---- ujjal rajzolás ----
  var pts = [], drawing = false;
  function toSvg(e) {
    var r = $('#board').getBoundingClientRect();
    return [ (e.clientX - r.left) / r.width * 1024, (e.clientY - r.top) / r.height * 1024 ];
  }
  function boardEvents() {
    var b = $('#board');
    b.addEventListener('pointerdown', function (e) {
      e.preventDefault(); drawing = true; pts = [toSvg(e)];
      $('#live').setAttribute('d', ''); $('#fx').innerHTML = '';
    });
    b.addEventListener('pointermove', function (e) {
      if (!drawing) return;
      pts.push(toSvg(e));
      $('#live').setAttribute('d', 'M ' + pts.map(function (p) { return p[0] + ' ' + p[1]; }).join(' L '));
    });
    b.addEventListener('pointerup', function () {
      if (!drawing) return;
      drawing = false;
      $('#live').setAttribute('d', '');
      finishStroke();
    });
    b.addEventListener('pointercancel', function () { drawing = false; $('#live').setAttribute('d', ''); });
  }

  function finishStroke() {
    var data = getChar(cur);
    if (!data) return;
    var err = checkStroke(pts, data.m[strokeIdx]);
    pts = [];
    if (err) {
      if (navigator.vibrate) navigator.vibrate(60);
      var s = $('#status');
      s.textContent = err; s.className = 'err';
      void s.offsetWidth; s.className = 'err';
      return;
    }
    drawStrokeInto($('#ink'), data, strokeIdx, 'ink');
    strokeIdx++;
    $('#status').className = 'ok';
    $('#status').textContent = strokeIdx < data.m.length ? 'Jó! Következő vonal…' : 'Kész!';
    if (strokeIdx >= data.m.length) finishChar();
  }

  function finishChar() {
    PROGRESS[cur] = today(); saveState();
    var info = INDEX[cur] || { p: '', m: '' };
    $('#answer').innerHTML = '<span class="p">' + info.p + '</span>' + info.m;
    $('#done').hidden = false;
    speak(cur);
  }

  function speak(text) {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN';
    window.speechSynthesis.speak(u);
  }

  // ---- „Elakadtam”: 1. lépés a következő vonal mozgó nyíllal, 2. a teljes sorrend animáció ----
  function hint() {
    var data = getChar(cur);
    if (!data) return;
    $('#fx').innerHTML = '';
    if (hintStep === 0) {
      hintStep = 1;
      animateStroke($('#fx'), data, strokeIdx);
      $('#status').textContent = 'Ez a következő vonal iránya – próbáld meg te!';
    } else {
      hintStep = 0;
      $('#status').textContent = 'A teljes írásrend – utána játssz újra!';
      animateAll($('#fx'), data, strokeIdx);
    }
  }

  function animateStroke(group, data, idx, delay, done) {
    if (idx >= data.m.length) { if (done) done(); return; }
    var p = svgEl('path', {
      d: medianPath(data.m[idx]), fill: 'none', stroke: '#a4243b',
      'stroke-width': 26, 'stroke-linecap': 'round', 'stroke-dasharray': '14 22'
    });
    group.appendChild(p);
    // mozgó nyíl a kezdőpontnál
    var s = data.m[idx][0], e = data.m[idx][1] || data.m[idx][0];
    var arrow = svgEl('circle', { cx: s[0], cy: s[1], r: 34, fill: '#a4243b' });
    group.appendChild(arrow);
    var len = p.getTotalLength ? p.getTotalLength() : 1000;
    var t0 = null, dur = 900;
    function step(t) {
      if (!t0) t0 = t;
      var k = Math.min(1, (t - t0) / dur);
      var pt = p.getPointAtLength ? p.getPointAtLength(k * len) : s;
      arrow.setAttribute('cx', pt.x); arrow.setAttribute('cy', pt.y);
      if (k < 1) requestAnimationFrame(step);
    }
    setTimeout(function () { requestAnimationFrame(step); }, delay || 0);
  }

  function animateAll(group, data, from) {
    var i = from || 0;
    (function next() {
      if (i >= data.m.length) return;
      animateStroke(group, data, i, 0, function () {});
      i++;
      setTimeout(next, 1000);
    })();
  }

  // ---- oktató demók ----
  function demo(ch) {
    var svg = $('#demo');
    svg.innerHTML = '';
    var data = ch === '永' ? YONG_F : getChar(ch);
    if (!data) { svg.textContent = 'Nincs adat ehhez a karakterhez.'; return; }
    for (var i = 0; i < data.m.length; i++) {
      (function (i) {
        var p = svgEl('path', {
          d: medianPath(data.m[i]), fill: 'none', stroke: '#221111',
          'stroke-width': 62, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0
        });
        svg.appendChild(p);
        setTimeout(function () { p.setAttribute('opacity', 1); }, 400 * i);
      })(i);
    }
  }

  // ---- init ----
  function init() {
    loadStateInit();
    buildIndex();
    boardEvents();
    paintGrid();
    $('#hint').addEventListener('click', hint);
    $('#skip').addEventListener('click', pick);
    $('#reset').addEventListener('click', function () { loadChar(cur); });
    $('#next').addEventListener('click', pick);
    $('#tts').addEventListener('click', function () { speak(cur); });
    $('#level').addEventListener('change', function () { SETTINGS.level = this.value; saveState(); });
    $('#onlyNew').addEventListener('change', function () { SETTINGS.onlyNew = this.checked; saveState(); });
    $('#gridChk').addEventListener('change', function () { SETTINGS.grid = this.checked; paintGrid(); saveState(); });
    Array.prototype.forEach.call(document.querySelectorAll('input[name=order]'), function (el) {
      el.addEventListener('change', function () { SETTINGS.order = el.value; saveState(); });
    });
    $('#stKai').addEventListener('click', function () {
      SETTINGS.style = 'kai'; this.className = 'on'; $('#stRounded').className = ''; saveState();
      if (cur) loadChar(cur);
    });
    $('#stRounded').addEventListener('click', function () {
      SETTINGS.style = 'rounded'; this.className = 'on'; $('#stKai').className = ''; saveState();
      if (cur) loadChar(cur);
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-demo]'), function (el) {
      el.addEventListener('click', function () { demo(el.getAttribute('data-demo')); });
    });
    pick();
    demo('永');
  }

  function loadStateInit() {
    loadState();
    $('#level').value = SETTINGS.level;
    $('#onlyNew').checked = !!SETTINGS.onlyNew;
    $('#gridChk').checked = SETTINGS.grid !== false;
    var radios = document.querySelectorAll('input[name=order]');
    Array.prototype.forEach.call(radios, function (r) { r.checked = r.value === SETTINGS.order; });
    if (SETTINGS.style === 'rounded') { $('#stRounded').className = 'on'; $('#stKai').className = ''; }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
