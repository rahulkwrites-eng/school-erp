/* calc.js - fee, attendance and grade sums. The app and the WhatsApp server share this file. */
(function (g) {
  'use strict';

  /* months from `from` to `to`, counting both ends */
  function months(from, to) {
    const [y1, m1] = String(from).split('-').map(Number), [y2, m2] = String(to).split('-').map(Number);
    return Math.max(0, (y2 - y1) * 12 + (m2 - m1) + 1);
  }

  /* What a student owes up to today. */
  function ledger(x) {
    const today = x.today;
    const year = new Date(today + 'T00:00').getFullYear() - (today.slice(5, 7) < '04' ? 1 : 0);
    const session = x.session || { start_date: year + '-04-01', end_date: (year + 1) + '-03-31' };
    const joined = x.student.join_date && x.student.join_date > session.start_date ? x.student.join_date : session.start_date;
    /* no more fees after the day of a transfer certificate */
    const tc = (x.certificates || []).find(c => c.student_id === x.student.id && c.kind === 'tc' && c.active !== false);
    const upto = [today, session.end_date, tc && tc.date].filter(Boolean).sort()[0];
    const m = joined > upto ? 0 : months(joined, upto);
    const isNew = !!x.student.join_date && x.student.join_date >= session.start_date;
    const times = { monthly: m, quarterly: Math.ceil(m / 3), yearly: m ? 1 : 0, once: isNew && m ? 1 : 0 };
    const lines = [];
    for (const s of x.structure || []) {
      if (s.class_id !== x.classId || s.active === false) continue;
      const head = (x.heads || []).find(h => h.id === s.fee_head_id);
      if (!head) continue;
      const n = times[head.freq] || 0;
      if (n) lines.push({ head: head.name, amount: Number(s.amount), times: n, total: Number(s.amount) * n });
    }
    if (x.route && Number(x.route.fee) && m) lines.push({ head: 'Transport Fee', amount: Number(x.route.fee), times: m, total: Number(x.route.fee) * m });
    const sum = list => list.reduce((n, r) => n + Number(r.amount || 0), 0);
    const due = lines.reduce((n, l) => n + l.total, 0);
    const inSession = d => d >= session.start_date && d <= session.end_date;
    const receipts = (x.payments || []).filter(p => p.student_id === x.student.id && !p.cancelled && inSession(p.date));
    const paid = sum(receipts);
    const concession = sum((x.concessions || []).filter(c => c.student_id === x.student.id && c.active !== false));
    return { lines, due, paid, concession, tc: tc && tc.date, balance: due - concession - paid, receipts: receipts.slice().sort((a, b) => b.date.localeCompare(a.date)) };
  }

  function attendance(rows) {
    const c = { P: 0, A: 0, L: 0, H: 0 };
    for (const r of rows) if (c[r.status] !== undefined) c[r.status]++;
    const total = c.P + c.A + c.L + c.H;
    return { present: c.P, absent: c.A, leave: c.L, half: c.H, total, percent: total ? Math.round((c.P + c.H / 2) * 100 / total) : 0 };
  }

  function grade(percent, grades) {
    const list = (grades || []).filter(x => x.active !== false).slice().sort((a, b) => b.min_pct - a.min_pct);
    return list.find(x => percent >= x.min_pct) || null;
  }

  /* marks of one student for one exam -> totals */
  function result(marks, grades) {
    const got = marks.reduce((n, m) => n + Number(m.score), 0);
    const max = marks.reduce((n, m) => n + Number(m.max_marks), 0);
    const percent = max ? Math.round(got * 1000 / max) / 10 : 0;
    const g1 = marks.length ? grade(percent, grades) : null;
    return { got, max, percent, grade: g1 ? g1.name : '—', remark: g1 ? g1.remark || '' : '' };
  }

  g.Calc = { months, ledger, attendance, grade, result };
})(typeof globalThis !== 'undefined' ? globalThis : this);
