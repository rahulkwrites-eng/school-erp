/* hpc.js - the Holistic Progress Card (NCERT / PARAKH): levels and comments in place of marks.
   A class gets it when its report card style says so. The teacher, the child, a classmate and the
   parents each have a say, and it prints in three parts. */
(function (g) {
  'use strict';
  const { h, btn, beep, modal, clear, toast, confetti, oops, title } = g.UI;
  const { t, tv } = g.I18N;
  const DB = g.DB, U = g.U, C = g.Calc;
  const Sc = () => g.Screens, M = () => g.Modules;

  /* up to class 2 a child is looked at by areas of growing up; from class 3 by school subjects */
  const DOMAINS = ['dPhysical', 'dSocio', 'dCognitive', 'dLanguage', 'dAesthetic', 'dHabits'];
  const ABILITIES = [['awareness', 'abAwareness'], ['sensitivity', 'abSensitivity'], ['creativity', 'abCreativity']];
  const classOfSection = sec => DB.get('classes', (DB.get('sections', sec) || {}).class_id) || {};
  const holistic = cls => !!cls && cls.card_style === 'card_holistic';
  const stageOf = cls => C.hpcStage(cls.name);
  const icons = stage => (stage === 1 ? ['🌊', '⛰️', '☁️'] : ['🌱', '🌿', '🌳']);
  /* the three levels: the school's own words, or NCERT's */
  const names = stage => {
    const own = String(DB.school().hpc_levels || '').split(',').map(x => x.trim()).filter(Boolean);
    return own.length === 3 ? own : (stage === 1 ? ['lvStream', 'lvMountain', 'lvSky'] : ['lvBeginner', 'lvProficient', 'lvAdvanced']).map(k => t(k));
  };
  const level = (stage, n) => (n >= 1 && n <= 3 ? icons(stage)[n - 1] + ' ' + names(stage)[n - 1] : '');
  const year = () => (DB.year() || {}).id;
  function areas(cls, child) {
    if (stageOf(cls) === 1) return DOMAINS.map(k => ({ id: k, name: t(k) }));
    const list = DB.all('subjects').filter(x => x.active !== false && C.subjectFits(x, cls.id) && M().takesSubject(child, cls.id, x.id));
    return Sc().sortRows('subjects', list).map(x => ({ id: x.id, name: tv(x.name) }));
  }
  const row = (table, sid, area, y) => DB.all(table).find(r => r.student_id === sid && r.session_id === (y || year()) && r.area === area && r.active !== false) || null;
  const filled = (child, list) => list.filter(a => { const r = row('hpc', child.id, a.id); return r && (r.awareness || r.sensitivity || r.creativity); }).length;

  /* save only what has changed; an empty new line is not saved at all */
  async function put(table, sid, area, values) {
    const old = row(table, sid, area);
    const clean = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v === '' || v === 0 || v === undefined ? null : v]));
    if (old) {
      if (Object.entries(clean).every(([k, v]) => (old[k] ?? null) === v)) return;
      await DB.update(table, old.id, clean, { quiet: true });
    } else if (Object.values(clean).some(v => v !== null)) await DB.insert(table, Object.assign({ student_id: sid, session_id: year(), area }, clean), { quiet: true });
  }

  /* three big buttons, one per level; a second tap takes the choice back */
  function pick(stage, value, set, label, attrs) {
    const box = h('div', Object.assign({ class: 'chips pick lv', role: 'radiogroup', 'aria-label': label }, attrs));
    let now = Number(value) || 0;
    const paint = () => [...box.children].forEach((b, i) => { b.classList.toggle('on', i + 1 === now); b.setAttribute('aria-checked', String(i + 1 === now)); });
    names(stage).forEach((name, i) => box.append(h('button', { type: 'button', class: 'chip', role: 'radio', 'data-level': i + 1, onclick: () => { now = now === i + 1 ? 0 : i + 1; set(now || null); beep('click'); paint(); } }, icons(stage)[i] + ' ' + name)));
    paint();
    return box;
  }
  const line = (label, control) => h('div', { class: 'lvline' }, h('span', { class: 'lvlabel' }, label), control);
  function words(label, value, set, max, attrs) {
    const input = h('textarea', Object.assign({ rows: 2, maxlength: max }, attrs));
    input.value = value || '';
    input.addEventListener('input', () => set(input.value.trim()));
    return h('label', { class: 'field' }, h('span', null, label), input);
  }
  /* an edit buffer over one stored row: what was there, plus what has been touched */
  function draft(table, child, area, keys) {
    const old = row(table, child.id, area) || {};
    const values = Object.fromEntries(keys.map(k => [k, old[k] ?? null]));
    return { values, set: k => v => { values[k] = v; }, save: () => put(table, child.id, area, values) };
  }

  /* ---------- the school side: one child's card ---------- */
  function fill(child, cls, done) {
    const stage = stageOf(cls), list = areas(cls, child), drafts = [];
    const me = draft('hpc_home', child, 'me', ['likes', 'goal', 'parent_note']); drafts.push(me);
    const blocks = list.map(a => {
      const d = draft('hpc', child, a.id, ['awareness', 'sensitivity', 'creativity', 'peer', 'note', 'strength', 'next_step']);
      const own = draft('hpc_home', child, a.id, ['level']);
      drafts.push(d, own);
      const done3 = () => ABILITIES.filter(([k]) => d.values[k]).length;
      const tick = h('span', { class: 'chip' }, done3() + '/3');
      const mark = k => v => { d.values[k] = v; tick.textContent = done3() + '/3'; tick.classList.toggle('ok', done3() === 3); };
      tick.classList.toggle('ok', done3() === 3);
      return h('details', { class: 'panel hpcarea', 'data-area': a.id }, h('summary', null, h('strong', null, a.name), tick),
        ABILITIES.map(([k, label]) => line(t(label), pick(stage, d.values[k], mark(k), t(label), { 'data-ab': k }))),
        line('🙋 ' + t('hpcSelf'), pick(stage, own.values.level, own.set('level'), t('hpcSelf'), { 'data-ab': 'self' })),
        line('🤝 ' + t('hpcPeer'), pick(stage, d.values.peer, d.set('peer'), t('hpcPeer'), { 'data-ab': 'peer' })),
        words(t('teacherNote'), d.values.note, d.set('note'), 300, { 'data-field': 'note' }),
        words(t('strength'), d.values.strength, d.set('strength'), 200, { 'data-field': 'strength' }),
        words(t('nextStep'), d.values.next_step, d.set('next_step'), 200, { 'data-field': 'next_step' }));
    });
    const body = h('div', { class: 'stack' },
      h('details', { class: 'panel hpcarea', 'data-area': 'me' }, h('summary', null, h('strong', null, '🧒 ' + t('hpcAbout'))),
        words(t('hpcLikes'), me.values.likes, me.set('likes'), 200, { 'data-field': 'likes' }),
        words(t('hpcGoal'), me.values.goal, me.set('goal'), 200, { 'data-field': 'goal' }),
        words(t('hpcParent'), me.values.parent_note, me.set('parent_note'), 300, { 'data-field': 'parent_note' })),
      blocks);
    const save = async () => { for (const d of drafts) await d.save(); };
    modal({ icon: '🌈', title: child.name, body, wide: true, actions: [
      { icon: '🖨️', label: t('print'), id: 'hpcPrint', run: async () => { try { await save(); } catch (e) { oops(t('oops'), e.message); return false; } print([child]); done(); return false; } },
      { icon: '💾', label: t('save'), kind: 'primary', id: 'hpcSave', run: async () => { try { await save(); } catch (e) { oops(t('oops'), e.message); return false; } toast(t('saved'), '🌈'); done(); } }] });
  }

  /* ---------- the family side ---------- */
  function familyCard(child, draw) {
    const cls = classOfSection(child.section_id), stage = stageOf(cls), list = areas(cls, child), drafts = [];
    const parent = Sc().role() === 'parent';
    const me = draft('hpc_home', child, 'me', parent ? ['likes', 'goal', 'parent_note'] : ['likes', 'goal']); drafts.push(me);
    const blocks = list.map(a => {
      const school = row('hpc', child.id, a.id) || {};
      const own = draft('hpc_home', child, a.id, ['level']); drafts.push(own);
      const given = ABILITIES.filter(([k]) => school[k]);
      return h('details', { class: 'panel hpcarea', 'data-area': a.id }, h('summary', null, h('strong', null, a.name), given.length ? h('span', { class: 'chip ok' }, level(stage, Math.round(given.reduce((n, [k]) => n + school[k], 0) / given.length))) : null),
        given.map(([k, label]) => line(t(label), h('span', { class: 'chip' }, level(stage, school[k])))),
        school.note ? h('p', { class: 'note' }, '🧑‍🏫 ' + school.note) : null,
        school.strength ? h('p', null, h('b', null, t('strength') + ': '), school.strength) : null,
        school.next_step ? h('p', null, h('b', null, t('nextStep') + ': '), school.next_step) : null,
        line('🙋 ' + t('hpcSelf'), pick(stage, own.values.level, own.set('level'), t('hpcSelf'), { 'data-ab': 'self' })));
    });
    return h('section', { class: 'panel', 'data-card': child.id }, h('h3', null, '🌈 ' + String(child.name).split(' ')[0]),
      words(t('hpcLikes'), me.values.likes, me.set('likes'), 200, { 'data-field': 'likes' }),
      words(t('hpcGoal'), me.values.goal, me.set('goal'), 200, { 'data-field': 'goal' }),
      parent ? words(t('hpcParent'), me.values.parent_note, me.set('parent_note'), 300, { 'data-field': 'parent_note' }) : null,
      blocks,
      h('div', { class: 'actions' }, btn('💾', t('save'), async () => {
        try { for (const d of drafts) await d.save(); } catch (e) { return oops(t('oops'), e.message); }
        confetti(); beep('win'); toast(t('saved'), '🌈'); draw();
      }, 'primary', { 'data-save': child.id }), btn('🖨️', t('print'), () => print([child]), '', { 'data-print': child.id })));
  }

  /* ---------- on paper: part A the child, part B each area, part C the year ---------- */
  const wide = table => h('div', { class: 'scroll' }, table);
  function pages(students) {
    const y = year(), session = DB.get('sessions', y) || {}, P = g.Print;
    return students.map(child => {
      const section = M().sectionThen(child, y), cls = classOfSection(section), stage = stageOf(cls), list = areas(cls, child);
      const sat = DB.where('student_attendance', { student_id: child.id }).filter(r => r.date >= session.start_date && r.date <= session.end_date);
      const att = C.attendance(sat);
      const me = row('hpc_home', child.id, 'me', y) || {};
      const remark = DB.where('remarks', { student_id: child.id, session_id: y })[0];
      const teacher = DB.get('staff', (DB.get('sections', section) || {}).teacher_id);
      const data = list.map(a => ({ a, r: row('hpc', child.id, a.id, y) || {}, own: row('hpc_home', child.id, a.id, y) || {} }));
      const summary = data.filter(x => x.r.strength || x.r.next_step);
      return h('section', { class: 'page hpc' }, P.letterhead(),
        h('h1', null, t('hpCard') + (session.name ? ' · ' + session.name : '')),
        P.kv([[t('name'), child.name], [t('class'), M().sectionName(section)], [t('rollNo'), child.roll_no], [t('admNo'), child.adm_no], [t('dob'), child.dob ? g.I18N.date(child.dob) : ''],
          [t('parent'), title('guardians', DB.get('guardians', child.guardian_id))], [t('studentAttendance'), att.total ? att.percent + '%' : '']]),
        h('h3', null, t('hpcAbout')), P.kv([[t('hpcLikes'), me.likes], [t('hpcGoal'), me.goal], [t('hpcParent'), me.parent_note]]),
        h('h3', null, t('hpcAreas')), wide(P.table([t('hpcArea'), ...ABILITIES.map(x => t(x[1])), t('hpcSelf'), t('hpcPeer')],
          data.map(x => [x.a.name, ...ABILITIES.map(([k]) => level(stage, x.r[k]) || '–'), level(stage, x.own.level) || '–', level(stage, x.r.peer) || '–']))),
        data.some(x => x.r.note) ? wide(P.table([t('hpcArea'), t('teacherNote')], data.filter(x => x.r.note).map(x => [x.a.name, x.r.note]))) : null,
        summary.length ? [h('h3', null, t('hpcSummary')), wide(P.table([t('hpcArea'), t('strength'), t('nextStep')], summary.map(x => [x.a.name, x.r.strength || '', x.r.next_step || ''])))] : null,
        h('p', { class: 'note' }, names(stage).map((n, i) => icons(stage)[i] + ' ' + n).join('   ·   ')),
        remark && remark.note ? h('p', { class: 'remark' }, h('b', null, t('remark') + ': '), remark.note) : null,
        h('div', { class: 'sign three' }, h('span', null, t('date') + ': ' + g.I18N.date(U.today())),
          h('span', null, t('classTeacher') + (teacher ? ' (' + teacher.name + ')' : '') + ' ________'),
          h('span', null, t('principal') + (DB.school().principal ? ' (' + DB.school().principal + ')' : '') + ' ________'),
          h('span', null, t('parent') + ' ________')));
    });
  }
  function print(students) {
    if (students.length) g.Print.sheet(t('hpCard'), pages(students), { noHead: true, noTitle: true, sign: false });
  }

  /* ---------- the screen ---------- */
  function progress(root) {
    const role = Sc().role(), family = role === 'parent' || role === 'student';
    const box = h('div', { class: 'stack' });
    const empty = () => Sc().shell(root, { title: t('hpCard'), icon: '🌈', body: Sc().empty(t('noHolistic'), '🌈') });
    if (family) {
      const kids = Sc().mine().students.filter(s => s.active !== false && holistic(classOfSection(s.section_id)));
      if (!kids.length) return empty();
      const draw = () => { clear(box); box.append(...kids.map(k => familyCard(k, draw))); };
      draw();
      return Sc().shell(root, { title: t('hpCard'), icon: '🌈', body: box });
    }
    const all = role === 'teacher' && M().mySections().length ? M().mySections() : M().sections();
    const secs = all.filter(s => holistic(classOfSection(s.id)));
    if (!secs.length) return empty();
    let sec = secs[0].id;
    const kids = () => M().studentsIn(sec);
    const draw = () => {
      const cls = classOfSection(sec);
      clear(box);
      const list = kids();
      box.append(list.length ? h('div', { class: 'rows' }, list.map(child => {
        const a = areas(cls, child), n = filled(child, a);
        return h('button', { type: 'button', class: 'row', 'data-child': child.id, onclick: () => { beep('click'); fill(child, cls, draw); } },
          h('span', { class: 'avatar', 'aria-hidden': 'true' }, n && n === a.length ? '✅' : '🌱'), h('span', { class: 'grow' }, h('strong', null, child.name), h('small', null, t('hpcFilled', { n, total: a.length }))),
          h('span', { class: 'go', 'aria-hidden': 'true' }, '›'));
      })) : Sc().empty(t('empty')));
    };
    draw();
    Sc().shell(root, { title: t('hpCard'), icon: '🌈', body: h('div', { class: 'stack' }, h('div', { class: 'tools' }, M().sectionPicker(sec, v => { sec = v; draw(); }, 'hpcSection', secs)), box,
      btn('🖨️', t('printAll'), () => print(kids()), 'soft big', { id: 'hpcAll' })) });
  }

  g.Hpc = { holistic, print, progress, areas, level, stageOf };
  Object.assign(g.Modules, { progress });
})(window);
