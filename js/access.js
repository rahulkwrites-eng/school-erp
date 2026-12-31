/* access.js - User access when the records are online: new logins, new passwords, login slips for
   a class, and the three sample schools. Anything that needs the secret key is done by the "office"
   server function; this file only asks it and shows what comes back. A password is shown once. */
(function (g) {
  'use strict';
  const { h, btn, beep, modal, oops, confirm, toast, form, title, icon } = g.UI;
  const { t } = g.I18N;
  const S = g.SCHEMA, DB = g.DB;
  const Sc = g.Screens, M = g.Modules;

  const SAMPLES = ['kv', 'sun', 'star'];
  const SAMPLE_NAMES = /^(admin|teacher|staff|driver|student|parent)\.(gyan|sunrise|stars)$/; /* the logins that come with them */
  const MOST = 60; /* logins the server makes in one request */
  const ROLES = [['teacher', '👩‍🏫'], ['staff', '🧑‍💼'], ['other', '🚌'], ['parent', '👪'], ['student', '🧒'], ['admin', '🛠️']];
  const RECORD = { admin: 'staff', teacher: 'staff', staff: 'staff', other: 'staff', parent: 'guardians', student: 'students' };
  const COLUMN = { staff: 'staff_id', guardians: 'guardian_id', students: 'student_id' };
  const OUTSIDE = ['admin', 'staff', 'other']; /* these need not stand for anyone in the records */
  const KINDS = { teacher: ['teacher'], staff: ['office', 'support'], other: ['support', 'office'] };
  const roleOf = person => (person.kind === 'teacher' ? 'teacher' : person.kind === 'office' ? 'staff' : 'other');

  const link = school => location.origin + location.pathname + (school && school.code ? '?school=' + encodeURIComponent(school.code) : '');
  const why = e => ({ taken: t('errUnique'), badusername: t('errUsername'), notallowed: t('errNoAccess'), network: t('errNetwork') })[e.code] || e.message || t('errInvalid');

  const used = table => new Set(DB.all('users').map(u => u[COLUMN[table]]).filter(Boolean));
  const withoutLogin = table => { const has = used(table); return DB.live(table).filter(r => !has.has(r.id)); };

  /* one request to the server, with a waiting box */
  async function ask(body) {
    const wait = modal({ icon: '⏳', title: t('loading'), noX: true });
    try { return await g.Remote.office(body); }
    finally { wait.close(); }
  }
  const reloadLogins = async () => { try { await g.Remote.reloadTable('users'); } catch (e) { /* the list catches up on the next reload */ } };

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast(t('copied'), '📋'); }
    catch (e) {
      const area = h('textarea', { class: 'linkbox', rows: 10, readOnly: true, value: text, 'aria-label': t('copyAll') });
      modal({ icon: '📋', title: t('copyAll'), body: area, actions: [{ icon: '👍', label: t('ok'), kind: 'primary' }] });
      setTimeout(() => area.select(), 80);
    }
  }

  const lines = x => [x.name + ' · ' + t('o_' + x.role), t('username') + ': ' + x.username, t('password') + ': ' + x.password].join('\n');

  function printSlips(groups) {
    g.Print.sheet(t('newLogin'), h('div', { class: 'slips' }, groups.map(group => group.made.map(x => h('div', { class: 'slip' },
      h('b', null, group.school.name), h('p', null, x.name + ' · ' + t('o_' + x.role)),
      h('p', null, t('username') + ': ', h('code', null, x.username)),
      h('p', null, t('password') + ': ', h('code', null, x.password)),
      h('small', null, t('slipNote') + ' ' + link(group.school)))))), { noHead: true, noTitle: true, sign: false });
  }

  /* logins with their new passwords, grouped by school: { school, made, skipped } */
  function showLogins(groups) {
    const made = groups.reduce((n, x) => n + x.made.length, 0);
    const skipped = groups.reduce((n, x) => n + (x.skipped || []).filter(s => s.why === 'haslogin').length, 0);
    if (!made) return modal({ icon: '👍', title: t('allHaveLogin'), actions: [{ icon: '👍', label: t('ok'), kind: 'primary' }] });
    beep('win');
    const shown = groups.filter(x => x.made.length);
    /* numbers in the sample schools are made up and must not be messaged */
    const number = (group, x) => (SAMPLES.includes(group.school.id) ? '' : x.mobile);
    const body = h('div', { class: 'stack' }, h('p', { class: 'note warn' }, '🔑 ' + t('shownOnce')),
      shown.map(group => h('section', { class: 'logingroup' }, h('h3', null, (group.school.logo_emoji || '🏫') + ' ' + group.school.name),
        h('div', { class: 'rows' }, group.made.map(x => h('div', { class: 'row static made', 'data-username': x.username },
          h('span', { class: 'grow' }, h('strong', null, x.name), h('small', null, t('o_' + x.role)),
            h('span', { class: 'secret' }, h('code', { class: 'u' }, x.username), h('code', { class: 'p' }, x.password))),
          h('a', { class: 'ibtn wa', href: M.waLink(number(group, x), group.school.name + '\n' + link(group.school) + '\n\n' + lines(x)), target: '_blank', rel: 'noopener noreferrer', 'aria-label': t('sendWhatsApp'), title: t('sendWhatsApp') }, icon('💬'))))))),
      skipped ? h('p', { class: 'note' }, t('alreadyHad', { n: skipped })) : null);
    const everything = () => shown.map(group => group.school.name + '\n' + link(group.school) + '\n\n' + group.made.map(lines).join('\n\n')).join('\n\n\n');
    return modal({ icon: '✅', title: t('loginsReady'), wide: true, body, actions: [
      { icon: '📋', label: t('copyAll'), kind: 'soft', id: 'copyAll', run: () => { copy(everything()); return false; } },
      { icon: '🖨️', label: t('print'), kind: 'soft', id: 'printSlips', run: () => { printSlips(shown); return false; } },
      { icon: '👍', label: t('ok'), kind: 'primary', id: 'loginsOk' }] });
  }

  /* ---------- one new login ---------- */
  function newLogin(after) {
    const m = modal({ icon: '🔑', title: t('newLogin'), body: h('div', { class: 'choices grid' },
      ROLES.map(([role, i]) => btn(i, t('o_' + role), () => { m.close(); loginFor(role, after); }, 'soft big', { 'data-role': role }))) });
  }

  function loginFor(role, after) {
    const table = RECORD[role];
    const people = withoutLogin(table).filter(p => !KINDS[role] || KINDS[role].includes(p.kind));
    let outside = OUTSIDE.includes(role) && !people.length; /* "someone else": not in the records */
    const label = p => (table === 'students' ? p.name + ' · ' + M.sectionName(p.section_id) : table === 'staff' ? p.name + ' · ' + p.emp_code : p.name + ' · ' + p.mobile);
    const select = h('select', { id: 'nlWho', onchange: () => check() }, h('option', { value: '' }, ''),
      people.map(p => [p.id, label(p)]).sort((a, b) => a[1].localeCompare(b[1], undefined, { numeric: true })).map(([v, l]) => h('option', { value: v }, l)));
    const who = h('div', { class: 'fld always' }, h('div', { class: 'box' }, select, h('label', { for: 'nlWho' }, t(S.E[table].one))));
    const none = h('p', { class: 'note' }, people.length ? '' : t('allHaveLogin'));
    const other = form([{ n: 'name', type: 'name', r: 1 }, { n: 'mobile', type: 'mobile' }], {}, { isNew: true });
    const own = form([{ n: 'username', type: 'username', l: 'usernameAuto' }], {}, { isNew: true });
    const toggle = OUTSIDE.includes(role) && people.length ? btn('✍️', t('otherPerson'), () => { beep('click'); outside = !outside; check(); }, 'link', { id: 'nlOther' }) : null;
    const m = modal({ icon: ROLES.find(r => r[0] === role)[1], title: t('newLogin') + ' · ' + t('o_' + role), body: h('div', { class: 'stack' }, none, who, toggle, other.el, own.el), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '🔑', label: t('newLogin'), kind: 'primary', id: 'nlSave', run: async () => {
        const person = outside ? Object.assign({ role }, other.values()) : { role, link: select.value };
        const username = own.values().username;
        if (username) person.username = username;
        try {
          const out = await ask({ action: 'logins', school_id: DB.sid(), people: [person] });
          await reloadLogins();
          m.close();
          if (after) after();
          showLogins([{ school: DB.school(), made: out.made, skipped: out.skipped }]);
        } catch (e) { beep('err'); if (e.code === 'taken') own.setError('username', t('errUnique')); else oops(t('oops'), why(e)); }
        return false;
      } }] });
    const save = m.box.querySelector('#nlSave');
    function check() {
      who.hidden = outside || !people.length;
      none.hidden = outside || !!people.length;
      other.el.hidden = !outside;
      save.disabled = !((outside ? other.ok : !!select.value) && own.ok);
    }
    other.onchange = own.onchange = () => check();
    check();
  }

  /* ---------- logins for a whole class (or the whole staff) at once ---------- */
  function classSlips(after) {
    const options = M.sections().map(s => [s.id, t('class') + ' ' + title('sections', s)]).concat([['staff', t('staffAll')]]);
    let pick = options[0][0], parents = false;
    function wanted() {
      if (pick === 'staff') return withoutLogin('staff').map(p => ({ role: roleOf(p), link: p.id }));
      const kids = M.studentsIn(pick), has = used('students');
      const list = kids.filter(s => !has.has(s.id)).map(s => ({ role: 'student', link: s.id }));
      if (parents) {
        const known = used('guardians');
        /* father, mother and guardian each have their own login */
        for (const id of new Set(kids.flatMap(k => g.Calc.parentIds(k)))) {
          const person = id && DB.get('guardians', id);
          if (person && person.active !== false && !known.has(id)) list.push({ role: 'parent', link: id });
        }
      }
      return list;
    }
    const info = h('p', { class: 'count', 'aria-live': 'polite' });
    const family = h('label', { class: 'fld switch' }, h('input', { type: 'checkbox', id: 'slipParents', onchange: e => { parents = e.target.checked; count(); } }), h('span', { class: 'knob', 'aria-hidden': 'true' }), h('span', null, t('alsoParents')));
    const select = h('select', { id: 'slipClass', onchange: () => { pick = select.value; count(); } }, options.map(([v, l]) => h('option', { value: v }, l)));
    const m = modal({ icon: '🧾', title: t('classSlips'), body: h('div', { class: 'stack' },
      h('div', { class: 'fld always' }, h('div', { class: 'box' }, select, h('label', { for: 'slipClass' }, t('class')))), family, info), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '🔑', label: t('makeLogins'), kind: 'primary', id: 'slipMake', run: async () => {
        const people = wanted();
        const made = [], skipped = [];
        const wait = modal({ icon: '⏳', title: t('loading'), noX: true });
        try {
          for (let i = 0; i < people.length; i += MOST) {
            const out = await g.Remote.office({ action: 'logins', school_id: DB.sid(), people: people.slice(i, i + MOST) });
            made.push(...out.made); skipped.push(...out.skipped);
          }
        } catch (e) { beep('err'); oops(t('oops'), why(e)); } /* the ones already made are still shown */
        wait.close();
        await reloadLogins();
        m.close();
        if (after) after();
        if (made.length || skipped.length) showLogins([{ school: DB.school(), made, skipped }]);
        return false;
      } }] });
    const ok = m.box.querySelector('#slipMake');
    function count() {
      const n = wanted().length;
      family.hidden = pick === 'staff';
      info.textContent = n ? t('found', { n }) : t('allHaveLogin');
      ok.disabled = !n;
    }
    count();
  }

  /* logins for the people just admitted: the child and each parent their own */
  async function makeFor(people) {
    try {
      const out = await ask({ action: 'logins', school_id: DB.sid(), people });
      await reloadLogins();
      showLogins([{ school: DB.school(), made: out.made, skipped: out.skipped }]);
    } catch (e) { beep('err'); oops(t('oops'), why(e)); }
  }

  /* ---------- a new password for one login ---------- */
  async function newPassword(user) {
    if (!(await confirm(t('newPassword'), t('resetAsk', { name: user.name }), { icon: '🔑' }))) return;
    try {
      const out = await ask({ action: 'passwords', ids: [user.id] });
      if (!out.made.length) return oops(t('oops'), t('errNoAccess'));
      showLogins([{ school: DB.get('school', user.school_id) || DB.school(), made: out.made }]);
    } catch (e) { oops(t('oops'), why(e)); }
  }

  /* ---------- the three sample schools (owner only) ---------- */
  const spec = id => g.Demo.SCHOOLS.find(s => s.id === id);
  const there = id => DB.rows('school').some(s => s.id === id && s.active !== false);

  async function makeSamples(after) {
    const groups = [];
    const busy = i => t('samplesBusy', { name: spec(SAMPLES[i]).name, n: i + 1 });
    const wait = modal({ icon: '⏳', title: busy(0), noX: true });
    try {
      for (let i = 0; i < SAMPLES.length; i++) {
        wait.box.querySelector('h2').textContent = busy(i);
        const out = await g.Remote.office({ action: 'sample', school: SAMPLES[i] });
        groups.push({ school: Object.assign({ code: spec(SAMPLES[i]).code, logo_emoji: spec(SAMPLES[i]).emoji }, out.school), made: out.made, skipped: out.skipped });
      }
    } catch (e) { beep('err'); oops(t('oops'), why(e)); } /* logins made before it went wrong are still shown */
    wait.close();
    try { await g.Remote.reload(); } catch (e) { /* the list catches up on the next reload */ }
    if (after) after();
    if (groups.length) showLogins(groups);
  }

  /* the sample logins again, with new passwords (the old ones stop working) */
  async function sampleLogins() {
    if (!(await confirm(t('sampleReset'), t('shownOnce'), { icon: '🔑' }))) return;
    try {
      /* only the logins that came with the samples: ones made by hand keep their passwords */
      const list = (await g.Remote.loginsOf(SAMPLES)).filter(u => u.role !== 'super_admin' && u.active !== false && SAMPLE_NAMES.test(u.username || '')).slice(0, MOST);
      if (!list.length) return oops(t('oops'), t('nothingYet'));
      const out = await ask({ action: 'passwords', ids: list.map(u => u.id) });
      const schoolOf = new Map(list.map(u => [u.id, u.school_id]));
      const order = u => ROLES.findIndex(r => r[0] === u.role);
      showLogins(SAMPLES.map(id => ({ school: DB.get('school', id) || { id, name: spec(id).name }, made: out.made.filter(u => schoolOf.get(u.id) === id).sort((a, b) => order(b) - order(a)) })));
    } catch (e) { oops(t('oops'), why(e)); }
  }

  function samplesPanel(after) {
    const ready = SAMPLES.filter(there).length;
    return h('section', { class: 'panel samples center' }, h('h3', null, '🧪 ' + t('sampleSchools')), h('p', null, t('sampleSchoolsText')),
      h('div', { class: 'actions start' },
        ready < SAMPLES.length ? btn('🏗️', t('makeSamples'), () => makeSamples(after), 'primary', { id: 'makeSamples' }) : null,
        ready ? btn('🔑', t('sampleReset'), () => sampleLogins(), 'soft', { id: 'sampleReset' }) : null));
  }

  g.Access = { newLogin, classSlips, newPassword, samplesPanel, showLogins, makeFor, missingSamples: () => SAMPLES.filter(id => !there(id)) };
})(window);
