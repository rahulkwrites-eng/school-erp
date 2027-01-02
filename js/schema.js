/* schema.js
   One place that describes every record in the school ERP.
   Screens, validation, delete rules, WhatsApp commands and the database SQL
   are all made from this file, so change a field here and nowhere else.
   One database can hold many schools. Every record except a school itself belongs to
   one school (school_id). That is added by the store and the database, not listed here. */
(function (g) {
  'use strict';

  const E = {};
  const ORDER = [];
  const F = (n, type, o) => Object.assign({ n, type }, o || {});
  const def = (name, d) => { d.name = name; E[name] = d; ORDER.push(name); };

  const OPT = {
    board: ['CBSE', 'ICSE', 'NIOS', 'IB', 'Cambridge', 'State', 'other'],
    gender: ['male', 'female', 'other'],
    cardStyle: ['card_both', 'card_percent', 'card_grade', 'card_holistic'],
    relation: ['father', 'mother', 'guardian'],
    livesWith: ['both', 'mother', 'father', 'guardian'],
    staffKind: ['teacher', 'office', 'support'],
    blood: ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'],
    category: ['GEN', 'OBC', 'SC', 'ST', 'EWS'],
    docKind: ['birth', 'transfer', 'marksheet', 'medical', 'aadhaar', 'pan', 'idproof', 'address', 'caste', 'income', 'qualification', 'experience', 'other'],
    religion: ['hindu', 'muslim', 'christian', 'sikh', 'buddhist', 'jain', 'parsi', 'other'],
    cwsn: ['visual', 'hearing', 'speech', 'locomotor', 'intellectual', 'learning', 'multiple', 'other'],
    day: ['1', '2', '3', '4', '5', '6'],
    dutyDay: ['all', '1', '2', '3', '4', '5', '6'],
    att: ['P', 'A', 'L', 'H'],
    freq: ['monthly', 'quarterly', 'yearly', 'once'],
    feeFor: ['everyone', 'chosen'],
    admFor: ['anyadm', 'newadm', 'oldadm'],
    concCategory: ['sibling', 'staffchild', 'merit', 'need', 'girl', 'rte', 'sports', 'other'],
    concPer: ['year', 'each'],
    appoint: ['permanent', 'probation', 'contract', 'parttime', 'guest'],
    tet: ['none', 'ctet', 'statetet', 'ctetboth'],
    verify: ['pending', 'done'],
    pickRel: ['father', 'mother', 'guardian', 'grandparent', 'relative', 'driver', 'other'],
    cardState: ['active', 'pending', 'blocked'],
    payState: ['confirmed', 'pending', 'rejected'],
    mode: ['cash', 'upi', 'bank', 'cheque'],
    person: ['staff', 'student'],
    decision: ['pending', 'approved', 'rejected'],
    house: ['h1', 'h2', 'h3', 'h4'],
    yesNo: ['yes', 'no'],
    trip: ['go', 'back'],
    requestKind: ['student', 'parent', 'newparent', 'document', 'removedoc', 'selfstaff'],
    claim: ['pending', 'received', 'rejected'],
    eventKind: ['holiday', 'event', 'exam', 'ptm', 'working'],
    eventFor: ['all', 'students', 'parents', 'teachers', 'staff', 'classes'],
    nthSat: ['1', '2', '3', '4', '5'],
    /* how a library book came back */
    bookBack: ['good', 'slight', 'heavy', 'useless', 'lost', 'other'],
    lossKind: ['useless', 'lost'],
    /* the hostel: a pass to go out, how the parent said yes, the night roll call and the mess week */
    gateState: ['asked', 'approved', 'rejected', 'cancelled'],
    parentHow: ['app', 'phone', 'person'],
    nightAtt: ['P', 'A', 'L'],
    meal: ['breakfast', 'lunch', 'snacks', 'dinner'],
    weekDay: ['1', '2', '3', '4', '5', '6', '7'],
    audience: ['all', 'parents', 'students', 'teachers', 'staff'],
    ticket: ['open', 'progress', 'closed'],
    source: ['walkin', 'phone', 'online', 'reference'],
    lead: ['new', 'followup', 'admitted', 'closed'],
    certKind: ['bonafide', 'dob', 'character', 'tc', 'feepaid', 'attendance', 'nodues', 'medium', 'merit', 'participation', 'other', 'experience', 'relieving', 'salary', 'service', 'noc', 'appointment', 'appreciation'],
    certState: ['requested', 'issued', 'rejected'],
    alertKind: ['fee'],
    /* the kinds of question a real paper has */
    qtype: ['mcq', 'multi', 'ar', 'tf', 'blank', 'match', 'oneword', 'order', 'numeric', 'odd', 'vsa', 'sa', 'la', 'case', 'diagram', 'map'],
    qlevel: ['easy', 'average', 'hard'],
    qskill: ['knowledge', 'understanding', 'application'],
    fileArea: ['ebook', 'homework', 'answer', 'notice', 'leave', 'complaint', 'gallery', 'expense', 'lesson', 'exam'],
    medium: ['english', 'hindi', 'both', 'regional'],
    vehicle: ['bus', 'van', 'auto'],
    conduct: ['excellent', 'good', 'fair'],
    hostel: ['boys', 'girls'],
    role: ['super_admin', 'admin', 'teacher', 'staff', 'other', 'parent', 'student'],
    userStatus: ['active', 'pending', 'blocked']
  };

  /* Permissions: c=create r=read u=update d=delete o=only own rows.
     super_admin can always do everything. */
  const MASTER = { admin: 'crud', teacher: 'r', staff: 'r', other: 'r', parent: 'r', student: 'r' };

  /* only the owner adds schools; each school's office edits its own */
  def('school', {
    icon: '🏫', group: 'system', label: 'school', single: true,
    acl: { admin: 'ru', teacher: 'r', staff: 'r', other: 'r', parent: 'r', student: 'r' },
    fields: [
      F('name', 'text', { l: 'schoolName', r: 1, max: 60 }),
      F('code', 'code', { l: 'schoolCode', u: 1, max: 12 }),
      F('tagline', 'text', { max: 80, l: 'motto' }),
      F('logo_emoji', 'text', { l: 'logoEmoji', max: 4, hidden: 1 }),
      F('logo', 'image'),
      F('photo', 'image', { l: 'schoolPhoto' }),
      F('board', 'select', { opts: OPT.board }),
      F('medium', 'select', { l: 'medium', opts: OPT.medium }),
      /* which state board, or which other one */
      F('board_name', 'text', { l: 'boardName', max: 60, showIf: ['board', v => v === 'State' || v === 'other'] }),
      /* left empty: the board's usual pass mark */
      F('pass_pct', 'int', { l: 'passPct', min: 0, max: 100 }),
      /* who answers a family's questions about their details */
      F('privacy_contact', 'text', { l: 'privacyContact', max: 80 }),
      /* the online admission form, turned on and off from the enquiries page */
      F('apply_open', 'bool', { l: 'applyTitle', hidden: 1 }),
      /* the holistic card's three levels in the school's own words, comma separated; empty: NCERT's */
      F('hpc_levels', 'text', { l: 'hpcLevels', max: 80 }),
      F('udise', 'udise'),
      F('affiliation', 'code', { l: 'affiliation' }),
      F('principal', 'name'),
      F('phone', 'mobile', { l: 'mobile' }),
      F('email', 'email'),
      F('address', 'area'),
      F('pincode', 'pin'),
      F('whatsapp', 'mobile', { l: 'whatsappNo' }),
      F('fee_due_day', 'int', { l: 'feeDueDay', min: 1, max: 28 }),
      F('late_fee', 'money', { l: 'lateFee', min: 0, max: 10000 }),
      F('house_names', 'text', { l: 'houses', max: 80, hidden: 1 }),
      F('late_fee_from', 'month', { hidden: 1 }),
      F('upi_id', 'upi', { l: 'upiId', max: 50 }),
      F('gstin', 'code', { l: 'gstin', max: 15 }),
      /* all concessions of one child together can take off at most this much of the school fees */
      /* which Saturdays of a month are off, for children and for staff, and which are half days */
      F('sat_off', 'multi', { opts: OPT.nthSat, l: 'satOff' }),
      F('sat_half', 'multi', { opts: OPT.nthSat, l: 'satHalf' }),
      F('staff_sat_off', 'multi', { opts: OPT.nthSat, l: 'staffSatOff' }),
      F('concession_cap', 'int', { l: 'concCap', min: 1, max: 100, d: 50 }),
      /* who looks after each hostel; set from the hostel rooms page */
      /* the library's rules; changed from the library page */
      F('lib_late_day', 'money', { hidden: 1, l: 'lateDayRate', min: 0, max: 1000, d: 1 }),
      F('lib_slight_pct', 'int', { hidden: 1, l: 'slightPct', min: 0, max: 100, d: 25 }),
      F('lib_heavy_pct', 'int', { hidden: 1, l: 'heavyPct', min: 0, max: 100, d: 50 }),
      F('lib_lost_pct', 'int', { hidden: 1, l: 'lostPct', min: 0, max: 300, d: 100 }),
      F('lib_max_books', 'int', { hidden: 1, l: 'maxBooks', min: 1, max: 20, d: 2 }),
      /* mess meal times, as 07:30-08:30; changed from the hostel page */
      F('mess_breakfast', 'text', { hidden: 1, l: 'o_breakfast', max: 11 }),
      F('mess_lunch', 'text', { hidden: 1, l: 'o_lunch', max: 11 }),
      F('mess_snacks', 'text', { hidden: 1, l: 'o_snacks', max: 11 }),
      F('mess_dinner', 'text', { hidden: 1, l: 'o_dinner', max: 11 }),
      F('warden_boys', 'text', { hidden: 1, l: 'wardenBoys', max: 60 }),
      F('warden_girls', 'text', { hidden: 1, l: 'wardenGirls', max: 60 }),
      /* salary rules (PF, ESI); changed from the salary page */
      F('pf_rate', 'num', { hidden: 1, min: 0, max: 30, d: 12 }),
      F('pf_er_rate', 'num', { hidden: 1, min: 0, max: 30, d: 12 }),
      F('pf_admin_rate', 'num', { hidden: 1, min: 0, max: 10, d: 1 }),
      F('pf_limit', 'money', { hidden: 1, d: 25000 }),
      F('esi_rate', 'num', { hidden: 1, min: 0, max: 10, d: 0.75 }),
      F('esi_er_rate', 'num', { hidden: 1, min: 0, max: 10, d: 3.25 }),
      F('esi_limit', 'money', { hidden: 1, d: 21000 })
    ],
    title: ['name']
  });

  def('sessions', {
    icon: '📅', group: 'masters', label: 'sessions', one: 'session', acl: MASTER,
    fields: [
      F('name', 'code', { l: 'session', r: 1, u: 1, max: 12 }),
      F('start_date', 'date', { r: 1 }),
      F('end_date', 'date', { r: 1, after: 'start_date' }),
      F('is_current', 'bool')
    ],
    title: ['name'], sort: 'start_date'
  });

  def('classes', {
    icon: '🎒', group: 'masters', label: 'classes', one: 'class', acl: MASTER,
    fields: [
      F('name', 'code', { l: 'class', r: 1, u: 1, max: 10 }),
      F('order_no', 'int', { l: 'order', r: 1, min: 0, max: 99 }),
      /* what the report card of this class shows */
      F('card_style', 'select', { l: 'cardStyle', opts: OPT.cardStyle })
    ],
    title: ['name'], sort: 'order_no'
  });

  def('sections', {
    icon: '🔤', group: 'masters', label: 'sections', one: 'section', acl: MASTER,
    uniq: [['class_id', 'name']],
    fields: [
      F('class_id', 'ref', { ref: 'classes', r: 1 }),
      F('name', 'code', { l: 'section', r: 1, max: 5 }),
      F('teacher_id', 'ref', { ref: 'staff', l: 'classTeacher', filter: { kind: 'teacher' } }),
      F('room', 'code', { max: 10 }),
      F('capacity', 'int', { min: 1, max: 200 })
    ],
    title: ['class_id', 'name']
  });

  def('subjects', {
    icon: '📚', group: 'masters', label: 'subjects', one: 'subject', acl: MASTER,
    fields: [
      F('name', 'text', { l: 'subject', r: 1, u: 1, max: 40 }),
      /* the classes that study it; none ticked means every class */
      F('classes', 'multi', { ref: 'classes', l: 'classes', order: c => Number(c.order_no) || 0 }),
      /* graded only (like art or games): no numbers, not in totals */
      F('grade_only', 'bool', { l: 'gradeOnly' }),
      F('max_marks', 'int', { r: 1, min: 1, max: 1000, d: 100, hidden: 1 })
    ],
    title: ['name']
  });

  /* what is different about a subject in one class: its pass mark, whether a child chooses it, practical marks */
  def('class_subjects', {
    icon: '📗', group: 'system', label: 'subjects', one: 'subject', acl: MASTER,
    uniq: [['class_id', 'subject_id']],
    fields: [
      F('class_id', 'ref', { ref: 'classes', r: 1, weak: 1 }),
      F('subject_id', 'ref', { ref: 'subjects', r: 1, weak: 1 }),
      F('pass_pct', 'int', { l: 'passPct', min: 0, max: 100 }),
      F('optional', 'bool', { l: 'optionalSubject' }),
      F('practical_max', 'int', { l: 'practicalMax', min: 0, max: 200 })
    ],
    title: ['class_id', 'subject_id']
  });

  def('departments', {
    icon: '🏬', group: 'masters', label: 'departments', one: 'department', acl: MASTER,
    fields: [F('name', 'text', { l: 'department', r: 1, u: 1, max: 40 })],
    title: ['name']
  });

  def('designations', {
    icon: '🪪', group: 'masters', label: 'designations', one: 'designation', acl: MASTER,
    fields: [
      F('name', 'text', { l: 'designation', r: 1, u: 1, max: 40 }),
      F('department_id', 'ref', { ref: 'departments' })
    ],
    title: ['name']
  });

  def('staff', {
    icon: '🧑‍🏫', group: 'people', label: 'staffAll', one: 'staffOne', own: 'self_staff',
    acl: { admin: 'crud', staff: 'ro', teacher: 'ro', other: 'ro' },
    fields: [
      F('emp_code', 'code', { l: 'empCode', r: 1, u: 1, max: 12 }),
      F('name', 'name', { r: 1 }),
      F('kind', 'select', { l: 'type', opts: OPT.staffKind, r: 1 }),
      F('mobile', 'mobile', { r: 1, u: 1 }),
      /* the department first, then only its designations */
      F('designation_id', 'ref', { ref: 'designations', within: 'department' }),
      F('gender', 'select', { opts: OPT.gender, r: 1, soft: 1 }),
      F('dob', 'date', { r: 1, soft: 1, past: 1, age: [18, 80] }),
      F('join_date', 'date', { r: 1, soft: 1 }),
      F('emergency_name', 'name', { r: 1, soft: 1, l: 'emergencyName' }),
      F('emergency_mobile', 'mobile', { r: 1, soft: 1, l: 'emergencyMobile' }),
      F('emergency_relation', 'text', { l: 'emergencyRelation', max: 30, part: 'moreDetails' }),
      F('father_name', 'name', { l: 'fatherSpouse', part: 'moreDetails' }),
      F('blood', 'select', { opts: OPT.blood, part: 'moreDetails' }),
      F('appoint_type', 'select', { l: 'appointType', opts: OPT.appoint, part: 'moreDetails' }),
      F('email', 'email', { part: 'moreDetails' }),
      F('category', 'select', { opts: OPT.category, pii: 1, part: 'moreDetails' }),
      F('disability', 'select', { l: 'cwsn', opts: OPT.cwsn, pii: 1, part: 'moreDetails' }),
      F('qualification', 'text', { max: 60, words: 1, part: 'workPart' }),
      F('pro_qualification', 'text', { l: 'proQualification', max: 60, part: 'workPart' }),
      F('tet', 'select', { opts: OPT.tet, part: 'workPart' }),
      F('teach_subjects', 'multi', { ref: 'subjects', l: 'teachSubjects', part: 'workPart', showIf: ['kind', ['teacher']] }),
      F('experience', 'int', { l: 'experienceYears', min: 0, max: 60, part: 'workPart' }),
      F('training', 'text', { max: 100, part: 'workPart' }),
      /* the monthly pay: basic, dearness, house rent and the rest; each month's salary is made from these */
      F('salary', 'money', { l: 'basic', pii: 1, part: 'payPart' }),
      F('da', 'money', { l: 'da', pii: 1, min: 0, max: 1000000, part: 'payPart' }),
      F('hra', 'money', { l: 'hra', pii: 1, min: 0, max: 1000000, part: 'payPart' }),
      F('other_pay', 'money', { l: 'otherPay', pii: 1, min: 0, max: 1000000, part: 'payPart' }),
      F('pf_on', 'bool', { l: 'pfOn', part: 'payPart' }),
      F('uan', 'code', { l: 'uan', pii: 1, max: 12, part: 'payPart' }),
      F('esi_on', 'bool', { l: 'esiOn', part: 'payPart' }),
      F('esic_no', 'code', { l: 'esicNo', pii: 1, max: 20, part: 'payPart' }),
      F('address', 'area', { pii: 1, part: 'moreDetails' }),
      F('perm_address', 'area', { l: 'permAddress', pii: 1, part: 'moreDetails' }),
      F('aadhaar4', 'aadhaar4', { pii: 1, part: 'moreDetails' }),
      F('pan', 'pan', { l: 'pan', pii: 1, part: 'moreDetails' }),
      F('bank_name', 'text', { l: 'bankName', max: 40, part: 'payPart' }),
      F('bank_account', 'code', { l: 'bankAccount', pii: 1, max: 20, part: 'payPart' }),
      F('ifsc', 'code', { l: 'ifsc', pii: 1, max: 11, part: 'payPart' }),
      F('police_verify', 'select', { l: 'policeVerify', opts: OPT.verify, part: 'papersPart' }),
      F('police_date', 'date', { l: 'policeDate', past: 1, part: 'papersPart', showIf: ['police_verify', 'done'] }),
      F('medical', 'text', { l: 'medicalFit', max: 100, part: 'papersPart' }),
      F('licence_no', 'code', { l: 'licenceNo', pii: 1, max: 20, part: 'papersPart' }),
      F('licence_expiry', 'date', { l: 'licenceExpiry', part: 'papersPart' }),
      F('photo', 'image'),
      /* only when editing: filling it moves the person to the ones who have left */
      F('leave_date', 'date', { l: 'leaveDate', past: 1, edit: 1 }),
      F('leave_reason', 'text', { l: 'leaveReason', max: 100, edit: 1, showIf: ['leave_date', v => !!v] })
    ],
    title: ['name'], sub: ['designation_id', 'mobile']
  });

  /* anything else a person looks after: exam in-charge, sports, the fee counter */
  def('duties', {
    icon: '📌', group: 'people', label: 'duties', one: 'duty', own: 'staff_id',
    acl: { admin: 'crud', staff: 'r', teacher: 'ro', other: 'ro' },
    fields: [
      F('staff_id', 'ref', { ref: 'staff', r: 1 }),
      F('name', 'text', { l: 'duty', r: 1, max: 60 }),
      /* when: a weekday (or every day) or one date, and from what time to what; a duty without a time blocks nothing */
      F('day', 'select', { opts: OPT.dutyDay, l: 'dutyDay' }),
      F('date', 'date', { l: 'dutyDate', showIf: ['day', v => !v] }),
      F('start_time', 'time'),
      F('end_time', 'time', { after: 'start_time' }),
      F('note', 'text', { max: 100 })
    ],
    title: ['name'], sub: ['staff_id', 'day', 'start_time', 'note']
  });

  def('guardians', {
    icon: '👨‍👩‍👧', group: 'people', label: 'parents', one: 'parent', own: 'guardian', view: 'guardian_basic', basic: ['student'], ask: ['teacher', 'staff'],
    acl: { admin: 'crud', staff: 'crud', teacher: 'r', parent: 'ro', student: 'ro' },
    /* a father and a mother may share one phone: the same number may not repeat for the same relation */
    perSchool: [['relation', 'mobile']],
    fields: [
      F('name', 'name', { r: 1 }),
      F('relation', 'select', { opts: OPT.relation, r: 1 }),
      /* how a guardian is related to the child: uncle, grandmother... */
      F('kinship', 'text', { l: 'kinship', max: 40, words: 1, showIf: ['relation', ['guardian']] }),
      F('mobile', 'mobile'),
      F('mobile2', 'mobile', { l: 'altMobile', differs: 'mobile' }),
      F('email', 'email'),
      F('qualification', 'text', { max: 60, words: 1 }),
      F('occupation', 'text', { max: 40, words: 1 }),
      F('job_title', 'text', { l: 'designation', max: 60, words: 1 }),
      F('income', 'money', { l: 'income', pii: 1 }),
      F('office_address', 'area', { l: 'officeAddress', pii: 1 }),
      F('office_phone', 'phone', { l: 'officePhone' }),
      F('address', 'area', { pii: 1 }),
      F('aadhaar4', 'aadhaar4', { pii: 1 }),
      F('pan', 'pan', { l: 'pan', pii: 1 }),
      F('photo', 'image')
    ],
    title: ['name'], sub: ['relation', 'mobile']
  });

  def('students', {
    icon: '🧒', group: 'people', label: 'students', one: 'student', own: 'self_student', view: 'student_basic', ask: ['teacher', 'staff'],
    acl: { admin: 'crud', staff: 'crud', teacher: 'r', parent: 'ro', student: 'ro' },
    fields: [
      F('name', 'name', { r: 1 }),
      F('section_id', 'ref', { ref: 'sections', r: 1 }),
      F('house', 'select', { l: 'house', opts: OPT.house, hidden: 1 }),
      /* the first person to call; also one of the three below */
      F('guardian_id', 'ref', { ref: 'guardians', l: 'firstContact', r: 1 }),
      F('father_id', 'ref', { ref: 'guardians', l: 'o_father' }),
      F('mother_id', 'ref', { ref: 'guardians', l: 'o_mother' }),
      F('local_guardian_id', 'ref', { ref: 'guardians', l: 'o_guardian' }),
      /* brothers and sisters joined by hand carry the same mark */
      F('family_id', 'text', { l: 'siblings', hidden: 1 }),
      F('adm_no', 'code', { l: 'admNo', r: 1, u: 1, max: 12 }),
      F('roll_no', 'int', { l: 'rollNo', min: 1, max: 999 }),
      /* given by the school board: registration from class 9, a board roll number in 10 and 12 */
      F('board_reg_no', 'code', { l: 'boardRegNo', max: 20, u: 1 }),
      F('board_roll_no', 'code', { l: 'boardRollNo', max: 20 }),
      /* soft: the screens ask for it; records made before stay as they are in the database */
      F('gender', 'select', { opts: OPT.gender, r: 1, soft: 1 }),
      F('dob', 'date', { past: 1, r: 1, soft: 1, age: [2, 25] }),
      F('mobile', 'mobile'),
      F('email', 'email'),
      F('blood', 'select', { opts: OPT.blood }),
      F('category', 'select', { opts: OPT.category, pii: 1 }),
      F('religion', 'select', { opts: OPT.religion, pii: 1 }),
      F('route_id', 'ref', { ref: 'routes', l: 'route' }),
      F('disabled_on', 'date', { hidden: 1, l: 'disabled' }),
      F('address', 'area', { pii: 1 }),
      F('pincode', 'pin', { pii: 1 }),
      F('perm_address', 'area', { l: 'permAddress', pii: 1 }),
      F('perm_pincode', 'pin', { l: 'permPincode', pii: 1 }),
      /* `part` groups boxes into a part of the form that opens and shuts */
      F('birth_place', 'text', { l: 'birthPlace', max: 60, words: 1, part: 'moreDetails' }),
      F('mother_tongue', 'text', { l: 'motherTongue', max: 30, words: 1, part: 'moreDetails' }),
      F('nationality', 'text', { l: 'nationality', max: 30, words: 1, soft: 1, d: 'Indian', part: 'moreDetails' }),
      /* only the last four digits of Aadhaar are ever kept, and it is never compulsory */
      F('aadhaar4', 'aadhaar4', { pii: 1, part: 'moreDetails' }),
      F('aadhaar_name', 'name', { l: 'aadhaarName', pii: 1, part: 'moreDetails' }),
      F('pen', 'pen', { pii: 1, u: 1, part: 'moreDetails' }),
      F('apaar', 'apaar', { pii: 1, u: 1, part: 'moreDetails' }),
      /* what the government school report (UDISE+) asks about each child */
      F('rte', 'bool', { l: 'rteAdmission', quiet: 1, part: 'moreDetails' }),
      F('bpl', 'bool', { l: 'bplCard', pii: 1, quiet: 1, part: 'moreDetails' }),
      F('cwsn', 'select', { l: 'cwsn', opts: OPT.cwsn, pii: 1, part: 'moreDetails' }),
      F('height_cm', 'int', { l: 'heightCm', min: 40, max: 230, part: 'healthPart' }),
      F('weight_kg', 'num', { l: 'weightKg', min: 2, max: 200, part: 'healthPart' }),
      /* what every teacher must know at once (an allergy, asthma); the full history is private */
      F('health_alert', 'text', { l: 'healthAlert', max: 100, part: 'healthPart' }),
      F('medical_history', 'area', { l: 'medicalHistory', pii: 1, part: 'healthPart' }),
      F('prev_school', 'text', { l: 'prevSchool', max: 80, words: 1, part: 'prevSchoolPart' }),
      F('prev_class', 'code', { l: 'prevClass', max: 10, part: 'prevSchoolPart' }),
      F('prev_tc_no', 'code', { l: 'prevTcNo', max: 20, part: 'prevSchoolPart' }),
      F('prev_tc_date', 'date', { l: 'prevTcDate', past: 1, part: 'prevSchoolPart' }),
      F('lives_with', 'select', { l: 'livesWith', opts: OPT.livesWith }),
      F('emergency_name', 'name', { l: 'emergencyName' }),
      F('emergency_relation', 'text', { l: 'emergencyRelation', max: 40, words: 1 }),
      F('emergency_mobile', 'mobile', { l: 'emergencyMobile' }),
      F('pickup', 'text', { l: 'pickup', max: 100 }),
      F('staff_parent_id', 'ref', { ref: 'staff', l: 'staffParent' }),
      F('join_date', 'date'),
      F('opening_due', 'money', { l: 'openingDue', min: 0, max: 1000000, office: 1 }),
      /* new or old admission, for the fees of one year; blank: worked out from the date of joining */
      F('fee_as', 'select', { l: 'feeAs', opts: ['newadm', 'oldadm'], office: 1, quiet: 1 }),
      F('fee_as_session', 'ref', { ref: 'sessions', l: 'session', hidden: 1, weak: 1 }),
      /* the optional subjects this child takes (Maths or Biology in classes 11 and 12) */
      F('opted', 'text', { l: 'optionalSubject', max: 300, hidden: 1 }),
      /* the parent agreed to the school keeping these details; the day is written with it */
      F('consent', 'bool', { l: 'parentConsent', quiet: 1 }),
      F('consent_date', 'date', { l: 'consentDate', hidden: 1 }),
      F('photo', 'image'),
      /* added by an office login outside the admission cell: waits for the class teacher or an admin */
      F('approval', 'text', { hidden: 1, max: 10 }),
      /* only when editing: filling it moves the child to the ones who have left */
      F('leave_date', 'date', { l: 'leaveDate', past: 1, edit: 1, office: 1 }),
      F('leave_reason', 'text', { l: 'leaveReason', max: 100, edit: 1, office: 1, showIf: ['leave_date', v => !!v] }),
      /* passed out of the last class (or added by hand), and the year they passed */
      F('alumni', 'bool', { hidden: 1 }),
      F('batch', 'text', { hidden: 1, max: 20 })
    ],
    title: ['name'], sub: ['section_id', 'adm_no']
  });

  /* the class of a child in a school year (no class = passed out that year) */
  /* who may take a child home: a card with their photo and number; brothers and sisters share it */
  def('pickups', {
    icon: '🤝', group: 'people', label: 'pickups', one: 'pickupPerson', own: 'student_id', custom: true,
    uniq: [['card_no', 'student_id']],
    acl: { admin: 'crud', staff: 'cru', teacher: 'r', other: 'r', parent: 'cro', student: 'ro' },
    fields: [
      F('card_no', 'code', { l: 'cardNo', r: 1, max: 12 }),
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('name', 'name', { r: 1 }),
      F('relation', 'select', { l: 'relation', opts: OPT.pickRel, r: 1 }),
      F('mobile', 'mobile', { r: 1 }),
      F('photo', 'image'),
      F('status', 'select', { opts: OPT.cardState, d: 'active' }),
      /* the card is good for one school year */
      F('session_id', 'ref', { ref: 'sessions', l: 'session', hidden: 1 })
    ],
    title: ['name'], sub: ['card_no', 'relation']
  });

  def('enrolments', {
    icon: '🎓', group: 'masters', label: 'enrolments', one: 'enrolment', own: 'student_id', custom: true,
    uniq: [['student_id', 'session_id']],
    acl: { admin: 'crud', staff: 'r', teacher: 'r', parent: 'ro', student: 'ro' },
    fields: [
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('session_id', 'ref', { ref: 'sessions', l: 'session', r: 1 }),
      F('section_id', 'ref', { ref: 'sections', l: 'section' })
    ],
    title: ['student_id'], sub: ['session_id', 'section_id']
  });

  /* a scanned paper of a child, of a father, mother or guardian, or of a member of staff: one of the three */
  def('documents', {
    icon: '🗂️', group: 'office', label: 'documents', one: 'document', own: 'paper', ask: ['teacher', 'staff'],
    acl: { admin: 'crud', staff: 'crud', teacher: 'r', other: 'ro', parent: 'ro', student: 'ro' },
    fields: [
      F('student_id', 'ref', { ref: 'students' }),
      F('guardian_id', 'ref', { ref: 'guardians', l: 'parent' }),
      F('staff_id', 'ref', { ref: 'staff', l: 'staffOne' }),
      F('kind', 'select', { l: 'type', opts: OPT.docKind, r: 1 }),
      F('title', 'text', { max: 60 }),
      F('image', 'image', { r: 1, pii: 1 })
    ],
    oneOf: ['student_id', 'guardian_id', 'staff_id'],
    title: ['student_id', 'guardian_id', 'staff_id'], sub: ['kind', 'title']
  });

  /* Files that go with a record: pages of an e-book now; work handed in and answer sheets later. The file
     itself is in private storage (path: school/area/record/file); this row says whose it is and where.
     What a family may see, add or remove is decided by the database's own rules on this table. */
  def('files', {
    icon: '📎', group: 'system', label: 'files', one: 'fileOne',
    acl: { admin: 'crud', staff: 'crud', teacher: 'crud', other: 'r', parent: 'cr', student: 'cr' },
    fields: [
      F('area', 'select', { l: 'fileArea', opts: OPT.fileArea, r: 1, hidden: 1 }),
      F('ref_id', 'text', { l: 'record', r: 1, max: 60, hidden: 1 }),
      F('student_id', 'ref', { ref: 'students', soft: 1, hidden: 1 }),
      F('name', 'text', { r: 1, max: 120, hidden: 1 }),
      F('mime', 'text', { l: 'type', max: 90, hidden: 1 }),
      F('size', 'int', { l: 'fileSize', min: 0, max: 60000000, hidden: 1 }),
      F('path', 'text', { l: 'filePath', r: 1, u: 1, max: 300, hidden: 1 }),
      F('page', 'int', { l: 'pageNo', min: 1, max: 999, hidden: 1 })
    ],
    title: ['name'], sub: ['size']
  });

  def('periods', {
    icon: '⏰', group: 'masters', label: 'periods', one: 'period', acl: MASTER,
    fields: [
      F('name', 'text', { r: 1, u: 1, max: 20 }),
      F('start_time', 'time', { r: 1 }),
      F('end_time', 'time', { r: 1, after: 'start_time' }),
      F('is_break', 'bool')
    ],
    title: ['name'], sub: ['start_time', 'end_time'], sort: 'start_time'
  });

  def('timetable', {
    icon: '🗓️', group: 'study', label: 'timetable', one: 'timetableSlot', own: 'section_id', custom: true,
    uniq: [['section_id', 'day', 'period_id']],
    acl: { admin: 'crud', teacher: 'r', staff: 'r', parent: 'ro', student: 'ro' },
    fields: [
      F('section_id', 'ref', { ref: 'sections', r: 1 }),
      F('day', 'select', { opts: OPT.day, r: 1 }),
      F('period_id', 'ref', { ref: 'periods', r: 1 }),
      F('subject_id', 'ref', { ref: 'subjects', r: 1 }),
      F('teacher_id', 'ref', { ref: 'staff', l: 'teacher', filter: { kind: 'teacher' } }),
      /* the teacher takes two classes together in this period, so it is not a clash */
      F('combined', 'bool'),
    ],
    title: ['section_id', 'day'], sub: ['period_id', 'subject_id']
  });

  def('homework', {
    icon: '✏️', group: 'study', label: 'homework', one: 'homework', own: 'section_id',
    acl: { admin: 'crud', teacher: 'crud', staff: 'r', parent: 'ro', student: 'ro' },
    fields: [
      F('section_id', 'ref', { ref: 'sections', r: 1 }),
      F('subject_id', 'ref', { ref: 'subjects', r: 1 }),
      F('title', 'text', { r: 1, max: 100 }),
      F('details', 'area'),
      F('assigned', 'date', { l: 'date', r: 1, d: 'today' }),
      F('due', 'date', { l: 'dueDate', r: 1, after: 'assigned' }),
      F('teacher_id', 'ref', { ref: 'staff', l: 'teacher', filter: { kind: 'teacher' } })
    ],
    title: ['title'], sub: ['section_id', 'subject_id', 'due'], sort: '-assigned'
  });

  /* a class held online: the link the teacher shares (Meet, Zoom or any other), with its day and time */
  def('online_classes', {
    icon: '💻', group: 'study', label: 'onlineClasses', one: 'onlineClass', own: 'section_id',
    acl: { admin: 'crud', teacher: 'crud', staff: 'r', parent: 'ro', student: 'ro' },
    fields: [
      F('section_id', 'ref', { ref: 'sections', r: 1 }),
      F('subject_id', 'ref', { ref: 'subjects', r: 1 }),
      F('teacher_id', 'ref', { ref: 'staff', l: 'teacher', filter: { kind: 'teacher' } }),
      F('date', 'date', { r: 1, d: 'today' }),
      F('start_time', 'time', { l: 'time', r: 1 }),
      F('link', 'url', { l: 'classLink', r: 1 }),
      F('note', 'text', { max: 100 }),
      /* the recorded lesson, to watch again */
      F('recording', 'url', { l: 'recordingLink' })
    ],
    title: ['section_id', 'subject_id'], sub: ['date', 'start_time'], sort: '-date'
  });
  /* who joined an online class from the app: the class teacher turns these into attendance */
  def('class_joins', {
    icon: '🚪', group: 'study', label: 'onlineClasses', one: 'onlineClass', own: 'student_id', custom: true,
    uniq: [['online_class_id', 'student_id']],
    acl: { admin: 'crud', teacher: 'r', staff: 'r', parent: 'cro', student: 'cro' },
    fields: [
      F('online_class_id', 'ref', { ref: 'online_classes', l: 'onlineClass', r: 1, weak: 1 }),
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('date', 'date', { r: 1 })
    ],
    title: ['student_id'], sub: ['date']
  });
  /* a question under a lesson: the teacher answers; the child's parents and the admin see it too */
  def('doubts', {
    icon: '🤔', group: 'study', label: 'doubts', one: 'doubt', own: 'student_id', custom: true, teaches: 'student',
    acl: { admin: 'crud', teacher: 'ru', staff: 'r', parent: 'cro', student: 'cro' },
    fields: [
      F('online_class_id', 'ref', { ref: 'online_classes', l: 'onlineClass', r: 1, weak: 1 }),
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('question', 'area', { r: 1 }),
      F('answer', 'area'),
      F('answered_by', 'text', { hidden: 1, max: 60 }),
      F('date', 'date', { r: 1 })
    ],
    title: ['question'], sub: ['date'], sort: '-date'
  });
  /* a test with choices, taken in the app; the right answers are kept apart, where families cannot read them */
  def('quizzes', {
    icon: '🧠', group: 'study', label: 'onlineTests', one: 'onlineTest', own: 'section_id', custom: true, mineToEdit: ['teacher'],
    acl: { admin: 'crud', teacher: 'crud', staff: 'r', parent: 'ro', student: 'ro' },
    fields: [
      F('section_id', 'ref', { ref: 'sections', r: 1 }),
      F('subject_id', 'ref', { ref: 'subjects', r: 1 }),
      F('title', 'text', { r: 1, max: 80 }),
      F('questions', 'json', { r: 1, hidden: 1 }),
      F('last_date', 'date', { r: 1, l: 'lastDate' }),
      F('exam_type_id', 'ref', { ref: 'exam_types', l: 'exam' }),
      F('released', 'bool', { hidden: 1 })
    ],
    title: ['title'], sub: ['subject_id', 'last_date'], sort: '-last_date'
  });
  def('quiz_keys', {
    icon: '🔑', group: 'study', label: 'onlineTests', one: 'onlineTest', custom: true, mineToEdit: ['teacher'],
    uniq: [['quiz_id']],
    acl: { admin: 'crud', teacher: 'crud' },
    fields: [
      F('quiz_id', 'ref', { ref: 'quizzes', l: 'onlineTest', r: 1, weak: 1 }),
      F('answer_key', 'text', { r: 1, max: 100, hidden: 1 })
    ],
    title: ['quiz_id']
  });
  def('quiz_answers', {
    icon: '✅', group: 'study', label: 'onlineTests', one: 'onlineTest', own: 'student_id', custom: true, teaches: 'student',
    uniq: [['quiz_id', 'student_id']],
    acl: { admin: 'crud', teacher: 'ru', staff: 'r', parent: 'cro', student: 'cro' },
    fields: [
      F('quiz_id', 'ref', { ref: 'quizzes', l: 'onlineTest', r: 1, weak: 1 }),
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('answers', 'text', { r: 1, max: 100, hidden: 1 }),
      F('score', 'int', { min: 0, max: 100 }),
      F('total', 'int', { min: 0, max: 100 }),
      F('date', 'date', { r: 1 })
    ],
    title: ['student_id'], sub: ['date']
  });

  /* ---------- examinations: a bank of questions, papers made from it, and papers taken online ---------- */
  def('questions', {
    icon: '❓', group: 'study', label: 'qbank', one: 'question', custom: true, mineToEdit: ['teacher'],
    acl: { admin: 'crud', teacher: 'crud' },
    fields: [
      F('class_id', 'ref', { ref: 'classes', r: 1 }),
      F('subject_id', 'ref', { ref: 'subjects', r: 1 }),
      F('chapter', 'text', { max: 80 }),
      F('qtype', 'select', { l: 'type', opts: OPT.qtype, r: 1 }),
      F('marks', 'num', { r: 1, min: 0.5, max: 100 }),
      F('level', 'select', { opts: OPT.qlevel, hidden: 1 }),
      F('skill', 'select', { opts: OPT.qskill, hidden: 1 }),
      F('question', 'area', { r: 1, max: 2000 }),
      /* the choices, the right answer and the marking hints */
      F('body', 'json', { hidden: 1 }),
      F('image', 'image', { hidden: 1 })
    ],
    title: ['question'], sub: ['qtype', 'marks'], sort: '-created_at'
  });
  def('papers', {
    icon: '📃', group: 'study', label: 'papers', one: 'paper', custom: true, mineToEdit: ['teacher'],
    acl: { admin: 'crud', teacher: 'crud' },
    fields: [
      F('class_id', 'ref', { ref: 'classes', r: 1 }),
      F('subject_id', 'ref', { ref: 'subjects', r: 1 }),
      F('exam_type_id', 'ref', { ref: 'exam_types', l: 'exam' }),
      F('session_id', 'ref', { ref: 'sessions', l: 'session', hidden: 1 }),
      F('title', 'text', { r: 1, max: 100 }),
      F('date', 'date'),
      F('minutes', 'int', { hidden: 1, r: 1, min: 5, max: 360 }),
      F('max_marks', 'int', { r: 1, min: 1, max: 1000 }),
      F('instructions', 'area', { hidden: 1, max: 2000 }),
      /* the sections with their questions, as they stand in this paper */
      F('sections', 'json', { hidden: 1 })
    ],
    title: ['title'], sub: ['class_id', 'subject_id'], sort: '-created_at'
  });
  /* one paper set for one section, open between two times */
  def('online_exams', {
    icon: '🖥️', group: 'study', label: 'onlineExams', one: 'onlineExam', own: 'section_id', custom: true, mineToEdit: ['teacher'],
    acl: { admin: 'crud', teacher: 'crud', parent: 'ro', student: 'ro' },
    fields: [
      F('paper_id', 'ref', { ref: 'papers', l: 'paper', hidden: 1 }),
      F('section_id', 'ref', { ref: 'sections', r: 1 }),
      F('subject_id', 'ref', { ref: 'subjects', r: 1 }),
      F('exam_type_id', 'ref', { ref: 'exam_types', l: 'exam' }),
      F('session_id', 'ref', { ref: 'sessions', l: 'session', hidden: 1 }),
      F('title', 'text', { r: 1, max: 100 }),
      F('date', 'date', { r: 1 }),
      F('from_time', 'time', { r: 1, hidden: 1 }),
      F('to_time', 'time', { r: 1, hidden: 1 }),
      F('minutes', 'int', { hidden: 1, r: 1, min: 5, max: 360 }),
      F('max_marks', 'num', { hidden: 1, r: 1, min: 1, max: 1000 }),
      F('instructions', 'area', { hidden: 1, max: 2000 }),
      F('released', 'bool', { hidden: 1 }),
      F('show_answers', 'bool', { hidden: 1 })
    ],
    title: ['title'], sub: ['section_id', 'date'], sort: '-date'
  });
  /* the questions as a child sees them, without the answers; shown only while the exam is open */
  def('exam_sheets', {
    icon: '📄', group: 'study', label: 'onlineExams', one: 'onlineExam', custom: true, mineToEdit: ['teacher'],
    uniq: [['online_exam_id']],
    acl: { admin: 'crud', teacher: 'crud', parent: 'ro', student: 'ro' },
    fields: [
      F('online_exam_id', 'ref', { ref: 'online_exams', l: 'onlineExam', r: 1, weak: 1 }),
      F('questions', 'json', { r: 1, hidden: 1 })
    ],
    title: ['online_exam_id']
  });
  def('exam_keys', {
    icon: '🔑', group: 'study', label: 'onlineExams', one: 'onlineExam', custom: true, mineToEdit: ['teacher'],
    uniq: [['online_exam_id']],
    acl: { admin: 'crud', teacher: 'crud', parent: 'ro', student: 'ro' },
    fields: [
      F('online_exam_id', 'ref', { ref: 'online_exams', l: 'onlineExam', r: 1, weak: 1 }),
      F('answers', 'json', { r: 1, hidden: 1 })
    ],
    title: ['online_exam_id']
  });
  /* one child's answers to one online exam */
  def('exam_attempts', {
    icon: '🖊️', group: 'study', label: 'onlineExams', one: 'onlineExam', own: 'student_id', custom: true, teaches: 'student',
    uniq: [['online_exam_id', 'student_id']],
    acl: { admin: 'crud', teacher: 'crud', parent: 'cruo', student: 'cruo' },
    fields: [
      F('online_exam_id', 'ref', { ref: 'online_exams', l: 'onlineExam', r: 1, weak: 1 }),
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('answers', 'json', { hidden: 1 }),
      F('started_at', 'text', { hidden: 1, max: 30 }),
      F('submitted_at', 'text', { hidden: 1, max: 30 }),
      /* how often the child left the exam screen */
      F('away', 'int', { hidden: 1, min: 0, max: 10000 })
    ],
    title: ['student_id']
  });
  /* what the teacher gave; a family sees it once the result is declared */
  def('exam_checks', {
    icon: '✔️', group: 'study', label: 'onlineExams', one: 'onlineExam', own: 'student_id', custom: true, teaches: 'student',
    uniq: [['attempt_id']],
    acl: { admin: 'crud', teacher: 'crud', parent: 'ro', student: 'ro' },
    fields: [
      F('attempt_id', 'ref', { ref: 'exam_attempts', l: 'onlineExam', r: 1, weak: 1 }),
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('marks', 'json', { hidden: 1 }),
      F('score', 'num', { r: 1, min: 0, max: 1000 }),
      F('max', 'num', { hidden: 1, r: 1, min: 0, max: 1000 }),
      F('remark', 'text', { max: 300 })
    ],
    title: ['student_id']
  });

  def('student_attendance', {
    icon: '🙋', group: 'study', label: 'studentAttendance', one: 'attendance', own: 'student_id', custom: true, teaches: 'attendance',
    uniq: [['student_id', 'date']],
    acl: { admin: 'crud', teacher: 'cru', staff: 'r', parent: 'ro', student: 'ro' },
    fields: [
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('date', 'date', { r: 1, d: 'today' }),
      F('status', 'select', { opts: OPT.att, r: 1 }),
      F('note', 'text', { max: 80 })
    ],
    title: ['student_id'], sub: ['date', 'status'], sort: '-date'
  });

  def('staff_attendance', {
    icon: '🕘', group: 'study', label: 'staffAttendance', one: 'attendance', own: 'staff_id', custom: true,
    uniq: [['staff_id', 'date']],
    acl: { admin: 'crud', staff: 'cru', teacher: 'ro', other: 'ro' },
    fields: [
      F('staff_id', 'ref', { ref: 'staff', r: 1 }),
      F('date', 'date', { r: 1, d: 'today' }),
      F('status', 'select', { opts: OPT.att, r: 1 }),
      F('note', 'text', { max: 80 })
    ],
    title: ['staff_id'], sub: ['date', 'status'], sort: '-date'
  });

  def('exam_types', {
    icon: '📝', group: 'masters', label: 'examTypes', one: 'exam', acl: MASTER,
    fields: [
      F('name', 'text', { l: 'exam', r: 1, u: 1, max: 40 }),
      F('max_marks', 'int', { r: 1, min: 1, max: 1000, d: 100 }),
      F('order_no', 'int', { l: 'order', r: 1, min: 0, max: 99 }),
      /* this exam's part in the year's result; with none anywhere, all marks are simply added */
      F('weight', 'int', { l: 'finalShare', min: 0, max: 100 })
    ],
    title: ['name'], sort: 'order_no'
  });

  def('exam_schedule', {
    icon: '🗒️', group: 'study', label: 'dateSheet', one: 'exam', own: 'class_id',
    uniq: [['exam_type_id', 'class_id', 'subject_id', 'session_id']],
    acl: { admin: 'crud', teacher: 'r', staff: 'r', parent: 'ro', student: 'ro' },
    fields: [
      F('exam_type_id', 'ref', { ref: 'exam_types', l: 'exam', r: 1 }),
      F('class_id', 'ref', { ref: 'classes', r: 1 }),
      F('subject_id', 'ref', { ref: 'subjects', r: 1 }),
      F('date', 'date', { r: 1 }),
      F('time', 'time'),
      /* this paper's own "out of", where it differs from the exam's */
      F('out_of', 'int', { l: 'paperOutOf', min: 1, max: 1000 }),
      F('session_id', 'ref', { ref: 'sessions', l: 'session', hidden: 1 })
    ],
    title: ['exam_type_id', 'subject_id'], sub: ['class_id', 'date'], sort: 'date'
  });

  def('marks', {
    icon: '💯', group: 'study', label: 'marks', one: 'marks', own: 'student_id', custom: true, teaches: 'marks',
    /* one mark per child, exam, subject and year; section_id remembers the class they were in that year */
    uniq: [['student_id', 'exam_type_id', 'subject_id', 'session_id']],
    acl: { admin: 'crud', teacher: 'cru', staff: 'r', parent: 'ro', student: 'ro' },
    fields: [
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('exam_type_id', 'ref', { ref: 'exam_types', l: 'exam', r: 1 }),
      F('subject_id', 'ref', { ref: 'subjects', r: 1 }),
      F('score', 'num', { min: 0, max: 1000 }),
      F('absent', 'bool', { l: 'wasAbsent' }),
      F('max_marks', 'int', { r: 1, min: 1, max: 1000 }),
      F('grade', 'code', { l: 'grade', max: 4, hidden: 1 }),
      F('practical', 'num', { l: 'practical', min: 0, max: 200, hidden: 1 }),
      F('practical_max', 'int', { l: 'practicalMax', min: 0, max: 200, hidden: 1 }),
      F('session_id', 'ref', { ref: 'sessions', l: 'session', hidden: 1 }),
      F('section_id', 'ref', { ref: 'sections', l: 'section', hidden: 1 })
    ],
    title: ['student_id'], sub: ['exam_type_id', 'subject_id', 'score']
  });

  /* the teacher's words on the report card, one per child and year */
  def('remarks', {
    icon: '🗨️', group: 'study', label: 'remarks', one: 'remark', own: 'student_id', custom: true, teaches: 'student',
    uniq: [['student_id', 'session_id']],
    acl: { admin: 'crud', teacher: 'cru', staff: 'r', parent: 'ro', student: 'ro' },
    fields: [
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('session_id', 'ref', { ref: 'sessions', l: 'session', r: 1 }),
      F('note', 'text', { l: 'remark', r: 1, max: 200 })
    ],
    title: ['student_id'], sub: ['note']
  });

  /* the holistic progress card: what the teacher sees in each area of a child's learning... */
  def('hpc', {
    icon: '🌈', group: 'study', label: 'hpCard', one: 'hpCard', own: 'student_id', custom: true, teaches: 'student',
    uniq: [['student_id', 'session_id', 'area']],
    acl: { admin: 'crud', teacher: 'cru', staff: 'r', parent: 'ro', student: 'ro' },
    fields: [
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('session_id', 'ref', { ref: 'sessions', l: 'session', r: 1 }),
      F('area', 'text', { l: 'hpcArea', r: 1, max: 60 }),
      F('awareness', 'int', { l: 'abAwareness', min: 1, max: 3 }),
      F('sensitivity', 'int', { l: 'abSensitivity', min: 1, max: 3 }),
      F('creativity', 'int', { l: 'abCreativity', min: 1, max: 3 }),
      F('peer', 'int', { l: 'hpcPeer', min: 1, max: 3 }),
      F('note', 'text', { l: 'teacherNote', max: 300 }),
      F('strength', 'text', { max: 200 }),
      F('next_step', 'text', { l: 'nextStep', max: 200 })
    ],
    title: ['student_id'], sub: ['area']
  });
  /* ...and what the child and the family say */
  def('hpc_home', {
    icon: '🏡', group: 'study', label: 'hpCard', one: 'hpCard', own: 'student_id', custom: true, teaches: 'student',
    uniq: [['student_id', 'session_id', 'area']],
    acl: { admin: 'crud', teacher: 'cru', staff: 'r', parent: 'cruo', student: 'cruo' },
    fields: [
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('session_id', 'ref', { ref: 'sessions', l: 'session', r: 1 }),
      F('area', 'text', { l: 'hpcArea', r: 1, max: 60 }),
      F('level', 'int', { l: 'hpcSelf', min: 1, max: 3 }),
      F('likes', 'text', { l: 'hpcLikes', max: 200 }),
      F('goal', 'text', { l: 'hpcGoal', max: 200 }),
      F('parent_note', 'text', { l: 'hpcParent', max: 300 })
    ],
    title: ['student_id'], sub: ['area']
  });

  def('grades', {
    icon: '🏅', group: 'masters', label: 'gradeScale', one: 'grade', acl: MASTER,
    fields: [
      F('name', 'code', { l: 'grade', r: 1, u: 1, max: 4 }),
      F('min_pct', 'int', { l: 'minPercent', r: 1, min: 0, max: 100 }),
      F('point', 'num', { l: 'gradePoint', min: 0, max: 10 }),
      F('remark', 'text', { max: 40 })
    ],
    title: ['name'], sub: ['min_pct', 'remark'], sort: '-min_pct'
  });

  def('fee_heads', {
    icon: '🏷️', group: 'masters', label: 'feeHeads', one: 'feeHead', acl: MASTER,
    fields: [
      F('name', 'text', { l: 'feeHead', r: 1, u: 1, max: 40 }),
      F('freq', 'select', { opts: OPT.freq, r: 1, d: 'monthly' }),
      /* billed to every child of the class, or only to those it is added for */
      F('applies', 'select', { l: 'feeFor', opts: OPT.feeFor, d: 'everyone' }),
      /* a yearly or one-time fee falls due in this month (1 = January); blank: when the year starts */
      F('due_month', 'int', { l: 'dueMonth', min: 1, max: 12, showIf: ['freq', ['yearly', 'once']] }),
      F('no_concession', 'bool', { l: 'noConcession' }),
      F('refundable', 'bool', { l: 'refundable' }),
      /* added by itself for a child who is given a hostel room, and stopped when they leave it */
      F('for_hostel', 'bool', { l: 'hostelFee' }),
      /* GST included in the amount (school fees are exempt; things sold separately may not be) */
      F('gst_pct', 'num', { l: 'gstPct', min: 0, max: 28 }),
      F('disabled_on', 'date', { hidden: 1, l: 'disabled' })
    ],
    title: ['name'], sub: ['freq']
  });

  def('fee_structure', {
    icon: '🧾', group: 'masters', label: 'feeStructure', one: 'fee', own: 'class_id',
    uniq: [['class_id', 'fee_head_id', 'session_id']],
    acl: { admin: 'crud', staff: 'r', teacher: 'r', parent: 'ro', student: 'ro' },
    fields: [
      F('class_id', 'ref', { ref: 'classes', r: 1 }),
      F('fee_head_id', 'ref', { ref: 'fee_heads', l: 'feeHead', r: 1 }),
      F('amount', 'money', { r: 1, min: 0, max: 1000000 }),
      /* new or old admissions; blank (rates made before this): everyone, but a one-time fee only for new ones */
      F('applies_to', 'select', { l: 'admFor', opts: OPT.admFor }),
      F('session_id', 'ref', { ref: 'sessions', l: 'session', hidden: 1 })
    ],
    title: ['class_id', 'fee_head_id'], sub: ['amount']
  });

  def('concessions', {
    icon: '🎁', group: 'money', label: 'concessions', one: 'concession', own: 'student_id',
    acl: { admin: 'crud', staff: 'cr', parent: 'ro', student: 'ro' },
    fields: [
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('category', 'select', { l: 'concCategory', opts: OPT.concCategory }),
      /* rupees, or a percent of the fee: one of the two */
      F('amount', 'money', { min: 1, max: 1000000 }),
      F('pct', 'num', { l: 'concPct', min: 1, max: 100 }),
      F('per', 'select', { l: 'concPer', opts: OPT.concPer, d: 'year' }),
      /* fee heads it applies to (ids, comma separated); blank: every fee that allows a concession */
      F('heads', 'text', { l: 'concHeads', max: 600, hidden: 1 }),
      F('from_month', 'month', { l: 'fromMonth' }),
      F('proof', 'image', { l: 'proof', pii: 1 }),
      F('reason', 'text', { r: 1, max: 80 }),
      F('status', 'select', { opts: OPT.decision, d: 'approved', admin: 1 }),
      F('decided_by', 'text', { hidden: 1, max: 60 }),
      F('session_id', 'ref', { ref: 'sessions', l: 'session', hidden: 1 })
    ],
    title: ['student_id'], sub: ['amount', 'pct', 'reason', 'status']
  });

  /* a fee added for one child (an optional one), or one of the class fees stopped for a child */
  def('student_fees', {
    icon: '🧷', group: 'money', label: 'studentFees', one: 'studentFee', own: 'student_id', custom: true,
    uniq: [['student_id', 'fee_head_id', 'from_month']],
    acl: { admin: 'crud', staff: 'crud', parent: 'ro', student: 'ro' },
    fields: [
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('fee_head_id', 'ref', { ref: 'fee_heads', l: 'feeHead', r: 1 }),
      F('from_month', 'month', { l: 'fromMonth', r: 1 }),
      F('to_month', 'month', { l: 'toMonth' }),
      /* blank: the amount of the class */
      F('amount', 'money', { min: 1, max: 1000000 }),
      F('stop', 'bool', { l: 'feeStop' })
    ],
    title: ['student_id'], sub: ['fee_head_id', 'from_month']
  });

  /* Money records are never deleted, only cancelled. */
  def('payments', {
    icon: '💰', group: 'money', label: 'receipts', one: 'receipt', own: 'student_id', custom: true, keep: true,
    /* staff 'u' only confirms a waiting payment when allowed; the database refuses anything else */
    acl: { admin: 'cru', staff: 'cru', parent: 'ro', student: 'ro' },
    fields: [
      F('receipt_no', 'code', { l: 'receiptNo', r: 1, u: 1, max: 20 }),
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('date', 'date', { r: 1, d: 'today', past: 1 }),
      F('amount', 'money', { r: 1, min: 1, max: 1000000 }),
      F('mode', 'select', { opts: OPT.mode, r: 1, d: 'cash' }),
      F('fee_head_id', 'ref', { ref: 'fee_heads', l: 'feeHead' }),
      F('note', 'text', { max: 80 }),
      F('cancelled', 'bool'),
      F('for_month', 'month', { l: 'forMonth' }),
      F('cancel_reason', 'text', { l: 'cancelReason', max: 80, hidden: 1 }),
      /* money other than cash waits until someone has seen it in the bank */
      F('status', 'select', { opts: OPT.payState, d: 'confirmed' }),
      /* what the money was for, head by head: { h: {headId: amount}, o: [[name, amount]], t: bus, l: late fine, g: {headId: gst%} } */
      F('items', 'json', { hidden: 1 }),
      /* UPI number, bank reference or cheque number; for a cheque also the bank and the date on it */
      F('txn_id', 'text', { l: 'txnId', max: 40 }),
      F('bank', 'text', { l: 'bankName', max: 40 }),
      F('ref_date', 'date', { l: 'chequeDate' }),
      F('reject_reason', 'text', { hidden: 1, max: 80 }),
      F('decided_by', 'text', { hidden: 1, max: 60 })
    ],
    title: ['student_id'], sub: ['receipt_no', 'date', 'amount', 'status'], sort: '-date'
  });

  /* money given back: a refundable fee, or money paid ahead. An admin agrees to it. */
  def('refunds', {
    icon: '↪️', group: 'money', label: 'refunds', one: 'refund', own: 'student_id', custom: true, keep: true,
    acl: { admin: 'cru', staff: 'cr', parent: 'ro', student: 'ro' },
    fields: [
      F('receipt_no', 'code', { l: 'receiptNo', r: 1, u: 1, max: 20 }),
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('date', 'date', { r: 1, d: 'today', past: 1 }),
      F('items', 'json', { hidden: 1 }),
      F('advance', 'money', { l: 'advance', d: 0 }),
      /* part of it kept against what was still due */
      F('adjusted', 'money', { l: 'adjusted', d: 0 }),
      F('amount', 'money', { r: 1, min: 0, max: 1000000 }),
      F('mode', 'select', { opts: OPT.mode, r: 1, d: 'cash' }),
      F('txn_id', 'text', { l: 'txnId', max: 40 }),
      F('reason', 'text', { r: 1, max: 100 }),
      F('status', 'select', { opts: OPT.decision, d: 'pending' }),
      F('decided_by', 'text', { hidden: 1, max: 60 })
    ],
    title: ['student_id'], sub: ['receipt_no', 'date', 'amount', 'status'], sort: '-date'
  });

  /* a parent says "I have paid by UPI": the office looks in the bank, and the receipt makes itself */
  def('claims', {
    icon: '📲', group: 'money', label: 'onlinePays', one: 'onlinePay', own: 'student_id', custom: true, keep: true,
    acl: { admin: 'ru', staff: 'ru', parent: 'cro', student: 'cro' },
    fields: [
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('amount', 'money', { r: 1, min: 1, max: 1000000 }),
      F('utr', 'utr', { l: 'utrNo', r: 1 }),
      F('date', 'date', { l: 'paidOn', r: 1, d: 'today', past: 1 }),
      F('status', 'select', { opts: OPT.claim, d: 'pending' }),
      F('reason', 'text', { max: 80 }),
      F('payment_id', 'ref', { ref: 'payments', hidden: 1 }),
      F('decided_by', 'text', { hidden: 1, max: 60 })
    ],
    title: ['student_id'], sub: ['utr', 'date', 'amount'], sort: '-date'
  });

  def('expense_heads', {
    icon: '🧺', group: 'masters', label: 'expenseHeads', one: 'expenseHead', acl: { admin: 'crud', staff: 'r' },
    fields: [F('name', 'text', { l: 'expenseHead', r: 1, u: 1, max: 40 })],
    title: ['name']
  });

  def('expenses', {
    icon: '💸', group: 'money', label: 'expenses', one: 'expense',
    acl: { admin: 'crud', staff: 'cr' },
    fields: [
      F('date', 'date', { r: 1, d: 'today', past: 1 }),
      F('expense_head_id', 'ref', { ref: 'expense_heads', l: 'expenseHead', r: 1 }),
      F('amount', 'money', { r: 1, min: 1, max: 10000000 }),
      F('paid_to', 'text', { max: 60 }),
      F('mode', 'select', { opts: OPT.mode, d: 'cash' }),
      /* money that is not cash carries its number */
      F('txn_id', 'text', { l: 'txnId', r: 1, max: 40, showIf: ['mode', ['upi', 'bank', 'cheque']], soft: 1 }),
      F('note', 'text', { max: 80 })
    ],
    title: ['expense_head_id'], sub: ['date', 'amount', 'paid_to'], sort: '-date'
  });

  def('salaries', {
    icon: '💵', group: 'money', label: 'salaries', one: 'salary', own: 'staff_id', custom: true,
    /* one payment for a month; a cancelled one stays on record and the month can be paid again */
    acl: { admin: 'cru', staff: 'ro', teacher: 'ro', other: 'ro' },
    fields: [
      F('staff_id', 'ref', { ref: 'staff', r: 1 }),
      F('month', 'month', { r: 1 }),
      F('basic', 'money', { r: 1 }),
      F('da', 'money', { l: 'da', d: 0 }),
      F('hra', 'money', { l: 'hra', d: 0 }),
      F('allowance', 'money', { d: 0 }),
      /* all that is held back together; the parts below say what it is made of */
      F('deduction', 'money', { d: 0 }),
      F('pf', 'money', { l: 'pf', d: 0 }),
      F('esi', 'money', { l: 'esi', d: 0 }),
      F('ptax', 'money', { l: 'ptax', d: 0 }),
      F('tds', 'money', { l: 'tds', d: 0 }),
      F('advance', 'money', { l: 'advance', d: 0 }),
      F('lop', 'money', { l: 'lop', d: 0 }),
      F('net', 'money', { r: 1 }),
      /* what the school pays on top, not taken from the person */
      F('er_pf', 'money', { l: 'erPf', d: 0 }),
      F('er_esi', 'money', { l: 'erEsi', d: 0 }),
      F('er_other', 'money', { l: 'erOther', d: 0 }),
      F('paid_date', 'date', { r: 1, d: 'today' }),
      F('mode', 'select', { opts: OPT.mode, d: 'bank' }),
      F('txn_id', 'text', { l: 'txnId', max: 40 }),
      F('cancelled', 'bool'),
      F('cancel_reason', 'text', { l: 'cancelReason', max: 80, hidden: 1 })
    ],
    title: ['staff_id'], sub: ['month', 'net'], sort: '-month'
  });

  def('leave_types', {
    icon: '🛌', group: 'masters', label: 'leaveTypes', one: 'leaveType', acl: MASTER,
    fields: [
      F('name', 'text', { l: 'leaveType', r: 1, u: 1, max: 40 }),
      F('days', 'int', { l: 'daysYear', min: 0, max: 365 })
    ],
    title: ['name'], sub: ['days']
  });

  def('leaves', {
    icon: '🌴', group: 'office', label: 'leaves', one: 'leave', own: 'leave',
    /* everyone sees their own; a class teacher also sees and decides the leaves of the children of that class.
       The database lets only the one who asked change a leave, and only before it is decided. */
    acl: { admin: 'crud', teacher: 'cruo', staff: 'cruo', other: 'cruo', parent: 'cruo', student: 'cruo' },
    fields: [
      F('person', 'select', { l: 'who', opts: OPT.person, r: 1 }),
      F('staff_id', 'ref', { ref: 'staff', showIf: ['person', 'staff'] }),
      F('student_id', 'ref', { ref: 'students', showIf: ['person', 'student'] }),
      F('leave_type_id', 'ref', { ref: 'leave_types', l: 'leaveType' }),
      F('from_date', 'date', { l: 'from', r: 1 }),
      F('to_date', 'date', { l: 'to', r: 1, after: 'from_date' }),
      F('reason', 'text', { r: 1, max: 100 }),
      F('status', 'select', { opts: OPT.decision, d: 'pending', admin: 1 }),
      F('decided_by', 'text', { hidden: 1, max: 60 })
    ],
    title: ['staff_id', 'student_id'], sub: ['from_date', 'to_date', 'status'], sort: '-from_date'
  });

  /* A family does not change records itself: it asks, and the class teacher or an admin looks first.
     `data` holds what is wanted (field names and new values), `old` what was there when it was decided. */
  def('requests', {
    icon: '📝', group: 'office', label: 'approvals', one: 'request', own: 'by_user', custom: true,
    /* teachers, office and helpers also send their own details; only an admin answers those */
    acl: { admin: 'crud', teacher: 'cr', staff: 'cro', other: 'cro', parent: 'cro', student: 'cro' },
    fields: [
      /* `weak`: a request only notes something about these, so it goes with them and never keeps them from being deleted */
      F('student_id', 'ref', { ref: 'students', weak: 1 }),
      F('guardian_id', 'ref', { ref: 'guardians', l: 'parent', weak: 1 }),
      F('staff_id', 'ref', { ref: 'staff', l: 'staffOne', weak: 1 }),
      F('kind', 'select', { l: 'type', opts: OPT.requestKind, r: 1 }),
      F('data', 'json', { pii: 1 }),
      F('old', 'json', { pii: 1, hidden: 1 }),
      F('fields', 'text', { hidden: 1, max: 600 }),
      F('private', 'bool', { hidden: 1 }),
      F('note', 'text', { max: 200 }),
      F('status', 'select', { opts: OPT.decision, d: 'pending' }),
      F('reason', 'text', { max: 100 }),
      F('decided_by', 'text', { hidden: 1, max: 60 })
    ],
    title: ['student_id'], sub: ['kind', 'status'], sort: '-created_at'
  });

  def('events', {
    icon: '🎉', face: r => ({ holiday: '🏖️', exam: '📝', ptm: '🤝', working: '🏫' }[r.kind] || '🎉'), group: 'office', label: 'events', one: 'event', own: 'audience',
    acl: { admin: 'crud', staff: 'r', teacher: 'r', other: 'r', parent: 'r', student: 'r' },
    fields: [
      F('title', 'text', { r: 1, max: 80 }),
      F('date', 'date', { r: 1 }),
      F('end_date', 'date', { l: 'to', after: 'date' }),
      F('kind', 'select', { l: 'type', opts: OPT.eventKind, r: 1, d: 'event' }),
      /* who it is for; an event only for some classes names them */
      F('audience', 'select', { opts: OPT.eventFor, d: 'all', l: 'eventFor' }),
      F('class_ids', 'multi', { ref: 'classes', l: 'classes', showIf: ['audience', ['classes']] }),
      F('details', 'area'),
      /* the ones made together by repeating carry one series */
      F('series', 'code', { hidden: 1, max: 40 })
    ],
    title: ['title'], sub: ['date', 'kind', 'audience'], sort: 'date'
  });

  def('notices', {
    icon: '📢', group: 'office', label: 'notices', one: 'notice', own: 'audience', mineToEdit: ['teacher', 'staff'],
    acl: { admin: 'crud', staff: 'crud', teacher: 'crud', other: 'ro', parent: 'ro', student: 'ro' },
    fields: [
      F('title', 'text', { r: 1, max: 100 }),
      F('body', 'area', { l: 'message' }),
      F('audience', 'select', { opts: OPT.audience, r: 1, d: 'all' }),
      F('date', 'date', { r: 1, d: 'today' }),
      F('pinned', 'bool'),
      F('class_id', 'ref', { ref: 'classes', l: 'onlyClass' })
    ],
    title: ['title'], sub: ['date', 'audience'], sort: '-date'
  });

  /* a birthday wish: the school sends it with one tap, the child or member of staff sees it on their home page */
  def('wishes', {
    icon: '🎂', group: 'office', label: 'birthdayWishes', one: 'birthdayWish', own: 'wish', custom: true,
    uniq: [['student_id', 'date'], ['staff_id', 'date']],
    acl: { admin: 'crud', staff: 'crud', teacher: 'cr', other: 'ro', parent: 'ro', student: 'ro' },
    fields: [
      F('student_id', 'ref', { ref: 'students' }),
      F('staff_id', 'ref', { ref: 'staff' }),
      F('date', 'date', { r: 1, d: 'today' }),
      F('message', 'text', { max: 150 })
    ],
    title: ['student_id', 'staff_id'], sub: ['date']
  });

  /* a word the school sends to one family's phones: a fee that is due */
  def('alerts', {
    icon: '📲', group: 'office', label: 'phoneAlerts', one: 'phoneAlert', own: 'student_id', custom: true,
    acl: { admin: 'crud', staff: 'crud', parent: 'ro', student: 'ro' },
    fields: [
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('kind', 'select', { opts: OPT.alertKind, d: 'fee', hidden: 1 }),
      F('body', 'text', { l: 'message', r: 1, max: 300 }),
      F('date', 'date', { r: 1, d: 'today' })
    ],
    title: ['student_id'], sub: ['date'], sort: '-date'
  });

  /* a teacher's note to the parents of one child, or of a whole class */
  def('diary', {
    icon: '📔', group: 'study', label: 'diary', one: 'diaryNote', own: 'diary', custom: true, mineToEdit: ['teacher'],
    acl: { admin: 'crud', teacher: 'crud', staff: 'r', parent: 'ro', student: 'ro' },
    fields: [
      F('section_id', 'ref', { ref: 'sections', r: 1 }),
      F('student_id', 'ref', { ref: 'students' }),
      F('note', 'area', { l: 'message', r: 1 }),
      F('date', 'date', { r: 1, d: 'today' }),
      F('from_name', 'text', { hidden: 1, max: 60 })
    ],
    title: ['note'], sub: ['date'], sort: '-date'
  });
  /* "I have read it", once for each child */
  def('diary_reads', {
    icon: '👀', group: 'study', label: 'diary', one: 'diaryNote', own: 'student_id', custom: true,
    uniq: [['diary_id', 'student_id']],
    acl: { admin: 'crud', staff: 'r', teacher: 'r', parent: 'cro', student: 'ro' },
    fields: [
      F('diary_id', 'ref', { ref: 'diary', r: 1, weak: 1 }),
      F('student_id', 'ref', { ref: 'students', r: 1 })
    ],
    title: ['student_id'], sub: []
  });
  /* going home early: the family asks, the class teacher or an admin answers, the gate sees it */
  def('early_pickups', {
    icon: '🏃', group: 'office', label: 'earlyPickups', one: 'earlyPickup', own: 'early', custom: true,
    acl: { admin: 'crud', staff: 'cru', teacher: 'cru', other: 'ru', parent: 'crod', student: 'ro' },
    fields: [
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('date', 'date', { r: 1, d: 'today' }),
      F('at_time', 'time', { l: 'goesAt', r: 1 }),
      F('who', 'text', { l: 'goesWith', r: 1, max: 60 }),
      F('mobile', 'mobile'),
      F('reason', 'text', { r: 1, max: 100 }),
      F('status', 'select', { opts: OPT.decision, d: 'pending', admin: 1 }),
      F('decided_by', 'text', { hidden: 1, max: 60 }),
      F('left_time', 'time', { l: 'leftAt', hidden: 1 })
    ],
    title: ['student_id'], sub: ['date', 'at_time', 'status'], sort: '-date'
  });
  /* a trip or a programme: the family answers yes or no before the last date */
  def('slips', {
    icon: '🎟️', group: 'office', label: 'permSlips', one: 'permSlip', own: 'slip', custom: true, mineToEdit: ['teacher', 'staff'],
    acl: { admin: 'crud', staff: 'crud', teacher: 'crud', other: 'r', parent: 'ro', student: 'ro' },
    fields: [
      F('title', 'text', { r: 1, max: 80 }),
      F('details', 'area', { max: 500 }),
      F('date', 'date', { l: 'slipDate', r: 1 }),
      F('fee', 'money', { min: 0, max: 100000 }),
      F('last_date', 'date', { l: 'answerBy', r: 1 }),
      F('class_id', 'ref', { ref: 'classes' })
    ],
    title: ['title'], sub: ['date'], sort: '-date'
  });
  def('slip_answers', {
    icon: '✍️', group: 'office', label: 'permSlips', one: 'permSlip', own: 'student_id', custom: true,
    uniq: [['slip_id', 'student_id']],
    acl: { admin: 'crud', staff: 'cru', teacher: 'cru', parent: 'cruo', student: 'ro' },
    fields: [
      F('slip_id', 'ref', { ref: 'slips', r: 1, weak: 1 }),
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('answer', 'select', { opts: OPT.yesNo, r: 1 })
    ],
    title: ['student_id'], sub: ['answer']
  });
  /* a parent's agreement, given in the app, to the school keeping the child's details (DPDP) */
  def('consents', {
    icon: '🔏', group: 'office', label: 'privacyTitle', one: 'privacyTitle', own: 'student_id', custom: true,
    acl: { admin: 'crud', staff: 'cr', parent: 'cro', student: 'ro' },
    fields: [
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('date', 'date', { r: 1 }),
      F('given_by', 'name', { l: 'givenBy', max: 60 })
    ],
    title: ['student_id'], sub: ['date']
  });
  /* the chapters of a subject in a class, and which of them each section has been taught */
  def('chapters', {
    icon: '📑', group: 'study', label: 'syllabus', one: 'chapter', own: 'class_id', custom: true,
    acl: { admin: 'crud', teacher: 'crud', staff: 'r', parent: 'ro', student: 'ro' },
    fields: [
      F('class_id', 'ref', { ref: 'classes', r: 1 }),
      F('subject_id', 'ref', { ref: 'subjects', r: 1 }),
      F('no', 'int', { l: 'chapterNo', min: 1, max: 200, d: 1 }),
      F('title', 'text', { r: 1, max: 100 })
    ],
    title: ['title'], sub: ['class_id', 'subject_id'], sort: 'no'
  });

  def('chapter_done', {
    icon: '✅', group: 'study', label: 'syllabus', one: 'chapter', own: 'section_id', custom: true,
    uniq: [['chapter_id', 'section_id']],
    acl: { admin: 'crud', teacher: 'crud', staff: 'r', parent: 'ro', student: 'ro' },
    fields: [
      F('chapter_id', 'ref', { ref: 'chapters', r: 1, weak: 1 }),
      F('section_id', 'ref', { ref: 'sections', r: 1 }),
      F('date', 'date', { r: 1, d: 'today' })
    ],
    title: ['chapter_id'], sub: ['section_id', 'date']
  });

  /* who got on the school bus and who got down, so that the family can see it */
  def('bus_ticks', {
    icon: '🚏', group: 'services', label: 'busTicks', one: 'busTick', own: 'bus', custom: true,
    uniq: [['student_id', 'date', 'trip']],
    acl: { admin: 'crud', staff: 'crud', teacher: 'r', other: 'crudo', parent: 'ro', student: 'ro' },
    fields: [
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('date', 'date', { r: 1, d: 'today' }),
      F('trip', 'select', { opts: OPT.trip, r: 1, l: 'busTrip' }),
      F('on_at', 'time', { l: 'boardedAt' }),
      F('off_at', 'time', { l: 'gotDownAt' })
    ],
    title: ['student_id'], sub: ['date', 'trip'], sort: '-date'
  });

  /* a star for a child (which also counts for the house), or points for a whole house */
  def('stars', {
    icon: '⭐', group: 'study', label: 'stars', one: 'star', own: 'student_id', custom: true, mineToEdit: ['teacher'],
    acl: { admin: 'crud', teacher: 'crud', staff: 'r', parent: 'ro', student: 'ro' },
    fields: [
      F('student_id', 'ref', { ref: 'students' }),
      F('house', 'select', { l: 'house', opts: OPT.house }),
      F('points', 'int', { r: 1, d: 1, min: 1, max: 100 }),
      F('reason', 'text', { r: 1, max: 100 }),
      F('date', 'date', { r: 1, d: 'today' })
    ],
    title: ['reason'], sub: ['date'], sort: '-date'
  });
  /* who takes an absent teacher's period */
  def('arrangements', {
    icon: '🔁', group: 'study', label: 'arrangement', one: 'arrangement', own: 'staff_id', custom: true,
    uniq: [['date', 'section_id', 'period_id']],
    acl: { admin: 'crud', staff: 'crud', teacher: 'r' },
    fields: [
      F('date', 'date', { r: 1 }),
      F('section_id', 'ref', { ref: 'sections', r: 1 }),
      F('period_id', 'ref', { ref: 'periods', r: 1 }),
      F('absent_id', 'ref', { ref: 'staff', l: 'absentTeacher' }),
      F('teacher_id', 'ref', { ref: 'staff', l: 'teacher', r: 1 })
    ],
    title: ['teacher_id'], sub: ['date']
  });

  def('complaints', {
    icon: '🙋‍♀️', group: 'office', label: 'complaints', one: 'complaint', own: 'complaint',
    /* seen by the admin, the one who wrote it, the person it is given to, and a complaint in-charge */
    acl: { admin: 'crud', staff: 'cruo', teacher: 'cruo', other: 'cruo', parent: 'cro', student: 'cro' },
    fields: [
      F('assigned_to', 'ref', { ref: 'staff', l: 'assignedTo', admin: 1 }),
      F('title', 'text', { r: 1, max: 80 }),
      F('body', 'area', { l: 'message', r: 1 }),
      F('student_id', 'ref', { ref: 'students' }),
      F('status', 'select', { opts: OPT.ticket, d: 'open', admin: 1 }),
      F('reply', 'area', { admin: 1 })
    ],
    title: ['title'], sub: ['status'], sort: '-created_at'
  });

  def('enquiries', {
    icon: '📞', group: 'office', label: 'enquiries', one: 'enquiry',
    acl: { admin: 'crud', staff: 'crud' },
    fields: [
      F('child_name', 'name', { l: 'childName', r: 1 }),
      F('parent_name', 'name', { l: 'parentName', r: 1 }),
      F('mobile', 'mobile', { r: 1 }),
      F('class_id', 'ref', { ref: 'classes', r: 1 }),
      F('date', 'date', { r: 1, d: 'today' }),
      F('source', 'select', { opts: OPT.source, d: 'walkin' }),
      F('status', 'select', { opts: OPT.lead, d: 'new' }),
      F('followup', 'date', { l: 'followUp' }),
      F('dob', 'date'),
      F('note', 'text', { max: 100 })
    ],
    title: ['child_name'], sub: ['class_id', 'mobile', 'status'], sort: '-date'
  });

  def('visitors', {
    icon: '🚪', group: 'office', label: 'visitors', one: 'visitor',
    acl: { admin: 'crud', staff: 'crud' },
    fields: [
      F('mobile', 'mobile', { r: 1 }),
      F('name', 'name', { r: 1 }),
      F('photo', 'image'),
      F('pass_no', 'code', { l: 'passNo', u: 1, max: 12 }),
      F('purpose', 'text', { r: 1, max: 80 }),
      F('meet', 'text', { l: 'toMeet', max: 60, look: 'staff' }),
      F('date', 'date', { r: 1, d: 'today' }),
      F('in_time', 'time', { r: 1, d: 'now' }),
      F('out_time', 'time'),
      F('valid_till', 'date', { l: 'validTill', d: 'today', quick: [['today', 0], ['oneWeek', 7], ['oneMonth', 30]] })
    ],
    title: ['name'], sub: ['date', 'purpose'], sort: '-date'
  });

  def('certificates', {
    icon: '📜', group: 'office', label: 'certificates', one: 'certificate', own: 'student_id', keep: true,
    acl: { admin: 'cru', staff: 'cr', teacher: 'cro', other: 'cro', parent: 'cro', student: 'cro' },
    fields: [
      F('person', 'select', { l: 'certFor', opts: OPT.person, d: 'student' }),
      F('student_id', 'ref', { ref: 'students', r: 1, soft: 1, showIf: ['person', v => v !== 'staff'] }),
      F('staff_id', 'ref', { ref: 'staff', l: 'staffOne', r: 1, soft: 1, showIf: ['person', 'staff'] }),
      F('kind', 'select', { l: 'type', opts: OPT.certKind, r: 1 }),
      F('title', 'text', { l: 'certTitle', max: 80, showIf: ['kind', ['other', 'merit', 'participation', 'appreciation']] }),
      F('body', 'area', { l: 'certBody', showIf: ['kind', 'other'] }),
      F('number', 'code', { l: 'certNo', u: 1, max: 20 }),
      F('date', 'date', { r: 1, d: 'today' }),
      F('reason', 'text', { max: 100 }),
      F('left_date', 'date', { l: 'leftDate', showIf: ['kind', 'tc'] }),
      F('conduct', 'select', { opts: OPT.conduct, d: 'good', showIf: ['kind', 'tc'] }),
      F('status', 'select', { opts: OPT.certState, hidden: 1 }),
      F('printed', 'int', { hidden: 1 })
    ],
    title: ['student_id', 'staff_id'], sub: ['kind', 'number', 'date'], sort: '-date'
  });

  def('books', {
    icon: '📖', group: 'services', label: 'books', one: 'book', mineToEdit: ['teacher'],
    acl: { admin: 'crud', staff: 'crud', teacher: 'cru', parent: 'r', student: 'r' },
    fields: [
      F('title', 'text', { r: 1, max: 80 }),
      F('author', 'text', { max: 60 }),
      /* none: an e-book the library has no paper copy of */
      F('copies', 'int', { r: 1, min: 0, max: 999, d: 1 }),
      F('isbn', 'code', { max: 17 }),
      F('shelf', 'code', { max: 10 }),
      F('class_id', 'ref', { ref: 'classes', l: 'class' }),
      F('subject_id', 'ref', { ref: 'subjects', l: 'subject' }),
      F('price', 'money', { max: 100000 }),
      F('link', 'url', { l: 'driveLink' }),
      /* small: every phone carries the whole list of books */
      F('cover', 'image', { l: 'coverPhoto', side: 320 })
    ],
    title: ['title'], sub: ['author', 'copies']
  });

  def('issues', {
    icon: '🔖', group: 'services', label: 'bookIssues', one: 'bookIssue', own: 'student_id',
    acl: { admin: 'crud', staff: 'crud', teacher: 'r', parent: 'ro', student: 'ro' },
    fields: [
      F('book_id', 'ref', { ref: 'books', r: 1 }),
      F('student_id', 'ref', { ref: 'students' }),
      /* teachers and other staff borrow too: one of the two is chosen */
      F('staff_id', 'ref', { ref: 'staff', l: 'orStaff' }),
      F('issue_date', 'date', { r: 1, d: 'today' }),
      F('due_date', 'date', { l: 'dueDate', r: 1, after: 'issue_date' }),
      /* how it came back and what it cost: written by the "take it back" box, not typed in this form */
      F('return_date', 'date', { after: 'issue_date', view: 1 }),
      F('condition', 'select', { l: 'bookCondition', opts: OPT.bookBack, view: 1 }),
      F('replaced', 'bool', { l: 'replacedSame', view: 1, quiet: 1 }),
      F('fine', 'money', { d: 0, view: 1 }),
      F('fine_note', 'text', { l: 'fineReason', max: 120, view: 1 }),
      F('waived', 'money', { l: 'waivedAmount', view: 1 }),
      F('waive_note', 'text', { l: 'waiveReason', max: 120, view: 1 }),
      /* staff pay at the desk; a child's fine is paid with the fees */
      F('paid_date', 'date', { l: 'finePaidOn', view: 1 })
    ],
    title: ['book_id'], sub: ['student_id', 'staff_id', 'due_date', 'return_date'], sort: '-issue_date'
  });

  /* books that were lost or spoilt, whether someone had them or they stood on the library's own shelf */
  def('book_losses', {
    icon: '📕', group: 'services', label: 'lostBooks', one: 'lostBook', own: 'student_id', custom: true,
    acl: { admin: 'crud', staff: 'cru', teacher: 'r', parent: 'ro', student: 'ro' },
    fields: [
      F('book_id', 'ref', { ref: 'books', r: 1 }),
      F('student_id', 'ref', { ref: 'students' }),
      F('staff_id', 'ref', { ref: 'staff', l: 'orStaff' }),
      F('issue_id', 'ref', { ref: 'issues', hidden: 1 }),
      F('kind', 'select', { l: 'type', opts: OPT.lossKind, r: 1 }),
      F('copies', 'int', { r: 1, min: 1, max: 99, d: 1 }),
      F('date', 'date', { r: 1, d: 'today' }),
      F('note', 'text', { max: 120 }),
      F('found_date', 'date', { l: 'foundOn' }),
      F('done_by', 'text', { hidden: 1, max: 60 })
    ],
    title: ['book_id'], sub: ['kind', 'date', 'copies'], sort: '-date'
  });

  def('vehicles', {
    icon: '🚌', group: 'services', label: 'vehicles', one: 'vehicle', own: 'route_vehicle',
    acl: { admin: 'crud', staff: 'crud', parent: 'ro', student: 'ro' },
    fields: [
      F('number', 'code', { l: 'vehicleNo', r: 1, u: 1, max: 14 }),
      F('kind', 'select', { l: 'type', opts: OPT.vehicle, r: 1 }),
      F('capacity', 'int', { min: 1, max: 100 }),
      /* one box each, filled from the staff list: only drivers, only conductors */
      F('staff_id', 'ref', { ref: 'staff', l: 'driver', crew: 'driver' }),
      F('helper_id', 'ref', { ref: 'staff', l: 'conductor', crew: 'conductor' }),
      /* their names and numbers, written on the bus so that parents can read them; never typed */
      F('driver', 'name', { view: 1, l: 'driver' }),
      F('driver_mobile', 'mobile', { view: 1, l: 'driverMobile' }),
      F('helper', 'name', { view: 1, l: 'conductor' }),
      F('helper_mobile', 'mobile', { view: 1, l: 'conductorMobile' })
    ],
    title: ['number'], sub: ['kind', 'driver', 'helper']
  });

  def('routes', {
    icon: '🗺️', group: 'services', label: 'routes', one: 'route', own: 'own_route',
    acl: { admin: 'crud', staff: 'crud', teacher: 'r', parent: 'ro', student: 'ro' },
    fields: [
      F('name', 'text', { l: 'route', r: 1, u: 1, max: 40 }),
      F('vehicle_id', 'ref', { ref: 'vehicles', l: 'vehicle' }),
      F('fee', 'money', { l: 'monthlyFee', min: 0, max: 100000 }),
      F('stops', 'area'),
      F('disabled_on', 'date', { hidden: 1, l: 'disabled' })
    ],
    title: ['name'], sub: ['vehicle_id', 'fee']
  });

  def('rooms', {
    icon: '🛏️', group: 'services', label: 'hostelRooms', one: 'room',
    acl: { admin: 'crud', staff: 'crud' },
    fields: [
      F('name', 'code', { l: 'room', r: 1, u: 1, max: 10 }),
      F('kind', 'select', { l: 'type', opts: OPT.hostel, r: 1 }),
      F('capacity', 'int', { r: 1, min: 1, max: 100 })
    ],
    title: ['name'], sub: ['kind', 'capacity']
  });

  def('allocations', {
    icon: '🧳', group: 'services', label: 'hostelStay', one: 'allocation', own: 'student_id',
    acl: { admin: 'crud', staff: 'crud', parent: 'ro', student: 'ro' },
    fields: [
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('room_id', 'ref', { ref: 'rooms', l: 'room', r: 1 }),
      F('from_date', 'date', { l: 'from', r: 1, d: 'today' }),
      F('to_date', 'date', { l: 'to', after: 'from_date' }),
      /* why a child was moved or left */
      F('reason', 'text', { max: 80 })
    ],
    title: ['student_id'], sub: ['room_id', 'from_date']
  });

  /* a hostel child going home or out: asked, the parent says yes, the warden approves, then the gate notes both ways */
  def('gate_passes', {
    icon: '🚶', group: 'services', label: 'gatePasses', one: 'gatePass', own: 'student_id', custom: true,
    acl: { admin: 'crud', staff: 'cru', teacher: 'cru', other: 'cru', parent: 'cru', student: 'ro' },
    fields: [
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('out_date', 'date', { l: 'goesOn', r: 1 }),
      F('out_time', 'time', { l: 'goesAt', r: 1 }),
      F('back_date', 'date', { l: 'backOn', r: 1, after: 'out_date' }),
      F('back_time', 'time', { l: 'backBy', r: 1 }),
      F('reason', 'text', { r: 1, max: 100 }),
      /* who takes the child: a parent or somebody with a pickup card */
      F('escort_id', 'text', { hidden: 1, max: 60 }),
      F('escort', 'text', { l: 'goesWith', r: 1, max: 60 }),
      F('escort_relation', 'text', { hidden: 1, max: 20 }),
      F('escort_mobile', 'mobile', { l: 'mobile' }),
      F('status', 'select', { opts: OPT.gateState, d: 'asked' }),
      F('parent_ok', 'bool', { l: 'parentOk' }),
      F('parent_how', 'select', { opts: OPT.parentHow, l: 'parentHow' }),
      F('note', 'text', { max: 100 }),
      F('decided_by', 'text', { hidden: 1, max: 60 }),
      F('left_on', 'date', { l: 'leftOn' }),
      F('left_time', 'time', { l: 'leftAt' }),
      F('came_on', 'date', { l: 'cameOn' }),
      F('came_time', 'time', { l: 'cameAt' })
    ],
    title: ['student_id'], sub: ['out_date', 'status'], sort: '-out_date'
  });

  def('hostel_attendance', {
    icon: '🌙', group: 'services', label: 'nightRoll', one: 'attendance', own: 'student_id', custom: true,
    uniq: [['student_id', 'date']],
    acl: { admin: 'crud', staff: 'r', teacher: 'cru', other: 'cru', parent: 'ro', student: 'ro' },
    fields: [
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('date', 'date', { r: 1 }),
      F('status', 'select', { opts: OPT.nightAtt, r: 1 })
    ],
    title: ['student_id'], sub: ['date', 'status']
  });

  /* what the hostel mess cooks on each day of the week; the meal times are kept on the school */
  def('mess_menu', {
    icon: '🍽️', group: 'services', label: 'messMenu', one: 'meal', custom: true,
    uniq: [['day', 'meal']],
    acl: { admin: 'crud', staff: 'crud', teacher: 'cru', other: 'cru', parent: 'ro', student: 'ro' },
    fields: [
      F('day', 'select', { opts: OPT.weekDay, r: 1 }),
      F('meal', 'select', { opts: OPT.meal, r: 1 }),
      F('items', 'text', { r: 1, max: 200 })
    ],
    title: ['meal'], sub: ['day']
  });

  def('items', {
    icon: '📦', group: 'services', label: 'inventory', one: 'item',
    acl: { admin: 'crud', staff: 'crud' },
    fields: [
      F('name', 'text', { r: 1, u: 1, max: 40 }),
      F('unit', 'code', { max: 10, d: 'pcs' }),
      F('qty', 'int', { l: 'stock', r: 1, min: 0, max: 100000, d: 0 }),
      F('min_qty', 'int', { l: 'minStock', min: 0, max: 100000, d: 0 })
    ],
    title: ['name'], sub: ['qty', 'unit']
  });

  def('stock_moves', {
    icon: '🔁', group: 'services', label: 'stockMoves', one: 'stockMove',
    acl: { admin: 'cr', staff: 'cr' },
    fields: [
      F('item_id', 'ref', { ref: 'items', l: 'item', r: 1 }),
      F('date', 'date', { r: 1, d: 'today' }),
      F('qty', 'int', { l: 'qtyChange', r: 1, min: -100000, max: 100000, signed: 1 }),
      F('note', 'text', { max: 80 })
    ],
    title: ['item_id'], sub: ['date', 'qty', 'note'], sort: '-date'
  });

  def('users', {
    icon: '🔐', group: 'system', label: 'users', one: 'user', table: 'profiles',
    acl: { admin: 'crud' },
    fields: [
      F('username', 'username', { r: 1, u: 1, max: 20 }),
      F('name', 'name', { r: 1 }),
      F('role', 'select', { opts: OPT.role, r: 1 }),
      F('school_id', 'ref', { ref: 'school', l: 'school', owner: 1 }),
      F('mobile', 'mobile', { r: 1 }),
      F('email', 'email'),
      F('status', 'select', { opts: OPT.userStatus, r: 1, d: 'active' }),
      F('staff_id', 'ref', { ref: 'staff', showIf: ['role', ['teacher', 'staff', 'other', 'admin', 'super_admin']] }),
      F('student_id', 'ref', { ref: 'students', showIf: ['role', ['student']] }),
      F('guardian_id', 'ref', { ref: 'guardians', l: 'parent', showIf: ['role', ['parent']] }),
      /* address, Aadhaar, category and scanned papers: a teacher or office login sees them only when this is on */
      F('see_private', 'bool', { l: 'seePrivate', showIf: ['role', ['teacher', 'staff']] }),
      /* may confirm UPI, bank and cheque money (admins always may) */
      F('confirm_pay', 'bool', { l: 'confirmPay', showIf: ['role', ['staff']] }),
      /* office staff of the admission cell save a child's details without asking anyone */
      F('admission_cell', 'bool', { l: 'admissionCell', showIf: ['role', ['staff']] }),
      /* sees every complaint, like the principal */
      F('complaint_incharge', 'bool', { l: 'complaintIncharge', showIf: ['role', ['teacher', 'staff']] })
    ],
    title: ['name'], sub: ['role', 'username', 'status']
  });

  /* Which fields point at which table: used for "cannot delete, it is in use". */
  const REFS = {};
  for (const name of ORDER) {
    for (const f of E[name].fields) {
      if (f.type === 'ref' && !f.weak) (REFS[f.ref] = REFS[f.ref] || []).push({ entity: name, field: f.n });
    }
  }

  /* One pattern per field type: the screens, the database and WhatsApp use the same rules. */
  const PATTERN = {
    name: '^[\\p{L}\\p{M}][\\p{L}\\p{M} .\'-]{1,59}$',
    username: '^[A-Za-z0-9_.]{4,20}$',
    login: '^([A-Za-z0-9_.]{4,20}|[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,})$',
    code: '^[A-Za-z0-9][A-Za-z0-9 ./_+-]{0,19}$',
    mobile: '^[6-9][0-9]{9}$',
    email: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$',
    int: '^-?[0-9]{1,7}$',
    money: '^[0-9]{1,8}(\\.[0-9]{1,2})?$',
    num: '^[0-9]{1,4}(\\.[0-9]{1,2})?$',
    aadhaar4: '^[0-9]{4}$',
    pan: '^[A-Z]{5}[0-9]{4}[A-Z]$',
    phone: '^\\+?[0-9][0-9 -]{4,14}[0-9]$',
    pin: '^[1-9][0-9]{5}$',
    udise: '^[0-9]{11}$',
    pen: '^[0-9]{11}$',
    apaar: '^[0-9]{12}$',
    utr: '^[0-9]{12}$',
    date: '^[0-9]{4}-[0-9]{2}-[0-9]{2}$',
    time: '^[0-9]{2}:[0-9]{2}$',
    month: '^[0-9]{4}-[0-9]{2}$',
    upi: '^[A-Za-z0-9._-]{2,40}@[A-Za-z]{2,20}$',
    url: '^https://[^\\s<>"\']{3,}$'
  };
  const MAXLEN = { name: 60, text: 100, area: 500, code: 20, username: 20, login: 64, mobile: 10, email: 64, int: 7, money: 11, num: 7, aadhaar4: 4, pan: 10, phone: 16, pin: 6, udise: 11, pen: 11, apaar: 12, utr: 12, upi: 50, url: 500 };

  function can(role, entity, action) {
    if (role === 'super_admin') return true;
    const a = (E[entity].acl || {})[role] || '';
    return a.includes(action);
  }
  const ownOnly = (role, entity) => role !== 'super_admin' && ((E[entity].acl || {})[role] || '').includes('o');
  /* Private details (address, Aadhaar, category, scanned papers). The database keeps them back itself:
     `basic` roles never get them, `ask` roles only when an admin has switched it on for that login.
     `who` is the signed-in person, or just a role name (then nobody has switched anything on). */
  const roleOf = who => (typeof who === 'string' ? who : who.role);
  const asks = (role, entity) => (E[entity].ask || []).includes(role);
  const withheld = (who, entity) => (E[entity].basic || []).includes(roleOf(who)) || (asks(roleOf(who), entity) && !who.see_private);
  /* roles that read this table only through its view, which leaves the private columns out as needed */
  const viaView = (role, entity) => !!E[entity].view && ((E[entity].basic || []).includes(role) || asks(role, entity));
  /* last year's dues are a matter for the office, not for teachers */
  const mayField = (who, entity, f) => !(f.office && roleOf(who) === 'teacher') && !(f.pii && E[entity].view && withheld(who, entity));

  /* records that are not split by school: the schools themselves, and logins (which carry school_id) */
  const SHARED = ['school', 'users'];

  /* What a family may ask to have changed. The rest (class, roll number, fees, bus, who is whose parent)
     is the school's to write. The database holds to the same lists (tools/make-sql.mjs). */
  const SCHOOLS_OWN = ['section_id', 'guardian_id', 'father_id', 'mother_id', 'local_guardian_id', 'family_id', 'adm_no', 'roll_no', 'board_reg_no', 'board_roll_no',
    'route_id', 'disabled_on', 'staff_parent_id', 'join_date', 'opening_due', 'consent_date', 'rte', 'fee_as', 'fee_as_session', 'approval', 'leave_date', 'leave_reason', 'alumni', 'batch'];
  const ASKABLE = {
    students: E.students.fields.map(f => f.n).filter(n => !SCHOOLS_OWN.includes(n)),
    guardians: E.guardians.fields.map(f => f.n).filter(n => n !== 'relation')
  };
  /* what a member of staff may fill about themselves (an admin says yes or no) */
  const STAFF_ASKABLE = ['mobile', 'gender', 'dob', 'emergency_name', 'emergency_mobile', 'emergency_relation', 'father_name', 'blood', 'email', 'category', 'disability',
    'qualification', 'pro_qualification', 'tet', 'experience', 'training', 'address', 'perm_address', 'aadhaar4', 'pan', 'bank_name', 'bank_account', 'ifsc', 'uan', 'esic_no', 'licence_no', 'licence_expiry', 'photo'];
  /* what an office login outside the admission cell may send for approval: everything it could have typed */
  const DESK_ASKABLE = {
    students: E.students.fields.map(f => f.n).filter(n => !['adm_no', 'disabled_on', 'approval', 'guardian_id', 'father_id', 'mother_id', 'local_guardian_id', 'family_id', 'fee_as_session'].includes(n)),
    guardians: ASKABLE.guardians
  };

  g.SCHEMA = { E, ORDER, REFS, OPT, PATTERN, MAXLEN, SHARED, ASKABLE, DESK_ASKABLE, STAFF_ASKABLE, can, ownOnly, asks, withheld, viaView, mayField };
})(typeof globalThis !== 'undefined' ? globalThis : this);
