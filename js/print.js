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
    'h1{font-size:18px;text-align:center}.kv div{display:flex;gap:8px;border-bottom:1px dotted #aab;padding:3px 0}.kv dt{font-weight:700;min-width:150px}.kv dd{margin:0}.page{page-break-after:always}.sign{display:flex;justify-content:space-between;margin-top:48px}' +
    '.idcards{display:flex;flex-wrap:wrap;gap:12px}.idcard{width:250px;border:2px solid #3d3b8e;border-radius:12px;overflow:hidden;text-align:center;break-inside:avoid}.idcard .band{background:#3d3b8e;color:#fff;padding:6px}.idcard img.photo,.idcard .avatar{width:80px;height:80px;border-radius:50%;margin:8px auto;display:block;font-size:56px;object-fit:cover}.cert{font-size:16px;line-height:2;text-align:justify}.avatar img{width:80px}';

  /* body: element or array of elements; each call shows a white "paper" preview */
  function sheet(name, body, opt) {
    opt = opt || {};
    const paper = h('div', { class: 'paper' }, opt.noHead ? null : letterhead(), opt.noTitle ? null : h('h1', null, name), body,
      opt.sign === false ? null : h('div', { class: 'sign' }, h('span', null, t('date') + ': ' + g.I18N.date(U.today())), h('span', null, t('signature') + ' _______________')));
    const printNow = () => {
      beep('click');
      if (inViewer) {
        const html = '<!doctype html><meta charset="utf-8"><title>' + name.replace(/[<>&]/g, '') + '</title><style>' + SHEET_CSS + '</style>' + paper.innerHTML + '<script>onload=function(){print()}<\/script>';
        return download(name.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 40) + '.html', html, 'text/html');
      }
      let area = document.getElementById('printArea');
      if (!area) { area = h('div', { id: 'printArea' }); document.body.append(area); }
      clear(area).append(paper.cloneNode(true));
      setTimeout(() => g.print(), 60);
    };
    modal({ title: null, wide: true, body: h('div', null, inViewer ? h('p', { class: 'note' }, '🖨️ ' + t('printViewer')) : null, paper), actions: [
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
      return h('section', { class: 'page' }, students.length > 1 ? letterhead() : null,
        h('h1', null, t('reportCard') + ' · ' + tv(exam ? exam.name : '') + (session ? ' · ' + session.name : '')),
        kv([[t('name'), s.name], [t('class'), M().sectionName(old ? old.section_id : s.section_id)], [t('rollNo'), s.roll_no], [t('admNo'), s.adm_no], [t('parent'), title('guardians', DB.get('guardians', s.guardian_id))], [t('studentAttendance'), att.total ? att.percent + '%' : '']]),
        resultTable(s, examId, session && session.id));
    });
    sheet(t('reportCard'), pages, students.length > 1 ? { noHead: true, noTitle: true } : { noTitle: true });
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

  function idCards(people, staff) {
    const school = DB.school();
    const session = M().currentSession();
    sheet(t('idCard'), h('div', { class: 'idcards' }, people.map(p => {
      const gd = !staff && DB.get('guardians', p.guardian_id);
      return h('div', { class: 'idcard' }, h('div', { class: 'band' }, h('b', null, school.name), h('div', null, session && !staff ? session.name : t('staffAll'))),
        p.photo ? h('img', { class: 'photo', src: p.photo, alt: '' }) : h('span', { class: 'avatar' }, staff ? '🧑‍🏫' : '🧒'),
        h('p', null, h('b', null, p.name)),
        h('p', null, staff ? p.emp_code + ' · ' + (p.designation_id ? show('staff', 'designation_id', p) : t('o_' + p.kind)) : t('class') + ' ' + M().sectionName(p.section_id) + ' · ' + t('admNo') + ' ' + p.adm_no),
        h('p', null, (staff ? '☎ ' + p.mobile : (gd ? '☎ ' + gd.mobile : '')) + (p.blood ? ' · 🩸 ' + p.blood : '')));
    })), { noHead: true, noTitle: true, sign: false });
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
    sheet(t('studentAttendance') + ' · ' + g.I18N.monthName(month), [kv([[t('name'), s.name], [t('class'), M().sectionName(s.section_id)], [t('o_P'), c.present], [t('o_A'), c.absent], [t('o_L'), c.leave], [t('percent'), c.percent + '%']]),
      table([t('date'), t('status')], rows.map(r => [g.I18N.date(r.date), t('o_' + r.status)]))]);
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
