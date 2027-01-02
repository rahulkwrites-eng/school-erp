/* files.js - files that go with a record: the pages of an e-book now, work handed in later.
   Online the file itself is kept in private storage and a short-lived link is made to open it;
   the row in "files" says whose it is, and the database's rules on that row decide who may see it.
   On the demo side the file is kept in this browser. Programs (apk, exe …) are never taken. */
(function (g) {
  'use strict';
  const DB = g.DB, U = g.U;
  const t = (k, v) => g.I18N.t(k, v);

  const MAX = 50 * 1048576;
  const PROGRAM = /\.(apk|exe|msi|bat|cmd|com|scr|sh|ps1|vbs|js|mjs|jar|dmg|iso|dll|so|appimage|deb|rpm|html?|svg|php)$/i;
  const IMAGE = /^image\/(png|jpe?g|webp|gif)$/;
  /* what each place takes */
  const TAKES = {
    ebook: f => f.type === 'application/pdf' || IMAGE.test(f.type),
    work: f => f.type === 'application/pdf' || IMAGE.test(f.type) || /^(video|audio)\//.test(f.type) || /\.(docx?|xlsx?|pptx?|txt|odt|odp|ods)$/i.test(f.name)
  };
  const kindOf = f => (f.type === 'application/pdf' || /\.pdf$/i.test(f.name) ? 'pdf' : IMAGE.test(f.type) ? 'image' : /^video\//.test(f.type) ? 'video' : /^audio\//.test(f.type) ? 'audio' : 'other');

  /* why a file cannot be taken, or '' */
  function problem(file, takes) {
    if (!file) return t('fileNone');
    if (PROGRAM.test(file.name) || !(TAKES[takes] || TAKES.work)(file)) return t('fileBlocked', { name: file.name });
    if (file.size > MAX) return t('fileTooBig', { name: file.name, mb: 50 });
    if (!file.size) return t('fileNone');
    return '';
  }

  /* ---------- the demo side: a box of its own in this browser ---------- */
  const memory = new Map(); /* if the browser keeps nothing (a private window), for this visit only */
  let box = null;
  const open = () => box || (box = new Promise(res => {
    let req;
    try { req = g.indexedDB.open('erp1-files', 1); } catch (e) { return res(null); }
    req.onupgradeneeded = () => req.result.createObjectStore('f');
    req.onsuccess = () => res(req.result);
    req.onerror = req.onblocked = () => res(null);
  }));
  const tx = async (mode, work) => {
    const db = await open();
    if (!db) return null;
    return new Promise(res => {
      try {
        const run = db.transaction('f', mode), out = work(run.objectStore('f'));
        run.oncomplete = () => res(out && out.result !== undefined ? out.result : true);
        run.onerror = run.onabort = () => res(null);
      } catch (e) { res(null); }
    });
  };
  const local = {
    async put(path, blob) { memory.set(path, blob); await tx('readwrite', s => s.put(blob, path)); },
    async get(path) { return memory.get(path) || (await tx('readonly', s => s.get(path))) || null; },
    async remove(path) { memory.delete(path); await tx('readwrite', s => s.delete(path)); }
  };

  /* a file's own name, safe to use inside an address */
  const safe = name => String(name || 'file').normalize('NFKD').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+/, '').slice(-60) || 'file';

  /* saved as { area, ref_id, student_id?, page? }; returns the new row */
  async function save(file, meta, progress) {
    const why = problem(file, meta.area === 'ebook' ? 'ebook' : 'work');
    if (why) { const e = new Error(why); e.code = 'file'; throw e; }
    const path = [DB.sid(), meta.area, safe(meta.ref_id), U.uid() + '-' + safe(file.name)].join('/');
    const remote = DB.remote;
    if (remote) await remote.upload(path, file, progress); else { await local.put(path, file); if (progress) progress(1); }
    try {
      return await DB.insert('files', Object.assign({ name: file.name.slice(-120), mime: file.type || '', size: file.size, path }, meta));
    } catch (e) {
      /* the row was refused: the file must not stay behind on its own */
      if (remote) await remote.removeFiles([path]).catch(() => {}); else await local.remove(path);
      throw e;
    }
  }

  const blobLinks = new Map();
  /* an address that shows the file: a link good for an hour, or a picture of the browser's own copy */
  async function url(row) {
    if (DB.remote) return DB.remote.signed(row.path);
    if (blobLinks.has(row.path)) return blobLinks.get(row.path);
    const blob = await local.get(row.path);
    if (!blob) return '';
    const link = URL.createObjectURL(blob);
    blobLinks.set(row.path, link);
    return link;
  }

  /* the file first, then its row: the database lets a file be removed only while its row can be seen */
  async function remove(row) {
    if (DB.remote) await DB.remote.removeFiles([row.path]);
    else { await local.remove(row.path); const link = blobLinks.get(row.path); if (link) { URL.revokeObjectURL(link); blobLinks.delete(row.path); } }
    await DB.remove('files', row.id, { quiet: true });
  }

  const of = (area, refId) => DB.all('files').filter(f => f.area === area && f.ref_id === refId && f.active !== false)
    .sort((a, b) => (a.page || 0) - (b.page || 0) || String(a.name).localeCompare(String(b.name), undefined, { numeric: true }));

  const size = n => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');

  /* ---------- the files of one record, as a box: open them, add more, take one away ---------- */
  const FACE = { pdf: '📕', image: '🖼️', video: '🎬', audio: '🎧', other: '📄' };
  const ACCEPT = 'image/*,application/pdf,video/*,audio/*,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.odt,.ods,.odp';
  const typeOf = f => kindOf({ type: f.mime || '', name: f.name || '' });

  /* a picture, a film or a sound plays right here; everything else opens in its own page */
  async function view(row) {
    const { h, btn, modal, oops, icon } = g.UI;
    let link = '';
    try { link = await url(row); } catch (e) { return oops(t('oops'), e.message); }
    if (!link) return oops(t('oops'), t('fileNone'));
    const kind = typeOf(row);
    const show = kind === 'image' ? h('img', { class: 'filepic', src: link, alt: row.name })
      : kind === 'video' ? h('video', { class: 'filepic', src: link, controls: true, playsInline: true })
        : kind === 'audio' ? h('audio', { src: link, controls: true }) : h('p', { class: 'big', 'aria-hidden': 'true' }, FACE[kind]);
    modal({ icon: FACE[kind], title: row.name, body: h('div', { class: 'center' }, show, h('p', null, h('a', { class: 'btn primary', href: link, target: '_blank', rel: 'noopener', download: row.name, onclick: e => {
      /* the Android app cannot open the browser's own copy: it saves it to the phone instead */
      if (!g.AndroidApp || !link.startsWith('blob:')) return;
      e.preventDefault();
      fetch(link).then(r => r.blob()).then(b => g.Print.download(row.name, b, row.mime || b.type));
    } }, icon('⤵️'), h('span', null, t('openFile'))))), actions: [{ icon: '👍', label: t('ok'), kind: 'soft' }] });
  }

  /* ---------- recording a viva: small enough to keep, three minutes at most ---------- */
  const LIMIT = 180;
  const canRecord = () => !!(g.MediaRecorder && g.navigator.mediaDevices && g.navigator.mediaDevices.getUserMedia);
  const mimeFor = video => (video ? ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'] : ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'])
    .find(m => g.MediaRecorder.isTypeSupported(m)) || '';
  const clockText = n => Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');

  /* records in the app itself; gives the file, or null when given up */
  function record(video, name) {
    const { h, btn, clear, beep, modal } = g.UI;
    return new Promise(done => {
      let stream = null, rec = null, parts = [], made = null, timer = 0, secs = 0, facing = 'environment', link = '', shut = false, over = false, box = null;
      const finish = value => { if (!over) { over = true; done(value); } };
      const screen = h(video ? 'video' : 'audio', video ? { class: 'filepic recview', playsInline: true, autoplay: true, id: 'recScreen' } : { id: 'recScreen', controls: true, hidden: true });
      const face = video ? null : h('p', { class: 'recface', 'aria-hidden': 'true' }, '🎙️');
      const clock = h('p', { class: 'center big', id: 'recClock' }, '0:00 / ' + clockText(LIMIT));
      const bar = h('div', { class: 'actions mid' });
      const note = h('p', { class: 'note' }, '⏱️ ' + t('recHint'));
      const show = (...buttons) => clear(bar).append(...buttons.filter(Boolean));
      const release = () => { if (stream) stream.getTracks().forEach(x => x.stop()); stream = null; };
      const forget = () => { if (link) URL.revokeObjectURL(link); link = ''; };
      const stop = () => { clearInterval(timer); if (rec && rec.state !== 'inactive') rec.stop(); };
      async function open() {
        release();
        forget();
        screen.removeAttribute('src');
        clock.textContent = '0:00 / ' + clockText(LIMIT);
        show();
        try {
          stream = await g.navigator.mediaDevices.getUserMedia({ audio: true,
            video: video ? { facingMode: facing, width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 15 } } : false });
        } catch (e) {
          note.textContent = '⚠️ ' + t(e && e.name === 'NotFoundError' ? 'recNone' : 'recDenied');
          note.classList.add('warn');
          return show(btn('🔁', t('recAgain'), () => { note.textContent = '⏱️ ' + t('recHint'); note.classList.remove('warn'); open(); }, 'soft', { id: 'recAgain' }));
        }
        if (shut) return release();
        if (video) { screen.srcObject = stream; screen.muted = true; screen.controls = false; const p = screen.play(); if (p) p.catch(() => {}); } else screen.hidden = true;
        show(btn('⏺️', t('recStart'), start, 'primary', { id: 'recStart' }),
          video ? btn('🔄', t('flipCamera'), () => { facing = facing === 'environment' ? 'user' : 'environment'; open(); }, 'soft', { id: 'recFlip' }) : null);
      }
      function start() {
        if (!stream) return;
        parts = [];
        const mime = mimeFor(video);
        rec = new g.MediaRecorder(stream, Object.assign({ videoBitsPerSecond: 250000, audioBitsPerSecond: 32000 }, mime ? { mimeType: mime } : {}));
        rec.ondataavailable = e => { if (e.data && e.data.size) parts.push(e.data); };
        rec.onstop = review;
        rec.start(1000);
        secs = 0;
        timer = setInterval(() => { secs++; clock.textContent = clockText(secs) + ' / ' + clockText(LIMIT); if (secs >= LIMIT) stop(); }, 1000);
        beep('click');
        show(btn('⏹️', t('recStop'), stop, 'danger', { id: 'recStop' }));
      }
      /* look at it, then keep it or do it again */
      function review() {
        release();
        if (shut) return;
        const type = String(rec.mimeType || mimeFor(video) || (video ? 'video/webm' : 'audio/webm')).split(';')[0];
        made = new g.File(parts, name + '.' + (/mp4/.test(type) ? (video ? 'mp4' : 'm4a') : 'webm'), { type });
        link = URL.createObjectURL(made);
        if (video) { screen.srcObject = null; screen.muted = false; screen.controls = true; } else screen.hidden = false;
        screen.src = link;
        show(btn('💾', t('save'), () => { finish(made); box.close(); }, 'primary', { id: 'recSave' }),
          btn('🔁', t('recAgain'), open, 'soft', { id: 'recAgain' }));
      }
      const close = () => {
        if (shut) return;
        shut = true;
        clearInterval(timer);
        if (rec && rec.state !== 'inactive') rec.stop();
        release();
        forget();
        finish(null);
      };
      box = modal({ icon: video ? '🎥' : '🎙️', title: t(video ? 'recVideo' : 'recAudio'), onClose: close,
        body: h('div', { class: 'stack center' }, face, screen, clock, note, bar), actions: [{ icon: '↩️', label: t('cancel'), kind: 'soft', id: 'recCancel' }] });
      open();
    });
  }

  /* o: { area, refId, studentId, title, empty, add (may add), remove (row => may take away), keep (row => shown), label, sub, onchange, record (the name a recording gets) } */
  function panel(o) {
    const { h, btn, ibtn, clear, beep, toast, oops, confirm, icon } = g.UI;
    const box = h('div', { class: 'files', 'data-files': o.area });
    let busy = false;
    const paint = () => {
      const list = of(o.area, o.refId).filter(o.keep || (() => true));
      /* files chosen, or recorded just now */
      const take = async (picked, input) => {
        if (!picked.length || busy) return;
        const bad = picked.map(f => problem(f, 'work')).filter(Boolean);
        if (bad.length) { if (input) input.value = ''; return oops(t('oops'), bad.join(' ')); }
        busy = true;
        const ride = g.Doodles.bus(t('uploading'));
        try {
          for (const f of picked) await save(f, Object.assign({ area: o.area, ref_id: o.refId }, o.studentId ? { student_id: o.studentId } : {}));
          toast(t('fileSaved'), '📎');
          if (o.onchange) o.onchange();
        } catch (err) { oops(t('oops'), err.message); }
        finally { ride.close(); busy = false; paint(); }
      };
      const input = o.add ? h('input', { type: 'file', multiple: true, accept: ACCEPT, hidden: true, onchange: e => take([...e.target.files], e.target) }) : null;
      const recorders = o.add && o.record && canRecord() ? h('div', { class: 'actions mid' }, [['🎥', 'recVideo', true], ['🎙️', 'recAudio', false]]
        .map(([ic, key, video]) => btn(ic, t(key), async () => { const f = await record(video, o.record); if (f) await take([f]); }, 'soft', { id: key }))) : null;
      clear(box).append(...[
        o.title && (list.length || o.add || o.empty) ? h('h4', null, icon('📎'), ' ', o.title) : null,
        list.length ? h('div', { class: 'rows' }, list.map(f => h('div', { class: 'row static', 'data-file': f.id },
          h('span', { class: 'avatar', 'aria-hidden': 'true' }, FACE[typeOf(f)]),
          h('button', { type: 'button', class: 'grow plain', onclick: () => { beep('click'); view(f); } }, h('strong', { dir: 'auto' }, f.name), h('small', null, [o.sub ? o.sub(f) : '', size(f.size)].filter(Boolean).join(' · '))),
          o.remove && o.remove(f) ? ibtn('🗑️', t('delete') + ' ' + f.name, async () => {
            if (!(await confirm(t('deleteAsk', { name: f.name }), ''))) return;
            try { await remove(f); beep('del'); if (o.onchange) o.onchange(); paint(); } catch (err) { oops(t('oops'), err.message); }
          }) : null))) : o.empty ? h('p', { class: 'muted' }, o.empty) : null,
        input ? h('div', { class: 'actions mid' }, h('label', { class: 'btn soft filebtn', tabIndex: 0, role: 'button', onkeydown: ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); input.click(); } } }, icon('➕'), h('span', null, o.label || t('addFile')), input)) : null,
        recorders
      ].filter(Boolean));
    };
    paint();
    return box;
  }

  g.Files = { MAX, problem, kindOf, save, url, remove, of, size, panel, view, face: f => FACE[typeOf(f)] };
})(window);
