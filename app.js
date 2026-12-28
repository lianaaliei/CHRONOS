/* CHRONOS — The Scientific Time Machine */
(function () {
  'use strict';
  var D = window.CHRONOS_DATA;
  var YEAR_MS = 31557600000; // Julian year
  var YEAR_US = 31557600000000n;
  var Y2000_MS = Date.UTC(2000, 0, 1);
  var Y2000_US = BigInt(Y2000_MS) * 1000n;
  var DEC = 20; // decimals shown on the clock
  var SCALE = 10n ** BigInt(DEC);
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var SVGNS = 'http://www.w3.org/2000/svg';

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function sv(tag, attrs, parent) {
    var e = document.createElementNS(SVGNS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function icon(name) {
    var s = document.createElementNS(SVGNS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('class', 'card-ico');
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = D.icons[name] || D.icons.star; // static, trusted markup from data.js
    return s;
  }
  function nowMs() { return performance.timeOrigin ? performance.timeOrigin + performance.now() : Date.now(); }
  function nowUs() { return BigInt(Math.floor(nowMs() * 1000)); }

  /* ---------- time model: every event gets an absolute timestamp ---------- */
  function msFromYear(y, m, d) {
    if (y === 'now') return Date.now();
    var astro = y < 0 ? y + 1 : y; // no year zero
    var dt = new Date(Date.UTC(2000, (m || 1) - 1, d || 1));
    dt.setUTCFullYear(astro);
    return dt.getTime();
  }
  /* returns {us: BigInt microseconds, ms: Number} */
  function stamp(ev, startUs) {
    var us;
    if (ev.after != null) us = startUs + BigInt(Math.round(ev.after * 31557600e6));
    else if (ev.a != null) us = Y2000_US - BigInt(Math.round(ev.a)) * YEAR_US;
    else us = BigInt(Math.round(msFromYear(ev.y, ev.m, ev.d))) * 1000n;
    return us;
  }
  var BIG_BANG_US = Y2000_US - 13800000000n * YEAR_US;
  function agoYears(us) { return Number(nowUs() - us) / 31557600e6; }
  function usToYearsAgoAt(us, refUs) { return Number(refUs - us) / 31557600e6; }

  /* ---------- formatting ---------- */
  function groupInt(s) { return s.replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function fmtNum(n, dp) { return n.toLocaleString('en-US', { maximumFractionDigits: dp == null ? 0 : dp, minimumFractionDigits: 0 }); }
  function fmtAgo(y) {
    var a = Math.abs(y);
    if (a >= 1e9) return fmtNum(a / 1e9, 2) + ' billion years';
    if (a >= 1e6) return fmtNum(a / 1e6, a >= 1e8 ? 0 : 1) + ' million years';
    if (a >= 1e4) return fmtNum(Math.round(a / 100) * 100) + ' years';
    if (a >= 2) return fmtNum(a, 0) + ' years';
    if (a >= 1 / 12) return fmtNum(a * 12, 0) + ' months';
    return fmtNum(a * 365.25, 0) + ' days';
  }
  function fmtAgoShort(y) {
    if (y >= 1e9) return fmtNum(y / 1e9, 2).replace(/\.?0+$/, '') + 'B';
    if (y >= 1e6) return fmtNum(y / 1e6, 1).replace(/\.0$/, '') + 'M';
    if (y >= 1e3) return fmtNum(y / 1e3, 1).replace(/\.0$/, '') + 'k';
    return fmtNum(y, 0);
  }
  function fmtYear(y) {
    if (y >= 1e4) return fmtAgo(y) + ' ago';
    var cal = new Date().getUTCFullYear() - y;
    var r = Math.round(cal);
    return r <= 0 ? (1 - r) + ' BCE' : r + ' CE';
  }
  /* percentage of (now-m)/(now-s) with DEC decimals, as strings */
  function pctParts(mUs, sUs, nUs) {
    var span = nUs - sUs;
    if (span <= 0n) return { int: '0', frac: '0'.repeat(DEC), v: 0 };
    var d = nUs - mUs;
    if (d < 0n) d = 0n;
    var q = (d * 100n * SCALE) / span;
    var s = q.toString().padStart(DEC + 1, '0');
    return { int: s.slice(0, -DEC), frac: s.slice(-DEC), v: Number(q / 10n ** BigInt(DEC - 6)) / 1e6 };
  }

  /* ---------- build the flat event index ---------- */
  var ALL = []; // {name, us, wiki, desc, date, color, group}
  function addEvent(ev, startUs, group, color) {
    var o = { name: ev.name, us: stamp(ev, startUs), wiki: ev.wiki, desc: ev.desc, date: ev.date, color: color, group: group, src: ev };
    ALL.push(o);
    return o;
  }
  D.panels.forEach(function (p) {
    p.startUs = Y2000_US - BigInt(Math.round(p.startA)) * YEAR_US;
    p.milestones.forEach(function (m) { m.ev = addEvent(m, p.startUs, p.name, p.color); m.ev.panel = p; });
  });
  D.extra.forEach(function (m) { m.ev = addEvent(m, BIG_BANG_US, 'Humanity', '#ff4f9a'); m.ev.panel = D.panels[2]; });
  D.tracks.forEach(function (t) {
    t.events.forEach(function (e) { e.ev = addEvent(e, BIG_BANG_US, t.name, t.color); e.ev.track = t; });
  });
  function findByName(n) { for (var i = 0; i < ALL.length; i++) if (ALL[i].name === n) return ALL[i]; return null; }

  /* ---------- header clock ---------- */
  var nowDateEl = $('#nowDate'), nowTimeEl = $('#nowTime');
  function pad(n, w) { return String(n).padStart(w || 2, '0'); }
  function tickHeader() {
    var t = new Date(nowMs());
    nowDateEl.textContent = t.toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
    nowTimeEl.textContent = pad(t.getHours()) + ':' + pad(t.getMinutes()) + ':' + pad(t.getSeconds()) + '.' + pad(t.getMilliseconds(), 3);
  }

  /* ---------- tabs ---------- */
  var views = {};
  var current = 'clock';
  function show(name, push) {
    if (!$('#view-' + name)) name = 'clock';
    current = name;
    $$('.tabs button').forEach(function (b) { b.setAttribute('aria-selected', b.dataset.view === name ? 'true' : 'false'); });
    $$('.view').forEach(function (v) { v.classList.toggle('is-active', v.id === 'view-' + name); });
    if (views[name] && views[name].show) views[name].show();
    if (push) history.replaceState(null, '', '#' + name);
    var tb = $('.tabs button[data-view="' + name + '"]');
    if (tb && tb.scrollIntoView) tb.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  $$('.tabs button').forEach(function (b) { b.addEventListener('click', function () { show(b.dataset.view, true); window.scrollTo({ top: 0 }); }); });
  window.addEventListener('hashchange', function () { show(location.hash.slice(1)); });

  /* ---------- Cosmological Clock ---------- */
  var live = []; // {m, s, intEl, fracEl, bar, last}
  var shares = [];
  function buildClock() {
    var wrap = $('#panels'), dots = $('#panelDots');
    D.panels.forEach(function (p, pi) {
      var sec = el('section', 'panel ' + p.cls);
      sec.id = 'panel-' + p.id;
      sec.setAttribute('aria-label', p.name + ' panel');
      var head = el('div', 'panel-head');
      var hl = el('div');
      hl.appendChild(el('h2', null, p.name));
      hl.appendChild(el('div', 'panel-span', p.span));
      var share = el('div', 'panel-share');
      var sb = el('b', null, '100%');
      share.appendChild(sb);
      share.appendChild(el('div', null, "share of universe's age"));
      shares.push({ s: p.startUs, el: sb });
      head.appendChild(hl); head.appendChild(share);
      sec.appendChild(head);

      var grid = el('div', 'cards');
      p.milestones.forEach(function (m) {
        var c = el('button', 'card' + (m.now ? ' is-now' : ''));
        c.type = 'button';
        c.setAttribute('aria-label', m.name + ', ' + m.label.toLowerCase() + '. Open details');
        var top = el('div', 'card-top');
        top.appendChild(el('span', 'card-name', m.name));
        top.appendChild(icon(m.icon));
        c.appendChild(top);
        c.appendChild(el('span', 'card-ago', m.label));
        c.appendChild(el('span', 'card-lbl', 'has existed for…'));
        var pct = el('span', 'card-pct');
        var intEl = el('span', 'fix', '');
        var fracEl = el('span', 'tick', '');
        pct.appendChild(intEl); pct.appendChild(fracEl);
        c.appendChild(pct);
        c.appendChild(el('span', 'card-of', p.of));
        var bar = el('span', 'bar'), bi = el('i');
        bar.appendChild(bi); c.appendChild(bar);
        c.addEventListener('click', function () { openSheet(m.ev); });
        grid.appendChild(c);
        live.push({ m: m.ev.us, s: p.startUs, intEl: intEl, fracEl: fracEl, bar: bi, lastFix: '' });
      });
      sec.appendChild(grid);
      sec.appendChild(buildTrace(p));
      wrap.appendChild(sec);

      var db = el('button', pi === 0 ? 'on' : '', p.name);
      db.type = 'button';
      db.style.setProperty('--dc', p.color);
      db.addEventListener('click', function () { wrap.scrollTo({ left: sec.offsetLeft - wrap.offsetLeft - 12, behavior: 'smooth' }); });
      dots.appendChild(db);
    });
    wrap.addEventListener('scroll', function () {
      var i = Math.round(wrap.scrollLeft / Math.max(1, wrap.clientWidth - 20));
      $$('button', dots).forEach(function (b, j) { b.classList.toggle('on', j === i); });
    }, { passive: true });
  }
  function buildTrace(p) {
    var s = sv('svg', { class: 'trace', viewBox: '0 0 300 70', 'aria-hidden': 'true' });
    var n = p.milestones.length, pts = [];
    for (var i = 0; i < n; i++) pts.push([18 + i * (264 / (n - 1)), i % 2 ? 22 : 40]);
    var d = 'M2 40H' + pts[0][0];
    for (i = 1; i < n; i++) {
      var mx = (pts[i - 1][0] + pts[i][0]) / 2;
      d += 'H' + mx + 'V' + pts[i][1] + 'H' + pts[i][0];
    }
    d += 'H298';
    sv('path', { d: d, class: 'base', fill: 'none', 'stroke-width': 1.2 }, s);
    sv('path', { d: d, class: 'flow', fill: 'none', 'stroke-width': 1.6 }, s);
    pts.forEach(function (pt, i) {
      var m = p.milestones[i];
      sv('circle', { cx: pt[0], cy: pt[1], r: 3.6, class: (m.now || i === n - 1) ? 'on' : '', 'stroke-width': 1.4 }, s);
      var t = sv('text', { x: pt[0], y: i % 2 ? 13 : 60, 'text-anchor': 'middle' }, s);
      t.textContent = i === n - 1 && m.now ? 'NOW' : fmtAgoShort(usToYearsAgoAt(m.ev.us, Y2000_US + 26n * YEAR_US));
    });
    return s;
  }
  function tickClock() {
    var n = nowUs();
    for (var i = 0; i < live.length; i++) {
      var L = live[i], p = pctParts(L.m, L.s, n);
      var fix = p.int + '.' + p.frac.slice(0, 8);
      if (fix !== L.lastFix) { L.intEl.textContent = fix; L.lastFix = fix; L.bar.style.width = Math.min(100, p.v) + '%'; }
      L.fracEl.textContent = p.frac.slice(8) + '%';
    }
    for (i = 0; i < shares.length; i++) {
      var q = pctParts(shares[i].s, BIG_BANG_US, n);
      shares[i].el.textContent = q.int + '.' + q.frac.slice(0, 12) + '%';
    }
  }

  /* ---------- Wikipedia ---------- */
  var wikiCache = {};
  function markFetched() {
    var t = new Date();
    var f = $('#fetchedAt');
    f.textContent = t.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    f.setAttribute('datetime', t.toISOString());
  }
  function wikiSummary(title) {
    if (wikiCache[title]) return wikiCache[title];
    var url = 'https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title);
    wikiCache[title] = fetch(url, { headers: { Accept: 'application/json' } }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      markFetched();
      return r.json();
    }).catch(function (e) { delete wikiCache[title]; throw e; });
    return wikiCache[title];
  }

  /* ---------- scale comparisons ---------- */
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var MDAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  /* fraction f of a 365-day year -> {month, day, h, m, s, label} */
  function calendarAt(f) {
    var secs = Math.min(f, 1) * 365 * 86400;
    var day = Math.floor(secs / 86400), rem = secs - day * 86400;
    var mo = 0;
    while (mo < 11 && day >= MDAYS[mo]) { day -= MDAYS[mo]; mo++; }
    var h = Math.floor(rem / 3600), mi = Math.floor((rem % 3600) / 60), s = rem % 60;
    return { month: mo, day: day + 1, h: h, m: mi, s: s, secLeft: 365 * 86400 - secs,
      label: MONTHS[mo].slice(0, 3) + ' ' + (day + 1) + ' at ' + pad(h) + ':' + pad(mi) + ':' + pad(Math.floor(s)) };
  }
  function cosmicFraction(us, n) { return Number(us - BIG_BANG_US) / Number((n || nowUs()) - BIG_BANG_US); }
  function dayClock(us, startUs) {
    var n = nowUs();
    var f = Number(us - startUs) / Number(n - startUs);
    var secs = f * 86400, left = 86400 - secs;
    var h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60), s = secs % 60;
    return { f: f, label: pad(h) + ':' + pad(m) + ':' + pad(Math.floor(s)) + (left < 60 ? ' (' + (left < 0.01 ? left.toPrecision(2) : fmtNum(left, left < 1 ? 3 : 1)) + ' s before midnight)' : '') };
  }
  function scaleLines(ev) {
    var out = [], n = nowUs();
    var c = calendarAt(cosmicFraction(ev.us, n));
    var left = c.secLeft;
    out.push(['If the universe were one year old', 'this happened on ' + c.label + (left < 3600 ? ' — ' + fmtNum(left, left < 10 ? 2 : 0) + ' seconds before midnight' : '') + '.']);
    D.panels.slice(1).forEach(function (p) {
      if (ev.us >= p.startUs) out.push(['If ' + (p.id === 'earth' ? "Earth's 4.54 billion years" : "humanity's ~300,000 years") + ' were one day', 'this happened at ' + dayClock(ev.us, p.startUs).label + '.']);
    });
    var walk = (1 - cosmicFraction(ev.us, n)) * 1000;
    out.push(['On a 1 km walk from the Big Bang to today', 'this sits ' + (walk >= 1 ? fmtNum(walk, 1) + ' m' : walk >= 0.001 ? fmtNum(walk * 1000, 2) + ' mm' : fmtNum(walk * 1e6, 3) + ' µm') + ' from the finish.']);
    return out;
  }

  /* ---------- detail sheet ---------- */
  var sheet = $('#sheet'), back = $('#sheetBack'), body = $('#sheetBody'), lastFocus = null, sheetSeq = 0;
  function closeSheet() {
    sheet.hidden = true; back.hidden = true;
    document.body.style.overflow = '';
    if (lastFocus) lastFocus.focus();
  }
  $('#sheetClose').addEventListener('click', closeSheet);
  back.addEventListener('click', closeSheet);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sheet.hidden) closeSheet(); });

  function openSheet(ev, extra) {
    var seq = ++sheetSeq;
    lastFocus = document.activeElement;
    sheet.style.setProperty('--c', ev.color || '#2fd3a1');
    body.innerHTML = '';
    body.appendChild(el('p', 'eyebrow', (ev.group || 'Event') + (extra && extra.kind ? ' · ' + extra.kind : '')));
    var h = el('h2', null, ev.name); h.id = 'sheetTitle';
    body.appendChild(h);
    var y = agoYears(ev.us);
    body.appendChild(el('p', 'date', (ev.date || evWhen(ev)) + ' · about ' + fmtAgo(y) + ' ago'));
    if (ev.desc) body.appendChild(el('p', 'desc', ev.desc));
    if (ev.panel && ev.src && ev.src.label !== undefined) {
      var p = ev.panel, q = pctParts(ev.us, p.startUs, nowUs());
      body.appendChild(el('p', 'muted', 'Has existed for ' + q.int + '.' + q.frac.slice(0, 10) + '% ' + p.of + ' — since ' + p.origin + '.'));
    }
    var sc = el('div', 'scales');
    scaleLines(ev).forEach(function (l) {
      var d = el('div');
      d.appendChild(el('span', null, l[0] + ', '));
      d.appendChild(el('b', null, l[1]));
      sc.appendChild(d);
    });
    body.appendChild(sc);
    var rel = ev.src && ev.src.related;
    if (rel && rel.length) {
      body.appendChild(el('p', 'muted', 'Also on this stretch of the timeline:'));
      var rw = el('div', 'rel');
      rel.forEach(function (n) {
        var r = findByName(n);
        if (!r) return;
        var b = el('button', null, r.name + ' · ' + (r.src.y || ''));
        b.type = 'button';
        b.addEventListener('click', function () { openSheet(r); });
        rw.appendChild(b);
      });
      body.appendChild(rw);
    }
    if (extra && extra.text) body.appendChild(el('p', 'desc', extra.text));
    var wk = el('div', 'wiki');
    wk.appendChild(el('p', 'muted', ev.wiki ? 'Loading Wikipedia summary…' : ''));
    body.appendChild(wk);
    sheet.hidden = false; back.hidden = false;
    document.body.style.overflow = 'hidden';
    sheet.scrollTop = 0;
    $('#sheetClose').focus();
    if (!ev.wiki) return;
    wikiSummary(ev.wiki).then(function (j) {
      if (seq !== sheetSeq) return;
      wk.innerHTML = '';
      var img = j.originalimage || j.thumbnail;
      if (img && img.source) {
        var im = el('img');
        im.src = (j.thumbnail && j.thumbnail.source) || img.source;
        im.alt = j.title || ev.name;
        im.loading = 'lazy';
        wk.appendChild(im);
      }
      wk.appendChild(el('h3', null, j.title || ev.name));
      wk.appendChild(el('p', null, j.extract || ''));
      var href = j.content_urls && j.content_urls.desktop && j.content_urls.desktop.page;
      if (href) {
        var a = el('a', null, 'Read on Wikipedia →');
        a.href = href; a.target = '_blank'; a.rel = 'noopener';
        wk.appendChild(a);
      }
    }).catch(function () {
      if (seq !== sheetSeq) return;
      wk.innerHTML = '';
      wk.appendChild(el('p', 'muted', 'Wikipedia summary unavailable right now (offline?).'));
      var a = el('a', null, 'Open on Wikipedia →');
      a.href = 'https://en.wikipedia.org/wiki/' + encodeURIComponent(ev.wiki);
      a.target = '_blank'; a.rel = 'noopener';
      wk.appendChild(a);
    });
  }

  function evWhen(ev) {
    var s = ev.src || {};
    if (s.y === 'now') return 'Today';
    if (typeof s.y === 'number') return (s.y < 0 ? (-s.y) + ' BCE' : s.y + ' CE') + (s.m ? '' : (s.y < 1000 ? ' (approx.)' : ''));
    return '~' + fmtAgo(agoYears(ev.us)) + ' ago';
  }

  /* ---------- Timelines ---------- */
  var TXT = '#e8edf3', TXT2 = '#8b97a6', GRID = '#1a222d';
  var scaleMode = 'log';
  var tls = [];
  function tlTransform(t) {
    if (scaleMode === 'linear') return { f: function (a) { return -a; }, inv: function (u) { return -u; } };
    if (t.id === 'cosmos') return { f: function (a) { return Math.log10(Math.max(0, 13.8e9 - a) + 1); }, inv: function (u) { return 13.8e9 - (Math.pow(10, u) - 1); } };
    return { f: function (a) { return -Math.log10(a + 1); }, inv: function (u) { return Math.pow(10, -u) - 1; } };
  }
  function niceStep(span, n) {
    var raw = span / n, p = Math.pow(10, Math.floor(Math.log10(raw))), r = raw / p;
    return (r < 1.5 ? 1 : r < 3.5 ? 2 : r < 7.5 ? 5 : 10) * p;
  }
  function calLabel(a) {
    var y = Math.round(new Date().getUTCFullYear() - a);
    return y <= 0 ? (1 - y) + ' BCE' : String(y);
  }
  function buildTimelines() {
    var host = $('#timelines');
    D.tracks.forEach(function (t) {
      var box = el('div', 'tl');
      var hd = el('div', 'tl-head');
      hd.appendChild(el('h2', null, t.name));
      var note = el('span');
      hd.appendChild(note);
      box.appendChild(hd);
      var cv = el('canvas');
      cv.tabIndex = 0;
      cv.setAttribute('role', 'img');
      cv.setAttribute('aria-label', t.name + ' timeline: ' + t.events.map(function (e) { return e.name; }).join(', ') + '. Arrow keys pan, plus and minus zoom.');
      if (t.bands) cv.style.height = '230px';
      box.appendChild(cv);
      host.appendChild(box);
      var T = { t: t, cv: cv, note: note, hits: [], v0: 0, v1: 1 };
      t.events.forEach(function (e) { e.ago = Math.max(0, agoYears(e.ev.us)); });
      tls.push(T);
      bindTimeline(T);
    });
    $$('#scaleSeg button').forEach(function (b) {
      b.addEventListener('click', function () {
        scaleMode = b.dataset.scale;
        $$('#scaleSeg button').forEach(function (x) { x.classList.toggle('on', x === b); });
        tls.forEach(resetTl);
      });
    });
    $('#tlReset').addEventListener('click', function () { tls.forEach(resetTl); });
    if (window.ResizeObserver) new ResizeObserver(function () { if (current === 'timelines') tls.forEach(drawTl); }).observe(host);
  }
  function tlDomain(T) {
    var tr = tlTransform(T.t), us = T.t.events.map(function (e) { return tr.f(e.ago); });
    if (T.t.bands) T.t.bands.forEach(function (b) { us.push(tr.f(b[2] * 1e6)); us.push(tr.f(b[3] * 1e6)); });
    var lo = Math.min.apply(null, us), hi = Math.max.apply(null, us), pd = (hi - lo) * 0.04 || 1;
    return [lo - pd, hi + pd];
  }
  function resetTl(T) { var d = tlDomain(T); T.v0 = d[0]; T.v1 = d[1]; drawTl(T); }
  function clampTl(T) {
    var d = tlDomain(T), full = d[1] - d[0], w = T.v1 - T.v0;
    var minW = full * 1e-7;
    if (w > full) { T.v0 = d[0]; T.v1 = d[1]; return; }
    if (w < minW) { var c = (T.v0 + T.v1) / 2; T.v0 = c - minW / 2; T.v1 = c + minW / 2; w = minW; }
    if (T.v0 < d[0]) { T.v0 = d[0]; T.v1 = d[0] + w; }
    if (T.v1 > d[1]) { T.v1 = d[1]; T.v0 = d[1] - w; }
  }
  function zoomTl(T, factor, fx) {
    var u = T.v0 + fx * (T.v1 - T.v0);
    T.v0 = u - (u - T.v0) * factor; T.v1 = u + (T.v1 - u) * factor;
    clampTl(T); drawTl(T);
  }
  function bindTimeline(T) {
    var cv = T.cv, ptrs = {}, start = null, pinch = null;
    cv.addEventListener('wheel', function (e) {
      e.preventDefault();
      var r = cv.getBoundingClientRect();
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        var du = e.deltaX / r.width * (T.v1 - T.v0);
        T.v0 += du; T.v1 += du; clampTl(T); drawTl(T);
      } else zoomTl(T, Math.exp(e.deltaY * 0.0015), (e.clientX - r.left) / r.width);
    }, { passive: false });
    cv.addEventListener('pointerdown', function (e) {
      cv.setPointerCapture(e.pointerId);
      ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
      var ids = Object.keys(ptrs);
      if (ids.length === 1) start = { x: e.clientX, y: e.clientY, t: Date.now(), v0: T.v0, v1: T.v1 };
      if (ids.length === 2) {
        var a = ptrs[ids[0]], b = ptrs[ids[1]];
        pinch = { d: Math.abs(a.x - b.x) || 1, v0: T.v0, v1: T.v1, mid: (a.x + b.x) / 2 };
        start = null;
      }
    });
    cv.addEventListener('pointermove', function (e) {
      if (!ptrs[e.pointerId]) return;
      ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
      var r = cv.getBoundingClientRect(), ids = Object.keys(ptrs);
      if (ids.length === 2 && pinch) {
        var a = ptrs[ids[0]], b = ptrs[ids[1]], d = Math.abs(a.x - b.x) || 1;
        var w0 = pinch.v1 - pinch.v0, fx = (pinch.mid - r.left) / r.width, u = pinch.v0 + fx * w0, w = w0 * pinch.d / d;
        var mid = (a.x + b.x) / 2, fx2 = (mid - r.left) / r.width;
        T.v0 = u - fx2 * w; T.v1 = T.v0 + w; clampTl(T); drawTl(T);
      } else if (start) {
        var du = -(e.clientX - start.x) / r.width * (start.v1 - start.v0);
        T.v0 = start.v0 + du; T.v1 = start.v1 + du; clampTl(T); drawTl(T);
      }
    });
    function up(e) {
      if (start && Math.abs(e.clientX - start.x) < 6 && Math.abs(e.clientY - start.y) < 6 && Date.now() - start.t < 500) {
        var r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, best = null, bd = 22;
        T.hits.forEach(function (h) { var d = Math.hypot(h.x - x, (h.y - y) * 0.6); if (d < bd) { bd = d; best = h; } });
        if (best) openSheet(best.ev);
      }
      delete ptrs[e.pointerId];
      if (Object.keys(ptrs).length < 2) pinch = null;
      if (!Object.keys(ptrs).length) start = null;
    }
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('keydown', function (e) {
      var w = T.v1 - T.v0;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { var du = (e.key === 'ArrowLeft' ? -1 : 1) * w * 0.15; T.v0 += du; T.v1 += du; clampTl(T); drawTl(T); }
      else if (e.key === '+' || e.key === '=') zoomTl(T, 0.7, 0.5);
      else if (e.key === '-' || e.key === '_') zoomTl(T, 1.4, 0.5);
      else return;
      e.preventDefault();
    });
  }
  function drawTl(T) {
    var cv = T.cv, t = T.t, W = cv.clientWidth, H = cv.clientHeight;
    if (!W) return;
    var dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    var g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    var tr = tlTransform(t), X = function (u) { return (u - T.v0) / (T.v1 - T.v0) * W; };
    var axisY = H - 40;
    var log = scaleMode === 'log', cosmic = t.id === 'cosmos';
    T.note.textContent = (log ? 'log scale · ' + (cosmic ? 'time after the Big Bang' : 'years ago') : 'linear scale · years ago');
    /* ticks */
    g.font = '12px ui-monospace, Menlo, Consolas, monospace';
    g.textAlign = 'center'; g.textBaseline = 'top';
    var ticks = [];
    if (!log) {
      var aL = tr.inv(T.v0), aR = tr.inv(T.v1), step = niceStep(aL - aR, Math.max(2, W / 110));
      for (var a = Math.ceil(aR / step) * step; a <= aL; a += step) ticks.push(a);
      ticks.forEach(function (a) {
        var x = X(tr.f(a));
        g.strokeStyle = GRID; g.beginPath(); g.moveTo(x, 8); g.lineTo(x, axisY); g.stroke();
        g.fillStyle = TXT2;
        var lab = (t.id === 'civ' || t.id === 'sci') && a < 2e4 ? calLabel(a) : (a === 0 ? 'now' : fmtAgoShort(a) + ' ago');
        g.fillText(lab, x, axisY + 10);
      });
    } else {
      var uA = Math.min(T.v0, T.v1), uB = Math.max(T.v0, T.v1);
      var kStep = Math.max(1, Math.ceil((uB - uA) / Math.max(2, W / 90)));
      for (var k = Math.floor(cosmic ? uA : -uB) - 1; k <= Math.ceil(cosmic ? uB : -uA) + 1; k += 1) {
        if (k % kStep) continue;
        var val = Math.pow(10, k), u = cosmic ? Math.log10(val + 1) : -Math.log10(val + 1);
        var x2 = X(u);
        if (x2 < -20 || x2 > W + 20 || k < 0) continue;
        g.strokeStyle = GRID; g.beginPath(); g.moveTo(x2, 8); g.lineTo(x2, axisY); g.stroke();
        g.fillStyle = TXT2;
        g.fillText(cosmic ? '+' + fmtAgoShort(val) + ' yr' : (k === 0 ? '1 yr ago' : fmtAgoShort(val) + ' ago'), x2, axisY + 10);
      }
    }
    g.strokeStyle = t.color; g.globalAlpha = 0.7; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(0, axisY); g.lineTo(W, axisY); g.stroke();
    g.globalAlpha = 1; g.lineWidth = 1;
    T.hits = [];
    var rowsTop = 14;
    /* geology bands */
    if (t.bands) {
      var bandTop = 62, bh = 34;
      t.bands.forEach(function (b) {
        var x0 = X(tr.f(b[2] * 1e6)), x1 = X(tr.f(b[3] * 1e6)), y = axisY - 4 - bh * (3 - b[0]);
        if (x1 < 0 || x0 > W) return;
        var hue = [32, 160, 330][b[0]];
        g.fillStyle = 'hsla(' + (hue + b[2] % 40) + ',55%,' + (22 + (b[0] * 6)) + '%,0.85)';
        g.fillRect(x0, y, Math.max(1, x1 - x0 - 1), bh - 3);
        var cx = Math.max(x0, 0), cw = Math.min(x1, W) - cx;
        g.font = '12px system-ui, sans-serif';
        if (g.measureText(b[1]).width + 8 < cw) {
          g.fillStyle = TXT; g.textAlign = 'left'; g.textBaseline = 'middle';
          g.fillText(b[1], cx + 4, y + (bh - 3) / 2);
        }
      });
      rowsTop = 14; axisY = bandTop - 6;
    }
    /* events */
    var rowH = 20, nRows = Math.floor((axisY - rowsTop - 10) / rowH);
    if (t.bands) nRows = 2;
    var ends = [];
    var evs = t.events.map(function (e) { return { e: e, x: X(tr.f(e.ago)) }; }).sort(function (a, b) { return a.x - b.x; });
    g.font = '12px system-ui, sans-serif'; g.textBaseline = 'middle';
    evs.forEach(function (o) {
      if (o.x < -100 || o.x > W + 100) return;
      var w = g.measureText(o.e.name).width, row = -1;
      for (var r = 0; r < nRows; r++) if ((ends[r] == null || ends[r] < o.x - 6)) { row = r; break; }
      var baseY = t.bands ? 56 : axisY;
      var ly = row < 0 ? null : (t.bands ? rowsTop + row * rowH : axisY - 14 - row * rowH);
      g.strokeStyle = t.color; g.globalAlpha = 0.45;
      g.beginPath(); g.moveTo(o.x, baseY); g.lineTo(o.x, ly != null ? ly + 7 : baseY - 6); g.stroke();
      g.globalAlpha = 1;
      g.fillStyle = t.color; g.beginPath(); g.arc(o.x, baseY, 4, 0, 7); g.fill();
      g.shadowColor = t.color; g.shadowBlur = 8; g.fill(); g.shadowBlur = 0;
      T.hits.push({ x: o.x, y: baseY, ev: o.e.ev });
      if (row >= 0) {
        ends[row] = o.x + w + 8;
        g.fillStyle = TXT; g.textAlign = 'left';
        g.fillText(o.e.name, o.x + 4, ly);
        T.hits.push({ x: o.x + w / 2, y: ly, ev: o.e.ev });
      }
    });
  }
  views.timelines = { show: function () { requestAnimationFrame(function () { tls.forEach(function (T) { if (T.v1 === 1 && T.v0 === 0) resetTl(T); else drawTl(T); }); }); } };

  /* ---------- Compare ---------- */
  var STORY = { cosmos: "the universe's story", life: 'the history of life', civ: 'civilization', sci: 'science & invention', geo: "Earth's story" };
  var cmp = { a: 'geo', b: 'civ', mode: 'abs', custom: { a: [13.8e9, 4.54e9], b: [5200, 0] } };
  function fmtPct(p) {
    if (p >= 10) return fmtNum(p, 1) + '%';
    if (p >= 1) return fmtNum(p, 2) + '%';
    var dp = Math.min(14, Math.ceil(-Math.log10(p)) + 1);
    return p.toFixed(dp) + '%';
  }
  function uniqueEvents() {
    var seen = {}, out = [];
    ALL.forEach(function (e) { if (!seen[e.name]) { seen[e.name] = 1; out.push(e); } });
    return out.sort(function (a, b) { return a.us < b.us ? -1 : a.us > b.us ? 1 : 0; });
  }
  function seriesFor(key, which) {
    if (key === 'custom') {
      var r = cmp.custom[which], hi = Math.max(r[0], r[1]), lo = Math.min(r[0], r[1]);
      var evs = uniqueEvents().filter(function (e) { var a = agoYears(e.us); return a <= hi && a >= lo; })
        .map(function (e) { return { name: e.name, ago: Math.max(0, agoYears(e.us)), ev: e }; });
      return { id: 'custom', name: 'Custom: ' + fmtAgoShort(hi) + '–' + (lo ? fmtAgoShort(lo) : 'now') + ' yrs ago', label: 'the span from ' + fmtAgo(hi) + ' ago to ' + (lo ? fmtAgo(lo) + ' ago' : 'now'), color: which === 'a' ? '#f5a623' : '#ff4f9a', hi: hi, lo: lo, events: evs };
    }
    var t = D.tracks.filter(function (x) { return x.id === key; })[0];
    var ev = t.events.map(function (e) { return { name: e.name, ago: Math.max(0, agoYears(e.ev.us)), ev: e.ev }; });
    var ag = ev.map(function (e) { return e.ago; });
    if (t.bands) { ag.push(4.54e9); ag.push(0); }
    return { id: t.id, name: t.name, label: STORY[t.id], color: t.color, hi: Math.max.apply(null, ag), lo: Math.min.apply(null, ag), events: ev };
  }
  function buildCompare() {
    var c = $('#cmpControls');
    function picker(which) {
      var lab = el('label', null, which === 'a' ? 'Timeline A' : 'Timeline B');
      var s = el('select');
      D.tracks.forEach(function (t) { var o = el('option', null, t.name); o.value = t.id; s.appendChild(o); });
      var oc = el('option', null, 'Custom range…'); oc.value = 'custom'; s.appendChild(oc);
      s.value = cmp[which];
      var cu = el('span', 'cmp-custom');
      var i1 = el('input'), i2 = el('input');
      i1.inputMode = i2.inputMode = 'decimal';
      i1.value = String(cmp.custom[which][0]); i2.value = String(cmp.custom[which][1]);
      i1.setAttribute('aria-label', 'From, years ago'); i2.setAttribute('aria-label', 'To, years ago');
      cu.appendChild(i1); cu.appendChild(el('span', 'muted', '→')); cu.appendChild(i2); cu.appendChild(el('span', 'muted', 'yrs ago'));
      cu.hidden = s.value !== 'custom';
      s.addEventListener('change', function () { cmp[which] = s.value; cu.hidden = s.value !== 'custom'; drawCompare(); });
      function upd() {
        var a = parseFloat(i1.value), b = parseFloat(i2.value);
        if (isFinite(a) && isFinite(b) && a !== b && a >= 0 && b >= 0 && Math.max(a, b) <= 13.8e9) { cmp.custom[which] = [a, b]; drawCompare(); }
      }
      i1.addEventListener('change', upd); i2.addEventListener('change', upd);
      lab.appendChild(s); lab.appendChild(cu);
      return lab;
    }
    c.appendChild(picker('a')); c.appendChild(picker('b'));
    var seg = el('div', 'seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Alignment');
    [['abs', 'Same absolute time'], ['norm', 'Normalized 0–100%']].forEach(function (m) {
      var b = el('button', m[0] === cmp.mode ? 'on' : '', m[1]); b.type = 'button';
      b.addEventListener('click', function () { cmp.mode = m[0]; $$('button', seg).forEach(function (x) { x.classList.toggle('on', x === b); }); drawCompare(); });
      seg.appendChild(b);
    });
    c.appendChild(seg);
    buildGap();
  }
  function drawCompare() {
    var A = seriesFor(cmp.a, 'a'), B = seriesFor(cmp.b, 'b');
    var stage = $('#cmpStage');
    var W = Math.max(300, Math.min(1200, stage.clientWidth - 18 || 1000)), H = 330, yA = 100, yB = 250, L = 16, R = W - 16;
    stage.innerHTML = '';
    var s = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': A.name + ' compared with ' + B.name }, stage);
    var abs = cmp.mode === 'abs';
    var gHi = Math.max(A.hi, B.hi), gLo = Math.min(A.lo, B.lo);
    function xAbs(a) { return L + (gHi - a) / ((gHi - gLo) || 1) * (R - L); }
    function xOf(S, a) { return abs ? xAbs(a) : L + (S.hi - a) / ((S.hi - S.lo) || 1) * (R - L); }
    var big = (A.hi - A.lo) >= (B.hi - B.lo) ? A : B, small = big === A ? B : A;
    var yBig = big === A ? yA : yB, ySmall = big === A ? yB : yA;
    /* funnel: where the smaller span sits inside the larger */
    if (!abs) {
      var fx0 = xOf(big, Math.min(big.hi, small.hi)), fx1 = xOf(big, Math.max(big.lo, small.lo));
      var sx0 = xOf(small, Math.min(big.hi, small.hi)), sx1 = xOf(small, Math.max(big.lo, small.lo));
      if (fx1 >= fx0 && small.hi > big.lo && small.lo < big.hi) {
        sv('polygon', { points: [fx0, yBig, fx1 + 0.6, yBig, sx1, ySmall, sx0, ySmall].join(' '), fill: small.color, 'fill-opacity': 0.08, stroke: small.color, 'stroke-opacity': 0.35, 'stroke-dasharray': '3 4' }, s);
      }
    }
    var simul = [];
    var tol = Math.max((Math.min(A.hi - A.lo, B.hi - B.lo)) * 0.015, 1);
    A.events.forEach(function (ea) {
      B.events.forEach(function (eb) {
        var d = Math.abs(ea.ago - eb.ago);
        if (d <= tol) simul.push({ a: ea, b: eb, d: d });
      });
    });
    simul.sort(function (p, q) { return p.d - q.d; });
    var usedA = {}, usedB = {}, conn = [];
    simul.forEach(function (p) { if (!usedA[p.a.name] && !usedB[p.b.name] && conn.length < 10) { usedA[p.a.name] = usedB[p.b.name] = 1; conn.push(p); } });
    conn.forEach(function (p) {
      sv('line', { x1: xOf(A, p.a.ago), y1: yA, x2: xOf(B, p.b.ago), y2: yB, stroke: '#e8edf3', 'stroke-opacity': 0.5, 'stroke-dasharray': '2 4' }, s);
    });
    [[A, yA, -1], [B, yB, 1]].forEach(function (row) {
      var S = row[0], y = row[1], dir = row[2];
      sv('line', { x1: L, y1: y, x2: R, y2: y, stroke: '#1a222d', 'stroke-width': 2 }, s);
      var x0 = xOf(S, S.hi), x1 = xOf(S, S.lo);
      sv('line', { x1: x0, y1: y, x2: Math.max(x1, x0 + 2), y2: y, stroke: S.color, 'stroke-width': 4, 'stroke-linecap': 'round' }, s);
      var title = sv('text', { x: L, y: y + (dir < 0 ? -78 : 72), fill: S.color, 'font-size': 15, 'font-weight': 600 }, s);
      title.textContent = S.name.toUpperCase() + ' · ' + fmtAgo(S.hi - S.lo);
      if (abs && x1 - x0 < 30) {
        var tx = sv('text', { x: Math.min(x0, R - 4), y: y - dir * 30, fill: S.color, 'font-size': 14, 'text-anchor': x0 > W / 2 ? 'end' : 'start' }, s);
        tx.textContent = (x0 > W / 2 ? S.name + ' is this sliver ↘' : '↙ ' + S.name + ' is this sliver');
      }
      var evs = S.events.slice().sort(function (p, q) { return xOf(S, p.ago) - xOf(S, q.ago); }), ends = [];
      evs.forEach(function (e) {
        var x = xOf(S, e.ago);
        var c = sv('circle', { cx: x, cy: y, r: 5, fill: S.color, style: 'cursor:pointer' }, s);
        c.addEventListener('click', function () { openSheet(e.ev); });
        var tt = sv('title', {}, c); tt.textContent = e.name;
        var w = e.name.length * 7.4, row2 = -1;
        for (var r = 0; r < 3; r++) if (ends[r] == null || ends[r] < x - 4) { row2 = r; break; }
        if (row2 < 0) return;
        ends[row2] = x + w + 6;
        var ly = y + dir * (16 + row2 * 17);
        sv('line', { x1: x, y1: y, x2: x, y2: ly + (dir < 0 ? 4 : -10), stroke: S.color, 'stroke-opacity': 0.4 }, s);
        var t = sv('text', { x: x + 3, y: ly, fill: '#e8edf3', 'font-size': 13, style: 'cursor:pointer' }, s);
        t.textContent = e.name;
        t.addEventListener('click', function () { openSheet(e.ev); });
      });
    });
    var cap = el('p', 'muted cmp-cap');
    stage.appendChild(cap);
    cap.textContent = abs ? 'Shared linear axis: ' + fmtAgo(gHi) + ' ago → ' + (gLo > 0 ? fmtAgo(gLo) + ' ago' : 'now') + ' · dashed lines join events within ' + fmtAgo(tol) + ' of each other'
      : 'Each row stretched to 0–100% of its own span · the funnel shows where the shorter span sits in the longer';
    /* insight */
    var share = (small.hi - small.lo) / (big.hi - big.lo) * 100;
    var msg;
    if (small.lo <= big.lo + (big.hi - big.lo) * 0.01 && small.hi <= big.hi) msg = 'All of ' + small.label + ' (' + fmtAgo(small.hi - small.lo) + ') fits in the last ' + fmtPct(share) + ' of ' + big.label + '.';
    else if (small.hi <= big.hi && small.lo >= big.lo) msg = small.label.charAt(0).toUpperCase() + small.label.slice(1) + ' spans just ' + fmtPct(share) + ' of ' + big.label + '.';
    else msg = small.label.charAt(0).toUpperCase() + small.label.slice(1) + ' is ' + fmtPct(share) + ' as long as ' + big.label + '.';
    var wr = findByName('Writing'), earthUs = D.panels[1].startUs;
    var wShare = Number(nowUs() - wr.us) / Number(nowUs() - earthUs) * 100;
    msg += ' For scale: all of written history fits in the last ' + fmtPct(wShare) + " of Earth's story.";
    if (conn.length) msg += ' ' + conn.length + ' pair' + (conn.length > 1 ? 's' : '') + ' of events line up in time, like ' + conn[0].a.name + ' and ' + conn[0].b.name + '.';
    $('#cmpInsight').textContent = msg;
  }
  /* gap between events */
  function buildGap() {
    var host = $('#gapPick'), evs = uniqueEvents(), sels = [];
    [['Event', 'Cleopatra born'], ['compared with', 'Great Pyramid built'], ['and', 'Moon landing']].forEach(function (d) {
      var lab = el('label', null, d[0]), s = el('select'), groups = {};
      evs.forEach(function (e, i) {
        var g = groups[e.group];
        if (!g) { g = groups[e.group] = document.createElement('optgroup'); g.label = e.group; s.appendChild(g); }
        var o = el('option', null, e.name + ' — ' + (e.src && typeof e.src.y === 'number' ? evWhen(e) : '~' + fmtAgo(agoYears(e.us)) + ' ago'));
        o.value = String(i);
        if (e.name === d[1]) o.selected = true;
        g.appendChild(o);
      });
      s.addEventListener('change', drawGap);
      lab.appendChild(s); host.appendChild(lab); sels.push(s);
    });
    function drawGap() {
      var A = evs[+sels[0].value], B = evs[+sels[1].value], C = evs[+sels[2].value];
      var out = $('#gapOut');
      out.innerHTML = '';
      var yr = function (e) { return agoYears(e.us); };
      var gAB = Math.abs(yr(A) - yr(B)), gAC = Math.abs(yr(A) - yr(C));
      out.appendChild(el('div', 'big', fmtAgo(gAB) + ' between ' + A.name + ' and ' + B.name));
      var bar = el('div', 'gap-bar'); bar.appendChild(el('div', 'ln'));
      var pts = [A, B, C], hi = Math.max(yr(A), yr(B), yr(C)), lo = Math.min(yr(A), yr(B), yr(C));
      var cols = ['#2fd3a1', '#f5a623', '#ff4f9a'];
      pts.forEach(function (p, i) {
        var d = el('div', 'pt'), f = hi === lo ? 0.5 : (hi - yr(p)) / (hi - lo);
        d.style.left = (4 + f * 92) + '%'; d.style.borderColor = cols[i];
        var b = el('b', null, ['A', 'B', 'C'][i]); b.style.color = cols[i];
        d.appendChild(b); bar.appendChild(d);
      });
      out.appendChild(bar);
      if (A !== C && B !== C && A !== B) {
        var near = gAB < gAC ? B : C, far = near === B ? C : B, gn = Math.min(gAB, gAC), gf = Math.max(gAB, gAC);
        out.appendChild(el('div', 'fact', A.name + ' is closer in time to ' + near.name + ' (' + fmtAgo(gn) + ') than to ' + far.name + ' (' + fmtAgo(gf) + ')' + (gn > 0 ? ' — the farther gap is ' + fmtNum(gf / gn, gf / gn < 10 ? 2 : 0) + '× longer.' : '.')));
      }
      var BB = Math.abs(yr(B) - yr(C));
      out.appendChild(el('p', 'muted', 'Gap ' + B.name + ' ↔ ' + C.name + ': ' + fmtAgo(BB) + '. On the Cosmic Calendar, A–B spans ' + fmtNum(gAB / 13.8e9 * 365 * 86400, gAB < 1e5 ? 2 : 0) + ' seconds.'));
    }
    drawGap();
  }
  views.compare = { show: drawCompare };

  /* ---------- Cosmic Calendar ---------- */
  function calButton(e, label) {
    var b = el('button', 'cal-ev');
    b.type = 'button';
    b.appendChild(el('b', null, label));
    b.appendChild(document.createTextNode(e.name));
    b.addEventListener('click', function () { openSheet(e); });
    return b;
  }
  function buildCalendar() {
    var n = nowUs();
    var evs = uniqueEvents().map(function (e) { return { e: e, c: calendarAt(cosmicFraction(e.us, n)) }; });
    var host = $('#months');
    MONTHS.forEach(function (mn, mo) {
      var box = el('div', 'month' + (mo === 11 ? ' dec' : ''));
      box.appendChild(el('h3', null, mn.toUpperCase()));
      var grid = el('div', 'mgrid'), inMonth = evs.filter(function (x) { return x.c.month === mo; });
      var days = {};
      inMonth.forEach(function (x) { days[x.c.day] = 1; });
      for (var d = 1; d <= MDAYS[mo]; d++) {
        var i = el('i', days[d] ? 'ev' : '');
        i.title = mn + ' ' + d;
        grid.appendChild(i);
      }
      box.appendChild(grid);
      var list = mo === 11 ? inMonth.filter(function (x) { return x.c.day < 31; }) : inMonth;
      list.forEach(function (x) { box.appendChild(calButton(x.e, mn.slice(0, 3) + ' ' + x.c.day)); });
      if (mo === 11) {
        var rest = inMonth.length - list.length;
        if (rest) box.appendChild(el('p', 'muted', '+ ' + rest + ' events on Dec 31 ↓'));
      }
      if (!list.length && mo !== 11) box.appendChild(el('p', 'muted', 'Galaxies keep forming.'));
      host.appendChild(box);
    });
    var dec = evs.filter(function (x) { return x.c.month === 11 && x.c.day === 31; });
    var hours = $('#dec31');
    for (var h = 0; h < 24; h++) {
      var inH = dec.filter(function (x) { return x.c.h === h && !(h === 23 && x.c.m === 59); });
      var hb = el('div', 'hour' + (inH.length ? ' has' : ''));
      hb.appendChild(el('h3', null, pad(h) + ':00'));
      inH.forEach(function (x) { hb.appendChild(calButton(x.e, pad(x.c.h) + ':' + pad(x.c.m))); });
      if (h === 23) hb.appendChild(el('p', 'muted', '23:59 — see the last minute ↓'));
      hours.appendChild(hb);
    }
    var lm = $('#lastmin');
    dec.filter(function (x) { return x.c.h === 23 && x.c.m === 59; }).forEach(function (x) {
      var r = el('div', 'row');
      r.appendChild(el('span', 't', '23:59:' + pad(Math.floor(x.c.s)) + '.' + pad(Math.floor((x.c.s % 1) * 100))));
      r.appendChild(calButton(x.e, ''));
      lm.appendChild(r);
    });
    lm.appendChild(el('p', 'muted', 'Midnight is now. The whole of recorded history fills roughly the last 12 seconds.'));
  }

  /* ---------- Today (Wikipedia "On this day") ---------- */
  var today = { key: '', data: null, cat: 'selected' };
  function dayKey() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  var HUMAN_SPAN = 3e5;
  function humPos(ago) { return 1 - Math.log10(Math.max(0, ago) + 1) / Math.log10(HUMAN_SPAN + 1); }
  function loadToday(force) {
    var key = dayKey();
    if (!force && today.key === key && today.data) return;
    today.key = key;
    var d = new Date();
    $('#todayTitle').textContent = 'On this day · ' + d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
    var cached = null;
    try { cached = JSON.parse(localStorage.getItem('chronos-otd') || 'null'); } catch (e) { cached = null; }
    if (cached && cached.key === key) { today.data = cached.data; renderToday(); return; }
    $('#todayList').innerHTML = '';
    $('#todayList').appendChild(el('p', 'muted', 'Loading from Wikipedia…'));
    var url = 'https://api.wikimedia.org/feed/v1/wikipedia/en/onthisday/all/' + pad(d.getMonth() + 1) + '/' + pad(d.getDate());
    fetch(url, { headers: { Accept: 'application/json' } }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (j) {
      markFetched();
      today.data = j;
      try { localStorage.setItem('chronos-otd', JSON.stringify({ key: key, data: j })); } catch (e) { /* storage full */ }
      renderToday();
    }).catch(function () {
      today.key = '';
      var L = $('#todayList');
      L.innerHTML = '';
      L.appendChild(el('p', 'muted', 'Could not reach Wikipedia right now. Check your connection — CHRONOS will retry automatically.'));
      var b = el('button', 'tbtn', 'Retry now'); b.type = 'button';
      b.addEventListener('click', function () { loadToday(true); });
      L.appendChild(b);
    });
  }
  function renderToday() {
    var j = today.data || {}, seg = $('#todaySeg');
    seg.innerHTML = '';
    [['selected', 'Selected'], ['events', 'Events'], ['births', 'Births'], ['deaths', 'Deaths']].forEach(function (c) {
      if (!j[c[0]] || !j[c[0]].length) return;
      var b = el('button', c[0] === today.cat ? 'on' : '', c[1] + ' · ' + j[c[0]].length); b.type = 'button';
      b.addEventListener('click', function () { today.cat = c[0]; renderToday(); });
      seg.appendChild(b);
    });
    var items = (j[today.cat] || []).slice().sort(function (a, b) { return b.year - a.year; });
    var yNow = new Date().getFullYear();
    /* strip: the Humanity timeline on a log scale */
    var st = $('#todayStrip');
    st.innerHTML = '';
    var W = Math.max(300, st.clientWidth - 24 || 1000), ends = [];
    var s = sv('svg', { viewBox: '0 0 ' + W + ' 90', role: 'img', 'aria-label': items.length + ' items placed on the Humanity timeline' }, st);
    var X = function (ago) { return 10 + humPos(ago) * (W - 20); };
    sv('line', { x1: 10, y1: 50, x2: W - 10, y2: 50, stroke: '#ff4f9a', 'stroke-opacity': 0.6 }, s);
    items.forEach(function (it) { sv('line', { x1: X(yNow - it.year), y1: 38, x2: X(yNow - it.year), y2: 62, stroke: '#ff4f9a', 'stroke-opacity': 0.55 }, s); });
    [{ name: 'First humans', ev: { us: D.panels[2].startUs } }].concat(D.panels[2].milestones).forEach(function (m, i) {
      var x = X(agoYears(m.ev.us));
      sv('circle', { cx: x, cy: 50, r: 3, fill: '#05070a', stroke: '#e8edf3' }, s);
      var w = m.name.length * 7 + 8, row = -1;
      for (var r = 0; r < 2; r++) if (ends[r] == null || ends[r] < x - w / 2) { row = r; break; }
      if (row < 0 || x - w / 2 < 0 || x + w / 2 > W) return;
      ends[row] = x + w / 2;
      var t = sv('text', { x: x, y: row ? 80 : 26, 'text-anchor': 'middle' }, s);
      t.textContent = m.name;
    });
    var L = $('#todayList');
    L.innerHTML = '';
    if (!items.length) { L.appendChild(el('p', 'muted', 'Nothing in this category today.')); return; }
    items.forEach(function (it) {
      var row = el('article', 'tday');
      row.appendChild(el('span', 'yr', it.year < 0 ? (-it.year) + ' BCE' : String(it.year)));
      var main = el('div');
      var page = it.pages && it.pages[0];
      var top = el('div', 'img');
      if (page && page.thumbnail && page.thumbnail.source) {
        var im = el('img'); im.src = page.thumbnail.source; im.alt = ''; im.loading = 'lazy';
        top.appendChild(im);
      }
      top.appendChild(el('p', null, it.text));
      main.appendChild(top);
      var ago = yNow - it.year;
      var pos = el('div', 'pos'), dot = el('i');
      dot.style.left = (humPos(ago) * 100) + '%';
      pos.appendChild(dot); main.appendChild(pos);
      var info = el('small', null, fmtAgo(ago) + ' ago · the last ' + fmtPct(ago / HUMAN_SPAN * 100) + ' of humanity · ');
      main.appendChild(info);
      if (page) {
        var a = el('a', null, (page.normalizedtitle || page.title || 'Wikipedia').replace(/_/g, ' ') + ' →');
        a.href = (page.content_urls && page.content_urls.desktop && page.content_urls.desktop.page) || ('https://en.wikipedia.org/wiki/' + encodeURIComponent(page.title));
        a.target = '_blank'; a.rel = 'noopener';
        main.appendChild(a);
      }
      row.appendChild(main);
      L.appendChild(row);
    });
  }
  views.today = { show: function () { loadToday(false); } };
  setInterval(function () { if (today.key && today.key !== dayKey()) { localStorage.removeItem('chronos-otd'); today.data = null; loadToday(true); } }, 60000);

  /* ---------- start ---------- */
  buildClock();
  buildTimelines();
  buildCompare();
  buildCalendar();
  function frame() {
    tickHeader();
    if (current === 'clock' && !document.hidden) tickClock();
    requestAnimationFrame(frame);
  }
  tickClock();
  requestAnimationFrame(frame);
  var rzT = 0;
  window.addEventListener('resize', function () {
    clearTimeout(rzT);
    rzT = setTimeout(function () {
      if (current === 'compare') drawCompare();
      if (current === 'today' && today.data) renderToday();
    }, 150);
  });
  show(location.hash.slice(1) || 'clock');
  setTimeout(function () { loadToday(false); }, 1500);
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { /* optional */ }); });
  }
})();
