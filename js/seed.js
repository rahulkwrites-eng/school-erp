/* seed.js - the ready-made lists a new school starts with (periods, exams, grades, fee types...).
   Ids are left to the database, so every school gets its own set. The demo schools are in demo.js. */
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
    await base('sessions', [s]);
    await base('periods', [['P1', '08:00', '08:40'], ['P2', '08:40', '09:20'], ['P3', '09:20', '10:00'], ['Lunch', '10:00', '10:30', true], ['P4', '10:30', '11:10'], ['P5', '11:10', '11:50'], ['P6', '11:50', '12:30']]
      .map(([name, start_time, end_time, is_break]) => ({ name, start_time, end_time, is_break: !!is_break })));
    await base('exam_types', [['Unit Test 1', 25], ['Half Yearly', 80], ['Annual Exam', 80]].map(([name, max_marks], i) => ({ name, max_marks, order_no: i + 1 })));
    await base('grades', [['A1', 91, 'Outstanding'], ['A2', 81, 'Excellent'], ['B1', 71, 'Very Good'], ['B2', 61, 'Good'], ['C1', 51, 'Fair'], ['C2', 41, 'Average'], ['D', 33, 'Pass'], ['E', 0, 'Needs Improvement']]
      .map(([name, min_pct, remark]) => ({ name, min_pct, remark })));
    await base('fee_heads', [['Tuition Fee', 'monthly'], ['Exam Fee', 'yearly'], ['Activity Fee', 'quarterly'], ['Admission Fee', 'once']].map(([name, freq]) => ({ name, freq })));
    await base('expense_heads', ['Electricity', 'Stationery', 'Repairs', 'Water', 'Events'].map(name => ({ name })));
    await base('leave_types', [['Casual Leave', 12], ['Sick Leave', 10], ['Earned Leave', 15]].map(([name, days]) => ({ name, days })));
    await base('departments', ['Academics', 'Office', 'Support'].map(name => ({ name })));
    const dep = n => (DB.all('departments')[n - 1] || {}).id || '';
    await base('designations', [['Principal', 1], ['Teacher', 1], ['Clerk', 2], ['Accountant', 2], ['Librarian', 2], ['Driver', 3], ['Conductor', 3], ['Peon', 3], ['Guard', 3]].map(([name, d]) => ({ name, department_id: dep(d) })));
    await base('events', [['Independence Day', y + '-08-15'], ['Gandhi Jayanti', y + '-10-02'], ['Christmas', y + '-12-25'], ['Republic Day', (y + 1) + '-01-26'], ['Ambedkar Jayanti', y + '-04-14']]
      .map(([title, date]) => ({ title, date, kind: 'holiday' })));
  }

  g.Seed = { masters, sessionFor };
})(window);
