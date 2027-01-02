/* online.js - an online class past its link: who joined (the class teacher turns that into attendance),
   the recorded lesson and its notes, questions under a lesson, and tests with choices whose marks can go
   to the report card. */
(function (g) {
  'use strict';
  const { h, btn, clear, beep, modal, oops, confirm, toast, saved, avatar, icon, celebrate } = g.UI;
  const { t, tv } = g.I18N;
  const DB = g.DB, U = g.U, Auth = g.Auth, C = g.Calc;
  const Sc = () => g.Screens, M = () => g.Modules;

  const role = () => Auth.user.role;
  const family = () => role() === 'parent' || role() === 'student';
  const boss = () => role() === 'admin' || role() === 'super_admin';
  const teaching = () => boss() || role() === 'teacher';
  const can = (e, a) => g.SCHEMA.can(role(), e, a);
  const kidsOf = sectionId => Sc().mine().students.filter(s => s.section_id === sectionId && s.active !== false);
  const stu = id => DB.get('students', id) || {};
  const subName = id => tv((DB.get('subjects', id) || {}).name || '');
  const day = d => g.I18N.date(d, true);
  const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return U.ymd(d); };
  const classTeacherOf = secId => !!Auth.user.staff_id && (DB.get('sections', secId) || {}).teacher_id === Auth.user.staff_id;
  const safe = url => /^https:\/\//.test(url || '');

  /* a child who taps "Join class" on the day is written down */
  async function joined(w) {
    if (!family() || w.date !== U.today() || DB.pastYear()) return;
    for (const s of kidsOf(w.section_id)) {
      if (DB.where('class_joins', { online_class_id: w.id, student_id: s.id }).length) continue;
      try { await DB.insert('class_joins', { online_class_id: w.id, student_id: s.id, date: U.today() }); }
      catch (e) { /* the class opens all the same */ }
    }
  }

  /* the ones who joined are marked present for that day; whatever is already marked stays as it is */
  async function markJoined(w, list) {
    if (DB.remote) await DB.remote.reloadTable('student_attendance');
    const fresh = list.filter(s => !DB.one('student_attendance', { student_id: s.id, date: w.date })).map(s => ({ student_id: s.id, date: w.date, status: 'P' }));
    try { if (fresh.length) await DB.saveDay('student_attendance', fresh, []); }
    catch (e) { return oops(t('oops'), e.message); }
    toast(t('markedN', { n: fresh.length }), '🙋');
  }

  function joinsBox(w) {
    const box = h('section', { class: 'stack', id: 'joinsBox' });
    const kids = M().studentsIn(w.section_id);
    const who = new Set(DB.where('class_joins', { online_class_id: w.id }).map(j => j.student_id));
    const here = kids.filter(s => who.has(s.id));
    const may = (boss() || classTeacherOf(w.section_id)) && !DB.pastYear() && w.date <= U.today() && w.date >= daysAgo(7);
    box.append(h('p', { class: 'note' }, '🚪 ' + t('joinedCount', { n: here.length, total: kids.length })));
    if (here.length) box.append(h('div', { class: 'chips' }, here.map(s => h('span', { class: 'chip ok' }, s.name))));
    if (may && here.length) box.append(btn('🙋', t('markJoined'), () => markJoined(w, here), 'soft', { id: 'markJoined' }));
    return box;
  }

  /* questions under a lesson: a family sees its own child's, the teaching side and the admin see all */
  function doubtsBox(w) {
    const box = h('section', { class: 'stack doubts', id: 'doubtsBox' });
    const paint = () => {
      const kids = family() ? kidsOf(w.section_id) : [];
      const list = DB.where('doubts', { online_class_id: w.id }).filter(d => d.active !== false && (!family() || kids.some(s => s.id === d.student_id)))
        .sort((a, b) => String(a.created_at || a.date).localeCompare(String(b.created_at || b.date)));
      const rows = list.map(d => h('div', { class: 'row static', 'data-doubt': d.id }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, d.answer ? '✅' : '🤔'),
        h('span', { class: 'grow' }, h('strong', { dir: 'auto' }, d.question),
          h('small', null, [family() && kids.length < 2 ? '' : String(stu(d.student_id).name || ''), day(d.date)].filter(Boolean).join(' · ')),
          h('span', { class: 'answer', dir: 'auto' }, d.answer ? '👩‍🏫 ' + d.answer : '⏳ ' + t('waitingAnswer'))),
        !family() && can('doubts', 'u') && !DB.pastYear() ? btn('✍️', t(d.answer ? 'edit' : 'answer'), () => answer(d, paint), 'soft small', { 'data-answer': d.id }) : null));
      clear(box).append(h('h4', null, '🤔 ' + t('doubts') + (list.length ? ' (' + list.length + ')' : '')), rows.length ? h('div', { class: 'rows' }, rows) : h('p', { class: 'muted' }, t('noDoubts')));
      if (family() && kids.length && can('doubts', 'c') && !DB.pastYear()) box.append(askForm(w, kids, paint));
    };
    paint();
    return box;
  }
  function askForm(w, kids, done) {
    const who = kids.length > 1 ? h('select', { id: 'doubtKid', 'aria-label': t('student') }, kids.map(s => h('option', { value: s.id }, s.name))) : null;
    const text = h('textarea', { rows: 2, maxlength: 500, id: 'doubtText' });
    const send = btn('📨', t('send'), async () => {
      const q = text.value.trim();
      if (!q) return text.focus();
      try { await DB.insert('doubts', { online_class_id: w.id, student_id: who ? who.value : kids[0].id, question: q, date: U.today() }); }
      catch (e) { return oops(t('oops'), e.message); }
      toast(t('doubtSent'), '📨');
      done();
    }, 'primary', { id: 'doubtSend' });
    return h('div', { class: 'stack' }, h('label', { class: 'field' }, h('span', null, t('askDoubt')), who, text), send);
  }
  function answer(d, done) {
    const text = h('textarea', { rows: 3, maxlength: 500, id: 'answerText' });
    text.value = d.answer || '';
    modal({ icon: '✍️', title: t('answer'), body: h('div', { class: 'stack' }, h('p', { class: 'note', dir: 'auto' }, '🤔 ' + d.question), h('label', { class: 'field' }, h('span', null, t('yourAnswer')), text)), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '📨', label: t('send'), kind: 'primary', id: 'answerSend', run: async () => {
        const a = text.value.trim();
        if (!a) { text.focus(); return false; }
        try { await DB.update('doubts', d.id, { answer: a, answered_by: Auth.user.name }); }
        catch (e) { oops(t('oops'), e.message); return false; }
        saved();
        done();
        return true;
      } }] });
  }

  /* what hangs under one online class */
  function panels(w) {
    const live = !DB.pastYear(), out = [];
    if (safe(w.recording)) out.push(h('a', { class: 'btn soft big', href: w.recording, target: '_blank', rel: 'noopener noreferrer', id: 'watchLesson' }, icon('▶️'), h('span', null, t('watchLesson'))));
    out.push(g.Files.panel({ area: 'lesson', refId: w.id, title: t('lessonNotes'), add: live && teaching() && can('files', 'c'), remove: () => live && teaching() }));
    if (!family()) out.push(joinsBox(w));
    out.push(doubtsBox(w));
    return out;
  }

  /* ---------- tests with choices ---------- */
  const questionsOf = z => (z && z.questions && z.questions.list) || [];
  const answerOf = (z, studentId) => DB.where('quiz_answers', { quiz_id: z.id, student_id: studentId })[0];
  const keyRow = z => DB.where('quiz_keys', { quiz_id: z.id })[0];
  const keysOf = z => String((keyRow(z) || {}).answer_key || '').split(',').map(Number);
  const scoreOf = (z, a) => { const keys = keysOf(z), got = String(a.answers || '').split(',').map(Number); return keys.filter((k, i) => got[i] === k).length; };
  const byLastDate = (a, b) => String(b.last_date).localeCompare(String(a.last_date)) || String(a.title).localeCompare(String(b.title));
  /* the database lets a teacher change only the tests she made herself */
  const mine = z => boss() || z.by_user === Auth.user.id;

  const pick = {};
  function quiz(root) {
    if (family()) return familyTests(root);
    const secs = M().mySections();
    if (!secs.length) return Sc().shell(root, { title: t('onlineTests'), icon: '🧠', body: Sc().empty(t('noTests'), '🧠') });
    const own = secs.find(s => classTeacherOf(s.id));
    let section = (secs.find(s => s.id === pick.section) || own || secs[0]).id;
    const box = h('div', { class: 'stack' });
    const paint = () => {
      const kids = M().studentsIn(section);
      const list = DB.live('quizzes').filter(z => z.section_id === section).sort(byLastDate);
      clear(box).append(list.length ? h('div', { class: 'rows' }, list.map(z => {
        const n = DB.where('quiz_answers', { quiz_id: z.id }).length;
        return h('button', { type: 'button', class: 'row', 'data-quiz': z.id, onclick: () => { beep('click'); results(z, paint); } },
          h('span', { class: 'avatar', 'aria-hidden': 'true' }, z.released ? '✅' : '🧠'),
          h('span', { class: 'grow' }, h('strong', { dir: 'auto' }, z.title), h('small', null, [subName(z.subject_id), t('lastDate') + ' ' + day(z.last_date), t('answeredCount', { n, total: kids.length })].join(' · '))),
          h('span', { class: 'go', 'aria-hidden': 'true' }, '›'));
      })) : Sc().empty(t('noTests'), '🧠'));
    };
    const picker = M().sectionPicker(section, v => { section = v; pick.section = v; paint(); }, 'quizSec', secs);
    paint();
    Sc().shell(root, { title: t('onlineTests'), icon: '🧠', body: h('div', { class: 'stack' }, h('div', { class: 'tools' }, picker,
      can('quizzes', 'c') && !DB.pastYear() ? btn('➕', t('newTest'), () => editTest(null, section, paint), 'primary', { id: 'newTest' }) : null), box) });
  }

  /* a test is written here: up to 20 questions, up to four choices each, one of them right */
  function editTest(z, section, done) {
    const secs = M().mySections();
    const secSel = h('select', { id: 'qzSec' }, secs.map(s => h('option', { value: s.id }, M().sectionName(s.id))));
    secSel.value = z ? z.section_id : section;
    const subSel = h('select', { id: 'qzSub' });
    const fillSubjects = () => {
      const classId = (DB.get('sections', secSel.value) || {}).class_id, keep = subSel.value;
      const list = Sc().sortRows('subjects', DB.live('subjects').filter(s => s.active !== false && !s.grade_only && C.subjectFits(s, classId)));
      clear(subSel).append(...list.map(s => h('option', { value: s.id }, tv(s.name))));
      if (list.some(s => s.id === keep)) subSel.value = keep;
    };
    secSel.addEventListener('change', fillSubjects);
    fillSubjects();
    if (z) subSel.value = z.subject_id;
    const soon = new Date();
    soon.setDate(soon.getDate() + 3);
    const name = h('input', { type: 'text', id: 'qzTitle', maxLength: 80, value: z ? z.title : '' });
    const last = h('input', { type: 'date', id: 'qzLast', value: z ? z.last_date : U.ymd(soon), min: U.today() });
    const examSel = h('select', { id: 'qzExam' }, h('option', { value: '' }, '—'), DB.live('exam_types').filter(e => e.active !== false).map(e => h('option', { value: e.id }, tv(e.name))));
    examSel.value = (z && z.exam_type_id) || '';
    const qbox = h('div', { class: 'stack', id: 'qzQuestions' }), blocks = [];
    const addQuestion = (q, key) => {
      if (blocks.length >= 20) return;
      const n = blocks.length + 1, group = 'qz' + U.uid();
      const text = h('input', { type: 'text', maxLength: 200, 'data-q': String(n), 'aria-label': t('questionN', { n }) });
      const choices = [0, 1, 2, 3].map(i => ({ right: h('input', { type: 'radio', name: group, 'data-right': n + '-' + i, 'aria-label': t('rightChoice') + ' · ' + t('choiceN', { n: i + 1 }) }),
        text: h('input', { type: 'text', maxLength: 80, 'data-opt': n + '-' + i, placeholder: t('choiceN', { n: i + 1 }) }) }));
      if (q) { text.value = q.q; choices.forEach((c, i) => { c.text.value = q.a[i] || ''; c.right.checked = key === i; }); }
      blocks.push({ text, choices });
      qbox.append(h('fieldset', { class: 'qblock' }, h('legend', null, t('questionN', { n })), text, choices.map(c => h('label', { class: 'optline' }, c.right, c.text))));
    };
    if (z) { const keys = keysOf(z); questionsOf(z).forEach((q, i) => addQuestion(q, keys[i])); }
    else addQuestion();
    const collect = () => {
      const list = [], keys = [];
      for (const b of blocks) {
        const text = b.text.value.trim();
        const filled = b.choices.map(c => ({ v: c.text.value.trim(), right: c.right.checked })).filter(c => c.v);
        if (!text && !filled.length) continue;
        const key = filled.findIndex(c => c.right);
        if (!text || filled.length < 2 || key < 0) return null;
        list.push({ q: text, a: filled.map(c => c.v) });
        keys.push(key);
      }
      return list.length ? { list, keys } : null;
    };
    const field = (label, el) => h('label', { class: 'field' }, h('span', null, label), el);
    modal({ icon: '🧠', title: t(z ? 'onlineTest' : 'newTest'), body: h('div', { class: 'stack' }, field(t('section'), secSel), field(t('subject'), subSel), field(t('title'), name),
      field(t('lastDate'), last), field(t('exam'), examSel), h('p', { class: 'muted' }, t('rightChoice')), qbox, btn('➕', t('addQuestion'), () => addQuestion(), 'soft', { id: 'qzAdd' })), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '💾', label: t('save'), kind: 'primary', id: 'qzSave', run: async () => {
        if (!name.value.trim()) { name.focus(); return false; }
        if (!subSel.value || !last.value) { (subSel.value ? last : subSel).focus(); return false; }
        const got = collect();
        if (!got) { await oops(t('oops'), t('fillQuestions')); return false; }
        const row = { section_id: secSel.value, subject_id: subSel.value, title: name.value.trim(), last_date: last.value, exam_type_id: examSel.value || null, questions: { list: got.list } };
        try {
          const id = z ? (await DB.update('quizzes', z.id, row), z.id) : (await DB.insert('quizzes', row)).id;
          const old = z && keyRow(z);
          if (old) await DB.update('quiz_keys', old.id, { answer_key: got.keys.join(',') });
          else await DB.insert('quiz_keys', { quiz_id: id, answer_key: got.keys.join(',') });
        } catch (e) { oops(t('oops'), e.message); return false; }
        saved(t('testSaved'));
        done();
        return true;
      } }] });
  }

  /* who has answered, what each got, and what can be done with it */
  function results(z, done) {
    const kids = M().studentsIn(z.section_id), total = questionsOf(z).length;
    const answered = kids.map(s => ({ s, a: answerOf(z, s.id) })).filter(x => x.a);
    const may = can('quizzes', 'u') && !DB.pastYear() && mine(z);
    const rows = kids.map(s => {
      const a = answerOf(z, s.id);
      return h('div', { class: 'row static', 'data-result': s.id }, avatar(s, '🧒'), h('span', { class: 'grow' }, h('strong', null, s.name),
        h('small', null, a ? t('scoreOf', { score: scoreOf(z, a), total }) : t(z.last_date < U.today() ? 'missedTest' : 'notAnswered'))));
    });
    const actions = [{ icon: '👍', label: t('ok'), kind: 'soft' }];
    if (may && answered.length && !z.released) actions.push({ icon: '📣', label: t('releaseMarks'), kind: 'primary', id: 'qzRelease', run: async () => {
      if (!(await confirm(t('releaseMarks'), t('releaseSure'), { icon: '📣' }))) return false;
      try {
        for (const x of answered) await DB.update('quiz_answers', x.a.id, { score: scoreOf(z, x.a), total });
        await DB.update('quizzes', z.id, { released: true });
      } catch (e) { oops(t('oops'), e.message); return false; }
      toast(t('marksReleased'), '📣');
      done();
      return true;
    } });
    if (may && answered.length && z.exam_type_id && can('marks', 'c')) actions.push({ icon: '💯', label: t('toReportCard'), kind: 'soft', id: 'qzReport', run: () => toReportCard(z, answered, total) });
    if (may && !answered.length) actions.push({ icon: '✏️', label: t('edit'), kind: 'soft', id: 'qzEdit', run: () => { editTest(z, z.section_id, done); return true; } });
    if (may) actions.push({ icon: '🗑️', label: t('delete'), kind: 'danger', id: 'qzDelete', run: async () => {
      if (!(await confirm(t('deleteAsk', { name: z.title }), '', { icon: '🗑️', danger: true }))) return false;
      await DB.remove('quizzes', z.id);
      done();
      return true;
    } });
    modal({ icon: '🧠', title: z.title, body: h('div', { class: 'stack' }, h('p', { class: 'note' }, [subName(z.subject_id), M().sectionName(z.section_id), t('lastDate') + ' ' + day(z.last_date)].join(' · ')), h('div', { class: 'rows' }, rows)), actions });
  }
  /* scores become marks of the chosen exam, out of that exam's marks (online tests and online exams).
     o: { sectionId, subjectId, examTypeId, title, list: [{ s: student, got, of }] } */
  async function toMarks(o) {
    const year = (DB.year() || {}).id, classId = (DB.get('sections', o.sectionId) || {}).class_id;
    const max = C.outOf(DB.get('exam_types', o.examTypeId), DB.where('exam_schedule', { class_id: classId, session_id: year, exam_type_id: o.examTypeId, subject_id: o.subjectId })[0]);
    if (DB.remote) await DB.remote.reloadTable('marks');
    const had = x => DB.one('marks', { student_id: x.s.id, exam_type_id: o.examTypeId, subject_id: o.subjectId, session_id: year });
    const old = o.list.filter(had).length;
    const exam = tv((DB.get('exam_types', o.examTypeId) || {}).name);
    if (old && !(await confirm(t('toReportCard'), t('marksReplace', { n: old, exam }), { icon: '⚠️', yes: t('save') }))) return false;
    const fresh = [], changed = [];
    for (const x of o.list) {
      const score = Math.round((x.got / (x.of || 1)) * max * 2) / 2;
      const row = had(x), patch = { score, max_marks: max, absent: false, grade: null };
      if (row) changed.push({ id: row.id, patch });
      else fresh.push(Object.assign({ student_id: x.s.id, exam_type_id: o.examTypeId, subject_id: o.subjectId, session_id: year, section_id: x.s.section_id }, patch));
    }
    try { await DB.saveDay('marks', fresh, changed); }
    catch (e) { oops(t('oops'), e.message); return false; }
    celebrate(t('marksAdded', { n: o.list.length, exam }), o.title, '💯');
    return true;
  }
  const toReportCard = (z, answered, total) => toMarks({ sectionId: z.section_id, subjectId: z.subject_id, examTypeId: z.exam_type_id, title: z.title,
    list: answered.map(x => ({ s: x.s, got: scoreOf(z, x.a), of: total })) });

  function familyTests(root) {
    const box = h('div', { class: 'stack' });
    const paint = () => {
      const kids = Sc().mine().students.filter(s => s.active !== false);
      clear(box);
      for (const s of kids) {
        const list = DB.live('quizzes').filter(z => z.section_id === s.section_id).sort(byLastDate);
        if (!list.length) continue;
        if (kids.length > 1) box.append(h('h3', null, s.name));
        box.append(h('div', { class: 'rows' }, list.map(z => {
          const a = answerOf(z, s.id), open = !a && !z.released && z.last_date >= U.today();
          const state = a ? (z.released && a.score !== null && a.score !== undefined ? '🏆 ' + t('scoreOf', { score: a.score, total: a.total }) : '✅ ' + t('testSubmitted')) : open ? '' : '⌛ ' + t('missedTest');
          return h('div', { class: 'row static', 'data-quiz': z.id }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, '🧠'), h('span', { class: 'grow' }, h('strong', { dir: 'auto' }, z.title),
            h('small', null, subName(z.subject_id) + ' · ' + t('lastDate') + ' ' + day(z.last_date)), state ? h('span', { class: 'chip ' + (a ? 'ok' : 'warn') }, state) : null),
            open && can('quiz_answers', 'c') && !DB.pastYear() ? btn('✏️', t('takeTest'), () => take(z, s, paint), 'primary small', { 'data-take': z.id + '-' + s.id }) : null);
        })));
      }
      if (!box.firstChild) box.append(Sc().empty(t('noTests'), '🧠'));
    };
    paint();
    Sc().shell(root, { title: t('onlineTests'), icon: '🧠', body: box });
  }
  function take(z, s, done) {
    const qs = questionsOf(z), groups = qs.map(() => 'take' + U.uid());
    const body = h('div', { class: 'stack' }, qs.map((q, i) => h('fieldset', { class: 'qblock' }, h('legend', { dir: 'auto' }, (i + 1) + '. ' + q.q),
      q.a.map((a, j) => h('label', { class: 'optline' }, h('input', { type: 'radio', name: groups[i], value: String(j), 'data-pick': i + '-' + j }), h('span', { dir: 'auto' }, a))))));
    modal({ icon: '✏️', title: z.title, body, actions: [{ icon: '↩️', label: t('cancel') }, { icon: '📨', label: t('submitTest'), kind: 'primary', id: 'qzSubmit', run: async () => {
      const got = groups.map(name => { const el = body.querySelector('input[name="' + name + '"]:checked'); return el ? Number(el.value) : -1; });
      const first = got.indexOf(-1);
      if (first >= 0) { body.querySelectorAll('fieldset')[first].scrollIntoView({ block: 'center' }); await oops(t('oops'), t('answerAll')); return false; }
      if (!(await confirm(t('submitTest'), t('submitSure'), { icon: '📨' }))) return false;
      try { await DB.insert('quiz_answers', { quiz_id: z.id, student_id: s.id, answers: got.join(','), date: U.today() }); }
      catch (e) { oops(t('oops'), e.message); return false; }
      celebrate(t('testSubmitted'), z.title, '🎉');
      done();
      return true;
    } }] });
  }

  g.Modules.quiz = quiz;
  g.Online = { panels, joined, quiz, toMarks };
})(typeof window !== 'undefined' ? window : globalThis);
