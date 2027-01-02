/* hostel.js - the hostel: passes to go out, the night roll call and the mess week.
   The admin and the office see every hostel, a warden the one looked after, a family its own child. */
(function (g) {
  'use strict';
  const { h, btn, clear, beep, modal, toast, saved, confirm, icon, phone } = g.UI;
  const { t } = g.I18N;
  const DB = g.DB, U = g.U, Auth = g.Auth;
  const Sc = g.Screens, M = g.Modules;
  const { isBoss, role, shell, empty } = Sc;

  const MEALS = [['breakfast', '🥣'], ['lunch', '🍛'], ['snacks', '🍪'], ['dinner', '🍽️']];
  const family = () => ['parent', 'student'].includes(role());
  const office = () => isBoss() || role() === 'staff';
  const warden = () => M.wardenOf().length > 0;
  /* who may say yes to a pass and mark the night roll */
  const decides = () => isBoss() || warden();
  const myStayers = () => (family() ? Sc.mine().students.filter(s => M.stayOf(s.id)) : []);
  const may = () => (office() ? DB.live('rooms').length > 0 : family() ? myStayers().length > 0 || DB.all('gate_passes').length > 0 : warden());

  /* ---------- passes ---------- */
  const at = (date, time) => date + 'T' + (time || '00:00');
  const nowAt = () => U.today() + 'T' + U.nowTime();
  const isOut = p => p.status === 'approved' && !!p.left_on && !p.came_on;
  const isLate = p => isOut(p) && nowAt() > at(p.back_date, p.back_time);
  const cameLate = p => !!p.came_on && at(p.came_on, p.came_time) > at(p.back_date, p.back_time);
  const running = p => p.status === 'asked' || (p.status === 'approved' && !p.came_on);
  const when = (date, time) => g.I18N.date(date, true) + (time ? ' ' + time : '');
  const dayPlus = (n, from) => { const d = from ? new Date(from + 'T00:00:00') : new Date(); d.setDate(d.getDate() + n); return U.ymd(d); };
  const dayName = n => g.I18N.weekday(Number(n) % 7);

  /* who may take this child: a parent or guardian on record, or somebody holding a pickup card */
  function escorts(studentId) {
    const s = DB.get('students', studentId) || {}, list = [];
    for (const [col, rel] of [['mother_id', 'mother'], ['father_id', 'father'], ['local_guardian_id', 'guardian'], ['guardian_id', 'guardian']]) {
      const p = s[col] && DB.get('guardians', s[col]);
      if (p && !list.some(x => x.id === p.id)) list.push({ id: p.id, name: p.name, relation: p.relation || rel, mobile: p.mobile });
    }
    for (const p of DB.all('pickups').filter(x => x.student_id === studentId && x.active !== false && (x.status || 'active') === 'active')) {
      if (!list.some(x => x.name === p.name)) list.push({ id: p.id, name: p.name, relation: p.relation, mobile: p.mobile });
    }
    return list;
  }

  /* passes the signed-in person has something to do with today: to answer, or a child not back in time */
  function waiting() {
    const all = DB.all('gate_passes').filter(p => p.active !== false);
    const mineKids = family() ? new Set(Sc.mine().students.map(s => s.id)) : null;
    const ours = p => (mineKids ? mineKids.has(p.student_id) : isBoss() || inMyHostel(p.student_id));
    return {
      late: all.filter(p => isLate(p) && ours(p)),
      ask: all.filter(p => p.status === 'asked' && ours(p) && (role() === 'parent' ? !p.parent_ok : decides() && p.parent_ok))
    };
  }
  /* a warden's own children (on the server the database already keeps the rest back) */
  function inMyHostel(studentId) {
    if (DB.remote) return true;
    const stay = M.stayOf(studentId), room = stay && DB.get('rooms', stay.room_id);
    return !!room && M.wardenOf().includes(room.kind);
  }

  let tabNow = null;
  function open(root, wanted) {
    const tabs = [['pass', '🚶', 'gatePasses'], ['night', '🌙', 'nightRoll'], ['mess', '🍽️', 'messTab']].concat(family() ? [] : [['kids', '🛏️', 'hostelKids']]);
    let tab = wanted || tabNow || 'pass';
    if (!tabs.some(x => x[0] === tab)) tab = 'pass';
    let rooms = [], day = U.today();
    const box = h('div', { class: 'stack' });
    const chips = h('div', { class: 'chips quick filters', role: 'tablist' });
    const kidsHere = () => rooms.flatMap(r => r.children.map(c => Object.assign({ room: r.name }, c)));
    const kidOf = id => {
      const here = (family() ? myStayers().map(s => ({ id: s.id, name: s.name, class: M.sectionName(s.section_id), room: (DB.get('rooms', (M.stayOf(s.id) || {}).room_id) || {}).name })) : kidsHere()).find(c => c.id === id);
      if (here) return here;
      const s = DB.get('students', id) || {};
      return { id, name: s.name || '—', class: M.sectionName(s.section_id) };
    };

    /* ---------- the passes ---------- */
    const passesHere = () => {
      const ids = family() ? new Set(Sc.mine().students.map(s => s.id)) : new Set(kidsHere().map(c => c.id));
      return DB.all('gate_passes').filter(p => p.active !== false && (office() || ids.has(p.student_id)))
        .sort((a, b) => at(b.out_date, b.out_time).localeCompare(at(a.out_date, a.out_time)));
    };
    async function change(p, patch, message) {
      beep('click');
      await DB.update('gate_passes', p.id, patch);
      saved(message);
      draw();
    }
    function refuse(p) {
      const why = h('input', { type: 'text', id: 'gpNo', maxLength: 100, placeholder: ' ', autocomplete: 'off' });
      modal({ icon: '❌', title: t('refusePass') + ' · ' + kidOf(p.student_id).name, body: h('div', { class: 'fld' }, h('div', { class: 'box' }, why, h('label', { for: 'gpNo' }, t('reason')))), actions: [
        { icon: '↩️', label: t('cancel') },
        { icon: '❌', label: t('refusePass'), kind: 'danger', id: 'gpRefuse', run: async () => {
          if (!why.value.trim()) { beep('err'); toast(t('errWhy'), '☝️'); return false; }
          await change(p, { status: 'rejected', note: why.value.trim(), decided_by: Auth.user.name });
          return true;
        } }] });
    }
    function actions(p) {
      const list = [];
      if (DB.pastYear()) return list;
      const add = (ic, label, run, kind, act) => list.push(btn(ic, t(label), run, kind, { 'data-act': act }));
      if (family()) {
        if (role() !== 'parent' || p.status !== 'asked') return list;
        if (!p.parent_ok) add('👍', 'sayYes', () => change(p, { parent_ok: true, parent_how: 'app' }), 'primary', 'parentYes');
        add('🗑️', 'cancelPass', () => change(p, { status: 'cancelled' }), 'soft', 'cancel');
        return list;
      }
      if (!decides()) return list;
      if (p.status === 'asked') {
        if (!p.parent_ok) add('📞', 'parentByPhone', () => change(p, { parent_ok: true, parent_how: 'phone' }), 'soft', 'byPhone');
        else add('✅', 'approve', () => change(p, { status: 'approved', decided_by: Auth.user.name }), 'primary', 'approve');
        add('❌', 'refusePass', () => refuse(p), 'soft', 'refuse');
      } else if (p.status === 'approved' && !p.left_on) {
        add('🚶', 'goneOut', async () => {
          if (U.today() < p.out_date && !await confirm(t('goneOut'), t('passIsFor', { date: g.I18N.date(p.out_date, true) }))) return;
          change(p, { left_on: U.today(), left_time: U.nowTime() });
        }, 'primary', 'out');
        add('❌', 'refusePass', () => refuse(p), 'soft', 'refuse');
      } else if (isOut(p)) add('🏠', 'markBack', () => change(p, { came_on: U.today(), came_time: U.nowTime() }), 'primary', 'back');
      return list;
    }
    function passCard(p) {
      const k = kidOf(p.student_id), late = isLate(p);
      const chip = (cls, text) => h('span', { class: 'chip ' + cls }, text);
      const marks = p.status === 'asked' ? [chip(p.parent_ok ? 'ok' : 'warn', '👪 ' + t(p.parent_ok ? 'parentSaidYes' : 'parentPending')), chip('warn', '🛡️ ' + t('wardenPending'))]
        : p.status === 'rejected' ? [chip('warn', '❌ ' + t('o_rejected'))] : p.status === 'cancelled' ? [chip('', t('o_cancelled'))]
          : late ? [chip('warn', '⏰ ' + t('notBackYet'))] : isOut(p) ? [chip('warn', '🚶 ' + t('outNow'))]
            : p.came_on ? [chip(cameLate(p) ? 'warn' : 'ok', cameLate(p) ? '⏰ ' + t('cameLate') : '🏠 ' + t('cameBack'))] : [chip('ok', '✅ ' + t('o_approved'))];
      const lines = [
        '🗓️ ' + t('passTimes', { out: when(p.out_date, p.out_time), back: when(p.back_date, p.back_time) }),
        '🤝 ' + p.escort + (p.escort_relation ? ' (' + t('o_' + p.escort_relation) + ')' : ''),
        '📝 ' + p.reason,
        p.left_on ? '🚶 ' + t('wentAt', { when: when(p.left_on, p.left_time) }) : null,
        p.came_on ? '🏠 ' + t('cameAtTime', { when: when(p.came_on, p.came_time) }) : null,
        p.note ? '💬 ' + p.note : null
      ].filter(Boolean);
      const acts = actions(p);
      return h('div', { class: 'passcard' + (late ? ' late' : ''), 'data-pass': p.id },
        h('div', { class: 'passhead' }, h('strong', null, k.name), h('small', null, [k.class && k.class !== '—' ? t('class') + ' ' + k.class : null, k.room].filter(Boolean).join(' · '))),
        h('div', { class: 'passchips' }, marks),
        h('ul', { class: 'plain' }, lines.map(x => h('li', null, x))),
        p.escort_mobile && !family() ? phone(p.escort_mobile) : null,
        acts.length ? h('div', { class: 'actions start' }, acts) : null);
    }
    function newPass() {
      const kids = family() ? myStayers().map(s => ({ id: s.id, name: s.name, class: M.sectionName(s.section_id) })) : kidsHere();
      if (!kids.length) return toast(t('noHostelKid'), '🛏️');
      const kid = h('select', { id: 'gpKid' }, kids.length > 1 ? h('option', { value: '' }, t('choose')) : null, kids.map(k => h('option', { value: k.id }, k.name + (k.class ? ' · ' + k.class : ''))));
      const escort = h('select', { id: 'gpEscort' });
      const fillEscort = () => clear(escort).append(h('option', { value: '' }, t('choose')), ...(kid.value ? escorts(kid.value) : []).map(e => h('option', { value: e.id }, e.name + ' · ' + t('o_' + e.relation))));
      kid.addEventListener('change', fillEscort);
      fillEscort();
      const today = U.today(), last = dayPlus(60);
      const date = (id, value) => h('input', { type: 'date', id, value, min: today, max: last });
      const time = (id, value) => h('input', { type: 'time', id, value });
      const out = date('gpOut', today), outAt = time('gpOutAt', '16:00'), back = date('gpBack', dayPlus(1)), backAt = time('gpBackAt', '18:00');
      out.addEventListener('change', () => { if (out.value) { back.min = out.value; if (back.value < out.value) back.value = out.value; } });
      const why = h('input', { type: 'text', id: 'gpWhy', maxLength: 100, placeholder: ' ', autocomplete: 'off' });
      const fld = (el, label, plain) => h('div', { class: 'fld' + (plain ? '' : ' always') }, h('div', { class: 'box' }, el, h('label', { for: el.id }, t(label))));
      modal({ icon: '🚶', title: t(family() ? 'askPass' : 'newPass'), body: h('div', { class: 'stack' },
        fld(kid, 'student'), fld(escort, 'goesWith'),
        h('div', { class: 'pairfld' }, fld(out, 'goesOn'), fld(outAt, 'goesAt')),
        h('div', { class: 'pairfld' }, fld(back, 'backOn'), fld(backAt, 'backBy')), fld(why, 'reason', true)), actions: [
        { icon: '↩️', label: t('cancel') },
        { icon: '📨', label: t(family() ? 'send' : 'save'), kind: 'primary', id: 'gpSave', run: async () => {
          const who = escorts(kid.value).find(x => x.id === escort.value);
          if (!kid.value || !who || !out.value || !outAt.value || !back.value || !backAt.value || !why.value.trim()) { beep('err'); toast(t('fillAll'), '☝️'); return false; }
          if (out.value < today || at(back.value, backAt.value) <= at(out.value, outAt.value)) { beep('err'); toast(t('errPassTime'), '⏰'); return false; }
          if (DB.all('gate_passes').some(p => p.student_id === kid.value && running(p) && at(p.out_date, p.out_time) < at(back.value, backAt.value) && at(p.back_date, p.back_time) > at(out.value, outAt.value))) {
            beep('err'); toast(t('passAlready'), '🚶'); return false;
          }
          await DB.insert('gate_passes', { student_id: kid.value, escort_id: who.id, escort: who.name, escort_relation: who.relation, escort_mobile: who.mobile || null,
            out_date: out.value, out_time: outAt.value, back_date: back.value, back_time: backAt.value, reason: why.value.trim(), status: 'asked',
            parent_ok: role() === 'parent', parent_how: role() === 'parent' ? 'app' : null });
          saved();
          draw();
          return true;
        } }] });
    }
    function drawPasses() {
      const list = passesHere();
      if (!DB.pastYear() && (family() ? role() === 'parent' : office() || warden())) box.append(btn('➕', t(family() ? 'askPass' : 'newPass'), newPass, 'primary big', { id: 'newPass' }));
      if (!list.length) return box.append(empty(t('noPasses'), '🚶'));
      const groups = [['passLate', list.filter(isLate)], ['passOut', list.filter(p => isOut(p) && !isLate(p))],
        ['passWaiting', list.filter(p => p.status === 'asked')], ['passApproved', list.filter(p => p.status === 'approved' && !p.left_on)],
        ['passOld', list.filter(p => p.status === 'rejected' || p.status === 'cancelled' || !!p.came_on).slice(0, 20)]];
      for (const [key, rows] of groups) {
        if (!rows.length) continue;
        box.append(h('h3', null, t(key) + ' (' + rows.length + ')'), h('div', { class: 'passes' }, rows.map(passCard)));
      }
    }

    /* ---------- the night roll call ---------- */
    const NIGHT = [['P', '🟢'], ['A', '🔴'], ['L', '🟡']];
    function drawMyNights() {
      const kids = myStayers();
      if (!kids.length) return box.append(empty(t('nothingYet'), '🌙'));
      for (const s of kids) {
        const rows = DB.all('hostel_attendance').filter(r => r.student_id === s.id && r.date >= dayPlus(-14)).sort((a, b) => b.date.localeCompare(a.date));
        box.append(h('section', { class: 'panel' }, h('h3', null, '🌙 ' + s.name),
          rows.length ? h('div', { class: 'chips' }, rows.map(r => h('span', { class: 'chip ' + (r.status === 'P' ? 'ok' : 'warn') }, g.I18N.date(r.date, true) + ' · ' + t('o_' + r.status)))) : empty(t('noNightYet'), '🌙')));
      }
    }
    function drawNight() {
      if (family()) return drawMyNights();
      if (!kidsHere().length) return box.append(empty(t('nothingYet'), '🛏️'));
      const first = dayPlus(-7), can = decides() && !DB.pastYear() && (isBoss() || day >= first);
      const pick = h('input', { type: 'date', id: 'nightDay', value: day, max: U.today(), min: isBoss() ? null : first });
      pick.addEventListener('change', () => { day = pick.value && pick.value <= U.today() ? pick.value : U.today(); draw(); });
      box.append(h('div', { class: 'fld always' }, h('div', { class: 'box' }, pick, h('label', { for: 'nightDay' }, t('date')))));
      const marked = new Map(DB.all('hostel_attendance').filter(r => r.date === day).map(r => [r.student_id, r]));
      /* a child out on a pass that night counts as on leave without being marked */
      const away = new Set(DB.all('gate_passes').filter(p => p.status === 'approved' && p.left_on && p.left_on <= day && (!p.came_on || p.came_on > day)).map(p => p.student_id));
      const state = new Map(kidsHere().map(k => [k.id, (marked.get(k.id) || {}).status || (away.has(k.id) ? 'L' : '')]));
      /* the count, as chips so that it never breaks into a lone number on a phone */
      const count = h('div', { class: 'chips center', id: 'nightCount' });
      const recount = () => {
        const v = [...state.values()], n = s => v.filter(x => x === s).length;
        clear(count).append(...[['ok', 'P'], ['warn', 'A'], ['', 'L']].map(([cls, k]) => h('span', { class: 'chip ' + cls }, t('o_' + k) + ' ' + n(k))));
        if (n('')) count.append(h('span', { class: 'chip' }, t('notMarked') + ' ' + n('')));
      };
      const groups = [];
      const seg = id => {
        const group = h('div', { class: 'seg', role: 'group', 'data-kid': id });
        const paint = () => group.querySelectorAll('button').forEach(b => { const on = b.dataset.status === state.get(id); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
        group.append(...NIGHT.map(([v, ic]) => h('button', { type: 'button', class: 'st-' + v, 'data-status': v, disabled: !can, 'aria-label': t('o_' + v), title: t('o_' + v), onclick: () => { beep('click'); state.set(id, v); paint(); recount(); } }, icon(ic), h('span', null, t('short_' + v)))));
        paint();
        groups.push(paint);
        return group;
      };
      box.append(count);
      if (can) box.append(h('div', { class: 'actions' }, btn('✅', t('allHere'), () => { beep('pop'); for (const [id, v] of state) if (!v) state.set(id, 'P'); groups.forEach(p => p()); recount(); }, 'soft', { id: 'allHere' })));
      for (const room of rooms) {
        if (!room.children.length) continue;
        box.append(h('section', { class: 'panel' }, h('h3', null, '🛏️ ' + room.name), h('div', { class: 'rows' }, room.children.map(c => h('div', { class: 'row static night', 'data-id': c.id },
          h('span', { class: 'grow' }, h('strong', null, c.name), h('small', null, t('class') + ' ' + c.class + (away.has(c.id) ? ' · 🚶 ' + t('outNow') : ''))), seg(c.id))))));
      }
      if (can) box.append(btn('💾', t('save'), async () => {
        const rows = [...state].filter(([, v]) => v);
        if (!rows.length) { beep('err'); return toast(t('fillAll'), '☝️'); }
        await DB.batch(async () => {
          for (const [id, v] of rows) {
            const old = marked.get(id);
            if (!old) await DB.insert('hostel_attendance', { student_id: id, date: day, status: v }, { quiet: true });
            else if (old.status !== v) await DB.update('hostel_attendance', old.id, { status: v }, { quiet: true });
          }
        });
        saved(t('nightSaved'));
        draw();
      }, 'primary big', { id: 'saveNight' }));
      recount();
    }

    /* ---------- the mess ---------- */
    const menuOf = (d, meal) => DB.all('mess_menu').find(r => r.active !== false && Number(r.day) === d && r.meal === meal);
    const runsMess = () => !DB.pastYear() && (isBoss() || role() === 'staff' || warden());
    function editDay(d) {
      const inputs = MEALS.map(([m]) => h('input', { type: 'text', id: 'mess-' + m, maxLength: 200, value: (menuOf(d, m) || {}).items || '', placeholder: ' ', autocomplete: 'off' }));
      modal({ icon: '🍽️', title: dayName(d), body: h('div', { class: 'stack' }, MEALS.map(([m, ic], i) => h('div', { class: 'fld' }, h('div', { class: 'box' }, inputs[i], h('label', { for: 'mess-' + m }, ic + ' ' + t('o_' + m)))))), actions: [
        { icon: '↩️', label: t('cancel') },
        { icon: '💾', label: t('save'), kind: 'primary', id: 'messSave', run: async () => {
          await DB.batch(async () => {
            for (let i = 0; i < MEALS.length; i++) {
              const meal = MEALS[i][0], items = inputs[i].value.trim(), old = menuOf(d, meal);
              if (old && !items) await DB.remove('mess_menu', old.id);
              else if (old && old.items !== items) await DB.update('mess_menu', old.id, { items });
              else if (!old && items) await DB.insert('mess_menu', { day: String(d), meal, items }, { quiet: true });
            }
          });
          saved();
          draw();
          return true;
        } }] });
    }
    function editTimes() {
      const s = DB.school();
      const pairs = MEALS.map(([m]) => {
        const [from, to] = String(s['mess_' + m] || '').split('-');
        return [h('input', { type: 'time', id: 'from-' + m, value: from || '' }), h('input', { type: 'time', id: 'to-' + m, value: to || '' })];
      });
      modal({ icon: '⏰', title: t('mealTimes'), body: h('div', { class: 'stack' }, MEALS.map(([m, ic], i) => h('fieldset', { class: 'mealtime' }, h('legend', null, ic + ' ' + t('o_' + m)),
        h('div', { class: 'pairfld' }, ...pairs[i].map((el, j) => h('div', { class: 'fld always' }, h('div', { class: 'box' }, el, h('label', { for: el.id }, t(j ? 'to' : 'from'))))))))), actions: [
        { icon: '↩️', label: t('cancel') },
        { icon: '💾', label: t('save'), kind: 'primary', id: 'timesSave', run: async () => {
          const patch = {};
          for (let i = 0; i < MEALS.length; i++) {
            const [from, to] = pairs[i].map(el => el.value);
            if ((from || to) && !(from && to && from < to)) { beep('err'); toast(t('errMealTime', { meal: t('o_' + MEALS[i][0]) }), '⏰'); return false; }
            patch['mess_' + MEALS[i][0]] = from ? from + '-' + to : null;
          }
          await DB.saveSchool(patch);
          saved();
          draw();
          return true;
        } }] });
    }
    function drawMess() {
      const s = DB.school(), today = new Date().getDay() || 7;
      box.append(h('section', { class: 'panel mess-today' }, h('h3', null, '🍽️ ' + t('todayMenu') + ' · ' + dayName(today)),
        h('div', { class: 'meals' }, MEALS.map(([m, ic]) => h('div', { class: 'meal', 'data-meal': m }, h('strong', null, ic + ' ' + t('o_' + m)),
          s['mess_' + m] ? h('small', { dir: 'ltr' }, s['mess_' + m].replace('-', ' – ')) : null, h('p', null, (menuOf(today, m) || {}).items || '—'))))));
      if (!family()) {
        const kids = kidsHere();
        const out = new Set(DB.all('gate_passes').filter(isOut).map(p => p.student_id));
        box.append(h('p', { class: 'note', id: 'eaters' }, '🧒 ' + t('eatersToday', { n: kids.filter(k => !out.has(k.id)).length, total: kids.length })));
        const care = kids.map(k => ({ k, alert: (DB.get('students', k.id) || {}).health_alert })).filter(x => x.alert);
        if (care.length) box.append(h('section', { class: 'panel', id: 'messCare' }, h('h3', null, '⚠️ ' + t('allergyKids')),
          h('ul', { class: 'plain' }, care.map(x => h('li', null, h('strong', null, x.k.name), ' (' + x.k.class + '): ' + x.alert)))));
      }
      box.append(h('h3', null, '🗓️ ' + t('weekMenu')), h('div', { class: 'week' }, [1, 2, 3, 4, 5, 6, 7].map(d => h('div', { class: 'wday' + (d === today ? ' today' : ''), 'data-day': d },
        h('div', { class: 'wdhead' }, h('strong', null, dayName(d)), runsMess() ? btn('✏️', t('edit'), () => editDay(d), 'soft small', { 'data-edit-day': d }) : null),
        MEALS.map(([m, ic]) => { const row = menuOf(d, m); return row ? h('p', null, ic + ' ' + row.items) : null; }),
        MEALS.some(([m]) => menuOf(d, m)) ? null : h('p', { class: 'muted' }, '—')))));
      if (isBoss() && !DB.pastYear()) box.append(h('div', { class: 'actions' }, btn('⏰', t('mealTimes'), editTimes, 'soft', { id: 'mealTimes' })));
    }

    /* ---------- who sleeps where ---------- */
    function drawKids() {
      if (!rooms.length) return box.append(empty(t('nothingYet'), '🛏️'));
      box.append(h('p', { class: 'center' }, '🧒 ' + t('inHostel', { n: rooms.reduce((n, r) => n + r.children.length, 0) })), ...M.roomPanels(rooms));
      if (isBoss()) box.append(h('div', { class: 'actions' }, btn('🛏️', t('hostelRooms'), () => { beep('click'); g.App.go('list-rooms'); }, 'soft'), btn('🧳', t('hostelStay'), () => { beep('click'); g.App.go('list-allocations'); }, 'soft')));
    }

    function draw() {
      clear(chips).append(...tabs.map(([id, ic, label]) => h('button', { type: 'button', role: 'tab', class: 'pickchip' + (tab === id ? ' on' : ''), 'data-tab': id, 'aria-selected': String(tab === id),
        onclick: () => { beep('pop'); tab = tabNow = id; draw(); } }, ic + ' ' + t(label))));
      clear(box);
      ({ pass: drawPasses, night: drawNight, mess: drawMess, kids: drawKids })[tab]();
    }
    /* to a warden it is their own hostel */
    shell(root, { title: t(!office() && !family() && M.wardenOf().length ? 'myHostel' : 'hostelLife'), icon: '🏠', body: h('div', { class: 'stack hostel' }, chips, box) });
    if (family()) return draw();
    box.append(h('p', { class: 'center' }, '⏳ ' + t('loading')));
    (office() ? Promise.resolve(M.roomsOf(['girls', 'boys'])) : M.wardenRooms()).then(x => { rooms = x; draw(); }, () => clear(box).append(h('p', { class: 'note warn' }, '📡 ' + t('errNetwork'))));
  }

  M.hostel = root => open(root);
  M.myhostel = root => open(root, 'kids');
  g.Hostel = { may, waiting, escorts, isOut, isLate };
})(window);
