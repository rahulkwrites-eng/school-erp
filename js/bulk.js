/* bulk.js - many records at once. Download the format, fill it in Excel or Google Sheets, upload it:
   every line is checked and shown first, and nothing is saved until the Save button.
   A line with something wrong says what to change and gets those boxes right there to put it right.
   Also: many photos at once (named by admission number) and a class's marks from a sheet. */
(function (g) {
  'use strict';
  const { h, btn, clear, beep, modal, toast, celebrate, icon, title, fieldLabel, optionLabel, problem, form } = g.UI;
  const { t, tl, tvl, CODES } = g.I18N;
  const S = g.SCHEMA, DB = g.DB, U = g.U;

  const MAX_ROWS = 2000, MAX_BYTES = 5e6, SHOWN = 40;

  /* ---------- which lists can be filled from a file, and in which column order ---------- */
  const COLS = {
    /* a student sheet has no admission or roll number: the app gives them when the file is saved */
    students: ['name', 'class', 'section', 'gender', 'dob', 'parent_name', 'parent_mobile', 'relation', 'mother_name', 'mother_mobile',
      'mobile', 'email', 'blood', 'category', 'religion', 'route_id', 'address', 'pincode', 'perm_address', 'perm_pincode', 'emergency_name', 'emergency_relation', 'emergency_mobile',
      'birth_place', 'mother_tongue', 'nationality', 'height_cm', 'weight_kg', 'health_alert', 'medical_history', 'prev_school', 'prev_class', 'prev_tc_no', 'prev_tc_date',
      'rte', 'bpl', 'cwsn', 'aadhaar4', 'pen', 'apaar', 'board_reg_no', 'board_roll_no', 'join_date'],
    guardians: ['name', 'relation', 'kinship', 'mobile', 'mobile2', 'email', 'qualification', 'occupation', 'job_title', 'income', 'office_address', 'office_phone', 'address', 'aadhaar4'],
    staff: ['emp_code', 'name', 'kind', 'mobile', 'designation_id', 'gender', 'dob', 'join_date', 'emergency_name', 'emergency_mobile', 'email', 'qualification', 'salary', 'address', 'aadhaar4'],
    subjects: ['name', 'grade_only'],
    books: ['title', 'author', 'copies', 'isbn', 'shelf'],
    items: ['name', 'unit', 'qty', 'min_qty'],
    vehicles: ['number', 'kind', 'capacity', 'driver', 'driver_mobile', 'helper', 'helper_mobile'],
    routes: ['name', 'vehicle_id', 'fee', 'stops'],
    rooms: ['name', 'kind', 'capacity'],
    events: ['title', 'date', 'end_date', 'kind', 'details'],
    exam_schedule: ['exam_type_id', 'class_id', 'subject_id', 'date', 'time', 'out_of'],
    fee_structure: ['class_id', 'fee_head_id', 'amount'],
    expenses: ['date', 'expense_head_id', 'amount', 'paid_to', 'mode', 'note'],
    concessions: ['student_id', 'amount', 'reason'],
    enquiries: ['child_name', 'parent_name', 'mobile', 'class_id', 'date', 'source', 'status', 'followup', 'note'],
    notices: ['title', 'body', 'audience', 'date', 'pinned'],
    homework: ['class', 'section', 'subject_id', 'title', 'details', 'assigned', 'due', 'teacher_id']
  };
  /* columns of a student sheet that are not boxes of the student record */
  const EXTRA_COLS = { class: 'class', section: 'section', parent_name: 'parentName', parent_mobile: 'parentMobile', relation: 'relation', mother_name: 'motherName', mother_mobile: 'motherMobile' };
  /* where on the child's record a parent of each kind goes */
  const SLOT_OF = { father: 'father_id', mother: 'mother_id', guardian: 'local_guardian_id' };
  /* other words people write at the top of a column */
  const ALSO = {
    adm_no: ['admission number', 'admission no', 'adm no', 'sr no', 'scholar no'], name: ['student name', 'full name'], dob: ['date of birth', 'birth date', 'd.o.b'],
    parent_name: ['father name', "father's name", 'guardian name', 'parent'], parent_mobile: ['father mobile', 'parent phone', 'guardian mobile', 'parent contact'],
    mobile: ['phone', 'mobile no', 'contact', 'mobile number'], emp_code: ['employee code', 'employee id', 'staff code'], roll_no: ['roll number', 'roll'], student_id: ['admission number', 'adm no'],
    mother_name: ["mother's name", 'mother name'], mother_mobile: ['mother mobile', "mother's mobile", 'mother phone', 'mother contact'],
    email: ['email id', 'student email'], height_cm: ['height'], weight_kg: ['weight'], birth_place: ['birth place', 'place of birth'],
    perm_address: ['permanent address'], perm_pincode: ['permanent pin code', 'permanent pincode'], emergency_mobile: ['emergency number', 'emergency contact'],
    prev_school: ['last school', 'previous school name'], prev_tc_no: ['tc no', 'tc number']
  };
  const ALIAS = {
    gender: { m: 'male', f: 'female', o: 'other', boy: 'male', girl: 'female' },
    relation: { dad: 'father', papa: 'father', mom: 'mother', mum: 'mother', mummy: 'mother' },
    religion: { hinduism: 'hindu', islam: 'muslim', christianity: 'christian', sikhism: 'sikh', buddhism: 'buddhist', jainism: 'jain' },
    kind: { teaching: 'teacher', clerk: 'office', boy: 'boys', girl: 'girls' },
    source: { walkin: 'walkin', 'walk in': 'walkin', call: 'phone' }
  };
  /* two lines are the same record when these agree: it is then left alone */
  const SAME = {
    students: ['name', 'parent_mobile'], guardians: ['name', 'relation', 'mobile'], staff: ['mobile'], subjects: ['name'], books: ['title', 'author'], items: ['name'],
    vehicles: ['number'], routes: ['name'], rooms: ['name'], events: ['title', 'date'], exam_schedule: ['exam_type_id', 'class_id', 'subject_id'],
    fee_structure: ['class_id', 'fee_head_id'], expenses: ['date', 'expense_head_id', 'amount', 'paid_to', 'note'], concessions: ['student_id', 'amount', 'reason'],
    enquiries: ['child_name', 'mobile'], notices: ['title', 'date'], homework: ['section_id', 'subject_id', 'title', 'assigned']
  };
  const sameKey = (entity, v) => SAME[entity].map(n => String(v[n] ?? '').trim().toLowerCase()).join('|');

  const can = entity => !!COLS[entity];
  const everyLang = key => CODES.map(c => tl(c, key));
  const norm = s => String(s ?? '').toLowerCase().replace(/[\s.\-_'’*()/:,]+/g, '');
  const pad = n => String(n).padStart(2, '0');

  function columns(entity) {
    const def = S.E[entity];
    return COLS[entity].map(key => {
      const extra = entity === 'students' || entity === 'homework' ? EXTRA_COLS[key] : null;
      const f = def.fields.find(x => x.n === key);
      let labelKey = extra || (f && (f.l || f.n.replace(/_id$/, ''))), required = !!(f && f.r && f.d === undefined);
      if (key === 'student_id') labelKey = 'admNo';
      /* a child's section may be left empty: the class's emptiest one is taken */
      if (extra) required = ['class', 'section', 'parent_name', 'parent_mobile'].includes(key) && !(entity === 'students' && key === 'section');
      if (key === 'emp_code') required = false; /* given out by the app when left empty */
      const label = t(labelKey);
      const names = new Set([key, ...everyLang(labelKey), ...(ALSO[key] || [])].map(norm));
      return { key, f: extra ? null : f, label, required, names };
    });
  }

  /* ---------- reading the file ---------- */
  function decode(buf) {
    const b = new Uint8Array(buf);
    if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder('utf-16le').decode(b.subarray(2));
    if (b[0] === 0xFE && b[1] === 0xFF) return new TextDecoder('utf-16be').decode(b.subarray(2));
    try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { return new TextDecoder('windows-1252').decode(b); }
  }
  function parseCsv(text) {
    /* Excel writes commas, semicolons or tabs, depending on the computer */
    const line = (text.match(/^(?:"[^"]*"|[^"\r\n])*/) || [''])[0].replace(/"[^"]*"/g, '');
    const delim = [',', ';', '\t'].map(d => [d, line.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = [];
    let row = [], cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c !== '"') cell += c;
        else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else if (c === '"' && cell === '') quoted = true;
      else if (c === delim) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  /* an .xlsx file is a zip of small XML files */
  async function unzip(buf) {
    const v = new DataView(buf), size = buf.byteLength;
    let end = -1;
    for (let i = size - 22; i >= Math.max(0, size - 65558); i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
    if (end < 0) throw fail('errFile');
    const files = new Map();
    let p = v.getUint32(end + 16, true);
    for (let i = 0; i < v.getUint16(end + 10, true); i++) {
      if (v.getUint32(p, true) !== 0x02014b50) break;
      const nameLen = v.getUint16(p + 28, true);
      files.set(new TextDecoder().decode(new Uint8Array(buf, p + 46, nameLen)), { method: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), at: v.getUint32(p + 42, true) });
      p += 46 + nameLen + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return async name => {
      const f = files.get(name);
      if (!f) return null;
      const start = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true);
      let data = new Uint8Array(buf, start, f.size);
      if (f.method === 8) {
        if (!g.DecompressionStream) throw fail('errFile');
        data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      }
      if (data.length > 40e6) throw fail('errFileBig');
      return new TextDecoder().decode(data);
    };
  }
  async function readXlsx(buf) {
    const get = await unzip(buf);
    const xml = s => new DOMParser().parseFromString(s || '<x/>', 'application/xml');
    const all = (el, name) => [...el.getElementsByTagNameNS('*', name)];
    const book = await get('xl/workbook.xml');
    if (!book) throw fail('errFile');
    const first = all(xml(book), 'sheet')[0];
    const rid = first && (first.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || first.getAttribute('r:id'));
    const rel = all(xml(await get('xl/_rels/workbook.xml.rels')), 'Relationship').find(r => r.getAttribute('Id') === rid);
    const target = rel ? rel.getAttribute('Target') : 'worksheets/sheet1.xml';
    const sheet = await get(target.startsWith('/') ? target.slice(1) : 'xl/' + target);
    const text = el => all(el, 't').filter(x => x.parentNode.localName !== 'rPh').map(x => x.textContent).join('');
    const strings = all(xml(await get('xl/sharedStrings.xml')), 'si').map(text);
    const whole = s => { const n = Number(s); return Number.isInteger(n) && Math.abs(n) < 1e15 ? String(n) : s; };
    const rows = [];
    for (const r of all(xml(sheet), 'row')) {
      const at = Number(r.getAttribute('r')) || rows.length + 1;
      if (at > MAX_ROWS + 50) break;
      const row = [];
      for (const c of all(r, 'c')) {
        const type = c.getAttribute('t'), ref = (c.getAttribute('r') || '').match(/^[A-Z]+/);
        const i = ref ? [...ref[0]].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1 : row.length;
        const v = all(c, 'v')[0];
        if (type === 'inlineStr') row[i] = text(c);
        else if (v) row[i] = type === 's' ? strings[Number(v.textContent)] || '' : type === 'b' ? (v.textContent === '1' ? 'yes' : 'no') : type === 'str' || type === 'e' ? v.textContent : whole(v.textContent);
      }
      rows[at - 1] = Array.from(row, x => x ?? '');
    }
    return Array.from(rows, x => x || []);
  }

  const fail = key => Object.assign(new Error(key), { key });
  /* the lines of a .csv or .xlsx file, every box as text */
  async function readTable(file) {
    if (file.size > MAX_BYTES) throw fail('errFileBig');
    const buf = await file.arrayBuffer();
    const head = new Uint8Array(buf.slice(0, 4));
    if (head[0] === 0xD0 && head[1] === 0xCF) throw fail('errOldExcel');
    const rows = head[0] === 0x50 && head[1] === 0x4B ? await readXlsx(buf) : parseCsv(decode(buf));
    return rows.map(r => r.map(x => String(x ?? '').trim()));
  }

  /* the line with the column names (there may be a heading above it) */
  function findHeader(rows, cols) {
    let best = null;
    for (let i = 0; i < Math.min(rows.length, 8); i++) {
      const at = {};
      rows[i].forEach((cell, c) => {
        const name = norm(cell);
        const col = name && cols.find(x => at[x.key] === undefined && x.names.has(name));
        if (col) at[col.key] = c;
      });
      const n = Object.keys(at).length;
      if (n && (!best || n > best.n)) best = { i, at, n };
    }
    return best;
  }

  /* ---------- turning words into values ---------- */
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  /* day-month-year, as written in India; also 2015-03-15, 15-Mar-2015 and Excel's own day numbers */
  function toDate(s) {
    let x, y, m, d;
    if ((x = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T].*)?$/))) [, y, m, d] = x;
    else if ((x = s.match(/^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4}|\d{2})$/))) { [, d, m, y] = x; if (Number(m) > 12 && Number(d) <= 12) [d, m] = [m, d]; }
    else if ((x = s.match(/^(\d{1,2})[-/. ]+([A-Za-z]{3,9})[-/. ,]+(\d{4}|\d{2})$/))) { d = x[1]; y = x[3]; m = MONTHS.indexOf(x[2].slice(0, 3).toLowerCase()) + 1; }
    else if (/^\d{5}(\.\d+)?$/.test(s)) { const day = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 864e5); y = day.getUTCFullYear(); m = day.getUTCMonth() + 1; d = day.getUTCDate(); }
    else return null;
    y = Number(y); m = Number(m); d = Number(d);
    if (y < 100) y += y > (new Date().getFullYear() % 100) + 5 ? 1900 : 2000;
    const check = new Date(y, m - 1, d);
    if (y < 1900 || y > 2100 || check.getMonth() !== m - 1 || check.getDate() !== d) return null;
    return y + '-' + pad(m) + '-' + pad(d);
  }
  function toTime(s) {
    if (/^0?\.\d+$/.test(s)) { const mins = Math.round(Number(s) * 1440); return pad(Math.floor(mins / 60) % 24) + ':' + pad(mins % 60); }
    const x = s.toLowerCase().match(/^(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})?\s*(am|pm)?$/);
    if (!x) return null;
    let hh = Number(x[1]);
    const mm = Number(x[2] || 0);
    if (x[3] === 'pm' && hh < 12) hh += 12;
    if (x[3] === 'am' && hh === 12) hh = 0;
    return hh < 24 && mm < 60 ? pad(hh) + ':' + pad(mm) : null;
  }
  function toOption(f, raw) {
    const s = raw.toLowerCase().replace(/\s+/g, ' ').trim();
    if (f.opts === S.OPT.blood) {
      const v = s.replace(/\s|\(|\)|group|rh/g, '').replace(/positive|pos|\+ve|\+/, '+').replace(/negative|neg|-ve|−/, '-').replace(/ve$/, '').toUpperCase();
      return f.opts.includes(v) ? v : null;
    }
    if (f.opts === S.OPT.category) return { gen: 'GEN', general: 'GEN', obc: 'OBC', sc: 'SC', st: 'ST', ews: 'EWS' }[s.replace(/[^a-z]/g, '')] || null;
    const direct = f.opts.find(o => String(o).toLowerCase() === s || (['CBSE', 'ICSE', 'NIOS', 'IB', 'Cambridge'].includes(o) ? false : everyLang('o_' + o).some(x => x.toLowerCase() === s)));
    if (direct) return direct;
    const alias = (ALIAS[f.n] || {})[s];
    return alias && f.opts.includes(alias) ? alias : null;
  }
  const YES = () => ['yes', 'y', 'true', '1', 'haan', 'ha', ...everyLang('yes').map(x => x.toLowerCase())];

  /* one box of the file -> the value the record holds, or what is wrong with it */
  function convert(f, raw) {
    let s = String(raw ?? '').trim();
    if (/^'[=+\-@]/.test(s)) s = s.slice(1); /* the guard our own download puts in front */
    if (s === '') return { v: '' };
    switch (f.type) {
      case 'date': { const v = toDate(s); return v === null ? { err: t('errDateFormat') } : { v }; }
      case 'time': { const v = toTime(s); return v === null ? { err: t('errInvalid') } : { v }; }
      case 'select': { const v = toOption(f, s); return v === null ? { err: t('errChoose', { list: f.opts.map(o => optionLabel(f, o)).join(', ') }) } : { v }; }
      case 'bool': return { v: YES().includes(s.toLowerCase()) };
      case 'int': case 'money': case 'num': {
        if (f.n === 'height_cm') s = s.replace(/\s*c\.?m\.?s?$/i, '');
        if (f.n === 'weight_kg') s = s.replace(/\s*k\.?g\.?s?$/i, '');
        s = s.replace(/₹|rs\.?|inr|\/-|,|\s/gi, '');
        if (!/^-?\d+(\.\d+)?$/.test(s) || (f.type === 'int' && !/^-?\d+(\.0+)?$/.test(s))) return { err: t('errNumber') };
        return { v: Number(s) };
      }
      case 'mobile': {
        let d = s.replace(/\D/g, '');
        if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
        else if (d.length === 11 && d[0] === '0') d = d.slice(1);
        return { v: d };
      }
      case 'aadhaar4': { /* only the last four figures are ever kept */
        const d = s.replace(/\D/g, '');
        return d.length === 12 ? { v: d.slice(-4) } : d.length && d.length <= 4 ? { v: d.padStart(4, '0') } : { err: t('errDigits', { n: 4 }) };
      }
      case 'pin': case 'pen': case 'apaar': return { v: s.replace(/[\s-]/g, '') };
      case 'email': return { v: s.toLowerCase() };
      case 'name': return { v: s.replace(/\s+/g, ' ') };
      case 'area': return { v: s.replace(/[<>]/g, '') };
      default: return { v: s.replace(/[<>]/g, '').replace(/\s+/g, ' ') };
    }
  }
  function check(f, v, values) {
    const bad = problem(f, v, values);
    if (bad) return bad;
    const max = ['text', 'code'].includes(f.type) ? f.max || S.MAXLEN[f.type] : ['name', 'area', 'email'].includes(f.type) ? S.MAXLEN[f.type] : 0;
    return max && String(v).length > max ? t('errTooLong', { n: max }) : '';
  }

  /* ---------- names in the file -> records ---------- */
  const CLASS_WORDS = () => everyLang('class').map(x => x.toLowerCase()).concat('class', 'std', 'standard', 'grade');
  const ROMAN = { i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10', xi: '11', xii: '12' };
  function classKey(s) {
    let v = String(s).toLowerCase().trim();
    for (const w of CLASS_WORDS()) if (v.startsWith(w + ' ') || v.startsWith(w + '-')) v = v.slice(w.length + 1);
    v = v.replace(/^(\d+)(st|nd|rd|th)$/, '$1');
    return norm(ROMAN[v] || v);
  }
  function lookups(entity) {
    const by = (table, names) => {
      const map = new Map();
      for (const r of DB.live(table)) for (const name of names(r)) if (name) map.set(norm(name), r);
      return map;
    };
    const words = v => CODES.map(c => tvl(c, v));
    const named = table => by(table, r => words(r.name));
    /* a new child cannot join a switched-off class; homework can still be set for those already in one */
    const M = g.Modules;
    const classes = new Map(DB.all('classes').filter(c => (['students', 'enquiries'].includes(entity) ? c.active !== false : M.classInUse(c))).map(c => [classKey(c.name), c]));
    const sections = DB.all('sections').filter(entity === 'students' ? M.takesNew : M.inUse);
    const students = new Map(), studentNames = new Map();
    for (const s of DB.live('students')) { students.set(norm(s.adm_no), s); studentNames.set(norm(s.name), studentNames.has(norm(s.name)) ? null : s); }
    const teachers = by('staff', r => (r.kind === 'teacher' ? [r.emp_code, r.name] : []));
    return {
      classes, sections,
      route_id: named('routes'), exam_type_id: named('exam_types'), subject_id: named('subjects'), fee_head_id: named('fee_heads'), expense_head_id: named('expense_heads'),
      designation_id: named('designations'), vehicle_id: by('vehicles', r => [r.number]), teacher_id: teachers,
      student_id: { get: k => students.get(k) || studentNames.get(k) || undefined }
    };
  }

  /* ---------- a child's parents on a line of the file ---------- */
  const plain = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const sameName = (a, b) => plain(a) === plain(b);

  /* who the two parents on a line are: someone on record, someone an earlier line brought, or someone new */
  function findParents(values, raw, errors, notes, bad, colOf, known) {
    const { parentsBy, newParents, mums } = known;
    const fields = S.E.guardians.fields;
    const nameField = fields.find(f => f.n === 'name'), mobileField = fields.find(f => f.n === 'mobile'), relationField = fields.find(f => f.n === 'relation');

    /* the first contact: always with a mobile number */
    const mobile = convert(mobileField, raw('parent_mobile')).v || '';
    const said = !!raw('relation').trim();
    const relation = said ? convert(relationField, raw('relation')) : { v: 'father' };
    const name = raw('parent_name').replace(/\s+/g, ' ').trim();
    values.parent_mobile = mobile;
    const mobileError = mobile ? check(mobileField, mobile, values) : t('errRequired');
    if (mobileError) bad(colOf('parent_mobile'), mobileError);
    if (relation.err) bad(colOf('relation'), relation.err, true);
    if (!mobileError && !relation.err) {
      const here = parentsBy.get(mobile) || [];
      /* one phone may be the father's and the mother's: a different name said to be someone else is someone else */
      const anyone = !(said && name);
      const old = here.find(p => p.relation === relation.v) || here.find(p => name && sameName(p.name, name)) || (anyone ? here[0] : null);
      if (old) {
        values.guardian_id = old.id; values.parent_label = old.name; values.slot = SLOT_OF[old.relation];
        if (name && !sameName(name, old.name)) notes.push(t('bulkSameParent', { name: old.name }));
      } else {
        const planned = [...newParents.entries()];
        const found = planned.find(([k]) => k === relation.v + '|' + mobile) || planned.find(([, p]) => p.mobile === mobile && (anyone || sameName(p.name, name)));
        if (found) { values.parentKey = found[0]; values.parent_label = found[1].name; values.slot = SLOT_OF[found[1].relation]; }
        else {
          const nameError = check(nameField, name, values);
          if (nameError) bad(colOf('parent_name'), nameError);
          values.parentKey = relation.v + '|' + mobile; values.parent_label = name; values.slot = SLOT_OF[relation.v];
          values.newParent = { name, relation: relation.v, mobile };
        }
      }
    }

    /* the mother, when the first contact is someone else; her number may be left empty */
    const mum = raw('mother_name').replace(/\s+/g, ' ').trim();
    const phone = convert(mobileField, raw('mother_mobile')).v || '';
    values.mother_name = mum;
    values.mother_mobile = phone;
    if (!mum && !phone) return;
    if (values.slot === 'mother_id' || (!values.slot && relation.v === 'mother')) {
      if ((mum && name && !sameName(mum, name)) || (phone && phone !== mobile)) bad(colOf('mother_name'), t('bulkSameMother'));
      return;
    }
    const nameError = check(nameField, mum, values);
    if (nameError) bad(colOf('mother_name'), nameError);
    const phoneError = phone ? check(mobileField, phone, values) : '';
    if (phoneError) bad(colOf('mother_mobile'), phoneError);
    if (nameError || phoneError || !values.slot) return; /* the first contact must be clear first */
    /* a brother or sister on an earlier line of the file may have brought her already */
    values.mumOf = (values.guardian_id || values.parentKey) + '|' + plain(mum);
    let old = phone ? (parentsBy.get(phone) || []).find(p => p.relation === 'mother' || (p.relation !== 'father' && sameName(p.name, mum))) : null;
    if (!old && mums.has(values.mumOf)) {
      values.motherKey = mums.get(values.mumOf);
      if (phone) values.mumPhone = phone; /* the number written on this line is hers too */
      return;
    }
    if (!old && values.guardian_id) { /* or she is on record with one */
      const sib = DB.live('students').find(x => x.mother_id && g.Calc.parentIds(x).includes(values.guardian_id) && sameName((DB.get('guardians', x.mother_id) || {}).name, mum));
      if (sib) old = DB.get('guardians', sib.mother_id);
    }
    if (old) {
      values.mother_ref = old.id;
      if (!sameName(mum, old.name)) notes.push(t('bulkSameParent', { name: old.name }));
      return;
    }
    values.motherKey = 'mother|' + (phone || values.mumOf);
    if (!newParents.has(values.motherKey)) values.newMother = { name: mum, relation: 'mother', mobile: phone };
  }

  /* ---------- checking every line ---------- */
  /* keep: line numbers that stay in the list even when every box on them has been emptied */
  function analyse(entity, rows, keep, keepAdm) {
    const def = S.E[entity];
    const cols = columns(entity);
    const header = findHeader(rows, cols);
    if (!header) throw fail('errNoHeader');
    const has = key => header.at[key] !== undefined;
    const missing = cols.filter(c => c.required && !has(c.key) && !(c.key === 'section' && has('class')) && !(c.key === 'parent_name' && has('parent_mobile')));
    if (missing.length) throw Object.assign(fail('errColumns'), { vars: { list: missing.map(c => c.label).join(', ') } });
    const data = [];
    for (let i = header.i + 1; i < rows.length; i++) {
      const cells = rows[i];
      if (!(keep && keep.has(i + 1)) && (!cells.some(x => x !== '') || cells.some(x => /^EXAMPLE\b/.test(x)))) continue;
      data.push({ line: i + 1, cells });
    }
    if (data.length > MAX_ROWS) throw fail('errFileBig');

    const look = lookups(entity);
    const existing = new Map();
    const parentsBy = new Map(); /* mobile -> the parents on record with that number */
    for (const p of DB.all('guardians')) if (p.mobile) parentsBy.set(p.mobile, (parentsBy.get(p.mobile) || []).concat(p));
    for (const r of DB.all(entity)) {
      if (entity === 'exam_schedule' && r.session_id !== (DB.year() || {}).id) continue;
      const v = entity === 'students' ? { name: r.name, parent_mobile: (DB.get('guardians', r.guardian_id) || {}).mobile } : r;
      existing.set(sameKey(entity, v), r);
    }
    const seen = new Map(), unique = new Map(), newParents = new Map(), mums = new Map();
    const year = g.Calc.startYear(DB.current(), U.today());
    /* how full each section is, counting the lines of this file that go into it */
    const load = new Map();
    if (entity === 'students') for (const s of DB.live('students')) load.set(s.section_id, (load.get(s.section_id) || 0) + 1);
    const emptiest = list => list.slice().sort((a, b) => (load.get(a.id) || 0) - (load.get(b.id) || 0) || String(a.name).localeCompare(String(b.name)))[0] || null;
    /* numbers typed into a student file are not taken over: said above the list */
    const numberWords = new Set(['adm_no', 'roll_no', ...everyLang('admNo'), ...everyLang('rollNo'), ...ALSO.adm_no, ...ALSO.roll_no].map(norm));
    const unused = entity === 'students' && rows[header.i].some(x => numberWords.has(norm(x)));
    /* a school with its own admission register keeps those numbers when asked to */
    const admWords = new Set(['adm_no', ...everyLang('admNo'), ...ALSO.adm_no].map(norm));
    const admAt = entity === 'students' ? rows[header.i].findIndex(x => admWords.has(norm(x))) : -1;

    const out = data.map(({ line, cells }) => {
      const raw = key => (has(key) ? cells[header.at[key]] || '' : '');
      const values = {}, errors = [], notes = [];
      let odd = false; /* the age is a little outside what the class asks: added, and pointed out */
      /* unusable: nothing sensible could be read, so the fixing box starts empty */
      const bad = (col, message, unusable) => errors.push({ key: col.key, label: col.label, message, unusable: !!unusable });
      const colOf = key => cols.find(c => c.key === key) || { key, label: key };

      /* class and section may be written together, as 5-A */
      let cls = null, secText = raw('section');
      if (entity === 'students' || entity === 'homework') {
        let classText = raw('class');
        cls = look.classes.get(classKey(classText));
        const joined = !cls && !secText && classText.match(/^(.*?)[\s\-/]*([A-Za-z])$/);
        if (joined && look.classes.get(classKey(joined[1]))) { cls = look.classes.get(classKey(joined[1])); secText = joined[2]; }
        const inClass = cls ? look.sections.filter(s => s.class_id === cls.id) : [];
        const section = inClass.find(s => norm(s.name) === norm(secText)) || (!secText && (inClass.length === 1 ? inClass[0] : entity === 'students' ? emptiest(inClass) : null)) || null;
        if (!classText) bad(colOf('class'), t('errRequired'), true);
        else if (!cls) bad(colOf('class'), t('errNotFound', { value: iso(classText) }), true);
        else if (!section) bad(colOf('section'), secText ? t('errNotFound', { value: iso(secText) }) : t('errRequired'), true);
        values.section_id = section ? section.id : '';
      }

      for (const col of cols) {
        const f = col.f;
        if (!f || col.key === 'class' || col.key === 'section') continue;
        const text = raw(col.key);
        if (f.type === 'ref') {
          if (!text) { values[col.key] = ''; if (f.r) bad(col, t('errRequired'), true); continue; }
          const map = look[col.key];
          const found = col.key === 'class_id' ? look.classes.get(classKey(text)) : map && map.get(norm(text));
          if (!found) bad(col, t('errNotFound', { value: iso(text) }), true);
          values[col.key] = found ? found.id : '';
          continue;
        }
        const got = convert(f, text);
        if (got.err) { bad(col, got.err, true); values[col.key] = ''; continue; }
        values[col.key] = got.v;
      }
      /* boxes left empty get the same start as in the form */
      for (const f of def.fields) {
        if (values[f.n] === undefined || values[f.n] === '') {
          if (f.d !== undefined) values[f.n] = f.d === 'today' ? U.today() : f.d === 'now' ? U.nowTime() : f.d;
          else if (f.n === 'join_date') values[f.n] = U.today();
        }
      }
      for (const col of cols) {
        const f = col.f;
        if (!f || f.type === 'ref' || f.type === 'bool' || f.n === 'adm_no' || f.n === 'emp_code' || errors.some(e => e.key === col.key)) continue;
        const message = check(f, values[f.n], values);
        if (message) bad(col, message);
      }
      if (keepAdm && admAt >= 0) {
        const v = String(cells[admAt] || '').trim();
        if (v) values.adm_no = v;
      }
      for (const key of ['adm_no', 'emp_code']) {
        const f = def.fields.find(x => x.n === key);
        if (f && values[key]) { const message = check(f, values[key], values); if (message) bad(key === 'adm_no' ? { key, label: fieldLabel(f) } : colOf(key), message); }
      }

      /* a student's parents are found by mobile number, or added with the student */
      if (entity === 'students') {
        findParents(values, raw, errors, notes, bad, colOf, { parentsBy, newParents, mums });
        /* a second contact needs a name and a number */
        if (['emergency_name', 'emergency_relation', 'emergency_mobile'].some(n => values[n])) {
          for (const n of ['emergency_name', 'emergency_mobile']) if (!values[n] && !errors.some(e => e.key === n)) bad(colOf(n), t('errRequired'));
        }
      }

      let status = errors.length ? 'bad' : 'ok';
      if (status === 'ok') {
        const key = sameKey(entity, values);
        const old = existing.get(key);
        if (old) { status = 'skip'; notes.push(t('bulkExists')); }
        else if (seen.has(key)) { status = 'skip'; notes.push(t('bulkSameAs', { n: seen.get(key) })); }
        else {
          seen.set(key, line);
          const clash = DB.clash(entity, values);
          const field = clash && def.fields.find(x => x.n === clash);
          if (field) { status = 'bad'; errors.push({ key: clash, label: fieldLabel(field), message: t('errUnique') }); }
          for (const f of def.fields.filter(x => x.u && values[x.n])) {
            const k = f.n + '|' + String(values[f.n]).toLowerCase();
            if (unique.has(k)) { status = 'bad'; errors.push({ key: f.n, label: fieldLabel(f), message: t('bulkSameAs', { n: unique.get(k) }) }); }
            else unique.set(k, line);
          }
          /* nor may two lines share what belongs to one record only (a parent's relation and number) */
          for (const group of (def.uniq || []).concat(def.perSchool || [])) {
            if (!group.every(n => values[n] !== undefined && values[n] !== '')) continue;
            const k = group.join('+') + '|' + group.map(n => String(values[n]).toLowerCase()).join('|');
            const f = def.fields.find(x => x.n === group[group.length - 1]);
            if (unique.has(k)) { status = 'bad'; errors.push({ key: f.n, label: fieldLabel(f), message: t('bulkSameAs', { n: unique.get(k) }) }); }
            else unique.set(k, line);
          }
          /* two rows of one file may not give two children the same board roll number */
          if (entity === 'students' && values.board_roll_no) {
            const k = 'board_roll|' + String(values.board_roll_no).toLowerCase();
            if (unique.has(k)) { status = 'bad'; errors.push({ key: 'board_roll_no', label: fieldLabel(def.fields.find(x => x.n === 'board_roll_no')), message: t('bulkSameAs', { n: unique.get(k) }) }); }
            else unique.set(k, line);
          }
          /* the birth date has to suit the class: a slip is refused, a little outside is let through and pointed out */
          const age = status === 'ok' && entity === 'students' && cls && g.Calc.ageCheck(values.dob, cls.name, year, !!values.cwsn);
          if (age && age.verdict === 'no') { status = 'bad'; errors.push({ key: 'dob', label: fieldLabel(def.fields.find(x => x.n === 'dob')), message: t('ageWrong', { n: age.age, cls: cls.name }) }); }
          else odd = !!age && age.verdict === 'ask';
          if (status === 'ok') {
            if (values.newParent) newParents.set(values.parentKey, values.newParent);
            if (values.newMother) newParents.set(values.motherKey, values.newMother);
            if (values.motherKey) mums.set(values.mumOf, values.motherKey);
            const her = values.mumPhone && newParents.get(values.motherKey);
            if (her && !her.mobile) her.mobile = values.mumPhone;
          }
        }
      }
      if (entity === 'students' && status === 'ok') load.set(values.section_id, (load.get(values.section_id) || 0) + 1);
      return { line, cells, values, errors, notes, status, odd };
    });
    return { entity, cols, header, unused, rows: out, newParents: [...newParents.values()], parentKeys: [...newParents.keys()] };
  }

  /* Admission numbers in the order of the file, above every number already used; roll numbers after the ones
     in the section, in the order of the names. Staff IDs left empty are given out the same way. */
  function number(entity, good) {
    if (entity === 'students') {
      /* numbers kept from the file stay; the others go after the highest of all */
      let top = Number(g.Calc.nextAdm(DB.all('students').concat(good.filter(r => r.values.adm_no).map(r => ({ adm_no: r.values.adm_no }))))) - 1;
      for (const r of good) if (!r.values.adm_no) r.values.adm_no = String(++top);
      const roll = new Map();
      for (const r of good.slice().sort((a, b) => String(a.values.name).localeCompare(String(b.values.name)))) {
        const at = r.values.section_id;
        r.values.roll_no = roll.has(at) ? roll.get(at) : g.Calc.nextRoll(DB.all('students'), at);
        roll.set(at, r.values.roll_no + 1);
      }
    }
    if (entity === 'staff') {
      const tail = v => Number((String(v || '').match(/(\d+)$/) || [])[1]) || 0;
      let top = Math.max(0, ...DB.all('staff').map(s => tail(s.emp_code)), ...good.map(r => tail(r.values.emp_code)));
      for (const r of good) if (!r.values.emp_code) r.values.emp_code = 'E' + String(++top).padStart(3, '0');
    }
  }

  /* a file shows its own progress: the school bus stays away */
  const quietly = work => (DB.remote && DB.remote.hush ? DB.remote.hush(work) : work());
  async function saveAll(plan, progress) {
    const entity = plan.entity, def = S.E[entity];
    const good = plan.rows.filter(r => r.status === 'ok');
    number(entity, good);
    const ids = new Map();
    if (plan.newParents.length) {
      const added = await DB.insertMany('guardians', plan.newParents);
      added.forEach((p, i) => ids.set(plan.parentKeys[i], p.id));
    }
    const list = good.map(r => {
      const out = {};
      for (const f of def.fields) if (f.type !== 'image') out[f.n] = f.type === 'bool' ? !!r.values[f.n] : r.values[f.n] ?? '';
      if (entity === 'students') {
        /* the first contact also takes their own place: father, mother or guardian */
        const v = r.values;
        out.guardian_id = v.guardian_id || ids.get(v.parentKey);
        out[v.slot] = out.guardian_id;
        const mum = v.mother_ref || ids.get(v.motherKey);
        if (mum) out.mother_id = mum;
      }
      if (entity === 'exam_schedule') out.session_id = (DB.year() || {}).id || null;
      return out;
    });
    return DB.insertMany(entity, list, progress);
  }

  /* ---------- files to take away ---------- */
  const csvCell = v => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; /* stops spreadsheet formula tricks */
    return '"' + s.replace(/"/g, '""') + '"';
  };
  const saveCsv = (name, lines) => g.Print.download(name, '﻿' + lines.map(l => l.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');

  /* one example line, written the way this school's data is */
  function sample(entity, col) {
    const day = (y, m, d) => pad(d) + '-' + pad(m) + '-' + y;
    const today = new Date();
    const first = table => (g.Screens.sortRows(table, DB.live(table).slice())[0] || {});
    const cls = S.E.classes && first('classes');
    const fixed = {
      name: { students: 'Aarav Sharma', guardians: 'Rakesh Sharma', staff: 'Neha Verma', subjects: 'Computer', items: 'Chalk box', routes: 'Route 1', rooms: 'A101' },
      title: { books: 'Panchatantra', events: 'Annual day', notices: 'School closed tomorrow', homework: 'Chapter 2 questions' },
      child_name: 'Diya Gupta', parent_name: 'Rakesh Sharma', parent_mobile: '9876543210', mother_name: 'Sunita Sharma', mobile: '9876543210', driver: 'Ramesh Kumar', driver_mobile: '9876501234',
      birth_place: 'Delhi', mother_tongue: 'Hindi', nationality: 'Indian', height_cm: '125', weight_kg: '24',
      author: 'Vishnu Sharma', isbn: '9788126415786', shelf: 'S2', unit: 'box', number: 'DL1PC1234', address: 'House 12, Gandhi Nagar', pincode: '110001',
      email: 'name@example.com', qualification: 'B.Ed', occupation: 'Shopkeeper', reason: 'Sibling', paid_to: 'Stationery shop', note: { expenses: 'Bill 25', enquiries: 'Will visit on Monday' }, body: 'Please tell your family.',
      details: { events: 'All parents are welcome', homework: 'Page 12 to 15' }, stops: 'Main road, Market', capacity: '40', qty: '10', min_qty: '5', copies: '3', max_marks: '100', fee: '600', amount: '500', salary: '25000'
    };
    if (col.key === 'class') return cls.name || '1';
    if (col.key === 'section') return (DB.live('sections').find(s => s.class_id === cls.id) || {}).name || 'A';
    if (col.key === 'relation') return t('o_father');
    if (col.key === 'student_id') return (first('students').adm_no) || '101';
    const f = col.f;
    if (!f) return fixed[col.key] || '';
    if (['emp_code', 'aadhaar4', 'pen', 'apaar', 'board_reg_no', 'board_roll_no'].includes(col.key)) return ''; /* optional, or filled in by the app */
    if (entity === 'students' && ['mobile', 'email', 'religion', 'cwsn'].includes(col.key)) return '';
    if (entity === 'guardians' && ['mobile2', 'income', 'office_phone'].includes(col.key)) return '';
    if (f.type === 'ref') {
      const list = g.Screens.sortRows(f.ref, DB.live(f.ref).filter(r => !f.filter || Object.keys(f.filter).every(k => r[k] === f.filter[k])));
      const pick = (f.ref === 'subjects' && list.find(r => /^(english|hindi|math)/i.test(r.name))) || list[0]; /* a subject every class has */
      return pick ? title(f.ref, pick) : '';
    }
    /* a birth date that suits the class of the example line */
    const band = entity === 'students' && g.Calc.ageBand(cls.name || '1', g.Calc.startYear(DB.current(), U.today()));
    if (f.type === 'date') return f.n === 'dob' ? (band ? day(g.Calc.startYear(DB.current(), U.today()) - band.min - 1, 9, 15) : day(2015, 3, 15)) : f.n === 'end_date' || f.n === 'followup' ? '' : f.n === 'due' ? day(today.getFullYear(), today.getMonth() + 1, today.getDate()) : day(today.getFullYear(), today.getMonth() + 1, today.getDate());
    if (f.type === 'time') return '09:30';
    if (f.type === 'select') return optionLabel(f, f.d && f.d !== 'today' ? f.d : f.opts[0]);
    if (f.type === 'bool') return t('no');
    const v = fixed[col.key];
    return typeof v === 'object' ? v[entity] || '' : v || '';
  }
  function template(entity) {
    const cols = columns(entity);
    const example = cols.map(c => sample(entity, c));
    const at = example.findIndex(x => x !== '');
    example[at < 0 ? 0 : at] = 'EXAMPLE ' + (example[at < 0 ? 0 : at] || '');
    saveCsv(entity + '-upload.csv', [cols.map(c => c.label + (c.required ? ' *' : '')), example]);
  }
  const errText = e => e.label + ': ' + e.message;
  function problemFile(plan) {
    const head = plan.cols.filter(c => plan.header.at[c.key] !== undefined);
    const lines = plan.rows.filter(r => r.status === 'bad').map(r => head.map(c => shownRaw(c.key, r.cells[plan.header.at[c.key]] || '')).concat(r.errors.map(errText).join('; ')));
    saveCsv(plan.entity + '-problems-' + U.today() + '.csv', [head.map(c => c.label).concat(t('bulkProblem'))].concat(lines));
  }

  /* what may be written in the columns that have fixed choices */
  function help(entity) {
    const rows = [];
    const inOrder = table => g.Screens.sortRows(table, DB.live(table).slice());
    for (const col of columns(entity)) {
      const f = col.key === 'relation' && entity === 'students' ? S.E.guardians.fields.find(x => x.n === 'relation') : col.f;
      let words = '';
      if (col.key === 'class' || (f && f.type === 'ref' && f.ref === 'classes')) words = inOrder('classes').map(c => c.name).join(', ');
      else if (f && f.type === 'select') words = f.opts.map(o => optionLabel(f, o)).join(', ');
      else if (f && f.type === 'ref' && f.ref !== 'students') words = inOrder(f.ref).slice(0, 20).map(r => title(f.ref, r)).join(', ');
      else if (col.key === 'student_id') words = t('admNo');
      if (words) rows.push(h('li', null, h('b', null, col.label + ': '), words));
    }
    if (columns(entity).some(c => c.f && c.f.type === 'date')) rows.push(h('li', null, t('bulkDates')));
    return rows.length ? h('details', { class: 'bulkhelp' }, h('summary', null, t('bulkHelp')), h('ul', null, rows)) : null;
  }

  /* ---------- putting a wrong line right, on the spot ---------- */
  /* a date or number from the file keeps its own order inside a right-to-left (Urdu) sentence */
  const iso = v => (g.I18N.rtl ? '\u2068' + v + '\u2069' : String(v));
  /* class and section are picked together, in one box */
  const keyOf = e => (e.key === 'class' || e.key === 'section' ? 'section_id' : e.key);
  /* the box for a column: the same kind of box as in the record's own form */
  function fixField(entity, cols, key) {
    if (key === 'section_id') return { n: key, type: 'ref', ref: 'sections', l: 'class', r: 1 };
    const col = cols.find(c => c.key === key);
    if (!col) return null;
    const f = col.f || S.E.guardians.fields.find(x => x.n === key.replace(/^(parent|mother)_/, ''));
    if (!f) return null;
    return Object.assign({}, f, { n: key, l: col.f ? f.l : EXTRA_COLS[key], r: col.required ? 1 : 0, d: undefined, showIf: undefined, hidden: 0 });
  }
  /* what the file itself says there */
  function rawOf(plan, row, key) {
    const at = k => (plan.header.at[k] === undefined ? '' : String(row.cells[plan.header.at[k]] || '').trim());
    return key === 'section_id' ? [at('class'), at('section')].filter(Boolean).join(' ') : at(key);
  }
  /* a full Aadhaar number is never shown or written out again */
  const shownRaw = (key, raw) => (key === 'aadhaar4' && raw.replace(/\D/g, '').length > 4 ? '••••' + raw.replace(/\D/g, '').slice(-4) : raw);
  function valueFor(plan, row, key) {
    if (row.errors.some(e => e.unusable && keyOf(e) === key)) return '';
    if (key === 'parent_name') return rawOf(plan, row, key).replace(/\s+/g, ' ');
    const v = row.values[key];
    return v === undefined || v === null ? '' : v;
  }
  /* a value picked or typed in a box, written the way the file would say it */
  function asText(f, v) {
    if (v === '' || v === null || v === undefined) return '';
    if (f.type === 'bool') return v ? 'yes' : 'no';
    if (f.type !== 'ref') return String(v);
    const r = DB.get(f.ref, v) || {};
    return String((f.ref === 'students' ? r.adm_no : f.ref === 'vehicles' ? r.number : f.ref === 'staff' ? r.emp_code || r.name : r.name) || '');
  }
  function who(plan, row) {
    const name = title(plan.entity, row.values);
    if (name !== '—') return name;
    return (S.E[plan.entity].title || ['name']).map(key => rawOf(plan, row, key)).filter(Boolean).join(' · ');
  }

  /* ---------- the pop-up ---------- */
  /* a file box that is opened by a button */
  function chooser(id, label, accept, multiple, onpick) {
    const input = h('input', { id, type: 'file', accept, multiple, class: 'hide', tabIndex: -1 });
    input.addEventListener('change', () => { const files = [...input.files]; input.value = ''; if (files.length) onpick(files); });
    return h('div', { class: 'actions' }, input, btn('📂', label, () => input.click(), 'primary big'));
  }
  const busy = text => h('p', { class: 'busy', role: 'status' }, h('span', { class: 'spin', 'aria-hidden': 'true' }, '⏳'), ' ', text);
  const stat = (ic, n, label, cls) => h('div', { class: 'stat ' + (cls || '') }, icon(ic), h('strong', null, n), h('span', null, label));
  const chip = (text, cls) => h('span', { class: 'chip ' + cls }, text);
  const cardHead = (ic, line, name) => [icon(ic), h('b', null, t('bulkRow', { n: line })), h('span', { class: 'who' }, name)];
  const message = e => (e.key ? t(e.key, e.vars) : e.code === 'network' ? t('errNetwork') : e.message);

  function open(entity, after) {
    const def = S.E[entity];
    const box = h('div', { class: 'stack bulk' });
    let saving = false, added = 0, shut = false;
    const m = modal({ icon: '📥', title: t('bulkTitle', { what: t(def.label) }), wide: true, body: box, actions: [{ icon: '✖️', label: t('close'), id: 'bulkClose', run: () => !saving }], onClose: () => { shut = true; if (added && after) after(); } });

    function start(error) {
      clear(box).append(...[
        error ? h('p', { class: 'note warn', role: 'alert' }, '⚠️ ' + error) : null,
        h('ol', { class: 'steps' },
          h('li', null, h('p', null, t('bulkStep1')), h('div', { class: 'actions' }, btn('⬇️', t('bulkTemplate'), () => { beep('click'); template(entity); }, 'soft big', { id: 'bulkTemplate' }))),
          h('li', null, h('p', null, t('bulkStep2')), h('p', { class: 'bulkcols' }, columns(entity).map(c => h('span', { class: 'bulkcol' + (c.required ? ' req' : '') }, c.label + (c.required ? ' *' : '')))),
            entity === 'students' ? h('p', { class: 'note' }, '🔢 ' + t('bulkAutoNumbers')) : null, help(entity)),
          h('li', null, h('p', null, t('bulkStep3')), chooser('bulkFile', t('bulkChoose'), '.csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', false, files => read(files[0]))))
      ].filter(Boolean));
    }

    let table = null; /* the file's lines; a correction is written into them */
    let keepAdm = false; /* keep the admission numbers written in the file */
    async function read(file) {
      clear(box).append(busy(t('bulkReading')));
      try {
        table = await readTable(file);
        keepAdm = false;
        const plan = analyse(entity, table);
        beep(plan.rows.some(r => r.status === 'bad') ? 'err' : 'pop');
        preview(plan);
      } catch (e) { beep('err'); start(e.key ? t(e.key, e.vars) : t('errFile')); }
    }

    /* what will happen, line by line. A wrong line says what to change and has its boxes right there. */
    function preview(first, error) {
      let plan = first, limit = SHOWN, timer = 0, allGood = false;
      const cards = new Map(); /* line number -> the card of that line */
      const statsBox = h('div', { class: 'stats' });
      const nothing = h('p', { class: 'note warn' }, t('bulkNothing'));
      const parents = h('p', { class: 'note' });
      const oddAges = h('p', { class: 'note warn' });
      const hint = h('p', { class: 'note' }, '✏️ ' + t('bulkFixHint'));
      const list = h('ul', { class: 'fixlist' });
      const more = h('div', { class: 'actions' });
      const goodBox = h('div', { class: 'scroll' });
      const leftOut = h('p', { class: 'count' });
      const saveBtn = btn('💾', t('save'), () => { flush(); save(plan); }, 'primary big', { id: 'bulkSave' });
      const saveBar = h('div', { class: 'actions' }, saveBtn);
      const problemsBtn = btn('⬇️', t('bulkProblemFile'), () => { flush(); problemFile(plan); }, 'soft', { id: 'bulkProblems' });

      /* check the whole file again, and bring every card up to date without moving the cursor */
      function recheck() {
        clearTimeout(timer); timer = 0;
        if (!box.contains(list)) return;
        plan = analyse(entity, table, new Set(cards.keys()), keepAdm);
        update();
      }
      const later = ms => { clearTimeout(timer); timer = setTimeout(recheck, ms); };
      const flush = () => { if (timer) recheck(); };

      /* a correction goes into the file's own line, so that saving and the download both have it */
      function write(line, key, f, value) {
        const put = (k, text) => {
          let i = plan.header.at[k];
          if (i === undefined) { /* the file had no such column: it gets one */
            i = plan.header.at[k] = table.reduce((n, r) => Math.max(n, r.length), 0);
            table[plan.header.i][i] = plan.cols.find(c => c.key === k).label;
          }
          table[line - 1][i] = text;
        };
        if (key !== 'section_id') return put(key, asText(f, value));
        const section = value ? DB.get('sections', value) : null, cls = section && DB.get('classes', section.class_id);
        put('class', cls ? cls.name : '');
        put('section', section ? section.name : '');
      }

      function showError(c, x) {
        const e = !c.dirty.has(x.key) && c.errors.find(y => keyOf(y) === x.key);
        if (e) x.ff.setError(x.key, e.message, true);
      }
      /* a value given to a box by a button, not by typing */
      function setBox(c, x, value) {
        x.ff.el.querySelector('[data-field]').value = value;
        c.record[x.key] = value;
        x.edited = true;
        write(c.line, x.key, x.f, value);
      }
      function addField(c, row, key) {
        if (c.fields.has(key)) return;
        const f = fixField(entity, plan.cols, key);
        if (!f) return;
        const value = valueFor(plan, row, key), raw = rawOf(plan, row, key);
        Object.assign(c.record, row.values, { [key]: value }); /* for checks that compare two boxes */
        const ff = form([f], c.record, { free: true, open: g.Screens.openFor(entity), refText: (rf, r) => (rf.ref === 'students' ? r.adm_no + ' · ' + r.name : '') });
        if (key === 'section_id') ff.el.querySelector('label').textContent = t('class') + ' / ' + t('section') + ' *';
        const x = {
          key, f, ff, raw, edited: false,
          hint: raw && raw !== String(value) ? h('small', { class: 'infile' }, t('bulkInFile', { value: iso(shownRaw(key, raw)) })) : null,
          empty: f.r ? null : btn('⌫', t('bulkLeaveEmpty'), () => { beep('click'); setBox(c, x, ''); recheck(); }, 'link small'),
          same: h('div', { class: 'samefix' })
        };
        c.fields.set(key, x);
        c.body.append(h('div', { class: 'fixfield', 'data-key': key }, ff.el, h('div', { class: 'fixmeta' }, x.hint, x.empty), x.same));
        const took = () => {
          const v = ff.values()[key];
          c.record[key] = v;
          x.edited = true;
          c.dirty.add(key);
          write(c.line, key, f, v);
        };
        ff.onchange = () => showError(c, x);
        ff.el.addEventListener('input', () => { took(); later(400); });
        ff.el.addEventListener('change', () => { took(); if (['ref', 'select', 'date', 'time', 'month', 'bool'].includes(f.type)) later(0); });
        ff.onenter = flush;
      }

      /* the same wrong word is often on many lines: one tap changes them all */
      function offerSame(c, x, row) {
        clear(x.same);
        const word = x.raw.toLowerCase(), value = x.ff.values()[x.key];
        const shared = ['ref', 'select', 'date'].includes(x.f.type) || /^(parent|mother)_/.test(x.key);
        if (!shared || !x.edited || !word || value === '' || row.errors.some(e => keyOf(e) === x.key)) return;
        const others = plan.rows.filter(r => r.line !== c.line && r.status === 'bad' && r.errors.some(e => keyOf(e) === x.key) && rawOf(plan, r, x.key).toLowerCase() === word);
        if (!others.length) return;
        x.same.append(btn('🪄', t('bulkSameFix', { n: others.length, value: iso(shownRaw(x.key, x.raw)) }), () => {
          beep('pop');
          for (const r of others) {
            const theirs = cards.get(r.line), field = theirs && theirs.fields.get(x.key);
            if (field) setBox(theirs, field, value); else write(r.line, x.key, x.f, value);
          }
          recheck();
        }, 'soft small'));
      }

      function paint(c, row) {
        if (!row) return;
        c.errors = row.errors;
        c.dirty.clear();
        const state = row.status === 'ok' ? 'fixed' : row.status;
        const wrong = [...new Set(row.errors.map(keyOf))];
        if (state === 'bad') wrong.forEach(key => addField(c, row, key));
        c.li.className = 'fixcard ' + state;
        const tags = state === 'bad' ? [...new Set(row.errors.map(e => e.label))].map(label => chip(label, 'warn')) : state === 'fixed' ? [chip(t('bulkFixed'), 'ok')] : [];
        clear(c.head).append(...cardHead(state === 'bad' ? '⚠️' : state === 'skip' ? '⏭️' : '✅', c.line, who(plan, row)), ...tags);
        /* what has no box of its own is written out; for the rest the note says why it is left alone */
        c.note.textContent = state === 'bad' ? row.errors.filter(e => !c.fields.has(keyOf(e))).map(errText).join(' · ') : row.notes.join(' · ');
        c.note.hidden = !c.note.textContent;
        if (!c.fields.size) {
          clear(c.body);
          if (state === 'skip') c.body.append(btn('✏️', t('edit'), () => {
            beep('click');
            const now = plan.rows.find(r => r.line === c.line);
            clear(c.body);
            SAME[entity].forEach(key => addField(c, now, key));
            paint(c, now);
          }, 'soft small'));
          return;
        }
        for (const x of c.fields.values()) {
          x.ff.refresh(); /* writes what is still wrong under the box, through onchange */
          const still = state === 'bad' && wrong.includes(x.key);
          if (x.hint) x.hint.hidden = !still;
          if (x.empty) x.empty.hidden = !still || !rawOf(plan, row, x.key);
          offerSame(c, x, row);
        }
      }

      function newCard(line) {
        const c = {
          line, fields: new Map(), record: {}, errors: [], dirty: new Set(),
          head: h('div', { class: 'fixhead' }), note: h('p', { class: 'fixnote' }), body: h('div', { class: 'fixbody' })
        };
        c.li = h('li', { class: 'fixcard', 'data-line': line }, c.head, c.note, c.body);
        cards.set(line, c);
        list.append(c.li);
        return c;
      }

      function goodTable(good) {
        /* a student's section is shown even when the file left it to the app */
        const show = plan.cols.filter(c => plan.header.at[c.key] !== undefined || (entity === 'students' && c.key === 'section')).slice(0, 4);
        /* class and section are shown as understood ("IX" or "5-B" may have been written) */
        const cell = (r, c) => {
          const section = (c.key === 'class' || c.key === 'section') && DB.get('sections', r.values.section_id);
          if (section) return c.key === 'section' ? section.name : (DB.get('classes', section.class_id) || {}).name;
          return shownRaw(c.key, r.cells[plan.header.at[c.key]] || '') || (c.key === 'adm_no' || c.key === 'emp_code' ? t('bulkAuto') : '');
        };
        clear(goodBox);
        goodBox.hidden = !good.length;
        if (good.length) goodBox.append(h('table', { class: 'sheet-table' },
          h('thead', null, h('tr', null, show.map(c => h('th', null, c.label)))),
          h('tbody', null, (allGood ? good : good.slice(0, 5)).map(r => h('tr', null, show.map(c => h('td', null, cell(r, c))))),
            !allGood && good.length > 5 ? h('tr', null, h('td', { colSpan: show.length }, btn('🔽', t('bulkMore', { n: good.length - 5 }), () => { beep('click'); allGood = true; goodTable(good); }, 'soft', { id: 'moreGood' }))) : null)));
      }

      function update() {
        const byLine = new Map(plan.rows.map(r => [r.line, r]));
        const good = plan.rows.filter(r => r.status === 'ok'), bad = plan.rows.filter(r => r.status === 'bad'), skip = plan.rows.filter(r => r.status === 'skip');
        clear(statsBox).append(stat('✅', good.length, t('bulkReady'), 'ok'), stat('⚠️', bad.length, t('bulkBad'), bad.length ? 'warn' : ''), stat('⏭️', skip.length, t('bulkSkip')));
        for (const c of cards.values()) paint(c, byLine.get(c.line));
        /* wrong lines first; also ones that have only now become wrong */
        const waiting = bad.concat(skip).filter(r => !cards.has(r.line));
        for (const r of waiting.splice(0, Math.max(0, limit - cards.size))) paint(newCard(r.line), r);
        clear(more);
        if (waiting.length) more.append(btn('🔽', t('showMore') + ' (' + waiting.length + ')', () => { beep('click'); limit = cards.size + SHOWN; update(); }, 'soft'));
        more.hidden = !waiting.length;
        nothing.hidden = !!plan.rows.length;
        parents.hidden = !plan.newParents.length;
        parents.textContent = '👨‍👩‍👧 ' + t('bulkParents', { n: plan.newParents.length });
        const odd = good.filter(r => r.odd).map(r => r.line);
        oddAges.hidden = !odd.length;
        oddAges.textContent = '🎂 ' + t('bulkAge', { lines: odd.slice(0, 12).join(', ') + (odd.length > 12 ? ' …' : '') });
        hint.hidden = !bad.length;
        list.hidden = !cards.size;
        goodTable(good);
        leftOut.hidden = !(bad.length && good.length);
        leftOut.textContent = t('bulkLeftOut', { n: bad.length });
        saveBtn.lastChild.textContent = t('bulkSave', { n: good.length });
        saveBar.hidden = !good.length;
        saveBar.className = 'actions' + (cards.size ? ' fixbar' : '');
        problemsBtn.hidden = !bad.length;
      }

      clear(box).append(...[
        error ? h('p', { class: 'note warn', role: 'alert' }, '⚠️ ' + error) : null,
        plan.unused ? h('label', { class: 'note warn keepadm' }, h('input', { type: 'checkbox', id: 'keepAdm', checked: keepAdm, onchange: e => { keepAdm = e.target.checked; preview(analyse(entity, table, null, keepAdm)); } }),
          h('span', null, '🔢 ' + t('keepAdmNumbers'))) : null,
        plan.unused && !keepAdm ? h('p', { class: 'note' }, '🔢 ' + t('bulkNumbersNotUsed')) : null,
        entity === 'students' ? h('p', { class: 'note' }, '🔢 ' + t('bulkAutoNumbers')) : null,
        statsBox, nothing, parents, oddAges, hint, list, more, goodBox, leftOut, saveBar,
        h('div', { class: 'actions' }, btn('↩️', t('bulkOther'), () => { beep('click'); clearTimeout(timer); start(); }, 'soft'), problemsBtn)
      ].filter(Boolean));
      update();
    }

    async function save(plan) {
      const total = plan.rows.filter(r => r.status === 'ok').length;
      if (saving || !total) return;
      saving = true;
      const note = busy(t('bulkReading'));
      clear(box).append(note);
      try {
        /* someone may have added records on another device meanwhile: check once more */
        if (DB.remote) { await DB.remote.reloadTable(entity); if (entity === 'students') await DB.remote.reloadTable('guardians'); }
        const fresh = analyse(entity, table, null, keepAdm);
        if (fresh.rows.filter(r => r.status === 'ok').length !== total) { saving = false; return preview(fresh); }
        const before = DB.all(entity).length;
        try {
          await quietly(() => saveAll(fresh, n => { note.lastChild.textContent = t('bulkSaving', { n, total }); }));
        } catch (e) {
          if (DB.remote) await DB.remote.reloadTable(entity).catch(() => {});
          added = Math.max(0, DB.all(entity).length - before);
          throw e;
        }
        added = total;
        saving = false;
        if (shut) { if (after) after(); } else m.close();
        celebrate(t('bulkDone', { n: total }), t(def.label), def.icon);
      } catch (e) {
        saving = false;
        beep('err');
        const why = added ? t('bulkPartly', { n: added, total, why: message(e) }) : message(e);
        /* back to the list, with the corrections still in it; saved lines now show as already there */
        try { preview(analyse(entity, table, null, keepAdm), why); } catch (again) { start(why); }
      }
    }
    start();
    return m;
  }

  /* ---------- many photos, named by admission number or staff ID ---------- */
  /* people are matched by admission number or staff ID; books by ISBN, or by their title */
  const matchCode = entity => (entity === 'staff' ? 'emp_code' : entity === 'books' ? 'isbn' : 'adm_no');
  function matchPhotos(entity, files) {
    const code = matchCode(entity);
    const by = new Map();
    const add = (k, r) => { if (k) by.set(k, by.has(k) && by.get(k) !== r ? null : r); };
    for (const r of DB.all(entity)) {
      add(norm(r[code]), r);
      if (entity === 'books') { add(norm(String(r[code] || '').replace(/-/g, '')), r); add(norm(r.title), r); }
    }
    const found = new Map(), lost = [], twice = [];
    for (const file of files) {
      const stem = file.name.replace(/\.[^.]+$/, '');
      const rec = by.get(norm(stem)) || (entity === 'books' ? by.get(norm(stem.replace(/[_-]+/g, ' '))) || by.get(norm(stem.replace(/-/g, '')))
        : by.get(norm(stem.split(/[\s_(.,]+|\s-\s|-(?=[A-Za-z]{2})/)[0])));
      if (!rec) lost.push(file);
      else if (found.has(rec.id)) twice.push({ file, rec });
      else found.set(rec.id, { rec, file, code: rec[code] });
    }
    return { found: [...found.values()], lost, twice };
  }

  const shrinkPhoto = async (file, side) => g.Photo.canvasFrom(await g.Photo.readFile(file), side || 440).toDataURL('image/jpeg', 0.8);

  function photos(entity, after) {
    const def = S.E[entity];
    const code = matchCode(entity);
    /* a person's photo, or a book's cover */
    const shot = entity === 'books' ? 'cover' : 'photo';
    const nameOf = r => (entity === 'books' ? r.title : r.name);
    const box = h('div', { class: 'stack bulk' });
    let saving = false, done = 0, shut = false, finderNo = 0;
    const m = modal({ icon: '📸', title: t('bulkPhotos') + ': ' + t(def.label), wide: true, body: box, actions: [{ icon: '✖️', label: t('close'), id: 'photosClose', run: () => !saving }], onClose: () => { shut = true; if (done && after) after(); } });
    const start = error => clear(box).append(...[
      error ? h('p', { class: 'note warn', role: 'alert' }, '⚠️ ' + error) : null,
      h('p', null, t(entity === 'staff' ? 'bulkPhotosStaffHelp' : entity === 'books' ? 'bulkCoversHelp' : 'bulkPhotosHelp')),
      chooser('photoFiles', t('bulkPick'), 'image/png,image/jpeg,image/webp,image/gif', true, read)
    ].filter(Boolean));

    async function read(files) {
      const note = busy(t('bulkReading'));
      clear(box).append(note);
      const match = matchPhotos(entity, files);
      const ready = [], loose = [], broken = [];
      const all = match.found.concat(match.lost.map(file => ({ file })), match.twice.map(x => ({ file: x.file, also: x.rec })));
      for (let i = 0; i < all.length; i++) {
        const x = all[i];
        note.lastChild.textContent = t('bulkReadingN', { n: i + 1, total: all.length });
        try { x.data = await shrinkPhoto(x.file, entity === 'books' ? 320 : 440); (x.rec ? ready : loose).push(x); }
        catch (e) { broken.push(x.file.name); }
      }
      preview(ready, loose, broken);
    }

    /* ready: photos that have their person. loose: photos still looking for one (pick it right there) */
    function preview(ready, loose, broken) {
      beep(loose.length || broken.length ? 'err' : 'pop');
      const chosen = new Map(ready.map(x => [x.rec.id, x]));
      let allThumbs = false;
      const statsBox = h('div', { class: 'stats' }), thumbs = h('div', { class: 'thumbs' }), moreCount = h('div', { class: 'actions' });
      const list = h('ul', { class: 'fixlist' }), more = h('div', { class: 'actions' });
      const hint = h('p', { class: 'note' }, '✏️ ' + t(entity === 'staff' ? 'bulkWhoStaff' : 'bulkWhoStudent'));
      const saveBtn = btn('💾', t('save'), () => save([...chosen.values()]), 'primary big', { id: 'photosSave' });
      const saveBar = h('div', { class: 'actions fixbar' }, saveBtn);
      const cardOf = new Map(); /* photo -> its card */
      let shown = 0;
      const label = r => (r[code] ? r[code] + ' · ' : '') + nameOf(r) + (entity === 'students' && r.section_id ? ' (' + title('sections', DB.get('sections', r.section_id)) + ')' : '');
      const everyone = DB.live(entity).slice().sort((a, b) => String(nameOf(a)).localeCompare(String(nameOf(b))));

      function update() {
        const waiting = loose.filter(x => !x.rec).length;
        clear(statsBox).append(stat('✅', chosen.size, t('bulkReady'), 'ok'), stat('❓', waiting, t('bulkNoMatchShort'), waiting ? 'warn' : ''), stat('⚠️', broken.length, t('bulkBad'), broken.length ? 'warn' : ''));
        const picked = [...chosen.values()];
        clear(thumbs).append(...(allThumbs ? picked : picked.slice(0, 60)).map(x => h('figure', null, h('img', { src: x.data, alt: '' }), h('figcaption', null, h('b', null, x.code), ' ', nameOf(x.rec), x.rec[shot] ? h('small', null, t('bulkReplaces')) : null))));
        thumbs.hidden = !picked.length;
        clear(moreCount);
        if (!allThumbs && picked.length > 60) moreCount.append(btn('🔽', t('bulkMore', { n: picked.length - 60 }), () => { beep('click'); allThumbs = true; update(); }, 'soft'));
        moreCount.hidden = !moreCount.childNodes.length;
        saveBtn.lastChild.textContent = t('bulkPhotoSave', { n: chosen.size });
        saveBar.hidden = !chosen.size;
        hint.hidden = !waiting;
      }

      function assign(x, rec) {
        const had = chosen.get(rec.id);
        if (had && had !== x) release(had); /* the newer choice wins, the other photo waits again */
        x.rec = rec;
        x.code = rec[code];
        chosen.set(rec.id, x);
        draw(x);
        update();
      }
      function release(x) {
        chosen.delete(x.rec.id);
        x.rec = null;
        x.code = '';
        if (!loose.includes(x)) loose.push(x);
        if (cardOf.has(x)) draw(x); else addCard(x);
      }

      function draw(x) {
        const li = cardOf.get(x);
        const head = h('div', { class: 'fixhead' }, icon(x.rec ? '✅' : '❓'), h('b', { class: 'who' }, x.file.name), x.rec ? chip(t('bulkFixed'), 'ok') : x.also ? null : chip(t('bulkNoMatchShort'), 'warn'));
        li.className = 'fixcard photo ' + (x.rec ? 'fixed' : 'bad');
        const picture = h('img', { src: x.data, alt: '' });
        if (x.rec) {
          clear(li).append(picture, h('div', { class: 'fixbody' }, head, h('p', { class: 'fixnote' }, label(x.rec)),
            btn('↩️', t('bulkUndo'), () => { beep('click'); release(x); update(); }, 'soft small')));
          return;
        }
        /* a name in the file name ("Aarav Sharma.jpg") is a good first search, when somebody is called that */
        const words = x.file.name.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{M} ]+/gu, ' ').replace(/\s+/g, ' ').trim();
        const known = words.length > 2 && everyone.some(r => norm(nameOf(r)).includes(norm(words)));
        const id = 'who' + (++finderNo);
        const input = h('input', { id, type: 'search', placeholder: ' ', autocomplete: 'off', value: known ? words : '' });
        const found = h('div', { class: 'finds' });
        const search = () => {
          const q = norm(input.value);
          const hits = q ? everyone.filter(r => norm(nameOf(r)).includes(q) || norm(r[code]).startsWith(q)).slice(0, 6) : [];
          clear(found).append(...hits.map(r => btn('👤', label(r), () => { beep('pop'); assign(x, r); }, 'link small')));
        };
        input.addEventListener('input', search);
        clear(li).append(picture, h('div', { class: 'fixbody' }, ...[head,
          x.also ? h('p', { class: 'fixnote' }, t('bulkTwice') + ' ' + label(x.also)) : null,
          h('div', { class: 'fld' }, h('div', { class: 'box' }, input, h('label', { for: id }, t('search')))), found].filter(Boolean)));
        search();
      }
      function addCard(x) {
        const li = h('li');
        cardOf.set(x, li);
        list.append(li);
        draw(x);
      }
      function showMore() {
        loose.slice(shown, shown + SHOWN).forEach(x => { if (!cardOf.has(x)) addCard(x); });
        shown = Math.min(loose.length, shown + SHOWN);
        clear(more);
        if (shown < loose.length) more.append(btn('🔽', t('showMore') + ' (' + (loose.length - shown) + ')', () => { beep('click'); showMore(); }, 'soft'));
        more.hidden = shown >= loose.length;
      }

      clear(box).append(...[
        statsBox,
        broken.length ? h('div', { class: 'note warn' }, h('b', null, t('bulkBroken')), h('p', null, broken.slice(0, 30).join(', ')),
          broken.length > 30 ? btn('🔽', t('bulkMore', { n: broken.length - 30 }), e => { e.currentTarget.previousSibling.textContent = broken.join(', '); e.currentTarget.remove(); }, 'soft') : null) : null,
        hint, list, more, thumbs, moreCount, saveBar,
        h('div', { class: 'actions' }, btn('↩️', t('bulkOther'), () => { beep('click'); start(); }, 'soft'))
      ].filter(Boolean));
      showMore();
      update();
    }
    async function save(ready) {
      if (saving || !ready.length) return;
      saving = true;
      const note = busy(t('bulkSaving', { n: 0, total: ready.length }));
      clear(box).append(note);
      try {
        await quietly(() => DB.batch(async () => {
          for (const x of ready) {
            await DB.update(entity, x.rec.id, { [shot]: x.data }, { quiet: true });
            note.lastChild.textContent = t('bulkSaving', { n: ++done, total: ready.length });
          }
        }));
        DB.log('update', entity, '');
        saving = false;
        if (shut) { if (after) after(); } else m.close();
        celebrate(t('bulkPhotoDone', { n: done }), t(def.label), '📸');
      } catch (e) {
        saving = false;
        beep('err');
        start(t('bulkPartly', { n: done, total: ready.length, why: message(e) }));
      }
    }
    start();
    return m;
  }

  /* ---------- a class's marks from a sheet ---------- */
  /* o: { name, students: [student], max, fill(studentId, text) } - nothing is saved here */
  function marks(o) {
    const box = h('div', { class: 'stack bulk' });
    let filled = 0;
    const m = modal({ icon: '💯', title: t('marksUpload'), wide: true, body: box, actions: [{ icon: '✖️', label: t('close') }] });
    const columnsFor = () => [['adm_no', 'admNo'], ['name', 'name'], ['marks', 'marks']].map(([key, label]) => ({ key, label: t(label), names: new Set([key, ...everyLang(label), ...(ALSO[key] || [])].map(norm)) }));
    const sheet = () => saveCsv('marks-' + o.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') + '.csv',
      [columnsFor().map(c => c.label)].concat(o.students.map(s => [s.adm_no, s.name, ''])));
    const fits = text => /^(ab|abs|absent|a\/b)$/i.test(text) || (/^\d{1,4}(\.\d{1,2})?$/.test(text) && Number(text) <= o.max);
    const done = () => { m.close(); toast(t('marksFilled', { n: filled }), '💯'); };

    async function read(files) {
      clear(box).append(busy(t('bulkReading')));
      try {
        const rows = await readTable(files[0]);
        const header = findHeader(rows, columnsFor());
        if (!header || header.at.marks === undefined) throw Object.assign(fail('errColumns'), { vars: { list: t('marks') } });
        const byNo = new Map(o.students.map(s => [norm(s.adm_no), s])), byName = new Map(o.students.map(s => [norm(s.name), s]));
        const wrong = [];
        filled = 0;
        for (let i = header.i + 1; i < rows.length; i++) {
          const cell = key => (header.at[key] === undefined ? '' : rows[i][header.at[key]] || '');
          const text = cell('marks').replace(/\s/g, '');
          if (!text) continue;
          const s = byNo.get(norm(cell('adm_no'))) || (!cell('adm_no') && byName.get(norm(cell('name'))));
          if (s && fits(text)) { o.fill(s.id, text); filled++; }
          else wrong.push({ line: i + 1, who: cell('name') || cell('adm_no'), s: s || null, text });
        }
        if (!wrong.length) { beep('ok'); return done(); }
        beep('err');
        fix(wrong);
      } catch (e) { beep('err'); start(e.key ? t(e.key, e.vars) : t('errFile')); }
    }

    /* lines that did not fit: each is put right here and then goes into the marks list */
    function fix(wrong) {
      let left = wrong.length, shown = 0;
      const pending = new Set(); /* cards that are still open: "Done" takes the ones already filled in */
      const statsBox = h('div', { class: 'stats' }), list = h('ul', { class: 'fixlist' }), more = h('div', { class: 'actions' });
      const count = () => clear(statsBox).append(stat('✅', filled, t('bulkReady'), 'ok'), stat('⚠️', left, t('bulkBad'), left ? 'warn' : ''));
      function card(p) {
        const id = 'mk' + p.line;
        const head = h('div', { class: 'fixhead' }, ...cardHead('⚠️', p.line, p.who), chip(t(p.s ? 'marks' : 'student'), 'warn'));
        const body = h('div', { class: 'fixbody' });
        const li = h('li', { class: 'fixcard bad', 'data-line': p.line }, head, body);
        const pick = p.s ? null : h('select', { id: id + 's' }, h('option', { value: '' }, t('choose')), o.students.map(s => h('option', { value: s.id }, s.adm_no + ' · ' + s.name)));
        const score = h('input', { id: id + 'm', type: 'text', inputMode: 'decimal', placeholder: ' ', autocomplete: 'off', maxLength: 7, value: p.text });
        const err = h('small', { class: 'err', id: id + 'e', 'aria-live': 'polite' });
        const ok = btn('✔️', t('ok'), () => apply(), 'primary small');
        const pickBox = pick && h('div', { class: 'fld always' }, h('div', { class: 'box' }, pick, h('label', { for: id + 's' }, t('marksWho'))));
        const scoreBox = h('div', { class: 'fld' }, h('div', { class: 'box' }, score, h('label', { for: id + 'm' }, t('marks') + ' (0–' + o.max + ')')), err);
        const checkBoxes = () => {
          const bad = fits(score.value.trim()) ? '' : t('errRange', { min: 0, max: o.max });
          err.textContent = bad;
          score.setAttribute('aria-invalid', String(!!bad));
          scoreBox.classList.toggle('bad', !!bad); /* the same red edge as the other cards */
          if (pickBox) pickBox.classList.toggle('bad', !pick.value);
          ok.disabled = !!bad || (!!pick && !pick.value);
        };
        function apply() {
          if (ok.disabled) return;
          const s = p.s || o.students.find(x => x.id === pick.value), text = score.value.trim();
          o.fill(s.id, text);
          filled++; left--;
          beep('pop');
          li.className = 'fixcard fixed';
          clear(head).append(...cardHead('✅', p.line, s.name + ' — ' + text), chip(t('bulkFixed'), 'ok'));
          clear(body);
          pending.delete(apply);
          count();
        }
        score.setAttribute('aria-describedby', id + 'e');
        score.addEventListener('input', () => { score.value = score.value.replace(/[^\d.]/g, ''); checkBoxes(); });
        score.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); apply(); } });
        if (pick) pick.addEventListener('change', checkBoxes);
        body.append(...[pickBox, scoreBox, h('div', { class: 'fixok' }, ok)].filter(Boolean));
        checkBoxes();
        pending.add(apply);
        return li;
      }
      function showMore() {
        wrong.slice(shown, shown + SHOWN).forEach(p => list.append(card(p)));
        shown = Math.min(wrong.length, shown + SHOWN);
        clear(more);
        if (shown < wrong.length) more.append(btn('🔽', t('showMore') + ' (' + (wrong.length - shown) + ')', () => { beep('click'); showMore(); }, 'soft'));
        more.hidden = shown >= wrong.length;
      }
      clear(box).append(statsBox, h('p', { class: 'note' }, '✏️ ' + t('marksFixHint')), list, more,
        h('div', { class: 'actions fixbar' }, btn('👍', t('bulkFinish'), () => { [...pending].forEach(apply => apply()); beep('ok'); done(); }, 'primary big', { id: 'marksDone' })));
      count();
      showMore();
    }

    const start = error => clear(box).append(...[
      error ? h('p', { class: 'note warn', role: 'alert' }, '⚠️ ' + error) : null,
      h('ol', { class: 'steps' },
        h('li', null, h('p', null, t('marksStep1')), h('div', { class: 'actions' }, btn('⬇️', t('marksSheet'), () => { beep('click'); sheet(); }, 'soft big', { id: 'marksTemplate' }))),
        h('li', null, h('p', null, t('marksStep2'))),
        h('li', null, h('p', null, t('marksStep3')), chooser('marksFile', t('bulkChoose'), '.csv,.xlsx,text/csv', false, read)))
    ].filter(Boolean));
    start();
    return m;
  }

  g.Bulk = { can, open, photos, marks, readTable, analyse, columns, toDate, parseCsv, matchPhotos };
})(window);
