/* reader.js - an e-book opens like a book: one page at a time, turned by a tap, a swipe, the buttons or the
   arrow keys; zoom, full screen, and it opens again where this person left it. A page is a photo, or a page
   of a PDF drawn by the PDF library in js/vendor (pdf.js, Apache 2.0), which is fetched only when a PDF is
   first opened. There is no button to download; a file can be opened on its own only if it cannot be drawn. */
(function (g) {
  'use strict';
  const { h, btn, ibtn, clear, beep, modal } = g.UI;
  const t = (k, v) => g.I18N.t(k, v);

  let library = null;
  const pdfLib = () => library || (library = import(new URL('js/vendor/pdf.min.js', document.baseURI).href).then(lib => {
    lib.GlobalWorkerOptions.workerSrc = new URL('js/vendor/pdf.worker.min.js', document.baseURI).href;
    return lib;
  }).catch(e => { library = null; throw e; }));

  /* where each person left each book, on this phone */
  const keyFor = book => 'erp1-read:' + ((g.Auth.user || {}).id || '') + ':' + book.id;
  const lastPage = book => { try { return Number(g.localStorage.getItem(keyFor(book))) || 1; } catch (e) { return 1; } };
  const keepPage = (book, n) => { try { g.localStorage.setItem(keyFor(book), String(n)); } catch (e) { /* for this visit only */ } };

  const ZOOMS = [1, 1.25, 1.6, 2, 2.5, 3];

  function open(book) {
    const files = g.Files.of('ebook', book.id);
    let pages = [], docs = [], at = 1, zoom = 1, turn = 0, task = null, closed = false, timer = null;
    const stage = h('div', { class: 'rd-stage', tabIndex: 0 });
    const where = h('span', { class: 'rd-where', 'aria-live': 'polite' });
    const slider = h('input', { type: 'range', class: 'rd-slider', min: 1, max: 1, value: 1, 'aria-label': t('pageNo') });
    const prev = ibtn('◀️', t('prevPage'), () => { beep('pop'); go(at - 1); }, 'rd-prev');
    const next = ibtn('▶️', t('nextPage'), () => { beep('pop'); go(at + 1); }, 'rd-next');
    const less = ibtn('➖', t('zoomOut'), () => { beep('click'); zoomBy(-1); }, 'rd-less');
    const more = ibtn('➕', t('zoomIn'), () => { beep('click'); zoomBy(1); }, 'rd-more');
    const full = ibtn('⛶', t('fullScreen'), () => { beep('click'); toggleFull(); }, 'rd-full');
    const body = h('div', { class: 'rd' },
      h('div', { class: 'rd-top' }, h('strong', { class: 'rd-title', dir: 'auto' }, book.title), h('span', { class: 'rd-tools' }, less, more, full)),
      stage,
      h('div', { class: 'rd-bottom' }, prev, slider, next, where));
    const m = modal({ body, wide: true, onClose: shut });
    const shade = m.box.parentElement;
    shade.classList.add('reading');
    if (!shade.requestFullscreen) full.hidden = true;

    function shut() {
      closed = true;
      clearTimeout(timer);
      g.removeEventListener('resize', later);
      document.removeEventListener('keydown', keys);
      document.removeEventListener('fullscreenchange', later);
      if (document.fullscreenElement === shade) document.exitFullscreen().catch(() => {});
      if (task) try { task.cancel(); } catch (e) { /* done already */ }
      docs.forEach(d => { try { d.destroy(); } catch (e) { /* gone */ } });
    }
    function toggleFull() {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else shade.requestFullscreen().catch(() => {});
    }
    const later = () => { clearTimeout(timer); timer = setTimeout(() => show(), 150); };
    g.addEventListener('resize', later);
    document.addEventListener('fullscreenchange', later);

    function go(n) {
      const to = Math.max(1, Math.min(pages.length, n));
      if (!pages.length || to === at) return;
      const dir = to > at ? 1 : -1;
      at = to;
      show(dir);
    }
    function zoomBy(step) {
      const i = ZOOMS.indexOf(zoom);
      zoom = ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, i + step))];
      stage.classList.toggle('zoomed', zoom > 1);
      show();
    }
    const marks = () => {
      where.textContent = pages.length ? at + ' / ' + pages.length : '';
      slider.max = pages.length || 1;
      slider.value = at;
      prev.disabled = at <= 1;
      next.disabled = at >= pages.length;
      less.disabled = zoom <= ZOOMS[0];
      more.disabled = zoom >= ZOOMS[ZOOMS.length - 1];
      shade.dataset.page = at;
    };

    /* the page is drawn off screen first, so the one on screen stays until the new one is ready */
    async function show(dir) {
      if (closed || !pages.length) return;
      const p = pages[at - 1], mine = ++turn;
      marks();
      keepPage(book, at);
      if (task) { try { task.cancel(); } catch (e) { /* done already */ } task = null; }
      const room = { w: Math.max(120, stage.clientWidth - 12), h: Math.max(160, stage.clientHeight - 12) };
      let el;
      try {
        if (p.doc) {
          const page = await p.doc.getPage(p.n);
          const base = page.getViewport({ scale: 1 });
          const fit = Math.min(room.w / base.width, room.h / base.height) * zoom;
          /* sharp on a dense screen, but never a picture too big for a small phone to hold */
          const dense = Math.min(g.devicePixelRatio || 1, 2, 2400 / (base.width * fit));
          const view = page.getViewport({ scale: fit * dense });
          el = h('canvas', { class: 'rd-page' });
          el.width = Math.round(view.width);
          el.height = Math.round(view.height);
          el.style.width = Math.round(base.width * fit) + 'px';
          task = page.render({ canvas: el, canvasContext: el.getContext('2d'), viewport: view });
          await task.promise;
        } else {
          if (!p.url) p.url = await g.Files.url(p.file);
          el = h('img', { class: 'rd-page', alt: t('pageNo') + ' ' + at });
          el.draggable = false; /* or the browser drags the picture instead of turning the page */
          el.src = p.url;
          await el.decode();
          const fit = Math.min(room.w / el.naturalWidth, room.h / el.naturalHeight) * zoom;
          el.style.width = Math.round(el.naturalWidth * fit) + 'px';
        }
      } catch (e) {
        if (mine !== turn || closed || (e && e.name === 'RenderingCancelledException')) return;
        el = h('p', { class: 'note warn rd-fail' }, t('cannotShow'));
        p.url = '';
      }
      if (mine !== turn || closed) return;
      el.classList.add(dir > 0 ? 'turn-next' : dir < 0 ? 'turn-prev' : 'turn-none');
      clear(stage).append(el);
      stage.scrollTop = 0;
      stage.scrollLeft = Math.max(0, (stage.scrollWidth - stage.clientWidth) / 2);
      /* the next photo is fetched ahead, so turning is quick */
      const after = pages[at];
      if (after && after.file && !after.url) g.Files.url(after.file).then(u => { after.url = u; if (u) new Image().src = u; }, () => {});
    }

    /* a swipe or a tap on the side turns the page; while zoomed in, the finger moves the page instead */
    let from = null;
    stage.addEventListener('pointerdown', e => { from = { x: e.clientX, y: e.clientY }; });
    stage.addEventListener('pointercancel', () => { from = null; });
    stage.addEventListener('pointerup', e => {
      if (!from) return;
      const dx = e.clientX - from.x, dy = e.clientY - from.y;
      from = null;
      if (zoom > 1) return;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) { go(at + (dx < 0 ? 1 : -1)); return; }
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
        const box = stage.getBoundingClientRect(), x = e.clientX - box.left;
        if (x > box.width * 0.68) go(at + 1); else if (x < box.width * 0.32) go(at - 1);
      }
    });
    stage.addEventListener('contextmenu', e => e.preventDefault());
    slider.addEventListener('input', () => go(Number(slider.value)));
    /* heard on the whole page: a button that has just greyed itself out lets go of the cursor */
    function keys(e) {
      if (e.target === slider || shade !== [...document.querySelectorAll('.shade')].pop()) return;
      const key = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key];
      if (key && zoom === 1) { e.preventDefault(); go(at + key); } else if (e.key === 'Home') { e.preventDefault(); go(1); } else if (e.key === 'End') { e.preventDefault(); go(pages.length); } else if (e.key === '+' || e.key === '=') zoomBy(1); else if (e.key === '-') zoomBy(-1);
    }
    document.addEventListener('keydown', keys);

    /* a file that cannot be drawn here can still be opened on its own */
    const failed = async () => {
      if (closed) return;
      clear(stage).append(h('div', { class: 'stack center rd-fail' }, h('p', { class: 'note warn' }, t('cannotShow')),
        ...(await Promise.all(files.slice(0, 20).map(async f => {
          const url = await g.Files.url(f).catch(() => '');
          return url ? h('a', { class: 'btn soft', href: url, target: '_blank', rel: 'noopener' }, h('span', null, '📄 ' + t('openFile') + ' · ' + f.name)) : null;
        }))).filter(Boolean)));
    };

    (async () => {
      clear(stage).append(h('div', { class: 'rd-wait' }, h('span', { class: 'rd-book', 'aria-hidden': 'true' }, '📖'), h('span', null, t('loading'))));
      try {
        for (const f of files) {
          if (g.Files.kindOf({ type: f.mime, name: f.name }) === 'pdf') {
            const url = await g.Files.url(f);
            if (!url) throw new Error('gone');
            const lib = await pdfLib();
            const doc = await lib.getDocument({ url, isEvalSupported: false }).promise;
            if (closed) { doc.destroy(); return; }
            docs.push(doc);
            for (let n = 1; n <= doc.numPages; n++) pages.push({ doc, n });
          } else pages.push({ file: f });
        }
        if (!pages.length) throw new Error('empty');
      } catch (e) {
        pages = [];
        return failed();
      }
      if (closed) return;
      at = Math.max(1, Math.min(pages.length, lastPage(book)));
      await show();
      stage.focus();
    })();
    return m;
  }

  g.Reader = { open };
})(window);
