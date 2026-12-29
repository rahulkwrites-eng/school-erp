/* seed.js - ready-made masters for a new school, and a full demo school (all names are made up). */
(function (g) {
  'use strict';
  const DB = g.DB, U = g.U;
  const q = { quiet: true };

  function sessionFor(date) {
    const y = Number(date.slice(0, 4)) - (date.slice(5, 7) < '04' ? 1 : 0);
    return { name: y + '-' + String(y + 1).slice(2), start_date: y + '-04-01', end_date: (y + 1) + '-03-31', is_current: true };
  }
  const add = async (t, rows) => { for (const r of rows) await DB.insert(t, r, q); };
  /* a list that already has something in it is left as the school made it */
  const base = async (t, rows) => { if (!DB.rows(t).length) await add(t, rows); };

  /* Everything a school needs before the first child is added. */
  async function masters() {
    const s = sessionFor(U.today());
    const y = Number(s.start_date.slice(0, 4));
    await base('sessions', [Object.assign({ id: 'session1' }, s)]);
    await base('periods', [['P1', '08:00', '08:40'], ['P2', '08:40', '09:20'], ['P3', '09:20', '10:00'], ['Lunch', '10:00', '10:30', true], ['P4', '10:30', '11:10'], ['P5', '11:10', '11:50'], ['P6', '11:50', '12:30']]
      .map(([name, start_time, end_time, is_break], i) => ({ id: 'per' + (i + 1), name, start_time, end_time, is_break: !!is_break })));
    await base('exam_types', [['Unit Test 1', 25], ['Half Yearly', 80], ['Annual Exam', 80]].map(([name, max_marks], i) => ({ id: 'exam' + (i + 1), name, max_marks, order_no: i + 1 })));
    await base('grades', [['A1', 91, 'Outstanding'], ['A2', 81, 'Excellent'], ['B1', 71, 'Very Good'], ['B2', 61, 'Good'], ['C1', 51, 'Fair'], ['C2', 41, 'Average'], ['D', 33, 'Pass'], ['E', 0, 'Needs Improvement']]
      .map(([name, min_pct, remark]) => ({ id: 'gr' + name, name, min_pct, remark })));
    await base('fee_heads', [['Tuition Fee', 'monthly'], ['Exam Fee', 'yearly'], ['Activity Fee', 'quarterly'], ['Admission Fee', 'once']].map(([name, freq], i) => ({ id: 'fh' + (i + 1), name, freq })));
    await base('expense_heads', ['Electricity', 'Stationery', 'Repairs', 'Water', 'Events'].map((name, i) => ({ id: 'eh' + (i + 1), name })));
    await base('leave_types', [['Casual Leave', 12], ['Sick Leave', 10], ['Earned Leave', 15]].map(([name, days], i) => ({ id: 'lt' + (i + 1), name, days })));
    await base('departments', ['Academics', 'Office', 'Support'].map((name, i) => ({ id: 'dep' + (i + 1), name })));
    const dep = n => (DB.all('departments')[n - 1] || {}).id || '';
    await base('designations', [['Principal', 1], ['Teacher', 1], ['Clerk', 2], ['Accountant', 2], ['Librarian', 2], ['Driver', 3], ['Peon', 3], ['Guard', 3]].map(([name, d], i) => ({ id: 'des' + (i + 1), name, department_id: dep(d) })));
    await base('events', [['Independence Day', y + '-08-15'], ['Gandhi Jayanti', y + '-10-02'], ['Christmas', y + '-12-25'], ['Republic Day', (y + 1) + '-01-26'], ['Ambedkar Jayanti', y + '-04-14']]
      .map(([title, date], i) => ({ id: 'hol' + (i + 1), title, date, kind: 'holiday' })));
  }

  /* fill one section's week so that no teacher is in two rooms at once */
  async function autoTimetable(sectionId) {
    const periods = DB.live('periods').filter(p => !p.is_break).sort((a, b) => a.start_time.localeCompare(b.start_time));
    const subjects = DB.live('subjects'), teachers = DB.live('staff').filter(s => s.kind === 'teacher');
    if (!periods.length || !subjects.length) return 0;
    let n = 0;
    await DB.batch(async () => {
      for (let day = 1; day <= 6; day++) {
        for (let p = 0; p < periods.length; p++) {
          const d = String(day);
          if (DB.all('timetable').some(x => x.section_id === sectionId && x.day === d && x.period_id === periods[p].id)) continue;
          const busy = new Set(DB.all('timetable').filter(x => x.day === d && x.period_id === periods[p].id).map(x => x.teacher_id));
          const start = (day + p) % Math.max(1, teachers.length);
          const free = teachers.length ? teachers.slice(start).concat(teachers.slice(0, start)).find(t => !busy.has(t.id)) : null;
          await DB.insert('timetable', { section_id: sectionId, day: d, period_id: periods[p].id, subject_id: subjects[(day + p) % subjects.length].id, teacher_id: free ? free.id : '' }, q);
          n++;
        }
      }
    });
    return n;
  }

  /* ---------- demo school ---------- */
  const BOYS = ['Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Sai', 'Reyansh', 'Krishna', 'Ishaan', 'Kabir', 'Ansh', 'Dhruv', 'Rudra', 'Atharv', 'Yash', 'Harsh', 'Kunal', 'Manav', 'Om', 'Parth', 'Rohan', 'Tanmay', 'Utkarsh', 'Nikhil', 'Pranav'];
  const GIRLS = ['Aadhya', 'Ananya', 'Diya', 'Saanvi', 'Pari', 'Anika', 'Navya', 'Myra', 'Sara', 'Ira', 'Kiara', 'Riya', 'Ishita', 'Kavya', 'Meher', 'Nisha', 'Pooja', 'Sneha', 'Tanvi', 'Vanya', 'Shreya', 'Avni', 'Jiya', 'Mahi', 'Trisha'];
  const MEN = ['Ramesh', 'Suresh', 'Mahesh', 'Rajesh', 'Sanjay', 'Vijay', 'Anil', 'Sunil', 'Deepak', 'Manoj', 'Ashok', 'Vinod', 'Amit', 'Rakesh', 'Mukesh', 'Dinesh', 'Naresh', 'Prakash', 'Ravi', 'Satish'];
  const WOMEN = ['Sunita', 'Anita', 'Kavita', 'Savita', 'Rekha', 'Meena', 'Neelam', 'Seema', 'Geeta', 'Suman', 'Poonam', 'Kiran', 'Mamta', 'Usha', 'Asha', 'Nirmala', 'Sarita', 'Preeti', 'Jyoti', 'Lata'];
  const LAST = ['Sharma', 'Verma', 'Gupta', 'Singh', 'Yadav', 'Meena', 'Jain', 'Agarwal', 'Khan', 'Joshi', 'Mehta', 'Nair', 'Reddy', 'Das', 'Patel', 'Choudhary', 'Saini', 'Mishra', 'Kaur', 'Ansari'];
  const AREAS = ['Shanti Nagar', 'Gandhi Colony', 'Vidya Vihar', 'Lake Road', 'Station Road', 'Nehru Park', 'Rose Garden'];

  function random(seed) {
    return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  const picture = (emoji, text) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="#eef0fb"/><text x="160" y="80" font-size="48" text-anchor="middle">' + emoji + '</text><text x="160" y="125" font-size="18" text-anchor="middle" fill="#1f2140">' + text + '</text><text x="160" y="170" font-size="26" text-anchor="middle" fill="#c0262d">SAMPLE ONLY</text></svg>');

  function schoolDays(count, before) {
    const holidays = new Set(DB.all('events').filter(e => e.kind === 'holiday').map(e => e.date));
    const out = [], d = new Date(before + 'T00:00');
    while (out.length < count) {
      d.setDate(d.getDate() - 1);
      const s = U.ymd(d);
      if (d.getDay() !== 0 && !holidays.has(s)) out.push(s);
    }
    return out.reverse();
  }

  async function demo() {
    const keep = { lang: DB.meta('lang', 'en'), skin: DB.meta('skin', '') };
    DB.wipe();
    DB.setMeta('mode', 'demo');
    DB.setMeta('locks', {});
    const rnd = random(2026);
    const pick = list => list[Math.floor(rnd() * list.length)];
    const two = n => String(n).padStart(2, '0');
    let phone = 1;
    const mobile = () => '90000' + String(phone++).padStart(5, '0');
    const aadhaar4 = () => '00' + two(Math.floor(rnd() * 100));
    const address = () => (1 + Math.floor(rnd() * 90)) + ', ' + pick(AREAS) + ', Jaipur';

    await DB.batch(async () => {
      await DB.insert('school', { id: 'school', name: 'Gyanodaya Public School', tagline: 'Learning is light', board: 'CBSE', udise: '00000000000', affiliation: '0000000', principal: 'Dr. Meera Sharma', phone: '9000000000', email: 'office@example.com', address: 'Shanti Nagar, Jaipur', pincode: '302001', whatsapp: '9000000000' }, q);
      await masters();
      const session = DB.all('sessions')[0];
      const startYear = Number(session.start_date.slice(0, 4));
      await add('subjects', ['English', 'Hindi', 'Mathematics', 'EVS', 'Computer', 'Art'].map((name, i) => ({ id: 'sub' + (i + 1), name, max_marks: 100 })));

      /* 15 teachers, 25 office staff, 10 support staff */
      const staff = [];
      for (let i = 0; i < 50; i++) {
        const kind = i < 15 ? 'teacher' : i < 40 ? 'office' : 'support';
        const female = kind === 'teacher' ? i % 3 !== 0 : rnd() < 0.35;
        const first = pick(female ? WOMEN : MEN), last = pick(LAST);
        const designation = i === 0 ? 'des1' : kind === 'teacher' ? 'des2' : kind === 'office' ? ['des3', 'des3', 'des4', 'des5'][i % 4] : ['des6', 'des7', 'des8'][i % 3];
        staff.push({ id: 'stf' + two(i + 1), emp_code: 'E' + String(i + 1).padStart(3, '0'), name: i === 0 ? 'Meera Sharma' : first + ' ' + last, kind, designation_id: designation, gender: i === 0 || female ? 'female' : 'male',
          dob: (1970 + Math.floor(rnd() * 28)) + '-' + two(1 + Math.floor(rnd() * 12)) + '-' + two(1 + Math.floor(rnd() * 27)), join_date: (2015 + Math.floor(rnd() * 10)) + '-07-01',
          mobile: mobile(), email: (first + '.' + last).toLowerCase() + (i + 1) + '@example.com', qualification: kind === 'teacher' ? pick(['B.Ed', 'M.Sc, B.Ed', 'M.A, B.Ed']) : kind === 'office' ? 'Graduate' : '10th pass',
          salary: i === 0 ? 65000 : kind === 'teacher' ? 32000 + 1000 * (i % 8) : kind === 'office' ? 20000 + 500 * (i % 6) : 14000 + 500 * (i % 4), address: address(), aadhaar4: aadhaar4() });
      }
      await add('staff', staff);
      await add('classes', [1, 2, 3, 4, 5].map(n => ({ id: 'cls' + n, name: String(n), order_no: n })));
      await add('sections', [1, 2, 3, 4, 5].map(n => ({ id: 'sec' + n, class_id: 'cls' + n, name: 'A', teacher_id: 'stf' + two(n + 1), room: 'R' + (100 + n), capacity: 30 })));

      await add('vehicles', [{ id: 'veh1', number: 'RJ14 PA 1001', kind: 'bus', capacity: 40, driver: 'Ramesh Saini', driver_mobile: mobile() }, { id: 'veh2', number: 'RJ14 PB 2002', kind: 'van', capacity: 12, driver: 'Sunil Yadav', driver_mobile: mobile() }]);
      await add('routes', [{ id: 'rt1', name: 'Shanti Nagar', vehicle_id: 'veh1', fee: 600, stops: 'Shanti Nagar, Lake Road, School' }, { id: 'rt2', name: 'Station Road', vehicle_id: 'veh1', fee: 700, stops: 'Station Road, Nehru Park, School' }, { id: 'rt3', name: 'Rose Garden', vehicle_id: 'veh2', fee: 500, stops: 'Rose Garden, Vidya Vihar, School' }]);

      /* 100 children and their parents */
      const students = [], guardians = [];
      for (let i = 0; i < 100; i++) {
        const cls = Math.floor(i / 20) + 1, roll = (i % 20) + 1, adm = 101 + i;
        const girl = rnd() < 0.48, last = pick(LAST), mother = rnd() < 0.3;
        const parent = { id: 'gd' + adm, name: pick(mother ? WOMEN : MEN) + ' ' + last, relation: mother ? 'mother' : 'father', mobile: mobile(), occupation: pick(['Shopkeeper', 'Farmer', 'Engineer', 'Teacher', 'Nurse', 'Tailor', 'Driver', 'Clerk']), address: address(), aadhaar4: aadhaar4() };
        parent.email = parent.name.toLowerCase().replace(' ', '.') + adm + '@example.com';
        guardians.push(parent);
        const born = startYear - 5 - cls;
        students.push({ id: 'stu' + adm, adm_no: String(adm), name: pick(girl ? GIRLS : BOYS) + ' ' + last, section_id: 'sec' + cls, guardian_id: parent.id, roll_no: roll, gender: girl ? 'female' : 'male',
          dob: born + '-' + two(1 + Math.floor(rnd() * 12)) + '-' + two(1 + Math.floor(rnd() * 27)), blood: pick(g.SCHEMA.OPT.blood), category: pick(g.SCHEMA.OPT.category),
          route_id: i % 4 === 1 ? 'rt' + (1 + (i % 3)) : '', address: parent.address, pincode: '3020' + two(1 + (i % 20)), aadhaar4: aadhaar4(), pen: String(10000000000 + adm), join_date: i % 9 === 0 ? session.start_date : (startYear - cls + 1) + '-04-05' });
      }
      /* one parent with two children, to show how that looks */
      const first = students[0], sibling = students[40];
      sibling.guardian_id = first.guardian_id;
      sibling.name = sibling.name.split(' ')[0] + ' ' + first.name.split(' ')[1];
      sibling.address = first.address;
      guardians.splice(40, 1);
      first.dob = (startYear - 6) + U.today().slice(4); /* a birthday today */
      await add('guardians', guardians);
      await add('students', students);

      /* timetable for every class */
      for (let n = 1; n <= 5; n++) {
        const slots = [];
        const periods = DB.all('periods').filter(p => !p.is_break);
        for (let day = 1; day <= 6; day++) periods.forEach((p, k) => slots.push({ id: `tt${n}_${day}_${k}`, section_id: 'sec' + n, day: String(day), period_id: p.id, subject_id: 'sub' + (1 + (day + k + n) % 6), teacher_id: 'stf' + two(1 + (((n - 1) * 3 + k + day) % 15)) }));
        await add('timetable', slots);
      }

      /* attendance for the last 30 school days */
      const days = schoolDays(30, U.today());
      const att = [], sat = [];
      for (const date of days) {
        for (const s of students) { const x = rnd(); att.push({ id: 'a' + s.adm_no + date, student_id: s.id, date, status: x < 0.91 ? 'P' : x < 0.96 ? 'A' : x < 0.985 ? 'L' : 'H' }); }
        for (const s of staff) sat.push({ id: 'b' + s.id + date, staff_id: s.id, date, status: rnd() < 0.95 ? 'P' : 'A' });
      }
      await add('student_attendance', att);
      await add('staff_attendance', sat);

      /* fees */
      const structure = [];
      for (let n = 1; n <= 5; n++) {
        structure.push({ id: 'fs' + n + 't', class_id: 'cls' + n, fee_head_id: 'fh1', amount: 800 + 100 * n }, { id: 'fs' + n + 'e', class_id: 'cls' + n, fee_head_id: 'fh2', amount: 500 },
          { id: 'fs' + n + 'a', class_id: 'cls' + n, fee_head_id: 'fh3', amount: 300 }, { id: 'fs' + n + 'n', class_id: 'cls' + n, fee_head_id: 'fh4', amount: 2000 });
      }
      await add('fee_structure', structure);
      await add('concessions', [{ id: 'con1', student_id: sibling.id, amount: 1000, reason: 'Sibling discount' }, { id: 'con2', student_id: 'stu105', amount: 500, reason: 'Merit scholarship' }]);
      const payments = [];
      const monthDate = (k, d) => { const x = new Date(startYear, 3 + k, d); const s = U.ymd(x); return s > U.today() ? U.today() : s; };
      students.forEach((s, i) => {
        const owed = g.Calc.ledger({ student: s, classId: 'cls' + (Math.floor(i / 20) + 1), session, heads: DB.all('fee_heads'), structure, payments: [], concessions: DB.all('concessions'), route: DB.get('routes', s.route_id), today: U.today() }).balance;
        const share = i % 13 === 3 ? 0.35 : i % 7 === 2 ? 0.7 : i % 3 === 0 ? 1 : 0.9;
        const total = Math.round(owed * share / 100) * 100;
        if (total <= 0) return;
        const parts = [Math.round(total * 0.4 / 100) * 100, Math.round(total * 0.35 / 100) * 100];
        parts.push(total - parts[0] - parts[1]);
        parts.forEach((amount, k) => {
          /* every third child pays the last part in December, so this month is not empty */
          if (amount > 0) payments.push({ student_id: s.id, date: monthDate(k === 2 && i % 3 === 0 ? 8 : k * 3 + (i % 2), 5 + (i % 20)), amount, mode: pick(['cash', 'upi', 'upi', 'bank']), cancelled: false });
        });
      });
      /* receipt numbers follow the date order, like a real receipt book */
      payments.sort((a, b) => a.date.localeCompare(b.date));
      await add('payments', payments.map((p, i) => Object.assign({ id: 'pay' + (i + 1), receipt_no: 'R-' + String(i + 1).padStart(5, '0') }, p)));
      await add('expenses', [['eh1', 8450, 'Jaipur Power'], ['eh2', 3200, 'Lotus Stationers'], ['eh3', 5400, 'City Carpenters'], ['eh4', 900, 'Water supply'], ['eh5', 6100, 'Sports items'], ['eh1', 7920, 'Jaipur Power'], ['eh2', 1850, 'Lotus Stationers']]
        .map(([head, amount, paid_to], i) => ({ id: 'exp' + i, date: monthDate(2 + i, 8), expense_head_id: head, amount, paid_to, mode: 'bank' })));
      const paidMonths = [monthDate(6, 1).slice(0, 7), monthDate(7, 1).slice(0, 7)];
      const salaries = [];
      for (const month of paidMonths) for (const s of staff) salaries.push({ id: 'sal' + s.id + month, staff_id: s.id, month, basic: s.salary, allowance: 0, deduction: 0, net: s.salary, paid_date: month + '-28', mode: 'bank' });
      await add('salaries', salaries);

      /* exams */
      const marks = [];
      for (const [examId, max] of [['exam1', 25], ['exam2', 80]]) {
        for (const s of students) {
          const strength = 0.5 + rnd() * 0.47;
          for (let k = 1; k <= 6; k++) marks.push({ id: 'm' + examId + s.adm_no + k, student_id: s.id, exam_type_id: examId, subject_id: 'sub' + k, score: Math.min(max, Math.max(0, Math.round(max * (strength + (rnd() - 0.5) * 0.2)))), max_marks: max });
        }
      }
      await add('marks', marks);
      const schedule = [];
      for (let n = 1; n <= 5; n++) for (let k = 1; k <= 6; k++) schedule.push({ id: `es${n}_${k}`, exam_type_id: 'exam3', class_id: 'cls' + n, subject_id: 'sub' + k, date: (startYear + 1) + '-03-' + two(7 + k + (k > 6 ? 1 : 0)), time: '09:00' });
      await add('exam_schedule', schedule);

      const dayFrom = n => { const d = new Date(); d.setDate(d.getDate() + n); return U.ymd(d); };
      await add('homework', [['sec1', 'sub3', 'Tables of 2 and 3'], ['sec1', 'sub1', 'Write five sentences'], ['sec2', 'sub4', 'Draw your house'], ['sec3', 'sub2', 'Read chapter 5'], ['sec4', 'sub3', 'Practice sums page 42'], ['sec5', 'sub5', 'Name parts of a computer']]
        .map(([section_id, subject_id, title], i) => ({ id: 'hw' + i, section_id, subject_id, title, assigned: dayFrom(-1 - (i % 3)), due: dayFrom(2 + (i % 4)), teacher_id: 'stf' + two(2 + i % 5) })));
      await add('notices', [
        { id: 'nt1', title: 'Winter break from 1 January', body: 'School reopens on 11 January.', audience: 'all', date: dayFrom(-2), pinned: true },
        { id: 'nt2', title: 'Parent-Teacher Meeting on 16 January', body: 'Saturday, 10 am, school hall.', audience: 'parents', date: dayFrom(-3) },
        { id: 'nt3', title: 'Annual Sports Day on 22 January', body: 'Practice starts in the second week of January.', audience: 'all', date: dayFrom(-5) },
        { id: 'nt4', title: 'Return library books before the month ends', audience: 'students', date: dayFrom(-6) },
        { id: 'nt5', title: 'Staff meeting on Friday', audience: 'staff', date: dayFrom(-1) }]);
      await add('events', [
        { id: 'ev1', title: 'Winter Break', date: (startYear + 1) + '-01-01', end_date: (startYear + 1) + '-01-10', kind: 'holiday' },
        { id: 'ev2', title: 'Parent-Teacher Meeting', date: (startYear + 1) + '-01-16', kind: 'ptm' },
        { id: 'ev3', title: 'Annual Sports Day', date: (startYear + 1) + '-01-22', kind: 'event' },
        { id: 'ev4', title: 'Annual Exam', date: (startYear + 1) + '-03-08', end_date: (startYear + 1) + '-03-13', kind: 'exam' }]);

      await add('books', [['Panchatantra Stories', 'Vishnu Sharma', 6], ['The Jungle Book', 'Rudyard Kipling', 3], ['Malgudi Days', 'R. K. Narayan', 4], ['My First Atlas', 'School Press', 2], ['Science Is Fun', 'School Press', 5], ['Hindi Vyakaran', 'School Press', 10]]
        .map(([title, author, copies], i) => ({ id: 'bk' + i, title, author, copies, shelf: 'S' + (1 + i % 3) })));
      await add('issues', [0, 1, 2, 3, 4].map(i => ({ id: 'is' + i, book_id: 'bk' + i, student_id: students[i * 7].id, issue_date: dayFrom(-20 + i * 3), due_date: dayFrom(-6 + i * 3), fine: 0 })));
      await add('rooms', [['B1', 'boys'], ['B2', 'boys'], ['G1', 'girls'], ['G2', 'girls']].map(([name, kind], i) => ({ id: 'rm' + i, name, kind, capacity: 4 })));
      const boarders = students.filter((s, i) => i > 60 && i % 7 === 0).slice(0, 5);
      await add('allocations', boarders.map((s, i) => ({ id: 'al' + i, student_id: s.id, room_id: s.gender === 'girl' || s.gender === 'female' ? 'rm2' : 'rm0', from_date: session.start_date })));
      await add('items', [['Chalk box', 'box', 4, 10], ['Duster', 'pcs', 18, 5], ['Register', 'pcs', 40, 20], ['Football', 'pcs', 6, 2], ['First-aid kit', 'pcs', 3, 2], ['Chair', 'pcs', 220, 200]]
        .map(([name, unit, qty, min_qty], i) => ({ id: 'it' + i, name, unit, qty, min_qty })));
      await add('stock_moves', [{ id: 'mv1', item_id: 'it0', date: dayFrom(-9), qty: -6, note: 'Given to classrooms' }, { id: 'mv2', item_id: 'it2', date: dayFrom(-15), qty: 20, note: 'New purchase' }]);

      await add('leaves', [{ id: 'lv1', person: 'student', student_id: first.id, leave_type_id: 'lt2', from_date: dayFrom(1), to_date: dayFrom(2), reason: 'Fever', status: 'pending' },
        { id: 'lv2', person: 'staff', staff_id: 'stf03', leave_type_id: 'lt1', from_date: dayFrom(3), to_date: dayFrom(3), reason: 'Family function', status: 'pending' }]);
      await add('complaints', [{ id: 'cp1', title: 'Bus comes late', body: 'The Station Road bus was late three times this week.', status: 'open', by_user: '', student_id: students[1].id }]);
      await add('enquiries', [['Aarohi Saini', 'Vikas Saini', 'cls1', 'new'], ['Laksh Jain', 'Neha Jain', 'cls2', 'followup'], ['Zoya Khan', 'Imran Khan', 'cls1', 'followup'], ['Kian Das', 'Rahul Das', 'cls3', 'closed']]
        .map(([child_name, parent_name, class_id, status], i) => ({ id: 'eq' + i, child_name, parent_name, mobile: mobile(), class_id, date: dayFrom(-4 - i), source: 'walkin', status, followup: dayFrom(2 + i) })));
      await add('visitors', [['Harish Gupta', 'Admission enquiry', 'Office'], ['Farida Ansari', 'Fee payment', 'Accounts'], ['Gopal Nair', 'Book delivery', 'Library']]
        .map(([name, purpose, meet], i) => ({ id: 'vs' + i, name, mobile: mobile(), purpose, meet, date: dayFrom(-i), in_time: '10:' + two(10 + i * 7), out_time: '10:' + two(40 + i * 5) })));
      await add('certificates', [{ id: 'cert1', student_id: students[5].id, kind: 'bonafide', number: 'C-0001', date: dayFrom(-12), reason: 'Bank account' }]);
      await add('documents', [{ id: 'doc1', student_id: first.id, kind: 'birth', title: 'Birth certificate', image: picture('📄', 'Birth certificate') }]);

      for (const [username, role, link, name, mob] of [['super', 'super_admin', {}, 'Owner Sir', mobile()], ['admin', 'admin', { staff_id: 'stf01' }, staff[0].name, staff[0].mobile],
        ['teacher', 'teacher', { staff_id: 'stf02' }, staff[1].name, staff[1].mobile], ['staff', 'staff', { staff_id: 'stf19' }, staff[18].name, staff[18].mobile],
        ['driver', 'other', { staff_id: 'stf41' }, staff[40].name, staff[40].mobile], ['demo', 'student', { student_id: first.id }, first.name, mobile()],
        ['parent', 'parent', { guardian_id: first.guardian_id }, guardians[0].name, guardians[0].mobile]]) {
        await DB.insert('users', Object.assign({ id: 'u_' + username, username, role, name, mobile: mob, status: 'active' }, link, await g.Auth.secret('Demo@1234')), q);
      }
    });
    DB.setMeta('lang', keep.lang);
    DB.setMeta('skin', keep.skin);
  }

  g.Seed = { demo, masters, autoTimetable, sessionFor };
})(window);
