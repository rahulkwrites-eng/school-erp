/* ui.js - building blocks: elements, pop-ups, sounds, the monkey guide and forms.
   Text typed by users is always added as text (never as HTML). */
(function (g) {
  'use strict';
  const { t, tv } = g.I18N;
  const S = g.SCHEMA;
  const DB = g.DB;
  const reduceMotion = () => g.matchMedia && g.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- elements ---------- */
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'text') el.textContent = v;
      else if (k === 'svg') el.innerHTML = v; /* fixed drawings only */
      else if (k.includes('-') || k === 'for' || k === 'role' || k === 'list') el.setAttribute(k, v === true ? '' : v);
      else el[k] = v;
    }
    el.append(...kids.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false));
    return el;
  }
  const icon = i => h('span', { class: 'ic', 'aria-hidden': 'true' }, i);
  /* while a tap is still being worked on, further taps do nothing: no double entries */
  function once(handler) {
    let busy = false;
    return function (e) {
      if (busy) return undefined;
      const button = e.currentTarget;
      const out = handler.call(this, e);
      if (out && typeof out.then === 'function') {
        busy = true;
        button.classList.add('busy'); button.setAttribute('aria-busy', 'true');
        const free = () => { busy = false; button.classList.remove('busy'); button.removeAttribute('aria-busy'); };
        return out.then(v => { free(); return v; }, err => { free(); throw err; });
      }
      return out;
    };
  }
  function btn(ic, label, onclick, cls, extra) {
    return h('button', Object.assign({ type: 'button', class: 'btn ' + (cls || ''), onclick: onclick && once(onclick) }, extra || {}), ic ? icon(ic) : null, label ? h('span', null, label) : null);
  }
  const ibtn = (ic, label, onclick, cls) => h('button', { type: 'button', class: 'ibtn ' + (cls || ''), onclick, 'aria-label': label, title: label }, icon(ic));
  const clear = el => { while (el.firstChild) el.firstChild.remove(); return el; };

  /* ---------- sound ---------- */
  let actx = null;
  const NOTES = { click: [520], pop: [660, 880], ok: [523, 659, 784], win: [523, 659, 784, 1047], err: [220, 180], lock: [160, 150, 140], del: [440, 330, 220], horn: [392, 392] };
  function beep(kind) {
    if (DB.meta('mute', false)) return;
    try {
      actx = actx || new (g.AudioContext || g.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      (NOTES[kind] || NOTES.click).forEach((f, i) => {
        const o = actx.createOscillator(), v = actx.createGain(), at = actx.currentTime + i * 0.085;
        o.type = kind === 'err' || kind === 'lock' ? 'square' : kind === 'horn' ? 'triangle' : 'sine';
        o.frequency.value = f;
        v.gain.setValueAtTime(0.07, at);
        v.gain.exponentialRampToValueAtTime(0.001, at + 0.12);
        o.connect(v); v.connect(actx.destination);
        o.start(at); o.stop(at + 0.13);
      });
    } catch (e) { /* no sound on this device */ }
  }

  function speak(text) {
    try {
      if (g.AndroidApp) return g.AndroidApp.speak(String(text), g.I18N.lang + '-IN');
      const syn = g.speechSynthesis;
      if (!syn) return toast(t('noVoice'), '🔇');
      syn.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = g.I18N.lang + '-IN';
      u.rate = 0.85;
      syn.speak(u);
    } catch (e) { toast(t('noVoice'), '🔇'); }
  }

  /* ---------- confetti ---------- */
  function confetti() {
    if (reduceMotion()) return;
    const box = h('div', { class: 'confetti', 'aria-hidden': 'true' });
    const bits = ['🎉', '⭐', '✨', '🎈', '🌼', '🟡', '🔵', '🟣'];
    for (let i = 0; i < 46; i++) {
      const b = h('span', null, bits[i % bits.length]);
      b.style.left = Math.random() * 100 + '%';
      b.style.animationDelay = Math.random() * 0.5 + 's';
      b.style.animationDuration = 1.6 + Math.random() * 1.2 + 's';
      box.append(b);
    }
    document.body.append(box);
    setTimeout(() => box.remove(), 3400);
  }

  /* the ring round a box shows for the keyboard only */
  if (g.addEventListener) {
    g.addEventListener('keydown', e => { if (e.key === 'Tab' || /^Arrow/.test(e.key)) document.documentElement.classList.add('kbd'); }, true);
    g.addEventListener('pointerdown', () => document.documentElement.classList.remove('kbd'), true);
  }

  /* ---------- pop-ups ---------- */
  const stack = [];
  let seq = 0;

  /* the phone's back button closes a pop-up first: while one is open, a stand-in step sits in the history.
     It is left there when the pop-up is closed by hand (going back by code can cross a page being opened),
     and stepped over when the person presses back. */
  const past = g.history && g.history.pushState ? g.history : null;
  const standIn = () => !!(past && past.state && past.state.sheet);
  let backing = false, waiting = [], onIt = false, itsPage = '';
  function hold() {
    if (!past || backing) return;
    if (!standIn()) try { past.pushState({ sheet: 1 }, ''); } catch (e) { return; }
    onIt = true;
    itsPage = g.location.hash;
  }
  function stepBack() { backing = true; past.back(); }
  /* a page asked for while a step back is on its way waits for it */
  const afterBack = fn => (backing ? waiting.push(fn) : fn());
  if (past) {
    try { past.scrollRestoration = 'manual'; } catch (e) { /* old phone */ }
    g.addEventListener('popstate', () => {
      const was = onIt;
      onIt = standIn();
      if (backing) {
        backing = false;
        if (stack.length) hold();
        const run = waiting; waiting = [];
        run.forEach(fn => fn());
        return;
      }
      const top = stack[stack.length - 1];
      if (!top) {
        /* nothing is open: a stand-in nobody needs is walked over, so one press is one page */
        if (onIt || (was && g.location.hash === itsPage)) stepBack();
        return;
      }
      if (onIt) return;
      if (stack.length > 1 || top.stays || top.guarded) hold();
      if (!top.stays) top.dismiss();
    });
  }
  function modal(o) {
    const id = 'dlg' + (++seq);
    const before = document.activeElement;
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      stack.splice(stack.indexOf(api), 1);
      shade.remove();
      if (before && before.focus && document.contains(before)) before.focus();
      if (o.onClose) o.onClose();
    };
    const actions = (o.actions || []).map(a => btn(a.icon, a.label, async e => {
      beep('click');
      if (a.run) { const keep = await a.run(e); if (keep === false) return; }
      close();
    }, a.kind || 'soft', a.id ? { id: a.id } : null));
    /* closing by hand (the cross, or Escape) can be asked about first: o.guard says whether to go on */
    const dismiss = async () => { if (!o.guard || await o.guard()) close(); };
    const box = h('div', { class: 'dialog ' + (o.wide ? 'wide ' : '') + (o.fun ? 'fun ' + o.fun : ''), role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': id, tabIndex: -1 },
      o.noX ? null : ibtn('✖️', t('close'), () => { beep('click'); dismiss(); }, 'x'),
      o.icon ? h('div', { class: 'bigicon', 'aria-hidden': 'true' }, o.icon) : null,
      o.title ? h('h2', { id }, o.title) : null,
      o.body || null,
      actions.length ? h('div', { class: 'actions' }, actions) : null);
    const shade = h('div', { class: 'shade' }, box);
    shade.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !o.noX) { e.stopPropagation(); dismiss(); }
      if (e.key === 'Tab') {
        const f = [...box.querySelectorAll('button,input,select,textarea,a[href],[tabindex="0"]')].filter(x => !x.disabled && x.offsetParent !== null);
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    });
    document.body.append(shade);
    const api = { close, box, dismiss, stays: !!o.noX, guarded: !!o.guard };
    stack.push(api);
    hold();
    setTimeout(() => { const first = box.querySelector('[data-autofocus]') || (o.focusAction ? box.querySelector('.actions .btn') : null) || box; first.focus(); }, 30);
    return api;
  }
  const closeAll = () => stack.slice().forEach(m => m.close());

  function tell(iconChar, title, message, fun) {
    return new Promise(res => modal({ icon: iconChar, title, body: message ? h('p', null, message) : null, fun: fun || 'bounce', focusAction: true,
      actions: [{ icon: '👍', label: t('ok'), kind: 'primary' }], onClose: res }));
  }
  function celebrate(title, message, iconChar) { beep('win'); confetti(); return tell(iconChar || '🎉', title, message, 'bounce'); }
  function oops(title, message) { beep('err'); return tell('🙊', title, message, 'shake'); }
  function confirm(title, message, o) {
    o = o || {};
    beep('pop');
    return new Promise(res => {
      let answer = false;
      modal({ icon: o.icon || '🤔', title, body: message ? (message.nodeType ? message : h('p', null, message)) : null, fun: 'shake', focusAction: true,
        actions: [
          { icon: '↩️', label: o.no || t('no'), kind: 'soft', id: 'confirmNo' },
          { icon: o.yesIcon || '✅', label: o.yes || t('yes'), kind: o.danger ? 'danger' : 'primary', id: 'confirmYes', run: () => { answer = true; } }
        ], onClose: () => res(answer) });
    });
  }

  let toastBox = null;
  function toast(message, iconChar) {
    if (!toastBox || !document.contains(toastBox)) { toastBox = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.append(toastBox); }
    const el = h('div', { class: 'toast' }, icon(iconChar || '✅'), h('span', null, message));
    clear(toastBox).append(el); /* one message at a time, so that they never pile up over the page */
    setTimeout(() => el.remove(), 2800);
  }
  const saved = msg => { beep('ok'); toast(msg || t('saved'), '🎉'); };

  /* the class just chosen, large for a moment, so that the change of list is seen */
  let flasher = null;
  function flash(label) {
    if (flasher) flasher.remove();
    const mine = flasher = h('div', { class: 'flash', 'aria-hidden': 'true' }, h('span', null, label));
    document.body.append(mine);
    setTimeout(() => mine.remove(), 900);
  }

  /* ---------- monkey guide ---------- */
  function guide(text, face) {
    return h('div', { class: 'guide' },
      h('span', { class: 'monkey', 'aria-hidden': 'true' }, face || '🐵'),
      h('p', null, text),
      ibtn('🔊', t('readAloud'), () => speak(text), 'say'));
  }

  /* ---------- names of records ---------- */
  function title(entity, row, depth) {
    if (!row) return '—';
    const def = S.E[entity];
    return (def.title || ['name']).map(n => show(entity, n, row, depth)).filter(Boolean).join(entity === 'sections' ? '-' : ' · ') || '—';
  }
  function show(entity, n, row, depth) {
    const f = S.E[entity].fields.find(x => x.n === n) || { n, type: 'text' };
    const v = row[n];
    if (v === undefined || v === null || v === '') return '';
    if (f.type === 'ref') {
      if ((depth || 0) > 3) return '';
      const to = DB.get(f.ref, v), name = title(f.ref, to, (depth || 0) + 1);
      return f.ref === 'staff' && to && to.active === false ? name + ' 🚫' : name;
    }
    if (f.type === 'date') return g.I18N.date(v);
    if (f.type === 'month') return g.I18N.monthName(v);
    if (f.type === 'money') return g.I18N.money(v);
    if (f.type === 'bool') return v ? t('yes') : t('no');
    if (f.type === 'select') return optionLabel(f, v);
    if (f.type === 'multi') return String(v).split(',').filter(Boolean).map(x => (f.ref ? title(f.ref, DB.get(f.ref, x), (depth || 0) + 1) : optionLabel(f, x))).join(', ');
    return tv(v);
  }
  function optionLabel(f, v) {
    if (f.n === 'day') return v === 'all' ? t('everyDay') : g.I18N.weekday(Number(v));
    if (f.opts === S.OPT.nthSat) return t('satN', { n: v });
    if (f.opts === S.OPT.blood || f.opts === S.OPT.category) return v;
    if (f.opts === S.OPT.board && v !== 'State' && v !== 'other') return v; /* a board's own name */
    return t('o_' + v);
  }
  /* the board's own name goes in front of the numbers that the board gives */
  const boardName = () => { const s = (g.DB && g.DB.school && g.DB.school()) || {}; return s.board === 'State' || s.board === 'other' ? String(s.board_name || '').trim() : s.board || ''; };
  const fieldLabel = f => {
    if (f.l === 'boardRegNo' || f.l === 'boardRollNo') { const board = boardName(); if (board) return t(f.l + 'Of', { board }); }
    return t(f.l || f.n.replace(/_id$/, ''));
  };

  /* Hide private values until the eye is tapped. */
  function mask(value) {
    const s = String(value);
    return s.length <= 2 ? '••' : '••••' + s.slice(-2);
  }

  /* a mobile number on screen shows only its last four figures until the eye is tapped */
  const maskMobile = v => { const n = String(v || '').replace(/\D/g, ''); return n.length === 10 ? '••••••' + n.slice(-4) : v ? mask(v) : ''; };

  /* a phone number that can be rung, or written to on WhatsApp, with one tap (sample numbers are made up) */
  function phone(mobile, text) {
    const n = String(mobile || '').replace(/\D/g, '');
    if (n.length !== 10) return h('span', null, mobile);
    const to = g.DB && g.DB.demo ? '' : '91' + n;
    const shown = h('span', { dir: 'ltr', class: 'num-mask' }, maskMobile(n));
    const eye = h('button', { type: 'button', class: 'mini eye', 'aria-label': t('showPrivate'), title: t('showPrivate'), onclick: e => {
      e.stopPropagation(); e.preventDefault();
      const open = shown.textContent !== n;
      shown.textContent = open ? n : maskMobile(n);
      e.currentTarget.textContent = open ? '🐵' : '🙈';
    } }, '🙈');
    return h('span', { class: 'phone' }, shown, h('span', { class: 'minis' }, eye,
      h('a', { class: 'mini', href: 'tel:+91' + n, 'aria-label': t('call'), title: t('call') }, '📞'),
      h('a', { class: 'mini', href: 'https://wa.me/' + to + (text ? '?text=' + encodeURIComponent(text) : ''), target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'WhatsApp', title: 'WhatsApp' }, '💬')));
  }

  /* ---------- pictures ---------- */
  function shrink(file, max) {
    return new Promise((res, rej) => {
      if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type) || file.size > 8e6) return rej(new Error('bad_image'));
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const k = Math.min(1, (max || 440) / Math.max(img.width, img.height));
        const c = h('canvas', { width: Math.round(img.width * k), height: Math.round(img.height * k) });
        const x = c.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
        x.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        res(c.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('bad_image')); };
      img.src = url;
    });
  }
  function avatar(row, fallback) {
    return row && row.photo && /^data:image\//.test(row.photo)
      ? h('img', { class: 'avatar', src: row.photo, alt: '' })
      : h('span', { class: 'avatar', 'aria-hidden': 'true' }, fallback || '🙂');
  }

  /* ---------- password box with the monkey ---------- */
  function passwordBox(id, label, o) {
    o = o || {};
    const input = h('input', { id, type: 'password', placeholder: ' ', maxLength: 32, autocomplete: o.isNew ? 'new-password' : 'current-password' });
    const big = h('span', { class: 'peek', 'aria-hidden': 'true' }, '🙈');
    const eye = ibtn('🙈', t('showPassword'), () => {
      const shown = input.type === 'password';
      input.type = shown ? 'text' : 'password';
      eye.firstChild.textContent = shown ? '🐵' : '🙈';
      big.textContent = shown ? '🐵' : '🙈';
      big.classList.add('wave'); setTimeout(() => big.classList.remove('wave'), 500);
      eye.setAttribute('aria-pressed', String(shown));
      beep('pop');
    }, 'eye');
    const dice = o.suggest ? ibtn('🎲', t('suggestPassword'), () => {
      // Three made-up words and three digits, like Kibo-Tanu-Mepa582: easy to read, far too many to guess.
      const r = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
      const pick = s => s[r(s.length)], first = 'BDFGHJKMNPRSTVZ', next = 'bdfghjkmnprstvz', vowel = 'aeiou';
      const word = () => pick(first) + pick(vowel) + pick(next) + pick(vowel);
      input.value = [word(), word(), word()].join('-') + (100 + r(900));
      input.type = 'text'; eye.firstChild.textContent = '🐵'; big.textContent = '🐵';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }, 'dice') : null;
    const err = h('small', { class: 'err', id: id + 'e' });
    const el = h('div', { class: 'fld pass' + (o.suggest ? ' has2' : '') }, big, h('div', { class: 'box' }, input, h('label', { for: id }, label), eye, dice), err);
    input.addEventListener('focus', () => el.classList.add('peeking'));
    input.addEventListener('blur', () => el.classList.remove('peeking'));
    return { el, input, err };
  }
  const strongPassword = p => /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^\w\s]).{8,32}$/.test(p);

  /* ---------- captcha with read aloud ---------- */
  const CAP = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  function captcha(id, label) {
    let code = '';
    const canvas = h('canvas', { width: 260, height: 70, class: 'capimg', role: 'img', 'aria-label': t('captcha') });
    const input = h('input', { id, type: 'text', placeholder: ' ', maxLength: 5, autocomplete: 'off', autocapitalize: 'characters' });
    const err = h('small', { class: 'err', id: id + 'e' });
    const draw = () => {
      const r = n => Math.floor(Math.random() * n);
      code = Array.from({ length: 5 }, () => CAP[r(CAP.length)]).join('');
      const c = canvas.getContext('2d');
      c.fillStyle = '#fff7e6'; c.fillRect(0, 0, 260, 70);
      for (let i = 0; i < 7; i++) { c.strokeStyle = `hsl(${r(360)},60%,70%)`; c.beginPath(); c.moveTo(r(260), r(70)); c.lineTo(r(260), r(70)); c.stroke(); }
      for (let i = 0; i < 60; i++) { c.fillStyle = `hsl(${r(360)},50%,60%)`; c.fillRect(r(260), r(70), 2, 2); }
      c.font = 'bold 36px monospace'; c.textBaseline = 'middle';
      [...code].forEach((ch, i) => { c.save(); c.translate(32 + i * 46, 36 + r(9) - 4); c.rotate((r(50) - 25) / 100); c.fillStyle = `hsl(${r(360)},65%,28%)`; c.fillText(ch, -11, 0); c.restore(); });
      input.value = '';
    };
    draw();
    const el = h('div', { class: 'fld captcha' },
      h('div', { class: 'caprow' }, canvas,
        ibtn('🔄', t('newCaptcha'), () => { beep('click'); draw(); input.dispatchEvent(new Event('input', { bubbles: true })); }),
        ibtn('🔊', t('readAloud'), () => speakEn(code.split('').join(', ')))),
      h('div', { class: 'box' }, input, h('label', { for: id }, label)), err);
    return { el, input, err, draw, check: () => input.value.toUpperCase() === code };
  }
  function speakEn(text) {
    try {
      if (g.AndroidApp) return g.AndroidApp.speak(String(text), 'en-IN');
      const u = new SpeechSynthesisUtterance(text); u.lang = 'en-IN'; u.rate = 0.6; g.speechSynthesis.cancel(); g.speechSynthesis.speak(u);
    } catch (e) { toast(t('noVoice'), '🔇'); }
  }

  /* ---------- forms ---------- */
  const DIGIT_ONLY = ['mobile', 'aadhaar4', 'pin', 'udise', 'pen', 'apaar', 'utr']; /* not 'phone': it may carry spaces */
  function clean(type, value) {
    if (DIGIT_ONLY.includes(type)) return value.replace(/\D/g, '').replace(type === 'mobile' ? /^[0-5]+/ : /$^/, '');
    if (type === 'int') return value.replace(/(?!^-)\D/g, '');
    /* a minus sign stays on screen and is called out, instead of quietly turning -500 into 500 */
    if (type === 'money' || type === 'num') return value.replace(/[^\d.-]/g, '').replace(/(?!^)-/g, '').replace(/(\..*)\./g, '$1');
    if (type === 'name') return value.replace(/[^\p{L}\p{M} .'-]/gu, '').replace(/^\s+/, '');
    if (type === 'username') return value.replace(/[^A-Za-z0-9_.]/g, '');
    if (type === 'email' || type === 'login' || type === 'url') return value.replace(/\s/g, '');
    if (type === 'code') return value.replace(/[^A-Za-z0-9 ./_+-]/g, '').replace(/^\s+/, '');
    if (type === 'pan') return value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (type === 'phone') return value.replace(/[^0-9+ -]/g, '').replace(/(?!^)\+/g, '').replace(/^[ -]+/, '');
    if (type === 'text') return value.replace(/[<>]/g, '').replace(/^\s+/, '');
    return value;
  }
  /* whole years from a day to today */
  const ageOn = d => {
    const a = new Date(d + 'T00:00'), b = new Date(g.U.today() + 'T00:00');
    return b.getFullYear() - a.getFullYear() - (b.getMonth() < a.getMonth() || (b.getMonth() === a.getMonth() && b.getDate() < a.getDate()) ? 1 : 0);
  };
  function problem(f, v, values) {
    if (v === '' || v === null || v === undefined) return f.r ? t('errRequired') : '';
    const type = f.type;
    if (type === 'password') {
      if (f.strong && !strongPassword(v)) return t('errPassword');
      if (f.same && v !== values[f.same]) return t('errSame');
      return '';
    }
    if (type === 'captcha') return v.length === 5 ? '' : t('errCaptchaLen');
    if (S.PATTERN[type] && !new RegExp(S.PATTERN[type], 'u').test(v)) {
      if (type === 'mobile') return t('errMobile');
      if (type === 'email') return t('errEmail');
      if (type === 'name') return t('errName');
      if (type === 'username') return t('errUsername');
      if (type === 'login') return t('errLogin');
      if (type === 'pan') return t('errPan');
      if (type === 'url') return t('errUrl');
      if (DIGIT_ONLY.includes(type)) return t('errDigits', { n: S.MAXLEN[type] });
      return t('errInvalid');
    }
    if ((type === 'money' || type === 'num') && !f.signed && String(v).startsWith('-')) return t('errMinus');
    if ((type === 'money' || type === 'num') && !/^-?(\d+(\.\d*)?|\.\d+)$/.test(String(v))) return t('errInvalid');
    if ((type === 'int' || type === 'money' || type === 'num') && ((f.min !== undefined && Number(v) < f.min) || (f.max !== undefined && Number(v) > f.max))) return t('errRange', { min: f.min ?? 0, max: f.max });
    /* a place, a job: words, not just a digit or a dot */
    if (f.words && !/\p{L}[^\p{L}]*\p{L}/u.test(v)) return t('errWords');
    if (f.differs && values[f.differs] === v) return t('errSameMobile');
    /* a year like 0202 is a slip of the finger */
    if (type === 'date' && (v < '1900-01-01' || v > '2100-12-31')) return t('errInvalid');
    if (f.past && v > g.U.today()) return t('errPast');
    if (f.age) { const years = ageOn(v); if (years < f.age[0] || years > f.age[1]) return t('errAge', { min: f.age[0], max: f.age[1] }); }
    if (f.after && values[f.after] && v < values[f.after]) return t('errAfter');
    return '';
  }

  /* fields: schema fields. Returns {el, values, valid, first, setError, onchange}.
     The next box stays locked until the boxes before it are right (not with o.free). */
  function form(fields, record, o) {
    o = o || {};
    record = record || {};
    const items = [];
    const el = h('form', { class: 'form', noValidate: true });
    const api = { el, onchange: null };
    const uidp = 'f' + (++seq);

    /* { type: 'head', label, open } starts a part that opens and shuts; { type: 'head', end: true } ends it */
    let box = el;
    for (const f of fields) {
      if (f.type === 'head') {
        box = f.end ? el : h('details', { class: 'fpart', open: !!f.open }, h('summary', null, f.label));
        if (!f.end) el.append(box);
        continue;
      }
      if (f.hidden || f.view || (o.hide || []).includes(f.n) || (f.edit && o.isNew)) continue;
      const id = uidp + f.n;
      let start = record[f.n];
      if (start === undefined || start === null) start = o.isNew ? (f.d === 'today' ? g.U.today() : f.d === 'now' ? g.U.nowTime() : f.d ?? '') : '';
      const err = h('small', { class: 'err', id: id + 'e', 'aria-live': 'polite' });
      const star = h('span', { class: 'req', 'aria-hidden': 'true', hidden: !f.r }, ' *');
      const label = [fieldLabel(f), star];
      const it = { f, err, star };

      if (f.type === 'ref') {
        const list = (o.refList && o.refList(f) || DB.all(f.ref)).filter(r => ((o.open ? o.open(f, r) : r.active !== false) || r.id === start) && (!f.filter || Object.keys(f.filter).every(k => r[k] === f.filter[k])) && (!o.scope || o.scope(f.ref, r)));
        /* by name, or in the field's own order (classes: LKG, UKG, 1, 2 …) */
        const rank = new Map(list.map(r => [r.id, f.order ? f.order(r) : 0]));
        const options = list.map(r => [r.id, ((o.refText && o.refText(f, r)) || title(f.ref, r)) + (r.active === false ? ' 🚫' : '')]).sort((a, b) => rank.get(a[0]) - rank.get(b[0]) || a[1].localeCompare(b[1], undefined, { numeric: true }));
        it.options = options;
        it.input = h('select', { id }, h('option', { value: '' }, t('choose')), options.map(([v, l]) => h('option', { value: v }, l)));
        it.input.value = start;
        /* not in the list: add it from here and it is picked */
        const adder = o.adders && o.adders[f.n];
        if (adder) {
          it.adder = () => h('option', { value: '__new' }, '➕ ' + t('addNewShort'));
          it.input.append(it.adder());
          let last = it.input.value;
          it.input.addEventListener('input', e => {
            if (e.target.value !== '__new') { last = e.target.value; return; }
            e.stopPropagation();
            e.target.value = last;
            beep('click');
            adder();
          });
        }
      } else if (f.type === 'select') {
        /* kept, so that the choices can be cut down to those that fit what else is picked */
        it.options = f.opts.filter(v => !o.optionFilter || o.optionFilter(f, v)).map(v => [v, optionLabel(f, v)]);
        it.blank = !(f.d && f.r);
        it.input = h('select', { id }, it.blank ? h('option', { value: '' }, t('choose')) : null, it.options.map(([v, l]) => h('option', { value: v }, l)));
        it.input.value = start;
      } else if (f.type === 'password') {
        const p = passwordBox(id, label, { isNew: f.strong || f.same, suggest: f.suggest });
        it.input = p.input; it.wrap = p.el; it.err = p.err;
      } else if (f.type === 'captcha') {
        const c = captcha(id, label);
        it.input = c.input; it.wrap = c.el; it.err = c.err; it.captcha = c; api.captcha = c;
      } else if (f.type === 'bool') {
        it.input = h('input', { id, type: 'checkbox', checked: !!start });
      } else if (f.type === 'image') {
        it.value = start;
        it.input = h('button', { id, type: 'button', class: 'photofield' });
      } else if (f.type === 'multi') {
        /* several of a few choices, tapped on and off; kept as "a,b,c" */
        const picked = new Set(String(start || '').split(',').filter(Boolean));
        const choices = f.ref ? ((o.refList && o.refList(f)) || DB.all(f.ref)).filter(r => r.active !== false || picked.has(r.id)).map(r => [r.id, title(f.ref, r), f.order ? f.order(r) : 0]).sort((a, b) => a[2] - b[2] || a[1].localeCompare(b[1], undefined, { numeric: true }))
          : f.opts.map(v => [v, optionLabel(f, v)]);
        it.input = h('input', { id, type: 'hidden', value: [...picked].join(',') });
        const chips = h('div', { class: 'chips multi', role: 'group', 'aria-label': fieldLabel(f) });
        const paintChips = () => chips.querySelectorAll('[data-v]').forEach(b => { const on = picked.has(b.dataset.v); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
        const changed = () => { it.input.value = choices.map(c => c[0]).filter(v => picked.has(v)).join(','); it.touched = true; paintChips(); refresh(); };
        chips.append(...choices.map(([v, l]) => h('button', { type: 'button', class: 'pickchip', 'data-v': v, onclick: () => { beep('click'); if (picked.has(v)) picked.delete(v); else picked.add(v); changed(); } }, l)));
        const all = choices.length > 3 ? h('button', { type: 'button', class: 'pickchip all', onclick: () => { beep('pop'); const on = choices.some(([v]) => !picked.has(v)); choices.forEach(([v]) => (on ? picked.add(v) : picked.delete(v))); changed(); } }, '☑️ ' + t('selectAll')) : null;
        if (all) chips.prepend(all);
        paintChips();
        it.wrap = h('div', { class: 'fld multi' }, h('span', { class: 'cap' }, label), chips, it.input, choices.length ? null : h('small', { class: 'hint' }, t('addFirst', { what: t(f.ref ? S.E[f.ref].label : 'name') })), err);
      } else if (f.look) {
        /* a name typed, with the matching staff offered as one types; anything else may stand */
        const items = () => DB.live('staff').map(s => ({ id: s.id, name: s.name, sub: (DB.get('designations', s.designation_id) || {}).name || '' }));
        const box2 = lookup({ label, aria: fieldLabel(f), items, free: true, max: f.max || 60, text: String(start || ''), inputId: id, onpick: () => { it.touched = true; refresh(); } });
        it.input = box2.input; it.wrap = box2.el;
        it.wrap.append(h('div', { class: 'chips quick' }, ['officeWord', 'principal'].map(k => h('button', { type: 'button', class: 'pickchip', onclick: () => { beep('click'); box2.set('', t(k)); it.touched = true; refresh(); } }, t(k)))), err);
      } else if (f.type === 'area') {
        it.input = h('textarea', { id, rows: 3, maxLength: S.MAXLEN.area, placeholder: ' ', value: start });
      } else {
        const native = f.type === 'date' || f.type === 'time' || f.type === 'month' ? f.type : f.type === 'email' ? 'email' : 'text';
        it.input = h('input', { id, type: native, placeholder: ' ', autocomplete: 'off', value: String(start),
          maxLength: f.type === 'text' || f.type === 'code' ? (f.max || S.MAXLEN[f.type]) : (S.MAXLEN[f.type] || 100) });
        if (DIGIT_ONLY.includes(f.type) || f.type === 'int') it.input.inputMode = f.signed ? 'text' : 'numeric';
        if (f.type === 'money' || f.type === 'num') it.input.inputMode = 'decimal';
        if (f.type === 'mobile' || f.type === 'phone') it.input.inputMode = 'tel';
        if (f.type === 'pan') it.input.setAttribute('autocapitalize', 'characters');
        if (f.type === 'login') { /* the browser may offer the saved name */
          it.input.autocomplete = 'username';
          it.input.setAttribute('autocapitalize', 'none');
          it.input.spellcheck = false;
        }
        if (f.past) it.input.max = g.U.today();
      }
      it.input.setAttribute('aria-describedby', id + 'e');
      if (f.r) it.input.setAttribute('aria-required', 'true');
      it.input.dataset.field = f.n;

      if (it.wrap) { /* password and captcha come ready made */ }
      else if (f.type === 'bool') {
        it.wrap = h('label', { class: 'fld switch', for: id }, it.input, h('span', { class: 'knob', 'aria-hidden': 'true' }), h('span', null, label), err);
      } else if (f.type === 'image') {
        /* faces are cut square; papers and the school's own photo keep their shape */
        const square = !(f.n === 'image' || f.n === 'cover' || f.l === 'schoolPhoto');
        const paint = () => {
          clear(it.input);
          it.input.classList.toggle('free', !square);
          it.input.append(it.value ? h('img', { src: it.value, alt: '' }) : h('span', { class: 'ph', 'aria-hidden': 'true' }, '📷'),
            h('span', { class: 'phlabel' }, it.value ? t('photoChange') : t('photoAdd')));
        };
        it.input.addEventListener('click', () => {
          beep('click');
          g.Photo.menu({ title: fieldLabel(f), value: it.value, square, round: square, side: f.side, onChange: v => { it.value = v; it.touched = true; err.textContent = ''; paint(); refresh(); } });
        });
        paint();
        it.paint = paint;
        it.wrap = h('div', { class: 'fld image' }, h('span', { class: 'cap' }, label), it.input, err);
      } else {
        const always = ['ref', 'select', 'date', 'time', 'month'].includes(f.type);
        it.wrap = h('div', { class: 'fld' + (always ? ' always' : '') }, h('div', { class: 'box' }, it.input, h('label', { for: id }, label)), err);
        if (f.type === 'ref' && !((o.refList && o.refList(f)) || DB.live(f.ref)).length) it.wrap.append(h('small', { class: 'hint' }, t('addFirst', { what: t(S.E[f.ref].label) })));
      }
      /* quick picks under a date: today, a week on, a month on */
      if (f.quick) it.wrap.append(h('div', { class: 'chips quick' }, f.quick.map(([key, days]) => h('button', { type: 'button', class: 'pickchip', 'data-quick': key, onclick: () => {
        beep('click'); const d = new Date(g.U.today() + 'T00:00'); d.setDate(d.getDate() + days); it.input.value = g.U.ymd(d); it.touched = true; refresh(); } }, t(key)))));
      /* a line that says a value back in other words, like a birth date written out */
      if (o.say && o.say[f.n]) { it.say = h('small', { class: 'say', 'aria-live': 'polite' }); it.wrap.append(it.say); }
      items.push(it);
      box.append(it.wrap);
    }

    const valueOf = it => it.f.type === 'bool' ? it.input.checked : it.f.type === 'image' ? it.value || '' : it.f.type === 'password' ? it.input.value : String(it.input.value).trim();
    const visible = (it, values) => {
      const s = it.f.showIf;
      return !s || (typeof s[1] === 'function' ? !!s[1](values[s[0]], values) : [].concat(s[1]).includes(values[s[0]]));
    };
    const all = () => { const v = Object.assign({}, record); items.forEach(it => { v[it.f.n] = valueOf(it); }); return v; };

    /* open the part a box sits in, and the part around that one */
    const openPart = it => { for (let d = it.wrap.closest('details.fpart'); d; d = d.parentElement && d.parentElement.closest('details.fpart')) d.open = true; };
    function refresh(touched) {
      const values = all();
      let locked = false;
      let ok = true;
      for (const it of items) {
        const on = visible(it, values);
        it.wrap.hidden = !on;
        if (!on) continue;
        const v = valueOf(it);
        const bad = it.f.type === 'bool' ? '' : problem(it.f, v, values);
        const lockedNow = !o.free && locked && !(v && !bad);
        it.input.disabled = lockedNow || !!it.fixed;
        it.wrap.classList.toggle('locked', lockedNow);
        it.wrap.classList.toggle('held', !!it.fixed && !lockedNow);
        it.wrap.classList.toggle('filled', v !== '' && v !== false);
        const showBad = bad && (it.touched || (v && it.f.type !== 'image'));
        /* a box with a mistake is never left shut away inside a part */
        if (showBad) openPart(it);
        it.wrap.classList.toggle('bad', !!showBad);
        it.wrap.classList.toggle('good', !bad && v !== '' && it.f.type !== 'bool');
        it.input.setAttribute('aria-invalid', String(!!showBad));
        it.err.textContent = showBad ? bad : '';
        if (it.say) it.say.textContent = !bad && v !== '' ? o.say[it.f.n](v) : '';
        if (bad) { ok = false; locked = true; }
      }
      api.ok = ok;
      if (api.onchange) api.onchange(ok);
    }

    el.addEventListener('input', e => {
      const it = items.find(x => x.input === e.target);
      if (!it) return;
      if (it.f.type === 'captcha') it.input.value = it.input.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      else if (!['bool', 'image', 'ref', 'select', 'date', 'time', 'month', 'password'].includes(it.f.type)) {
        const c = clean(it.f.type, it.input.value);
        if (c !== it.input.value) { it.input.value = c; it.wrap.classList.add('nudge'); setTimeout(() => it.wrap.classList.remove('nudge'), 300); }
      }
      refresh();
    });
    el.addEventListener('change', e => { const it = items.find(x => x.input === e.target); if (it) { it.touched = true; refresh(); } });
    el.addEventListener('focusout', e => { const it = items.find(x => x.input === e.target); if (it && !['date', 'time', 'month'].includes(it.f.type)) { it.touched = true; refresh(); } });
    el.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'BUTTON') return;
      e.preventDefault();
      const open = items.filter(x => !x.input.disabled && !x.wrap.hidden && x.f.type !== 'image' && !x.wrap.closest('details.fpart:not([open])'));
      const i = open.findIndex(x => x.input === e.target);
      if (i > -1 && open[i + 1]) open[i + 1].input.focus();
      else if (api.ok && api.onenter) api.onenter();
    });

    api.values = () => {
      const values = all(), out = {};
      for (const it of items) {
        let v = valueOf(it);
        if (!visible(it, values)) v = it.f.type === 'bool' ? false : ''; /* a hidden yes/no is a no, never an empty box */
        if ((it.f.type === 'int' || it.f.type === 'money' || it.f.type === 'num') && v !== '') v = Number(v);
        out[it.f.n] = v;
      }
      return out;
    };
    /* put a value into an empty box (used to bring a brother's or sister's address over) */
    api.fill = (n, v) => {
      const it = items.find(x => x.f.n === n);
      if (!it || valueOf(it) || it.f.type === 'bool' || it.f.type === 'image') return;
      it.input.value = v;
      refresh();
    };
    /* write into a box whatever is there, and hold it shut (one address copied into the other) */
    api.set = (n, v) => {
      const it = items.find(x => x.f.n === n);
      if (it && it.f.type === 'image') { it.value = v || ''; if (it.paint) it.paint(); refresh(); return; }
      if (!it || valueOf(it) === (it.f.type === 'bool' ? !!v : String(v))) return;
      if (it.f.type === 'bool') it.input.checked = !!v; else it.input.value = v;
      refresh();
    };
    api.hold = (n, on) => {
      const it = items.find(x => x.f.n === n);
      if (it && !it.fixed !== !on) { it.fixed = !!on; refresh(); }
    };
    /* a choice added while the form is open, and picked */
    api.add = (n, v, label) => {
      const it = items.find(x => x.f.n === n);
      if (!it || !it.options) return;
      if (!it.options.some(([x]) => x === v)) { it.options.push([v, label]); it.input.insertBefore(h('option', { value: v }, label), it.input.querySelector('option[value="__new"]')); }
      it.input.value = v;
      refresh();
    };
    /* keep only the choices that pass, like the sections of the class picked */
    api.narrow = (n, keep) => {
      const it = items.find(x => x.f.n === n);
      if (!it || !it.options) return;
      const had = it.input.value, fit = it.options.filter(([v]) => keep(v)), blank = it.blank !== false;
      clear(it.input).append(...(blank ? [h('option', { value: '' }, t('choose'))] : []), ...fit.map(([v, l]) => h('option', { value: v }, l)), ...(it.adder ? [it.adder()] : []));
      it.input.value = had && keep(had) ? had : blank || !fit.length ? '' : fit[0][0];
      refresh();
    };
    /* a box that has to be filled from now on, or no longer */
    api.need = (n, on) => {
      const it = items.find(x => x.f.n === n);
      if (!it || !it.f.r === !on) return;
      it.f = Object.assign({}, it.f, { r: on ? 1 : 0 });
      it.star.hidden = !on;
      it.input.setAttribute('aria-required', String(!!on));
      refresh();
    };
    api.get = n => { const it = items.find(x => x.f.n === n); return it ? valueOf(it) : undefined; };
    api.part = n => { const it = items.find(x => x.f.n === n); return it && it.wrap; };
    /* what still stands between this form and Save, each with a way to go there */
    api.missing = () => {
      const values = all();
      return items.filter(it => visible(it, values) && it.f.type !== 'bool' && problem(it.f, valueOf(it), values)).map(it => ({
        label: (api.prefix ? api.prefix + ': ' : '') + fieldLabel(it.f),
        go: () => {
          for (let d = it.wrap.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) d.open = true;
          it.input.disabled = false; it.touched = true;
          it.wrap.scrollIntoView({ block: 'center', behavior: reduceMotion() ? 'auto' : 'smooth' });
          it.input.focus({ preventScroll: true });
          refresh();
        }
      }));
    };
    api.showAll = () => { items.forEach(it => { it.touched = true; }); refresh(); };
    api.setError = (n, message, quiet) => { /* quiet: show it without taking the cursor there */
      const it = items.find(x => x.f.n === n);
      if (!it) return;
      openPart(it);
      it.wrap.classList.add('bad'); it.wrap.classList.remove('good'); it.err.textContent = message; it.input.disabled = false;
      it.input.setAttribute('aria-invalid', 'true');
      if (!quiet) it.input.focus();
    };
    api.first = () => (items.find(x => !x.input.disabled && x.f.type !== 'image' && !valueOf(x)) || items[0] || {}).input;
    api.refresh = refresh;
    refresh();
    return api;
  }

  /* A box where a name is typed and picked from the matches as one types.
     o: { label, items: () => [{ id, name, sub }], value, text, free (what is typed may stand), max, onpick(id, text) } */
  function lookup(o) {
    const all = () => o.items();
    let id = o.value || '';
    const found = id && all().find(x => x.id === id);
    const input = h('input', { type: 'text', autocomplete: 'off', maxLength: o.max || 60, placeholder: ' ', value: found ? found.name : o.text || '', 'aria-label': o.aria || o.label, id: o.inputId || null });
    const list = h('div', { class: 'lookup-list', role: 'listbox', hidden: true });
    const wrap = h('div', { class: 'fld always lookup' }, h('div', { class: 'box' }, input, h('label', { for: o.inputId || null }, o.label)), list);
    const words = s => String(s || '').toLowerCase().split(/\s+/).filter(Boolean);
    const pick = x => { id = x ? x.id : ''; if (x) input.value = x.name; list.hidden = true; if (o.onpick) o.onpick(id, input.value.trim()); };
    const paint = () => {
      const q = words(input.value);
      const hits = all().filter(x => { const text = (x.name + ' ' + (x.sub || '') + ' ' + (x.more || '')).toLowerCase(); return q.every(w => text.includes(w)); }).slice(0, 8);
      clear(list).append(...hits.map(x => h('button', { type: 'button', role: 'option', class: 'row', 'data-pick': x.id, onpointerdown: e => e.preventDefault(), onclick: () => { beep('click'); pick(x); } },
        h('span', { class: 'grow' }, h('strong', null, x.name), x.sub ? h('small', null, x.sub) : null))));
      list.hidden = !hits.length || (hits.length === 1 && hits[0].name === input.value && id === hits[0].id);
    };
    input.addEventListener('input', () => {
      const exact = all().filter(x => x.name.toLowerCase() === input.value.trim().toLowerCase());
      id = exact.length === 1 ? exact[0].id : '';
      paint();
      if (o.onpick) o.onpick(id, input.value.trim());
    });
    input.addEventListener('focus', paint);
    input.addEventListener('blur', () => setTimeout(() => { list.hidden = true; if (!id && !o.free) input.value = ''; }, 150));
    return { el: wrap, input, get: () => ({ id, text: input.value.trim() }), set: (v, text) => { id = v || ''; const x = v && all().find(y => y.id === v); input.value = x ? x.name : text || ''; } };
  }

  /* Chips that stay ticked, for choosing several at once. items: [[value, text]]; picked: a Set that is kept up to date. */
  function ticks(items, picked, o) {
    o = o || {};
    const box = h('div', { class: 'chips multi', role: 'group', 'aria-label': o.label || '', id: o.id || null });
    const paint = () => box.querySelectorAll('[data-v]').forEach(b => { const on = picked.has(b.dataset.v); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    const changed = () => { paint(); if (o.onchange) o.onchange(); };
    if (items.length > 3) {
      box.append(h('button', { type: 'button', class: 'pickchip all', onclick: () => {
        beep('pop'); const on = items.some(([v]) => !picked.has(v)); items.forEach(([v]) => (on ? picked.add(v) : picked.delete(v))); changed(); } }, '☑️ ' + t('selectAll')));
    }
    box.append(...items.map(([v, text]) => h('button', { type: 'button', class: 'pickchip', 'data-v': v, onclick: () => { beep('click'); if (picked.has(v)) picked.delete(v); else picked.add(v); changed(); } }, text)));
    paint();
    return box;
  }

  /* A line above Save that says, while typing, what is still needed. A tap on a name goes to its box.
     `forms` is a function, because parts of a form can be replaced while it is open. */
  function todo(forms) {
    const el = h('div', { class: 'todo', role: 'status' });
    const missing = () => forms().flatMap(f => f.missing());
    const update = () => {
      const left = missing();
      clear(el);
      if (!left.length) el.append(h('span', { class: 'chip ok' }, '✅ ' + t('allFilled')));
      else el.append(...[h('strong', null, '⚠️ ' + t('stillNeeded')), ...left.slice(0, 5).map(x => h('button', { type: 'button', class: 'chip warn', onclick: () => { beep('click'); x.go(); } }, x.label)),
        left.length > 5 ? h('button', { type: 'button', class: 'chip', onclick: e => { beep('click'); e.currentTarget.replaceWith(...left.slice(5).map(x => h('button', { type: 'button', class: 'chip warn', onclick: () => { beep('click'); x.go(); } }, x.label))); } }, '+' + (left.length - 5)) : null].filter(Boolean));
      return !left.length;
    };
    /* Save was pressed with something missing: show every mistake and go to the first one */
    const go = () => {
      forms().forEach(f => f.showAll());
      const left = missing();
      if (left.length) { beep('err'); left[0].go(); }
      update();
      return !left.length;
    };
    return { el, update, go };
  }

  g.UI = { flash, afterBack, standIn, popups: () => stack.length, lookup, maskMobile, todo, ticks, captcha, h, icon, btn, ibtn, clear, beep, speak, confetti, modal, closeAll, tell, celebrate, oops, confirm, toast, saved, guide, title, show, optionLabel, fieldLabel, mask, phone, shrink, avatar, passwordBox, strongPassword, form, problem, clean };
})(window);
