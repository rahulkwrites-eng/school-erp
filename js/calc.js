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
  /* the next admission number: one more than the highest number written in figures (the first is 101) */
  const nextAdm = students => String(students.reduce((n, x) => Math.max(n, Number(x.adm_no) || 0), 100) + 1);
  /* a board roll number belongs to one child among those on the rolls */
  const boardRollTaken = (students, rec) => !!rec.board_roll_no && rec.active !== false &&
    students.some(x => x.id !== rec.id && x.active !== false && String(x.board_roll_no || '').toLowerCase() === String(rec.board_roll_no).toLowerCase());
  /* the section of a class with the fewest children; `sections` come in the order they are listed */
  const roomiest = (sections, students) => {
    const count = id => students.reduce((n, x) => (x.section_id === id && x.active !== false ? n + 1 : n), 0);
    return sections.reduce((best, s) => (!best || count(s.id) < count(best.id) ? s : best), null);
  };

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

  const yes = v => v === true || v === 'true';
  const ym = d => String(d || '').slice(0, 7);
  const addMonths = (month, n) => { const [y, m] = month.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };

  /* money that counts: not cancelled, and not still waiting (or turned down) at the bank */
  const counted = p => !p.cancelled && (!p.status || p.status === 'confirmed');
  const waiting = p => !p.cancelled && p.status === 'pending';

  /* the parts of a receipt: which heads, other charges, bus fee and late fine it paid */
  const itemsOf = p => (p.items && typeof p.items === 'object' ? p.items : {});
  const itemHeads = p => Object.entries(itemsOf(p).h || {});
  const itemOthers = p => (Array.isArray(itemsOf(p).o) ? itemsOf(p).o : []);

  /* the month in which a yearly or one-time fee falls due in this school year */
  function dueMonthOf(head, session) {
    const m = num(head.due_month);
    const start = ym(session.start_date);
    if (!m) return start;
    const [y, first] = start.split('-').map(Number);
    return (m >= first ? y : y + 1) + '-' + String(m).padStart(2, '0');
  }

  /* 1 to 8 and the classes before 1: where the Right to Education Act pays the school fee of a quota child */
  function rteClass(name) {
    const words = String(name || '').toLowerCase();
    const n = classNumber(words);
    return n ? n <= 8 : ageBand(words, 2025) ? true : false;
  }

  /* what has to be paid for one school year, by the month it falls due */
  function oneYear(x, session, today, carried) {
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
    const isNew = !!x.student.join_date && x.student.join_date >= session.start_date;
    const admission = x.student.fee_as && x.student.fee_as_session === session.id ? x.student.fee_as : isNew ? 'newadm' : 'oldadm';
    /* the months that have begun, from the month of joining */
    const monthsUpto = until => (gone || joined > until ? [] : Array.from({ length: months(joined, until) }, (_, i) => addMonths(ym(joined), i)));
    const all = monthsUpto(upto);
    /* a fee or a route that was stopped is counted only up to that day */
    const monthsFor = r => { const off = offFrom(r); return off && off < upto ? monthsUpto(off) : all; };

    const heads = x.heads || [];
    const rates = new Map(ratesFor(x, classId, session).map(r => [r.fee_head_id, r]));
    const extras = (x.extras || []).filter(r => r.student_id === x.student.id && alive(r) &&
      r.from_month <= ym(session.end_date) && (!r.to_month || r.to_month >= ym(session.start_date)));
    const covers = (r, month) => r.from_month <= month && (!r.to_month || r.to_month >= month);

    const lines = [];
    const byKey = new Map();
    const bill = (key, base, amount, month) => {
      const k = key + '|' + amount;
      let l = byKey.get(k);
      if (!l) { l = Object.assign({ amount, times: 0, total: 0, months: [], conc: 0 }, base); byKey.set(k, l); lines.push(l); }
      l.times++; l.total += amount; l.months.push(month);
    };

    const ids = [...new Set([...rates.keys(), ...extras.filter(r => !r.stop).map(r => r.fee_head_id)])];
    for (const id of ids) {
      const head = heads.find(h => h.id === id);
      if (!head) continue;
      const rate = rates.get(id);
      const take = extras.filter(r => r.fee_head_id === id && !r.stop), stop = extras.filter(r => r.fee_head_id === id && r.stop);
      const chosen = head.applies === 'chosen' || !rate;
      /* rates made before "new or old" existed bill a one-time fee to new admissions only */
      const forMe = !rate || rate.applies_to === admission || rate.applies_to === 'anyadm' || (!rate.applies_to && (head.freq !== 'once' || admission === 'newadm'));
      if (!forMe && !take.length) continue;
      const here = monthsFor(head);
      if (!here.length) continue;
      const priced = r => (num(r && r.amount) || num(rate && rate.amount));
      const base = { head: head.name, headId: id, freq: head.freq, kind: 'fee' };
      if (head.freq === 'yearly' || head.freq === 'once') {
        const due = dueMonthOf(head, session);
        if (chosen) {
          /* billed once, in the month it is added or falls due, whichever comes later */
          const row = take.find(r => { const m = [due, ym(joined), r.from_month].sort().pop(); return here.includes(m) && covers(r, m); });
          if (row) bill(id, base, priced(row), [due, ym(joined), row.from_month].sort().pop());
        } else {
          const m = [due, ym(joined)].sort().pop();
          if (here.includes(m) && !stop.some(r => covers(r, m))) bill(id, base, priced(take.find(r => covers(r, m))), m);
        }
        continue;
      }
      const step = head.freq === 'quarterly' ? 3 : 1;
      for (let i = 0; i < here.length; i += step) {
        const month = here[i], row = take.find(r => covers(r, month));
        if (chosen ? !row : stop.some(r => covers(r, month))) continue;
        bill(id, base, priced(row), month);
      }
    }
    const route = x.route && num(x.route.fee) ? x.route : null;
    if (route) for (const month of monthsFor(route)) bill('bus', { head: 'Transport Fee', freq: 'monthly', kind: 'bus' }, num(route.fee), month);

    const inSession = d => d >= session.start_date && d <= session.end_date;
    /* library fines (late, damaged or lost book), less what was forgiven. One written in a year that is not
       worked out here (no class noted for the child then) is carried in the running year. */
    for (const i of x.issues || []) {
      if (i.student_id !== x.student.id || !alive(i)) continue;
      const owed = Math.round((num(i.fine) - num(i.waived)) * 100) / 100, date = i.return_date || i.issue_date;
      if (!(owed > 0) || !date || date > today) continue;
      if (x.claimed ? x.claimed.has(i.id) || date > session.end_date : !inSession(date)) continue;
      lines.push({ head: 'Library Fine', freq: 'once', kind: 'lib', issue: i.id, amount: owed, times: 1, total: owed, months: [ym(date)], conc: 0 });
    }
    const mineToo = p => p.student_id === x.student.id && !p.cancelled && inSession(p.date);
    const receipts = (x.payments || []).filter(mineToo);
    const money = receipts.filter(counted);
    /* a charge written straight on a receipt ("other fee") is owed and paid at once */
    for (const p of money) for (const [name, amount] of itemOthers(p)) lines.push({ head: String(name), freq: 'once', kind: 'other', amount: num(amount), times: 1, total: num(amount), months: [ym(p.date)], conc: 0, receipt: p.id });

    /* concessions, only on school fees: never on the bus or on a late fine */
    const fees = lines.filter(l => l.kind === 'fee');
    const headOf = l => heads.find(h => h.id === l.headId) || {};
    const rte = yes(x.student.rte) && rteClass(x.className);
    const given = (x.concessions || []).filter(c => c.student_id === x.student.id && alive(c) && (!c.status || c.status === 'approved') && (!c.session_id || c.session_id === session.id));
    for (const c of given) {
      const wanted = String(c.heads || '').split(',').filter(Boolean);
      const eligible = fees.filter(l => !yes(headOf(l).no_concession) && (!wanted.length || wanted.includes(l.headId)) && !(rte && headOf(l).applies !== 'chosen'));
      const count = l => l.months.filter(m => !c.from_month || m >= c.from_month).length;
      const base = eligible.reduce((n, l) => n + l.amount * count(l), 0);
      if (!base) continue;
      let flat = Math.min(base, num(c.amount));
      for (const l of eligible) {
        const part = l.amount * count(l);
        let cut = 0;
        if (num(c.pct)) cut = part * num(c.pct) / 100;
        else if (c.per === 'each') cut = Math.min(part, num(c.amount) * count(l));
        else cut = flat * part / base;
        l.conc += cut;
      }
    }
    /* all concessions together stop at the school's limit of the school fees */
    const cap = num((x.school || {}).concession_cap) || 50;
    const feeTotal = fees.reduce((n, l) => n + l.total, 0);
    const limit = feeTotal * cap / 100;
    const asked = fees.reduce((n, l) => n + Math.min(l.conc, l.total), 0);
    for (const l of fees) l.conc = Math.min(l.conc, l.total) * (asked > limit ? limit / asked : 1);
    if (rte) for (const l of fees) if (headOf(l).applies !== 'chosen') l.conc = l.total;
    let concession = 0;
    for (const l of fees) { l.conc = Math.round(l.conc * 100) / 100; concession += l.conc; }
    concession = Math.round(concession);

    /* late fee: once for every month that was not paid up by its due day */
    const school = x.school || {};
    const day = num(school.fee_due_day), fine = num(school.late_fee);
    let late = 0;
    if (fine && day && all.length) {
      const owing = lines.filter(l => l.kind !== 'other' && l.kind !== 'lib');
      for (let i = 0; i < all.length; i++) {
        const when = all[i] + '-' + String(day).padStart(2, '0');
        if (when >= today || when < joined || (school.late_fee_from && all[i] < school.late_fee_from)) continue;
        const owed = owing.reduce((n, l) => { const due = l.months.filter(m => m <= all[i]).length; return n + l.amount * due - (l.times ? l.conc * due / l.times : 0); }, 0);
        /* money sent on time counts even while the office has not seen it in the bank yet */
        /* what was paid for library fines does not count towards the school fees */
        const paidBy = receipts.filter(p => (counted(p) || waiting(p)) && p.date <= when).reduce((n, p) => n + num(p.amount) - num(itemsOf(p).b), 0);
        if (paidBy < owed - 0.5) late++;
      }
      if (late) lines.push({ head: 'Late Fee', freq: 'once', kind: 'late', amount: fine, times: late, total: fine * late, months: [], conc: 0 });
    }

    /* money given back: a refunded fee is no longer owed, and what went out is no longer paid */
    const back = (x.refunds || []).filter(r => r.student_id === x.student.id && r.status === 'approved' && alive(r) && inSession(r.date));
    let returnedFees = 0, returned = 0;
    for (const r of back) {
      returned += num(r.amount);
      for (const [id, amount] of Object.entries((r.items && r.items.h) || {})) {
        returnedFees += num(amount);
        const head = heads.find(h => h.id === id) || {};
        lines.push({ head: head.name || '', headId: id, freq: 'once', kind: 'refund', amount: -num(amount), times: 1, total: -num(amount), months: [ym(r.date)], conc: 0 });
      }
    }

    /* what each line still owes: receipts pay their own lines first, the rest pays the oldest */
    for (const l of lines) l.paid = 0;
    const owed = l => l.total - l.conc - l.paid;
    const pay = (list, amount) => { for (const l of list) { if (amount <= 0) break; const take = Math.max(0, Math.min(amount, owed(l))); l.paid += take; amount -= take; } return amount; };
    let loose = 0;
    for (const p of money.slice().sort((a, b) => a.date.localeCompare(b.date))) {
      const it = itemsOf(p);
      let rest = num(p.amount);
      for (const [id, amount] of itemHeads(p)) { const a = Math.min(rest, num(amount)); rest -= a - pay(lines.filter(l => l.headId === id && l.kind === 'fee'), a); }
      if (num(it.t)) rest -= num(it.t) - pay(lines.filter(l => l.kind === 'bus'), num(it.t));
      if (num(it.l)) rest -= num(it.l) - pay(lines.filter(l => l.kind === 'late'), num(it.l));
      if (num(it.b)) rest -= num(it.b) - pay(lines.filter(l => l.kind === 'lib'), num(it.b));
      for (const l of lines.filter(l => l.receipt === p.id)) rest -= l.total - pay([l], l.total);
      loose += Math.max(0, rest);
    }
    /* money not given for a named fee clears the oldest dues first: what is left from earlier years */
    const toOld = Math.min(Math.max(0, carried || 0), loose);
    loose -= toOld;
    pay(lines.filter(l => l.kind !== 'refund'), loose);
    for (const l of lines) l.balance = l.kind === 'refund' ? 0 : Math.round((l.total - l.conc - l.paid) * 100) / 100;

    const due = lines.filter(l => l.kind !== 'refund').reduce((n, l) => n + l.total, 0) - returnedFees;
    const paid = money.reduce((n, p) => n + num(p.amount), 0) - returned;
    const pending = receipts.filter(waiting).reduce((n, p) => n + num(p.amount), 0);
    return { lines, due, paid, concession, late, tc: left, receipts, pending, returned, oldLeft: (carried || 0) - toOld };
  }

  /* A library book coming back: a fine for each day late (never more than the book costs), and for damage
     a share of its price. A book replaced with the same new one costs no damage. */
  function bookFine(x) {
    const rules = x.rules || {}, n = (v, d) => (v === undefined || v === null || v === '' ? d : num(v));
    const price = num(x.price);
    const days = x.due && x.date > x.due ? Math.round((new Date(x.date + 'T00:00') - new Date(x.due + 'T00:00')) / 864e5) : 0;
    const perDay = n(rules.lib_late_day, 1);
    const late = Math.round(price ? Math.min(price, days * perDay) : days * perDay);
    const pct = x.replaced ? 0 : x.condition === 'slight' ? n(rules.lib_slight_pct, 25) : x.condition === 'heavy' ? n(rules.lib_heavy_pct, 50)
      : x.condition === 'useless' || x.condition === 'lost' ? n(rules.lib_lost_pct, 100) : 0;
    return { days, late, damage: Math.round(price * pct / 100), priceless: pct > 0 && !price };
  }

  /* What a student owes up to today: this year, and what is left over from earlier years. */
  function ledger(x) {
    const today = x.today;
    const year = new Date(today + 'T00:00').getFullYear() - (today.slice(5, 7) < '04' ? 1 : 0);
    const session = x.session || { start_date: year + '-04-01', end_date: (year + 1) + '-03-31' };
    const withClass = y => Object.assign({}, x, { className: ((x.classes || []).find(c => c.id === classIn(x, y)) || {}).name || x.className });
    /* earlier years count only when the child's class of that year was written down (by moving them up) */
    let carried = num(x.student.opening_due);
    const claimed = new Set(); /* library fines already counted in an earlier year */
    for (const y of x.sessions || []) {
      if (!y.start_date || y.start_date >= session.start_date) continue;
      if (!(x.enrolments || []).some(r => r.student_id === x.student.id && r.session_id === y.id)) continue;
      const past = oneYear(withClass(y), y, today);
      carried += past.due - past.concession - past.paid;
      for (const l of past.lines) if (l.kind === 'lib') claimed.add(l.issue);
    }
    const now = oneYear(Object.assign({}, withClass(session), { claimed }), session, today, carried);
    const balance = Math.round((carried + now.due - now.concession - now.paid) * 100) / 100;
    const previous = carried > 0 ? Math.max(0, Math.round(now.oldLeft * 100) / 100) : carried;
    return { lines: now.lines, due: now.due, paid: now.paid, concession: now.concession, tc: now.tc, late: now.late,
      carried, previous, thisYear: balance - previous, balance, pending: now.pending, returned: now.returned,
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

  /* Attendance of a section is marked by its class teacher (an admin may always; the role says so). */
  function isClassTeacher(x) {
    if (!x.staffId) return false;
    const sec = (x.sections || []).find(c => c.id === x.sectionId);
    return !!sec && sec.teacher_id === x.staffId;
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

  /* a mark given only as a grade (no number) stays out of totals */
  const gradeOnly = m => !!m.grade && (m.score === null || m.score === undefined || m.score === '');
  const practicalOf = m => (m.practical === null || m.practical === undefined || m.practical === '' ? null : num(m.practical));
  /* what one mark is worth and out of how much: theory, and the practical where one was written */
  const markParts = m => ({ got: num(m.score) + (practicalOf(m) || 0), max: Number(m.max_marks) + (practicalOf(m) === null ? 0 : num(m.practical_max)) });
  /* marks of one student for one exam -> totals */
  function result(all, grades) {
    const marks = all.filter(m => !gradeOnly(m));
    /* an absent child has no score: it counts as none */
    const got = Math.round(marks.reduce((n, m) => n + markParts(m).got, 0) * 100) / 100;
    const max = marks.reduce((n, m) => n + markParts(m).max, 0);
    const percent = max ? Math.round(got * 1000 / max) / 10 : 0;
    const g1 = marks.length ? grade(percent, grades) : null;
    return { got, max, percent, grade: g1 ? g1.name : '—', remark: g1 ? g1.remark || '' : '' };
  }

  /* what a paper is out of: the date sheet may give one subject its own number */
  const outOf = (exam, paper) => Number((paper && paper.out_of) || (exam && exam.max_marks)) || 100;
  /* each exam's share of the year's result; null where no exam has one */
  const shares = exams => { const list = (exams || []).filter(e => e.active !== false && Number(e.weight) > 0); return list.length ? new Map(list.map(e => [e.id, Number(e.weight)])) : null; };
  const one1 = x => Math.round(x * 10) / 10;
  /* one subject over a whole year, from its marks in every exam, as one mark */
  function yearMark(marks, share) {
    const own = marks.filter(m => !gradeOnly(m) && (!share || share.has(m.exam_type_id)));
    if (!own.length) return null;
    const subject_id = own[0].subject_id;
    if (!share) {
      const prac = own.filter(m => practicalOf(m) !== null);
      return { subject_id, score: own.reduce((n, m) => n + num(m.score), 0), max_marks: own.reduce((n, m) => n + Number(m.max_marks), 0),
        practical: prac.length ? prac.reduce((n, m) => n + practicalOf(m), 0) : null, practical_max: prac.reduce((n, m) => n + num(m.practical_max), 0) };
    }
    /* each exam counts by its share, theory and practical kept apart; the two together are out of 100 */
    let all = 0, theory = 0, withPrac = 0, prac = 0, theoryPart = 0;
    for (const m of own) {
      const w = share.get(m.exam_type_id), p = practicalOf(m), pm = num(m.practical_max);
      all += w; theory += w * num(m.score) / Number(m.max_marks);
      if (p !== null && pm) { withPrac += w; prac += w * p / pm; theoryPart += w * Number(m.max_marks) / (Number(m.max_marks) + pm); }
      else theoryPart += w;
    }
    const theoryMax = Math.round(theoryPart / all * 100), pracMax = 100 - theoryMax;
    return { subject_id, score: one1(theory / all * theoryMax), max_marks: theoryMax, practical: withPrac && pracMax ? one1(prac / withPrac * pracMax) : null, practical_max: pracMax };
  }
  /* the same for every subject of one child */
  function yearMarks(marks, share) {
    const by = new Map();
    for (const m of marks) if (!gradeOnly(m)) by.set(m.subject_id, (by.get(m.subject_id) || []).concat([m]));
    return [...by.values()].map(list => yearMark(list, share)).filter(Boolean);
  }

  /* the subjects of a class: a subject that names no classes is for every class */
  const subjectClasses = s => String((s && s.classes) || '').split(',').filter(Boolean);
  const subjectFits = (subject, classId) => { const list = subjectClasses(subject); return !list.length || list.includes(classId); };
  /* the pass mark where the school has not set one: CBSE 33, ICSE 33 (classes 11 and 12: 35), others 33 */
  /* what passes where the school has not written its own: 33 in most boards, 35 in the ISC classes */
  const passMark = (board, className, own) => (own !== null && own !== undefined && own !== '' ? Number(own) : board === 'ICSE' && classNumber(className) > 10 ? 35 : 33);
  /* the holistic card's stages: 1 up to class 2 (and before), 2 for classes 3 to 5, 3 from class 6 */
  const hpcStage = name => { const n = classNumber(name); return n >= 6 ? 3 : n >= 3 ? 2 : 1; };
  /* the report card a class gets where the school has not picked one: IB and Cambridge report in grades */
  const cardDefault = board => (board === 'IB' || board === 'Cambridge' ? 'card_grade' : 'card_both');
  /* is this mark a pass? with a practical, theory and practical each have to pass (as in class 12) */
  function passed(m, pct) {
    if (gradeOnly(m)) return true;
    if (m.absent) return false;
    const p = practicalOf(m);
    if (p !== null && num(m.practical_max)) return num(m.score) * 100 >= pct * Number(m.max_marks) && p * 100 >= pct * num(m.practical_max);
    return num(m.score) * 100 >= pct * Number(m.max_marks);
  }

  /* A family's request: what it touches, so that a list can name it without opening it, and whether
     it holds private details (the database works out the same two things). */
  function requestMarks(kind, data) {
    const table = g.SCHEMA.E[kind === 'parent' || kind === 'newparent' ? 'guardians' : kind === 'selfstaff' ? 'staff' : 'students'];
    if (kind === 'document' || kind === 'removedoc') return { fields: 'document:' + (data.kind || 'other'), private: true };
    const keys = Object.keys(data).filter(k => k !== 'slot').sort();
    const fields = (data.slot ? ['slot:' + data.slot] : []).concat(keys);
    return { fields: fields.join(','), private: keys.some(k => (table.fields.find(f => f.n === k) || {}).pii) };
  }

  /* ---------- how old a child should be for a class ----------
     Years completed on 1 April of the year the session starts, so a birthday on 1 April counts (the rule
     Kendriya Vidyalaya uses). Class 1 has been 6 and under 8 since 2022; the batches admitted before that
     move up a year younger. Classes 11 and 12 have a least age only. */
  const ROMANS = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12 };
  const PRE = [
    [/^(play|playgroup|playschool|pg|prenursery)$/, 2, 3], [/^(nursery|nur|balvatika1|bv1)$/, 3, 4],
    [/^(lkg|kg1|jrkg|juniorkg|lowerkg|balvatika2|bv2)$/, 4, 5], [/^(ukg|kg2|srkg|seniorkg|upperkg|prep|preparatory|balvatika3|bv3)$/, 5, 6], [/^kg$/, 4, 6]
  ];
  const classWords = name => String(name || '').toLowerCase().replace(/^\s*(class|standard|std|grade)\b[\s.\-_]*/, '').split(/[^a-z0-9]+/).filter(Boolean);
  /* 1 to 12 for a class named by its number ("IX", "Class 9", "9th"); 0 for any other */
  function classNumber(name) {
    const first = classWords(name)[0] || '';
    const n = ROMANS[first] || (/^\d{1,2}(st|nd|rd|th)?$/.test(first) ? parseInt(first, 10) : 0);
    return n >= 1 && n <= 12 ? n : 0;
  }
  /* what a school board gives the children of this class */
  const boardNumbers = name => { const n = classNumber(name); return { reg: n >= 9, roll: n === 10 || n === 12 }; };
  function ageBand(className, year) {
    const early = PRE.find(([re]) => re.test(classWords(className).join('')));
    if (early) return { min: early[1], max: early[2] };
    const n = classNumber(className);
    if (!n) return null;
    const min = n + (n <= year - 2021 ? 5 : 4);
    return { min, max: n <= 10 ? min + 2 : null };
  }
  /* the year the session on starts in; without one, the school year that today falls in */
  const startYear = (session, today) => (session && Number(String(session.start_date).slice(0, 4))) ||
    Number(today.slice(0, 4)) - (today.slice(5) < '04-01' ? 1 : 0);
  /* How a birth date suits a class: 'ok'; 'ask' when a little outside, which a school may still allow;
     'no' when it can only be a slip; '' while there is no date. A child with special needs may be two
     years older. Null for a class the rule says nothing about. */
  function ageCheck(dob, className, year, special) {
    const band = ageBand(className, year);
    if (!band) return null;
    const over = special ? 2 : 0;
    const age = /^\d{4}-\d{2}-\d{2}$/.test(String(dob || '')) ? year - Number(dob.slice(0, 4)) - (dob.slice(5) > '04-01' ? 1 : 0) : null;
    let verdict = age === null ? '' : 'ok';
    if (age !== null && age < band.min) verdict = age < band.min - 1 ? 'no' : 'ask';
    else if (age !== null && band.max && age >= band.max + over) verdict = age >= band.max + over + 4 ? 'no' : 'ask';
    return {
      age, verdict, min: band.min, max: band.max ? band.max + over : null, year,
      from: band.max ? (year - band.max - over) + '-04-02' : '', to: (year - band.min) + '-04-01',
      /* further out than these is refused */
      lowest: band.max ? (year - band.max - over - 4) + '-04-02' : '', highest: (year - band.min + 1) + '-04-01'
    };
  }

  /* One month's salary: pay made of basic, DA, HRA and other; days not worked taken off; PF and ESI
     by the rules of the school (PF on basic and DA up to a limit, ESI only up to a wage limit, rounded up). */
  function salary(x) {
    const s = x.staff, school = x.school || {};
    const rule = (k, d) => (school[k] === undefined || school[k] === null || school[k] === '' ? d : num(school[k]));
    const days = (x.days || []).filter(r => r.date && r.date.startsWith(x.month));
    const absent = days.filter(r => r.status === 'A').length, half = days.filter(r => r.status === 'H').length;
    const basic = num(s.salary), da = num(s.da), hra = num(s.hra), allowance = num(s.other_pay);
    const gross = basic + da + hra + allowance;
    const away = Math.min(30, absent + half / 2);
    const lop = Math.round(gross / 30 * away);
    const pfWage = Math.min(Math.round((basic + da) * (30 - away) / 30), rule('pf_limit', 25000));
    const pf = s.pf_on ? Math.round(pfWage * rule('pf_rate', 12) / 100) : 0;
    const earned = gross - lop;
    const esiDue = s.esi_on && gross <= rule('esi_limit', 21000);
    const esi = esiDue ? Math.ceil(earned * rule('esi_rate', 0.75) / 100) : 0;
    return {
      basic, da, hra, allowance, gross, absent, half, lop, pf, esi,
      er_pf: s.pf_on ? Math.round(pfWage * rule('pf_er_rate', 12) / 100) : 0,
      er_other: s.pf_on ? Math.round(pfWage * rule('pf_admin_rate', 1) / 100) : 0,
      er_esi: esiDue ? Math.ceil(earned * rule('esi_er_rate', 3.25) / 100) : 0,
      pfWage: s.pf_on ? pfWage : 0, ptax: 0, tds: 0, advance: 0, deduction: lop + pf + esi, net: Math.max(0, gross - lop - pf - esi)
    };
  }

  /* ---------- the clock: a day of periods made in one go, and who is already busy ---------- */
  const mins = v => { const m = /^(\d{1,2}):(\d{2})/.exec(String(v || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };
  const clockOf = n => String(Math.floor(n / 60) % 24).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
  const overlaps = (a, b) => mins(a.start_time) < mins(b.end_time) && mins(b.start_time) < mins(a.end_time);
  /* periods from the time school starts: all the same length, with a lunch after one of them */
  function bell(o) {
    const out = [];
    let at = mins(o.start);
    for (let i = 1; i <= o.count; i++) {
      out.push({ name: 'P' + i, start_time: clockOf(at), end_time: clockOf(at + o.minutes), is_break: false });
      at += o.minutes;
      if (i === o.lunchAfter && o.lunchMinutes && i < o.count) { out.push({ name: o.lunchName || 'Lunch', start_time: clockOf(at), end_time: clockOf(at + o.lunchMinutes), is_break: true }); at += o.lunchMinutes; }
    }
    return out;
  }
  const weekdayOf = date => (date ? new Date(date + 'T00:00:00').getDay() : 0);
  /* What a person already has on a weekday between two times: their periods and their duties.
     A duty of one date counts only on that date. */
  function busyAt(x) {
    const out = [], span = { start_time: x.start, end_time: x.end };
    const periods = new Map((x.periods || []).map(p => [p.id, p]));
    for (const r of x.timetable || []) {
      if (r.teacher_id !== x.staffId || String(r.day) !== String(x.day) || (x.skipSlots && x.skipSlots.has(r.id))) continue;
      const p = periods.get(r.period_id);
      if (p && overlaps(p, span)) out.push({ kind: 'period', row: r, period: p });
    }
    for (const d of x.duties || []) {
      if (d.staff_id !== x.staffId || d.active === false || d.id === x.skipDuty || !d.start_time || !d.end_time) continue;
      const here = d.date ? d.date === x.date : d.day === 'all' || String(d.day) === String(x.day);
      if (here && overlaps(d, span)) out.push({ kind: 'duty', row: d });
    }
    return out;
  }

  /* ---------- days off: Sunday, chosen Saturdays, holidays; a "working day" opens any of them ---------- */
  const ymdOf = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const listHas = (v, x) => String(v || '').split(',').includes(x);
  const nthOf = date => String(Math.ceil(Number(date.slice(8, 10)) / 7));
  /* why a day is off ('' when school is open): the holiday's name, 'Sunday' or 'Saturday'.
     o: { school, events, staff (the staff's rules), classId } */
  function dayOff(date, o) {
    const school = o.school || {}, day = weekdayOf(date);
    const here = (o.events || []).filter(e => e.active !== false && date >= e.date && date <= (e.end_date || e.date) &&
      (e.audience !== 'classes' || (!!o.classId && listHas(e.class_ids, o.classId))) && (o.staff || (e.audience !== 'staff' && e.audience !== 'teachers')));
    if (here.some(e => e.kind === 'working')) return '';
    const holiday = here.find(e => e.kind === 'holiday');
    if (holiday) return holiday.title;
    if (day === 0) return 'Sunday';
    return day === 6 && listHas(o.staff ? school.staff_sat_off : school.sat_off, nthOf(date)) ? 'Saturday' : '';
  }
  const halfDay = (date, school) => weekdayOf(date) === 6 && listHas((school || {}).sat_half, nthOf(date));

  /* the dates of something repeating, from its first date to `until`.
     rule: 'weekly', 'monthlyDate' (the 10th), 'monthlyDay' (the 2nd Saturday), 'yearly';
     a date that is off moves to the next or the last working day, or is left out ('skip') */
  function repeatDates(o) {
    const out = [], first = new Date(o.date + 'T00:00:00'), nth = Math.ceil(first.getDate() / 7), wd = first.getDay();
    for (let k = 0; k < 400 && out.length < 120; k++) {
      let d;
      if (o.rule === 'weekly') d = new Date(first.getFullYear(), first.getMonth(), first.getDate() + 7 * k);
      else if (o.rule === 'monthlyDate') { d = new Date(first.getFullYear(), first.getMonth() + k, first.getDate()); if (d.getDate() !== first.getDate()) { if (ymdOf(new Date(first.getFullYear(), first.getMonth() + k, 1)) > o.until) break; continue; } }
      else if (o.rule === 'monthlyDay') {
        const start = new Date(first.getFullYear(), first.getMonth() + k, 1);
        d = new Date(start.getFullYear(), start.getMonth(), 1 + (wd - start.getDay() + 7) % 7 + 7 * (nth - 1));
        if (d.getMonth() !== start.getMonth()) { if (ymdOf(start) > o.until) break; continue; }
      } else d = new Date(first.getFullYear() + k, first.getMonth(), first.getDate());
      if (ymdOf(d) > o.until) break;
      let date = ymdOf(d);
      if (o.off && o.off(date)) {
        if (o.moved !== 'next' && o.moved !== 'prev') continue;
        const step = o.moved === 'next' ? 1 : -1;
        for (let i = 0; i < 20 && o.off(date); i++) { d.setDate(d.getDate() + step); date = ymdOf(d); }
        if (o.off(date) || date > o.until) continue;
      }
      if (!out.includes(date)) out.push(date);
    }
    return out;
  }

  const AUDIENCE = { parent: ['all', 'parents'], student: ['all', 'students'], teacher: ['all', 'teachers', 'staff'], staff: ['all', 'staff'], other: ['all', 'staff'] };
  /* whether a notice or an event is meant for someone: their side, and a class of theirs when it names classes.
     `classes` is given for a family (their children's classes), and is null for the school's own people */
  function meantFor(role, rec, classes) {
    const a = rec.audience || 'all';
    if (a === 'classes') return role === 'teacher' || (!!classes && String(rec.class_ids || '').split(',').some(c => classes.includes(c)));
    return (AUDIENCE[role] || []).includes(a) && (!classes || !rec.class_id || classes.includes(rec.class_id));
  }

  g.Calc = { mins, clockOf, overlaps, bell, weekdayOf, busyAt, dayOff, halfDay, repeatDates, AUDIENCE, meantFor, salary, months, ratesFor, ledger, counted, waiting, itemHeads, itemOthers, rteClass, teaches, isClassTeacher, attendance, grade, result, gradeOnly, outOf, shares, yearMark, yearMarks, markParts, subjectFits, subjectClasses, passMark, cardDefault, hpcStage, passed, bookFine, PARENT_LINKS, parentIds, isParentOf, rollTaken, nextRoll, nextAdm, boardRollTaken, roomiest, requestMarks, classNumber, boardNumbers, ageBand, ageCheck, startYear };
})(typeof globalThis !== 'undefined' ? globalThis : this);
