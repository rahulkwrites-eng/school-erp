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
    relation: ['father', 'mother', 'guardian'],
    livesWith: ['both', 'mother', 'father', 'guardian'],
    staffKind: ['teacher', 'office', 'support'],
    blood: ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'],
    category: ['GEN', 'OBC', 'SC', 'ST', 'EWS'],
    docKind: ['birth', 'transfer', 'marksheet', 'medical', 'aadhaar', 'pan', 'idproof', 'address', 'caste', 'income', 'qualification', 'experience', 'other'],
    religion: ['hindu', 'muslim', 'christian', 'sikh', 'buddhist', 'jain', 'parsi', 'other'],
    cwsn: ['visual', 'hearing', 'speech', 'locomotor', 'intellectual', 'learning', 'multiple', 'other'],
    day: ['1', '2', '3', '4', '5', '6'],
    att: ['P', 'A', 'L', 'H'],
    freq: ['monthly', 'quarterly', 'yearly', 'once'],
    mode: ['cash', 'upi', 'bank', 'cheque'],
    person: ['staff', 'student'],
    decision: ['pending', 'approved', 'rejected'],
    requestKind: ['student', 'parent', 'newparent', 'document', 'removedoc'],
    claim: ['pending', 'received', 'rejected'],
    eventKind: ['holiday', 'event', 'exam', 'ptm'],
    audience: ['all', 'parents', 'students', 'teachers', 'staff'],
    ticket: ['open', 'progress', 'closed'],
    source: ['walkin', 'phone', 'online', 'reference'],
    lead: ['new', 'followup', 'admitted', 'closed'],
    certKind: ['tc', 'bonafide', 'character'],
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
      /* which state board, or which other one */
      F('board_name', 'text', { l: 'boardName', max: 60, showIf: ['board', v => v === 'State' || v === 'other'] }),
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
      F('late_fee_from', 'month', { hidden: 1 }),
      F('upi_id', 'upi', { l: 'upiId', max: 50 })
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
      F('order_no', 'int', { l: 'order', r: 1, min: 0, max: 99 })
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
      F('max_marks', 'int', { r: 1, min: 1, max: 1000, d: 100 })
    ],
    title: ['name']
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
      F('designation_id', 'ref', { ref: 'designations' }),
      F('gender', 'select', { opts: OPT.gender }),
      F('dob', 'date', { past: 1, age: [18, 80] }),
      F('join_date', 'date'),
      F('email', 'email'),
      F('qualification', 'text', { max: 60, words: 1 }),
      F('salary', 'money', { l: 'salary', pii: 1 }),
      F('address', 'area', { pii: 1 }),
      F('aadhaar4', 'aadhaar4', { pii: 1 }),
      F('pan', 'pan', { l: 'pan', pii: 1 }),
      F('photo', 'image')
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
      F('note', 'text', { max: 100 })
    ],
    title: ['name'], sub: ['staff_id', 'note']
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
      /* the parent agreed to the school keeping these details; the day is written with it */
      F('consent', 'bool', { l: 'parentConsent', quiet: 1 }),
      F('consent_date', 'date', { l: 'consentDate', hidden: 1 }),
      F('photo', 'image')
    ],
    title: ['name'], sub: ['section_id', 'adm_no']
  });

  /* the class of a child in a school year (no class = passed out that year) */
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
      F('teacher_id', 'ref', { ref: 'staff', l: 'teacher', filter: { kind: 'teacher' } })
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
      F('order_no', 'int', { l: 'order', r: 1, min: 0, max: 99 })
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

  def('grades', {
    icon: '🏅', group: 'masters', label: 'gradeScale', one: 'grade', acl: MASTER,
    fields: [
      F('name', 'code', { l: 'grade', r: 1, u: 1, max: 4 }),
      F('min_pct', 'int', { l: 'minPercent', r: 1, min: 0, max: 100 }),
      F('remark', 'text', { max: 40 })
    ],
    title: ['name'], sub: ['min_pct', 'remark'], sort: '-min_pct'
  });

  def('fee_heads', {
    icon: '🏷️', group: 'masters', label: 'feeHeads', one: 'feeHead', acl: MASTER,
    fields: [
      F('name', 'text', { l: 'feeHead', r: 1, u: 1, max: 40 }),
      F('freq', 'select', { opts: OPT.freq, r: 1, d: 'monthly' }),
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
      F('session_id', 'ref', { ref: 'sessions', l: 'session', hidden: 1 })
    ],
    title: ['class_id', 'fee_head_id'], sub: ['amount']
  });

  def('concessions', {
    icon: '🎁', group: 'money', label: 'concessions', one: 'concession', own: 'student_id',
    acl: { admin: 'crud', staff: 'r', parent: 'ro', student: 'ro' },
    fields: [
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('amount', 'money', { r: 1, min: 1, max: 1000000 }),
      F('reason', 'text', { r: 1, max: 80 }),
      F('session_id', 'ref', { ref: 'sessions', l: 'session', hidden: 1 })
    ],
    title: ['student_id'], sub: ['amount', 'reason']
  });

  /* Money records are never deleted, only cancelled. */
  def('payments', {
    icon: '💰', group: 'money', label: 'receipts', one: 'receipt', own: 'student_id', custom: true, keep: true,
    acl: { admin: 'cru', staff: 'cr', parent: 'ro', student: 'ro' },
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
      F('cancel_reason', 'text', { l: 'cancelReason', max: 80, hidden: 1 })
    ],
    title: ['student_id'], sub: ['receipt_no', 'date', 'amount'], sort: '-date'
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
      F('note', 'text', { max: 80 })
    ],
    title: ['expense_head_id'], sub: ['date', 'amount', 'paid_to'], sort: '-date'
  });

  def('salaries', {
    icon: '💵', group: 'money', label: 'salaries', one: 'salary', own: 'staff_id', custom: true,
    uniq: [['staff_id', 'month']],
    acl: { admin: 'cru', staff: 'ro', teacher: 'ro', other: 'ro' },
    fields: [
      F('staff_id', 'ref', { ref: 'staff', r: 1 }),
      F('month', 'month', { r: 1 }),
      F('basic', 'money', { r: 1 }),
      F('allowance', 'money', { d: 0 }),
      F('deduction', 'money', { d: 0 }),
      F('net', 'money', { r: 1 }),
      F('paid_date', 'date', { r: 1, d: 'today' }),
      F('mode', 'select', { opts: OPT.mode, d: 'bank' })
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
    acl: { admin: 'crud', teacher: 'r', parent: 'cro', student: 'cro' },
    fields: [
      /* `weak`: a request only notes something about these, so it goes with them and never keeps them from being deleted */
      F('student_id', 'ref', { ref: 'students', r: 1, weak: 1 }),
      F('guardian_id', 'ref', { ref: 'guardians', l: 'parent', weak: 1 }),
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
    icon: '🎉', group: 'office', label: 'events', one: 'event',
    acl: { admin: 'crud', staff: 'r', teacher: 'r', other: 'r', parent: 'r', student: 'r' },
    fields: [
      F('title', 'text', { r: 1, max: 80 }),
      F('date', 'date', { r: 1 }),
      F('end_date', 'date', { l: 'to', after: 'date' }),
      F('kind', 'select', { l: 'type', opts: OPT.eventKind, r: 1, d: 'event' }),
      F('details', 'area')
    ],
    title: ['title'], sub: ['date', 'kind'], sort: 'date'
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

  def('complaints', {
    icon: '🙋‍♀️', group: 'office', label: 'complaints', one: 'complaint', own: 'by_user',
    acl: { admin: 'crud', staff: 'ru', teacher: 'ru', other: 'cro', parent: 'cro', student: 'cro' },
    fields: [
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
      F('note', 'text', { max: 100 })
    ],
    title: ['child_name'], sub: ['class_id', 'mobile', 'status'], sort: '-date'
  });

  def('visitors', {
    icon: '🚪', group: 'office', label: 'visitors', one: 'visitor',
    acl: { admin: 'crud', staff: 'crud' },
    fields: [
      F('name', 'name', { r: 1 }),
      F('mobile', 'mobile', { r: 1 }),
      F('purpose', 'text', { r: 1, max: 80 }),
      F('meet', 'text', { l: 'toMeet', max: 60 }),
      F('date', 'date', { r: 1, d: 'today' }),
      F('in_time', 'time', { r: 1, d: 'now' }),
      F('out_time', 'time')
    ],
    title: ['name'], sub: ['date', 'purpose'], sort: '-date'
  });

  def('certificates', {
    icon: '📜', group: 'office', label: 'certificates', one: 'certificate', own: 'student_id', keep: true,
    acl: { admin: 'cru', staff: 'cr', parent: 'ro', student: 'ro' },
    fields: [
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('kind', 'select', { l: 'type', opts: OPT.certKind, r: 1 }),
      F('number', 'code', { l: 'certNo', r: 1, u: 1, max: 20 }),
      F('date', 'date', { r: 1, d: 'today' }),
      F('reason', 'text', { max: 100 }),
      F('left_date', 'date', { l: 'leftDate', showIf: ['kind', 'tc'] }),
      F('conduct', 'select', { opts: OPT.conduct, d: 'good', showIf: ['kind', 'tc'] })
    ],
    title: ['student_id'], sub: ['kind', 'number', 'date'], sort: '-date'
  });

  def('books', {
    icon: '📖', group: 'services', label: 'books', one: 'book',
    acl: { admin: 'crud', staff: 'crud', teacher: 'r', parent: 'r', student: 'r' },
    fields: [
      F('title', 'text', { r: 1, max: 80 }),
      F('author', 'text', { max: 60 }),
      F('copies', 'int', { r: 1, min: 1, max: 999, d: 1 }),
      F('isbn', 'code', { max: 17 }),
      F('shelf', 'code', { max: 10 })
    ],
    title: ['title'], sub: ['author', 'copies']
  });

  def('issues', {
    icon: '🔖', group: 'services', label: 'bookIssues', one: 'bookIssue', own: 'student_id',
    acl: { admin: 'crud', staff: 'crud', teacher: 'r', parent: 'ro', student: 'ro' },
    fields: [
      F('book_id', 'ref', { ref: 'books', r: 1 }),
      F('student_id', 'ref', { ref: 'students', r: 1 }),
      F('issue_date', 'date', { r: 1, d: 'today' }),
      F('due_date', 'date', { l: 'dueDate', r: 1, after: 'issue_date' }),
      F('return_date', 'date', { after: 'issue_date' }),
      F('fine', 'money', { d: 0 })
    ],
    title: ['book_id'], sub: ['student_id', 'due_date', 'return_date'], sort: '-issue_date'
  });

  def('vehicles', {
    icon: '🚌', group: 'services', label: 'vehicles', one: 'vehicle', own: 'route_vehicle',
    acl: { admin: 'crud', staff: 'crud', parent: 'ro', student: 'ro' },
    fields: [
      F('number', 'code', { l: 'vehicleNo', r: 1, u: 1, max: 14 }),
      F('kind', 'select', { l: 'type', opts: OPT.vehicle, r: 1 }),
      F('capacity', 'int', { min: 1, max: 100 }),
      F('driver', 'name'),
      F('driver_mobile', 'mobile'),
      F('staff_id', 'ref', { ref: 'staff', l: 'driverStaff' })
    ],
    title: ['number'], sub: ['kind', 'driver']
  });

  def('routes', {
    icon: '🗺️', group: 'services', label: 'routes', one: 'route',
    acl: { admin: 'crud', staff: 'crud', teacher: 'r', parent: 'r', student: 'r' },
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
      F('to_date', 'date', { l: 'to', after: 'from_date' })
    ],
    title: ['student_id'], sub: ['room_id', 'from_date']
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
      F('see_private', 'bool', { l: 'seePrivate', showIf: ['role', ['teacher', 'staff']] })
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
    upi: '^[A-Za-z0-9._-]{2,40}@[A-Za-z]{2,20}$'
  };
  const MAXLEN = { name: 60, text: 100, area: 500, code: 20, username: 20, login: 64, mobile: 10, email: 64, int: 7, money: 11, num: 7, aadhaar4: 4, pan: 10, phone: 16, pin: 6, udise: 11, pen: 11, apaar: 12, utr: 12, upi: 50 };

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
    'route_id', 'disabled_on', 'staff_parent_id', 'join_date', 'opening_due', 'consent_date', 'rte'];
  const ASKABLE = {
    students: E.students.fields.map(f => f.n).filter(n => !SCHOOLS_OWN.includes(n)),
    guardians: E.guardians.fields.map(f => f.n).filter(n => n !== 'relation')
  };

  g.SCHEMA = { E, ORDER, REFS, OPT, PATTERN, MAXLEN, SHARED, ASKABLE, can, ownOnly, asks, withheld, viaView, mayField };
})(typeof globalThis !== 'undefined' ? globalThis : this);
