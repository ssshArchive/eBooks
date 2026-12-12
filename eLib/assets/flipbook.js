/* 翻頁電子書檢視器（共用）：讀取各書資料夾裡 book.js 的 window.BOOK 設定 */
(function () {
  'use strict';

  var B = window.BOOK;
  var N = B.pageCount;
  var RATIO = B.pageRatio[0] / B.pageRatio[1];
  var $ = function (id) { return document.getElementById(id); };
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var url = function (tpl, n) { return tpl.replace('{n}', pad(n)); };   // n：第幾頁（從 1 開始）

  var pf = null;            // PageFlip 物件
  var current = 0;          // 目前頁面索引（從 0 開始）
  var mode = null;          // 目前實際使用：'double' 雙頁 / 'single' 單頁
  var userMode = null;      // 使用者選的模式（螢幕太窄時仍會自動改單頁）
  var size = { w: 0, h: 0 };
  var zoomPage = 1;

  var stage = $('stage'), wrap = $('book-wrap');
  var videosByPage = {};
  (B.videos || []).forEach(function (v, i) { v.index = i; videosByPage[v.page] = v; });

  document.title = B.title + '｜松山高中電子書';
  document.body.classList.toggle('fb-wide-pages', RATIO > 1);   // 橫式頁面才提示手機橫放
  if (B.doublePage === false) $('btn-mode').hidden = true;      // 原書是單頁的書
  $('fb-title').textContent = B.title;
  $('slider').max = N;

  /* ---------- 頁面元素 ---------- */
  function makePage(n) {
    var el = document.createElement('div');
    el.className = 'fb-page';
    var img = document.createElement('img');
    img.src = url(B.pages, n);
    img.alt = '第 ' + n + ' 頁';
    img.draggable = false;
    el.appendChild(img);
    var v = videosByPage[n];
    if (v) {
      var r = v.rect, b = v.base;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fb-play';
      btn.dataset.video = v.index;
      btn.setAttribute('aria-label', '播放影片');
      btn.style.left = (r[0] / b[0] * 100) + '%';
      btn.style.top = (r[1] / b[1] * 100) + '%';
      btn.style.width = ((r[2] - r[0]) / b[0] * 100) + '%';
      btn.style.height = ((r[3] - r[1]) / b[1] * 100) + '%';
      btn.innerHTML = (v.poster ? '<img src="' + v.poster + '" alt="">' : '') +
        '<span class="fb-play-icon"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></span>' +
        '<span class="fb-play-label">播放影片</span>';
      el.appendChild(btn);
    }
    return el;
  }

  /* ---------- 版面大小與單／雙頁 ---------- */
  function preferredMode() {
    var saved = null;
    try { saved = localStorage.getItem('fb-mode'); } catch (e) {}
    if (saved === 'single' || saved === 'double') return saved;
    return window.innerWidth >= 1000 ? 'double' : 'single';
  }

  function measure(m) {
    var narrow = window.innerWidth < 700;
    var navW = narrow ? 0 : 64;
    var availW = stage.clientWidth - navW * 2 - (narrow ? 12 : 24);
    var availH = stage.clientHeight - (narrow ? 12 : 32);
    var w = Math.min(m === 'double' ? availW / 2 : availW, availH * RATIO);
    w = Math.max(160, Math.floor(w));
    return { w: w, h: Math.floor(w / RATIO) };
  }

  function layout(force) {
    if (!userMode) userMode = preferredMode();
    var m = userMode;
    if (B.doublePage === false || window.innerWidth < 700) m = 'single';   // 單頁書、手機一律單頁
    else if (m === 'double' && measure('double').w < 320) m = 'single';  // 雙頁太小就改單頁
    var s = measure(m);
    if (!force && pf && m === mode && Math.abs(s.w - size.w) < 3) return;
    mode = m; size = s;
    build();
  }

  function build() {
    if (pf) { try { pf.destroy(); } catch (e) {} pf = null; }
    wrap.innerHTML = '';
    wrap.style.width = (mode === 'double' ? size.w * 2 : size.w) + 'px';
    wrap.style.height = size.h + 'px';
    var el = document.createElement('div');
    el.className = 'fb-book';
    wrap.appendChild(el);
    for (var n = 1; n <= N; n++) el.appendChild(makePage(n));

    pf = new St.PageFlip(el, {
      width: size.w, height: size.h, size: 'fixed', autoSize: true,
      showCover: false, usePortrait: true, drawShadow: true, maxShadowOpacity: 0.45,
      flippingTime: 700, mobileScrollSupport: false, startPage: current,
      showPageCorners: true, swipeDistance: 30, clickEventForward: true
    });
    pf.loadFromHTML(el.querySelectorAll('.fb-page'));
    pf.on('flip', function (e) { current = e.data; update(); });
    $('mode-label').textContent = mode === 'double' ? '單頁' : '雙頁';
    update();
  }

  /* ---------- 目前位置 ---------- */
  function visiblePages() {        // 目前看得到的頁碼（從 1 開始）；雙頁時是 1–2、3–4…
    var i = current;
    if (!pf || pf.getOrientation() === 'portrait') return [i + 1];
    var left = i - (i % 2);
    return left + 1 < N ? [left + 1, left + 2] : [left + 1];
  }

  function update() {
    var vis = visiblePages();
    $('pageno').textContent = vis.join('–') + ' / ' + N;
    $('slider').value = vis[0];
    $('btn-prev').disabled = vis[0] <= 1;
    $('btn-next').disabled = vis[vis.length - 1] >= N;
    history.replaceState(null, '', '#p=' + vis[0]);
    if (B.tocStyle === 'pages') {
      document.querySelectorAll('#toc a').forEach(function (a) {
        a.parentNode.classList.toggle('is-on', vis.indexOf(Number(a.dataset.page)) >= 0);
      });
    } else {
      var links = document.querySelectorAll('#toc a'), active = -1;
      links.forEach(function (a, k) { if (Number(a.dataset.page) <= vis[vis.length - 1]) active = k; });
      links.forEach(function (a, k) { a.parentNode.classList.toggle('is-on', k === active); });
    }
  }

  function goTo(n) {      // n：第幾頁（從 1 開始）
    n = Math.max(1, Math.min(N, n));
    if (!pf) { current = n - 1; return; }
    if (visiblePages().indexOf(n) >= 0) return;
    try { pf.flip(n - 1); } catch (e) { pf.turnToPage(n - 1); current = n - 1; update(); }
  }

  /* ---------- 目錄、頁面、搜尋 ---------- */
  var panel = $('panel');
  function openPanel(tab) {
    panel.hidden = false;
    requestAnimationFrame(function () { panel.classList.add('is-open'); });
    if (tab) selectTab(tab);
  }
  function closePanel() {
    panel.classList.remove('is-open');
    setTimeout(function () { panel.hidden = true; }, 200);
  }
  function selectTab(name) {
    panel.querySelectorAll('[data-tab]').forEach(function (b) { b.setAttribute('aria-selected', b.dataset.tab === name); });
    panel.querySelectorAll('[data-pane]').forEach(function (p) { p.hidden = p.dataset.pane !== name; });
    if (name === 'search') { loadSearch(); if (!panel.hidden) $('search').focus(); }
  }
  function jumpFromPanel(n) {
    goTo(n);
    if (window.innerWidth < 900) closePanel();
  }

  // 目錄：tocStyle 為 'pages' 時逐頁列出縮圖；否則只列 book.js 裡 toc 的文字標題
  if (B.tocStyle !== 'pages') {
    $('toc').innerHTML = (B.toc || []).map(function (t) {
      return '<li class="lv' + (t[2] || 0) + '"><a href="#p=' + t[1] + '" data-page="' + t[1] + '">' + esc(t[0]) + '</a></li>';
    }).join('');
  } else {
  var titles = {};
  (B.toc || []).forEach(function (t) { titles[t[1]] = t[0]; });
  var toc = '';
  for (var n = 1; n <= N; n++) {
    var title = titles[n] || (videosByPage[n] ? '影片' : '');
    toc += '<li><a href="#p=' + n + '" data-page="' + n + '">' +
      '<img src="' + url(B.thumbs || B.pages, n) + '" alt="" loading="lazy">' +
      '<span class="fb-toc-text"><span class="fb-toc-no">第 ' + n + ' 頁</span>' +
      (title ? '<span class="fb-toc-title">' + esc(title) + '</span>' : '') + '</span></a></li>';
  }
  $('toc').innerHTML = toc;
  }
  var hasToc = $('toc').children.length > 0;
  var hasSearch = !!B.searchFile || Object.keys(B.search || {}).length > 0;
  if (!hasToc) document.querySelector('[data-tab="toc"]').hidden = true;
  if (!hasSearch) document.querySelector('[data-tab="search"]').hidden = true;
  if (!hasToc && !hasSearch) $('btn-panel').hidden = true;
  selectTab(hasToc ? 'toc' : 'search');

  panel.addEventListener('click', function (e) {
    var tab = e.target.closest('[data-tab]');
    if (tab) return selectTab(tab.dataset.tab);
    var a = e.target.closest('a[data-page]');
    if (a) { e.preventDefault(); jumpFromPanel(Number(a.dataset.page)); }
  });
  $('panel-close').addEventListener('click', closePanel);

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }
  var searchIndex = [];
  function buildIndex(data) {
    searchIndex = Object.keys(data || {}).map(function (p) {
      return { page: Number(p), words: data[p], all: data[p].join('') };
    });
  }
  buildIndex(B.search);
  // 搜尋文字較多的書放在另一個檔案（searchFile），第一次用到搜尋時才載入
  var searchLoading = null, searchLoaded = false;
  function loadSearch() {
    if (!B.searchFile || searchLoading) return searchLoading;
    searchLoading = new Promise(function (resolve) {
      var s = document.createElement('script');
      s.src = B.searchFile;
      s.onload = function () { buildIndex(window.BOOK_SEARCH); searchLoaded = true; resolve(); };
      s.onerror = function () { searchLoaded = true; resolve(); };
      document.head.appendChild(s);
    });
    return searchLoading;
  }
  function doSearch() {
    if (B.searchFile && !searchLoaded) { loadSearch().then(doSearch); return; }
    var q = $('search').value.trim();
    var out = $('results');
    if (!q) { out.innerHTML = ''; return; }
    var hits = searchIndex.filter(function (s) { return s.all.indexOf(q) >= 0; });
    out.innerHTML = hits.length ? hits.map(function (s) {
      var w = s.words.filter(function (x) { return x.indexOf(q) >= 0; })[0] || s.words[0];
      var i = w.indexOf(q);
      var shown = i >= 0 ? esc(w.slice(0, i)) + '<mark>' + esc(q) + '</mark>' + esc(w.slice(i + q.length)) : esc(w);
      return '<li><a href="#p=' + s.page + '" data-page="' + s.page + '"><span class="fb-toc-no">第 ' + s.page + ' 頁</span><span>' + shown + '</span></a></li>';
    }).join('') : '<li class="fb-empty">找不到「' + esc(q) + '」</li>';
  }
  $('search').addEventListener('input', doSearch);

  /* ---------- 放大檢視 ---------- */
  var zoom = $('zoom'), zimg = $('zoom-img'), zscroll = $('zoom-scroll');
  function openZoom(n) {
    zoomPage = Math.max(1, Math.min(N, n));
    zoom.classList.remove('is-full');
    zimg.src = url(B.hd || B.pages, zoomPage);
    zimg.alt = '第 ' + zoomPage + ' 頁';
    $('zoom-label').textContent = '第 ' + zoomPage + ' / ' + N + ' 頁 · 點圖片放大或縮小';
    $('zoom-prev').disabled = zoomPage <= 1;
    $('zoom-next').disabled = zoomPage >= N;
    zoom.hidden = false;
  }
  function closeZoom() {
    zoom.hidden = true;
    goTo(zoomPage);
  }
  zimg.addEventListener('click', function (e) {
    var r = zimg.getBoundingClientRect();
    var fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
    zoom.classList.toggle('is-full');
    if (zoom.classList.contains('is-full')) {
      zscroll.scrollLeft = fx * zimg.offsetWidth - zscroll.clientWidth / 2;
      zscroll.scrollTop = fy * zimg.offsetHeight - zscroll.clientHeight / 2;
    }
  });
  $('zoom-prev').addEventListener('click', function () { openZoom(zoomPage - 1); });
  $('zoom-next').addEventListener('click', function () { openZoom(zoomPage + 1); });
  $('zoom-close').addEventListener('click', closeZoom);

  /* ---------- 影片 ---------- */
  var video = $('video'), vel = $('video-el');
  function openVideo(i) {
    var v = B.videos[i];
    vel.poster = v.poster || '';
    vel.src = v.src;
    video.hidden = false;
    var p = vel.play();
    if (p && p.catch) p.catch(function () {});
  }
  function closeVideo() {
    vel.pause();
    vel.removeAttribute('src');
    vel.load();
    video.hidden = true;
  }
  $('video-close').addEventListener('click', closeVideo);
  video.addEventListener('click', function (e) { if (e.target === video) closeVideo(); });
  wrap.addEventListener('click', function (e) {
    var b = e.target.closest('.fb-play');
    if (b) openVideo(Number(b.dataset.video));
  });

  /* ---------- 工具列與鍵盤 ---------- */
  $('btn-logo').addEventListener('click', function () { goTo(1); });
  $('btn-prev').addEventListener('click', function () { if (pf) pf.flipPrev(); });
  $('btn-next').addEventListener('click', function () { if (pf) pf.flipNext(); });
  $('slider').addEventListener('change', function () { goTo(Number(this.value)); });
  $('btn-panel').addEventListener('click', function () { panel.hidden ? openPanel() : closePanel(); });
  $('btn-zoom').addEventListener('click', function () { openZoom(visiblePages()[0]); });
  $('btn-mode').addEventListener('click', function () {
    userMode = mode === 'double' ? 'single' : 'double';
    try { localStorage.setItem('fb-mode', userMode); } catch (e) {}
    layout(true);
  });
  var fullBtn = $('btn-full');
  if (!document.fullscreenEnabled) fullBtn.hidden = true;
  fullBtn.addEventListener('click', function () {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(function () {});
  });

  document.addEventListener('keydown', function (e) {
    if (e.target.tagName === 'INPUT') { if (e.key === 'Escape') e.target.blur(); return; }
    if (e.key === 'Escape') {
      if (!video.hidden) return closeVideo();
      if (!zoom.hidden) return closeZoom();
      if (!panel.hidden) return closePanel();
    }
    if (!zoom.hidden) {
      if (e.key === 'ArrowLeft') openZoom(zoomPage - 1);
      if (e.key === 'ArrowRight') openZoom(zoomPage + 1);
      return;
    }
    if (!video.hidden || !pf) return;
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') pf.flipPrev();
    else if (e.key === 'ArrowRight' || e.key === 'PageDown') pf.flipNext();
    else if (e.key === 'Home') goTo(1);
    else if (e.key === 'End') goTo(N);
  });

  var rt;
  window.addEventListener('resize', function () {
    clearTimeout(rt);
    rt = setTimeout(function () { layout(false); }, 200);
  });

  window.addEventListener('hashchange', function () {
    var h = location.hash.match(/p=(\d+)/);
    if (h) goTo(Number(h[1]));
  });

  /* ---------- 開始 ---------- */
  var m = location.hash.match(/p=(\d+)/);
  if (m) current = Math.max(0, Math.min(N - 1, Number(m[1]) - 1));
  layout(true);
})();
