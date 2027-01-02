/* apply.js - the online admission form. A school that turns it on can share its link or QR code; a
   family fills it without signing in and it lands in Enquiries. A visitor may read the school's name
   and classes and send one form - nothing else (the database holds to the same). */
(function (g) {
  'use strict';
  const { h, btn, beep, clear, form, confetti, oops, toast } = g.UI;
  const { t } = g.I18N;
  const DB = g.DB, U = g.U;

  const link = code => (location.hostname === 'appassets.androidplatform.net' ? U.site() : location.href.split('#')[0]) + '#apply-' + encodeURIComponent(code);

  /* a made-up school says so on its form: its mail is at an address kept for examples */
  const isSample = s => (s.sample === undefined ? /(@|\.)example(\.(com|net|org))?$/i.test(s.email || '') : !!s.sample);

  /* online the database answers; without one, the school's own records do */
  async function info(code) {
    if (DB.cloud()) return g.Remote.applyInfo(code);
    const s = DB.rows('school').find(x => x.apply_open && String(x.code || '').toLowerCase() === code.toLowerCase());
    if (!s) return null;
    if (s.id !== DB.sid()) DB.setSchool(s.id);
    return Object.assign({}, s, { classes: DB.live('classes').slice().sort((a, b) => (Number(a.order_no) || 0) - (Number(b.order_no) || 0)).map(c => ({ id: c.id, name: c.name })) });
  }
  async function send(school, v) {
    if (DB.cloud()) return g.Remote.applySend(school.code, v);
    const row = await DB.insert('enquiries', { child_name: v.child_name, parent_name: v.parent_name, mobile: v.mobile, class_id: v.class_id, dob: v.dob || null, note: v.note || '', date: U.today(), source: 'online', status: 'new' }, { quiet: true });
    return { ok: true, ref: String((row && row.id) || '').slice(-6).toUpperCase() };
  }

  /* ---------- the visitor's page ---------- */
  async function page(root, raw) {
    let code = '';
    try { code = decodeURIComponent(raw || '').trim(); } catch (e) { /* a broken link: the form says it is closed */ }
    const here = () => location.hash.indexOf('#apply') === 0;
    const back = () => h('div', { class: 'links' }, btn('🔑', t('signIn'), () => { beep('click'); g.App.go('home'); }, 'link'));
    clear(root).append(g.App.controls(), h('p', { class: 'center' }, '⏳'));
    let school = null, failed = false;
    try { school = code ? await info(code) : null; } catch (e) { failed = true; }
    if (!here()) return;
    if (!school) return clear(root).append(g.App.controls(), h('section', { class: 'panel center', id: 'applyClosed' }, h('h2', null, '📝 ' + t('applyTitle')), h('p', null, failed ? t('applyFailed') : t('applyClosed')), back()));
    const order = id => school.classes.findIndex(c => c.id === id);
    const f = form([
      { n: 'child_name', type: 'name', l: 'childName', r: 1 },
      { n: 'dob', type: 'date', l: 'dob' },
      { n: 'class_id', type: 'ref', ref: 'classes', l: 'class', r: 1, order: r => order(r.id) },
      { n: 'parent_name', type: 'name', l: 'parentName', r: 1 },
      { n: 'mobile', type: 'mobile', r: 1 },
      { n: 'note', type: 'text', max: 100 },
      { n: 'consent', type: 'bool', l: 'applyAgree', r: 1 },
      { n: 'captcha', type: 'captcha', l: 'captcha', r: 1 }
    ], {}, { isNew: true, refList: () => school.classes.map(c => ({ id: c.id, name: c.name, active: true })), refText: (fl, r) => r.name });
    const go = btn('📨', t('applySend'), () => submit(), 'primary big', { id: 'applySend' });
    let busy = false;
    async function submit() {
      if (busy) return;
      const v = f.values();
      if (!f.ok) { beep('err'); return; }
      if (!v.consent) { f.setError('consent', t('applyNeedAgree')); beep('err'); return; }
      if (!f.captcha.check()) { f.captcha.draw(); f.refresh(); f.setError('captcha', t('errCaptcha')); beep('err'); return; }
      busy = true; go.disabled = true;
      try {
        const done = await send(school, v);
        confetti(); beep('win');
        clear(root).append(g.App.controls(), h('section', { class: 'panel center', id: 'applyDone' }, h('h2', null, '✅ ' + t('applyDone')),
          done && done.ref ? h('p', { class: 'note' }, t('applyRef', { ref: done.ref })) : null,
          school.phone ? h('p', null, '☎ ' + school.phone) : null,
          h('div', { class: 'actions' }, btn('➕', t('fillAgain'), () => page(root, raw), '')), back()));
        g.scrollTo(0, 0);
      } catch (e) {
        f.captcha.draw(); f.refresh();
        oops(t('oops'), /too many/i.test(e.message) ? t('applyTooMany') : /closed/i.test(e.message) ? t('applyClosed') : t('applyFailed'));
      } finally { busy = false; go.disabled = false; }
    }
    f.onenter = () => submit();
    clear(root).append(g.App.controls(), h('section', { class: 'hero apply' }, g.App.logo(school, 'big'), h('h1', null, school.name), h('p', { class: 'tag' }, t('applyTitle'))),
      h('div', { class: 'stack public' },
        isSample(school) ? h('p', { class: 'note', id: 'applySample' }, 'ℹ️ ' + t('sampleSchool')) : null,
        h('details', { class: 'panel', id: 'applyPrivacy' }, h('summary', null, '🔒 ' + t('privacyTitle')), g.Life.privacyNotice(school)),
        h('section', { class: 'panel' }, f.el, h('div', { class: 'actions' }, go)), back()));
  }

  /* ---------- the school's side: on or off, and the QR code to put up at the gate ---------- */
  function poster(url) {
    g.Print.sheet(t('applyTitle'), h('div', { class: 'applyposter' }, h('p', null, h('b', null, t('applyScan'))), h('img', { class: 'qr big', src: g.QR.src(url), alt: t('applyScan') }), h('p', null, url)), { sign: false });
  }
  function panel() {
    const s = DB.school();
    const url = link(s.code), on = !!s.apply_open;
    const admin = g.Screens.can('school', 'u') && !DB.pastYear();
    return h('section', { class: 'panel applybox', id: 'applyBox' }, h('h3', null, '🌐 ' + t('applyTitle')),
      h('p', null, on ? '🟢 ' + t('applyOnText') : '⚪ ' + t('applyOffText')),
      on ? h('div', { class: 'qrbox' }, h('img', { class: 'qr', src: g.QR.src(url), alt: t('applyScan') }), h('p', { class: 'note', id: 'applyLink' }, url)) : null,
      h('div', { class: 'actions' },
        on ? btn('📋', t('copyLink'), async () => { try { await navigator.clipboard.writeText(url); toast(t('copied'), '📋'); } catch (e) { beep('err'); } }, '') : null,
        on ? btn('🖨️', t('printPoster'), () => poster(url), '') : null,
        admin ? btn(on ? '⏸️' : '▶️', on ? t('turnOff') : t('turnOn'), async () => {
          try { await DB.saveSchool({ apply_open: !on }); } catch (e) { return oops(t('oops'), e.message); }
          toast(t('saved'), '🌐'); g.App.route(true);
        }, on ? '' : 'primary', { id: 'applyToggle' }) : null));
  }

  g.Apply = { page, panel, link };
})(window);
