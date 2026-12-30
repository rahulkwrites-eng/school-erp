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
      h('p', null, [s.board ? (s.board === 'State' || s.board === 'other' ? t('o_' + s.board) : s.board) : '', s.udise ? 'UDISE ' + s.udise : '', s.affiliation ? t('affiliation') + ' ' + s.affiliation : ''].filter(Boolean).join(' · '))));
  }

  const SHEET_CSS = 'body{font:14px/1.45 system-ui,"Noto Sans",sans-serif;color:#1b1c2e;margin:16px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #889;padding:5px 8px;text-align:start}' +
    '.letterhead{display:flex;gap:12px;align-items:center;border-bottom:3px solid #3d3b8e;padding-bottom:8px;margin-bottom:12px}.letterhead h2{margin:0}.letterhead p{margin:0;font-size:12px}.logo{width:54px;height:54px}' +
    'h1{font-size:18px;text-align:center}.kv div{display:flex;gap:8px;border-bottom:1px dotted #aab;padding:3px 0}.kv dt{font-weight:700;min-width:150px}.kv dd{margin:0}.sign{display:flex;justify-content:space-between;margin-top:32px}' +
    '.page + .page{break-before:page}.sign{break-inside:avoid;break-before:avoid}tbody.keep{break-inside:avoid}tr.signrow td{border:0;padding:0}.twocol{display:flex;gap:10px;align-items:flex-start}.twocol table{flex:1}.twocol td:first-child{white-space:nowrap}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}.idcards{display:flex;flex-wrap:wrap;gap:12px;justify-content:center}.idpair{display:flex;gap:8px;break-inside:avoid}.idcard{display:flex;flex-direction:column;align-items:center;width:18.9em;height:29.8em;font-size:8pt;border:.2em solid #3d3b8e;border-radius:1.1em;overflow:hidden;text-align:center}.idcard .band{display:flex;gap:.5em;align-items:center;justify-content:center;width:100%;background:#3d3b8e;color:#fff;padding:.6em}.idcard .band .logo{width:2.6em;height:2.6em}.idcard .band b,.idcard .band small{display:block}.idcard .photo{display:grid;place-items:center;width:7.6em;height:9em;margin:.7em auto;border-radius:.8em;object-fit:cover;object-position:50% 20%;font-size:1em}.idcard dl{width:100%;padding:0 1em;margin:.4em 0}.idcard dl div{display:flex;justify-content:space-between;gap:.5em}.idcard dt{color:#555}.idcard dd{margin:0;font-weight:700}.idcard .foot{margin-top:auto;width:100%;background:#eef0fb;padding:.4em}.cert{font-size:16px;line-height:2;text-align:justify}.avatar img{width:80px}';

  const signLine = () => h('div', { class: 'sign' }, h('span', null, t('date') + ': ' + g.I18N.date(U.today())), h('span', null, t('signature') + ' _______________'));

  /* a signature must never go to the next page on its own: when a table ends just above it (with at most
     a few short lines under the table), the last two rows, those lines and the signature stay together */
  function keepSign(box) {
    const sign = box.lastElementChild;
    if (!sign || !sign.classList.contains('sign')) return;
    const tail = [sign];
    let el = sign.previousElementSibling;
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
      opt.sign === false ? null : signLine());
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

  function resultTable(student, examId, yearId) {
    const marks = DB.where('marks', { student_id: student.id, exam_type_id: examId, session_id: yearId || (DB.year() || {}).id });
    const r = C.result(marks, DB.all('grades'));
    return h('div', null,
      h('div', { class: 'scroll' }, table([t('subject'), t('score'), t('max_marks'), t('grade')], marks.map(m => [tv((DB.get('subjects', m.subject_id) || {}).name), m.score, m.max_marks, C.result([m], DB.all('grades')).grade]))),
      h('p', { class: 'resultline' }, h('b', null, t('total') + ': ' + r.got + ' / ' + r.max), ' · ', h('b', null, t('percent') + ': ' + r.percent + '%'), ' · ', h('b', null, t('grade') + ': ' + r.grade), r.remark ? ' · ' + tv(r.remark) : ''));
  }

  /* the class and attendance shown are those of the year of the exam */
  function reportCards(students, examId, yearId) {
    const exam = DB.get('exam_types', examId);
    const session = (yearId && DB.get('sessions', yearId)) || M().currentSession();
    const pages = students.map(s => {
      const sat = session ? DB.where('student_attendance', { student_id: s.id }).filter(r => r.date >= session.start_date && r.date <= session.end_date) : [];
      const att = C.attendance(sat);
      const old = session && DB.where('marks', { student_id: s.id, session_id: session.id }).find(m => m.section_id);
      /* every report card carries its own heading and signature line, so nothing is left alone on the next page */
      return h('section', { class: 'page' }, letterhead(),
        h('h1', null, t('reportCard') + ' · ' + tv(exam ? exam.name : '') + (session ? ' · ' + session.name : '')),
        kv([[t('name'), s.name], [t('class'), M().sectionName(old ? old.section_id : s.section_id)], [t('rollNo'), s.roll_no], [t('admNo'), s.adm_no], [t('parent'), title('guardians', DB.get('guardians', s.guardian_id))], [t('studentAttendance'), att.total ? att.percent + '%' : '']]),
        resultTable(s, examId, session && session.id), signLine());
    });
    sheet(t('reportCard'), pages, { noHead: true, noTitle: true, sign: false });
  }

  function receipt(p) {
    const s = DB.get('students', p.student_id);
    sheet(t('feeReceipt') + ' ' + p.receipt_no, [kv([[t('receiptNo'), p.receipt_no], [t('date'), g.I18N.date(p.date)], [t('name'), s && s.name], [t('class'), s && M().sectionName(s.section_id)], [t('admNo'), s && s.adm_no],
      [t('amount'), money(p.amount)], [t('mode'), t('o_' + p.mode)], [t('feeHead'), p.fee_head_id ? title('fee_heads', DB.get('fee_heads', p.fee_head_id)) : ''], [t('note'), p.note], [t('balance'), s ? money(g.Fees.ledger(s).balance) : '']]),
    p.cancelled ? h('h2', { class: 'stamp' }, '❌ ' + t('cancelled')) : null]);
  }

  function statement(s) {
    const l = g.Fees.ledger(s);
    sheet(t('feeStatement'), [kv([[t('name'), s.name], [t('class'), M().sectionName(s.section_id)], [t('admNo'), s.adm_no]]),
      table([t('feeHead'), t('amount'), t('total')], l.lines.map(x => [tv(x.head), money(x.amount) + ' × ' + x.times, money(x.total)])),
      kv([[t('totalDue'), money(l.due)], [t('concession'), money(l.concession)], [t('paid'), money(l.paid)], [t('balance'), money(l.balance)]]),
      l.receipts.length ? table([t('receiptNo'), t('date'), t('mode'), t('amount')], l.receipts.map(p => [p.receipt_no, g.I18N.date(p.date), t('o_' + p.mode), money(p.amount)])) : null]);
  }

  function dues() {
    const rows = DB.live('students').map(s => ({ s, l: g.Fees.ledger(s) })).filter(x => x.l.balance > 0).sort((a, b) => b.l.balance - a.l.balance);
    sheet(t('dueList'), table(['#', t('name'), t('class'), t('parent'), t('mobile'), t('balance')], rows.map((x, i) => {
      const gd = DB.get('guardians', x.s.guardian_id) || {};
      return [i + 1, x.s.name, M().sectionName(x.s.section_id), gd.name || '', gd.mobile || '', money(x.l.balance)];
    })));
  }

  function studentSheet(s) {
    const gd = DB.get('guardians', s.guardian_id);
    let full = false;
    const holder = () => {
      const lines = [];
      for (const f of S.E.students.fields) {
        if (f.type === 'image' || !s[f.n]) continue;
        lines.push([fieldLabel(f), f.pii && !full ? mask(s[f.n]) : show('students', f.n, s)]);
      }
      if (gd) lines.push([t('parent') + ' ' + t('mobile'), gd.mobile]);
      return kv(lines);
    };
    const box = h('div', null, h('div', { class: 'center' }, avatar(s, '🧒')), holder());
    if (Sc().mayReveal('students', s)) {
      const toggle = btn('🙈', t('showPrivate'), e => {
        full = !full;
        const paper = e.currentTarget.closest('.paper');
        paper.querySelector('.kv').replaceWith(holder());
        e.currentTarget.firstChild.textContent = full ? '🐵' : '🙈';
      }, 'soft noprint');
      box.append(toggle);
    }
    sheet(t('studentDetails'), box);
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
    const front = p => h('div', { class: 'idcard front' },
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
      return h('div', { class: 'idcard back' }, band(''),
        h('dl', null, gd ? [line(t('parent'), gd.name), line(t('mobile'), gd.mobile)] : null),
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
    const session = M().currentSession();
    const vars = { name: s.name || '', parent: gd.name || '', cls: M().sectionName(s.section_id), adm: s.adm_no || '', dob: s.dob ? g.I18N.date(s.dob) : '—', school: DB.school().name, session: session ? session.name : '', reason: c.reason || '—' };
    const dues1 = g.Fees.ledger(s.id ? s : { id: '', section_id: '' }).balance;
    sheet(t('cert_' + c.kind), h('div', { class: 'cert' }, h('p', null, t('certNo') + ': ' + c.number), h('p', null, t('certText_' + c.kind, vars)),
      c.kind === 'tc' ? kv([[t('dob'), vars.dob], [t('balance'), money(Math.max(0, dues1))], [t('reason'), c.reason]]) : null));
  }

  function attendance(s, month) {
    const rows = DB.where('student_attendance', { student_id: s.id }).filter(r => r.date.startsWith(month)).sort((a, b) => a.date.localeCompare(b.date));
    const c = C.attendance(rows);
    /* the month is in the heading, so a day is "5 Sat"; two columns keep a whole month on one page */
    const day = d => Number(d.slice(8, 10)) + ' ' + g.I18N.weekdayShort(new Date(d + 'T00:00').getDay());
    const part = list => table([t('date'), t('status')], list.map(r => [day(r.date), t('o_' + r.status)]));
    const half = Math.ceil(rows.length / 2);
    sheet(t('studentAttendance') + ' · ' + g.I18N.monthName(month), [kv([[t('name'), s.name], [t('class'), M().sectionName(s.section_id)], [t('o_P'), c.present], [t('o_A'), c.absent], [t('o_L'), c.leave], [t('percent'), c.percent + '%']]),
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

  g.Print = { sheet, table, kv, download, csv, resultTable, reportCards, receipt, statement, dues, studentSheet, idCards, certificate, attendance, salarySlip, inViewer };
})(window);
