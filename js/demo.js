/* demo.js - the demo schools on the Demo side of the switch. Every name and number is made up.
   Dates are counted from today, so attendance, fees and notices always look current. */
(function (g) {
  'use strict';
  const U = g.U;
  const VERSION = 4; /* change it to rebuild the demo on every device */
  /* browser-only:start */
  const PASSWORD = 'Demo@1234';
  /* browser-only:end */

  const BOYS = ['Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Reyansh', 'Krishna', 'Ishaan', 'Kabir', 'Ansh', 'Dhruv', 'Atharv', 'Yash', 'Harsh', 'Kunal', 'Manav', 'Parth', 'Rohan', 'Tanmay', 'Utkarsh', 'Lakshya', 'Aryan', 'Shaurya', 'Devansh', 'Pranav'];
  const GIRLS = ['Aadhya', 'Ananya', 'Diya', 'Saanvi', 'Anika', 'Navya', 'Myra', 'Sara', 'Ira', 'Kiara', 'Riya', 'Ishita', 'Kavya', 'Meher', 'Nisha', 'Pooja', 'Sneha', 'Tanvi', 'Vanya', 'Shreya', 'Avni', 'Jiya', 'Mahi', 'Khushi', 'Tara'];
  const MEN = ['Ramesh', 'Suresh', 'Mahesh', 'Rajesh', 'Sanjay', 'Vijay', 'Anil', 'Sunil', 'Deepak', 'Manoj', 'Ashok', 'Vinod', 'Amit', 'Rakesh', 'Mukesh', 'Dinesh', 'Naresh', 'Prakash', 'Ravi', 'Satish', 'Sandeep', 'Harish'];
  const WOMEN = ['Sunita', 'Anita', 'Kavita', 'Savita', 'Rekha', 'Meena', 'Neelam', 'Seema', 'Geeta', 'Suman', 'Poonam', 'Kiran', 'Mamta', 'Usha', 'Asha', 'Nirmala', 'Sarita', 'Preeti', 'Jyoti', 'Lata', 'Shalini', 'Ritu'];
  const LAST = ['Sharma', 'Verma', 'Gupta', 'Singh', 'Yadav', 'Meena', 'Jain', 'Agarwal', 'Khan', 'Joshi', 'Mehta', 'Nair', 'Reddy', 'Das', 'Patel', 'Choudhary', 'Saini', 'Mishra', 'Kaur', 'Ansari', 'Pillai', 'Bose', 'Thomas', 'Rathore', 'Tiwari'];
  const JOBS = ['Shopkeeper', 'Farmer', 'Engineer', 'Teacher', 'Nurse', 'Tailor', 'Driver', 'Clerk', 'Accountant'];
  const BOOKS = [['Panchatantra Stories', 'Vishnu Sharma'], ['Malgudi Days', 'R. K. Narayan'], ['The Jungle Book', 'Rudyard Kipling'], ['Wings of Fire', 'A. P. J. Abdul Kalam'], ['Godan', 'Premchand'],
    ['Gitanjali', 'Rabindranath Tagore'], ['Akbar and Birbal', 'Folk tales'], ['Discovery of India', 'Jawaharlal Nehru'], ['Tenali Raman', 'Folk tales'], ['My First Atlas', 'School Press'],
    ['Science Is Fun', 'School Press'], ['Hindi Vyakaran', 'School Press'], ['The Room on the Roof', 'Ruskin Bond'], ['Vedic Mathematics', 'B. K. Tirtha']];

  /* staff: [designation, subject or null, how many] */
  const SCHOOLS = [
    {
      id: 'kv', seed: 2026, code: 'KV01', name: 'Gyanodaya Vidyalaya', emoji: '🏫', tagline: 'Learning is light', board: 'CBSE',
      city: 'Jaipur', pincode: '302039', street: 'Sector 4, Vidya Nagar', phone: '9100000000', mail: 'gyanodaya',
      areas: ['Vidya Nagar', 'Shanti Nagar', 'Gandhi Colony', 'Lake Road', 'Station Road', 'Nehru Park', 'Cantonment', 'Railway Colony', 'Rose Garden'],
      years: 5, classes: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'], firstAge: 6, sections: ['A', 'B'], perSection: 12, passed: 6, moved: 2, primary: 5,
      subjects: (ci, sec) => ci < 2 ? ['English', 'Hindi', 'Mathematics'] : ci < 5 ? ['English', 'Hindi', 'Mathematics', 'EVS', 'Computer'] : ci < 8 ? ['English', 'Hindi', 'Mathematics', 'Science', 'Social Science', 'Sanskrit']
        : ci < 10 ? ['English', 'Hindi', 'Mathematics', 'Science', 'Social Science', 'Computer'] : sec === 'A' ? ['English', 'Physics', 'Chemistry', 'Mathematics', 'Biology'] : ['English', 'Accountancy', 'Business Studies', 'Mathematics', 'Economics'],
      staff: [['Principal', null, 1], ['Teacher', 'Physics', 1], ['Teacher', 'Chemistry', 1], ['Teacher', 'Mathematics', 1], ['Teacher', 'Biology', 1], ['Teacher', 'Accountancy', 1], ['Teacher', 'Business Studies', 1], ['Teacher', 'Economics', 1], ['Teacher', 'English', 1],
        ['Teacher', 'English', 2], ['Teacher', 'Hindi', 2], ['Teacher', 'Mathematics', 2], ['Teacher', 'Science', 2], ['Teacher', 'Social Science', 2], ['Teacher', 'Sanskrit', 1], ['Teacher', 'Computer', 2], ['Teacher', 'Sports', 1], ['Teacher', 'Art', 1],
        ['Teacher', 'primary', 10], ['Librarian', null, 1], ['Clerk', null, 3], ['Accountant', null, 1], ['Peon', null, 5], ['Guard', null, 3], ['Driver', null, 1]],
      former: [['Teacher', 2024], ['Clerk', 2025]],
      periods: [['P1', '07:50', '08:30'], ['P2', '08:30', '09:10'], ['P3', '09:10', '09:50'], ['P4', '09:50', '10:30'], ['Lunch', '10:30', '11:00', 1], ['P5', '11:00', '11:40'], ['P6', '11:40', '12:20'], ['P7', '12:20', '13:00'], ['P8', '13:00', '13:40']],
      exams: [['Unit Test 1', 40, 0], ['Half Yearly', 80, 1], ['Unit Test 2', 40, 2], ['Annual Exam', 80, 3]],
      fees: [['Tuition Fee', 'monthly', ci => 600 + 50 * ci], ['Development Fee', 'monthly', () => 500], ['Computer Fee', 'monthly', ci => (ci >= 2 ? 100 : 0)], ['Exam Fee', 'yearly', () => 300], ['Admission Fee', 'once', () => 1000]],
      vehicles: [['RJ14 PA 4101', 'bus', 40, 'Ramesh Saini'], ['RJ14 PB 4102', 'van', 14, 'Salim Khan']],
      routes: [['Cantonment', 0, 600], ['Railway Colony', 0, 500], ['Shanti Nagar', 1, 400]], hostel: true, books: 14
    },
    {
      id: 'sun', seed: 515, code: 'SUN02', name: 'Sunrise Public School', emoji: '🌅', tagline: 'Rise and shine', board: 'ICSE',
      city: 'Lucknow', pincode: '226010', street: 'Gomti Nagar', phone: '9200000000', mail: 'sunrise',
      areas: ['Gomti Nagar', 'Indira Nagar', 'Aliganj', 'Hazratganj', 'Ashiyana', 'Mahanagar'],
      years: 3, classes: ['Nursery', 'LKG', 'UKG', '1', '2', '3', '4', '5'], firstAge: 3, sections: ['A'], perSection: 15, passed: 3, moved: 1, primary: 8,
      subjects: ci => (ci < 3 ? ['English', 'Hindi', 'Mathematics', 'Art'] : ['English', 'Hindi', 'Mathematics', 'EVS', 'Computer', 'General Knowledge']),
      staff: [['Principal', null, 1], ['Teacher', 'primary', 8], ['Teacher', 'Computer', 1], ['Teacher', 'Art', 1], ['Teacher', 'Sports', 1], ['Teacher', 'Hindi', 1], ['Clerk', null, 1], ['Accountant', null, 1], ['Librarian', null, 1], ['Peon', null, 2], ['Driver', null, 1], ['Guard', null, 1]],
      former: [['Teacher', 2025]],
      periods: [['P1', '08:00', '08:40'], ['P2', '08:40', '09:20'], ['P3', '09:20', '10:00'], ['Lunch', '10:00', '10:30', 1], ['P4', '10:30', '11:10'], ['P5', '11:10', '11:50'], ['P6', '11:50', '12:30']],
      exams: [['Unit Test 1', 25, 0], ['Half Yearly', 80, 1], ['Annual Exam', 80, 3]],
      fees: [['Tuition Fee', 'monthly', ci => 900 + 100 * ci], ['Activity Fee', 'quarterly', () => 300], ['Exam Fee', 'yearly', () => 500], ['Admission Fee', 'once', () => 2000]],
      vehicles: [['UP32 AB 2002', 'bus', 30, 'Mohan Lal']],
      routes: [['Indira Nagar', 0, 700], ['Aliganj', 0, 800]], hostel: false, books: 9
    },
    {
      id: 'star', seed: 99, code: 'STAR3', name: 'Little Stars Play School', emoji: '⭐', tagline: 'Little steps, big dreams', board: 'other',
      city: 'Pune', pincode: '411045', street: 'Baner Road', phone: '9300000000', mail: 'littlestars',
      areas: ['Baner', 'Aundh', 'Pashan', 'Balewadi'],
      years: 1, classes: ['Play', 'Nursery', 'LKG', 'UKG'], firstAge: 2, sections: ['A'], perSection: 10, passed: 0, moved: 0, primary: 4,
      subjects: () => ['English', 'Hindi', 'Mathematics', 'Art'],
      staff: [['Principal', null, 1], ['Teacher', 'primary', 4], ['Clerk', null, 1], ['Peon', null, 1], ['Driver', null, 1]],
      former: [],
      periods: [['P1', '09:00', '09:30'], ['P2', '09:30', '10:00'], ['Lunch', '10:00', '10:30', 1], ['P3', '10:30', '11:00'], ['P4', '11:00', '11:30']],
      exams: [['Half Yearly', 50, 1], ['Annual Exam', 50, 3]],
      fees: [['Tuition Fee', 'monthly', ci => 1500 + 100 * ci], ['Activity Fee', 'quarterly', () => 400], ['Admission Fee', 'once', () => 3000]],
      vehicles: [['MH12 CD 3003', 'van', 14, 'Ganesh Patil']],
      routes: [['Aundh', 0, 900], ['Pashan', 0, 900]], hostel: false, books: 5
    }
  ];

  /* the same numbers every time, so the demo does not change under your hands */
  function random(seed) {
    return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const two = n => String(n).padStart(2, '0');
  const date = (y, m, d) => U.ymd(new Date(y, m - 1, d));
  const addDays = (iso, n) => { const x = new Date(iso + 'T00:00'); x.setDate(x.getDate() + n); return U.ymd(x); };
  const picture = text => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="#eef0fb"/><text x="160" y="80" font-size="48" text-anchor="middle">📄</text><text x="160" y="125" font-size="18" text-anchor="middle" fill="#1f2140">' + text + '</text><text x="160" y="170" font-size="26" text-anchor="middle" fill="#c0262d">SAMPLE ONLY</text></svg>');

  /* opts.history also marks some attendance in earlier years. Only the real database asks for it:
     it is far too much to keep inside a browser. */
  function build(spec, index, today, opts) {
    const rnd = random(spec.seed);
    const pick = list => list[Math.floor(rnd() * list.length)];
    const P = spec.id + '-';
    const curY = Number(today.slice(0, 4)) - (today.slice(5, 7) < '04' ? 1 : 0);
    const years = Array.from({ length: spec.years }, (_, i) => curY - spec.years + 1 + i);
    const stamp = new Date().toISOString();
    const T = {}; /* table -> rows */
    const add = (t, row) => { const r = Object.assign({ active: true, created_at: stamp }, row); (T[t] = T[t] || []).push(r); return r; };
    let phones = 0;
    const mobile = () => '9' + (index + 1) + String(++phones).padStart(8, '0');
    const address = () => (1 + Math.floor(rnd() * 90)) + ', ' + pick(spec.areas) + ', ' + spec.city;
    const aadhaar4 = () => '00' + two(Math.floor(rnd() * 100));

    /* ---------- masters ---------- */
    years.forEach(y => add('sessions', { id: P + 'ses' + y, name: y + '-' + String(y + 1).slice(2), start_date: y + '-04-01', end_date: (y + 1) + '-03-31', is_current: y === curY }));
    const sessionId = y => P + 'ses' + y;
    spec.periods.forEach(([name, start_time, end_time, is_break], i) => add('periods', { id: P + 'per' + i, name, start_time, end_time, is_break: !!is_break }));
    const teaching = T.periods.filter(p => !p.is_break);
    spec.exams.forEach(([name, max_marks], i) => add('exam_types', { id: P + 'ex' + i, name, max_marks, order_no: i + 1 }));
    [['A1', 91, 'Outstanding'], ['A2', 81, 'Excellent'], ['B1', 71, 'Very Good'], ['B2', 61, 'Good'], ['C1', 51, 'Fair'], ['C2', 41, 'Average'], ['D', 33, 'Pass'], ['E', 0, 'Needs Improvement']]
      .forEach(([name, min_pct, remark]) => add('grades', { id: P + 'gr' + name, name, min_pct, remark }));
    spec.fees.forEach(([name, freq], i) => add('fee_heads', { id: P + 'fh' + i, name, freq }));
    ['Electricity', 'Water', 'Stationery', 'Repairs', 'Events'].forEach((name, i) => add('expense_heads', { id: P + 'eh' + i, name }));
    [['Casual Leave', 12], ['Sick Leave', 10], ['Earned Leave', 15]].forEach(([name, days], i) => add('leave_types', { id: P + 'lt' + i, name, days }));
    ['Academics', 'Office', 'Support'].forEach((name, i) => add('departments', { id: P + 'dep' + i, name }));
    const DESIGNATION = { Principal: 0, Teacher: 0, Clerk: 1, Accountant: 1, Librarian: 1, Driver: 2, Peon: 2, Guard: 2 };
    Object.keys(DESIGNATION).forEach(name => add('designations', { id: P + 'des' + name, name, department_id: P + 'dep' + DESIGNATION[name] }));
    spec.classes.forEach((name, ci) => add('classes', { id: P + 'c' + ci, name, order_no: ci + 1 }));
    const allSubjects = [...new Set(spec.classes.flatMap((_, ci) => spec.sections.flatMap(sec => spec.subjects(ci, sec))).concat(['Art', 'Sports']))];
    const subjectId = name => P + 'sub' + allSubjects.indexOf(name);
    allSubjects.forEach((name, i) => add('subjects', { id: P + 'sub' + i, name, max_marks: 100 }));

    /* ---------- staff ---------- */
    const staff = [];
    const salaryOf = { Principal: 90000, Teacher: 52000, Librarian: 40000, Accountant: 38000, Clerk: 30000, Driver: 24000, Peon: 18000, Guard: 17000 };
    const person = (designation, subject, left) => {
      const n = staff.length + 1;
      const female = designation === 'Principal' || (designation === 'Teacher' ? rnd() < 0.65 : rnd() < 0.3);
      const first = pick(female ? WOMEN : MEN), last = pick(LAST);
      const name = n === 1 && index === 0 ? 'Meera Sharma' : first + ' ' + last;
      const kind = designation === 'Principal' || designation === 'Teacher' ? 'teacher' : ['Clerk', 'Accountant', 'Librarian'].includes(designation) ? 'office' : 'support';
      const joinY = left ? left - 4 - Math.floor(rnd() * 4) : curY - 1 - Math.floor(rnd() * 10);
      const row = add('staff', { id: P + 'st' + n, emp_code: spec.id.toUpperCase() + String(n).padStart(3, '0'), name, kind, mobile: mobile(), designation_id: P + 'des' + designation, gender: female ? 'female' : 'male',
        dob: date(1970 + Math.floor(rnd() * 26), 1 + Math.floor(rnd() * 12), 1 + Math.floor(rnd() * 27)), join_date: joinY + '-07-01', email: (name.split(' ').join('.') + n + '@' + spec.mail + '.example.com').toLowerCase(),
        qualification: kind === 'teacher' ? pick(['B.Ed', 'M.Sc, B.Ed', 'M.A, B.Ed', 'D.El.Ed']) : kind === 'office' ? 'Graduate' : '10th pass',
        salary: Math.round((salaryOf[designation] + Math.floor(rnd() * 8) * 500) * (index === 0 ? 1.2 : 1) / 500) * 500, address: address(), aadhaar4: aadhaar4(), active: !left });
      /* who to ring in trouble, and the rest a staff record asks for */
      Object.assign(row, { father_name: MEN[(n * 5) % MEN.length] + ' ' + last, emergency_name: (female ? MEN[(n * 3) % MEN.length] : WOMEN[(n * 3) % WOMEN.length]) + ' ' + last,
        emergency_relation: female ? 'Husband' : 'Wife', emergency_mobile: '9' + (index + 1) + '60' + String(n).padStart(6, '0'), blood: ['B+', 'O+', 'A+', 'AB+', 'O-', 'A-'][n % 6],
        appoint_type: n % 9 === 4 ? 'contract' : n % 11 === 6 ? 'probation' : 'permanent', police_verify: n % 13 === 5 ? 'pending' : 'done', perm_address: row.address });
      staff.push({ row, designation, subject, left });
      return row;
    };
    for (const [designation, subject, count] of spec.staff) for (let i = 0; i < count; i++) person(designation, subject);
    for (const [designation, left] of spec.former) if (left > curY - spec.years) person(designation, null, left);
    const byDesignation = d => staff.find(s => s.designation === d && !s.left);

    /* ---------- classes, sections and class teachers ---------- */
    const teachers = staff.filter(s => s.designation === 'Teacher' && !s.left);
    const primaryPool = teachers.filter(s => s.subject === 'primary');
    const senior = teachers.filter(s => s.subject !== 'primary');
    const sections = [];
    let room = 0;
    spec.classes.forEach((cname, ci) => spec.sections.forEach((sec, si) => {
      const primary = ci < spec.primary;
      /* the older classes get subject teachers as class teachers, the youngest get a teacher of their own */
      const top = ci >= 10;
      const teacher = primary ? primaryPool[sections.filter(x => x.primary).length] : top ? senior[sections.filter(x => x.ci >= 10).length] : senior[8 + sections.filter(x => !x.primary && x.ci < 10).length];
      const row = add('sections', { id: P + 's' + ci + sec, class_id: P + 'c' + ci, name: sec, teacher_id: teacher ? teacher.row.id : '', room: 'R' + (101 + room++), capacity: 40 });
      sections.push({ row, ci, sec, si, primary, teacher });
    }));

    /* ---------- timetable: nobody teaches two classes in the same period ---------- */
    for (let day = 1; day <= 6; day++) {
      teaching.forEach((period, pi) => {
        const busy = new Set();
        sections.forEach((s, k) => {
          const list = spec.subjects(s.ci, s.sec);
          let subject = list[(day + pi + k) % list.length];
          /* up to class 10: one games period and one art period a week */
          if (pi === teaching.length - 1 - (k % 3) && s.ci < 10) {
            if (day === 1 + (k % 6)) subject = 'Sports';
            else if (day === 1 + ((k + 3) % 6)) subject = 'Art';
          }
          const free = t => !busy.has(t.row.id);
          const special = ['Sports', 'Art', 'Computer'].includes(subject);
          const teacher = (s.primary && !special && s.teacher && free(s.teacher) && s.teacher)
            || senior.find(t => t.subject === subject && free(t) && (s.ci >= 10 || senior.indexOf(t) >= 8 || special))
            || senior.find(t => t.subject === subject && free(t))
            || (s.teacher && free(s.teacher) && s.teacher)
            || teachers.find(free);
          if (teacher) busy.add(teacher.row.id);
          add('timetable', { id: P + 'tt' + s.ci + s.sec + day + pi, section_id: s.row.id, day: String(day), period_id: period.id, subject_id: subjectId(subject), teacher_id: teacher ? teacher.row.id : '' });
        });
      });
    }

    /* ---------- buses ---------- */
    const busDriver = byDesignation('Driver');
    spec.vehicles.forEach(([number, kind, capacity, driver], i) => {
      const spare = mobile(), own = i === 0 && busDriver; /* the driver who signs in drives the first bus */
      add('vehicles', { id: P + 'v' + i, number, kind, capacity, driver: own ? busDriver.row.name : driver, driver_mobile: own ? busDriver.row.mobile : spare, staff_id: own ? busDriver.row.id : '' });
    });
    /* ---------- other duties: somebody always looks after these ---------- */
    const nth = (d, n) => staff.filter(s => s.designation === d && !s.left)[n || 0];
    [['Morning Assembly', nth('Teacher')], ['Exam In-charge', nth('Teacher')], ['Sports In-charge', nth('Teacher', 1)], ['Discipline In-charge', nth('Teacher', 2)],
      ['Fee Counter', nth('Accountant') || nth('Clerk')], ['Admission Desk', nth('Clerk') || nth('Accountant')], ['Gate Duty', nth('Guard') || nth('Peon')]]
      .forEach(([name, s], i) => { if (s) add('duties', { id: P + 'du' + i, staff_id: s.row.id, name }); });

    spec.routes.forEach(([name, v, fee], i) => add('routes', { id: P + 'r' + i, name, vehicle_id: P + 'v' + v, fee, stops: name + ', ' + spec.areas[0] + ', School' }));

    /* ---------- children and their parents ---------- */
    const pupils = [];
    const newPupil = (ci, sec, lastY, left) => {
      const girl = rnd() < 0.47;
      const joinY = Math.min(lastY, rnd() < 0.8 ? lastY - ci : lastY - Math.floor(rnd() * (ci + 1)));
      pupils.push({ n: pupils.length + 1, ci, sec, lastY, left, joinY, girl, first: pick(girl ? GIRLS : BOYS), last: pick(LAST), ability: 0.45 + rnd() * 0.5 });
    };
    spec.classes.forEach((c, ci) => spec.sections.forEach(sec => { for (let i = 0; i < spec.perSection; i++) newPupil(ci, sec, curY, null); }));
    for (let back = spec.years - 1; back >= 1; back--) {
      for (let i = 0; i < spec.passed; i++) newPupil(spec.classes.length - 1, spec.sections[i % spec.sections.length], curY - back, 'Passed final class');
      for (let i = 0; i < spec.moved; i++) newPupil(1 + Math.floor(rnd() * (spec.classes.length - 2)), spec.sections[i % spec.sections.length], curY - back, 'Parent transferred');
    }
    /* the child who signs in on the demo, and a younger sister or brother, so a parent has two children */
    const star = pupils.find(p => p.ci === Math.min(spec.classes.length - 1, 4) && p.sec === 'A' && !p.left);
    const sibling = pupils.find(p => p.ci === Math.max(0, star.ci - 3) && p.sec === 'A' && !p.left && p !== star);
    const families = new Map();
    pupils.forEach(p => { p.family = p.n; });
    pupils.forEach(p => { if (!p.left && p.n % 11 === 0) { const older = pupils.find(o => !o.left && o.n !== p.n && o.ci > p.ci && o.family === o.n && o.n % 11 !== 0 && o !== star); if (older) { p.family = older.family; p.last = older.last; } } });
    sibling.family = star.family; sibling.last = star.last;
    for (const p of pupils) {
      if (families.has(p.family)) continue;
      const mother = rnd() < 0.3, name = pick(mother ? WOMEN : MEN) + ' ' + p.last;
      families.set(p.family, add('guardians', { id: P + 'g' + p.family, name, relation: mother ? 'mother' : 'father', mobile: mobile(), email: name.split(' ').join('.').toLowerCase() + p.family + '@example.com', occupation: pick(JOBS), address: address(), aadhaar4: aadhaar4() }));
    }
    /* admission numbers go by the year of joining; children who have left come first */
    const leftCount = pupils.filter(p => p.left).length;
    pupils.slice().sort((a, b) => (a.left ? 0 : 1) - (b.left ? 0 : 1) || a.joinY - b.joinY || a.n - b.n).forEach((p, i) => { p.adm = String(101 - leftCount + i + (index ? 0 : 1000)); });
    const rolls = {};
    pupils.slice().sort((a, b) => a.first.localeCompare(b.first) || a.n - b.n).forEach(p => { const key = p.ci + p.sec + (p.left ? 'x' : ''); p.roll = rolls[key] = (rolls[key] || 0) + 1; });
    for (const p of pupils) {
      const parent = families.get(p.family);
      const age = spec.firstAge + p.ci + (curY - p.lastY);
      p.route = !p.left && p.n % 7 === 4 ? P + 'r' + (p.n % spec.routes.length) : '';
      p.row = add('students', { id: P + 'stu' + p.n, name: p.first + ' ' + p.last, section_id: P + 's' + p.ci + p.sec, guardian_id: parent.id, adm_no: p.adm, roll_no: p.roll, gender: p.girl ? 'female' : 'male',
        dob: addDays((curY - age - 1) + '-04-01', Math.floor(rnd() * 364)), blood: pick(['A+', 'A+', 'B+', 'B+', 'O+', 'O+', 'AB+', 'A-', 'B-', 'O-']), category: pick(['GEN', 'GEN', 'GEN', 'OBC', 'OBC', 'SC', 'ST', 'EWS']),
        route_id: p.route, address: parent.address, pincode: spec.pincode.slice(0, 4) + two(1 + (p.family % 20)), aadhaar4: aadhaar4(), pen: String(10000000000 + index * 100000 + p.n), apaar: String(900000000000 + index * 100000 + p.n),
        join_date: p.joinY + '-04-' + two(1 + p.n % 10), active: !p.left });
    }
    if (today.slice(5) !== '02-29') star.row.dob = (curY - spec.firstAge - star.ci) + today.slice(4); /* a birthday today */

    /* What the admission form asks besides: the other parent, a guardian here and there, whom to call,
       health and the school before. A generator of its own, so that everything else stays as it was. */
    const more = random(spec.seed + 7);
    const any = list => list[Math.floor(more() * list.length)];
    let extra = 0;
    const newMobile = () => '9' + (index + 1) + '50' + String(++extra).padStart(6, '0');
    const STUDIES = ['Graduate', 'B.A', 'B.Com', 'B.Sc', '12th pass', '10th pass', 'M.A', 'Diploma'];
    const atWork = g => {
      g.qualification = any(STUDIES);
      if (!['Engineer', 'Teacher', 'Nurse', 'Clerk', 'Accountant'].includes(g.occupation)) return;
      g.job_title = { Engineer: 'Site engineer', Teacher: 'Teacher', Nurse: 'Staff nurse', Clerk: 'Office clerk', Accountant: 'Accounts officer' }[g.occupation];
      g.office_address = any(spec.areas) + ', ' + spec.city;
      g.office_phone = newMobile();
    };
    const parentsOf = new Map();
    for (const [family, first] of families) {
      atWork(first);
      const own = { [first.relation]: first };
      if (family % 7 !== 3) {
        const relation = first.relation === 'mother' ? 'father' : 'mother', name = any(relation === 'mother' ? WOMEN : MEN) + ' ' + first.name.split(' ').pop();
        const other = add('guardians', { id: P + 'h' + family, name, relation, mobile: newMobile(), email: name.split(' ').join('.').toLowerCase() + family + '.' + relation + '@example.com', occupation: relation === 'mother' ? any(['Homemaker', 'Teacher', 'Nurse', 'Tailor', 'Clerk', 'Accountant']) : any(JOBS), address: first.address });
        atWork(other);
        own[relation] = other;
      }
      if (family % 17 === 5) {
        const kinship = any(['Grandfather', 'Uncle']), name = any(MEN) + ' ' + first.name.split(' ').pop();
        own.guardian = add('guardians', { id: P + 'k' + family, name, relation: 'guardian', kinship, mobile: newMobile(), occupation: any(['Retired', 'Farmer', 'Shopkeeper']), address: first.address });
      }
      parentsOf.set(family, own);
    }
    const yearsOld = d => Number(today.slice(0, 4)) - Number(d.slice(0, 4)) - (today.slice(5) < d.slice(5) ? 1 : 0);
    for (const p of pupils) {
      const row = p.row, own = parentsOf.get(p.family), age = yearsOld(row.dob);
      row.father_id = own.father ? own.father.id : '';
      row.mother_id = own.mother ? own.mother.id : '';
      row.local_guardian_id = own.guardian ? own.guardian.id : '';
      row.lives_with = own.guardian ? 'guardian' : own.father && own.mother ? 'both' : own.mother ? 'mother' : 'father';
      row.nationality = 'Indian';
      row.birth_place = more() < 0.8 ? spec.city : any(['Delhi', 'Agra', 'Nagpur', 'Indore', 'Bhopal']);
      row.mother_tongue = spec.city === 'Pune' ? any(['Marathi', 'Marathi', 'Hindi']) : 'Hindi';
      row.height_cm = Math.round(Math.min(176, 76 + age * 5.8 + more() * 8));
      row.weight_kg = Math.round((8 + age * 2.6 + more() * 5) * 10) / 10;
      if (p.n % 13 === 6) {
        const [alert, history] = any([['Peanut allergy', 'Allergic to peanuts. Call a parent if there is a rash.'], ['Asthma', 'Carries an inhaler in the school bag.'], ['Dust allergy', 'Sneezing and watery eyes in dusty rooms.'], ['Wears glasses', 'Short sight. Should sit in a front row.']]);
        row.health_alert = alert;
        row.medical_history = history;
      }
      row.emergency_name = any(MEN.concat(WOMEN)) + ' ' + any(LAST);
      row.emergency_relation = any(['Uncle', 'Aunt', 'Neighbour', 'Grandfather', 'Grandmother']);
      row.emergency_mobile = newMobile();
      row.pickup = row.route_id ? 'School bus' : any(['Parent', 'Parent', 'Grandfather', 'Auto rickshaw', 'Walks home']);
      if (p.ci > 0 && p.n % 5 === 2) {
        row.prev_school = any(['St. Mary School', 'Bal Vidya Mandir', 'City Public School', 'Saraswati Shishu Mandir']);
        row.prev_class = spec.classes[p.ci - 1];
        row.prev_tc_no = 'TC/' + p.joinY + '/' + (100 + p.n);
        row.prev_tc_date = p.joinY + '-03-28';
      }
      row.consent = true;
      row.consent_date = row.join_date;
    }

    const studying = pupils.filter(p => !p.left);
    const yearsOf = p => years.filter(y => y >= p.joinY && y <= p.lastY && p.ci - (p.lastY - y) >= 0);

    /* ---------- holidays, events and attendance ---------- */
    const calendar = [['Summer Break', 5, 15, 45, 'holiday'], ['Independence Day', 8, 15, 0, 'holiday'], ['Teachers Day', 9, 5, 0, 'event'], ['Gandhi Jayanti', 10, 2, 0, 'holiday'], ['Parent-Teacher Meeting', 10, 17, 0, 'ptm'],
      ['Science Exhibition', 11, 14, 0, 'event'], ['Annual Sports Day', 12, 18, 0, 'event'], ['Christmas', 12, 25, 0, 'holiday'], ['Winter Break', 12, 31, 10, 'holiday'], ['Parent-Teacher Meeting', 1, 16, 0, 'ptm'], ['Annual Day', 1, 22, 0, 'event'], ['Republic Day', 1, 26, 0, 'holiday'], ['Annual Exam', 3, 8, 12, 'exam']];
    const holidays = new Set();
    for (const y of years) calendar.forEach(([title, m, d, len, kind], i) => {
      const day = date(m < 4 ? y + 1 : y, m, d), end = len ? addDays(day, len) : '';
      add('events', { id: P + 'ev' + y + '_' + i, title, date: day, end_date: end, kind });
      if (kind === 'holiday') for (let k = 0; k <= len; k++) holidays.add(addDays(day, k));
    });
    const days = [];
    for (let back = 0; days.length < 30 && back < 200; back++) { /* today too, so the front page looks busy */
      const d = addDays(today, -back);
      if (new Date(d + 'T00:00').getDay() !== 0 && !holidays.has(d)) days.push(d);
    }
    days.reverse().forEach(d => {
      for (const p of studying) { if (d === today && p.row.section_id === star.row.section_id) continue; /* left for the demo teacher to mark */
        const x = rnd(), usual = p.n % 23 === 0 ? 0.72 : 0.93; add('student_attendance', { id: P + 'a' + p.n + '_' + d, student_id: p.row.id, date: d, status: x < usual ? 'P' : x < 0.96 ? 'A' : x < 0.985 ? 'L' : 'H' }); }
      for (const s of staff) if (!s.left) { const x = rnd(); add('staff_attendance', { id: P + 'b' + s.row.id + d, staff_id: s.row.id, date: d, status: x < 0.94 ? 'P' : x < 0.97 ? 'L' : 'A' }); }
    });

    /* ---------- exams and marks ---------- */
    const examDate = (kind, y) => [date(y, 7, 20), date(y, 9, 14), date(y + 1, 1, 11), date(y + 1, 3, 8)][kind];
    const held = (kind, y) => examDate(kind, y) <= addDays(today, -7);
    for (const y of years) {
      spec.exams.forEach(([, max, kind], e) => {
        if (y === curY) { /* date sheets of this year */
          spec.classes.forEach((c, ci) => {
            const subs = [...new Set(spec.sections.flatMap(sec => spec.subjects(ci, sec)))];
            subs.forEach((name, k) => add('exam_schedule', { id: P + 'es' + e + '_' + ci + '_' + k, exam_type_id: P + 'ex' + e, class_id: P + 'c' + ci, subject_id: subjectId(name), date: addDays(examDate(kind, y), k + Math.floor(k / 6)), time: '09:00', session_id: sessionId(y) }));
          });
        }
        if (y < curY && e !== spec.exams.length - 1) return; /* earlier years keep the annual result */
        if (y === curY && !held(kind, y)) return;
        for (const p of pupils) {
          if (!yearsOf(p).includes(y)) continue;
          const ci = p.ci - (p.lastY - y);
          spec.subjects(ci, p.sec).forEach((name, k) => add('marks', { id: P + 'm' + p.n + '_' + y + '_' + e + '_' + k, student_id: p.row.id, exam_type_id: P + 'ex' + e, subject_id: subjectId(name),
            score: Math.max(0, Math.min(max, Math.round(max * (p.ability + (rnd() - 0.5) * 0.24)))), max_marks: max, session_id: sessionId(y), section_id: P + 's' + ci + p.sec }));
        }
      });
    }

    /* ---------- fees ---------- */
    spec.classes.forEach((c, ci) => spec.fees.forEach(([, , amount], h) => { if (amount(ci)) for (const y of years) add('fee_structure', { id: P + 'fs' + ci + '_' + h + '_' + y, class_id: P + 'c' + ci, fee_head_id: P + 'fh' + h, amount: amount(ci), session_id: sessionId(y) }); }));
    for (const p of studying) if (p.n % 29 === 5 || p === sibling) add('concessions', { id: P + 'con' + p.n, student_id: p.row.id, amount: 3 * spec.fees[0][2](p.ci), reason: p === sibling ? 'Sibling discount' : 'Merit scholarship', session_id: sessionId(curY) });
    const rate = (ci, freq) => spec.fees.reduce((n, f) => n + (f[1] === freq ? f[2](ci) : 0), 0);
    const paid = [], monthStart = today.slice(0, 8) + '01';
    const quarters = y => [[y, 4], [y, 7], [y, 10], [y + 1, 1]];
    for (const p of pupils) {
      const route = p.route ? T.routes.find(r => r.id === p.route) : null;
      for (const y of yearsOf(p)) {
        const ci = p.ci - (p.lastY - y);
        const dayOfMonth = 5 + Math.floor(rnd() * 15);
        const amounts = quarters(y).map((q, k) => 3 * (rate(ci, 'monthly') + (route ? route.fee : 0)) + rate(ci, 'quarterly') + (k === 0 ? rate(ci, 'yearly') + (y === p.joinY ? rate(ci, 'once') : 0) : 0));
        let left = Infinity;
        if (y === curY) { /* this year: never more than what is due so far, and some children still owe */
          const owed = g.Calc.ledger({ student: p.row, classId: P + 'c' + ci, session: T.sessions[T.sessions.length - 1], heads: T.fee_heads, structure: T.fee_structure, payments: [], concessions: T.concessions || [], route, today });
          const share = p.n % 19 === 7 ? 0.35 : p.n % 8 === 3 ? 0.67 : 1;
          left = Math.round(Math.max(0, owed.due - owed.concession) * share / 10) * 10;
          if (p === star) left = Math.max(0, left - 3 * rate(ci, 'monthly')); /* the demo child has something to pay */
        }
        const lastDue = y === curY ? quarters(y).filter(([qy, qm]) => date(qy, qm, dayOfMonth) <= today).length - 1 : -1;
        quarters(y).forEach(([qy, qm], k) => {
          let day = date(qy, qm, dayOfMonth);
          if (day > today) return;
          /* some families pay late, so money comes in this month too */
          if (k === lastDue && p.n % 13 === 6 && day < monthStart) day = [addDays(today, -(p.n % 12)), monthStart].sort()[1];
          const amount = Math.min(amounts[k], left);
          left -= amount;
          if (amount > 0) paid.push({ p, date: day, amount, note: 'Quarter ' + (k + 1) + ', ' + y + '-' + String(y + 1).slice(2) });
        });
      }
    }
    paid.sort((a, b) => a.date.localeCompare(b.date) || a.p.n - b.p.n).forEach((x, i) => {
      const m = rnd();
      add('payments', { id: P + 'pay' + i, receipt_no: 'R-' + String(i + 1).padStart(5, '0'), student_id: x.p.row.id, date: x.date, amount: x.amount, mode: m < 0.15 ? 'cash' : m < 0.72 ? 'upi' : m < 0.96 ? 'bank' : 'cheque', note: x.note, cancelled: false });
    });

    /* ---------- salaries and expenses ---------- */
    const months = [];
    for (let y = years[0], m = 4; date(y, m, 28) <= today; m === 12 ? (y++, m = 1) : m++) months.push([y, m]);
    for (const [y, m] of months) {
      const month = y + '-' + two(m), fy = m < 4 ? y - 1 : y;
      for (const s of staff) {
        if (s.row.join_date.slice(0, 7) > month || (s.left && month >= s.left + '-04')) continue;
        const basic = Math.round(s.row.salary / Math.pow(1.03, curY - fy) / 100) * 100, allowance = Math.round(basic * 0.4 / 100) * 100, deduction = Math.round(basic * 0.1 / 100) * 100;
        add('salaries', { id: P + 'sal' + s.row.id + month, staff_id: s.row.id, month, basic, allowance, deduction, net: basic + allowance - deduction, paid_date: month + '-28', mode: 'bank' });
      }
      const scale = spec.perSection * spec.classes.length * spec.sections.length / 100;
      [[0, 8000, 'Electricity Board'], [1, 1200, 'Water Department'], [2, 2500, 'Lotus Stationers'], [3, 3500, 'City Carpenters'], [4, 3000, 'Sports Emporium']].forEach(([head, base, payee]) => {
        if (head > 1 && rnd() > 0.5) return;
        add('expenses', { id: P + 'exp' + month + head, date: month + '-' + two(5 + head * 4), expense_head_id: P + 'eh' + head, amount: Math.round(base * scale * (0.8 + rnd() * 0.5) / 10) * 10, paid_to: payee, mode: 'bank', txn_id: 'UTR' + month.replace('-', '') + head + String(1000 + ((m * 37 + head * 911) % 9000)) });
      });
    }

    /* ---------- office ---------- */
    const activeStaff = staff.filter(s => !s.left);
    for (let i = 0; i < 6 * spec.years; i++) {
      const s = activeStaff[(i * 7 + 3) % activeStaff.length], from = addDays(today, -20 - i * 41);
      add('leaves', { id: P + 'lvs' + i, person: 'staff', staff_id: s.row.id, leave_type_id: P + 'lt' + (i % 3), from_date: from, to_date: addDays(from, i % 3), reason: i % 2 ? 'Fever' : 'Family function', status: i % 9 === 8 ? 'rejected' : 'approved', decided_by: 'admin' + (index ? index + 1 : '') });
    }
    add('leaves', { id: P + 'lvp1', person: 'student', student_id: star.row.id, leave_type_id: P + 'lt1', from_date: addDays(today, 1), to_date: addDays(today, 2), reason: 'Fever', status: 'pending' });
    add('leaves', { id: P + 'lvp2', person: 'staff', staff_id: activeStaff[2].row.id, leave_type_id: P + 'lt0', from_date: addDays(today, 6), to_date: addDays(today, 6), reason: 'Family function', status: 'pending' });

    [['Annual exam date sheet is out', 'See the Date sheet page.', 'all', 1, true], ['Parent-Teacher Meeting this Saturday', 'Saturday, 10 am, school hall.', 'parents', 3, true],
      ['Please pay the fee for this quarter', '', 'parents', 5], ['Return library books before the month ends', '', 'students', 6], ['Staff meeting on Friday', '', 'staff', 2],
      ['Send question papers to the exam in-charge', '', 'teachers', 4], ['Admissions are open for the new session', '', 'all', 9]]
      .forEach(([title, body, audience, ago, pinned], i) => add('notices', { id: P + 'nt' + i, title, body, audience, date: addDays(today, -ago), pinned: !!pinned }));

    const HOMEWORK = ['Tables of 2 and 3', 'Write five sentences', 'Draw your house', 'Read chapter 5', 'Practice sums page 42', 'Name parts of a computer'];
    sections.forEach((s, k) => {
      const list = spec.subjects(s.ci, s.sec);
      for (let j = 0; j < 2; j++) {
        add('homework', { id: P + 'hw' + k + '_' + j, section_id: s.row.id, subject_id: subjectId(list[(k + j * 2) % list.length]), title: HOMEWORK[(k + j * 3) % HOMEWORK.length], assigned: addDays(today, -1 - j), due: addDays(today, 2 + j), teacher_id: s.row.teacher_id });
      }
      /* an evening class online; example.com can never be anyone's real meeting */
      add('online_classes', { id: P + 'oc' + k, section_id: s.row.id, subject_id: subjectId(list[k % list.length]), teacher_id: s.row.teacher_id, date: today, start_time: '16:00', link: 'https://meet.example.com/class-' + (k + 1), note: 'Revision for the unit test' });
    });

    /* an older lesson with its recording and questions under it, and a short test with a few answers in */
    sections.slice(0, 4).forEach((s, k) => {
      const list = spec.subjects(s.ci, s.sec), kids = studying.filter(p => p.row.section_id === s.row.id).map(p => p.row.id);
      if (kids.length < 5) return;
      const old = P + 'ocp' + k, day = addDays(today, -2);
      add('online_classes', { id: old, section_id: s.row.id, subject_id: subjectId(list[(k + 1) % list.length]), teacher_id: s.row.teacher_id, date: day, start_time: '16:00', link: 'https://meet.example.com/class-' + (k + 1), recording: 'https://video.example.com/lesson-' + (k + 1), note: 'Doubt clearing' });
      kids.slice(0, 4).forEach((id, i) => add('class_joins', { id: P + 'cj' + k + '_' + i, online_class_id: old, student_id: id, date: day }));
      add('doubts', { id: P + 'db' + k + 'a', online_class_id: old, student_id: kids[0], question: 'Can you explain the second example again?', answer: 'Yes. I have put it step by step in the lesson notes.', answered_by: s.teacher ? s.teacher.row.name : '', date: day });
      add('doubts', { id: P + 'db' + k + 'b', online_class_id: old, student_id: kids[1], question: 'Which page is the homework on?', date: addDays(day, 1) });
      const quiz = P + 'qz' + k;
      add('quizzes', { id: quiz, section_id: s.row.id, subject_id: subjectId(list[k % list.length]), title: 'Quick check', questions: { list: [{ q: 'Which number comes just after 99?', a: ['100', '101', '98'] }, { q: 'How many days are there in a week?', a: ['5', '7', '6'] }] }, last_date: addDays(today, 3), released: false });
      add('quiz_keys', { id: P + 'qk' + k, quiz_id: quiz, answer_key: '0,1' });
      kids.slice(2, 5).forEach((id, i) => add('quiz_answers', { id: P + 'qa' + k + '_' + i, quiz_id: quiz, student_id: id, answers: i === 2 ? '0,0' : '0,1', date: addDays(today, -1) }));
    });

    BOOKS.slice(0, spec.books).forEach(([title, author], i) => add('books', { id: P + 'bk' + i, title, author, copies: 3 + (i * 5) % 8, shelf: 'S' + (1 + i % 4) }));
    for (let i = 0; i < Math.round(studying.length / 8); i++) {
      const p = studying[(i * 13 + 2) % studying.length], out = addDays(today, -40 + (i % 20) * 2), due = addDays(out, 14);
      const returned = i % 3 ? [addDays(out, 9 + (i % 12)), addDays(today, -1)].sort()[0] : '';
      const late = returned > due ? Math.round((new Date(returned) - new Date(due)) / 864e5) : 0; /* one rupee a day */
      add('issues', { id: P + 'is' + i, book_id: P + 'bk' + (i % spec.books), student_id: p.row.id, issue_date: out, due_date: due, return_date: returned, fine: late });
    }
    [['Chalk box', 'box', 4, 10], ['Duster', 'pcs', 18, 5], ['Register', 'pcs', 40, 20], ['Football', 'pcs', 6, 2], ['First-aid kit', 'pcs', 3, 2], ['Chair', 'pcs', studying.length + 20, studying.length]]
      .forEach(([name, unit, qty, min_qty], i) => add('items', { id: P + 'it' + i, name, unit, qty, min_qty }));
    add('stock_moves', { id: P + 'mv0', item_id: P + 'it0', date: addDays(today, -9), qty: -6, note: 'Given to classrooms' });
    add('stock_moves', { id: P + 'mv1', item_id: P + 'it2', date: addDays(today, -40), qty: 20, note: 'New purchase' });

    add('complaints', { id: P + 'cp0', title: 'Bus comes late', body: 'The Station Road bus was late three times this week.', student_id: studying[1].row.id, status: 'open', by_user: '' });
    ['new', 'followup', 'followup', 'admitted', 'closed', 'new'].forEach((status, i) => {
      const last = pick(LAST);
      add('enquiries', { id: P + 'eq' + i, child_name: pick(i % 2 ? BOYS : GIRLS) + ' ' + last, parent_name: pick(MEN) + ' ' + last, mobile: mobile(), class_id: P + 'c' + (i % Math.min(3, spec.classes.length)), date: addDays(today, -2 - i * 3), source: ['walkin', 'phone', 'online', 'reference'][i % 4], status, followup: addDays(today, 2 + i) });
    });
    for (let i = 0; i < 6; i++) add('visitors', { id: P + 'vs' + i, name: pick(i % 3 ? MEN : WOMEN) + ' ' + pick(LAST), mobile: mobile(), purpose: ['Admission enquiry', 'Fee payment', 'Book delivery'][i % 3], meet: ['Office', 'Accounts', 'Library'][i % 3], date: addDays(today, -Math.floor(i / 2)), in_time: '10:' + two(5 + i * 7), out_time: '10:' + two(30 + i * 4) });

    pupils.filter(p => p.left).forEach((p, i) => add('certificates', { id: P + 'tc' + p.n, student_id: p.row.id, kind: 'tc', number: 'TC-' + (p.lastY + 1) + '-' + String(i + 1).padStart(3, '0'), date: (p.lastY + 1) + '-03-31', reason: p.left }));
    add('certificates', { id: P + 'bf0', student_id: star.row.id, kind: 'bonafide', number: 'C-' + curY + '-001', date: addDays(today, -12), reason: 'Bank account' });
    add('documents', { id: P + 'doc0', student_id: star.row.id, kind: 'birth', title: 'Birth certificate', image: picture('Birth certificate') });

    if (spec.hostel) {
      [['B1', 'boys'], ['B2', 'boys'], ['G1', 'girls'], ['G2', 'girls']].forEach(([name, kind], i) => add('rooms', { id: P + 'rm' + i, name, kind, capacity: 4 }));
      studying.filter(p => p.ci >= 6 && p.n % 17 === 0).slice(0, 8).forEach((p, i, all) => add('allocations', { id: P + 'al' + i, student_id: p.row.id, room_id: P + 'rm' + ((p.girl ? 2 : 0) + Math.floor(all.slice(0, i).filter(x => x.girl === p.girl).length / 4)), from_date: curY + '-04-05' }));
    }
    T.audit_log = [];

    /* ---------- twelve school days in December of each earlier year ---------- */
    if (opts && opts.history) {
      const again = random(spec.seed + 1009); /* its own numbers, so everything above stays the same */
      for (const y of years) {
        if (y === curY) continue;
        const days = [];
        for (let d = y + '-12-01'; days.length < 12; d = addDays(d, 1)) if (new Date(d + 'T00:00').getDay() !== 0 && !holidays.has(d)) days.push(d);
        for (const d of days) {
          for (const p of pupils) if (yearsOf(p).includes(y)) { const x = again(), usual = p.n % 23 === 0 ? 0.72 : 0.93; add('student_attendance', { id: P + 'a' + p.n + '_' + d, student_id: p.row.id, date: d, status: x < usual ? 'P' : x < 0.96 ? 'A' : x < 0.985 ? 'L' : 'H' }); }
          for (const s of staff) if (s.row.join_date <= d && (!s.left || y < s.left)) { const x = again(); add('staff_attendance', { id: P + 'b' + s.row.id + d, staff_id: s.row.id, date: d, status: x < 0.94 ? 'P' : x < 0.97 ? 'L' : 'A' }); }
        }
      }
    }

    /* ---------- the school and its logins ---------- */
    const school = { id: spec.id, name: spec.name, code: spec.code, tagline: spec.tagline, logo_emoji: spec.emoji, board: spec.board, udise: '00000000000', affiliation: '0000000',
      principal: byDesignation('Principal').row.name, phone: spec.phone, email: 'office@' + spec.mail + '.example.com', address: spec.street + ', ' + spec.city, pincode: spec.pincode, whatsapp: spec.phone, active: true, created_at: stamp };
    const n = index ? String(index + 1) : '';
    const staffLogin = d => (byDesignation(d) || byDesignation('Teacher')).row;
    const classTeacher = sections.find(s => s.row.id === star.row.section_id).teacher || teachers[0];
    const parent = families.get(star.family);
    const logins = [['admin', 'admin', staffLogin('Principal'), 'staff_id'], ['teacher', 'teacher', classTeacher.row, 'staff_id'], ['staff', 'staff', staffLogin(byDesignation('Accountant') ? 'Accountant' : 'Clerk'), 'staff_id'],
      ['driver', 'other', staffLogin('Driver'), 'staff_id'], ['demo', 'student', star.row, 'student_id'], ['parent', 'parent', parent, 'guardian_id']];
    const users = logins.map(([username, role, who, link]) => ({ id: P + 'u' + username, username: username + n, role, name: who.name, mobile: who.mobile || mobile(), school_id: spec.id, [link]: who.id, status: 'active', active: true, created_at: stamp }));
    /* the demo teacher made the tests of her own class, so she can give out their marks */
    for (const z of T.quizzes || []) if (sections.some(x => x.row.id === z.section_id && x.teacher === classTeacher)) z.by_user = P + 'uteacher';

    return { school, users, tables: T };
  }

  /* browser-only:start */
  /* everything the demo side needs: schools, logins and each school's records */
  async function make() {
    const secret = await g.Auth.secret(PASSWORD); /* one shared salt: the password is public anyway */
    const today = U.today();
    const out = { schools: [], users: [{ id: 'demo-owner', username: 'super', role: 'super_admin', name: 'Owner Sir', mobile: '9000000000', school_id: null, status: 'active', active: true, created_at: new Date().toISOString() }], data: {} };
    SCHOOLS.forEach((spec, i) => {
      const b = build(spec, i, today);
      out.schools.push(b.school);
      out.users.push(...b.users);
      out.data[spec.id] = b.tables;
    });
    out.users = out.users.map(u => Object.assign(u, secret));
    return out;
  }
  /* browser-only:end */

  g.Demo = { build, VERSION, SCHOOLS }; /* build: one school, used by the server too */
  /* browser-only:start */
  Object.assign(g.Demo, { make, PASSWORD }); /* the server has no use for these, so its copy leaves them out */
  /* browser-only:end */
})(typeof globalThis !== 'undefined' ? globalThis : this);
