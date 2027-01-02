/* modules2.js - calendar, ID cards, library, school profile, reports, WhatsApp practice, settings, backup, help. */
(function (g) {
  'use strict';
  const { h, btn, ibtn, clear, beep, speak, modal, tell, oops, celebrate, confirm, toast, saved, guide, form, title, show, avatar, icon } = g.UI;
  const { t, tv, money } = g.I18N;
  const S = g.SCHEMA, DB = g.DB, U = g.U, Auth = g.Auth, C = g.Calc;
  const Sc = g.Screens, M = g.Modules;
  const { can, isBoss, role, shell, empty } = Sc;

  /* ---------- sections for several classes at once ---------- */
  const byName = (a, b) => a.localeCompare(b, undefined, { numeric: true });
  M.addSections = function (classId, done) {
    const classes = Sc.sortRows('classes', DB.live('classes'));
    if (!classes.length) return oops(t('oops'), t('addFirst', { what: t('classes') }));
    const nameField = S.E.sections.fields.find(f => f.n === 'name'), capField = S.E.sections.fields.find(f => f.n === 'capacity');
    const names = [...new Map(DB.live('sections').map(x => [String(x.name).toLowerCase(), x.name])).values()].sort(byName);
    const picked = new Set(), inClasses = new Set(classId ? [classId] : []);
    const fresh = h('input', { id: 'secName', type: 'text', maxLength: 30, autocomplete: 'off', placeholder: ' ', oninput: () => tell2() });
    const cap = h('input', { id: 'secCap', type: 'text', inputMode: 'numeric', maxLength: 3, autocomplete: 'off', placeholder: ' ', oninput: () => tell2() });
    const say = h('p', { class: 'note', role: 'status', id: 'secSay' });
    /* the ticked names and the typed ones (several with a comma), each once */
    const wanted = () => [...new Map([...picked, ...fresh.value.split(',').map(x => x.trim()).filter(Boolean).map(x => (x.length === 1 ? x.toUpperCase() : x))]
      .map(x => [x.toLowerCase(), x])).values()];
    /* a class keeps one section of a name, a switched-off one too */
    const has = (c, name) => DB.all('sections').some(x => x.class_id === c && String(x.name).toLowerCase() === name.toLowerCase());
    const pairs = () => classes.filter(c => inClasses.has(c.id)).flatMap(c => wanted().map(name => ({ class_id: c.id, name })));
    const wrong = () => wanted().map(name => g.UI.problem(nameField, name, {})).find(Boolean) || (cap.value.trim() ? g.UI.problem(capField, cap.value.trim(), {}) : '');
    function tell2() {
      const all = pairs(), make = all.filter(p => !has(p.class_id, p.name)), bad = wrong();
      say.textContent = bad ? '⚠️ ' + bad : !wanted().length ? '👆 ' + t('secPickName') : !inClasses.size ? '👆 ' + t('secPickClass')
        : [make.length ? '✨ ' + t('secWillMake', { n: make.length }) : '👍 ' + t('secAllThere'), make.length && all.length > make.length ? t('secThere', { n: all.length - make.length }) : ''].filter(Boolean).join(' · ');
    }
    const save = async () => {
      const make = pairs().filter(p => !has(p.class_id, p.name));
      if (wrong() || !make.length) { tell2(); beep('err'); return false; }
      const capacity = cap.value.trim() ? Number(cap.value.trim()) : null;
      await DB.batch(async () => { for (const p of make) await DB.insert('sections', Object.assign({}, p, { capacity }), { quiet: true }); });
      DB.log('create', 'sections', make.map(p => title('classes', DB.get('classes', p.class_id)) + '-' + p.name).join(', ').slice(0, 200));
      m.close(); beep('win'); g.UI.confetti(); toast(t('secMade', { n: make.length }), '🔤');
      if (done) done();
      return false;
    };
    const field = (input, label) => h('div', { class: 'fld' }, h('div', { class: 'box' }, input, h('label', { for: input.id }, label)));
    const m = modal({ icon: '🔤', title: t('secAddTitle'), body: h('div', { class: 'stack' },
      names.length ? h('div', { class: 'fld multi' }, h('span', { class: 'cap' }, t('sections')), g.UI.ticks(names.map(n => [n, n]), picked, { label: t('sections'), id: 'secNames', onchange: () => tell2() })) : null,
      field(fresh, names.length ? t('secNewName') : t('section')),
      h('div', { class: 'fld multi' }, h('span', { class: 'cap' }, t('classes')), g.UI.ticks(classes.map(c => [c.id, t('class') + ' ' + tv(c.name)]), inClasses, { label: t('classes'), id: 'secClasses', onchange: () => tell2() })),
      field(cap, t('capacity')),
      h('p', { class: 'small' }, t('secLater')), say), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '💾', label: t('save'), kind: 'primary', id: 'secSave', run: save }] });
    tell2();
    setTimeout(() => (names.length ? m.box.querySelector('#secNames button') : fresh).focus(), 60);
    return m;
  };

  /* ---------- the subjects of one class: which, pass marks, optional ones and practicals ---------- */
  M.classSubjects = function (classId, done) {
    const cls = DB.get('classes', classId);
    if (!cls) return null;
    const subjects = Sc.sortRows('subjects', DB.live('subjects'));
    if (!subjects.length) return oops(t('oops'), t('addFirst', { what: t('subjects') }));
    /* closed classes count too: a subject must not silently drop out of a class that still has children */
    const everyClass = DB.all('classes').map(c => c.id);
    const defaultPass = C.passMark(DB.school().board, cls.name, DB.school().pass_pct);
    const ruleOf = id => DB.all('class_subjects').find(r => r.class_id === classId && r.subject_id === id);
    const digits = e => { e.target.value = e.target.value.replace(/\D/g, ''); };
    const small = (value, id, label, place, off) => h('label', { class: 'tiny' }, h('span', null, label), h('input', { type: 'text', inputMode: 'numeric', class: 'num', maxLength: 3, value, placeholder: place, disabled: off, 'data-for': id, oninput: digits }));
    const rows = subjects.map(s => {
      const rule = ruleOf(s.id) || {};
      const on = h('input', { type: 'checkbox', checked: C.subjectFits(s, classId), 'data-sub': s.id, onchange: () => { more.hidden = !on.checked; } });
      const pct = small(rule.pass_pct ?? '', s.id, t('passPct'), String(defaultPass), !!s.grade_only);
      const prac = small(rule.practical_max || '', s.id, t('practicalMax'), '0', !!s.grade_only);
      const opt = h('input', { type: 'checkbox', checked: !!rule.optional, 'data-opt': s.id, onchange: () => { who.hidden = !opt.checked; } });
      const who = h('button', { type: 'button', class: 'pickchip', hidden: !rule.optional, 'data-who': s.id, onclick: () => { beep('click'); M.optionTakers(classId, s.id); } }, '🧒 ' + t('whoTakes'));
      const more = h('div', { class: 'submore', hidden: !on.checked }, pct, prac, h('label', { class: 'tiny check' }, opt, h('span', null, t('optionalSubject'))), who);
      return { s, on, pct: pct.querySelector('input'), prac: prac.querySelector('input'), opt, el: h('div', { class: 'subrow' }, h('label', { class: 'check' }, on, h('b', null, tv(s.name)), s.grade_only ? h('span', { class: 'chip' }, '🅰️ ' + t('gradeOnly')) : null), more) };
    });
    const save = async () => {
      const bad = rows.find(r => r.on.checked && (Number(r.pct.value || 0) > 100 || Number(r.prac.value || 0) > 200));
      if (bad) { bad.pct.focus(); return oops(t('oops'), t('errRange', { min: 0, max: 100 })) && false; }
      /* a subject taught only here cannot be left with no class at all */
      const orphan = rows.find(r => !r.on.checked && C.subjectFits(r.s, classId) && (C.subjectClasses(r.s).length ? C.subjectClasses(r.s) : everyClass).every(c => c === classId));
      if (orphan) { await oops(t('oops'), t('onlyClassSubject', { name: tv(orphan.s.name) })); return false; }
      await DB.batch(async () => {
        for (const r of rows) {
          if (r.on.checked !== C.subjectFits(r.s, classId)) {
            let list = C.subjectClasses(r.s).length ? C.subjectClasses(r.s) : everyClass.slice();
            list = r.on.checked ? list.concat([classId]) : list.filter(c => c !== classId);
            await DB.update('subjects', r.s.id, { classes: everyClass.every(c => list.includes(c)) ? '' : list.join(',') }, { quiet: true });
          }
          const old = ruleOf(r.s.id);
          const patch = { pass_pct: r.pct.value === '' ? null : Number(r.pct.value), optional: r.opt.checked, practical_max: Number(r.prac.value) || null };
          const wanted = r.on.checked && !r.s.grade_only && (patch.pass_pct !== null || patch.optional || patch.practical_max) || (r.on.checked && patch.optional);
          if (wanted && !old) await DB.insert('class_subjects', Object.assign({ class_id: classId, subject_id: r.s.id }, patch), { quiet: true });
          else if (wanted) await DB.update('class_subjects', old.id, patch, { quiet: true });
          else if (old) await DB.remove('class_subjects', old.id, { quiet: true });
        }
      });
      DB.log('update', 'class_subjects', classId);
      saved(); m.close();
      if (done) done();
      return false;
    };
    const m = modal({ icon: '📚', title: t('subjects') + ' · ' + t('class') + ' ' + tv(cls.name), wide: true, body: h('div', { class: 'stack' },
      h('p', { class: 'note' }, t('classSubjectsHelp', { pct: defaultPass })), rows.map(r => r.el)), actions: [
      { icon: '↩️', label: t('cancel') }, { icon: '💾', label: t('save'), kind: 'primary', id: 'classSubjectsSave', run: save }] });
    return m;
  };
  /* the children of a class who take an optional subject */
  M.optionTakers = function (classId, subjectId) {
    const secs = DB.all('sections').filter(s => s.class_id === classId).map(s => s.id);
    const kids = DB.live('students').filter(s => secs.includes(s.section_id)).sort((a, b) => title('sections', DB.get('sections', a.section_id)).localeCompare(title('sections', DB.get('sections', b.section_id))) || (a.roll_no || 999) - (b.roll_no || 999));
    const has = s => String(s.opted || '').split(',').filter(Boolean);
    const picked = new Set(kids.filter(s => has(s).includes(subjectId)).map(s => s.id));
    const m = modal({ icon: '🧒', title: t('whoTakes') + ' · ' + tv((DB.get('subjects', subjectId) || {}).name), wide: true,
      body: kids.length ? g.UI.ticks(kids.map(s => [s.id, s.name + ' · ' + title('sections', DB.get('sections', s.section_id))]), picked, { label: t('whoTakes'), id: 'takers' }) : empty(t('empty')),
      actions: [{ icon: '↩️', label: t('cancel') }, { icon: '💾', label: t('save'), kind: 'primary', id: 'takersSave', run: async () => {
        await DB.batch(async () => {
          for (const s of kids) {
            const list = has(s), on = picked.has(s.id);
            if (on === list.includes(subjectId)) continue;
            await DB.update('students', s.id, { opted: (on ? list.concat([subjectId]) : list.filter(x => x !== subjectId)).join(',') }, { quiet: true });
          }
        });
        saved();
      } }] });
    return m;
  };

  /* ---------- calendar ---------- */
  const EVENT_FACE = { holiday: '🏖️', exam: '📝', ptm: '🤝', working: '🏫', event: '🎉' };
  const calState = { aud: '', kind: '' };
  /* a view of one side shows what is theirs and what is for everyone */
  const fitsView = e => (!calState.kind || e.kind === calState.kind) && (!calState.aud || (e.audience || 'all') === 'all' || e.audience === calState.aud || (calState.aud === 'students' && e.audience === 'classes'));
  const dayOffHere = date => C.dayOff(date, { school: DB.school(), events: DB.live('events') });

  M.calendar = function (root) {
    const family = ['parent', 'student'].includes(role());
    const starts = M.years().map(s => s.start_date.slice(0, 7));
    if (!starts.length) starts.push((Number(U.today().slice(0, 4)) - (U.today().slice(5, 7) < '04' ? 1 : 0)) + '-04');
    const months = [...new Set(starts.flatMap(start => {
      let [y, m] = start.split('-').map(Number);
      return Array.from({ length: 12 }, () => { const x = y + '-' + U.pad(m); if (++m > 12) { m = 1; y++; } return x; });
    }))].sort();
    const past = DB.pastYear();
    let month = past ? String(past.start_date).slice(0, 7) : months.includes(U.today().slice(0, 7)) ? U.today().slice(0, 7) : months[months.length - 1];
    const box = h('div', { class: 'stack' });
    const events = () => Sc.scoped('events', DB.live('events')).filter(fitsView);
    const yearOf = () => M.years().find(y => month >= y.start_date.slice(0, 7) && month <= y.end_date.slice(0, 7)) || DB.current();
    function draw() {
      const [yy, mm] = month.split('-').map(Number);
      const first = new Date(yy, mm - 1, 1).getDay(), days = new Date(yy, mm, 0).getDate();
      const list = events();
      const on = d => list.filter(e => d >= e.date && d <= (e.end_date || e.date));
      const cells = [0, 1, 2, 3, 4, 5, 6].map(d => h('b', { class: 'cal-head' }, g.I18N.weekdayShort(d)));
      for (let i = 0; i < first; i++) cells.push(h('span'));
      for (let d = 1; d <= days; d++) {
        const date = month + '-' + U.pad(d), here = on(date), off = dayOffHere(date), half = !off && C.halfDay(date, DB.school());
        const label = g.I18N.date(date) + (off ? ' · ' + t('holiday') : half ? ' · ' + t('o_H') : '') + (here.length ? ' · ' + here.map(e => tv(e.title)).join(', ') : '');
        cells.push(h('button', { type: 'button', class: 'cal ' + (off ? 'hol ' : '') + (date === U.today() ? 'now' : ''), 'data-date': date, 'aria-label': label, onclick: () => {
          beep('click');
          if (here.length || off || half) tell(here.length ? EVENT_FACE[here[0].kind] || '🎉' : off ? '🏖️' : '🌗', g.I18N.date(date), here.map(e => tv(e.title)).join(' · ') || (off ? t('holiday') : t('o_H')));
          else if (can('events', 'c')) Sc.edit('events', null, draw, { preset: { date } });
        } }, h('i', null, d), here.length ? h('em', null, EVENT_FACE[here[0].kind] || '🎉') : half ? h('em', null, '½') : null));
      }
      const inMonth = list.filter(e => e.date.slice(0, 7) <= month && (e.end_date || e.date).slice(0, 7) >= month).sort((a, b) => a.date.localeCompare(b.date));
      clear(box).append(h('div', { class: 'calgrid' }, cells), h('div', { class: 'rows' }, inMonth.map(e => Sc.rowCard('events', e, () => Sc.detail('events', e, draw)))));
      if (!inMonth.length) box.append(empty(t('empty')));
      /* a year with no holidays yet can take last year's, moved on by a year */
      const year = yearOf(), before = year && M.years().filter(y => y.end_date < year.start_date).sort((a, b) => b.start_date.localeCompare(a.start_date))[0];
      if (can('events', 'c') && before && !DB.pastYear() && year.end_date >= U.today()) {
        const inYear = y => DB.live('events').filter(e => e.kind === 'holiday' && e.date >= y.start_date && e.date <= y.end_date);
        const old = inYear(before);
        if (old.length && !inYear(year).length) box.prepend(btn('📋', t('copyHolidays', { n: old.length }), () => copyHolidays(old, draw), 'soft wide', { id: 'copyHolidays' }));
      }
    }
    draw();
    const filters = [
      family ? null : M.picker('calAud', t('eventFor'), [['', t('o_all')]].concat(S.OPT.eventFor.filter(a => a !== 'all' && a !== 'classes').map(a => [a, t('o_' + a)])), calState.aud, v => { calState.aud = v; draw(); }),
      M.picker('calKind', t('type'), [['', t('allTypes')]].concat(S.OPT.eventKind.map(k => [k, (EVENT_FACE[k] || '') + ' ' + t('o_' + k)])), calState.kind, v => { calState.kind = v; draw(); })
    ];
    /* the year's list on paper, as filtered: a holiday list, say */
    const printYear = () => {
      const year = yearOf(), rows = events().filter(e => !year || (e.date >= year.start_date && e.date <= year.end_date)).sort((a, b) => a.date.localeCompare(b.date));
      g.Print.sheet((calState.kind ? t('o_' + calState.kind) : t('calendar')) + (year ? ' · ' + title('sessions', year) : ''), rows.length ? h('table', { class: 'sheet-table' },
        h('thead', null, h('tr', null, h('th', null, t('date')), h('th', null, t('name')), h('th', null, t('type')))),
        h('tbody', null, rows.map(e => h('tr', null, h('td', null, g.I18N.date(e.date) + (e.end_date && e.end_date !== e.date ? ' – ' + g.I18N.date(e.end_date) : '')), h('td', null, tv(e.title)), h('td', null, t('o_' + e.kind)))))) : empty(t('empty')));
    };
    shell(root, { title: t('calendar'), icon: '📆', body: h('div', { class: 'stack' },
      h('div', { class: 'tools' }, M.picker('calMonth', t('month'), months.map(x => [x, g.I18N.monthName(x)]), month, v => { month = v; draw(); }), h('div', { class: 'pickrow' }, filters),
        can('events', 'c') ? btn('➕', t('addNew', { what: t('event') }), () => Sc.edit('events', null, draw), 'primary') : null,
        can('events', 'c') ? btn('🔁', t('repeatEvent'), () => repeatForm(draw), 'soft', { id: 'repeatBtn' }) : null,
        can('events', 'c') && g.Bulk.can('events') ? btn('📥', t('bulkUpload'), () => { beep('click'); g.Bulk.open('events', draw); }, 'soft', { id: 'bulkBtn' }) : null,
        btn('🖨️', t('printList'), printYear, 'soft', { id: 'calPrint' })), box) });
  };

  async function copyHolidays(old, done) {
    const next = d => (d ? (Number(d.slice(0, 4)) + 1) + d.slice(4) : '');
    if (!(await confirm(t('copyHolidays', { n: old.length }), t('copyHolidaysText'), { icon: '📋' }))) return;
    await DB.batch(async () => {
      for (const e of old) await DB.insert('events', { title: e.title, kind: 'holiday', date: next(e.date), end_date: next(e.end_date) || null, audience: e.audience || 'all', class_ids: e.class_ids || '', details: e.details || '' });
    });
    saved(); done();
  }

  /* one event again and again: every week, month or year, with the dates shown before they are made */
  function repeatForm(done) {
    const last = (DB.current() || {}).end_date || (Number(U.today().slice(0, 4)) + 1) + '-03-31';
    const f = form([S.E.events.fields.find(x => x.n === 'title'), S.E.events.fields.find(x => x.n === 'kind'), S.E.events.fields.find(x => x.n === 'audience'), S.E.events.fields.find(x => x.n === 'class_ids'),
      { n: 'date', type: 'date', l: 'firstDate', r: 1 }, { n: 'rule', type: 'select', l: 'repeats', opts: ['weekly', 'monthlyDate', 'monthlyDay', 'yearly'], r: 1 }, { n: 'until', type: 'date', l: 'until', r: 1 },
      { n: 'moved', type: 'select', l: 'ifHoliday', opts: ['next', 'prev', 'skip'], r: 1 }], { kind: 'ptm', audience: 'parents', date: U.today(), rule: 'monthlyDate', until: last, moved: 'next' }, { isNew: true });
    const preview = h('div', { class: 'chips', id: 'repeatPreview' });
    const count = h('p', { class: 'hint' });
    const dates = () => { const v = f.values(); return f.ok && v.until >= v.date ? C.repeatDates({ date: v.date, rule: v.rule, until: v.until, moved: v.moved, off: d => !!dayOffHere(d) }) : []; };
    const show = () => {
      const list = dates();
      count.textContent = t('datesN', { n: list.length });
      clear(preview).append(...list.slice(0, 24).map(d => h('span', { class: 'chip' }, g.I18N.date(d, true))), list.length > 24 ? h('span', { class: 'chip' }, '+' + (list.length - 24)) : '');
    };
    const m = modal({ icon: '🔁', title: t('repeatEvent'), body: h('div', { class: 'stack' }, f.el, count, preview), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '💾', label: t('save'), kind: 'primary', id: 'repeatSave', run: async () => {
        const v = f.values(), list = dates();
        if (!list.length) { beep('err'); return false; }
        const series = U.uid();
        await DB.batch(async () => { for (const date of list) await DB.insert('events', { title: v.title, kind: v.kind, audience: v.audience, class_ids: v.class_ids || '', date, series }); });
        beep('win'); saved(t('datesN', { n: list.length })); done();
      } }] });
    f.onchange = show;
    show();
    return m;
  }
  /* changing or removing the later ones of a repeated event */
  function seriesActions(rec, done) {
    if (!rec.series || !can('events', 'u')) return [];
    const later = () => DB.where('events', { series: rec.series }).filter(e => e.date >= rec.date);
    return [
      { icon: '✏️', label: t('changeLater'), kind: 'soft', id: 'seriesEdit', run: () => {
        const f = form([S.E.events.fields.find(x => x.n === 'title'), S.E.events.fields.find(x => x.n === 'audience'), S.E.events.fields.find(x => x.n === 'class_ids')], rec, { isNew: false });
        modal({ icon: '✏️', title: t('changeLater') + ' · ' + later().length, body: f.el, actions: [{ icon: '↩️', label: t('cancel') }, { icon: '💾', label: t('save'), kind: 'primary', id: 'seriesSave', run: async () => {
          if (!f.ok) { beep('err'); return false; }
          const v = f.values();
          await DB.batch(async () => { for (const e of later()) await DB.update('events', e.id, { title: v.title, audience: v.audience, class_ids: v.class_ids || '' }); });
          saved(); done();
        } }] });
      } },
      can('events', 'd') ? { icon: '🗑️', label: t('deleteLater'), kind: 'soft', id: 'seriesDelete', run: () => {
        (async () => {
          const list = later();
          if (!(await confirm(t('deleteLater'), t('datesN', { n: list.length }), { icon: '🗑️', yes: t('delete'), danger: true }))) return;
          await DB.batch(async () => { for (const e of list) await DB.remove('events', e.id, { quiet: true }); });
          beep('del'); done();
        })();
        return false;
      } } : null
    ].filter(Boolean);
  }
  Object.assign(M, { seriesActions, dayOffHere });

  /* ---------- certificates: asked for, issued, and a whole class's at once ---------- */
  const STAFF_CERTS = ['experience', 'relieving', 'salary', 'service', 'noc', 'appointment', 'appreciation', 'other'];
  const PUPIL_CERTS = S.OPT.certKind.filter(k => !STAFF_CERTS.includes(k) || k === 'other');
  const certKindsFor = person => (person === 'staff' ? STAFF_CERTS : PUPIL_CERTS);
  const certNumber = () => Sc.nextNo('certificates', 'number', 'C-', 4);
  const certOwners = () => {
    const u = Auth.user, family = role() === 'parent' || role() === 'student';
    if (family) return Sc.mine().studentIds.map(id => DB.get('students', id)).filter(Boolean).map(s => ({ person: 'student', id: s.id, name: s.name }));
    const me = u.staff_id && DB.get('staff', u.staff_id);
    return me ? [{ person: 'staff', id: me.id, name: me.name }] : [];
  };
  /* a child, a parent or a member of staff asks; the office issues it */
  function askCertificate(done) {
    const owners = certOwners();
    if (!owners.length) return oops(t('oops'), t('errNoAccess'));
    const kinds = certKindsFor(owners[0].person).filter(k => !['merit', 'participation', 'appointment', 'appreciation', 'relieving', 'other'].includes(k));
    const who = h('select', { id: 'certWho' }, owners.map(o => h('option', { value: o.id }, o.name)));
    const kind = h('select', { id: 'certKind' }, h('option', { value: '' }, t('choose')), kinds.map(k => h('option', { value: k }, t('o_' + k))));
    const why = h('input', { type: 'text', id: 'certWhy', maxLength: 100, placeholder: ' ', autocomplete: 'off' });
    modal({ icon: '📨', title: t('requestCert'), body: h('div', { class: 'stack' },
      owners.length > 1 ? h('div', { class: 'fld always' }, h('div', { class: 'box' }, who, h('label', { for: 'certWho' }, t('name')))) : h('p', { class: 'note' }, owners[0].name),
      h('div', { class: 'fld always' }, h('div', { class: 'box' }, kind, h('label', { for: 'certKind' }, t('type')))),
      h('div', { class: 'fld' }, h('div', { class: 'box' }, why, h('label', { for: 'certWhy' }, t('reason'))))), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '📨', label: t('sendRequest'), kind: 'primary', id: 'certSend', run: async () => {
        if (!kind.value) { beep('err'); toast(t('choose'), '☝️'); return false; }
        const o = owners.find(x => x.id === who.value) || owners[0];
        await DB.insert('certificates', Object.assign({ person: o.person, kind: kind.value, reason: why.value.trim() || null, date: U.today(), status: 'requested', by_user: Auth.user.id },
          o.person === 'staff' ? { staff_id: o.id } : { student_id: o.id }));
        beep('ok'); toast(t('sentForApproval'), '📨');
        if (done) done();
        return true;
      } }] });
  }
  /* yes: it gets its number and today's date; no: it says why */
  async function issueCertificate(c, done) {
    if (c.kind === 'nodues' && c.student_id) {
      const due = g.Fees.ledger(DB.get('students', c.student_id) || {}).balance;
      if (due > 0) return oops(t('oops'), t('duesPending', { amount: money(due) }));
    }
    await DB.update('certificates', c.id, { status: 'issued', number: certNumber(), date: U.today() });
    beep('win'); toast(t('o_issued'), '📜');
    if (done) done();
  }
  function certificateActions(rec, done) {
    const now = DB.get('certificates', rec.id) || rec, mayIssue = isBoss() || (role() === 'staff' && now.person !== 'staff');
    if (now.status === 'requested') {
      return mayIssue && !DB.pastYear() ? [
        { icon: '👎', label: t('reject'), kind: 'soft', id: 'certNo', run: async () => { await DB.update('certificates', now.id, { status: 'rejected' }); beep('del'); toast(t('o_rejected'), '❌'); if (done) done(); } },
        { icon: '📜', label: t('issueIt'), kind: 'primary', id: 'certIssue', run: () => issueCertificate(now, done) }] : [];
    }
    if (now.status === 'rejected') return [];
    return [{ icon: '🖨️', label: t('print'), kind: 'soft', id: 'certPrint', run: () => { g.Print.certificate(DB.get('certificates', now.id) || now); return false; } }];
  }
  /* merit or taking part: tick the children of a class, and each gets one */
  function classCertificates(done) {
    const sections = DB.live('sections').filter(x => x.active !== false);
    const sec = h('select', { id: 'ccSec' }, sections.map(x => h('option', { value: x.id }, title('sections', x))));
    const kind = h('select', { id: 'ccKind' }, ['participation', 'merit'].map(k => h('option', { value: k }, t('o_' + k))));
    const what = h('input', { type: 'text', id: 'ccTitle', maxLength: 80, placeholder: ' ', autocomplete: 'off' });
    const place = h('input', { type: 'text', id: 'ccPlace', maxLength: 20, placeholder: ' ', autocomplete: 'off' });
    const list = h('div', { class: 'chips multi', id: 'ccKids' });
    const picked = new Set();
    const paint = () => {
      const kids = Sc.sortRows('students', DB.live('students').filter(s => s.section_id === sec.value && s.active !== false));
      picked.clear();
      if (kind.value === 'participation') kids.forEach(s => picked.add(s.id));
      clear(list).append(...kids.map(s => h('button', { type: 'button', class: 'pickchip' + (picked.has(s.id) ? ' on' : ''), 'data-kid': s.id, 'aria-pressed': String(picked.has(s.id)), onclick: e => {
        beep('click'); const on = !picked.has(s.id); if (on) picked.add(s.id); else picked.delete(s.id); e.currentTarget.classList.toggle('on', on); e.currentTarget.setAttribute('aria-pressed', String(on)); } }, s.name)));
      placeBox.hidden = kind.value !== 'merit';
    };
    const placeBox = h('div', { class: 'fld' }, h('div', { class: 'box' }, place, h('label', { for: 'ccPlace' }, t('position'))));
    sec.addEventListener('change', paint); kind.addEventListener('change', paint);
    const make = async () => {
      if (!what.value.trim() || !picked.size || (kind.value === 'merit' && !place.value.trim())) { beep('err'); toast(t('choose'), '☝️'); return null; }
      const made = [];
      await DB.batch(async () => {
        for (const id of picked) {
          made.push(await DB.insert('certificates', { person: 'student', student_id: id, kind: kind.value, title: what.value.trim(), reason: kind.value === 'merit' ? place.value.trim() : null, number: certNumber(), date: U.today(), status: 'issued' }));
        }
      });
      beep('win'); g.UI.confetti(); toast(t('added'), '📜');
      if (done) done();
      return made;
    };
    modal({ icon: '🏅', title: t('classWise'), body: h('div', { class: 'stack' },
      h('div', { class: 'fld always' }, h('div', { class: 'box' }, sec, h('label', { for: 'ccSec' }, t('class')))),
      h('div', { class: 'fld always' }, h('div', { class: 'box' }, kind, h('label', { for: 'ccKind' }, t('type')))),
      h('div', { class: 'fld' }, h('div', { class: 'box' }, what, h('label', { for: 'ccTitle' }, t('eventName')))), placeBox,
      h('p', { class: 'note' }, t('tickStudents')), list), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '💾', label: t('save'), kind: 'soft', id: 'ccSave', run: async () => !!(await make()) },
      { icon: '🖨️', label: t('saveAndPrint'), kind: 'primary', id: 'ccPrint', run: async () => { const made = await make(); if (!made) return false; setTimeout(() => g.Print.certificates(made), 50); return true; } }] });
    paint();
  }
  Object.assign(M, { askCertificate, certificateActions, classCertificates, certKindsFor });

  /* ---------- ID cards, pickup cards and the gate (cards.js) ---------- */
  M.idcards = (root, tab) => g.Cards.idcards(root, tab);
  M.gate = root => g.Cards.gate(root);

  /* ---------- library ---------- */
  const ebookFiles = b => g.Files.of('ebook', b.id);
  const readable = b => ebookFiles(b).length > 0 || !!b.link;
  const coverOf = (b, size) => (b.cover && /^data:image\//.test(b.cover) ? h('img', { class: 'cover ' + (size || ''), src: b.cover, alt: '' })
    : h('span', { class: 'cover none ' + (size || ''), 'aria-hidden': 'true' }, '📗'));
  /* the school's own pages open in the reader; a big book kept elsewhere opens at its link */
  function readBook(b) {
    beep('click');
    if (ebookFiles(b).length) return g.Reader.open(b);
    if (b.link) g.open(b.link, '_blank', 'noopener');
  }
  /* who may put an e-book's pages up: the office, and teachers */
  const mayEbook = () => !DB.pastYear() && ['super_admin', 'admin', 'staff', 'teacher'].includes(role()) && can('books', 'c');
  const bookLine = b => [b.author, b.class_id ? title('classes', DB.get('classes', b.class_id)) : '', b.subject_id ? title('subjects', DB.get('subjects', b.subject_id)) : ''].filter(Boolean).join(' · ');

  /* the pages of one e-book: what is there, adding more, and taking one away */
  function bookPages(book, after) {
    const list = h('div', { class: 'rows' }), chosen = h('div', { class: 'stack' }), bar = h('div', { class: 'progress', hidden: true }, h('i')), say = h('p', { class: 'note', 'aria-live': 'polite', hidden: true });
    let picked = [], busy = false;
    const pick = h('input', { type: 'file', multiple: true, accept: 'application/pdf,image/png,image/jpeg,image/webp,image/gif', class: 'visuallyhidden', id: 'ebookPick', 'aria-label': t('chooseFiles') });
    const choose = btn('📂', t('chooseFiles'), () => { beep('click'); pick.click(); }, 'soft big', { id: 'ebookChoose' });
    const send = btn('📤', t('uploadFiles'), () => upload(), 'primary big', { id: 'ebookSend' });
    function paintList() {
      const files = ebookFiles(book);
      clear(list).append(...files.map((f, i) => h('div', { class: 'row static', 'data-file': f.id }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, g.Files.kindOf({ type: f.mime, name: f.name }) === 'pdf' ? '📕' : '🖼️'),
        h('span', { class: 'grow' }, h('strong', { dir: 'auto' }, (i + 1) + '. ' + f.name), h('small', null, g.Files.size(f.size))),
        can('books', 'c') ? ibtn('🗑️', t('remove'), async () => {
          if (!(await confirm(t('removeFileAsk'), f.name, { icon: '🗑️', danger: true, yes: t('remove'), yesIcon: '🗑️' }))) return;
          try { await g.Files.remove(f); beep('del'); paintList(); } catch (e) { oops(t('oops'), e.message); }
        }, 'soft') : null)));
    }
    function paintChosen() {
      const bad = picked.map(f => g.Files.problem(f, 'ebook')).filter(Boolean);
      const total = picked.reduce((n, f) => n + f.size, 0);
      clear(chosen).append(...[picked.length ? h('p', { class: 'note', id: 'ebookChosen' }, t('chosenFiles', { n: picked.length, size: g.Files.size(total) })) : null,
        ...bad.map(x => h('p', { class: 'note warn' }, x))].filter(Boolean));
      send.disabled = busy || !picked.length || bad.length > 0;
      send.hidden = !picked.length;
    }
    pick.addEventListener('change', () => { picked = [...pick.files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })); pick.value = ''; paintChosen(); });
    async function upload() {
      if (busy || !picked.length) return;
      busy = true;
      send.disabled = choose.disabled = true;
      bar.hidden = say.hidden = false;
      let page = ebookFiles(book).reduce((n, f) => Math.max(n, Number(f.page) || 0), 0), done = 0;
      const total = picked.length;
      const step = part => { bar.firstChild.style.width = Math.round(100 * (done + part) / total) + '%'; };
      try {
        for (const f of picked.slice()) {
          say.textContent = t('uploadingOf', { n: done + 1, total });
          step(0);
          await g.Files.save(f, { area: 'ebook', ref_id: book.id, page: Math.min(999, ++page) }, step);
          done += 1;
          picked.shift();
          paintList();
        }
        beep('win');
        toast(t('addedToLibrary'), '📚');
      } catch (e) {
        oops(t('oops'), e.message);
      }
      busy = false;
      choose.disabled = false;
      bar.hidden = say.hidden = true;
      paintChosen();
    }
    const link = form([S.E.books.fields.find(f => f.n === 'link')], book, { isNew: false });
    const keepLink = btn('💾', t('save'), async () => {
      if (!link.ok) return oops(t('oops'), t('errFix'));
      await DB.update('books', book.id, { link: link.values().link || '' });
      book = DB.get('books', book.id) || book;
      saved();
    }, 'soft', { id: 'ebookLink' });
    paintList();
    paintChosen();
    /* the link is a field of the book itself: a teacher may change only a book they added */
    const mayLink = can('books', 'u') && !((S.E.books.mineToEdit || []).includes(role()) && book.by_user !== Auth.user.id);
    modal({ icon: '📱', title: t('ebookPages') + ' · ' + book.title, wide: true, body: h('div', { class: 'stack' },
      h('p', { class: 'note' }, '©️ ' + t('copyrightNote')), list, h('div', { class: 'center' }, choose, pick), chosen, send, say, bar,
      mayLink ? h('div', { class: 'stack', id: 'linkBox' }, link.el, h('div', { class: 'center' }, keepLink)) : null), onClose: () => { if (after) after(); } });
  }

  function bookActions(rec, done) {
    const b = DB.get('books', rec.id) || rec;
    return [
      readable(b) ? { icon: '📖', label: t('readNow'), kind: 'primary', id: 'readBtn', run: () => { readBook(b); return false; } } : null,
      mayEbook() && b.active !== false ? { icon: '📱', label: t('ebookPages'), kind: 'soft', id: 'pagesBtn', run: () => { bookPages(b, done); } } : null,
      libDesk() && b.active !== false && Number(b.copies) > 0 ? { icon: '📕', label: t('shelfLoss'), kind: 'soft', id: 'shelfLossBtn', run: () => { shelfLoss(b, done); return false; } } : null
    ];
  }

  /* ---------- books that come back late, torn or not at all ---------- */
  const borrower = x => (x.student_id ? DB.get('students', x.student_id) : DB.get('staff', x.staff_id)) || {};
  const libDesk = () => ['super_admin', 'admin', 'staff'].includes(role()) && can('issues', 'u') && !DB.pastYear();
  const BOOK_BACK = { good: '✅', slight: '📗', heavy: '📙', useless: '🗑️', lost: '❓', other: '✏️' };
  const GONE = ['useless', 'lost'];
  const outOf = id => DB.all('issues').filter(x => x.book_id === id && !x.return_date).length;
  const lossesOf = id => DB.live('book_losses').filter(x => x.book_id === id && !x.found_date);
  const countLoss = (id, kind) => lossesOf(id).filter(x => x.kind === kind).reduce((n, x) => n + Number(x.copies || 1), 0);
  /* in stock, on the shelf, with somebody, and gone */
  function bookCounts(b) {
    const out = outOf(b.id), lost = countLoss(b.id, 'lost'), useless = countLoss(b.id, 'useless');
    const chip = (label, n, cls) => h('span', { class: 'chip ' + (cls || '') }, t(label) + ': ' + n);
    return h('p', { class: 'center chipsrow bookcounts' }, chip('countStock', Number(b.copies || 0)), chip('countShelf', Math.max(0, Number(b.copies || 0) - out), 'ok'), chip('countOut', out),
      lost ? chip('o_lost', lost, 'warn') : null, useless ? chip('o_useless', useless, 'warn') : null);
  }
  const fineOwed = x => Math.max(0, Math.round((Number(x.fine || 0) - Number(x.waived || 0)) * 100) / 100);
  /* what of one fine is still to be paid; null where this login cannot tell */
  function fineLeft(x) {
    if (!fineOwed(x)) return 0;
    if (x.staff_id) return x.paid_date ? 0 : fineOwed(x);
    const s = DB.get('students', x.student_id);
    if (!s || !can('payments', 'r')) return null;
    const line = g.Fees.ledger(s).lines.find(l => l.kind === 'lib' && l.issue === x.id);
    return line ? line.balance : null;
  }
  const fineChip = x => {
    if (!Number(x.fine || 0)) return null;
    if (!fineOwed(x)) return h('span', { class: 'chip ok' }, t('fineForgiven'));
    const left = fineLeft(x);
    if (left === null) return h('span', { class: 'chip' }, money(fineOwed(x)));
    return h('span', { class: 'chip ' + (left > 0 ? 'warn' : 'ok') }, left > 0 ? t('toPayAmount', { amount: money(left) }) : t('paidAmount', { amount: money(fineOwed(x)) }));
  };

  const amountInput = (id, value) => h('input', { type: 'text', inputMode: 'decimal', id, maxLength: 6, value: value === undefined ? '' : String(value), autocomplete: 'off' });
  const floating = (input, label) => h('div', { class: 'fld always' }, h('div', { class: 'box' }, input, h('label', { for: input.id }, label)));
  const asAmount = input => { const v = String(input.value || '').trim(); return /^\d{1,6}(\.\d{1,2})?$/.test(v) ? Number(v) : NaN; };

  /* taking a book back: how it is, and what that costs */
  function giveBack(x, after) {
    const book = DB.get('books', x.book_id) || {}, who = borrower(x), today = U.today();
    let condition = 'good', replaced = false;
    const chips = h('div', { class: 'chips quick backkinds', role: 'radiogroup', 'aria-label': t('bookCondition') });
    const same = h('input', { type: 'checkbox', id: 'backSame' });
    same.addEventListener('change', () => { replaced = same.checked; beep('click'); paint(); });
    const sameRow = h('label', { class: 'row check' }, same, h('span', { class: 'grow' }, '🔁 ' + t('replacedSame')));
    const amount = amountInput('backAmount'), why = h('input', { type: 'text', id: 'backWhy', maxLength: 120, autocomplete: 'off' });
    const amountRow = floating(amount, t('fineForBook')), whyRow = floating(why, t('fineReason'));
    const priceNote = h('p', { class: 'note warn' }, t('noPriceHint'));
    const sum = h('div', { class: 'backsum center', 'aria-live': 'polite' });
    amount.addEventListener('input', () => paint());
    why.addEventListener('input', () => paint());
    const parts = () => {
      const f = C.bookFine({ price: book.price, due: x.due_date, date: today, condition, replaced, rules: DB.school() });
      const typed = condition === 'other' || f.priceless;
      const damage = typed ? asAmount(amount) : f.damage;
      return Object.assign(f, { typed, damage, total: f.late + (damage || 0) });
    };
    function paint() {
      const p = parts();
      clear(chips).append(...Object.keys(BOOK_BACK).map(k => h('button', { type: 'button', role: 'radio', 'data-back': k, class: 'pickchip' + (condition === k ? ' on' : ''), 'aria-checked': String(condition === k),
        onclick: () => { beep('pop'); condition = k; if (k === 'good' || k === 'other') { replaced = false; same.checked = false; } paint(); } }, BOOK_BACK[k] + ' ' + t('o_' + k))));
      sameRow.hidden = condition === 'good' || condition === 'other';
      amountRow.hidden = !p.typed;
      priceNote.hidden = !p.priceless;
      whyRow.hidden = condition === 'good';
      const lines = [p.days ? h('p', null, t('lateLine', { n: p.days, amount: money(p.late) })) : null,
        condition !== 'good' && !p.typed && p.damage ? h('p', null, t('damageLine', { amount: money(p.damage) })) : null,
        h('p', { class: 'sum-big' }, p.total > 0 ? t('fineTotal', { amount: money(p.total) }) : '👍 ' + t('noFine')),
        p.total > 0 && x.student_id ? h('p', { class: 'note' }, t('fineToFees')) : null];
      clear(sum).append(...lines.filter(Boolean));
    }
    paint();
    modal({ icon: '↩️', title: t('returnBook'), wide: true, body: h('div', { class: 'stack giveback' },
      h('p', { class: 'center' }, h('strong', { dir: 'auto' }, book.title || ''), h('br'), h('small', null, (who.name || '') + ' · ' + t('dueDate') + ' ' + g.I18N.date(x.due_date))),
      chips, sameRow, priceNote, amountRow, whyRow, sum), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '✅', label: t('takeBack'), kind: 'primary', id: 'takeBack', run: async () => {
        const p = parts();
        if (p.typed && !(p.damage > 0)) { beep('err'); amount.focus(); await oops(t('oops'), t('errAmount')); return false; }
        if (condition === 'other' && why.value.trim().length < 3) { beep('err'); why.focus(); await oops(t('oops'), t('errWhy')); return false; }
        const note = condition === 'good' ? '' : why.value.trim();
        await DB.batch(async () => {
          await DB.update('issues', x.id, { return_date: today, condition, replaced, fine: p.total, fine_note: note });
          if (GONE.includes(condition) && !replaced && book.id) {
            await DB.insert('book_losses', { book_id: book.id, student_id: x.student_id || null, staff_id: x.staff_id || null, issue_id: x.id, kind: condition, copies: 1, date: today, note, done_by: Auth.user.name });
            await DB.update('books', book.id, { copies: Math.max(0, Number(book.copies || 0) - 1) });
          }
        });
        saved();
        if (p.total > 0) toast(t('fineAdded', { amount: money(p.total) }), '💰');
        if (after) after();
      } }] });
  }

  /* a book lost or spoilt while it stood in the library: only the stock goes down */
  function shelfLoss(book, after) {
    let kind = 'lost';
    const free = Math.max(0, Number(book.copies || 0) - outOf(book.id));
    if (!free) return tell(t('noCopyOnShelf'), '', { icon: '📚' });
    const chips = h('div', { class: 'chips quick', role: 'radiogroup', 'aria-label': t('type') });
    const count = h('input', { type: 'text', inputMode: 'numeric', id: 'lossCount', maxLength: 2, value: '1' });
    const why = h('input', { type: 'text', id: 'lossWhy', maxLength: 120, autocomplete: 'off' });
    const paint = () => clear(chips).append(...['lost', 'useless'].map(k => h('button', { type: 'button', role: 'radio', 'data-loss': k, class: 'pickchip' + (kind === k ? ' on' : ''), 'aria-checked': String(kind === k),
      onclick: () => { beep('pop'); kind = k; paint(); } }, BOOK_BACK[k] + ' ' + t('o_' + k))));
    paint();
    modal({ icon: '📕', title: t('shelfLoss'), body: h('div', { class: 'stack' }, h('p', { class: 'center' }, h('strong', { dir: 'auto' }, book.title), h('br'), h('small', null, t('countShelf') + ': ' + free)),
      chips, floating(count, t('copies')), floating(why, t('note'))), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '✅', label: t('save'), kind: 'primary', id: 'saveLoss', run: async () => {
        const n = /^\d{1,2}$/.test(count.value.trim()) ? Number(count.value) : 0;
        if (!(n >= 1 && n <= free)) { beep('err'); count.focus(); await oops(t('oops'), t('errRange', { min: 1, max: free })); return false; }
        const now = DB.get('books', book.id) || book;
        await DB.batch(async () => {
          await DB.insert('book_losses', { book_id: book.id, kind, copies: n, date: U.today(), note: why.value.trim(), done_by: Auth.user.name });
          await DB.update('books', book.id, { copies: Math.max(0, Number(now.copies || 0) - n) });
        });
        saved();
        if (after) after();
      } }] });
  }

  /* a lost book that turns up: back on the shelf, and the money for the book itself is taken off */
  async function foundBook(loss) {
    const book = DB.get('books', loss.book_id), x = loss.issue_id && DB.get('issues', loss.issue_id);
    const late = x ? C.bookFine({ price: book && book.price, due: x.due_date, date: x.return_date || U.today(), condition: 'good', rules: DB.school() }).late : 0;
    const off = x ? Math.max(0, fineOwed(x) - late) : 0;
    if (!(await confirm(t('bookFound'), off ? t('bookFoundMoney', { amount: money(off) }) : t('bookFoundAsk'), { icon: '🎉', yes: t('bookFound') }))) return false;
    await DB.batch(async () => {
      await DB.update('book_losses', loss.id, { found_date: U.today() });
      if (book) await DB.update('books', book.id, { copies: Math.min(999, Number(book.copies || 0) + Number(loss.copies || 1)) });
      if (off) await DB.update('issues', x.id, { waived: Number(x.waived || 0) + off, waive_note: t('bookFound') });
    });
    saved();
    return true;
  }
  /* money back into the till only an admin takes off a fine, so where one is tied to the loss only they may say "found" */
  const mayFind = loss => libDesk() && (isBoss() || !(loss.issue_id && fineOwed(DB.get('issues', loss.issue_id) || {})));

  function lossList(after) {
    const box = h('div', { class: 'rows' });
    const draw = () => {
      const list = DB.live('book_losses').slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
      clear(box).append(...(list.length ? list.map(x => {
        const b = DB.get('books', x.book_id) || {}, who = x.student_id || x.staff_id ? borrower(x).name || '' : t('inLibrary');
        return h('div', { class: 'row static', 'data-loss': x.id }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, BOOK_BACK[x.kind] || '📕'),
          h('span', { class: 'grow' }, h('strong', { dir: 'auto' }, (b.title || '') + (Number(x.copies) > 1 ? ' × ' + x.copies : '')),
            h('small', null, [t('o_' + x.kind), who, g.I18N.date(x.date), x.done_by].filter(Boolean).join(' · ')), x.note ? h('small', { dir: 'auto' }, x.note) : null),
          x.found_date ? h('span', { class: 'chip ok' }, t('foundOnDay', { date: g.I18N.date(x.found_date) }))
            : mayFind(x) ? btn('🎉', t('bookFound'), async () => { if (await foundBook(x)) draw(); }, 'soft') : null);
      }) : [empty(t('nothingYet'), '📚')]));
    };
    draw();
    modal({ icon: '📕', title: t('lostBooks'), wide: true, body: box, onClose: () => { if (after) after(); } });
  }

  /* one fine: what it is for, and (for the right person) forgiving it or taking the cash from staff */
  function fineBox(x, after) {
    const b = DB.get('books', x.book_id) || {}, who = borrower(x);
    const left = fineLeft(x);
    const amount = amountInput('waiveAmount'), why = h('input', { type: 'text', id: 'waiveWhy', maxLength: 120, autocomplete: 'off' });
    const mayWaive = libDesk() && isBoss() && fineOwed(x) > 0;
    const actions = [{ icon: '↩️', label: t('cancel') }];
    if (x.staff_id && left > 0 && libDesk()) actions.push({ icon: '💵', label: t('fineReceived'), kind: 'soft', id: 'fineCash', run: async () => {
      await DB.update('issues', x.id, { paid_date: U.today() }); saved(); if (after) after();
    } });
    if (mayWaive) actions.push({ icon: '🤝', label: t('waiveFine'), kind: 'primary', id: 'waiveSave', run: async () => {
      const n = asAmount(amount);
      if (!(n > 0 && n <= fineOwed(x))) { beep('err'); amount.focus(); await oops(t('oops'), t('errRange', { min: 1, max: fineOwed(x) })); return false; }
      if (why.value.trim().length < 3) { beep('err'); why.focus(); await oops(t('oops'), t('errWhy')); return false; }
      await DB.update('issues', x.id, { waived: Number(x.waived || 0) + n, waive_note: why.value.trim() });
      saved(); if (after) after();
    } });
    modal({ icon: '💰', title: t('libraryFine'), body: h('div', { class: 'stack' },
      h('p', { class: 'center' }, h('strong', { dir: 'auto' }, b.title || ''), h('br'), h('small', null, [who.name, x.condition ? t('o_' + x.condition) : '', g.I18N.date(x.return_date)].filter(Boolean).join(' · '))),
      h('p', { class: 'sum-big center' }, money(fineOwed(x))), Number(x.waived) ? h('p', { class: 'note center' }, t('waivedOff', { amount: money(x.waived) }) + (x.waive_note ? ' · ' + x.waive_note : '')) : null,
      x.fine_note ? h('p', { class: 'small center', dir: 'auto' }, x.fine_note) : null, h('p', { class: 'center' }, fineChip(x)),
      mayWaive ? h('div', { class: 'stack' }, floating(amount, t('waiveAmount')), floating(why, t('waiveReason'))) : null), actions });
  }
  const finedIssues = () => Sc.scoped('issues', DB.all('issues')).filter(x => Number(x.fine) > 0)
    .sort((a, b) => String(b.return_date || '').localeCompare(String(a.return_date || '')));
  function fineRow(x, after) {
    const b = DB.get('books', x.book_id) || {}, who = borrower(x);
    return h('button', { type: 'button', class: 'row', 'data-fine': x.id, onclick: () => { beep('click'); fineBox(x, after); } },
      h('span', { class: 'avatar', 'aria-hidden': 'true' }, BOOK_BACK[x.condition] || '⏰'),
      h('span', { class: 'grow' }, h('strong', { dir: 'auto' }, b.title || ''), h('small', null, [who.name, g.I18N.date(x.return_date)].filter(Boolean).join(' · '))), fineChip(x));
  }
  function fineList(after) {
    const box = h('div', { class: 'rows' });
    const draw = () => { const list = finedIssues(); clear(box).append(...(list.length ? list.map(x => fineRow(x, () => { draw(); if (after) after(); })) : [empty(t('nothingYet'), '💰')])); };
    draw();
    modal({ icon: '💰', title: t('fines'), wide: true, body: box, onClose: () => { if (after) after(); } });
  }

  /* the rules are the school's: only its admin changes them */
  function libRules(after) {
    const fields = S.E.school.fields.filter(f => f.n.startsWith('lib_')).map(f => Object.assign({}, f, { hidden: 0, r: 1 }));
    const values = {};
    for (const f of fields) { const v = DB.school()[f.n]; values[f.n] = v === undefined || v === null || v === '' ? f.d : v; }
    const rules = form(fields, values, { isNew: false });
    modal({ icon: '⚙️', title: t('libRules'), body: h('div', { class: 'stack' }, h('p', { class: 'note' }, t('libRulesNote')), rules.el), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '💾', label: t('save'), kind: 'primary', id: 'saveRules', run: async () => {
        rules.refresh();
        if (!rules.ok) { beep('err'); return false; }
        await DB.saveSchool(rules.values());
        saved();
        if (after) after();
      } }] });
  }

  M.library = function (root) {
    const family = ['parent', 'student'].includes(role());
    /* a family starts on the e-library, unless a book is with their child or a fine is waiting */
    const waiting = family && Sc.scoped('issues', DB.all('issues')).some(x => !x.return_date || fineLeft(x) > 0);
    let tab = M.libraryTab || (family && !waiting ? 'ebooks' : 'books');
    const box = h('div', { class: 'stack' });
    const mine = family ? Sc.mine().students : [];
    const filter = { q: '', cls: '', sub: '' };
    /* a child's own class first, when there is something for it */
    const myClasses = new Set(mine.map(s => (DB.get('sections', s.section_id) || {}).class_id).filter(Boolean));
    if (myClasses.size === 1 && DB.live('books').some(b => readable(b) && myClasses.has(b.class_id))) filter.cls = [...myClasses][0];
    const chips = h('div', { class: 'chips quick filters', role: 'tablist' });
    const search = h('input', { type: 'search', id: 'libSearch', placeholder: ' ', autocomplete: 'off' });
    const pickOf = (id, entity, key, all) => {
      const used = [...new Set(DB.live('books').map(b => b[key]).filter(Boolean))].map(v => [v, title(entity, DB.get(entity, v))])
        .sort((a, b) => a[1].localeCompare(b[1], undefined, { numeric: true }));
      if (!used.length) return null;
      const el = h('select', { id, 'aria-label': all }, h('option', { value: '' }, all), used.map(([v, l]) => h('option', { value: v }, l)));
      el.value = filter[key === 'class_id' ? 'cls' : 'sub'];
      el.addEventListener('change', () => { filter[key === 'class_id' ? 'cls' : 'sub'] = el.value; draw(); });
      return h('label', { class: 'pick' }, icon(key === 'class_id' ? '🏫' : '📘'), el);
    };
    const bar = h('div', { class: 'tools' }, h('div', { class: 'fld grow' }, h('div', { class: 'box' }, search, h('label', { for: 'libSearch' }, t('search')))),
      ...[pickOf('libClass', 'classes', 'class_id', t('allClasses')), pickOf('libSubject', 'subjects', 'subject_id', t('allSubjects'))].filter(Boolean));
    search.addEventListener('input', () => { filter.q = search.value.trim().toLowerCase(); draw(); });
    const fits = b => (!filter.cls || b.class_id === filter.cls) && (!filter.sub || b.subject_id === filter.sub)
      && (!filter.q || (b.title + ' ' + (b.author || '') + ' ' + (b.isbn || '')).toLowerCase().includes(filter.q));
    const shelfBooks = () => DB.live('books').filter(fits).sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }));

    const soon = new Date(); soon.setDate(soon.getDate() + 14);
    /* lending and covers belong to the shelf of paper books */
    const lend = h('div', { class: 'stack' }, ...[
      can('issues', 'c') ? btn('➕', t('giveBook'), () => Sc.edit('issues', null, draw, { preset: { due_date: U.ymd(soon) } }), 'primary big', { id: 'giveBook' }) : null,
      h('div', { class: 'actions libtools' }, ...[
        ['super_admin', 'admin', 'staff', 'teacher'].includes(role()) ? btn('💰', t('fines'), () => { beep('click'); fineList(draw); }, 'soft', { id: 'finesBtn' }) : null,
        ['super_admin', 'admin', 'staff', 'teacher'].includes(role()) ? btn('📕', t('lostBooks'), () => { beep('click'); lossList(draw); }, 'soft', { id: 'lossBtn' }) : null,
        isBoss() && !DB.pastYear() ? btn('⚙️', t('libRules'), () => { beep('click'); libRules(draw); }, 'soft', { id: 'rulesBtn' }) : null,
        ['super_admin', 'admin', 'staff'].includes(role()) && can('books', 'u') && !DB.pastYear() && DB.live('books').length ? btn('📸', t('bulkCovers'), () => { beep('click'); g.Bulk.photos('books', draw); }, 'soft', { id: 'coversBtn' }) : null].filter(Boolean))].filter(Boolean));
    function draw() {
      clear(chips).append(...[['books', '📚', 'books'], ['ebooks', '📱', 'ebooks']].map(([id, ic, label]) => h('button', { type: 'button', role: 'tab', class: 'pickchip' + (tab === id ? ' on' : ''), 'data-tab': id, 'aria-selected': String(tab === id),
        onclick: () => { beep('pop'); tab = M.libraryTab = id; draw(); } }, ic + ' ' + t(label))));
      clear(box);
      lend.hidden = tab !== 'books' || !lend.childNodes.length;
      if (tab === 'ebooks') return drawEbooks();
      const open = Sc.scoped('issues', DB.all('issues')).filter(x => !x.return_date).sort((a, b) => a.due_date.localeCompare(b.due_date));
      box.append(h('h3', null, '🔖 ' + t('givenBooks') + ' (' + open.length + ')'));
      if (!open.length) box.append(empty(t('empty')));
      box.append(h('div', { class: 'rows' }, open.map(x => {
        const late = x.due_date < U.today();
        const b = DB.get('books', x.book_id);
        return h('div', { class: 'row static', 'data-id': x.id }, b ? coverOf(b) : h('span', { class: 'avatar', 'aria-hidden': 'true' }, '📖'),
          h('span', { class: 'grow wide' }, h('strong', null, title('books', b)), h('small', null, (borrower(x).name || '') + ' · ' + t('dueDate') + ' ' + g.I18N.date(x.due_date))),
          late ? h('span', { class: 'chip warn' }, '⏰ ' + t('late')) : null,
          can('issues', 'u') && !DB.pastYear() ? btn('↩️', t('returnBook'), () => giveBack(x, draw), 'soft') : null);
      })));
      if (family) {
        const fined = finedIssues();
        if (fined.length) box.append(h('h3', null, '💰 ' + t('fines') + ' (' + fined.length + ')'), h('div', { class: 'rows' }, fined.map(x => fineRow(x, draw))));
        return;
      }
      const books = shelfBooks();
      box.append(h('h3', null, '📚 ' + t('books') + ' (' + books.length + ')'), bar);
      if (!books.length) return box.append(empty(t('nothingYet')));
      box.append(Sc.paged(books, b => {
        const out = outOf(b.id);
        return h('div', { class: 'row static book', 'data-book': b.id }, coverOf(b),
          h('button', { type: 'button', class: 'grow linkrow', onclick: () => Sc.detail('books', b, draw) }, h('strong', null, b.title), h('small', null, bookLine(b))),
          readable(b) ? btn('📖', t('readNow'), () => readBook(b), 'soft', { 'data-read': b.id }) : null,
          b.copies > 0 ? h('span', { class: 'chip ' + (out < b.copies ? 'ok' : 'warn') }, t('left', { n: Math.max(0, b.copies - out) })) : null);
      }, 40));
    }
    function drawEbooks() {
      const books = shelfBooks().filter(b => readable(b) || (mayEbook() && !b.copies));
      if (mayEbook()) box.append(h('div', { class: 'actions start' }, btn('➕', t('addEbook'), () => Sc.edit('books', null, rec => { draw(); if (rec) bookPages(rec, draw); }, { preset: { copies: 0, class_id: filter.cls, subject_id: filter.sub } }), 'primary big', { id: 'addEbook' })));
      box.append(bar);
      if (!books.length) return box.append(empty(t('noEbooks'), '📚'));
      box.append(h('div', { class: 'shelf' }, books.map(b => h('div', { class: 'ebook', 'data-book': b.id },
        h('button', { type: 'button', class: 'ebook-face', 'aria-label': t('readNow') + ': ' + b.title, onclick: () => (readable(b) ? readBook(b) : Sc.detail('books', b, draw)) }, coverOf(b, 'big')),
        h('strong', { dir: 'auto' }, b.title), h('small', null, bookLine(b)),
        h('div', { class: 'acts' }, readable(b) ? btn('📖', t('readNow'), () => readBook(b), 'primary', { 'data-read': b.id }) : null,
          mayEbook() ? ibtn('📱', t('ebookPages'), () => { beep('click'); bookPages(b, draw); }, 'soft') : null)))));
    }
    draw();
    shell(root, { title: t('libraryTitle'), icon: '📚', body: h('div', { class: 'stack' }, chips, lend, box) });
  };
  Object.assign(M, { readBook, bookActions, bookPages, bookCounts, fineBox, fineOwed, fineLeft, giveBack, shelfLoss });

  /* ---------- school profile ---------- */
  const LOGOS = ['🌅', '📚', '🦉', '⭐', '🌳', '🏫', '🪔', '🚀'];
  /* salary rules are changed from the salary page */
  M.school = function (root) {
    const school = DB.school();
    let emoji = school.logo_emoji || '';
    const f = form(S.E.school.fields, school, { isNew: false });
    const chips = h('div', { class: 'chips', role: 'group', 'aria-label': t('logoEmoji') }, LOGOS.map(e => h('button', { type: 'button', class: 'pickchip' + (e === emoji ? ' on' : ''), onclick: ev => {
      emoji = emoji === e ? '' : e; beep('pop');
      chips.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === ev.currentTarget && !!emoji));
    } }, e)));
    const save = btn('💾', t('save'), async () => {
      if (!f.ok) return oops(t('oops'), t('errFix'));
      const v = Object.assign(f.values(), { logo_emoji: emoji });
      /* a late fee is charged from the month it is switched on (the next one if this month's day has passed), never backwards */
      const now = new Date(), from = new Date(now.getFullYear(), now.getMonth() + (now.getDate() > Number(v.fee_due_day || 0) ? 1 : 0), 1);
      v.late_fee_from = Number(v.late_fee) > 0 ? (Number(school.late_fee) > 0 && school.late_fee_from) || U.ymd(from).slice(0, 7) : '';
      await DB.saveSchool(v);
      celebrate(t('saved'), '', '🏫');
    }, 'primary big sticky', { id: 'saveSchool' });
    f.onchange = ok => { save.disabled = !ok; };
    save.disabled = !f.ok;
    shell(root, { title: t('school'), icon: '🏫', body: h('div', { class: 'stack' }, h('p', { class: 'center' }, t('logoEmoji')), chips, f.el, save) });
  };

  /* ---------- the schools of this installation (owner only) ---------- */
  async function copyText(box, text) {
    try { await navigator.clipboard.writeText(text); toast(t('copied'), '📋'); } catch (e) { box.focus(); box.select(); }
  }
  M.schools = function (root) {
    if (role() !== 'super_admin') return g.Screens.show(root, 'home');
    const here = DB.sid();
    /* the link that opens a school's own front page and sign-up */
    const linkOf = s => U.site() + '?' + (DB.demo ? 'mode=demo&' : '') + 'school=' + encodeURIComponent(s.code || '');
    function share(s) {
      const url = linkOf(s);
      const box = h('input', { type: 'text', readOnly: true, value: url, class: 'linkbox', 'aria-label': t('shareLink') });
      modal({ icon: '🔗', title: t('shareLink'), body: h('div', { class: 'stack' }, h('p', null, t('shareLinkText', { name: s.name })), box, M.waButton('', s.name + ': ' + url)), actions: [
        { icon: '📋', label: t('copy'), kind: 'soft', run: () => { copyText(box, url); return false; } },
        { icon: '👍', label: t('ok'), kind: 'primary' }] });
    }
    function add() {
      const f = form([{ n: 'name', type: 'text', l: 'schoolName', r: 1, max: 100 }, { n: 'code', type: 'code', l: 'schoolCode', max: 12 }], {}, { isNew: true });
      const m = modal({ icon: '🏫', title: t('addNew', { what: t('school') }), body: f.el, actions: [
        { icon: '↩️', label: t('cancel') },
        { icon: '💾', label: t('save'), kind: 'primary', id: 'newSchoolSave', run: async () => {
          if (!f.ok) { beep('err'); return false; }
          const v = f.values();
          const code = String(v.code || '').trim().toUpperCase();
          if (code && DB.clash('school', { code })) { f.setError('code', t('errUnique')); beep('err'); return false; }
          const row = { name: v.name };
          if (code) row.code = code; else if (!DB.cloud()) row.code = DB.newCode(v.name); /* online the database makes it */
          const made = await DB.insert('school', row);
          await Sc.openSchool(made.id, 'do-wizard'); /* classes, subjects and fees are set up next */
        } }] });
      const save = m.box.querySelector('#newSchoolSave');
      f.onchange = ok => { save.disabled = !ok; };
      save.disabled = !f.ok;
      setTimeout(() => f.first() && f.first().focus(), 60);
    }
    async function toggle(s) {
      const on = s.active === false;
      if (!on && !(await confirm(t('disableAsk', { name: s.name }), t('schoolOffText'), { icon: '⚠️', yes: t('disable'), yesIcon: '🚫' }))) return;
      await DB.setActive('school', s.id, on);
      beep(on ? 'ok' : 'del');
      toast(on ? t('enabled') : t('disabledDone'), on ? '✅' : '🚫');
      M.schools(root);
    }
    const rows = h('div', { class: 'rows' }, DB.rows('school').map(s => h('div', { class: 'row static school' + (s.active === false ? ' dim' : ''), 'data-school': s.id },
      g.App.logo(s, 'small'),
      h('span', { class: 'grow wide' }, h('strong', null, s.name), h('small', null, [s.code, s.id === here ? '✅ ' + t('onScreen') : '', s.active === false ? '🚫 ' + t('disabled') : ''].filter(Boolean).join(' · '))),
      h('span', { class: 'acts' },
        s.id === here ? btn('✏️', t('edit'), () => g.App.go('do-school'), 'soft') : btn('🔁', t('open'), () => Sc.openSchool(s.id), 'primary', { 'data-open': s.id }),
        ibtn('🔗', t('shareLink'), () => share(s)),
        ibtn(s.active === false ? '✅' : '🚫', s.active === false ? t('enable') : t('disable'), () => toggle(s))))));
    shell(root, { title: t('schools'), icon: '🏘️', body: h('div', { class: 'stack' },
      btn('➕', t('addNew', { what: t('school') }), add, 'primary big', { id: 'addSchool' }), rows,
      DB.cloud() ? g.Access.samplesPanel(() => M.schools(root)) : null) });
    if (g.App.wantNewSchool) { g.App.wantNewSchool = false; add(); }
  };

  /* ---------- the home screen: what is going on ---------- */
  /* rupees the way they are said here: ₹74.9K, ₹11.9L, ₹1.2Cr */
  function shortMoney(n) {
    const cut = (v, unit) => '₹' + (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10) + unit;
    return n >= 9950000 ? cut(n / 1e7, 'Cr') : n >= 99500 ? cut(n / 1e5, 'L') : n >= 1000 ? cut(n / 1e3, 'K') : money(n);
  }

  /* every month from one to the other, as '2026-04' */
  function monthsBetween(from, to) {
    const out = [];
    let [y, m] = from.split('-').map(Number);
    for (let i = 0; i < 60 && y + '-' + U.pad(m) <= to; i++) { out.push(y + '-' + U.pad(m)); if (++m > 12) { m = 1; y++; } }
    return out;
  }

  /* money month by month, as standing columns; a tap or a hover gives the full figure */
  function columns(items, thisMonth) {
    const max = Math.max(1, ...items.map(i => i.value));
    return h('div', { class: 'cols' + (items.length > 9 ? ' many' : '') }, items.map(i => {
      const say = g.I18N.monthName(i.month) + ': ' + money(i.value);
      const stem = h('i', null, h('b', null, h('span', { class: 'long' }, money(i.value)), h('span', { class: 'short' }, shortMoney(i.value))));
      stem.style.setProperty('--v', (i.value / max).toFixed(3));
      return h('button', { type: 'button', class: 'col' + (i.month === thisMonth ? ' now' : ''), title: say, 'aria-label': say, onclick: () => { beep('click'); toast(say, '💰'); } },
        h('span', { class: 'plot' }, stem), h('span', { class: 'when' }, t('mons' + Number(i.month.slice(5, 7))), h('small', null, i.month.slice(0, 4))));
    }));
  }

  /* rings in rows, never more columns than there are rings */
  function ringBox(cells) {
    const box = h('div', { class: 'rings' }, cells);
    for (const n of [4, 6, 8]) box.style.setProperty('--c' + n, Math.max(1, Math.min(n, cells.length)));
    return box;
  }

  /* attendance, one ring for each class; the colour says how full the class is */
  function rings(items) {
    const box = ringBox(items.map(i => {
      const none = i.percent === null;
      const level = none ? 'none' : i.percent >= 95 ? 'full' : i.percent >= 85 ? 'fair' : 'low';
      const text = none ? '—' : i.percent + '%';
      const dial = h('span', { class: 'dial' }, h('b', null, text));
      if (!none) dial.style.setProperty('--p', i.percent);
      return h('div', { class: 'ring ' + level, title: i.label + ': ' + text }, dial, h('small', { dir: 'auto' }, i.label)); /* "2-B" stays "2-B" in Urdu */
    }));
    const key = h('p', { class: 'ringkey', dir: 'ltr' }, [['full', '95%+'], ['fair', '85–94%'], ['low', '<85%']].map(([c, s]) => h('span', { class: c }, s)));
    return [box, key];
  }

  const dayAfter = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return U.ymd(new Date(y, m - 1, d + n)); };
  const EVENT_ICON = { holiday: '🏖️', exam: '📝' };

  /* events and exams from today on, the nearest first */
  function comingUp(today, family) {
    const list = [];
    if (can('events', 'r')) {
      for (const e of Sc.scoped('events', DB.live('events'))) {
        if (e.kind !== 'working' && (e.end_date || e.date) >= today) list.push({ date: e.date, end: e.end_date, icon: EVENT_ICON[e.kind] || '🎉', label: tv(e.title), route: 'do-calendar' });
      }
    }
    if (can('exam_schedule', 'r')) {
      const exams = new Map();
      const rows = Sc.scoped('exam_schedule', DB.live('exam_schedule')).filter(x => x.date >= today).sort((a, b) => a.date.localeCompare(b.date));
      for (const x of rows) {
        const type = DB.get('exam_types', x.exam_type_id) || {};
        /* a family sees each paper of its own child; the school sees when each exam starts */
        const key = family ? x.exam_type_id + '|' + x.subject_id + '|' + x.date : x.exam_type_id;
        if (!exams.has(key)) exams.set(key, { date: x.date, icon: '📝', label: tv(type.name || '') + (family ? ' · ' + tv((DB.get('subjects', x.subject_id) || {}).name || '') : ''), route: 'list-exam_schedule' });
      }
      list.push(...exams.values());
    }
    return list.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5);
  }

  /* who has a birthday in the next seven days; only the day and month are shown */
  function birthdays(today) {
    const days = Array.from({ length: 7 }, (_, i) => dayAfter(today, i).slice(5));
    const list = [];
    const add = (entity, p, who, open) => {
      const at = p.dob ? days.indexOf(String(p.dob).slice(5, 10)) : -1;
      if (at >= 0) list.push({ at, entity, person: p, who, sub: who + ' · ' + g.I18N.date(dayAfter(today, at), true), open });
    };
    for (const s of Sc.scoped('students', DB.live('students'))) add('students', s, t('class') + ' ' + M.sectionName(s.section_id), () => g.App.go('student-' + s.id));
    for (const s of Sc.scoped('staff', DB.live('staff'))) add('staff', s, title('designations', DB.get('designations', s.designation_id)), () => Sc.detail('staff', s, () => {}));
    return list.sort((a, b) => a.at - b.at || a.person.name.localeCompare(b.person.name));
  }

  M.birthdays = birthdays;

  /* homework: what the teacher attached, and the work each child hands in */
  M.homeworkFiles = function (hw) {
    const live = !DB.pastYear(), fam = role() === 'parent' || role() === 'student';
    const staffSide = !fam && can('homework', 'c');
    const out = [g.Files.panel({ area: 'homework', refId: hw.id, title: t('teacherFiles'), keep: f => !f.student_id, add: live && staffSide, remove: () => live && staffSide })];
    if (fam) {
      const kids = Sc.mine().students.filter(s => s.section_id === hw.section_id);
      for (const s of kids) out.push(g.Files.panel({ area: 'homework', refId: hw.id, studentId: s.id, title: kids.length > 1 ? String(s.name).split(' ')[0] + ' · ' + t('myWork') : t('myWork'),
        keep: f => f.student_id === s.id, empty: t('notHandedIn'), label: t('handInWork'), add: live && can('files', 'c') }));
    } else if (!fam && can('homework', 'r')) {
      const children = M.studentsIn(hw.section_id);
      const sent = new Map();
      for (const f of g.Files.of('homework', hw.id)) if (f.student_id) { if (!sent.has(f.student_id)) sent.set(f.student_id, []); sent.get(f.student_id).push(f); }
      const name = f => (DB.get('students', f.student_id) || {}).name || '';
      const missing = children.filter(s => !sent.has(s.id));
      /* late: the first thing this child sent came after the last day */
      const late = list => !!hw.due && list.every(f => f.created_at && U.ymd(new Date(f.created_at)) > hw.due);
      out.push(h('div', { class: 'stack', id: 'hwHanded' }, h('p', { class: 'note' }, '📥 ' + t('handedInN', { n: children.length - missing.length, total: children.length })),
        missing.length && children.length ? h('div', { id: 'hwMissing' }, h('h4', null, '⏳ ' + t('notHandedList') + ' (' + missing.length + ')'),
          h('div', { class: 'chips' }, missing.map(s => h('span', { class: 'chip warn' }, s.name)))) : null,
        sent.size ? h('div', { class: 'rows' }, children.filter(s => sent.has(s.id)).map(s => h('div', { class: 'row static', 'data-sent': s.id },
          h('span', { class: 'grow' }, h('strong', null, s.name)), late(sent.get(s.id)) ? h('span', { class: 'chip warn' }, '⏰ ' + t('late')) : h('span', { class: 'chip ok' }, '✅'),
          live && can('diary', 'c') ? btn('🔁', t('redoAsk'), () => askRedo(hw, s), 'soft small', { 'data-redo': s.id }) : null))) : null,
        g.Files.panel({ area: 'homework', refId: hw.id, title: t('handedIn'), keep: f => !!f.student_id, sub: name, remove: () => live && ['super_admin', 'admin', 'teacher'].includes(role()) })));
    }
    return out;
  };
  /* "do this again": a note to that child's family, in the school diary */
  function askRedo(hw, s) {
    const what = h('textarea', { rows: 3, maxlength: 200, id: 'redoWhat' });
    modal({ icon: '🔁', title: t('redoAsk') + ' · ' + s.name, body: h('label', { class: 'field' }, h('span', null, t('redoWhat')), what), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '📨', label: t('send'), kind: 'primary', id: 'redoSend', run: async () => {
        const text = what.value.trim();
        if (!text) { what.focus(); return false; }
        await DB.insert('diary', { section_id: hw.section_id, student_id: s.id, note: t('redoNote', { title: tv(hw.title), text }).slice(0, 500), date: U.today(), from_name: Auth.user.name });
        toast(t('redoSent'), '📨');
        return true;
      } }] });
  }

  /* a strip like the notice board: the names go by, a tap shows them all, one button wishes today's */
  const mobileOf = x => (x.entity === 'staff' ? x.person.mobile : (DB.get('guardians', x.person.guardian_id) || {}).mobile || x.person.mobile) || '';
  let bdayOpen = false;
  M.birthdayStrip = function () {
    if (DB.pastYear() || !['super_admin', 'admin', 'teacher', 'staff'].includes(role())) return null;
    const today = U.today(), born = birthdays(today);
    if (!born.length) return null;
    const when = x => (x.at === 0 ? t('today') : x.at === 1 ? t('tomorrow') : g.I18N.date(dayAfter(today, x.at), true));
    const words = x => (x.at ? '🎂 ' : '🥳 ') + x.person.name + ' · ' + when(x);
    const row = x => h('div', { class: 'row static', 'data-born': x.person.id }, avatar(x.person, x.at ? '🎂' : '🥳'),
      h('button', { type: 'button', class: 'grow plain', onclick: () => { beep('click'); x.open(); } }, h('strong', null, x.person.name), h('small', null, x.who + ' · ' + when(x))),
      h('a', { class: 'btn soft mini', href: M.waLink(mobileOf(x), t('bdayWish', { name: x.person.name, school: DB.school().name })), target: '_blank', rel: 'noopener noreferrer', 'aria-label': t('sendWhatsApp') + ' ' + x.person.name }, icon('💬')));
    const few = born.length <= 2;
    const list = k => h('ul', { 'aria-hidden': k ? 'true' : null }, born.map(x => h('li', null, words(x))));
    const win = h('div', { class: 'window' }, few ? list(0) : h('div', { class: 'run' }, [list(0), list(1)]));
    if (!few) win.firstChild.style.animationDuration = Math.max(12, born.length * 4) + 's';
    const more = h('button', { type: 'button', class: 'more', onclick: () => { beep('click'); bdayOpen = !bdayOpen; paint(); } });
    const box = h('section', { class: 'ticker bday' + (few ? ' few' : '') },
      h('button', { type: 'button', class: 'live', onclick: () => { beep('click'); bdayOpen = !bdayOpen; paint(); } }, icon('🎂'), h('span', null, t('birthdays'))),
      win, more, h('div', { class: 'all rows' }, born.map(row)));
    const paint = () => {
      box.classList.toggle('open', bdayOpen);
      more.setAttribute('aria-expanded', String(bdayOpen));
      clear(more).append(icon(bdayOpen ? '🔼' : '🔽'), ' ', bdayOpen ? t('close') : t('showMore') + ' (' + born.length + ')');
    };
    paint();
    const todays = born.filter(x => x.at === 0);
    if (todays.length && can('wishes', 'c')) {
      const done = new Set(DB.where('wishes', { date: today }).map(w => w.student_id || w.staff_id));
      const left = todays.filter(x => !done.has(x.person.id));
      box.append(left.length ? btn('🎉', t('sendWishes', { n: left.length }), async () => {
        await DB.insertMany('wishes', left.map(x => ({ [x.entity === 'staff' ? 'staff_id' : 'student_id']: x.person.id, date: today })));
        celebrate(t('wishesSent'), left.map(x => x.person.name).join(', '), '🎂');
        g.App.route();
      }, 'primary wide', { id: 'sendWishes' }) : h('p', { class: 'wished' }, '✅ ' + t('wishesSent')));
    }
    return box;
  };
  /* the wish, as the child (or the parent, or the member of staff) sees it on the day */
  M.wishBanner = function () {
    if (DB.pastYear()) return null;
    const today = U.today(), m = Sc.mine(), staff = Auth.user.staff_id;
    const got = DB.where('wishes', { date: today }).filter(w => (w.student_id && m.studentIds.includes(w.student_id)) || (staff && w.staff_id === staff));
    if (!got.length) return null;
    const names = got.map(w => String((DB.get(w.student_id ? 'students' : 'staff', w.student_id || w.staff_id) || (w.staff_id === staff ? Auth.user : {})).name || '').split(' ')[0]).filter(Boolean);
    return h('section', { class: 'wishbanner' }, h('span', { class: 'big', 'aria-hidden': 'true' }, '🎂'),
      h('div', null, h('strong', null, t('happyBirthdayName', { name: names.join(', ') })), h('p', null, got[0].message ? tv(got[0].message) : t('bdayFrom', { school: DB.school().name }))));
  };
  M.widgets = function () {
    const r = role(), family = r === 'parent' || r === 'student';
    const today = U.today();
    /* a box with no chart gets the drawings in whatever room is left under its list */
    const card = (ic, key, body, chart) => h('section', { class: 'panel widget ' + key + (chart ? '' : ' art') }, h('h3', null, icon(ic), ' ', t(key)), body);
    const line = (face, label, sub, onclick, extra) => h('button', Object.assign({ type: 'button', class: 'row', onclick: () => { beep('click'); onclick(); } }, extra || {}),
      face, h('span', { class: 'grow' }, h('strong', null, label), h('small', null, sub)), h('span', { class: 'go', 'aria-hidden': 'true' }, '›'));
    const cards = [];
    const rowList = items => { const el = h('div', { class: 'rows' }, items); el.style.setProperty('--rows', items.length); return el; };

    const soon = comingUp(today, family);
    if (soon.length || !family) {
      cards.push(card('📆', 'comingUp', soon.length ? rowList(soon.map(x => line(
        h('span', { class: 'avatar', 'aria-hidden': 'true' }, x.icon), x.label,
        g.I18N.date(x.date, true) + (x.end && x.end !== x.date ? ' – ' + g.I18N.date(x.end, true) : ''),
        () => g.App.go(x.route)))) : empty(t('nothingYet'))));
    }

    /* side by side on a wide screen, in pairs; a box left without a partner takes the whole row */
    if (cards.length % 2) {
      const order = ['comingUp', 'birthdays'];
      const last = order.map(k => cards.find(c => c.classList.contains(k))).filter(Boolean).pop();
      last.classList.add('full');
    }
    return cards.length ? h('div', { class: 'widgets' }, cards) : null;
  };

  /* ---------- charts used by the reports ---------- */
  const SVG = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, ...kids) {
    const el = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
    el.append(...kids);
    return el;
  }
  const dot = colour => { const i = h('i', { class: 'dot', 'aria-hidden': 'true' }); i.style.setProperty('--c', colour); return i; };

  /* a class opens as a list of its children */
  function classList(gr, parts) {
    const m = modal({ icon: '🧒', title: t('class') + ' ' + gr.label + ' · ' + gr.students.length, body: h('div', { class: 'stack' },
      h('p', { class: 'key' }, parts.map(p => h('span', null, dot(p.colour), p.face + ' ' + p.name + ' ' + p.n))),
      h('div', { class: 'rows' }, gr.students.map(s => h('button', { type: 'button', class: 'row', 'data-id': s.id, onclick: () => { m.close(); g.App.go('student-' + s.id); } },
        avatar(s, '🧒'), h('span', { class: 'grow' }, h('strong', null, s.name), h('small', null, t('rollNo') + ' ' + (s.roll_no || '—'))), h('span', { class: 'go', 'aria-hidden': 'true' }, '›'))))) });
  }

  /* how big each class is: a ring for each one, split into girls, boys and others */
  function strength(groups) {
    const kinds = [['female', '👧', t('girls')], ['male', '👦', t('boys')], ['other', '🧒', t('o_other')]].map(([sex, face, name], k) => ({ sex, face, name, colour: 'var(--s' + (k + 1) + ')' }));
    const count = (list, sex) => list.filter(s => s.gender === sex).length;
    const box = ringBox(groups.map(gr => {
      const n = gr.students.length;
      const parts = kinds.map(k => Object.assign({ n: count(gr.students, k.sex) }, k)).filter(p => p.n);
      const say = gr.label + ': ' + n + (parts.length ? ' · ' + parts.map(p => p.face + ' ' + p.name + ' ' + p.n).join(' · ') : '');
      const dial = h('span', { class: 'dial' }, h('b', null, String(n)));
      if (n) {
        /* a thin gap between the colours; grey for anyone with no entry */
        const rest = n - parts.reduce((a, p) => a + p.n, 0);
        const all = rest ? parts.concat({ colour: 'var(--line)', n: rest }) : parts;
        const gap = all.length > 1 ? 1.5 : 0;
        let at = 0;
        dial.style.background = 'conic-gradient(' + all.map(p => { const from = at; at += p.n * 100 / n; return p.colour + ' ' + from + '% ' + (at - gap) + '%, var(--card) ' + (at - gap) + '% ' + at + '%'; }).join(', ') + ')';
      }
      return h('button', { type: 'button', class: 'ring' + (n ? '' : ' none'), title: say, 'aria-label': say, onclick: () => { beep('click'); classList(gr, parts); } }, dial,
        h('small', { class: 'frac' }, parts.map(p => p.face + p.n).join(' ')), h('small', { dir: 'auto' }, gr.label));
    }));
    const everyone = groups.flatMap(gr => gr.students);
    const key = h('p', { class: 'key' }, h('span', null, h('b', null, t('total') + ' ' + everyone.length)), kinds.map(k => { const n = count(everyone, k.sex); return n ? h('span', null, dot(k.colour), k.face + ' ' + k.name + ' ' + n) : null; }));
    return h('div', null, key, box);
  }

  /* where the money went: a ring cut into kinds of spending, each with its name and figure beside it */
  function donut(items) {
    const total = items.reduce((n, i) => n + i.value, 0), R = 40, around = 2 * Math.PI * R;
    /* whole percents that add up to 100: round them all down, then hand the spare ones to the biggest left-overs */
    const exact = items.map(i => i.value * 100 / total), whole = exact.map(Math.floor);
    exact.map((v, n) => [v - whole[n], n]).sort((a, b) => b[0] - a[0]).slice(0, 100 - whole.reduce((a, b) => a + b, 0)).forEach(([, n]) => whole[n]++);
    const share = i => whole[items.indexOf(i)] + '%';
    const say = i => i.label + ': ' + money(i.value) + ' (' + share(i) + ')';
    const show1 = i => { beep('click'); toast(say(i), '💸'); };
    let at = 0;
    const arcs = items.map(i => {
      const long = i.value / total * around, drawn = Math.max(.6, long - (items.length > 1 ? 1.4 : 0));
      const arc = svg('circle', { cx: 50, cy: 50, r: R, fill: 'none', 'stroke-width': 17, 'stroke-dasharray': drawn.toFixed(2) + ' ' + (around - drawn).toFixed(2), 'stroke-dashoffset': (-at).toFixed(2) }, svg('title', null, say(i)));
      arc.style.stroke = i.colour;
      arc.addEventListener('click', () => show1(i));
      at += long;
      return arc;
    });
    return h('div', { class: 'donutbox' },
      h('div', { class: 'donut' }, svg('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' }, ...arcs), h('div', { class: 'hole' }, h('span', { 'aria-hidden': 'true' }, '💸'), h('strong', null, shortMoney(total)))),
      h('ul', { class: 'legend' }, items.map(i => h('li', null, h('button', { type: 'button', onclick: () => show1(i) }, dot(i.colour), h('span', { class: 'grow' }, i.label), h('b', null, money(i.value)), h('small', null, share(i)))))));
  }

  /* who owes the most: the ring round the picture shows how much of the fee has come in */
  function dueCards(list) {
    return h('div', { class: 'rows' }, list.map(x => {
      const net = x.l.due - x.l.concession;
      const paid = net > 0 ? Math.min(100, Math.max(0, Math.round(x.l.paid * 100 / net))) : 0;
      const ring = h('span', { class: 'paidring' }, avatar(x.s, '🧒'));
      ring.style.setProperty('--p', paid);
      return h('button', { type: 'button', class: 'row', 'data-id': x.s.id, onclick: () => { beep('click'); g.App.go('student-' + x.s.id + '-fees'); } },
        ring, h('span', { class: 'grow' }, h('strong', null, x.s.name), h('small', null, M.sectionName(x.s.section_id) + ' · ' + t('paid') + ': ' + paid + '%')),
        h('span', { class: 'chip warn' }, money(x.l.balance)), h('span', { class: 'go', 'aria-hidden': 'true' }, '›'));
    }));
  }

  /* the best five: three on a stage (second, first, third), the other two below it */
  function podium(top) {
    const open = x => { beep('click'); g.App.go('student-' + x.s.id + '-marks'); };
    const stand = (x, place) => x && h('button', { type: 'button', class: 'stepup p' + place, 'data-id': x.s.id, onclick: () => open(x) },
      h('span', { class: 'medal', 'aria-hidden': 'true' }, ['🥇', '🥈', '🥉'][place - 1]), h('strong', null, x.s.name), h('small', { dir: 'auto' }, M.sectionName(x.s.section_id)), h('span', { class: 'block' }, x.r.percent + '%'));
    const rest = top.slice(3);
    return h('div', null,
      h('div', { class: 'podium' }, stand(top[1], 2), stand(top[0], 1), stand(top[2], 3)),
      rest.length ? h('div', { class: 'rows' }, rest.map((x, i) => h('button', { type: 'button', class: 'row', 'data-id': x.s.id, onclick: () => open(x) },
        h('span', { class: 'avatar', 'aria-hidden': 'true' }, String(i + 4)), h('span', { class: 'grow' }, h('strong', null, x.s.name), h('small', null, M.sectionName(x.s.section_id))),
        h('span', { class: 'chip ok' }, x.r.percent + '%'), h('span', { class: 'go', 'aria-hidden': 'true' }, '›')))) : null);
  }

  /* ---------- WhatsApp practice chat (same command reader as the server) ---------- */
  /* It reads the school's records, but what it writes goes into a copy of its own, kept while this page is open. */
  function practiceData() {
    const made = {}, changed = {}, gone = {};
    const rows = table => DB.all(table).concat(made[table] || []).filter(r => !(gone[table] && gone[table].has(r.id)))
      .map(r => (changed[table] && changed[table][r.id] ? Object.assign({}, r, changed[table][r.id]) : r));
    return {
      list: async (table, query) => rows(table).filter(r => Object.keys(query || {}).every(k => r[k] === query[k])),
      get: async (table, id) => rows(table).find(r => r.id === id) || null,
      insert: async (table, row) => { const rec = DB.complete(table, Object.assign({ id: U.uid(), active: true, created_at: new Date().toISOString() }, row)); (made[table] = made[table] || []).push(rec); return rec; },
      update: async (table, id, patch) => { const t1 = (changed[table] = changed[table] || {}); t1[id] = Object.assign({}, t1[id], patch); return rows(table).find(r => r.id === id) || null; },
      remove: async (table, id) => {
        const refs = DB.refs(table, id);
        if (refs.length) return { ok: false, refs };
        (gone[table] = gone[table] || new Set()).add(id);
        return { ok: true };
      }
    };
  }
  const chats = {};
  M.whatsapp = function (root) {
    const u = Auth.user;
    const key = u.id + ':' + DB.sid();
    const chat = chats[key] || (chats[key] = { log: [], state: {}, data: practiceData() });
    const feed = h('div', { class: 'feed', 'aria-live': 'polite' });
    const input = h('input', { id: 'botInput', type: 'text', placeholder: t('typeMessage'), maxLength: 200, autocomplete: 'off', 'aria-label': t('typeMessage') });
    const bubble = (who, text) => h('div', { class: 'msg ' + who }, text.split('\n').map((line, i) => [i ? h('br') : null, line.replace(/\*(.+?)\*/g, '$1')]));
    const paint = () => {
      clear(feed).append(bubble('bot', g.SchoolBot.text(g.I18N.lang, 'hello', { school: DB.school().name })), ...chat.log.map(m => bubble(m.who, m.text)));
      feed.scrollTop = feed.scrollHeight;
    };
    let busy = false;
    async function send(text) {
      text = text.trim();
      if (!text || busy) return;
      busy = true;
      chat.log.push({ who: 'me', text });
      input.value = '';
      beep('click'); paint();
      try {
        const out = await g.SchoolBot.handle({ text, user: u, db: chat.data, state: chat.state, lang: g.I18N.lang, today: U.today() });
        chat.state = out.state || {};
        chat.log.push({ who: 'bot', text: out.reply });
        beep(out.ok === false ? 'err' : 'pop');
      } catch (e) {
        console.error(e);
        chat.log.push({ who: 'bot', text: t('errInvalid') });
      }
      if (chat.log.length > 60) chat.log.splice(0, chat.log.length - 60);
      busy = false;
      paint();
    }
    input.addEventListener('keydown', e => { if (e.key === 'Enter') send(input.value); });
    const samples = g.SchoolBot.samples(u.role, DB, chat.state.lang || g.I18N.lang, u);
    paint();
    shell(root, { title: t('whatsapp'), icon: '💬', body: h('div', { class: 'stack chat' },
      h('p', { class: 'note' }, '🧪 ' + t('practiceChat') + ' ' + t('practiceSafe')),
      feed,
      h('div', { class: 'chips scroller' }, samples.map(s => h('button', { type: 'button', class: 'pickchip', onclick: () => send(s) }, s))),
      h('div', { class: 'sendrow' }, input, ibtn('➤', t('send'), () => send(input.value), 'send'))) });
  };

  /* ---------- settings ---------- */
  M.settings = function (root) {
    const live = DB.cloud();
    const idle = M.picker('idleMin', t('autoSignOut'), [5, 10, 20, 30].map(n => [String(n), t('minutes', { n })]), String(DB.meta('idle', 10)), v => { DB.setMeta('idle', Number(v)); g.App.watchIdle(); saved(); });
    const body = h('div', { class: 'stack' },
      h('section', { class: 'panel center' }, h('h3', null, '🎨 ' + t('look')), g.App.controls()),
      h('section', { class: 'panel center' }, h('h3', null, '🔐 ' + t('security')), idle, h('p', null, t('securityText'))),
      g.Phone.card(),
      g.Remote.configured() ? null : h('section', { class: 'panel center' }, h('h3', null, '🎭 ' + t('modeSwitch')),
        h('div', { class: 'actions start' }, DB.demo
          ? [btn('🏫', t('modeReal'), () => g.App.switchMode('real'), 'primary'), btn('♻️', t('resetDemo'), () => g.App.resetDemo(), 'soft')]
          : btn('🎭', t('seeDemo'), () => g.App.switchMode('demo'), 'soft'))),
      isBoss() ? h('section', { class: 'panel center' }, h('h3', null, '🗄️ ' + t('database')), h('p', null, live ? '✅ ' + t('dbLive') : DB.demo ? '🎭 ' + t('dbDemo') : '📱 ' + t('dbLocal')),
        h('div', { class: 'actions start' }, btn('💾', t('backup'), () => g.App.go('do-backup'), 'soft'),
          !live && !DB.demo && role() === 'super_admin' ? btn('🌱', t('startFresh'), () => g.App.startFresh(), 'danger') : null)) : null,
      g.App.canInstall() ? h('div', { class: 'actions' }, btn('📲', t('installApp'), () => g.App.install(), 'soft install')) : null);
    shell(root, { title: t('settings'), icon: '🛠️', body });
  };

  /* ---------- backup ---------- */
  const saveBackup = (name, full) => g.Print.download((name || 'school-backup') + '-' + String(DB.school().code || '').replace(/[^A-Za-z0-9]/g, '') + '-' + U.today() + '.json', JSON.stringify(DB.backup(full)));
  /* online, older attendance and marks are not on this device: ask for them before writing or comparing */
  const whole = async () => { if (!DB.cloud()) return null; try { return await g.Remote.everything(); } catch (e) { oops(t('oops'), t('errNetwork')); throw e; } };
  /* what the file would do, shown before anything is touched */
  function askRestore(c, live) {
    return new Promise(res => {
      let yes = false;
      const line = (ic, key, n) => (n ? h('li', null, icon(ic), ' ', t(key, { n })) : null);
      modal({ icon: '⚠️', title: t('restore'), onClose: () => res(yes), body: h('div', null, h('p', null, live ? t('restoreLive') : t('restoreText')),
        h('ul', { class: 'refs', id: 'restoreCounts' }, line('➕', 'restoreAdds', c.added), line('✏️', 'restoreChanges', c.changed), line('🗑️', 'restoreRemoves', c.removed), line('✔️', 'restoreSame', c.same)),
        h('p', { class: 'note' }, '💾 ' + t('restoreSavesFirst'))),
        actions: [{ icon: '↩️', label: t('cancel'), id: 'confirmNo' }, { icon: '⬆️', label: t('restore'), kind: 'danger', id: 'confirmYes', run: () => { yes = true; } }] });
    });
  }
  M.backup = function (root) {
    const live = DB.cloud();
    const file = h('input', { type: 'file', id: 'restoreFile', class: 'hide', accept: '.json,application/json' });
    file.addEventListener('change', async () => {
      const f = file.files[0];
      file.value = '';
      if (!f) return;
      let data = null;
      try { data = JSON.parse(await f.text()); } catch (e) { /* not a JSON file */ }
      if (!DB.check(data)) return oops(t('oops'), t('badFile'));
      const full = await whole();
      if (!(await askRestore(DB.compare(data, full), live))) return;
      saveBackup('before-restore', full);
      const wait = modal({ icon: '⏳', title: t('loading'), noX: true });
      try {
        const n = await DB.restore(data);
        wait.close();
        await celebrate(t('restored', { n }), '', '💾');
        if (live) await g.Remote.reload(); else { if (!DB.demo) DB.setMeta('mode', ''); await g.App.logout(true); }
      } catch (e) { wait.close(); oops(t('oops'), e.message === 'not_empty' ? t('restoreNotEmpty') : String(e.message || e)); }
    });
    const counts = Object.entries(DB.backup().tables).map(([k, v]) => h('li', null, icon(S.E[k].icon), ' ', t(S.E[k].label) + ': ' + v.length));
    const last = h('p', { class: 'center', id: 'lastBackup' });
    const showLast = () => { const at = DB.meta('backupAt:' + DB.sid(), 0); last.textContent = at ? t('lastBackupOn', { date: g.I18N.date(U.ymd(new Date(at))) }) : t('neverBackup'); };
    showLast();
    shell(root, { title: t('backup'), icon: '💾', hint: t('hintBackup'), body: h('div', { class: 'stack' },
      btn('⬇️', t('downloadBackup'), async () => { await saveBackup(null, await whole()); DB.setMeta('backupAt:' + DB.sid(), Date.now()); showLast(); }, 'primary big', { id: 'backupBtn' }), last,
      DB.pastYear() ? null : [h('label', { class: 'btn soft big up', for: 'restoreFile' }, icon('⬆️'), h('span', null, t('restore'))), file],
      h('p', { class: 'note warn' }, '🔒 ' + t('backupPrivate')),
      h('ul', { class: 'refs' }, counts)) });
  };

  /* ---------- activity log: who did what, when, and what was changed from what to what ---------- */
  const ACTION_ICON = { create: '➕', update: '✏️', delete: '🗑️', login: '🔑', logout: '🚪' };
  function changeText(entity, key, change) {
    const def = S.E[entity];
    const f = def && def.fields.find(x => x.n === key);
    if (key === 'active') return change[1] === false ? '🚫 ' + t('disabled') : '✅ ' + t('enabled');
    if (key === 'password') return '🔑 ' + t('passwordChanged');
    if (!f) return '';
    const value = v => (v === null || v === undefined || v === '' ? '—' : show(entity, key, { [key]: v }) || String(v));
    /* private details and pictures are only named */
    return g.UI.fieldLabel(f) + (Array.isArray(change) ? ': ' + value(change[0]) + ' → ' + value(change[1]) : ' ✏️');
  }
  M.audit = function (root) {
    const box = h('div', { class: 'stack' });
    const what = e => { const def = S.E[e.entity]; const rec = def && DB.get(e.entity, e.record_id); return (def ? t(def.label) : e.entity) + (rec ? ' · ' + Sc.rowTitle(e.entity, rec) : ''); };
    const row = e => {
      const d = new Date(e.at);
      const changes = Object.entries(e.changes || {}).map(([k, v]) => changeText(e.entity, k, v)).filter(Boolean);
      return h('div', { class: 'row static log' }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, ACTION_ICON[e.action] || '📝'),
        h('span', { class: 'grow' }, h('strong', null, (e.by_user || '—') + ' · ' + t('log_' + e.action)), h('small', null, what(e)), changes.map(c => h('small', { class: 'change' }, c))),
        h('small', null, g.I18N.date(U.ymd(d), true) + ' ' + U.pad(d.getHours()) + ':' + U.pad(d.getMinutes())));
    };
    const draw = () => { const list = DB.all('audit_log').slice().reverse(); clear(box).append(list.length ? Sc.paged(list, row, 50) : empty(t('empty'))); };
    shell(root, { title: t('auditLog'), icon: '🕵️', body: box });
    if (!DB.remote) return draw();
    /* online the database writes the diary: fetch what is in it now */
    box.append(h('p', { class: 'center' }, '⏳ ' + t('loading')));
    g.Remote.diary().then(draw, () => clear(box).append(h('p', { class: 'note warn' }, '📡 ' + t('errNetwork'))));
  };

  /* ---------- help ---------- */
  M.help = function (root) {
    const online = g.Remote.configured(); /* with a database there is nothing left to connect */
    const r = role(), family = r === 'parent' || r === 'student', office = isBoss() || r === 'staff';
    const items = [
      isBoss() && ['🌱', 'q_setup', online ? 'a_setupOnline' : 'a_setup'], office && ['➕', 'q_add', 'a_add'], isBoss() && ['🗑️', 'q_delete', 'a_delete'], office && ['💰', 'q_fee', 'a_fee'],
      r === 'teacher' && ['🙋', 'q_att', 'a_att'], r === 'teacher' && ['💯', 'q_marks', 'a_marks'],
      family && ['👀', 'q_see', 'a_see'], family && ['💰', 'q_payFee', 'a_payFee'], (family || r === 'teacher' || r === 'staff' || r === 'other') && ['🌴', 'q_leave', 'a_leave'],
      (r === 'teacher' || r === 'staff' || r === 'other') && ['💵', 'q_salary', 'a_salary'],
      r !== 'other' && ['💬', 'q_wa', family ? 'a_waFamily' : 'a_wa'], isBoss() && !online && ['💻', 'q_db', 'a_db'], ['🔑', 'q_pass', 'a_pass']
    ].filter(Boolean);
    shell(root, { title: t('help'), icon: '❓', body: h('div', { class: 'stack' }, items.map(([i, q, a]) => h('details', { class: 'panel' },
      h('summary', null, icon(i), ' ', t(q)), h('p', null, t(a)), ibtn('🔊', t('readAloud'), () => speak(t(q) + '. ' + t(a)))))) });
  };

  /* ---------- admission enquiry -> student ---------- */
  M.admit = function (enquiry, after) {
    const sections = M.openSections().filter(s => s.class_id === enquiry.class_id);
    if (!sections.length) return oops(t('oops'), t('addFirst', { what: t('sections') }));
    /* a number already on record brings that parent; a new one is only written on the form,
       and saved with the child */
    const known = DB.one('guardians', { mobile: enquiry.mobile });
    const who = known ? { guardian_id: known.id } : { newParent: { slot: 'guardian', name: enquiry.parent_name, mobile: enquiry.mobile } };
    Sc.edit('students', null, async () => { await DB.update('enquiries', enquiry.id, { status: 'admitted' }); celebrate(t('admitted'), enquiry.child_name, '🎒'); if (after) after(); },
      { preset: Object.assign({ name: enquiry.child_name, section_id: C.roomiest(sections, DB.all('students')).id }, who) });
  };

  /* ---------- day book: what came in and went out on one day ---------- */
  M.daybook = function (root) {
    const past = DB.pastYear();
    const last = past ? [String(past.end_date), U.today()].sort()[0] : U.today();
    let day = last;
    const box = h('div', { class: 'stack' });
    const sum = (list, key) => list.reduce((n, x) => n + Number(x[key || 'amount'] || 0), 0);
    const of = () => ({
      inn: DB.all('payments').filter(p => p.date === day && C.counted(p)),
      spent: DB.all('expenses').filter(x => x.date === day && x.active !== false),
      /* salaries are for the office head alone */
      pay: isBoss() ? DB.all('salaries').filter(x => x.paid_date === day && !x.cancelled) : []
    });
    /* cash, UPI, bank and cheque apart, because each is counted in a different place */
    const byMode = d => S.OPT.mode.map(m => {
      const inn = sum(d.inn.filter(x => (x.mode || 'cash') === m)), out = sum(d.spent.filter(x => (x.mode || 'cash') === m)) + sum(d.pay.filter(x => (x.mode || 'bank') === m), 'net');
      return { m, inn, out };
    }).filter(x => x.inn || x.out);
    const modeRows = d => byMode(d).map(x => [t('o_' + x.m), money(x.inn), money(x.out), money(x.inn - x.out)])
      .concat([[h('b', null, t('total')), h('b', null, money(sum(d.inn))), h('b', null, money(sum(d.spent) + sum(d.pay, 'net'))), h('b', null, money(sum(d.inn) - sum(d.spent) - sum(d.pay, 'net')))]]);
    const head = () => [t('mode'), t('moneyIn'), t('moneyOut'), t('moneyLeft')];
    const who = p => { const s = DB.get('students', p.student_id); return s ? s.name : '—'; };
    const staffName = x => (DB.get('staff', x.staff_id) || {}).name || '—';
    const spentOn = x => [title('expense_heads', DB.get('expense_heads', x.expense_head_id)), x.paid_to].filter(Boolean).join(' · ');
    const line = (ic, name, sub, amount, onclick) => h(onclick ? 'button' : 'div', { type: onclick ? 'button' : null, class: 'row' + (onclick ? '' : ' static'), onclick: onclick || null },
      h('span', { class: 'avatar', 'aria-hidden': 'true' }, ic), h('span', { class: 'grow' }, h('strong', null, name), h('small', null, sub)), h('b', { class: 'amt' }, money(amount)));
    function draw() {
      const d = of(), out = sum(d.spent) + sum(d.pay, 'net');
      clear(box);
      box.append(h('div', { class: 'stats' }, [['💰', sum(d.inn), 'moneyIn'], ['💸', out, 'moneyOut'], ['🧮', sum(d.inn) - out, 'moneyLeft']]
        .map(([ic, n, key]) => h('div', { class: 'stat' }, icon(ic), h('strong', null, money(n)), h('span', null, t(key))))));
      if (!d.inn.length && !d.spent.length && !d.pay.length) return box.append(empty(t('nothingThatDay')));
      box.append(h('div', { class: 'scroll' }, g.Print.table(head(), modeRows(d))));
      if (d.inn.length) box.append(h('h3', null, '🧾 ' + t('receipts') + ' (' + d.inn.length + ')'), Sc.paged(d.inn, p => line('🧾', who(p), [p.receipt_no, t('o_' + (p.mode || 'cash'))].join(' · '), p.amount, () => Sc.detail('payments', p, draw)), 30));
      if (d.spent.length) box.append(h('h3', null, '💸 ' + t('expenses') + ' (' + d.spent.length + ')'), Sc.paged(d.spent, x => line('💸', spentOn(x), [x.note, t('o_' + (x.mode || 'cash'))].filter(Boolean).join(' · '), x.amount, () => Sc.detail('expenses', x, draw)), 30));
      if (d.pay.length) box.append(h('h3', null, '💵 ' + t('salaries') + ' (' + d.pay.length + ')'), Sc.paged(d.pay, x => line('💵', staffName(x), g.I18N.monthName(x.month) + ' · ' + t('o_' + (x.mode || 'bank')), x.net), 30));
    }
    const pick = h('input', { type: 'date', id: 'bookDay', value: day, max: last, min: past ? String(past.start_date) : null, 'aria-label': t('date'), onchange: e => { day = e.target.value || last; pick.value = day; step.next.disabled = day >= last; draw(); } });
    const move = n => { const [y, m, dd] = day.split('-').map(Number); const to = U.ymd(new Date(y, m - 1, dd + n)); day = to > last ? last : to; pick.value = day; step.next.disabled = day >= last; draw(); };
    const step = { prev: ibtn('◀️', t('prevDay'), () => { beep('click'); move(-1); }, 'soft'), next: ibtn('▶️', t('nextDay'), () => { beep('click'); move(1); }, 'soft') };
    step.next.disabled = day >= last;
    const print = () => {
      const d = of();
      g.Print.sheet(t('dayBook') + ' · ' + g.I18N.date(day), [g.Print.table(head(), modeRows(d)),
        d.inn.length ? h('h3', null, t('receipts')) : null, d.inn.length ? g.Print.table([t('receiptNo'), t('name'), t('mode'), t('amount')], d.inn.map(p => [p.receipt_no, who(p), t('o_' + (p.mode || 'cash')), money(p.amount)])) : null,
        d.spent.length ? h('h3', null, t('expenses')) : null, d.spent.length ? g.Print.table([t('expenseHead'), t('mode'), t('amount')], d.spent.map(x => [spentOn(x), t('o_' + (x.mode || 'cash')), money(x.amount)])) : null,
        d.pay.length ? h('h3', null, t('salaries')) : null, d.pay.length ? g.Print.table([t('name'), t('mode'), t('amount')], d.pay.map(x => [staffName(x), t('o_' + (x.mode || 'bank')), money(x.net)])) : null].filter(Boolean),
        { date: day });
    };
    draw();
    shell(root, { title: t('dayBook'), icon: '📒', body: h('div', { class: 'stack' },
      h('div', { class: 'tools' }, step.prev, h('label', { class: 'pick grow' }, icon('📅'), pick), step.next, btn('🖨️', t('print'), print, 'soft', { id: 'bookPrint' })), box) });
  };

  /* ---------- reminders: whom to write to today, one tap each ---------- */
  M.reminders = function (root) {
    const r = role(), today = U.today(), school = DB.school().name;
    const mayFees = (isBoss() || r === 'staff') && can('payments', 'r');
    const sent = DB.meta('reminded:' + DB.sid(), {});
    const done = sent.day === today ? sent.ids : [];
    const mark = id => { if (!done.includes(id)) done.push(id); DB.setMeta('reminded:' + DB.sid(), { day: today, ids: done }); };
    const own = r === 'teacher' ? new Set(M.mySections().map(x => x.id)) : null;
    const away = new Set(DB.where('student_attendance', { date: today }).filter(x => x.status === 'A').map(x => x.student_id));
    const students = Sc.sortRows('students', DB.live('students').filter(s => !own || own.has(s.section_id)));
    const lists = [['absent', '🙋', 'qfAbsent', students.filter(s => away.has(s.id)).map(s => ({ s, text: t('msgAbsent', { name: s.name, date: g.I18N.date(today), school }) }))]];
    if (mayFees) {
      const upi = DB.school().upi_id;
      lists.push(['fees', '💰', 'qfFees', Sc.sortRows('students', M.billed().filter(s => !own || own.has(s.section_id))).map(s => { const l = g.Fees.ledger(s); return { s, due: l.balance - l.pending }; }).filter(x => x.due > 0).sort((a, b) => b.due - a.due)
        .map(x => Object.assign(x, { text: t('msgFee', { name: x.s.name, amount: money(x.due), school }) + (upi ? ' UPI: ' + upi : '') }))]);
    }
    let pick = lists[0][3].length || lists.length < 2 ? 'absent' : 'fees';
    const box = h('div', { class: 'stack' });
    /* the ones ticked to be written to one after another */
    const ticked = new Set();
    const numberOf = x => (DB.get('guardians', x.s.guardian_id) || {}).mobile || x.s.mobile;
    /* no app can send WhatsApp by itself for free, so the next one is opened with each tap */
    const oneByOne = (rows, key) => {
      let i = 0, sentNow = 0;
      const body = h('div', { class: 'stack center' });
      const m = modal({ icon: '📨', title: t('sendOneByOne'), body, actions: [{ icon: '✖️', label: t('close') }], onClose: () => draw() });
      const show = () => {
        clear(body);
        if (i >= rows.length) { beep('win'); body.append(h('p', { class: 'note', id: 'sendDone' }, '🎉 ' + t('sentCount', { n: sentNow }))); draw(); return; }
        const x = rows[i], mobile = numberOf(x), gd = DB.get('guardians', x.s.guardian_id) || {};
        const wa = M.waButton(mobile, x.text, t('sendNext'));
        wa.classList.add('big'); wa.id = 'sendNext';
        wa.addEventListener('click', () => { mark(key(x)); sentNow += 1; setTimeout(() => { i += 1; show(); }, 400); });
        body.append(h('p', { class: 'count', id: 'sendCount' }, (i + 1) + ' / ' + rows.length),
          h('div', { class: 'progress', 'aria-hidden': 'true' }, h('i', { style: 'width:' + Math.round(100 * i / rows.length) + '%' })),
          h('strong', null, x.s.name), h('small', null, [M.sectionName(x.s.section_id), gd.name, g.UI.maskMobile(mobile)].filter(Boolean).join(' · ')),
          h('p', { class: 'msg' }, x.text), wa,
          btn('⏭️', t('skipOne'), () => { i += 1; show(); }, 'soft', { id: 'sendSkip' }));
      };
      show();
      return m;
    };
    function draw() {
      const list = lists.find(x => x[0] === pick);
      clear(box).append(h('div', { class: 'chips quick filters' }, lists.map(([id, ic, label, rows]) =>
        h('button', { type: 'button', class: 'pickchip' + (pick === id ? ' on' : ''), 'data-list': id, 'aria-pressed': String(pick === id), onclick: () => { beep('pop'); pick = id; draw(); } }, ic + ' ' + t(label), h('b', null, String(rows.length))))));
      if (!list[3].length) return box.append(empty(t('nothingYet'), '🎉'));
      const key = x => list[0] + ':' + x.s.id;
      const able = list[3].filter(x => numberOf(x));
      const send = btn('📨', t('sendOneByOne'), () => { const chosen = able.filter(x => ticked.has(key(x))); oneByOne(chosen.length ? chosen : able.filter(x => !done.includes(key(x))), key); }, 'primary', { id: 'bulkSend' });
      const count = () => { const n = able.filter(x => ticked.has(key(x))).length || able.filter(x => !done.includes(key(x))).length; send.querySelector('span:last-child').textContent = t('sendOneByOne') + ' (' + n + ')'; send.disabled = !n; };
      const all = h('button', { type: 'button', class: 'pickchip', id: 'tickAll', onclick: () => { beep('pop'); const on = able.some(x => !ticked.has(key(x))); able.forEach(x => (on ? ticked.add(key(x)) : ticked.delete(key(x)))); draw(); } }, '☑️ ' + t('selectAll'));
      box.append(h('div', { class: 'tools sendbar' }, all, send));
      count();
      /* fee reminders to the families' phones: free, and once a day for a child */
      if (list[0] === 'fees' && can('alerts', 'c')) {
        const told = new Set(DB.where('alerts', { date: today }).map(a => a.student_id));
        const chosen = () => { const some = list[3].filter(x => ticked.has(key(x))); return (some.length ? some : list[3]).filter(x => !told.has(x.s.id)); };
        box.append(h('div', { class: 'tools sendbar' }, btn('🔔', t('sendPhones'), async () => {
          const rows = chosen();
          if (!rows.length) return toast(t('phoneSentToday'), '✅');
          if (!(await confirm(t('sendPhones'), t('sendPhonesAsk', { n: rows.length }), { icon: '🔔', yes: t('send') }))) return;
          try { await DB.insertMany('alerts', rows.map(x => ({ student_id: x.s.id, kind: 'fee', body: x.text.slice(0, 300), date: today }))); }
          catch (e) { return oops(t('oops'), e.message); }
          toast(t('phoneSent', { n: rows.length }), '🔔');
          draw();
        }, 'soft', { id: 'sendPhones' })));
      }
      box.append(Sc.paged(list[3], x => {
        const gd = DB.get('guardians', x.s.guardian_id) || {}, mobile = gd.mobile || x.s.mobile, key = list[0] + ':' + x.s.id;
        const chip = h('span', { class: 'chip ok', hidden: !done.includes(key) }, '✔️ ' + t('sentToday'));
        const wa = M.waButton(mobile, x.text, t('sendWhatsApp'));
        wa.addEventListener('click', () => { mark(key); chip.hidden = false; count(); });
        const tick = mobile ? h('input', { type: 'checkbox', class: 'pickbox', 'aria-label': x.s.name, checked: ticked.has(key) }) : null;
        if (tick) tick.addEventListener('change', () => { if (tick.checked) ticked.add(key); else ticked.delete(key); count(); });
        return h('div', { class: 'row static remind', 'data-id': x.s.id }, tick, avatar(x.s, '🧒'),
          h('span', { class: 'grow' }, h('strong', null, x.s.name + (x.due ? ' · ' + money(x.due) : '')), h('small', null, [M.sectionName(x.s.section_id), gd.name, g.UI.maskMobile(mobile)].filter(Boolean).join(' · ')), chip),
          h('div', { class: 'acts' }, mobile ? h('a', { class: 'btn soft', href: 'tel:+91' + mobile }, icon('📞'), h('span', null, t('call'))) : null, wa));
      }, 40));
    }
    draw();
    shell(root, { title: t('reminders'), icon: '📨', hint: t('hintReminders'), body: box });
  };

  /* ---------- the hostel: who sleeps where, and moving about ---------- */
  /* a stay is running until its last day has come */
  const staying = x => x.active !== false && (!x.to_date || x.to_date > U.today());
  const stayOf = id => DB.all('allocations').find(x => x.student_id === id && staying(x)) || null;
  const inRoom = id => DB.all('allocations').filter(x => x.room_id === id && staying(x));
  const freeBeds = r => Math.max(0, Number(r.capacity) - inRoom(r.id).length);
  /* boys sleep in boys' rooms and girls in girls' */
  const roomFits = (r, s) => !r || !s || !['male', 'female'].includes(s.gender) || r.kind === (s.gender === 'female' ? 'girls' : 'boys');

  /* the fees a hostel child pays come with the room and stop with it */
  const hostelHeads = () => DB.live('fee_heads').filter(x => x.for_hostel);
  async function startHostelFees(studentId, date) {
    const month = String(date).slice(0, 7);
    for (const head of hostelHeads()) {
      const has = DB.where('student_fees', { student_id: studentId, fee_head_id: head.id }).some(r => r.active !== false && !r.stop && (!r.to_month || r.to_month >= month));
      if (!has) await DB.insert('student_fees', { student_id: studentId, fee_head_id: head.id, from_month: month });
    }
  }
  async function stopHostelFees(studentId, date) {
    const month = String(date).slice(0, 7), heads = new Set(hostelHeads().map(x => x.id));
    for (const r of DB.where('student_fees', { student_id: studentId })) {
      if (heads.has(r.fee_head_id) && r.active !== false && !r.stop && (!r.to_month || r.to_month > month) && r.from_month <= month) await DB.update('student_fees', r.id, { to_month: month });
    }
  }

  const dateAndWhy = from => {
    const date = h('input', { type: 'date', id: 'moveDate', value: U.today(), max: U.today(), min: from || null });
    const why = h('input', { type: 'text', id: 'moveWhy', maxLength: 80, placeholder: ' ', autocomplete: 'off' });
    return { date, why, el: [h('div', { class: 'fld always' }, h('div', { class: 'box' }, date, h('label', { for: 'moveDate' }, t('date')))),
      h('div', { class: 'fld' }, h('div', { class: 'box' }, why, h('label', { for: 'moveWhy' }, t('reason'))))] };
  };

  /* another room with a free bed, or two children change places */
  function changeRoom(rec, done) {
    const kid = DB.get('students', rec.student_id) || {}, here = DB.get('rooms', rec.room_id) || {};
    const who = x => DB.get('students', x.student_id) || {};
    const free = DB.live('rooms').filter(r => r.id !== rec.room_id && roomFits(r, kid) && freeBeds(r) > 0);
    const others = DB.all('allocations').filter(x => staying(x) && x.id !== rec.id && x.room_id !== rec.room_id && roomFits(DB.get('rooms', x.room_id), kid) && roomFits(here, who(x)));
    const to = h('select', { id: 'moveTo' }, h('option', { value: '' }, t('choose')),
      free.length ? h('optgroup', { label: t('freeRooms') }, free.map(r => h('option', { value: 'r:' + r.id }, r.name + ' · ' + t('bedsFree', { n: freeBeds(r) })))) : null,
      others.length ? h('optgroup', { label: t('swapWith') }, others.map(x => h('option', { value: 's:' + x.id }, who(x).name + ' · ' + (DB.get('rooms', x.room_id) || {}).name))) : null);
    const f = dateAndWhy(rec.from_date);
    modal({ icon: '🔁', title: t('changeRoom') + ' · ' + (kid.name || ''), body: h('div', { class: 'stack' },
      h('p', { class: 'note' }, '🛏️ ' + (here.name || '—')), h('div', { class: 'fld always' }, h('div', { class: 'box' }, to, h('label', { for: 'moveTo' }, t('newRoom')))), f.el), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '🔁', label: t('changeRoom'), kind: 'primary', id: 'moveSave', run: async () => {
        if (!to.value || !f.date.value) { beep('err'); toast(t('choose'), '☝️'); return false; }
        const [kind, id] = to.value.split(':'), other = kind === 's' && DB.get('allocations', id);
        const end = { to_date: f.date.value, reason: f.why.value.trim() || null };
        await DB.batch(async () => {
          await DB.update('allocations', rec.id, end);
          if (other) {
            await DB.update('allocations', other.id, end);
            await DB.insert('allocations', { student_id: rec.student_id, room_id: other.room_id, from_date: f.date.value });
            await DB.insert('allocations', { student_id: other.student_id, room_id: rec.room_id, from_date: f.date.value });
          } else await DB.insert('allocations', { student_id: rec.student_id, room_id: id, from_date: f.date.value });
        });
        saved();
        if (done) done();
        return true;
      } }] });
  }

  /* leaving the hostel: what is still to be paid is said, and the hostel fees stop */
  function leaveHostel(rec, done) {
    const kid = DB.get('students', rec.student_id) || {};
    const due = can('payments', 'r') && kid.id ? g.Fees.ledger(kid).balance : 0;
    const f = dateAndWhy(rec.from_date);
    modal({ icon: '🚪', title: t('leaveHostel') + ' · ' + (kid.name || ''), body: h('div', { class: 'stack' }, due > 0 ? h('p', { class: 'note warn' }, '💰 ' + t('stillDue', { amount: money(due) })) : null, f.el), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '🚪', label: t('leaveHostel'), kind: 'primary', id: 'leaveSave', run: async () => {
        if (!f.date.value) return false;
        await DB.update('allocations', rec.id, { to_date: f.date.value, reason: f.why.value.trim() || null });
        await stopHostelFees(rec.student_id, f.date.value);
        saved();
        if (done) done();
        return true;
      } }] });
  }

  /* the warden of each hostel, picked from the staff (a woman for the girls) */
  function wardenPanel() {
    const s = DB.school(), people = Sc.sortRows('staff', DB.live('staff'));
    const pick = (kind, list) => {
      const sel = h('select', { id: 'warden-' + kind, onchange: async e => { await DB.saveSchool({ ['warden_' + kind]: e.target.value || null }); saved(); } },
        h('option', { value: '' }, t('choose')), list.map(p => h('option', { value: p.id }, title('staff', p))));
      sel.value = s['warden_' + kind] || '';
      return h('div', { class: 'fld always' }, h('div', { class: 'box' }, sel, h('label', { for: 'warden-' + kind }, t(kind === 'girls' ? 'wardenGirls' : 'wardenBoys'))));
    };
    return h('section', { class: 'panel wardens' }, h('h3', null, '🛡️ ' + t('wardens')),
      pick('girls', people.filter(p => p.gender === 'female' || p.id === s.warden_girls)), pick('boys', people));
  }
  /* which hostels the person signed in looks after */
  const wardenOf = () => {
    const s = DB.school(), me = Auth.user && Auth.user.staff_id;
    return me ? ['girls', 'boys'].filter(k => s['warden_' + k] === me) : [];
  };
  /* the rooms of these kinds with the children in them and whom to call */
  const roomsOf = kinds => DB.live('rooms').filter(r => kinds.includes(r.kind)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).map(r => ({
    id: r.id, name: r.name, kind: r.kind, capacity: r.capacity,
    children: Sc.sortRows('students', inRoom(r.id).map(x => DB.get('students', x.student_id)).filter(Boolean)).map(s => {
      const gd = DB.get('guardians', s.guardian_id) || {};
      return { id: s.id, name: s.name, class: M.sectionName(s.section_id), parent: gd.name, mobile: gd.mobile || s.mobile };
    }) }));
  /* a warden's own hostel; on the server a warden reads only these */
  const wardenRooms = () => (DB.remote ? g.Remote.myHostel().then(x => x || []) : Promise.resolve(roomsOf(wardenOf())));
  const roomPanels = rooms => rooms.map(room => h('section', { class: 'panel' }, h('h3', null, '🛏️ ' + room.name + ' (' + room.children.length + '/' + room.capacity + ')'),
    room.children.length ? h('div', { class: 'rows' }, room.children.map(c => h('div', { class: 'row static' }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, '🧒'),
      h('span', { class: 'grow' }, h('strong', null, c.name), h('small', null, [t('class') + ' ' + c.class, c.parent].filter(Boolean).join(' · ')),
        c.mobile ? g.UI.phone(c.mobile) : null)))) : empty(t('empty'))));

  /* ---------- the driver's own bus: who rides it, who got on and down today, and whom to call ---------- */
  const busesHere = () => DB.live('vehicles').filter(v => Auth.user.staff_id && [v.staff_id, v.helper_id].includes(Auth.user.staff_id)).map(v => ({ id: v.id, number: v.number,
    routes: DB.live('routes').filter(x => x.vehicle_id === v.id).map(x => ({ id: x.id, name: x.name, stops: x.stops,
      children: Sc.sortRows('students', DB.live('students').filter(s => s.route_id === x.id)).map(s => { const gd = DB.get('guardians', s.guardian_id) || {}; return { id: s.id, name: s.name, class: M.sectionName(s.section_id), parent: gd.name, mobile: gd.mobile || s.mobile }; }) })) }));
  M.onMyBus = studentId => busesHere().some(b => b.routes.some(r => r.children.some(c => c.id === studentId)));
  const tripNow = () => (new Date().getHours() < 12 ? 'go' : 'back');
  const tickOf = (id, trip) => DB.live('bus_ticks').find(x => x.student_id === id && x.date === U.today() && x.trip === trip);
  M.mybus = function (root) {
    const box = h('div', { class: 'stack' });
    let trip = tripNow(), buses = [], busy = false;
    /* one tap: got on; a second tap: got down; a third takes the tick back */
    const tap = async c => {
      if (busy) return;
      busy = true;
      try {
        const was = tickOf(c.id, trip);
        if (!was) await DB.insert('bus_ticks', { student_id: c.id, date: U.today(), trip, on_at: U.nowTime() }, { quiet: true });
        else if (!was.off_at) await DB.update('bus_ticks', was.id, { off_at: U.nowTime() }, { quiet: true });
        else if (await confirm(t('undoTick'), c.name, { icon: '↩️' })) await DB.remove('bus_ticks', was.id, { quiet: true });
        beep('ok');
      } catch (e) { oops(t('oops'), e.message); }
      busy = false;
      draw();
    };
    const line = c => {
      const x = tickOf(c.id, trip);
      return h('div', { class: 'row static busrow' + (x ? (x.off_at ? ' done' : ' on') : ''), 'data-rider': c.id },
        h('span', { class: 'avatar', 'aria-hidden': 'true' }, x ? (x.off_at ? '✅' : '🚌') : '🧒'),
        h('span', { class: 'grow' }, h('strong', null, c.name), h('small', null, [t('class') + ' ' + c.class, c.parent].filter(Boolean).join(' · ')),
          x ? h('small', { class: 'times' }, '⬆️ ' + x.on_at + (x.off_at ? '  ⬇️ ' + x.off_at : '')) : null,
          c.mobile ? g.UI.phone(c.mobile) : null),
        !c.id || DB.pastYear() ? null : btn(x ? (x.off_at ? '↩️' : '⬇️') : '⬆️', t(x ? (x.off_at ? 'undo' : 'gotDown') : 'boarded'), () => tap(c), x ? 'soft' : 'primary', { 'data-tick': c.id }));
    };
    const draw = () => {
      clear(box);
      if (!buses.length) return box.append(empty(t('noBusYet'), '🚌'));
      const riders = buses.flatMap(b => b.routes.flatMap(r => r.children));
      box.append(h('div', { class: 'seg trips', role: 'group' }, S.OPT.trip.map(k => h('button', { type: 'button', class: k === trip ? 'on' : '', 'data-trip': k, 'aria-pressed': String(k === trip), onclick: () => { trip = k; beep('click'); draw(); } }, (k === 'go' ? '🌅 ' : '🌇 ') + t('o_' + k)))),
        h('p', { class: 'center', id: 'busCount' }, t('boardedN', { n: riders.filter(c => tickOf(c.id, trip)).length, total: riders.length })));
      for (const bus of buses) {
        box.append(h('h2', { class: 'center' }, '🚌 ' + bus.number));
        for (const route of bus.routes) {
          box.append(h('section', { class: 'panel' }, h('h3', null, '🗺️ ' + tv(route.name) + ' (' + route.children.length + ')'), route.stops ? h('p', { class: 'note' }, tv(route.stops)) : null,
            route.children.length ? h('div', { class: 'rows' }, route.children.map(line)) : empty(t('empty'))));
        }
      }
    };
    shell(root, { title: t('myBus'), icon: '🚌', body: box });
    if (!DB.remote) { buses = busesHere(); return draw(); }
    box.append(h('p', { class: 'center' }, '⏳ ' + t('loading')));
    g.Remote.myBus().then(x => { buses = x || []; draw(); }, () => clear(box).append(h('p', { class: 'note warn' }, '📡 ' + t('errNetwork'))));
  };

  Object.assign(M, { ringBox, columns, donut, podium, strength, dueCards, stayOf, inRoom, freeBeds, roomFits, startHostelFees, stopHostelFees, changeRoom, leaveHostel, wardenPanel, wardenOf, roomsOf, wardenRooms, roomPanels });
  M.ledgerOf = s => g.Fees.ledger(s);
  M.paywait = root => g.Money.paywait(root);
  M.classfees = (root, cls) => g.Money.classfees(root, cls);
})(window);
