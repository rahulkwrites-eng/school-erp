/* photo.js - one tap on a picture: see it, take a selfie, pick from the gallery, cut and turn it,
   or delete it. Every picture is made small here before it is saved. */
(function (g) {
  'use strict';
  const { h, btn, clear, beep, modal, confirm, toast, avatar, icon } = g.UI;
  const { t } = g.I18N;

  const MAX_FILE = 25e6;
  const TYPES = /^image\/(png|jpe?g|webp|gif)$/;
  const KEEP = { square: 440, free: 1100 }; /* longest side that is saved: faces, or papers that must stay readable */

  const load = src => new Promise((res, rej) => { const img = new Image(); img.onload = () => res(img); img.onerror = () => rej(new Error('bad_image')); img.src = src; });

  function canvasFrom(img, max) {
    const w = img.videoWidth || img.naturalWidth || img.width, hh = img.videoHeight || img.naturalHeight || img.height;
    const k = Math.min(1, max / Math.max(w, hh));
    const c = h('canvas', { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(hh * k)) });
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(img, 0, 0, c.width, c.height);
    return c;
  }
  async function readFile(file) {
    if (!file || !TYPES.test(file.type) || file.size > MAX_FILE) throw new Error('bad_image');
    const url = URL.createObjectURL(file);
    try { return canvasFrom(await load(url), 1600); } finally { URL.revokeObjectURL(url); }
  }

  /* the file box, opened by a tap; capture asks a phone for its own camera */
  function pickFile(capture) {
    return new Promise(res => {
      document.querySelectorAll('input.photo-input').forEach(x => x.remove());
      const input = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', class: 'hide photo-input' });
      if (capture) input.setAttribute('capture', capture);
      input.addEventListener('change', () => { res(input.files[0] || null); input.remove(); });
      input.addEventListener('cancel', () => { res(null); input.remove(); });
      document.body.append(input);
      input.click();
    });
  }

  /* cut, zoom and turn. Gives back the picture, null (cancelled) or 'retake'. */
  function crop(source, o) {
    return new Promise(res => {
      let pic = source, zoom = 1, ox = 0, oy = 0, out = null, drag = null;
      const view = h('canvas', { class: 'cropper', role: 'img', 'aria-label': t('cropHint'), tabIndex: 0 });
      const ctx = view.getContext('2d');
      const size = () => {
        const ratio = o.square ? 1 : pic.width / pic.height;
        view.width = ratio >= 1 ? 640 : Math.round(640 * ratio);
        view.height = ratio >= 1 ? Math.round(640 / ratio) : 640;
      };
      const scale = () => Math.max(view.width / pic.width, view.height / pic.height) * zoom;
      const draw = () => {
        const s = scale(), w = pic.width * s, hh = pic.height * s;
        const mx = Math.max(0, (w - view.width) / 2), my = Math.max(0, (hh - view.height) / 2);
        ox = Math.min(mx, Math.max(-mx, ox)); oy = Math.min(my, Math.max(-my, oy));
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, view.width, view.height);
        ctx.drawImage(pic, (view.width - w) / 2 + ox, (view.height - hh) / 2 + oy, w, hh);
        if (o.round) { /* a guide for faces: they are shown in a circle */
          ctx.save();
          ctx.fillStyle = 'rgba(0, 0, 0, .35)';
          ctx.beginPath(); ctx.rect(0, 0, view.width, view.height); ctx.arc(view.width / 2, view.height / 2, view.width / 2 - 4, 0, Math.PI * 2, true); ctx.fill('evenodd');
          ctx.restore();
        }
      };
      const turn = () => {
        const c = h('canvas', { width: pic.height, height: pic.width });
        const x = c.getContext('2d');
        x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(pic, 0, 0);
        pic = c; ox = oy = 0; size(); draw();
      };
      const result = () => {
        const s = scale(), sw = view.width / s, sh = view.height / s;
        const sx = (pic.width - sw) / 2 - ox / s, sy = (pic.height - sh) / 2 - oy / s;
        const k = Math.min(1, (o.side || (o.square ? KEEP.square : KEEP.free)) / Math.max(sw, sh));
        const c = h('canvas', { width: Math.max(1, Math.round(sw * k)), height: Math.max(1, Math.round(sh * k)) });
        const x = c.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
        x.drawImage(pic, sx, sy, sw, sh, 0, 0, c.width, c.height);
        return c.toDataURL('image/jpeg', 0.8);
      };
      view.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, ox, oy }; try { view.setPointerCapture(e.pointerId); } catch (err) { /* a pointer that is already gone */ } });
      view.addEventListener('pointermove', e => {
        if (!drag) return;
        const k = view.width / (view.getBoundingClientRect().width || view.width);
        ox = drag.ox + (e.clientX - drag.x) * k; oy = drag.oy + (e.clientY - drag.y) * k;
        draw();
      });
      view.addEventListener('pointerup', () => { drag = null; });
      view.addEventListener('pointercancel', () => { drag = null; });
      view.addEventListener('keydown', e => {
        const step = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key];
        if (!step) return;
        e.preventDefault(); ox += step[0]; oy += step[1]; draw();
      });
      const slider = h('input', { type: 'range', min: '1', max: '4', step: '0.05', value: '1', id: 'cropZoom', 'aria-label': t('zoom'), oninput: e => { zoom = Number(e.target.value); draw(); } });
      size(); draw();
      modal({ title: t('editPhoto'), body: h('div', { class: 'cropbox' }, view, h('label', { class: 'zoomrow' }, icon('🔍'), slider), h('p', { class: 'note' }, t('cropHint'))), actions: [
        { icon: '↩️', label: t('cancel') },
        o.retake ? { icon: '🔁', label: t('camRetake'), id: 'camRetake', run: () => { out = 'retake'; } } : null,
        { icon: '🔄', label: t('rotate'), id: 'cropTurn', run: () => { turn(); return false; } },
        { icon: '✅', label: t('usePhoto'), kind: 'primary', id: 'cropSave', run: () => { out = result(); } }
      ].filter(Boolean), onClose: () => res(out) });
    });
  }

  /* the camera inside the app, for a selfie or a child standing in front of the desk */
  function camera() {
    if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) return pickFile('user'); /* the phone's own camera */
    return new Promise(res => {
      let stream = null, facing = 'user', out = null, closed = false;
      const video = h('video', { class: 'camview mirror', autoplay: true });
      video.muted = true; video.setAttribute('playsinline', '');
      const note = h('p', { class: 'note', 'aria-live': 'polite' }, t('camStarting'));
      const stop = () => { if (stream) stream.getTracks().forEach(x => x.stop()); stream = null; };
      const own = btn('📱', t('phoneCamera'), async () => {
        const file = await pickFile('user');
        if (file) { out = file; m.close(); }
      }, 'soft wide', { id: 'camPhone' });
      own.hidden = true;
      const m = modal({ title: t('camera'), body: h('div', { class: 'cambox' }, video, note, own), actions: [
        { icon: '↩️', label: t('cancel') },
        { icon: '🔃', label: t('camFlip'), id: 'camFlip', run: () => { facing = facing === 'user' ? 'environment' : 'user'; start(); return false; } },
        { icon: '📸', label: t('camShot'), kind: 'primary', id: 'camShot', run: () => { if (!video.videoWidth) return false; beep('pop'); out = canvasFrom(video, 1600); } }
      ], onClose: () => { closed = true; stop(); res(out); } });
      const shoot = m.box.querySelector('#camShot');
      async function start() {
        stop();
        shoot.disabled = true;
        note.hidden = false; note.textContent = t('camStarting'); own.hidden = true;
        try {
          const got = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
          if (closed) return got.getTracks().forEach(x => x.stop());
          stream = got;
          video.srcObject = got;
          video.classList.toggle('mirror', facing === 'user');
          await video.play().catch(() => {});
          note.hidden = true; shoot.disabled = false;
        } catch (e) {
          note.textContent = t('camBlocked'); own.hidden = false;
        }
      }
      start();
    });
  }

  function view(src, title) {
    modal({ title, wide: true, body: h('img', { class: 'photoview', src, alt: title }), actions: [{ icon: '👍', label: t('ok'), kind: 'primary' }] });
  }

  /* save what came out; a problem (no network) is said, not swallowed */
  async function keep(o, value) {
    try { await o.onChange(value); }
    catch (e) { beep('err'); toast(e.message || t('errImage'), '⚠️'); }
  }
  async function fromGallery(o) {
    const file = await pickFile();
    if (!file) return;
    try {
      const out = await crop(await readFile(file), o);
      if (out) await keep(o, out);
    } catch (e) { beep('err'); toast(t('errImage'), '⚠️'); }
  }
  async function fromCamera(o) {
    for (;;) {
      const shot = await camera();
      if (!shot) return;
      try {
        const pic = shot instanceof Blob ? await readFile(shot) : shot;
        const out = await crop(pic, Object.assign({}, o, { retake: true }));
        if (out === 'retake') continue;
        if (out) await keep(o, out);
      } catch (e) { beep('err'); toast(t('errImage'), '⚠️'); }
      return;
    }
  }
  async function editCurrent(o) {
    try {
      const out = await crop(canvasFrom(await load(o.value), 1600), o);
      if (out) await keep(o, out);
    } catch (e) { beep('err'); toast(t('errImage'), '⚠️'); }
  }
  async function remove(o) {
    if (await confirm(t('photoDeleteAsk'), '', { icon: '🗑️', danger: true, yes: t('delete'), yesIcon: '🗑️', no: t('cancel') })) await keep(o, '');
  }

  /* o: { title, value, square, keep (cannot be left empty), onChange(dataUrl or '') } */
  function menu(o) {
    const has = !!o.value;
    const choice = (ic, label, id, run, cls) => btn(ic, label, () => { beep('click'); m.close(); run(); }, cls || 'soft', { id });
    const m = modal({ icon: has ? null : '📷', title: o.title, body: h('div', { class: 'photomenu' },
      has ? h('img', { class: 'photobig' + (o.round ? ' round' : ''), src: o.value, alt: o.title }) : null,
      h('div', { class: 'choices grid' },
        has ? choice('👁️', t('viewPhoto'), 'phView', () => view(o.value, o.title)) : null,
        choice('🤳', t('camera'), 'phCamera', () => fromCamera(o)),
        choice('🖼️', t('gallery'), 'phGallery', () => fromGallery(o)),
        has ? choice('✂️', t('edit'), 'phEdit', () => editCurrent(o)) : null,
        has && !o.keep ? choice('🗑️', t('delete'), 'phDelete', () => remove(o), 'danger') : null)) });
    return m;
  }

  /* a person's picture that can be tapped; o: { title, canChange, onChange } */
  function face(row, fallback, o) {
    const has = !!(row && row.photo);
    if (!o.canChange && !has) return avatar(row, fallback);
    const el = h('button', { type: 'button', class: 'facebtn', 'aria-label': t('photo') + ': ' + o.title, title: t('photo') },
      avatar(row, fallback), o.canChange ? h('span', { class: 'cambadge', 'aria-hidden': 'true' }, '📷') : null);
    el.addEventListener('click', () => {
      beep('click');
      if (o.canChange) menu({ title: o.title, value: row.photo || '', square: true, round: true, onChange: o.onChange });
      else view(row.photo, o.title);
    });
    return el;
  }

  g.Photo = { menu, face, view, crop, camera, pickFile, readFile, canvasFrom };
})(window);
