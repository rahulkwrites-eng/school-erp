/* calc.js - fee, attendance and grade sums. The app and the WhatsApp server share this file. */
(function (g) {
  'use strict';

  /* months from `from` to `to`, counting both ends */
  function months(from, to) {
    const [y1, m1] = String(from).split('-').map(Number), [y2, m2] = String(to).split('-').map(Number);
    return Math.max(0, (y2 - y1) * 12 + (m2 - m1) + 1);
  }

  const num = v => Number(v) || 0;
  const alive = r => r.active !== false;

  /* the parents and guardian of a child, and the first contact: each person once */
  const PARENT_LINKS = ['guardian_id', 'father_id', 'mother_id', 'local_guardian_id'];
  const parentIds = s => [...new Set(PARENT_LINKS.map(k => s && s[k]).filter(Boolean))];
  const isParentOf = (s, guardianId) => !!guardianId && parentIds(s).includes(guardianId);

  /* a roll number belongs to one child in a class section (children who have left keep theirs to themselves) */
  const rollTaken = (students, rec) => !!rec.roll_no && rec.active !== false &&
    students.some(x => x.id !== rec.id && x.active !== false && x.section_id === rec.section_id && Number(x.roll_no) === Number(rec.roll_no));
  /* the number after the highest one in the section */
  const nextRoll = (students, sectionId) => students.reduce((n, x) => (x.section_id === sectionId && x.active !== false ? Math.max(n, Number(x.roll_no) || 0) : n), 0) + 1;

  /* The class a child was in that year: written down when they were moved up; otherwise the one they are in. */
  function classIn(x, session) {
    const e = (x.enrolments || []).find(r => r.student_id === x.student.id && r.session_id === session.id);
    if (!e) return x.classId;
    const sec = (x.sections || []).find(c => c.id === e.section_id);
    return sec ? sec.class_id : '';
  }

  /* The fee rates of a class in one year. A year without rates of its own keeps those of the latest
     earlier year; rates entered before years were kept apart count for every year. */
  function ratesFor(x, classId, session) {
    const mine = (x.structure || []).filter(r => r.class_id === classId && alive(r));
    const own = mine.filter(r => r.session_id === session.id);
    if (own.length) return own;
    const open = mine.filter(r => !r.session_id);
    if (open.length) return open;
    const earlier = (x.sessions || []).filter(y => y.start_date < session.start_date && mine.some(r => r.session_id === y.id))
      .sort((a, b) => b.start_date.localeCompare(a.start_date))[0];
    return earlier ? mine.filter(r => r.session_id === earlier.id) : [];
  }

  /* the day something was switched off (a student who left, a fee or a bus route that was stopped) */
  const offFrom = r => (r && r.active === false && r.disabled_on) || null;

  /* what has to be paid for one school year, by the month it falls due */
  function oneYear(x, session, today) {
    const classId = classIn(x, session);
    const joined = x.student.join_date && x.student.join_date > session.start_date ? x.student.join_date : session.start_date;
    /* no more fees after the day of a transfer certificate, or after the student was switched off */
    const tc = (x.certificates || []).find(c => c.student_id === x.student.id && c.kind === 'tc' && alive(c));
    const left = tc && (tc.left_date || tc.date);
    const upto = [today, session.end_date, left || offFrom(x.student)].filter(Boolean).sort()[0];
    /* passed out: nothing is billed in that year, nor later while they stay switched off */
    const startOf = r => ((x.sessions || []).find(y => y.id === r.session_id) || {}).start_date || '';
    const mine = (x.enrolments || []).filter(r => r.student_id === x.student.id);
    const last = mine.filter(r => startOf(r) && startOf(r) < session.start_date).sort((a, b) => startOf(b).localeCompare(startOf(a)))[0];
    const own = mine.find(r => r.session_id === session.id);
    const gone = own ? !own.section_id : !!last && !last.section_id && x.student.active === false;
    const count = until => {
      const n = gone || joined > until ? 0 : months(joined, until);
      return { m: n, monthly: n, quarterly: Math.ceil(n / 3), yearly: n ? 1 : 0, once: isNew && n ? 1 : 0 };
    };
    const isNew = !!x.student.join_date && x.student.join_date >= session.start_date;
    const times = count(upto), m = times.m;
    /* a fee or a route that was stopped is counted only up to that day */
    const timesFor = r => { const off = offFrom(r); return off && off < upto ? count(off) : times; };
    const lines = [];
    for (const s of ratesFor(x, classId, session)) {
      const head = (x.heads || []).find(h => h.id === s.fee_head_id);
      if (!head) continue;
      const n = timesFor(head)[head.freq] || 0;
      if (n) lines.push({ head: head.name, freq: head.freq, amount: num(s.amount), times: n, total: num(s.amount) * n });
    }
    const rides = x.route && num(x.route.fee) ? timesFor(x.route).m : 0;
    if (rides) lines.push({ head: 'Transport Fee', freq: 'monthly', amount: num(x.route.fee), times: rides, total: num(x.route.fee) * rides });
    const inSession = d => d >= session.start_date && d <= session.end_date;
    const receipts = (x.payments || []).filter(p => p.student_id === x.student.id && !p.cancelled && inSession(p.date));
    const paid = receipts.reduce((n, p) => n + num(p.amount), 0);
    const concession = (x.concessions || []).filter(c => c.student_id === x.student.id && alive(c) && (!c.session_id || c.session_id === session.id))
      .reduce((n, c) => n + num(c.amount), 0);

    /* late fee: once for every month that was not paid up by its due day */
    const school = x.school || {};
    const day = num(school.fee_due_day), fine = num(school.late_fee);
    let late = 0;
    if (fine && day && m) {
      const first = joined.slice(0, 7);
      const [y0, m0] = first.split('-').map(Number);
      for (let i = 0; i < m; i++) {
        const when = new Date(Date.UTC(y0, m0 - 1 + i, day)).toISOString().slice(0, 10);
        if (when >= today || when < joined || (school.late_fee_from && when.slice(0, 7) < school.late_fee_from)) continue;
        const owed = lines.reduce((n, l) => n + l.amount * Math.min(l.times, l.freq === 'monthly' ? i + 1 : l.freq === 'quarterly' ? Math.ceil((i + 1) / 3) : 1), 0) - concession;
        const given = receipts.filter(p => p.date <= when).reduce((n, p) => n + num(p.amount), 0);
        if (given < owed) late++;
      }
      if (late) lines.push({ head: 'Late Fee', freq: 'once', amount: fine, times: late, total: fine * late });
    }
    const due = lines.reduce((n, l) => n + l.total, 0);
    return { lines, due, paid, concession, late, tc: left, receipts };
  }

  /* What a student owes up to today: this year, and what is left over from earlier years. */
  function ledger(x) {
    const today = x.today;
    const year = new Date(today + 'T00:00').getFullYear() - (today.slice(5, 7) < '04' ? 1 : 0);
    const session = x.session || { start_date: year + '-04-01', end_date: (year + 1) + '-03-31' };
    const now = oneYear(x, session, today);
    /* earlier years count only when the child's class of that year was written down (by moving them up) */
    let carried = num(x.student.opening_due);
    for (const y of x.sessions || []) {
      if (!y.start_date || y.start_date >= session.start_date) continue;
      if (!(x.enrolments || []).some(r => r.student_id === x.student.id && r.session_id === y.id)) continue;
      const past = oneYear(x, y, today);
      carried += past.due - past.concession - past.paid;
    }
    const balance = carried + now.due - now.concession - now.paid;
    /* money received now clears the oldest dues first */
    const previous = carried > 0 ? Math.max(0, carried - now.paid) : carried;
    return { lines: now.lines, due: now.due, paid: now.paid, concession: now.concession, tc: now.tc, late: now.late,
      carried, previous, thisYear: balance - previous, balance,
      receipts: now.receipts.slice().sort((a, b) => b.date.localeCompare(a.date)) };
  }

  /* May this teacher mark this section (and, for marks, this subject)? Class teacher of it, or takes a period
     there. A school that has given no one a class or a period yet does not limit its teachers. */
  function teaches(x) {
    const sections = (x.sections || []).filter(alive), slots = (x.timetable || []).filter(alive);
    if (!sections.some(c => c.teacher_id) && !slots.some(s => s.teacher_id)) return true;
    if (!x.staffId) return false;
    /* a switched-off class still has its teacher while children are in it */
    const sec = (x.sections || []).find(c => c.id === x.sectionId);
    return !!sec && (sec.teacher_id === x.staffId || slots.some(s => s.section_id === sec.id && s.teacher_id === x.staffId && (!x.subjectId || s.subject_id === x.subjectId)));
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
    /* an absent child has no score: it counts as none */
    const got = marks.reduce((n, m) => n + num(m.score), 0);
    const max = marks.reduce((n, m) => n + Number(m.max_marks), 0);
    const percent = max ? Math.round(got * 1000 / max) / 10 : 0;
    const g1 = marks.length ? grade(percent, grades) : null;
    return { got, max, percent, grade: g1 ? g1.name : '—', remark: g1 ? g1.remark || '' : '' };
  }

  /* A family's request: what it touches, so that a list can name it without opening it, and whether
     it holds private details (the database works out the same two things). */
  function requestMarks(kind, data) {
    const table = g.SCHEMA.E[kind === 'parent' || kind === 'newparent' ? 'guardians' : 'students'];
    if (kind === 'document' || kind === 'removedoc') return { fields: 'document:' + (data.kind || 'other'), private: true };
    const keys = Object.keys(data).filter(k => k !== 'slot').sort();
    const fields = (data.slot ? ['slot:' + data.slot] : []).concat(keys);
    return { fields: fields.join(','), private: keys.some(k => (table.fields.find(f => f.n === k) || {}).pii) };
  }

  g.Calc = { months, ratesFor, ledger, teaches, attendance, grade, result, PARENT_LINKS, parentIds, isParentOf, rollTaken, nextRoll, requestMarks };
})(typeof globalThis !== 'undefined' ? globalThis : this);
