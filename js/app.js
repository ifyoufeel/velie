/* Volar page behaviour: pressure-set type, hero video, the scroll story, the app console,
   the tuner, the gallery, the footprints and the waitlist form. */
(function () {
  'use strict';
  var P = window.VolarPressure, I = window.VolarInsole;
  var root = document.documentElement;
  var reducedPref = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var reduced = reducedPref;   /* true when motion should hold still: the OS preference, or the Pause motion button */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var clamp = function (x, a, b) { return Math.min(b, Math.max(a, x)); };
  var isSmall = function () { return window.innerWidth <= 900; };
  root.classList.add('js');

  var vis = {}, forceAll = true;
  function watch(name, el, margin) {
    vis[name] = false;
    if (!el) return;
    if (!('IntersectionObserver' in window)) { vis[name] = true; return; }
    new IntersectionObserver(function (es) { vis[name] = es[es.length - 1].isIntersecting; forceAll = true; }, { rootMargin: margin || '120px 0px' }).observe(el);
  }
  function fitCanvas(c, maxDpr) {
    var r = c.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, maxDpr || 2);
    var w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    return { w: r.width, h: r.height, d: d };
  }
  function setText(el, t) { if (el && el.textContent !== String(t)) el.textContent = t; }

  /* ------------------------------------------------------------------
     1. Pressure-set type
     ------------------------------------------------------------------ */
  var blocks = [];
  if (!reducedPref) $$('[data-press]').forEach(function (el) {
    var words = [], frag = document.createDocumentFragment();
    Array.prototype.slice.call(el.childNodes).forEach(function (node) {
      if (node.nodeType !== 3) { frag.appendChild(node); return; }
      node.textContent.split(/(\s+)/).forEach(function (tok) {
        if (!tok) return;
        if (/^\s+$/.test(tok)) { frag.appendChild(document.createTextNode(' ')); return; }
        var s = document.createElement('span');
        s.className = 'w'; s.setAttribute('data-w', tok); s.textContent = tok;
        frag.appendChild(s); words.push(s);
      });
    });
    el.textContent = ''; el.appendChild(frag);
    var last = []; for (var i = 0; i < words.length; i++) last.push(-1);
    blocks.push({ el: el, words: words, last: last });
  });
  function updatePress(vh, remaining) {
    for (var b = 0; b < blocks.length; b++) {
      var blk = blocks[b], r = blk.el.getBoundingClientRect();
      if (r.top > vh + 260 || r.bottom < -260) continue;
      var start = vh * 0.92, end = vh * 0.52, finalBottom = r.bottom - remaining;
      if (finalBottom > end - 24) end = Math.min(vh * 0.96, finalBottom + 24);   /* near the page end: finish before the scroll runs out */
      var t = clamp((start - r.top) / (r.height + (start - end)), 0, 1), n = blk.words.length, lead = Math.min(6, n), x = t * (n + lead);
      for (var i = 0; i < n; i++) {
        var p = clamp((x - i) / lead, 0, 1);
        if (Math.abs(p - blk.last[i]) > 0.012 || (p === 1 && blk.last[i] !== 1) || (p === 0 && blk.last[i] !== 0)) {
          blk.last[i] = p; blk.words[i].style.setProperty('--p', p.toFixed(3));
        }
      }
    }
  }

  /* ------------------------------------------------------------------
     1b. Why Volar: one line at a time in the middle, gallery images drifting past
     ------------------------------------------------------------------ */
  var say = $('[data-say]'), sayLines = say ? $$('.say__line', say) : [], sayImgs = say ? $$('.say__img', say) : [];
  var sayN = say ? $('[data-say-n]', say) : null, sayLast = [];
  if (say && reducedPref) say.classList.add('say--static');
  function updateSay(vh) {
    if (!say || reducedPref) return;
    var r = say.getBoundingClientRect();
    if (r.top > vh || r.bottom < 0) return;
    var p = clamp(-r.top / Math.max(1, r.height - vh), 0, 1), n = sayLines.length, f = p * (n - 1);
    for (var i = 0; i < n; i++) {
      var a = f - i, m = Math.max(0, Math.abs(a) - 0.3) / 0.7, v = (a < 0 ? -1 : 1) * Math.min(1, m);
      if (sayLast[i] === undefined || Math.abs(v - sayLast[i]) > 0.004) { sayLast[i] = v; sayLines[i].style.setProperty('--a', v.toFixed(3)); }
    }
    say.style.setProperty('--p', p.toFixed(4));
    setText(sayN, '0' + (Math.round(f) + 1));
    var q = clamp((vh - r.top) / (r.height + vh), 0, 1);   /* 0 as the section enters, 1 as it leaves */
    for (var k = 0; k < sayImgs.length; k++) {
      var im = sayImgs[k], y0 = +im.getAttribute('data-y'), t = +im.getAttribute('data-t');
      im.style.setProperty('--ty', ((y0 - q * t * 1.25) * vh).toFixed(1) + 'px');
    }
  }

  /* ------------------------------------------------------------------
     2. Nav and hero video
     ------------------------------------------------------------------ */
  var nav = $('#nav'), heroPanel = $('.hero__panel'), video = $('.hero__video'), pauseBtn = $('.hero__pause');
  var loopSteps = $$('.hero__loop li'), CUTS = [0, 2.8, 4.4, 5.6, 10.2], userPaused = reduced;
  function setPaused(p) {
    if (!video) return;
    if (p) video.pause(); else { var pr = video.play(); if (pr && pr.catch) pr.catch(function () { syncPause(); }); }
    syncPause();
  }
  function syncPause() {
    if (!pauseBtn || !video) return;
    pauseBtn.setAttribute('aria-pressed', video.paused ? 'true' : 'false');
    pauseBtn.setAttribute('aria-label', video.paused ? 'Play background video' : 'Pause background video');
  }
  if (video) {
    if (reduced) { video.removeAttribute('autoplay'); video.pause(); }
    video.addEventListener('play', syncPause); video.addEventListener('pause', syncPause);
    if (pauseBtn) pauseBtn.addEventListener('click', function () { userPaused = !video.paused; setPaused(userPaused); });
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) {
      var on = es[es.length - 1].isIntersecting;
      vis.hero = on;
      if (!on && !video.paused) video.pause();
      else if (on && video.paused && !userPaused) setPaused(false);
    }, { threshold: 0.08 }).observe(heroPanel);
    syncPause();
  }
  function updateHeroLoop() {
    if (!video || !loopSteps.length) return;
    var t = video.currentTime || 0, dur = video.duration || CUTS[4];
    for (var i = 0; i < 4; i++) {
      var a = CUTS[i], b = i === 3 ? dur : CUTS[i + 1], f = clamp((t - a) / (b - a), 0, 1);
      loopSteps[i].style.setProperty('--f', f.toFixed(3));
      loopSteps[i].classList.toggle('is-on', t >= a && t < b);
    }
  }

  /* ------------------------------------------------------------------
     3. The loop: scroll-driven 3D story
     ------------------------------------------------------------------ */
  var story = null, storyEl = $('[data-story]'), chapters = $$('.ch'), heads = $$('.ch h3'), stage = $('.loop__stage');
  var callouts = $$('.co').map(function (el) {
    var on = (el.getAttribute('data-on') || '0,1').split(',').map(Number);
    return { el: el, x: +el.getAttribute('data-x'), v: +el.getAttribute('data-v'), a: on[0], b: on[1], side: el.getAttribute('data-side'), w: 0, h: 0, shown: null };
  });
  var readout = $('.readout'), rAct = $('[data-r="act"]'), rCad = $('[data-r="cad"]'), rCon = $('[data-r="con"]'), rBal = $('[data-r="bal"]');
  var storyActs = ['walk', 'run', 'court'], storyT = -1, pt = {}, lastStoryAct = '';
  var storyTried = false;
  function initStory() {
    if (storyTried) return; storyTried = true;
    try { story = new I.Story($('.loop__canvas'), { maxDpr: isSmall() ? 1.5 : 1.75 }); lastStoryAct = ''; forceAll = true; }
    catch (e) { story = null; root.classList.add('no-gl'); }
  }
  if (!I) root.classList.add('no-gl');
  function approach(el, fn) {   /* run fn once, when el comes within a screen and a half */
    if (!el || !I) return;
    if (!('IntersectionObserver' in window)) { fn(); return; }
    var idle = window.requestIdleCallback ? function (f) { window.requestIdleCallback(f, { timeout: 900 }); } : function (f) { setTimeout(f, 120); };
    var io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); idle(fn); } }, { rootMargin: '150% 0px' });
    io.observe(el);
  }
  approach(storyEl, initStory);
  watch('story', stage, '200px 0px');
  function measureCallouts() { callouts.forEach(function (c) { c.w = c.el.offsetWidth; c.h = c.el.offsetHeight; }); }
  function readStoryT(vh) {
    if (heads.length < 4) return 0;
    var y0 = heads[0].getBoundingClientRect().top, y3 = heads[3].getBoundingClientRect().top;
    return clamp((vh * (isSmall() ? 0.72 : 0.46) - y0) / ((y3 - y0) / 3), -1.2, 3.8);
  }
  function updateStory(T) {
    storyT = T;
    var idx = clamp(Math.round(T), 0, 3);
    for (var i = 0; i < chapters.length; i++) chapters[i].classList.toggle('is-on', i === idx);
    if (story) story.set(T);
    if (readout) readout.classList.toggle('is-on', !!story && T > 1.62);
  }
  var coVis = [];
  function placeCallouts() {
    if (!story) return;
    coVis.length = 0;
    for (var i = 0; i < callouts.length; i++) {
      var c = callouts[i], show = storyT >= c.a && storyT <= c.b;
      if (show) {
        story.project(c.x, c.v, 0.004, pt);
        var side = c.side, sw = stage.clientWidth, fitR = pt.x + c.w <= sw - 4, fitL = pt.x - c.w >= 4;
        /* keep the preferred side when it fits; otherwise take the other one, or whichever has more room */
        if (side === 'r' && !fitR) side = (fitL || pt.x > sw / 2) ? 'l' : 'r';
        else if (side === 'l' && !fitL) side = (fitR || pt.x < sw / 2) ? 'r' : 'l';
        if (side !== c.now) { c.now = side; c.el.setAttribute('data-side', side); }
        var x = side === 'l' ? pt.x - c.w + 4.5 : pt.x - 4.5;
        x = clamp(x, 4, Math.max(4, sw - c.w - 4));   /* never past the stage edge, even on a 320 px screen */
        c.el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + (pt.y - c.h / 2).toFixed(1) + 'px)';
        c.bx = x; c.by = pt.y - c.h / 2; c.dy = 0; coVis.push(c);
      }
      if (show !== c.shown) { c.shown = show; c.el.style.opacity = show ? 1 : 0; }
    }
    /* where two labels would overlap, nudge the pills apart; each dot stays on its anchor */
    coVis.sort(function (a, b) { return a.by - b.by; });
    for (var k = 1; k < coVis.length; k++) {
      for (var j = 0; j < k; j++) {
        var A = coVis[j], B = coVis[k];
        if (A.bx < B.bx + B.w && B.bx < A.bx + A.w) {
          var gap = (B.by + B.dy) - (A.by + A.dy + A.h);
          if (gap < 3) { var push = (3 - gap) / 2; A.dy -= push; B.dy += push; }
        }
      }
    }
    for (var m = 0; m < coVis.length; m++) {
      var d = Math.round(coVis[m].dy);
      if (d !== coVis[m].dyNow) { coVis[m].dyNow = d; coVis[m].el.style.setProperty('--dy', d + 'px'); }
    }
  }
  function storyActivity(time) {
    if (!story) return;
    var a = reduced ? 'walk' : storyActs[Math.floor(time / 5.5) % storyActs.length];
    if (storyT > 2.4) a = 'court';
    if (a === lastStoryAct) return;
    lastStoryAct = a; story.activity = a;
    var A = P.ACT[a];
    setText(rAct, A.label); setText(rCad, A.cadence); setText(rCon, A.contact); setText(rBal, A.balance[0] + ' / ' + A.balance[1]);
  }

  /* ------------------------------------------------------------------
     4. The app console
     ------------------------------------------------------------------ */
  var consoleEl = $('#console'), live = $('#live-map'), mini = $('[data-mini]'), probe = $('[data-probe]');
  var cons = { act: 'walk', tab: 'live', sel: null, geo: null, lastUi: 0 };
  var wl = new Float32Array(P.N), wr = new Float32Array(P.N), tmp = new Float32Array(P.N), hl = new Float32Array(P.N), hr = new Float32Array(P.N);
  var MAXK = P.ACT.court.peak;
  var sIdx = function (id) { for (var i = 0; i < P.N; i++) if (P.SENSORS[i].id === id) return i; return 0; };
  function kpa(act, ids) { var pk = P.peaks(act), s = 0; ids.forEach(function (id) { s += pk[sIdx(id)]; }); return s / ids.length * P.ACT[act].peak; }
  function scaled(act, out) { var pk = P.peaks(act), k = P.ACT[act].peak / MAXK; for (var i = 0; i < P.N; i++) out[i] = pk[i] * k; return out; }
  watch('console', consoleEl);

  function label(g, text, x, y, align, alpha) {
    g.font = '500 12px "Martian Mono", ui-monospace, monospace'; g.textAlign = align || 'center'; g.textBaseline = 'alphabetic';
    g.fillStyle = 'rgba(255,255,255,' + (alpha == null ? 0.82 : alpha) + ')'; g.fillText(text.toUpperCase(), x, y);
  }
  function drawLive(time, dt) {
    if (!live) return;
    var f = fitCanvas(live), g = live.getContext('2d'), w = f.w, h = f.h;
    g.setTransform(f.d, 0, 0, f.d, 0, 0); g.clearRect(0, 0, w, h);
    var top = 66, bottom = 78, len = Math.min(h - top - bottom, w * 0.9), cx = w / 2, oy = top + (h - top - bottom + len) / 2, off = len * 0.27;
    var outline = 'rgba(255,255,255,.34)';
    cons.geo = { len: len, cx: cx, oy: oy, off: off };
    if (cons.tab === 'live') {
      P.weights(cons.act, time, -1, wl); P.weights(cons.act, time, 1, wr);
      var keep = reduced ? 0 : Math.exp(-(dt || 0.016) / 0.2);   /* a short afterglow, so the map never blanks between steps */
      for (var q = 0; q < P.N; q++) { hl[q] = Math.max(wl[q], hl[q] * keep); hr[q] = Math.max(wr[q], hr[q] * keep); }
      P.drawFoot(g, cx - off, oy, len, hl, { side: -1, outline: outline, dots: 'rgba(255,255,255,.5)', select: cons.sel && cons.sel.side < 0 ? cons.sel.i : -1 });
      P.drawFoot(g, cx + off, oy, len, hr, { side: 1, outline: outline, dots: 'rgba(255,255,255,.5)', select: cons.sel && cons.sel.side > 0 ? cons.sel.i : -1 });
      label(g, 'Left', cx - off, oy + 24, 'center', 0.6); label(g, 'Right', cx + off, oy + 24, 'center', 0.6);
    } else if (cons.tab === 'compare') {
      P.drawFoot(g, cx - off, oy, len, scaled('walk', wl), { side: 1, outline: outline });
      P.drawFoot(g, cx + off, oy, len, scaled('court', wr), { side: 1, outline: outline });
      label(g, 'Everyday', cx - off, oy + 24); label(g, 'Tennis', cx + off, oy + 24);
      var s1 = P.SENSORS[sIdx('ball-1')], rx = cx + off + s1.x * len + len * 0.03, ry = oy - 0.71 * len;
      g.beginPath(); g.ellipse(rx, ry, len * 0.105, len * 0.075, 0, 0, 6.2832); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.setLineDash([4, 4]); g.stroke(); g.setLineDash([]);
      label(g, ratioText(['ball-1', 'ball-2']) + ' inner forefoot', cx + off, oy - len - 14, 'center', 1);
    } else {
      var a = P.peaks('walk'), b = P.peaks('court');
      for (var i = 0; i < P.N; i++) tmp[i] = Math.max(0, b[i] * P.ACT.court.peak - a[i] * P.ACT.walk.peak) / MAXK * 1.55;
      P.drawFoot(g, cx, oy, len, tmp, { side: 1, outline: outline });
      label(g, 'Where court days ask for more', cx, oy + 24);
      [['ball-1', -0.02, 0.0], ['arch', -0.045, 0.02], ['heel-out', 0.08, 0.02]].forEach(function (m, n) {
        var s = P.SENSORS[sIdx(m[0])], x = cx + (s.x + m[1]) * len, y = oy - (s.v + m[2]) * len;
        g.beginPath(); g.arc(x, y, 12, 0, 6.2832); g.fillStyle = '#FF4B2B'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke();
        g.font = '700 12px Archivo, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#0E1119'; g.fillText(String(n + 1), x, y + 0.5);
      });
    }
    if (mini && cons.tab === 'live') {
      var mf = fitCanvas(mini), mg = mini.getContext('2d'), ml = mf.h * 0.8;
      mg.setTransform(mf.d, 0, 0, mf.d, 0, 0); mg.clearRect(0, 0, mf.w, mf.h);
      P.drawFoot(mg, mf.w / 2 - ml * 0.27, mf.h * 0.9, ml, hl, { side: -1, rows: 30, outline: 'rgba(255,255,255,.3)' });
      P.drawFoot(mg, mf.w / 2 + ml * 0.27, mf.h * 0.9, ml, hr, { side: 1, rows: 30, outline: 'rgba(255,255,255,.3)' });
    }
    if (time - cons.lastUi > 0.14) { cons.lastUi = time; consoleUi(); }
  }
  function ratioText(ids) { return (kpa('court', ids) / kpa('walk', ids)).toFixed(1) + '×'; }
  function consoleUi() {
    if (cons.tab !== 'live') return;
    var A = P.ACT[cons.act], m = 0;
    for (var i = 0; i < P.N; i++) { if (wl[i] > m) m = wl[i]; if (wr[i] > m) m = wr[i]; }
    setText($('[data-m="peak"]'), Math.round(m * A.peak));
    if (cons.sel && probe) {
      var s = P.SENSORS[cons.sel.i], now = (cons.sel.side < 0 ? wl : wr)[cons.sel.i];
      probe.innerHTML = '';
      var b = document.createElement('b'); b.textContent = Math.round(now * A.peak) + ' kPa';
      probe.appendChild(document.createTextNode((cons.sel.side < 0 ? 'Left ' : 'Right ') + s.name.toLowerCase()));
      probe.appendChild(b);
    }
  }
  function setActivity(a) {
    cons.act = a; forceAll = true; var A = P.ACT[a];
    setText($('[data-m="act"]'), A.label);
    setText($('[data-m="cad"]'), A.cadence || '–'); setText($('[data-m="con"]'), A.contact || '–');
    setText($('[data-m="bal"]'), A.balance[0] + ' / ' + A.balance[1]);
    setLegend(A.peak);
  }
  function setLegend(max) { setText($('[data-leg="max"]'), max); setText($('[data-leg="mid"]'), Math.round(max / 2)); }
  $$('[data-acts] input').forEach(function (r) { r.addEventListener('change', function () { if (r.checked) setActivity(r.value); }); });

  var tabs = $$('.tab');
  function setTab(name, focus) {
    cons.tab = name; forceAll = true;
    tabs.forEach(function (t) {
      var on = t.getAttribute('data-tab') === name;
      t.setAttribute('aria-selected', on ? 'true' : 'false'); t.tabIndex = on ? 0 : -1;
      if (on) { consoleEl.setAttribute('aria-labelledby', t.id); if (focus) t.focus(); }
    });
    $$('.scr').forEach(function (s) { s.classList.toggle('is-on', s.getAttribute('data-scr') === name); });
    var acts = $('[data-acts]'); if (acts) acts.style.visibility = name === 'live' ? 'visible' : 'hidden';
    if (probe) { probe.textContent = ''; cons.sel = null; }
    if (name === 'live') setLegend(P.ACT[cons.act].peak); else setLegend(MAXK);
    if (live) live.setAttribute('aria-label', name === 'live' ? 'Pressure map of both feet. Use the arrow keys to read each sensor.' :
      name === 'compare' ? 'Two pressure maps of the right foot: everyday walking beside tennis. Tennis loads the inner forefoot about twice as hard.' :
      'Right foot showing where court days add load: inner forefoot, arch and heel are marked one to three.');
    drawPeaks();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { setTab(t.getAttribute('data-tab')); });
    t.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (!d) return;
      e.preventDefault(); setTab(tabs[(i + d + tabs.length) % tabs.length].getAttribute('data-tab'), true);
    });
  });
  function pick(e) {
    if (cons.tab !== 'live' || !cons.geo) return;
    var r = live.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, G = cons.geo, best = null, bd = 0.0046;
    [-1, 1].forEach(function (side) {
      var x = (mx - (G.cx + side * G.off)) / (side * G.len), v = (G.oy - my) / G.len, i = P.nearest(x, v), s = P.SENSORS[i];
      var d = (x - s.x) * (x - s.x) + (v - s.v) * (v - s.v);
      if (d < bd) { bd = d; best = { side: side, i: i }; }
    });
    if (best) { cons.sel = best; forceAll = true; consoleUi(); }
  }
  if (live) {
    live.addEventListener('pointermove', pick); live.addEventListener('pointerdown', pick);
    live.addEventListener('keydown', function (e) {
      if (cons.tab !== 'live') return;
      var s = cons.sel || { side: 1, i: -1 };
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); s = { side: s.side, i: (s.i + (e.key === 'ArrowRight' ? 1 : -1) + P.N) % P.N }; }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); s = { side: -s.side, i: Math.max(0, s.i) }; }
      else if (e.key === 'Escape') { cons.sel = null; if (probe) probe.textContent = ''; return; }
      else return;
      cons.sel = s; forceAll = true; consoleUi();
    });
  }
  function drawPeaks() {
    $$('[data-peaks]').forEach(function (c) {
      var f = fitCanvas(c), g = c.getContext('2d');
      if (f.w < 4) return;
      g.setTransform(f.d, 0, 0, f.d, 0, 0); g.clearRect(0, 0, f.w, f.h);
      P.drawFoot(g, f.w / 2 + f.h * 0.01, f.h * 0.98, f.h * 0.95, scaled(c.getAttribute('data-peaks'), tmp), { side: 1, rows: 32, outline: 'rgba(255,255,255,.3)' });
    });
  }
  setText($('[data-d="in"]'), ratioText(['ball-1', 'ball-2']));
  setText($('[data-d="toe"]'), ratioText(['big-toe']));
  setText($('[data-d="heel"]'), ratioText(['heel-in', 'heel-out', 'heel-mid']));
  setActivity('walk');

  /* ------------------------------------------------------------------
     5. The tuner
     ------------------------------------------------------------------ */
  var tuner = null, panel = $('[data-tuner]'), tuneCanvas = $('.tune__canvas'), tuneStage = $('.tune__stage');
  var REC = { arch: 25, cup: 14.5, fore: 75 };
  var labs = $$('.lab').map(function (el) { return { el: el, name: el.getAttribute('data-layer'), h: 0, op: -1 }; });
  var tunerOpts = { reduced: reduced, maxDpr: isSmall() ? 1.5 : 1.75 }, tunerTried = false;
  function initTuner() {
    if (tunerTried) return; tunerTried = true;
    try { tuner = new I.Tuner(tuneCanvas, tunerOpts); } catch (e) { tuner = null; root.classList.add('no-gl'); return; }
    if (panel) {   /* bring the model in line with the controls as they stand */
      $$('input[type="range"]', panel).forEach(syncRange);
      var c = $('input[name="cover"]:checked', panel), sh = $('input[name="shell"]:checked', panel), vw = $('input[name="view"]:checked', panel), ht = $('#t-heat');
      if (c) tuner.setCover(c.value); if (sh) tuner.setShell(sh.value); if (ht) tuner.setHeat(ht.checked);
      if (vw && vw.value !== 'rest') tuner.setView(vw.value);
    }
    forceAll = true;
  }
  approach(tuneStage, initTuner);
  watch('tuner', tuneStage);
  function foreWord(v) { return v < 34 ? 'Firm' : v < 67 ? 'Balanced' : 'Soft'; }
  function syncRange(input) {
    var min = +input.min, max = +input.max, v = +input.value, name = input.name;
    input.style.setProperty('--fill', ((v - min) / (max - min) * 100).toFixed(1) + '%');
    var tick = input.parentNode.querySelector('i'); if (tick) tick.style.setProperty('--rec', ((REC[name] - min) / (max - min)).toFixed(4));
    var out = $('#o-' + name);
    if (out) out.textContent = name === 'fore' ? foreWord(v) : (Math.round(v * 10) / 10) + ' mm';
    if (name === 'fore') input.setAttribute('aria-valuetext', foreWord(v));
    if (tuner) tuner.setParam(name, name === 'fore' ? v / 100 : v);
  }
  if (panel) {
    $$('input[type="range"]', panel).forEach(function (input) {
      input.value = REC[input.name]; syncRange(input);
      input.addEventListener('input', function () { syncRange(input); });
    });
    $$('input[name="view"]', panel).forEach(function (r) { r.addEventListener('change', function () { if (r.checked && tuner) tuner.setView(r.value); }); });
    $$('input[name="cover"]', panel).forEach(function (r) { r.addEventListener('change', function () {
      if (!r.checked) return; if (tuner) tuner.setCover(r.value); setText($('[data-n="cover"]'), r.nextElementSibling.textContent.trim());
    }); });
    $$('input[name="shell"]', panel).forEach(function (r) { r.addEventListener('change', function () {
      if (!r.checked) return; if (tuner) tuner.setShell(r.value); setText($('[data-n="shell"]'), r.nextElementSibling.textContent.trim());
    }); });
    var heatSw = $('#t-heat'); if (heatSw) heatSw.addEventListener('change', function () { if (tuner) tuner.setHeat(heatSw.checked); });
    var reset = $('[data-reset]'); if (reset) reset.addEventListener('click', function () {
      $$('input[type="range"]', panel).forEach(function (input) { input.value = REC[input.name]; syncRange(input); });
    });
    panel.addEventListener('submit', function (e) { e.preventDefault(); });
  }
  if (tuneCanvas) {
    var drag = null;
    tuneCanvas.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY }; try { tuneCanvas.setPointerCapture(e.pointerId); } catch (er) {} });
    tuneCanvas.addEventListener('pointermove', function (e) {
      if (!drag || !tuner) return;
      tuner.rotate(e.clientX - drag.x, e.pointerType === 'touch' ? 0 : e.clientY - drag.y); drag.x = e.clientX; drag.y = e.clientY;
      var hint = $('.tune__hint'); if (hint) hint.style.opacity = 0;
    });
    ['pointerup', 'pointercancel'].forEach(function (n) { tuneCanvas.addEventListener(n, function () { drag = null; }); });
  }
  function placeLabs() {
    if (!tuner) return;
    for (var i = 0; i < labs.length; i++) {
      var l = labs[i], a = tuner.layerAnchor(l.name, pt), op = clamp((a.k - 0.4) / 0.4, 0, 1);
      if (op > 0) l.el.style.transform = 'translate(' + (a.x + 4).toFixed(1) + 'px,' + (a.y - l.h / 2).toFixed(1) + 'px)';
      if (Math.abs(op - l.op) > 0.01) { l.op = op; l.el.style.opacity = op.toFixed(2); }
    }
  }

  /* ------------------------------------------------------------------
     6. Gallery
     ------------------------------------------------------------------ */
  var track = $('[data-reel-track]'), items = track ? $$('.reel__item', track) : [], count = $('[data-reel-count]');
  var prevB = $('[data-reel="prev"]'), nextB = $('[data-reel="next"]'), reelI = 0;
  function reelPad() { return parseFloat(getComputedStyle(track).paddingLeft) || 0; }
  function reelIndex() {
    var x = track.scrollLeft + reelPad(), best = 0, bd = Infinity;
    items.forEach(function (it, i) { var d = Math.abs(it.offsetLeft - x); if (d < bd) { bd = d; best = i; } });
    return best;
  }
  function reelGo(i) {
    i = clamp(i, 0, items.length - 1);
    track.scrollTo({ left: items[i].offsetLeft - reelPad(), behavior: reduced ? 'auto' : 'smooth' });
  }
  function reelSync() {
    reelI = reelIndex();
    var atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 6;
    setText(count, (atEnd ? items.length : reelI + 1) + ' / ' + items.length);
    if (prevB) prevB.disabled = track.scrollLeft < 6; if (nextB) nextB.disabled = atEnd;
  }
  if (track) {
    var rq = 0;
    track.addEventListener('scroll', function () { if (!rq) rq = requestAnimationFrame(function () { rq = 0; reelSync(); }); }, { passive: true });
    if (prevB) prevB.addEventListener('click', function () { reelGo(reelIndex() - 1); });
    if (nextB) nextB.addEventListener('click', function () { reelGo(reelIndex() + 1); });
    track.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); reelGo(reelIndex() + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); reelGo(reelIndex() - 1); }
    });
    reelSync();
  }

  /* ------------------------------------------------------------------
     7. Footprints in the closing panel
     ------------------------------------------------------------------ */
  var stepsC = $('.end__steps'), endPanel = $('.end__panel'), sw = new Float32Array(P.N), lastSteps = 0;
  watch('end', endPanel);
  function drawSteps(time) {
    if (!stepsC) return;
    var f = fitCanvas(stepsC, 1.5), g = stepsC.getContext('2d'), w = f.w, h = f.h;
    g.setTransform(f.d, 0, 0, f.d, 0, 0); g.clearRect(0, 0, w, h);
    var small = w < 700, len = small ? h * 0.26 : Math.min(h * 0.48, w * 0.24), ang = 0.3, dx = Math.sin(ang), dy = -Math.cos(ang);
    var stepLen = len * 0.82, n = Math.ceil((h + len * 2) / (stepLen * Math.cos(ang))) + 1, beat = 0.62, stanceDur = 0.78, fade = 2.6, period = n * beat + 1.6;
    var sx = small ? w * 0.6 : w * 0.66, sy = h + len * 0.6, tt = reduced ? (n * beat * 0.55) : time % period, pk = P.peaks('walk');
    g.globalAlpha = small ? 0.5 : 0.9;
    for (var i = 0; i < n; i++) {
      var age = tt - i * beat;
      if (age < 0 || age > stanceDur + fade) continue;
      var side = i % 2 ? 1 : -1, px = sx + dx * i * stepLen + Math.cos(ang) * side * len * 0.21, py = sy + dy * i * stepLen + Math.sin(ang) * side * len * 0.21;
      if (age <= stanceDur) P.stance('walk', age / stanceDur, sw);
      else { var k = 0.55 * (1 - (age - stanceDur) / fade); for (var q = 0; q < P.N; q++) sw[q] = pk[q] * k; }
      g.save(); g.translate(px, py); g.rotate(ang);
      P.drawFoot(g, 0, len / 2, len, sw, { side: side, rows: 30, idle: 'rgba(255,255,255,.09)' });
      g.restore();
    }
    g.globalAlpha = 1;
  }

  /* ------------------------------------------------------------------
     8. Waitlist form
        Set <meta name="volar:waitlist-endpoint" content="https://..."> to POST sign-ups
        as JSON ({ email, source }) to a real backend. With no endpoint the form runs in
        preview mode: nothing is sent, and this device remembers the sign-up.
     ------------------------------------------------------------------ */
  var endpointMeta = $('meta[name="volar:waitlist-endpoint"]');
  var endpoint = endpointMeta ? endpointMeta.getAttribute('content').trim() : '';
  var boxes = $$('[data-joinbox]'), navCta = $('.nav .btn');
  function setJoined(on) {
    boxes.forEach(function (b) {
      b.classList.toggle('is-joined', on);
      var note = $('[data-join-note]', b);
      if (!note.getAttribute('data-base')) note.setAttribute('data-base', note.textContent);
      note.textContent = '';
      if (on) {
        note.appendChild(document.createTextNode(endpoint ? 'We’ll write when scanning opens. ' : 'Preview only: nothing was sent. This device remembers the sign-up. '));
        var undo = document.createElement('button'); undo.type = 'button'; undo.className = 'join__undo'; undo.textContent = endpoint ? 'Use another email' : 'Reset';
        undo.addEventListener('click', function () { setJoined(false); try { localStorage.removeItem('volar-joined'); } catch (e) {} });
        note.appendChild(undo);
      } else note.textContent = note.getAttribute('data-base');
    });
    if (navCta) navCta.textContent = on ? 'On the list' : 'Join waitlist';
  }
  function send(email, source) {
    if (!endpoint) return Promise.resolve();
    return fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ email: email, source: source })
    }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); });
  }
  $$('[data-join]').forEach(function (form) {
    var input = $('input', form), btn = $('button', form), box = form.closest('[data-joinbox]'), note = $('[data-join-note]', box);
    if (!note.id) note.id = 'note-' + input.id;
    input.setAttribute('aria-describedby', note.id);
    function fail(msg) {
      if (!note.getAttribute('data-base')) note.setAttribute('data-base', note.textContent);
      form.setAttribute('data-state', 'error'); input.setAttribute('aria-invalid', 'true');
      note.textContent = msg; input.focus();
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (form.getAttribute('aria-busy') === 'true') return;
      var email = input.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        fail(email ? 'That email doesn’t look right. Check it and try again.' : 'Enter your email to join the waitlist.');
        return;
      }
      form.setAttribute('aria-busy', 'true'); btn.disabled = true;
      var label = btn.textContent; if (endpoint) btn.textContent = 'Joining…';
      send(email, input.id.replace('email-', '')).then(function () {
        input.value = ''; setJoined(true);
        try { localStorage.setItem('volar-joined', '1'); } catch (er) {}
      }, function () {
        fail('Something went wrong on our side. Please try again in a moment.');
      }).then(function () {
        form.removeAttribute('aria-busy'); btn.disabled = false; btn.textContent = label;
      });
    });
    input.addEventListener('input', function () {
      if (!form.getAttribute('data-state')) return;
      form.removeAttribute('data-state'); input.removeAttribute('aria-invalid'); note.textContent = note.getAttribute('data-base');
    });
  });
  try { if (localStorage.getItem('volar-joined') === '1') setJoined(true); } catch (e) {}

  /* Pause motion: holds the video, the live maps, the idle turn and the footprints still. */
  var motionBtn = $('[data-motion]');
  if (motionBtn) {
    if (reducedPref) { motionBtn.setAttribute('aria-pressed', 'true'); motionBtn.textContent = 'Resume motion'; }
    motionBtn.addEventListener('click', function () {
      reduced = !reduced; tunerOpts.reduced = reduced;
      motionBtn.setAttribute('aria-pressed', reduced ? 'true' : 'false'); motionBtn.textContent = reduced ? 'Resume motion' : 'Pause motion';
      userPaused = reduced; setPaused(reduced); forceAll = true;
    });
  }

  /* ------------------------------------------------------------------
     Frame loop
     ------------------------------------------------------------------ */
  var lastY = -1, lastW = 0, lastH = 0, prev = performance.now(), frozen = false;
  function measure() {
    measureCallouts(); labs.forEach(function (l) { l.h = l.el.offsetHeight; });
    if (story) story.resize(); if (tuner) tuner.resize();
    drawPeaks(); if (track) reelSync(); forceAll = true;
  }
  function frame(now) {
    var time = now / 1000, dt = Math.min(0.05, (now - prev) / 1000); prev = now;
    var y = window.scrollY, vw = window.innerWidth, vh = window.innerHeight;
    if (vw !== lastW || vh !== lastH) measure();
    var moved = forceAll || y !== lastY || vw !== lastW || vh !== lastH;
    if (moved) {
      lastY = y; lastW = vw; lastH = vh;
      if (nav && heroPanel) nav.classList.toggle('is-solid', y > heroPanel.offsetHeight - 84);
      updatePress(vh, Math.max(0, document.documentElement.scrollHeight - vh - y));
      updateSay(vh);
      updateStory(readStoryT(vh));
    }
    if (vis.hero !== false) updateHeroLoop();
    if (story && vis.story) { storyActivity(time); if (moved || (story.live() && !reduced)) { story.render(reduced ? 0.36 : time); placeCallouts(); } }
    if (vis.console && (!reduced || moved)) drawLive(reduced ? 0.36 : time, dt);
    if (tuner && vis.tuner && (tuner.live() || moved)) { tuner.render(reduced ? 0.45 : time, dt); placeLabs(); }
    if (vis.end && (now - lastSteps > 32)) { lastSteps = now; if (!reduced || moved) drawSteps(time); }
    forceAll = false;
    if (!frozen) requestAnimationFrame(frame);
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { measure(); });
  window.addEventListener('load', function () { measure(); });
  setTab('live');
  requestAnimationFrame(frame);

  /* hooks for testing still frames */
  window.__volar = {
    get story() { return story; }, get tuner() { return tuner; }, initAll: function () { if (I) { initStory(); initTuner(); } },
    freeze: function (f) { frozen = f; if (!f) requestAnimationFrame(frame); },
    step: function (t) { forceAll = true; var keep = frozen; frozen = true; vis.story = vis.console = vis.tuner = vis.end = true; frame(t * 1000); frozen = keep; }
  };
})();
