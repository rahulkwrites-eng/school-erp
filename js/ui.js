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

  /* ---------- pop-ups ---------- */
  const stack = [];
  let seq = 0;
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
    const api = { close, box };
    stack.push(api);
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
    toastBox.append(el);
    setTimeout(() => el.remove(), 2800);
  }
  const saved = msg => { beep('ok'); toast(msg || t('saved'), '🎉'); };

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
    return tv(v);
  }
  function optionLabel(f, v) {
    if (f.n === 'day') return g.I18N.weekday(Number(v));
    if (f.opts === S.OPT.blood || f.opts === S.OPT.category) return v;
    if (f.opts === S.OPT.board && v !== 'State' && v !== 'other') return v; /* a board's own name */
    return t('o_' + v);
  }
  const fieldLabel = f => t(f.l || f.n.replace(/_id$/, ''));

  /* Hide private values until the eye is tapped. */
  function mask(value) {
    const s = String(value);
    return s.length <= 2 ? '••' : '••••' + s.slice(-2);
  }

  /* a phone number that can be rung, or written to on WhatsApp, with one tap (sample numbers are made up) */
  function phone(mobile, text) {
    const n = String(mobile || '').replace(/\D/g, '');
    if (n.length !== 10) return h('span', null, mobile);
    const to = g.DB && g.DB.demo ? '' : '91' + n;
    return h('span', { class: 'phone' }, h('span', { dir: 'ltr' }, n), h('span', { class: 'minis' },
      h('a', { class: 'mini', href: 'tel:+91' + n, 'aria-label': t('call') + ' ' + n, title: t('call') }, '📞'),
      h('a', { class: 'mini', href: 'https://wa.me/' + to + (text ? '?text=' + encodeURIComponent(text) : ''), target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'WhatsApp ' + n, title: 'WhatsApp' }, '💬')));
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
    try { const u = new SpeechSynthesisUtterance(text); u.lang = 'en-IN'; u.rate = 0.6; g.speechSynthesis.cancel(); g.speechSynthesis.speak(u); } catch (e) { toast(t('noVoice'), '🔇'); }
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
    if (type === 'email' || type === 'login') return value.replace(/\s/g, '');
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
      if (f.hidden || (o.hide || []).includes(f.n)) continue;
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
        it.input = h('select', { id }, h('option', { value: '' }, ''), options.map(([v, l]) => h('option', { value: v }, l)));
        it.input.value = start;
      } else if (f.type === 'select') {
        it.input = h('select', { id }, f.d && f.r ? null : h('option', { value: '' }, ''), f.opts.filter(v => !o.optionFilter || o.optionFilter(f, v)).map(v => h('option', { value: v }, optionLabel(f, v))));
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
        const square = !(f.n === 'image' || f.l === 'schoolPhoto');
        const paint = () => {
          clear(it.input);
          it.input.classList.toggle('free', !square);
          it.input.append(it.value ? h('img', { src: it.value, alt: '' }) : h('span', { class: 'ph', 'aria-hidden': 'true' }, '📷'),
            h('span', { class: 'phlabel' }, it.value ? t('photoChange') : t('photoAdd')));
        };
        it.input.addEventListener('click', () => {
          beep('click');
          g.Photo.menu({ title: fieldLabel(f), value: it.value, square, round: square, onChange: v => { it.value = v; it.touched = true; err.textContent = ''; paint(); refresh(); } });
        });
        paint();
        it.wrap = h('div', { class: 'fld image' }, h('span', { class: 'cap' }, label), it.input, err);
      } else {
        const always = ['ref', 'select', 'date', 'time', 'month'].includes(f.type);
        it.wrap = h('div', { class: 'fld' + (always ? ' always' : '') }, h('div', { class: 'box' }, it.input, h('label', { for: id }, label)), err);
        if (f.type === 'ref' && !DB.live(f.ref).length) it.wrap.append(h('small', { class: 'hint' }, t('addFirst', { what: t(S.E[f.ref].label) })));
      }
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
        if (!visible(it, values)) v = '';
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
      if (!it || it.f.type === 'image' || valueOf(it) === (it.f.type === 'bool' ? !!v : String(v))) return;
      if (it.f.type === 'bool') it.input.checked = !!v; else it.input.value = v;
      refresh();
    };
    api.hold = (n, on) => {
      const it = items.find(x => x.f.n === n);
      if (it && !it.fixed !== !on) { it.fixed = !!on; refresh(); }
    };
    /* keep only the choices that pass, like the sections of the class picked */
    api.narrow = (n, keep) => {
      const it = items.find(x => x.f.n === n);
      if (!it || !it.options) return;
      const had = it.input.value;
      clear(it.input).append(h('option', { value: '' }, ''), ...it.options.filter(([v]) => keep(v)).map(([v, l]) => h('option', { value: v }, l)));
      it.input.value = had && keep(had) ? had : '';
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
        left.length > 5 ? h('span', { class: 'chip' }, '+' + (left.length - 5)) : null].filter(Boolean));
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

  g.UI = { todo, captcha, h, icon, btn, ibtn, clear, beep, speak, confetti, modal, closeAll, tell, celebrate, oops, confirm, toast, saved, guide, title, show, optionLabel, fieldLabel, mask, phone, shrink, avatar, passwordBox, strongPassword, form, problem, clean };
})(window);
