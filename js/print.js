/* print.js - mark sheets, receipts, certificates, ID cards, CSV and file saving. */
(function (g) {
  'use strict';
  const { h, btn, ibtn, clear, beep, modal, toast, oops, show, title, avatar, mask, fieldLabel, icon } = g.UI;
  const { t, tv, money } = g.I18N;
  const S = g.SCHEMA, DB = g.DB, U = g.U, C = g.Calc;
  const Sc = () => g.Screens;
  const M = () => g.Modules;

  /* Inside the claude.ai preview the browser cannot print or download directly,
     so the file is offered through the viewer's own "save" box instead. */
  const inViewer = !!(g.claude && g.claude.use);
  let saver = null;
  if (inViewer) g.claude.use('downloads').then(d => { saver = d; }).catch(() => { saver = null; });

  async function download(name, data, type) {
    if (inViewer) {
      if (!saver) return oops(t('oops'), t('noDownload'));
      try { await saver.save({ filename: name, data }); toast(t('saved'), '💾'); }
      catch (e) { if (e && e.code !== 'declined') oops(t('oops'), t('noDownload')); }
      return;
    }
    const url = URL.createObjectURL(new Blob([data], { type: type || 'application/octet-stream' }));
    const a = h('a', { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function letterhead() {
    const s = DB.school();
    return h('header', { class: 'letterhead' }, g.App.logo(s, 'small'), h('div', null, h('h2', null, s.name),
      h('p', null, [s.address, s.pincode, s.phone ? '☎ ' + s.phone : '', s.email].filter(Boolean).join(' · ')),
      h('p', null, [s.board ? (s.board === 'State' || s.board === 'other' ? s.board_name || t('o_' + s.board) : s.board) : '', s.udise ? 'UDISE ' + s.udise : '', s.affiliation ? t('affiliation') + ' ' + s.affiliation : ''].filter(Boolean).join(' · '))));
  }

  const SHEET_CSS = 'body{font:14px/1.45 system-ui,"Noto Sans",sans-serif;color:#1b1c2e;margin:16px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #889;padding:5px 8px;text-align:start}' +
    '.letterhead{display:flex;gap:12px;align-items:center;border-bottom:3px solid #3d3b8e;padding-bottom:8px;margin-bottom:12px}.letterhead h2{margin:0}.letterhead p{margin:0;font-size:12px}.logo{width:54px;height:54px}' +
    'h1{font-size:18px;text-align:center}.kv div{display:flex;gap:8px;border-bottom:1px dotted #aab;padding:3px 0}.kv dt{font-weight:700;min-width:150px}.kv dd{margin:0}.sign{display:flex;justify-content:space-between;margin-top:32px}' +
    '.page + .page{break-before:page}.sign{break-inside:avoid;break-before:avoid}.sign.three{gap:12px;flex-wrap:wrap}.remark{border:1px solid #889;border-radius:6px;padding:6px 8px}tbody.keep{break-inside:avoid}tr.signrow td{border:0;padding:0}.twocol{display:flex;gap:10px;align-items:flex-start}.twocol table{flex:1}.twocol td:first-child{white-space:nowrap}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}.idcards{display:flex;flex-wrap:wrap;gap:12px;justify-content:center}.idpair{display:flex;gap:8px;break-inside:avoid}.idcard{display:flex;flex-direction:column;align-items:center;width:18.9em;height:29.8em;font-size:8pt;border:.2em solid #3d3b8e;border-radius:1.1em;overflow:hidden;text-align:center}.idcard .band{display:flex;gap:.5em;align-items:center;justify-content:center;width:100%;background:#3d3b8e;color:#fff;padding:.6em}.idcard .band .logo{width:2.6em;height:2.6em}.idcard .band b,.idcard .band small{display:block}.idcard .photo{display:grid;place-items:center;width:7.6em;height:9em;margin:.7em auto;border-radius:.8em;object-fit:cover;object-position:50% 20%;font-size:1em}.idcard dl{width:100%;padding:0 1em;margin:.4em 0}.idcard dl div{display:flex;justify-content:space-between;gap:.5em}.idcard dt{color:#555}.idcard dd{margin:0;font-weight:700}.idcard .foot{margin-top:auto;width:100%;background:#eef0fb;padding:.4em}.cert{font-size:16px;line-height:2;text-align:justify}.avatar img{width:80px}h3{font-size:14px;margin:12px 0 4px;border-bottom:2px solid #3d3b8e;break-after:avoid}' +
    '.kv.two{columns:2 230px;column-gap:18px}.kv.two>div{break-inside:avoid}.admhead{display:flex;gap:12px;align-items:center}.admhead p{margin:0}.checks{columns:2 200px;list-style:none;padding:0;margin:4px 0}.family-table th{text-align:start}';

  const signLine = date => h('div', { class: 'sign' }, h('span', null, t('date') + ': ' + g.I18N.date(date || U.today())), h('span', null, t('signature') + ' _______________'));

  /* a signature must never go to the next page on its own: when a table ends just above it (with at most
     a few short lines under the table), the last two rows, those lines and the signature stay together */
  function keepSign(box) {
    const sign = box.lastElementChild;
    if (!sign || !sign.classList.contains('sign')) return;
    const tail = [sign];
    let el = sign.previousElementSibling;
    while (el && el.tagName === 'P') { tail.unshift(el); el = el.previousElementSibling; }
    while (el && el.tagName !== 'TABLE') { /* a box that holds the table and some lines of text */
      const kids = [...el.children];
      const at = kids.findIndex(k => k.tagName === 'TABLE' || k.classList.contains('scroll'));
      if (at < 0 || !kids.slice(at + 1).every(k => k.tagName === 'P')) return;
      tail.unshift(...kids.slice(at + 1));
      el = kids[at];
    }
    const body = el && el.tBodies[el.tBodies.length - 1];
    if (!body || !body.rows.length) return;
    const span = Math.max(...[...el.rows].map(r => [...r.cells].reduce((n, c) => n + c.colSpan, 0)));
    el.append(h('tbody', { class: 'keep' }, [...body.rows].slice(-2), tail.map(x => h('tr', { class: 'signrow' }, h('td', { colSpan: span }, x)))));
  }

  /* body: element or array of elements; each call shows a white "paper" preview.
     opt.tools sits above the paper and is not printed. */
  function sheet(name, body, opt) {
    opt = opt || {};
    const paper = h('div', { class: 'paper' }, opt.noHead ? null : letterhead(), opt.noTitle ? null : h('h1', null, name), body,
      opt.sign === false ? null : signLine(opt.date));
    const printNow = () => {
      beep('click');
      const copy = paper.cloneNode(true); /* what is on screen stays as it is */
      keepSign(copy);
      copy.querySelectorAll('.page').forEach(keepSign); /* report cards sign every page */
      if (inViewer) {
        const html = '<!doctype html><meta charset="utf-8"><title>' + name.replace(/[<>&]/g, '') + '</title><style>' + SHEET_CSS + '</style>' + copy.innerHTML + '<script>onload=function(){print()}<\/script>';
        return download(name.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 40) + '.html', html, 'text/html');
      }
      let area = document.getElementById('printArea');
      if (!area) { area = h('div', { id: 'printArea' }); document.body.append(area); }
      clear(area).append(copy);
      setTimeout(() => g.print(), 60);
    };
    modal({ title: null, wide: true, body: h('div', null, inViewer ? h('p', { class: 'note' }, '🖨️ ' + t('printViewer')) : null, opt.tools || null, paper), actions: [
      { icon: '↩️', label: t('close') },
      { icon: inViewer ? '💾' : '🖨️', label: inViewer ? t('saveFile') : t('print'), kind: 'primary', id: 'printBtn', run: () => { printNow(); return false; } }] });
  }

  const kv = pairs => h('dl', { class: 'kv' }, pairs.filter(p => p[1] !== '' && p[1] !== undefined && p[1] !== null).map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v))));
  const table = (head, rows) => h('table', null, h('thead', null, h('tr', null, head.map(x => h('th', null, x)))), h('tbody', null, rows.map(r => h('tr', null, r.map(c => h('td', null, c))))));

  const subjectName = id => tv((DB.get('subjects', id) || {}).name);
  const resultLine = r => h('p', { class: 'resultline' }, h('b', null, t('total') + ': ' + r.got + ' / ' + r.max), ' · ', h('b', null, t('percent') + ': ' + r.percent + '%'), ' · ', h('b', null, t('grade') + ': ' + r.grade), r.remark ? ' · ' + tv(r.remark) : '');
  const score = m => (m.absent ? t('absentShort') : m.score);

  /* one exam: every subject of the class is listed; one without marks says so instead of vanishing */
  function resultTable(student, examId, yearId) {
    const year = yearId || (DB.year() || {}).id;
    const marks = DB.where('marks', { student_id: student.id, exam_type_id: examId, session_id: year });
    const list = M().examSubjects(M().sectionThen(student, year), year, examId).map(x => x.id);
    for (const m of marks) if (!list.includes(m.subject_id)) list.push(m.subject_id);
    const of = new Map(marks.map(m => [m.subject_id, m]));
    const gaps = list.filter(id => !of.has(id)).length;
    const rows = list.map(id => {
      const m = of.get(id);
      return m ? [subjectName(id), score(m), m.max_marks, m.absent ? '—' : C.result([m], DB.all('grades')).grade] : [subjectName(id), '—', '—', '—'];
    });
    return h('div', null,
      h('div', { class: 'scroll' }, table([t('subject'), t('score'), t('max_marks'), t('grade')], rows)),
      resultLine(C.result(marks, DB.all('grades'))),
      gaps ? h('p', { class: 'note warn' }, '⚠️ ' + t('marksMissing', { n: gaps })) : null);
  }

  /* the whole year: one row for a subject, one column for each exam */
  function yearTable(student, yearId) {
    const year = yearId || (DB.year() || {}).id;
    const marks = DB.where('marks', { student_id: student.id, session_id: year });
    const exams = Sc().sortRows('exam_types', DB.all('exam_types').filter(e => marks.some(m => m.exam_type_id === e.id)));
    const section = M().sectionThen(student, year);
    const list = [...new Set(exams.flatMap(e => M().examSubjects(section, year, e.id).map(x => x.id)).concat(marks.map(m => m.subject_id)))];
    const at = new Map(marks.map(m => [m.subject_id + '|' + m.exam_type_id, m]));
    let gaps = 0;
    const rows = list.map(id => {
      const own = exams.map(e => at.get(id + '|' + e.id));
      gaps += own.filter(m => !m).length;
      const r = C.result(own.filter(Boolean), DB.all('grades'));
      return [subjectName(id), ...own.map(m => (m ? score(m) + ' / ' + m.max_marks : '—')), r.max ? r.got + ' / ' + r.max : '—', r.max ? r.grade : '—'];
    });
    if (exams.length) rows.push([t('percent'), ...exams.map(e => C.result(marks.filter(m => m.exam_type_id === e.id), DB.all('grades')).percent + '%'), '', '']);
    return h('div', null,
      h('div', { class: 'scroll' }, table([t('subject'), ...exams.map(e => tv(e.name)), t('total'), t('grade')], rows)),
      resultLine(C.result(marks, DB.all('grades'))),
      gaps ? h('p', { class: 'note warn' }, '⚠️ ' + t('marksMissing', { n: gaps })) : null);
  }

  /* the class and attendance shown are those of the year of the exam; examId 'year' prints every exam together */
  function reportCards(students, examId, yearId) {
    const full = examId === 'year';
    const exam = full ? null : DB.get('exam_types', examId);
    const session = (yearId && DB.get('sessions', yearId)) || M().currentSession();
    const pages = students.map(s => {
      const sat = session ? DB.where('student_attendance', { student_id: s.id }).filter(r => r.date >= session.start_date && r.date <= session.end_date) : [];
      const att = C.attendance(sat);
      const section = session ? M().sectionThen(s, session.id) : s.section_id;
      const remark = session && DB.where('remarks', { student_id: s.id, session_id: session.id })[0];
      const teacher = DB.get('staff', (DB.get('sections', section) || {}).teacher_id);
      const principal = DB.school().principal;
      /* every report card carries its own heading and signature line, so nothing is left alone on the next page */
      return h('section', { class: 'page' }, letterhead(),
        h('h1', null, t('reportCard') + ' · ' + (full ? t('fullYear') : tv(exam ? exam.name : '')) + (session ? ' · ' + session.name : '')),
        kv([[t('name'), s.name], [t('class'), M().sectionName(section)], [t('rollNo'), s.roll_no], [t('admNo'), s.adm_no], [t('parent'), title('guardians', DB.get('guardians', s.guardian_id))], [t('studentAttendance'), att.total ? att.percent + '%' : '']]),
        full ? yearTable(s, session && session.id) : resultTable(s, examId, session && session.id),
        remark && remark.note ? h('p', { class: 'remark' }, h('b', null, t('remark') + ': '), remark.note) : null,
        h('div', { class: 'sign three' }, h('span', null, t('date') + ': ' + g.I18N.date(U.today())),
          h('span', null, t('classTeacher') + (teacher ? ' (' + teacher.name + ')' : '') + ' ________'),
          h('span', null, t('principal') + (principal ? ' (' + principal + ')' : '') + ' ________')));
    });
    sheet(t('reportCard'), pages, { noHead: true, noTitle: true, sign: false });
  }

  function receipt(p) {
    const s = DB.get('students', p.student_id);
    sheet(t('feeReceipt') + ' ' + p.receipt_no, [kv([[t('receiptNo'), p.receipt_no], [t('date'), g.I18N.date(p.date)], [t('name'), s && s.name], [t('class'), s && M().sectionName(s.section_id)], [t('admNo'), s && s.adm_no],
      [t('amount'), money(p.amount)], [t('mode'), t('o_' + p.mode)], [t('forMonth'), p.for_month ? g.I18N.monthName(p.for_month) : ''], [t('feeHead'), p.fee_head_id ? title('fee_heads', DB.get('fee_heads', p.fee_head_id)) : t('allFees')], [t('note'), p.note], [t('balance'), s ? money(g.Fees.ledger(s).balance) : '']]),
    p.cancelled ? h('h2', { class: 'stamp' }, '❌ ' + t('cancelled') + (p.cancel_reason ? ' · ' + p.cancel_reason : '')) : null]);
  }

  function statement(s) {
    const l = g.Fees.ledger(s);
    sheet(t('feeStatement'), [kv([[t('name'), s.name], [t('class'), M().sectionName(s.section_id)], [t('admNo'), s.adm_no]]),
      table([t('feeHead'), t('amount'), t('total')], l.lines.map(x => [tv(x.head), money(x.amount) + ' × ' + x.times, money(x.total)])),
      kv((l.carried ? [[t('previousDue'), money(l.carried)]] : []).concat([[t('totalDue'), money(l.due)], [t('concession'), money(l.concession)], [t('paid'), money(l.paid)], [t('balance'), money(l.balance)]])),
      l.receipts.length ? table([t('receiptNo'), t('date'), t('mode'), t('amount')], l.receipts.map(p => [p.receipt_no, g.I18N.date(p.date), t('o_' + p.mode), money(p.amount)])) : null]);
  }

  function dues() {
    const rows = M().billed().map(s => ({ s, l: g.Fees.ledger(s) })).filter(x => x.l.balance > 0).sort((a, b) => b.l.balance - a.l.balance);
    sheet(t('dueList'), table(['#', t('name'), t('class'), t('parent'), t('mobile'), t('balance')], rows.map((x, i) => {
      const gd = DB.get('guardians', x.s.guardian_id) || {};
      return [i + 1, x.s.name, M().sectionName(x.s.section_id), gd.name || '', gd.mobile || '', money(x.l.balance)];
    })));
  }

  /* the admission form of one child, as the school holds it: the child, the parents, the papers and the signatures */
  const SECOND = ['emergency_name', 'emergency_relation', 'emergency_mobile', 'pickup'];
  const HOME = ['lives_with', 'staff_parent_id'];
  const filled = (rec, f) => rec[f.n] !== undefined && rec[f.n] !== null && rec[f.n] !== '' && rec[f.n] !== false;
  const shown = (entity, f, rec, open) => (f.pii && !open ? mask(rec[f.n]) : show(entity, f.n, rec));
  const block = (name, content) => (content ? h('section', { class: 'block' }, h('h3', null, name), content) : null);

  function studentSheet(s) {
    const user = g.Auth.user, Family = g.Family;
    const reveal = Sc().mayReveal('students', s);
    let full = false;

    /* boxes of the child, grouped the way the form asks for them */
    const lines = pick => S.E.students.fields.filter(f => f.type !== 'image' && !f.hidden && pick(f) && filled(s, f) && S.mayField(user, 'students', f))
      .flatMap(f => {
        const out = [[fieldLabel(f), shown('students', f, s, full && reveal)]];
        if (f.n === 'dob') { const words = g.I18N.dateWords(s.dob); if (words) out.push([t('dobWords'), words]); }
        return out;
      });
    const list = pairs => (pairs.length ? Object.assign(kv(pairs), { className: 'kv two' }) : null);
    const OTHER = ['name', 'section_id', 'adm_no', 'roll_no', 'consent', 'consent_date', 'guardian_id', 'father_id', 'mother_id', 'local_guardian_id', ...SECOND, ...HOME];

    /* father, mother and guardian side by side; a family sees only its own details */
    const parents = () => {
      const slots = Family.slots(s);
      const who = Object.keys(slots).map(slot => [slot, slots[slot]]).filter(([, p]) => Family.mayShow(p));
      const home = list(lines(f => HOME.includes(f.n)));
      if (!who.length) return home;
      const fields = S.E.guardians.fields.filter(f => f.type !== 'image' && f.n !== 'relation' && S.mayField(user, 'guardians', f) && who.some(([, p]) => filled(p, f)));
      return h('div', null, h('div', { class: 'scroll' }, h('table', { class: 'family-table' },
        h('thead', null, h('tr', null, h('th'), who.map(([slot, p]) => h('th', null, t('o_' + slot) + (p.id === s.guardian_id ? ' 📞' : ''))))),
        h('tbody', null, fields.map(f => h('tr', null, h('th', null, fieldLabel(f)),
          who.map(([, p]) => h('td', null, filled(p, f) ? shown('guardians', f, p, full && Sc().mayReveal('guardians', p)) : '—'))))))), home);
    };

    /* the papers asked for at admission: which are in */
    const papers = () => {
      if (!Sc().can('documents', 'r') || S.withheld(user, 'documents')) return null;
      const have = new Set(DB.where('documents', { student_id: s.id }).map(d => d.kind));
      const kinds = Family.PAPERS.student.filter(k => k !== 'other' || have.has(k));
      return h('ul', { class: 'checks' }, kinds.map(k => h('li', null, (have.has(k) ? '☑ ' : '☐ ') + t('o_' + k))));
    };

    const brothers = () => {
      const mine = Family.siblings(s).filter(x => Sc().scoped('students', [x]).length);
      return mine.length ? h('p', null, mine.map(x => x.name + ' (' + M().sectionName(x.section_id) + ')').join(', ')) : null;
    };

    const body = () => h('div', { class: 'admission' },
      h('div', { class: 'admhead' }, avatar(s, '🧒'), h('div', null, h('b', null, s.name),
        h('p', null, [t('class') + ' ' + M().sectionName(s.section_id), s.roll_no ? t('rollNo') + ' ' + s.roll_no : '', t('admNo') + ' ' + s.adm_no].filter(Boolean).join(' · ')))),
      block(t('childDetails'), list(lines(f => !f.part && !OTHER.includes(f.n)))),
      block(t('moreDetails'), list(lines(f => f.part === 'moreDetails'))),
      block(t('healthPart'), list(lines(f => f.part === 'healthPart'))),
      block(t('prevSchoolPart'), list(lines(f => f.part === 'prevSchoolPart'))),
      block(t('parents'), parents()),
      block(t('secondContact'), list(lines(f => SECOND.includes(f.n)))),
      block(t('siblings'), brothers()),
      block(t('documents'), papers()),
      block(t('declaration'), h('div', null, h('p', null, t('declareText')),
        h('p', null, (s.consent ? '☑ ' : '☐ ') + t('parentConsent') + (s.consent_date ? ' · ' + g.I18N.date(s.consent_date) : '')),
        h('p', null, t('date') + ': ' + g.I18N.date(U.today())),
        h('div', { class: 'sign three' }, [t('parentSign'), t('classTeacher'), t('principal')].map(x => h('span', null, x + ' ______________'))))));

    let holder = body();
    const box = h('div', null, holder);
    if (reveal) {
      box.append(btn('🙈', t('showPrivate'), e => {
        full = !full;
        const next = body();
        holder.replaceWith(next);
        holder = next;
        e.currentTarget.firstChild.textContent = full ? '🐵' : '🙈';
      }, 'soft noprint'));
    }
    sheet(t('admissionForm'), box, { sign: false });
  }

  /* ID cards are about the size of a bank card (53 x 84 mm), so they can be cut out and laminated.
     A single card can also be printed big, to fill the page. */
  function idCards(people, staff) {
    const school = DB.school();
    const session = M().currentSession();
    const one = people.length === 1;
    const state = { big: one, back: one };
    const line = (label, value) => (value ? h('div', null, h('dt', null, label), h('dd', null, value)) : null);
    const band = sub => h('div', { class: 'band' }, g.App.logo(school, 'small'), h('div', null, h('b', null, school.name), sub ? h('small', null, sub) : null));
    const front = p => h('div', { class: 'idcard idfront' },
      band(session && !staff ? session.name : ''),
      p.photo && /^data:image\//.test(p.photo) ? h('img', { class: 'photo', src: p.photo, alt: '' }) : h('span', { class: 'photo none', 'aria-hidden': 'true' }, h('b', null, staff ? '🧑‍🏫' : '🧒')),
      h('b', { class: 'who' }, p.name),
      h('span', { class: 'what' }, staff ? (p.designation_id ? show('staff', 'designation_id', p) : t('o_' + p.kind)) : t('class') + ' ' + M().sectionName(p.section_id)),
      h('dl', null, staff
        ? [line(t('empCode'), p.emp_code), line(t('mobile'), p.mobile)]
        : [line(t('admNo'), p.adm_no), line(t('rollNo'), p.roll_no), line(t('dob'), p.dob ? g.I18N.date(p.dob) : ''), line(t('blood'), p.blood)]),
      h('div', { class: 'foot' }, t(S.E[staff ? 'staff' : 'students'].one)));
    const back = p => {
      const gd = !staff && DB.get('guardians', p.guardian_id);
      return h('div', { class: 'idcard idback' }, band(''),
        h('dl', null, gd ? [line(t('parent'), gd.name), line(t('mobile'), gd.mobile)] : null,
          staff ? null : [line(t('emergencyShort'), p.emergency_mobile), line('⚕️', p.health_alert)]),
        h('p', { class: 'ret' }, t('ifFound')),
        h('p', { class: 'addr' }, h('b', null, school.name), school.address ? h('span', null, school.address + (school.pincode ? ' - ' + school.pincode : '')) : null, school.phone ? h('span', null, '☎ ' + school.phone) : null),
        h('div', { class: 'signline' }, h('i'), h('span', null, t('principal'))));
    };
    const cards = () => h('div', { class: 'idcards' + (state.big ? ' big' : '') }, people.map(p => h('div', { class: 'idpair' }, front(p), state.back ? back(p) : null)));
    let holder = cards();
    const redraw = () => { const next = cards(); holder.replaceWith(next); holder = next; };
    const choice = (id, ic, label, on, pick) => h('button', { type: 'button', class: 'pickchip' + (on() ? ' on' : ''), 'data-idopt': id, 'aria-pressed': String(on()), onclick: () => { beep('click'); pick(); redraw(); paintChoices(); } }, ic + ' ' + label);
    const choices = h('div', { class: 'chips idopts noprint' });
    const paintChoices = () => clear(choices).append(...[
      one ? choice('big', '🔎', t('idBig'), () => state.big, () => { state.big = true; }) : null,
      one ? choice('card', '💳', t('idSmall'), () => !state.big, () => { state.big = false; }) : null,
      choice('back', state.back ? '✅' : '⬜', t('idBack'), () => state.back, () => { state.back = !state.back; })
    ].filter(Boolean));
    paintChoices();
    sheet(t('idCard'), holder, { noHead: true, noTitle: true, sign: false, tools: h('div', null, choices, h('p', { class: 'note' }, '✂️ ' + t('idHint'))) });
  }

  function certificate(c) {
    const s = DB.get('students', c.student_id) || {};
    const gd = DB.get('guardians', s.guardian_id) || {};
    /* the school year the certificate was written in, and the class the child was in then */
    const session = DB.all('sessions').find(y => c.date >= y.start_date && c.date <= y.end_date) || M().currentSession();
    const section = s.id && session ? M().sectionThen(s, session.id) : s.section_id;
    /* a date of birth is also written out in words, so that no figure can be changed by hand */
    const words = s.dob ? g.I18N.dateWords(s.dob) : '';
    const dob = s.dob ? g.I18N.date(s.dob) + (words ? ' (' + words + ')' : '') : '—';
    const vars = { name: s.name || '', parent: gd.name || '', cls: M().sectionName(section), adm: s.adm_no || '', dob, school: DB.school().name, session: session ? session.name : '', reason: c.reason || '—' };
    const tc = c.kind === 'tc';
    const dues = tc && s.id ? g.Fees.ledger(s).balance : 0;
    const slots = g.Family.slots(s);
    const nameOf = slot => (g.Family.mayShow(slots[slot]) ? slots[slot].name : '');
    const own = n => (s[n] && S.mayField(g.Auth.user, 'students', S.E.students.fields.find(f => f.n === n)) ? show('students', n, s) : '');
    const details = tc ? [[t('o_father'), nameOf('father')], [t('o_mother'), nameOf('mother')], [t('nationality'), own('nationality')], [t('category'), own('category')],
      [t('birthPlace'), own('birth_place')], [t('dob'), dob], [t('join_date'), s.join_date ? g.I18N.date(s.join_date) : '—'], [t('leftDate'), g.I18N.date(c.left_date || c.date)],
      [t('conduct'), c.conduct ? t('o_' + c.conduct) : '—'], [t('balance'), money(Math.max(0, dues))], [t('reason'), c.reason || '—']]
      : c.kind === 'bonafide' ? [[t('dob'), dob]] : [];
    sheet(t('cert_' + c.kind), h('div', { class: 'cert' }, h('p', null, t('certNo') + ': ' + c.number), h('p', null, t('certText_' + c.kind, vars)),
      details.length ? kv(details) : null),
    { date: c.date });
  }

  function attendance(s, month) {
    const rows = DB.where('student_attendance', { student_id: s.id }).filter(r => r.date.startsWith(month)).sort((a, b) => a.date.localeCompare(b.date));
    const c = C.attendance(rows);
    /* the month is in the heading, so a day is "5 Sat"; two columns keep a whole month on one page */
    const day = d => Number(d.slice(8, 10)) + ' ' + g.I18N.weekdayShort(new Date(d + 'T00:00').getDay());
    const part = list => table([t('date'), t('status')], list.map(r => [day(r.date), t('o_' + r.status)]));
    const half = Math.ceil(rows.length / 2);
    sheet(t('studentAttendance') + ' · ' + g.I18N.monthName(month), [kv([[t('name'), s.name], [t('class'), M().sectionName(s.section_id)], [t('o_P'), c.present], [t('o_A'), c.absent], [t('o_L'), c.leave], [t('o_H'), c.half], [t('percent'), c.percent + '%']]),
      h('div', { class: 'twocol' }, part(rows.slice(0, half)), rows.length > 1 ? part(rows.slice(half)) : null)]);
  }

  function salarySlip(r) {
    const s = DB.get('staff', r.staff_id) || {};
    sheet(t('salarySlip') + ' · ' + g.I18N.monthName(r.month), kv([[t('name'), s.name], [t('empCode'), s.emp_code], [t('designation'), s.designation_id ? show('staff', 'designation_id', s) : ''], [t('basic'), money(r.basic)], [t('allowance'), money(r.allowance)], [t('deduction'), money(r.deduction)], [t('net'), money(r.net)], [t('paid_date'), g.I18N.date(r.paid_date)], [t('mode'), t('o_' + r.mode)]]));
  }

  function csv(entity, rows) {
    const cols = S.E[entity].fields.filter(f => !f.pii && f.type !== 'image' && !f.hidden);
    const cell = v => {
      let s = String(v ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; /* stops spreadsheet formula tricks */
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const text = [cols.map(f => cell(f.n)).join(',')].concat(rows.map(r => cols.map(f => cell(f.type === 'ref' ? title(f.ref, DB.get(f.ref, r[f.n])) : r[f.n])).join(','))).join('\r\n');
    download(entity + '-' + U.today() + '.csv', '﻿' + text, 'text/csv;charset=utf-8');
  }

  g.Print = { sheet, table, kv, download, csv, resultTable, yearTable, reportCards, receipt, statement, dues, studentSheet, idCards, certificate, attendance, salarySlip, inViewer };
})(window);
