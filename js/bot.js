/* bot.js - reads WhatsApp-style messages and does the work.
   The same file runs in the practice chat (browser) and in the server function.
   Every command checks the sender's role first, because the server uses a key
   that is allowed to see everything. */
(function (g) {
  'use strict';
  const S = g.SCHEMA, C = g.Calc, I = g.I18N;
  /* people type फ़ीस and फीस, and phones store one letter in two ways; compare them as the same */
  const tidy = s => String(s ?? '').normalize('NFD').replace(/[\u093C\u200B-\u200D]/g, '').normalize('NFC');
  const words = s => tidy(s).split(' ');
  const norm = s => tidy(s).trim().toLowerCase();
  /* the Hindi way to type each command, used in help and in the practice buttons */
  const HINDI = { help: 'मदद', my: 'मेरा', info: 'जानकारी', find: 'खोजो', 'present all': 'हाज़िर सब', absent: 'गैरहाज़िर', half: 'आधा दिन', attendance: 'हाज़िरी', fees: 'फीस', pay: 'जमा', dues: 'बकाया', marks: 'अंक', result: 'रिज़ल्ट',
    'add student': 'जोड़ो बच्चा', 'add teacher': 'जोड़ो शिक्षक', 'add notice': 'जोड़ो सूचना', 'add homework': 'जोड़ो होमवर्क', 'add subject': 'जोड़ो विषय', 'add enquiry': 'जोड़ो पूछताछ', update: 'बदलो',
    'disable student': 'बंद बच्चा', 'delete student': 'हटाओ बच्चा', 'list students': 'सूची बच्चे', homework: 'होमवर्क', timetable: 'समयसारणी', notices: 'सूचना', holidays: 'छुट्टियाँ', lang: 'भाषा' };
  const HINDI_KEYS = Object.keys(HINDI).sort((a, b) => b.length - a.length);
  const typed = (lang, command) => {
    if (lang !== 'hi') return command;
    const k = HINDI_KEYS.find(x => command === x || command.startsWith(x + ' '));
    if (!k) return command;
    return HINDI[k] + command.slice(k.length).replace(/\bparent\b/, 'अभिभावक').replace(/\bmaths\b/i, 'गणित');
  };

  const VERBS = {
    help: words('help menu madad मदद hi hello hey namaste namaskar नमस्ते start commands'),
    yes: words('yes y haan han ha हाँ हां हा ok okay confirm ji जी'),
    no: words('no n nahi nahin na नहीं cancel radd'),
    lang: words('lang language bhasha भाषा'),
    list: words('list show dikhao dikha suchi सूची दिखाओ'),
    add: words('add new jodo jod banao जोड़ो जोड़ें नया'),
    delete: words('delete del remove hatao mitao हटाओ मिटाओ'),
    disable: words('disable off band बंद'),
    enable: words('enable on chalu चालू'),
    update: words('update change edit badlo बदलो'),
    present: words('present haazir hazir upasthit हाज़िर हाजिर उपस्थित'),
    absent: words('absent gairhazir gairhaazir anupasthit अनुपस्थित गैरहाज़िर गैरहाजिर'),
    leave: words('leave chutti छुट्टी'),
    half: words('half halfday adha aadha आधा हाफ़ हाफ'),
    attendance: words('attendance hazri haziri haajri हाज़िरी हाजिरी उपस्थिति'),
    fees: words('fees fee feez फीस शुल्क shulk'),
    pay: words('pay jama जमा receive'),
    dues: words('dues due baki baaki bakaya बकाया pending'),
    marks: words('marks mark ank अंक'),
    result: words('result results report रिज़ल्ट रिजल्ट परिणाम'),
    find: words('find search khojo dhundo खोजो ढूंढो'),
    info: words('info student details jankari जानकारी'),
    holidays: words('holidays holiday chuttiyan छुट्टियाँ छुट्टियां'),
    notices: words('notices notice suchna सूचना'),
    homework: words('homework hw होमवर्क गृहकार्य'),
    timetable: words('timetable tt routine समयसारणी'),
    my: words('my mera meri मेरा मेरी')
  };
  const TYPES = {
    students: words('student students bachcha bachche bacche बच्चा बच्चे छात्र विद्यार्थी'),
    guardians: words('parent parents guardian abhibhavak अभिभावक'),
    teachers: words('teacher teachers shikshak शिक्षक'),
    staff: words('staff karamchari कर्मचारी'),
    classes: words('class classes kaksha कक्षा'),
    sections: words('section sections'),
    subjects: words('subject subjects vishay विषय'),
    notices: words('notice notices suchna सूचना'),
    holidays: words('holiday holidays chutti छुट्टी'),
    events: words('event events'),
    homework: words('homework hw होमवर्क गृहकार्य'),
    fee_structure: words('fee fees फीस'),
    fee_heads: words('feehead feeheads'),
    departments: words('department departments'),
    designations: words('designation designations'),
    expense_heads: words('expensehead expenseheads'),
    leave_types: words('leavetype leavetypes'),
    books: words('book books kitab किताब'),
    routes: words('route routes'),
    vehicles: words('vehicle vehicles bus'),
    enquiries: words('enquiry enquiries inquiry पूछताछ'),
    visitors: words('visitor visitors'),
    expenses: words('expense expenses kharcha खर्च'),
    items: words('item items saman सामान'),
    exam_types: words('exam exams परीक्षा'),
    periods: words('period periods'),
    grades: words('grade grades'),
    rooms: words('room rooms'),
    sessions: words('session sessions')
  };
  const MODES = { cash: words('cash nakad नकद'), upi: words('upi gpay phonepe paytm online'), bank: words('bank neft transfer'), cheque: words('cheque check चेक') };
  const AUDIENCE = Object.assign({ admin: null, super_admin: null }, g.Calc.AUDIENCE);
  const SUBJECT_ALIAS = { maths: 'mathematics', math: 'mathematics', ganit: 'mathematics', गणित: 'mathematics', angrezi: 'english', अंग्रेज़ी: 'english', हिन्दी: 'hindi', हिंदी: 'hindi', vigyan: 'science', विज्ञान: 'science' };
  const lookup = (table, w) => Object.keys(table).find(k => table[k].includes(norm(w))) || null;

  const text = (lang, key, vars) => I.tl(lang, 'bot_' + key, vars);
  const DIGIT_BASES = [0x0966, 0x09E6, 0x0A66, 0x0AE6, 0x0B66, 0x0BE6, 0x0C66, 0x0CE6, 0x0D66, 0x06F0, 0x0660];
  const toAscii = s => s.replace(/[\u0966-\u096F\u09E6-\u09EF\u0A66-\u0A6F\u0AE6-\u0AEF\u0B66-\u0B6F\u0BE6-\u0BEF\u0C66-\u0C6F\u0CE6-\u0CEF\u0D66-\u0D6F\u06F0-\u06F9\u0660-\u0669]/g,
    ch => { const c = ch.codePointAt(0); const b = DIGIT_BASES.find(x => c >= x && c <= x + 9); return String(c - b); });
  const fits = (type, v) => new RegExp(S.PATTERN[type], 'u').test(v);
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const pad = n => String(n).padStart(2, '0');
  const niceDate = (ctx, s) => { const [y, m, d] = String(s).split('-').map(Number); return d + ' ' + I.tl(ctx.lang, 'mon' + m) + ' ' + y; };
  const plusDays = (s, n) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const weekdayOf = s => new Date(s + 'T12:00:00Z').getUTCDay();

  const no = (ctx, key, vars) => ({ reply: '⚠️ ' + ctx.say(key, vars), ok: false });
  const denied = ctx => ({ reply: '🔒 ' + ctx.say('noperm'), ok: false });
  const usage = (ctx, example) => no(ctx, 'missing', { example });
  const yes = reply => ({ reply, ok: true });
  const lines = (ctx, list, max) => list.slice(0, max || 25).join('\n') + (list.length > (max || 25) ? '\n' + ctx.say('more', { n: list.length - (max || 25) }) : '');
  const may = (ctx, entity, action) => S.can(ctx.user.role, entity, action);
  const family = ctx => ctx.user.role === 'parent' || ctx.user.role === 'student';

  /* ---------- who may see which records ---------- */
  async function mine(ctx) {
    if (ctx._mine) return ctx._mine;
    const u = ctx.user;
    let students = [];
    if (u.role === 'student' && u.student_id) students = [await ctx.db.get('students', u.student_id)].filter(Boolean);
    if (u.role === 'parent' && u.guardian_id) {
      /* father, mother, guardian and first contact all see the child */
      const found = new Map();
      for (const column of C.PARENT_LINKS) for (const s of await ctx.db.list('students', { [column]: u.guardian_id })) found.set(s.id, s);
      students = [...found.values()].filter(s => s.active !== false);
    }
    const sections = students.map(s => s.section_id), classes = [];
    for (const id of sections) { const s = await ctx.db.get('sections', id); if (s) classes.push(s.class_id); }
    return (ctx._mine = { students, ids: students.map(s => s.id), sections, classes });
  }
  async function visible(ctx, entity) {
    const role = ctx.user.role;
    if (!may(ctx, entity, 'r')) return null;
    const def = S.E[entity];
    const rows = await ctx.db.list(entity, {});
    if (def.own === 'audience') {
      if (!AUDIENCE[role] || role === 'staff') return rows;
      const classes = family(ctx) ? (await mine(ctx)).classes : null;
      return rows.filter(r => g.Calc.meantFor(role, r, classes));
    }
    if (!S.ownOnly(role, entity)) return rows;
    const m = await mine(ctx);
    const rule = {
      self_student: r => m.ids.includes(r.id),
      student_id: r => m.ids.includes(r.student_id),
      section_id: r => m.sections.includes(r.section_id),
      class_id: r => m.classes.includes(r.class_id),
      staff_id: r => !!ctx.user.staff_id && r.staff_id === ctx.user.staff_id,
      self_staff: r => r.id === ctx.user.staff_id,
      guardian: r => r.id === ctx.user.guardian_id || m.students.some(s => C.isParentOf(s, r.id)),
      route_vehicle: () => false,
      by_user: r => r.by_user === ctx.user.id,
      leave: r => r.by_user === ctx.user.id || m.ids.includes(r.student_id) || (!!ctx.user.staff_id && r.staff_id === ctx.user.staff_id)
    }[def.own];
    return rule ? rows.filter(rule) : [];
  }

  async function label(ctx, entity, r) {
    if (!r) return '—';
    if (entity === 'students') return r.name + ' (' + r.adm_no + ')';
    if (entity === 'staff') return r.name + ' (' + r.emp_code + ')';
    if (entity === 'sections') { const c = await ctx.db.get('classes', r.class_id); return (c ? c.name : '?') + '-' + r.name; }
    if (entity === 'fee_structure') {
      const c = await ctx.db.get('classes', r.class_id), h = await ctx.db.get('fee_heads', r.fee_head_id);
      return ctx.tl('class') + ' ' + (c ? c.name : '?') + ' · ' + (h ? ctx.tv(h.name) : '?') + ' ' + I.money(r.amount);
    }
    if (entity === 'events') return niceDate(ctx, r.date) + ' · ' + ctx.tv(r.title);
    if (entity === 'timetable' || entity === 'payments') return r.receipt_no || r.id;
    return ctx.tv(r.title || r.name || r.number || r.child_name || r.id);
  }

  /* a switched-off class takes nobody new (forNew); work for the children still in it goes on */
  async function findSection(ctx, token, forNew) {
    const want = norm(token).replace(/class|kaksha|कक्षा/g, '').replace(/[\s\-_.]/g, '');
    if (!want) return null;
    const classes = await ctx.db.list('classes', {});
    const takesNew = s => s.active !== false && (classes.find(c => c.id === s.class_id) || {}).active !== false;
    const busy = new Set(forNew ? [] : (await ctx.db.list('students', {})).filter(s => s.active !== false).map(s => s.section_id));
    const sections = (await ctx.db.list('sections', {})).filter(s => takesNew(s) || busy.has(s.id));
    const name = s => norm((classes.find(c => c.id === s.class_id) || {}).name);
    let hit = sections.filter(s => (name(s) + norm(s.name)).replace(/[\s\-_.]/g, '') === want);
    if (!hit.length) hit = sections.filter(s => name(s).replace(/[\s\-_.]/g, '') === want);
    return hit.length === 1 ? hit[0] : null;
  }
  const findClass = async (ctx, token) => {
    const want = norm(token).replace(/class|kaksha|कक्षा/g, '').trim();
    return (await ctx.db.list('classes', {})).find(c => norm(c.name) === want) || null;
  };

  /* records that match what was typed; only among those the sender may see */
  async function matches(ctx, entity, key, kind) {
    let rows = await visible(ctx, entity);
    if (!rows) return [];
    if (kind) rows = rows.filter(r => r.kind === kind);
    const k = norm(key);
    if (!k) return [];
    if (entity === 'sections') { const s = await findSection(ctx, key); return s ? rows.filter(r => r.id === s.id) : []; }
    const exact = { students: ['adm_no', 'name'], staff: ['emp_code', 'mobile', 'name'], guardians: ['mobile', 'name'], events: ['date', 'title'], certificates: ['number'] }[entity] || ['name', 'title'];
    for (const f of exact) { const hit = rows.filter(r => norm(r[f]) === k); if (hit.length) return hit; }
    if (k.length < 3) return [];
    return rows.filter(r => norm(r.name).includes(k) || norm(r.title).includes(k) || norm(r.child_name).includes(k));
  }
  /* {rec} or {out: reply saying why not} */
  async function one(ctx, entity, key, kind) {
    const hit = await matches(ctx, entity, key, kind);
    if (hit.length === 1) return { rec: hit[0] };
    if (!hit.length) return { out: no(ctx, 'notfound', { what: key || ctx.tl(S.E[entity].one) }) };
    const names = [];
    for (const r of hit) names.push('• ' + await label(ctx, entity, r));
    return { out: { reply: ctx.say('many') + '\n' + lines(ctx, names, 10), ok: false } };
  }

  async function refsOf(ctx, entity, id) {
    const out = [];
    for (const { entity: other, field } of S.REFS[entity] || []) {
      const n = (await ctx.db.list(other, { [field]: id })).length;
      if (n) out.push(n + ' × ' + ctx.tl(S.E[other].label));
    }
    return out;
  }
  async function clash(ctx, entity, row, skipId) {
    const rows = (await ctx.db.list(entity, {})).filter(r => r.id !== skipId);
    if (entity === 'students' && C.rollTaken(rows, Object.assign({ id: skipId }, row))) return row.roll_no;
    for (const f of S.E[entity].fields) {
      if (f.u && row[f.n] !== undefined && row[f.n] !== '' && rows.some(r => norm(r[f.n]) === norm(row[f.n]))) return row[f.n];
    }
    for (const group of S.E[entity].uniq || []) {
      if (group.every(n => row[n] !== undefined && row[n] !== '') && rows.some(r => group.every(n => norm(r[n]) === norm(row[n])))) {
        const shown = []; /* say "1 B", never the internal id of the class */
        for (const n of group) {
          const f = S.E[entity].fields.find(x => x.n === n);
          shown.push(f && f.type === 'ref' ? await label(ctx, f.ref, await ctx.db.get(f.ref, row[n])) : row[n]);
        }
        return shown.join(' ');
      }
    }
    return null;
  }
  async function add(ctx, entity, row) {
    const rec = await ctx.db.insert(entity, Object.assign({ id: newId(), active: true, created_at: new Date().toISOString() }, row));
    return rec;
  }
  const nextNumber = async (ctx, table, field, prefix, width, floor) => {
    const top = (await ctx.db.list(table, {})).reduce((n, r) => { const m = String(r[field] || '').match(/(\d+)$/); return m ? Math.max(n, Number(m[1])) : n; }, floor || 0);
    return prefix + String(top + 1).padStart(width, '0');
  };

  /* ---------- numbers about one child ---------- */
  async function sessionNow(ctx) {
    const list = (await ctx.db.list('sessions', {})).filter(x => x.active !== false);
    return list.find(x => x.is_current) || list[0] || null;
  }
  /* marks of the running year; a child with none yet shows the latest year that has some */
  function ofYear(marks, year) {
    const now = marks.filter(m => !year || !m.session_id || m.session_id === year.id);
    if (now.length || !marks.length) return now;
    const last = marks.slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
    return marks.filter(m => m.session_id === last.session_id);
  }
  async function ledger(ctx, s) {
    const section = await ctx.db.get('sections', s.section_id);
    return C.ledger({ student: s, classId: section ? section.class_id : '', session: await sessionNow(ctx), heads: await ctx.db.list('fee_heads', {}),
      structure: await ctx.db.list('fee_structure', {}), payments: await ctx.db.list('payments', { student_id: s.id }),
      concessions: await ctx.db.list('concessions', { student_id: s.id }), certificates: await ctx.db.list('certificates', { student_id: s.id }), route: s.route_id ? await ctx.db.get('routes', s.route_id) : null, today: ctx.today,
      sessions: await ctx.db.list('sessions', {}), enrolments: await ctx.db.list('enrolments', { student_id: s.id }), sections: await ctx.db.list('sections', {}),
      school: (await ctx.db.list('school', {}))[0], extras: await ctx.db.list('student_fees', { student_id: s.id }), refunds: await ctx.db.list('refunds', { student_id: s.id }), classes: await ctx.db.list('classes', {}), issues: await ctx.db.list('issues', { student_id: s.id }) });
  }
  /* a teacher writes only for their own classes, here as in the app */
  async function teachesChild(ctx, s, subjectId) {
    if (ctx.user.role !== 'teacher') return true;
    return C.teaches({ staffId: ctx.user.staff_id, sectionId: s.section_id, subjectId, sections: await ctx.db.list('sections', {}), timetable: await ctx.db.list('timetable', {}) });
  }
  /* attendance: the class teacher of the child's section, or an admin */
  async function classTeacherOfChild(ctx, s) {
    if (ctx.user.role !== 'teacher') return true;
    return C.isClassTeacher({ staffId: ctx.user.staff_id, sectionId: s.section_id, sections: await ctx.db.list('sections', {}) });
  }
  /* notices and the like that only their writer (or the office head) may change */
  const othersWrote = (ctx, entity, rec) => (S.E[entity].mineToEdit || []).includes(ctx.user.role) && rec.by_user !== ctx.user.id;
  async function attText(ctx, s) {
    const year = await sessionNow(ctx);
    const rows = (await ctx.db.list('student_attendance', { student_id: s.id })).filter(r => !year || (r.date >= year.start_date && r.date <= year.end_date));
    const month = C.attendance(rows.filter(r => r.date.startsWith(ctx.today.slice(0, 7))));
    return '🙋 ' + ctx.say('att', { name: s.name, percent: C.attendance(rows).percent, p: month.present, a: month.absent, l: month.leave, h: month.half });
  }
  async function feeText(ctx, s) {
    const l = await ledger(ctx, s);
    return '💰 ' + ctx.say('balance', { name: s.name, balance: I.money(l.balance), due: I.money(l.due), paid: I.money(l.paid) }) + (l.concession ? ' · ' + ctx.tl('concession') + ': ' + I.money(l.concession) : '');
  }
  async function resultText(ctx, s) {
    const marks = ofYear(await ctx.db.list('marks', { student_id: s.id }), await sessionNow(ctx));
    const exams = (await ctx.db.list('exam_types', {})).filter(e => marks.some(m => m.exam_type_id === e.id)).sort((a, b) => b.order_no - a.order_no);
    if (!exams.length) return ctx.say('noresult', { name: s.name });
    const mine1 = marks.filter(m => m.exam_type_id === exams[0].id);
    const out = ['📄 ' + ctx.say('result', { name: s.name, exam: ctx.tv(exams[0].name) })];
    for (const m of mine1) out.push('• ' + ctx.tv((await ctx.db.get('subjects', m.subject_id) || {}).name) + ': ' + (C.gradeOnly(m) ? m.grade : (m.absent ? ctx.tl('absentShort') : C.markParts(m).got) + '/' + C.markParts(m).max));
    const r = C.result(mine1, await ctx.db.list('grades', {}));
    out.push(ctx.say('total', { got: r.got, max: r.max, percent: r.percent, grade: r.grade }));
    return out.join('\n');
  }
  async function card(ctx, s) {
    const out = ['🧒 *' + s.name + '* (' + s.adm_no + ')', ctx.tl('class') + ' ' + await label(ctx, 'sections', await ctx.db.get('sections', s.section_id)) + (s.roll_no ? ' · ' + ctx.tl('rollNo') + ' ' + s.roll_no : '')];
    const gd = may(ctx, 'guardians', 'r') && s.guardian_id ? await ctx.db.get('guardians', s.guardian_id) : null;
    if (gd) out.push('👨‍👩‍👧 ' + gd.name + ' · ' + gd.mobile);
    if (may(ctx, 'student_attendance', 'r')) out.push(await attText(ctx, s));
    if (may(ctx, 'payments', 'r')) out.push(await feeText(ctx, s));
    if (s.active === false) out.push('🚫 ' + ctx.tl('disabled'));
    return out.join('\n');
  }

  /* one child, or every child of a parent when no number is given */
  async function each(ctx, key, fn, example) {
    if (!key && family(ctx)) {
      const kids = (await mine(ctx)).students;
      if (!kids.length) return no(ctx, 'notfound', { what: ctx.tl('student') });
      const out = [];
      for (const s of kids) out.push(await fn(ctx, s));
      return yes(out.join('\n\n'));
    }
    if (!key) return usage(ctx, example);
    const found = await one(ctx, 'students', key);
    return found.out || yes(await fn(ctx, found.rec));
  }

  /* ---------- help ---------- */
  async function help(ctx) {
    const list = [];
    const line = (show, example, key) => { if (show) list.push('• *' + typed(ctx.lang, example) + '* — ' + ctx.say(key)); };
    const fam = family(ctx);
    line(fam, 'my', 'h_my');
    line(may(ctx, 'students', 'r') && !fam, 'info 101', 'h_info');
    line(may(ctx, 'students', 'r') && !fam, 'find Riya', 'h_find');
    line(may(ctx, 'student_attendance', 'c'), 'present all 1A', 'h_presentall');
    line(may(ctx, 'student_attendance', 'c'), 'absent 101 102', 'h_absent');
    line(may(ctx, 'student_attendance', 'c'), 'half 101', 'h_half');
    line(may(ctx, 'student_attendance', 'r'), fam ? 'attendance' : 'attendance 101', 'h_att');
    line(may(ctx, 'payments', 'r'), fam ? 'fees' : 'fees 101', 'h_fees');
    line(may(ctx, 'payments', 'c'), 'pay 101 500 upi', 'h_pay');
    line(may(ctx, 'payments', 'r') && !S.ownOnly(ctx.user.role, 'payments'), 'dues', 'h_dues');
    line(may(ctx, 'marks', 'c'), 'marks 101 maths 45', 'h_marks');
    line(may(ctx, 'marks', 'r'), fam ? 'result' : 'result 101', 'h_result');
    line(may(ctx, 'students', 'c'), 'add student Riya, 1A, Sunil, 9876543210', 'h_addstudent');
    line(may(ctx, 'staff', 'c'), 'add teacher Neha, 9876543211', 'h_addteacher');
    line(may(ctx, 'notices', 'c'), 'add notice Sports day on Friday', 'h_addnotice');
    line(may(ctx, 'homework', 'c'), 'add homework 1A, Maths, Page 12', 'h_addhw');
    line(may(ctx, 'subjects', 'c'), 'add subject Science', 'h_addmaster');
    line(may(ctx, 'students', 'u'), 'update 101 parent 9876543210', 'h_update');
    line(may(ctx, 'students', 'u'), 'disable student 101', 'h_disable');
    line(may(ctx, 'students', 'd'), 'delete student 101', 'h_delete');
    line(!fam, 'list students 1A', 'h_list');
    line(true, 'homework', 'h_homework');
    line(true, 'timetable' + (fam ? '' : ' 1A'), 'h_timetable');
    line(true, 'notices', 'h_notices');
    line(true, 'holidays', 'h_holidays');
    line(true, 'lang hi', 'h_lang');
    return yes('*' + ctx.say('help') + '*\n' + list.join('\n'));
  }

  /* ---------- lists ---------- */
  async function listType(ctx, typeWord, filter) {
    let entity = lookup(TYPES, typeWord);
    if (!entity) return usage(ctx, 'list students 1A');
    let kind = null;
    if (entity === 'teachers') { entity = 'staff'; kind = 'teacher'; }
    if (entity === 'holidays') { entity = 'events'; kind = 'holiday'; }
    let rows = await visible(ctx, entity);
    if (!rows) return denied(ctx);
    rows = rows.filter(r => r.active !== false && (!kind || r.kind === kind));
    if (entity === 'events') rows = rows.filter(r => (r.end_date || r.date) >= ctx.today).sort((a, b) => a.date.localeCompare(b.date));
    if (entity === 'notices') rows.sort((a, b) => String(b.date).localeCompare(a.date));
    if (entity === 'students' && filter) {
      const sec = await findSection(ctx, filter);
      if (!sec) return no(ctx, 'notfound', { what: filter });
      rows = rows.filter(r => r.section_id === sec.id).sort((a, b) => (a.roll_no || 999) - (b.roll_no || 999));
    }
    const out = [];
    for (const r of rows.slice(0, 25)) out.push('• ' + await label(ctx, entity, r));
    if (rows.length > 25) out.push(ctx.say('more', { n: rows.length - 25 }));
    return yes('*' + ctx.tl(S.E[entity].label) + '* (' + rows.length + ')\n' + (out.join('\n') || ctx.say('empty')));
  }

  async function homework(ctx, args) {
    let rows = await visible(ctx, 'homework');
    if (!rows) return denied(ctx);
    if (args.length) { const sec = await findSection(ctx, args.join('')); if (!sec) return no(ctx, 'notfound', { what: args.join(' ') }); rows = rows.filter(r => r.section_id === sec.id); }
    rows = rows.filter(r => r.active !== false).sort((a, b) => String(b.assigned).localeCompare(a.assigned)).slice(0, 10);
    const out = [];
    for (const r of rows) out.push('✏️ ' + await label(ctx, 'sections', await ctx.db.get('sections', r.section_id)) + ' · ' + ctx.tv((await ctx.db.get('subjects', r.subject_id) || {}).name) + ': ' + r.title + ' (' + niceDate(ctx, r.due) + ')');
    return yes(out.join('\n') || ctx.say('empty'));
  }

  async function timetable(ctx, args) {
    if (!may(ctx, 'timetable', 'r')) return denied(ctx);
    let sectionIds = [];
    if (args.length) { const sec = await findSection(ctx, args.join('')); if (!sec) return no(ctx, 'notfound', { what: args.join(' ') }); sectionIds = [sec.id]; }
    else if (family(ctx)) sectionIds = (await mine(ctx)).sections;
    else return usage(ctx, 'timetable 1A');
    if (family(ctx)) sectionIds = sectionIds.filter(id => (ctx._mine.sections || []).includes(id));
    const day = weekdayOf(ctx.today) || 1;
    const periods = (await ctx.db.list('periods', {})).filter(p => p.active !== false).sort((a, b) => a.start_time.localeCompare(b.start_time));
    const out = [];
    for (const id of sectionIds) {
      out.push('🗓️ *' + await label(ctx, 'sections', await ctx.db.get('sections', id)) + '* · ' + ctx.tl('wd' + day));
      const slots = (await ctx.db.list('timetable', { section_id: id })).filter(x => x.day === String(day));
      for (const p of periods) {
        const slot = slots.find(x => x.period_id === p.id);
        out.push(p.start_time + ' ' + (p.is_break ? '🍱 ' + ctx.tv(p.name) : slot ? ctx.tv((await ctx.db.get('subjects', slot.subject_id) || {}).name) : '—'));
      }
    }
    return yes(out.join('\n') || ctx.say('empty'));
  }

  /* ---------- attendance, marks, fees ---------- */
  async function mark(ctx, status, args) {
    if (!may(ctx, 'student_attendance', 'c')) return denied(ctx);
    let list = args.join(' ').split(/[\s,]+/).filter(Boolean);
    if (!list.length) return usage(ctx, 'absent 101 102');
    if (!/\d/.test(args.join('')) && !['all', 'sab', 'सब', 'सभी'].includes(norm(list[0]))) list = [args.join(' ')]; /* a child's full name */
    let chosen = [];
    const missing = [];
    if (['all', 'sab', 'सब', 'सभी'].includes(norm(list[0]))) {
      const sec = await findSection(ctx, list.slice(1).join(''));
      if (!sec) return usage(ctx, 'present all 1A');
      chosen = (await ctx.db.list('students', { section_id: sec.id })).filter(s => s.active !== false);
    } else {
      const students = (await ctx.db.list('students', {})).filter(s => s.active !== false);
      for (const key of list) {
        const hit = students.filter(s => norm(s.adm_no) === norm(key) || (list.length === 1 && key.length >= 3 && norm(s.name).includes(norm(key))));
        if (hit.length === 1) chosen.push(hit[0]); else missing.push(key);
      }
    }
    if (!chosen.length) return no(ctx, 'notfound', { what: missing.join(', ') || list.join(' ') });
    for (const s of chosen) if (!(await classTeacherOfChild(ctx, s))) return denied(ctx);
    for (const s of chosen) {
      const old = (await ctx.db.list('student_attendance', { student_id: s.id, date: ctx.today }))[0];
      if (old) { if (old.status !== status) await ctx.db.update('student_attendance', old.id, { status }); }
      else await add(ctx, 'student_attendance', { student_id: s.id, date: ctx.today, status });
    }
    const names = chosen.length > 8 ? String(chosen.length) : chosen.map(s => s.name).join(', ');
    const out = ['✅ ' + ctx.say('marked', { status: ctx.tl('o_' + status), names })];
    if (missing.length) out.push('⚠️ ' + ctx.say('notfound', { what: missing.join(', ') }));
    const holiday = (await ctx.db.list('events', {})).find(e => e.kind === 'holiday' && e.active !== false && ctx.today >= e.date && ctx.today <= (e.end_date || e.date));
    if (holiday || weekdayOf(ctx.today) === 0) out.push('ℹ️ ' + ctx.say('holidaywarn', { name: holiday ? ctx.tv(holiday.title) : ctx.tl('wd0') }));
    return yes(out.join('\n'));
  }

  async function marksEntry(ctx, args) {
    if (!may(ctx, 'marks', 'c')) return denied(ctx);
    const example = 'marks 101 maths 45';
    const at = args.findIndex((w, i) => i > 1 && /^\d{1,4}(\.\d{1,2})?$/.test(w));
    if (at < 0) return usage(ctx, example);
    const found = await one(ctx, 'students', args[0]);
    if (found.out) return found.out;
    const word = norm(args.slice(1, at).join(' '));
    const want = SUBJECT_ALIAS[word] || word;
    const subjects = (await ctx.db.list('subjects', {})).filter(s => s.active !== false);
    const subject = subjects.find(s => norm(s.name) === want || norm(ctx.tv(s.name)) === word) || subjects.find(s => want.length >= 3 && norm(s.name).startsWith(want));
    if (!subject) return no(ctx, 'notfound', { what: word });
    const exams = (await ctx.db.list('exam_types', {})).filter(e => e.active !== false).sort((a, b) => a.order_no - b.order_no);
    const examWord = norm(args.slice(at + 1).join(' '));
    let exam = examWord ? exams.find(e => norm(e.name).includes(examWord)) : null;
    if (examWord && !exam) return no(ctx, 'notfound', { what: examWord });
    const year = await sessionNow(ctx);
    const inYear = m => !year || !m.session_id || m.session_id === year.id;
    if (!exam) {
      const all = (await ctx.db.list('marks', { student_id: found.rec.id })).filter(inYear);
      exam = exams.slice().reverse().find(e => all.some(m => m.exam_type_id === e.id)) || exams[0];
    }
    if (!exam) return no(ctx, 'notfound', { what: ctx.tl('exam') });
    const kidClass = (await ctx.db.get('sections', found.rec.section_id) || {}).class_id;
    const paper = (await ctx.db.list('exam_schedule', { class_id: kidClass, exam_type_id: exam.id, subject_id: subject.id })).filter(inYear)[0];
    const score = Number(args[at]), max = C.outOf(exam, paper);
    if (score > max) return no(ctx, 'badvalue', { value: score + ' / ' + max });
    if (!(await teachesChild(ctx, found.rec, subject.id))) return denied(ctx);
    const old = (await ctx.db.list('marks', { student_id: found.rec.id, exam_type_id: exam.id, subject_id: subject.id })).filter(inYear)[0];
    if (old) await ctx.db.update('marks', old.id, { score, max_marks: max, absent: false });
    else await add(ctx, 'marks', Object.assign({ student_id: found.rec.id, exam_type_id: exam.id, subject_id: subject.id, score, max_marks: max, section_id: found.rec.section_id }, year ? { session_id: year.id } : {}));
    return yes('💯 ' + ctx.say('markssaved', { name: found.rec.name, subject: ctx.tv(subject.name), score, max, exam: ctx.tv(exam.name) }));
  }

  async function payAsk(ctx, args) {
    if (!may(ctx, 'payments', 'c')) return denied(ctx);
    const [key, amount, modeWord] = args;
    if (!key || !amount || !fits('money', amount) || Number(amount) <= 0 || Number(amount) > 1000000) return usage(ctx, 'pay 101 500 upi');
    const mode = modeWord ? lookup(MODES, modeWord) : 'cash';
    if (!mode) return no(ctx, 'badvalue', { value: modeWord });
    const found = await one(ctx, 'students', key);
    if (found.out) return found.out;
    ctx.state.pending = { cmd: 'pay', student: found.rec.id, amount: Number(amount), mode, at: Date.now() };
    return yes('❓ ' + ctx.say('confirmpay', { amount: I.money(amount), name: found.rec.name, adm: found.rec.adm_no, mode: ctx.tl('o_' + mode) }));
  }
  async function payNow(ctx, p) {
    if (!may(ctx, 'payments', 'c')) return denied(ctx);
    const s = await ctx.db.get('students', p.student);
    if (!s) return no(ctx, 'notfound', { what: ctx.tl('student') });
    const receipt_no = await nextNumber(ctx, 'payments', 'receipt_no', 'R-', 5);
    /* money not in hand waits until someone allowed to has seen it in the bank */
    const status = p.mode === 'cash' || ['super_admin', 'admin'].includes(ctx.user.role) || ctx.user.confirm_pay ? 'confirmed' : 'pending';
    await add(ctx, 'payments', { receipt_no, student_id: s.id, date: ctx.today, amount: p.amount, mode: p.mode, cancelled: false, for_month: ctx.today.slice(0, 7), status });
    const l = await ledger(ctx, s);
    return yes('💰 ' + ctx.say('paid', { no: receipt_no, amount: I.money(p.amount), name: s.name, balance: I.money(l.balance) }));
  }

  async function dues(ctx) {
    if (!may(ctx, 'payments', 'r') || S.ownOnly(ctx.user.role, 'payments')) return denied(ctx);
    /* children who left but still owe are asked too */
    const students = await ctx.db.list('students', {});
    /* read the money tables once, not once per child */
    const [sessions, heads, structure, payments, concessions, certificates, routes, sections, enrolments, schools, extras, refunds, classes, issues] = await Promise.all(['sessions', 'fee_heads', 'fee_structure', 'payments', 'concessions', 'certificates', 'routes', 'sections', 'enrolments', 'school', 'student_fees', 'refunds', 'classes', 'issues'].map(t => ctx.db.list(t, {})));
    const session = sessions.find(x => x.is_current && x.active !== false) || sessions.find(x => x.active !== false);
    const rows = students.map(s => ({ s, l: C.ledger({ student: s, classId: (sections.find(x => x.id === s.section_id) || {}).class_id, session, heads, structure, payments, concessions, certificates, route: routes.find(r => r.id === s.route_id), today: ctx.today, sessions, enrolments, sections, school: schools[0], extras, refunds, classes, issues }) }))
      .filter(x => x.l.balance > 0).sort((a, b) => b.l.balance - a.l.balance);
    if (!rows.length) return yes('🎉 ' + ctx.say('nodues'));
    const total = rows.reduce((n, x) => n + x.l.balance, 0);
    return yes('*' + ctx.say('dues') + '* (' + rows.length + ' · ' + I.money(total) + ')\n' + lines(ctx, rows.map(x => '• ' + x.s.name + ' (' + x.s.adm_no + ') — ' + I.money(x.l.balance)), 10));
  }

  /* ---------- add ---------- */
  function parseDate(ctx, token) {
    const t1 = norm(token);
    if (['today', 'aaj', 'आज'].includes(t1)) return ctx.today;
    if (['tomorrow', 'kal', 'कल'].includes(t1)) return plusDays(ctx.today, 1);
    let y, m, d, x;
    if ((x = t1.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [, y, m, d] = x.map(Number);
    else if ((x = t1.match(/^(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{4}))?$/))) {
      d = Number(x[1]); m = Number(x[2]);
      y = x[3] ? Number(x[3]) : Number(ctx.today.slice(0, 4)) + (m < Number(ctx.today.slice(5, 7)) ? 1 : 0);
    } else return null;
    const date = new Date(Date.UTC(y, m - 1, d));
    if (date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
    return y + '-' + pad(m) + '-' + pad(d);
  }

  async function addType(ctx, typeWord, rest) {
    let entity = lookup(TYPES, typeWord);
    if (!entity) return usage(ctx, 'add student Riya, 1A, Sunil, 9876543210');
    let kind = null;
    if (entity === 'teachers') { entity = 'staff'; kind = 'teacher'; }
    if (entity === 'holidays') { entity = 'events'; kind = 'holiday'; }
    if (!may(ctx, entity, 'c')) return denied(ctx);
    const p = rest.split(/[,|،]/).map(x => x.trim()).filter(Boolean);
    const done = async (row, extra) => {
      const bad = await clash(ctx, entity, row);
      if (bad !== null) return no(ctx, 'clash', { value: bad });
      const rec = await add(ctx, entity, row);
      return yes('🎉 ' + ctx.say('added', { what: await label(ctx, entity, rec) }) + (extra ? '\n' + extra : ''));
    };
    const nameOk = v => fits('name', v), textOk = v => v && v.length <= 100;

    if (entity === 'students') {
      const [name, cls, parent, mobileRaw] = p;
      const mobile = String(mobileRaw || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
      if (!name || !cls || !parent || !mobile) return usage(ctx, 'add student Riya, 1A, Sunil, 9876543210');
      if (!nameOk(name)) return no(ctx, 'badvalue', { value: name });
      if (!nameOk(parent)) return no(ctx, 'badvalue', { value: parent });
      if (!fits('mobile', mobile)) return no(ctx, 'badvalue', { value: mobileRaw });
      const sec = await findSection(ctx, cls, true);
      if (!sec) return no(ctx, 'notfound', { what: cls });
      let guardian = (await ctx.db.list('guardians', { mobile }))[0];
      if (!guardian) guardian = await add(ctx, 'guardians', { name: parent, relation: 'guardian', mobile });
      const adm_no = C.nextAdm(await ctx.db.list('students', {})); /* the same rule as the admission form */
      const roll_no = C.nextRoll(await ctx.db.list('students', { section_id: sec.id }), sec.id);
      return done({ name, section_id: sec.id, guardian_id: guardian.id, adm_no, roll_no, join_date: ctx.today }, '👨‍👩‍👧 ' + guardian.name + ' · ' + mobile);
    }
    if (entity === 'guardians') {
      const [name, mobile] = p;
      if (!name || !mobile || !nameOk(name) || !fits('mobile', mobile)) return usage(ctx, 'add parent Sunil Sharma, 9876543210');
      return done({ name, relation: 'guardian', mobile });
    }
    if (entity === 'staff') {
      const [name, mobile, type] = p;
      const example = kind ? 'add teacher Neha Verma, 9876543211' : 'add staff Ravi Kumar, 9876543212, office';
      if (!name || !mobile || !nameOk(name) || !fits('mobile', mobile)) return usage(ctx, example);
      const k = kind || (['teacher', 'office', 'support'].includes(norm(type)) ? norm(type) : 'office');
      return done({ name, mobile, kind: k, emp_code: await nextNumber(ctx, 'staff', 'emp_code', 'E', 3), join_date: ctx.today });
    }
    if (entity === 'notices') {
      const [title, who] = p;
      if (!textOk(title)) return usage(ctx, 'add notice Sports day on Friday, parents');
      const audience = { parents: 'parents', students: 'students', teachers: 'teachers', staff: 'staff' }[norm(who)] || 'all';
      return done({ title, audience, date: ctx.today });
    }
    if (entity === 'events') {
      let [date, ...title] = p;
      if (!title.length && date) { const w = date.split(/\s+/); date = w[0]; title = [w.slice(1).join(' ')]; }
      const d = date && parseDate(ctx, date);
      const name = title.join(', ').trim();
      if (!d || !textOk(name)) return usage(ctx, 'add holiday 26-01 Republic Day');
      return done({ title: name, date: d, kind: kind || 'event' });
    }
    if (entity === 'homework') {
      const [cls, subjectWord, title, due] = p;
      if (!cls || !subjectWord || !textOk(title)) return usage(ctx, 'add homework 1A, Maths, Page 12');
      const sec = await findSection(ctx, cls);
      if (!sec) return no(ctx, 'notfound', { what: cls });
      const word = norm(subjectWord), want = SUBJECT_ALIAS[word] || word;
      const subject = (await ctx.db.list('subjects', {})).find(s => norm(s.name) === want || norm(ctx.tv(s.name)) === word || (want.length >= 3 && norm(s.name).startsWith(want)));
      if (!subject) return no(ctx, 'notfound', { what: subjectWord });
      const dueDate = due ? parseDate(ctx, due) : plusDays(ctx.today, 1);
      if (!dueDate || dueDate < ctx.today) return no(ctx, 'badvalue', { value: due });
      return done({ section_id: sec.id, subject_id: subject.id, title, assigned: ctx.today, due: dueDate, teacher_id: ctx.user.role === 'teacher' ? ctx.user.staff_id || '' : '' });
    }
    if (entity === 'fee_structure') {
      const flat = p.length === 1 ? p[0].split(/\s+/) : p;
      const [cls, amount, headWord] = flat;
      const c = cls && await findClass(ctx, cls);
      if (!c || !amount || !fits('money', amount)) return usage(ctx, 'add fee 5, 900');
      const heads = (await ctx.db.list('fee_heads', {})).filter(h => h.active !== false);
      const head = headWord ? heads.find(h => norm(h.name).includes(norm(headWord))) : heads.find(h => h.freq === 'monthly');
      if (!head) return no(ctx, 'notfound', { what: headWord || ctx.tl('feeHead') });
      const now = await sessionNow(ctx);
      const rates = await ctx.db.list('fee_structure', { class_id: c.id });
      const own = rates.filter(r => r.active !== false && (now ? r.session_id === now.id : !r.session_id));
      if (now && !own.length) {
        /* the running year still lives on an earlier year's rates: give it its own copy first, so the old year stays as it was */
        const inherited = C.ratesFor({ structure: rates, sessions: await ctx.db.list('sessions', {}) }, c.id, now);
        if (inherited.length) {
          if (!may(ctx, 'fee_structure', 'c')) return denied(ctx);
          for (const r of inherited) own.push(await add(ctx, 'fee_structure', { class_id: c.id, fee_head_id: r.fee_head_id, amount: r.amount, session_id: now.id }));
        }
      }
      const old = own.find(r => r.fee_head_id === head.id);
      if (old) {
        if (!may(ctx, 'fee_structure', 'u')) return denied(ctx);
        await ctx.db.update('fee_structure', old.id, { amount: Number(amount) });
        return yes('✅ ' + ctx.say('saved', { what: await label(ctx, 'fee_structure', Object.assign({}, old, { amount: Number(amount) })) }));
      }
      return done(Object.assign({ class_id: c.id, fee_head_id: head.id, amount: Number(amount) }, now ? { session_id: now.id } : {}));
    }
    if (entity === 'classes') {
      const name = p[0];
      if (!name || !fits('code', name) || name.length > 10) return usage(ctx, 'add class 6');
      const top = (await ctx.db.list('classes', {})).reduce((n, c) => Math.max(n, Number(c.order_no) || 0), 0);
      return done({ name, order_no: Math.min(99, top + 1) });
    }
    if (entity === 'sections') {
      const flat = p.length === 1 ? p[0].split(/\s+/) : p;
      const [cls, name] = flat;
      const c = cls && await findClass(ctx, cls);
      if (!c || !name || !fits('code', name) || name.length > 5) return usage(ctx, 'add section 5 B');
      return done({ class_id: c.id, name: name.toUpperCase() });
    }
    if (entity === 'enquiries') {
      const [child, parent, mobile, cls] = p;
      const c = cls && await findClass(ctx, cls);
      if (!child || !parent || !mobile || !c || !nameOk(child) || !nameOk(parent) || !fits('mobile', mobile)) return usage(ctx, 'add enquiry Riya, Sunil, 9876543210, 1');
      return done({ child_name: child, parent_name: parent, mobile, class_id: c.id, date: ctx.today, source: 'phone', status: 'new' });
    }
    if (entity === 'books') {
      const [title, author, copies] = p;
      if (!textOk(title)) return usage(ctx, 'add book Panchatantra, Vishnu Sharma, 3');
      return done({ title, author: author || '', copies: Math.min(999, Math.max(1, parseInt(copies, 10) || 1)) });
    }
    const name = p[0];
    if (!textOk(name) || name.length > 40) return usage(ctx, 'add ' + norm(typeWord) + ' Science');
    const simple = {
      subjects: () => ({ name, max_marks: 100 }),
      departments: () => ({ name }), designations: () => ({ name }), expense_heads: () => ({ name }),
      leave_types: () => ({ name, days: Math.min(365, parseInt(p[1], 10) || 10) }),
      routes: () => ({ name, fee: fits('money', p[1] || '') ? Number(p[1]) : 0 }),
      items: () => ({ name, unit: 'pcs', qty: Math.min(100000, parseInt(p[1], 10) || 0), min_qty: 0 }),
      fee_heads: () => ({ name, freq: ['monthly', 'quarterly', 'yearly', 'once'].includes(norm(p[1])) ? norm(p[1]) : 'monthly' })
    }[entity];
    if (!simple) return no(ctx, 'useapp', { what: ctx.tl(S.E[entity].label) });
    return done(simple());
  }

  /* ---------- change ---------- */
  async function update(ctx, args) {
    let type = lookup(TYPES, args[0]);
    if (type) args = args.slice(1); else type = 'students';
    if (type === 'teachers') type = 'staff';
    const [key, fieldWord, ...restWords] = args;
    const value = restWords.join(' ').trim();
    const example = 'update 101 parent 9876543210';
    if (!key || !fieldWord || !value || !['students', 'staff', 'guardians'].includes(type)) return usage(ctx, example);
    if (!may(ctx, type, 'u')) return denied(ctx);
    const found = await one(ctx, type, key);
    if (found.out) return found.out;
    let field = { name: 'name', naam: 'name', नाम: 'name', class: 'section_id', section: 'section_id', कक्षा: 'section_id', roll: 'roll_no', रोल: 'roll_no', mobile: 'mobile', phone: 'mobile', मोबाइल: 'mobile', parent: 'parent', parentmobile: 'parent', अभिभावक: 'parent' }[norm(fieldWord)];
    if (!field) return usage(ctx, example);
    let target = type, rec = found.rec, patch = {};
    if (field === 'parent') {
      if (type !== 'students' || !may(ctx, 'guardians', 'u')) return denied(ctx);
      target = 'guardians'; field = 'mobile';
      rec = await ctx.db.get('guardians', found.rec.guardian_id);
      if (!rec) return no(ctx, 'notfound', { what: ctx.tl('parent') });
    }
    if (field === 'section_id') {
      if (target !== 'students') return usage(ctx, example);
      const sec = await findSection(ctx, value, true);
      if (!sec) return no(ctx, 'notfound', { what: value });
      patch.section_id = sec.id;
    } else if (field === 'roll_no') {
      /* a child's roll number is for an admin to change (a class teacher does it on the numbers screen) */
      if (target !== 'students' || !['admin', 'super_admin'].includes(ctx.user.role)) return denied(ctx);
      if (!/^\d{1,3}$/.test(value) || Number(value) < 1) return no(ctx, 'badvalue', { value });
      patch.roll_no = Number(value);
    } else if (field === 'mobile') {
      if (!fits('mobile', value)) return no(ctx, 'badvalue', { value });
      patch.mobile = value;
    } else {
      if (!fits('name', value)) return no(ctx, 'badvalue', { value });
      patch.name = value;
    }
    const bad = await clash(ctx, target, patch, rec.id);
    if (bad !== null) return no(ctx, 'clash', { value: bad });
    if (target === 'students' && ('roll_no' in patch || 'section_id' in patch)) {
      const now = Object.assign({}, rec, patch);
      const mates = (await ctx.db.list('students', { section_id: now.section_id })).filter(x => x.id !== rec.id);
      /* a child who changes section takes the next roll number there */
      if ('section_id' in patch) { if (patch.section_id !== rec.section_id && now.active !== false) patch.roll_no = C.nextRoll(mates, now.section_id); }
      else if (C.rollTaken(mates, now)) return no(ctx, 'clash', { value: patch.roll_no });
    }
    await ctx.db.update(target, rec.id, patch);
    return yes('✅ ' + ctx.say('saved', { what: await label(ctx, type, Object.assign({}, found.rec, target === type ? patch : {})) + ' — ' + ctx.tl(field === 'section_id' ? 'class' : field === 'roll_no' ? 'rollNo' : field) + ': ' + value + (field === 'section_id' && patch.roll_no ? ' · ' + ctx.tl('rollNo') + ' ' + patch.roll_no : '') }));
  }

  /* delete, disable, enable */
  const offCommand = (ctx, rest) => (ctx.lang === 'hi' ? 'बंद ' : 'disable ') + rest;
  async function target(ctx, args) {
    let entity = lookup(TYPES, args[0]), kind = null;
    if (entity) args = args.slice(1); else entity = 'students';
    if (entity === 'teachers') { entity = 'staff'; kind = 'teacher'; }
    if (entity === 'holidays') { entity = 'events'; kind = 'holiday'; }
    return { entity, kind, key: args.join(' ').trim() };
  }
  async function removeAsk(ctx, args) {
    const x = await target(ctx, args);
    const def = S.E[x.entity];
    if (def.keep || x.entity === 'users' || !may(ctx, x.entity, 'd')) return denied(ctx);
    if (!x.key) return usage(ctx, 'delete student 101');
    const found = await one(ctx, x.entity, x.key, x.kind);
    if (found.out) return found.out;
    if (othersWrote(ctx, x.entity, found.rec)) return denied(ctx);
    const used = await refsOf(ctx, x.entity, found.rec.id);
    const name = await label(ctx, x.entity, found.rec);
    if (used.length) return { reply: '🛑 ' + ctx.say('inuse', { what: name, list: used.join(', '), cmd: offCommand(ctx, args.join(' ')) }), ok: false };
    ctx.state.pending = { cmd: 'delete', entity: x.entity, id: found.rec.id, words: args.join(' '), at: Date.now() };
    return yes('❓ ' + ctx.say('confirmdelete', { what: name }));
  }
  async function removeNow(ctx, p) {
    if (!may(ctx, p.entity, 'd') || S.E[p.entity].keep) return denied(ctx);
    const rec = await ctx.db.get(p.entity, p.id);
    if (!rec) return no(ctx, 'notfound', { what: ctx.tl(S.E[p.entity].one) });
    if (othersWrote(ctx, p.entity, rec)) return denied(ctx);
    const name = await label(ctx, p.entity, rec);
    const used = await refsOf(ctx, p.entity, p.id);
    const off = offCommand(ctx, p.words || '');
    if (used.length) return { reply: '🛑 ' + ctx.say('inuse', { what: name, list: used.join(', '), cmd: off }), ok: false };
    const out = await ctx.db.remove(p.entity, p.id);
    if (out && out.ok === false) return { reply: '🛑 ' + ctx.say('inuse', { what: name, list: '…', cmd: off }), ok: false };
    return yes('🗑️ ' + ctx.say('deleted', { what: name }));
  }
  async function setActive(ctx, args, on) {
    const x = await target(ctx, args);
    if (x.entity === 'users' || !may(ctx, x.entity, 'u')) return denied(ctx);
    if (!x.key) return usage(ctx, (on ? 'enable' : 'disable') + ' student 101');
    const found = await one(ctx, x.entity, x.key, x.kind);
    if (found.out) return found.out;
    if (othersWrote(ctx, x.entity, found.rec)) return denied(ctx);
    await ctx.db.update(x.entity, found.rec.id, { active: on });
    const link = { students: 'student_id', staff: 'staff_id', guardians: 'guardian_id' }[x.entity];
    if (link) for (const u of await ctx.db.list('users', { [link]: found.rec.id })) if (u.id !== ctx.user.id) await ctx.db.update('users', u.id, { active: on });
    const name = await label(ctx, x.entity, found.rec);
    return yes(on ? '✅ ' + ctx.say('enabled', { what: name }) : '🚫 ' + ctx.say('disabled', { what: name }));
  }

  async function summary(ctx) {
    if (!family(ctx)) return help(ctx);
    const kids = (await mine(ctx)).students;
    if (!kids.length) return no(ctx, 'notfound', { what: ctx.tl('student') });
    const out = [];
    for (const s of kids) out.push(await card(ctx, s));
    return yes(out.join('\n\n'));
  }

  async function route(ctx, raw) {
    const parts = raw.split(' ');
    const verb = lookup(VERBS, parts[0].replace(/[!.?,:]+$/g, ''));
    const args = parts.slice(1);
    const pending = ctx.state.pending;
    if (pending && (verb === 'yes' || verb === 'no')) {
      delete ctx.state.pending;
      if (verb === 'no' || Date.now() - pending.at > 10 * 60000) return yes('👌 ' + ctx.say('cancelled'));
      return pending.cmd === 'pay' ? payNow(ctx, pending) : removeNow(ctx, pending);
    }
    delete ctx.state.pending;
    if (verb === 'help') return help(ctx);
    if (verb === 'yes' || verb === 'no') return yes(ctx.say('nothing'));
    if (verb === 'lang') {
      const w = norm(args[0]);
      const code = I.CODES.find(c => c === w) || (I.LANGS.find(([, n]) => norm(n) === w) || [])[0] ||
        { english: 'en', hindi: 'hi', bangla: 'bn', bengali: 'bn', marathi: 'mr', telugu: 'te', tamil: 'ta', gujarati: 'gu', kannada: 'kn', malayalam: 'ml', punjabi: 'pa', odia: 'or', oriya: 'or', assamese: 'as', urdu: 'ur' }[w];
      if (!code) return usage(ctx, 'lang hi');
      ctx.state.lang = code; ctx.lang = code;
      return yes('🌐 ' + ctx.say('langset'));
    }
    if (verb === 'list') return args.length ? listType(ctx, args[0], args.slice(1).join('')) : usage(ctx, 'list students 1A');
    if (verb === 'holidays') return listType(ctx, 'holidays');
    if (verb === 'notices') return listType(ctx, 'notices');
    if (verb === 'homework') return homework(ctx, args);
    if (verb === 'timetable') return timetable(ctx, args);
    if (verb === 'my') return args.length && lookup(VERBS, args[0]) ? route(ctx, args.join(' ')) : summary(ctx);
    if (verb === 'info') return args.length ? each(ctx, args.join(' '), card, 'info 101') : family(ctx) ? summary(ctx) : usage(ctx, 'info 101');
    if (verb === 'find') {
      if (!may(ctx, 'students', 'r')) return denied(ctx);
      const q = args.join(' ');
      if (q.length < 2) return usage(ctx, 'find Riya');
      const rows = (await visible(ctx, 'students')).filter(s => norm(s.name).includes(norm(q)) || norm(s.adm_no) === norm(q));
      const out = [];
      for (const s of rows.slice(0, 15)) out.push('• ' + s.name + ' (' + s.adm_no + ') · ' + await label(ctx, 'sections', await ctx.db.get('sections', s.section_id)));
      return rows.length ? yes(lines(ctx, out, 15)) : no(ctx, 'notfound', { what: q });
    }
    if (verb === 'present' || verb === 'absent' || verb === 'leave') return mark(ctx, { present: 'P', absent: 'A', leave: 'L' }[verb], args);
    /* "half 101" and "half day 101" say the same thing */
    if (verb === 'half') return mark(ctx, 'H', ['day', 'din', 'दिन'].includes(norm(args[0] || '')) ? args.slice(1) : args);
    if (verb === 'attendance') return may(ctx, 'student_attendance', 'r') ? each(ctx, args.join(' '), attText, 'attendance 101') : denied(ctx);
    if (verb === 'fees') return may(ctx, 'payments', 'r') ? each(ctx, args.join(' '), feeText, 'fees 101') : denied(ctx);
    if (verb === 'pay') return payAsk(ctx, args);
    if (verb === 'dues') return dues(ctx);
    if (verb === 'marks') return args.length > 2 ? marksEntry(ctx, args) : may(ctx, 'marks', 'r') ? each(ctx, args.join(' '), resultText, 'marks 101 maths 45') : denied(ctx);
    if (verb === 'result') return may(ctx, 'marks', 'r') ? each(ctx, args.join(' '), resultText, 'result 101') : denied(ctx);
    if (verb === 'add') return args.length ? addType(ctx, args[0], args.slice(1).join(' ')) : usage(ctx, 'add student Riya, 1A, Sunil, 9876543210');
    if (verb === 'update') return update(ctx, args);
    if (verb === 'delete') return removeAsk(ctx, args);
    if (verb === 'disable' || verb === 'enable') return setActive(ctx, args, verb === 'enable');
    if (/^\d{1,6}$/.test(parts[0]) && parts.length === 1) return each(ctx, parts[0], card);
    return { reply: '🙈 ' + ctx.say('unknown'), ok: false };
  }

  /* {text, user, db, state, lang, today} -> {reply, state, ok} */
  async function handle(req) {
    const state = Object.assign({}, req.state || {});
    const ctx = { user: req.user, db: req.db, state, lang: state.lang || req.lang || 'en', today: req.today };
    ctx.say = (key, vars) => text(ctx.lang, key, vars);
    ctx.tl = (key, vars) => I.tl(ctx.lang, key, vars);
    ctx.tv = v => I.tvl(ctx.lang, v);
    const raw = toAscii(String(req.text || '')).normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, 400);
    if (!raw) return { reply: ctx.say('unknown'), ok: false, state };
    let out;
    try { out = await route(ctx, raw); }
    catch (e) {
      if (e && e.code === '23505') out = no(ctx, 'clash', { value: '' });
      else throw e;
    }
    return { reply: out.reply, ok: out.ok !== false, state: ctx.state };
  }

  /* ready-made messages shown as buttons under the practice chat */
  function samples(role, db, lang, user) {
    return pick(role, db, user).map(c => typed(lang, c));
  }
  /* a teacher's buttons use their own class, the only one they may change */
  function teacherPick(db, user) {
    const me = user && user.staff_id, sections = db.live('sections'), slots = db.live('timetable');
    const given = sections.some(c => c.teacher_id) || slots.some(x => x.teacher_id);
    const own = !given ? sections[0]
      : me && (sections.find(c => c.teacher_id === me) || sections.find(c => slots.some(x => x.section_id === c.id && x.teacher_id === me)));
    if (!own) return ['help', 'homework', 'notices', 'holidays', 'lang hi'];
    const name = ((db.live('classes').find(c => c.id === own.class_id) || {}).name || '') + own.name;
    const kid = (db.live('students').find(x => x.section_id === own.id) || {}).adm_no;
    /* one who only takes a period there enters marks for that subject */
    const slot = given && own.teacher_id !== me ? slots.find(x => x.section_id === own.id && x.teacher_id === me && x.subject_id) : null;
    const subject = ((slot && db.live('subjects').find(x => x.id === slot.subject_id)) || { name: 'Maths' }).name;
    return ['help', 'present all ' + name, kid && 'absent ' + kid, kid && 'marks ' + kid + ' ' + subject.toLowerCase() + ' 22',
      'add homework ' + name + ', ' + subject + ', Page 12', kid && 'result ' + kid, 'list students ' + name, 'timetable ' + name].filter(Boolean);
  }

  function pick(role, db, user) {
    const students = db.live('students');
    const adm = (students[0] || {}).adm_no || '101';
    const last = (students[students.length - 1] || {}).adm_no || '101';
    if (role === 'parent' || role === 'student') return ['help', 'my', 'attendance', 'fees', 'result', 'homework', 'holidays', 'notices'];
    if (role === 'teacher') return teacherPick(db, user);
    if (role === 'other') return ['help', 'notices', 'holidays', 'lang hi'];
    if (role === 'staff') return ['help', 'info ' + adm, 'fees ' + last, 'pay ' + last + ' 500 upi', 'add enquiry Riya, Sunil, 9876500000, 1', 'dues', 'holidays'];
    return ['help', 'info ' + adm, 'absent ' + adm, 'fees ' + last, 'pay ' + last + ' 500 upi', 'dues', 'add student Riya, 1A, Sunil, 9876500011', 'add notice Sports day on Friday', 'delete student ' + adm, 'disable student ' + adm];
  }

  g.SchoolBot = { handle, text, samples };
})(typeof globalThis !== 'undefined' ? globalThis : this);
