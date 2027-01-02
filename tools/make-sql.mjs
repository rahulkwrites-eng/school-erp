/* Writes the database from js/schema.js, so the database and the screens always agree
   on fields, checks, delete rules and who may do what:
     supabase/schema.sql               a new database, or an older one brought up to date
     supabase/migrate-multischool.sql  only what an older database lacks to hold many schools
   Both are safe to run again. Run: node tools/make-sql.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
createRequire(import.meta.url)(path.join(root, 'js/schema.js'));
const S = globalThis.SCHEMA;

const q = n => '"' + n + '"';
const lit = v => "'" + String(v).replace(/'/g, "''") + "'";
const table = e => (e === 'users' ? 'profiles' : e);

/* parents before children */
const ORDER = ['school', 'sessions', 'classes', 'departments', 'designations', 'subjects', 'class_subjects', 'periods', 'exam_types', 'grades', 'fee_heads', 'expense_heads', 'leave_types',
  'staff', 'duties', 'sections', 'guardians', 'vehicles', 'routes', 'students', 'pickups', 'enrolments', 'rooms', 'books', 'items', 'fee_structure', 'documents', 'files', 'timetable', 'homework', 'online_classes', 'class_joins', 'doubts', 'quizzes', 'quiz_keys', 'quiz_answers',
  'student_attendance', 'staff_attendance', 'exam_schedule', 'questions', 'papers', 'online_exams', 'exam_sheets', 'exam_keys', 'exam_attempts', 'exam_checks', 'marks', 'remarks', 'concessions', 'student_fees', 'payments', 'refunds', 'claims', 'expenses', 'salaries', 'leaves', 'requests', 'events', 'notices',
  'complaints', 'wishes', 'alerts', 'diary', 'diary_reads', 'early_pickups', 'slips', 'slip_answers', 'stars', 'arrangements', 'bus_ticks', 'chapters', 'chapter_done', 'consents', 'hpc', 'hpc_home', 'enquiries', 'visitors', 'certificates', 'issues', 'book_losses', 'allocations', 'gate_passes', 'hostel_attendance', 'mess_menu', 'stock_moves'];
const absent = S.ORDER.filter(t => t !== 'users' && !ORDER.includes(t));
if (absent.length) throw new Error('Add these tables to ORDER in make-sql.mjs: ' + absent.join(', '));

/* every table but `school` holds the records of one school */
const TENANT = ORDER.filter(t => t !== 'school');
/* links between records: both ends must belong to the same school */
const LINKS = TENANT.concat('users').flatMap(t => S.E[t].fields.filter(f => f.type === 'ref' && f.ref !== 'school').map(f => [table(t), f.n, table(f.ref), f.weak ? 'cascade' : 'restrict']));
/* names and numbers that must not repeat inside a school */
const UNIQUE = TENANT.flatMap(t => S.E[t].fields.filter(f => f.u).map(f => [t, f.n, ['text', 'name', 'code'].includes(f.type)]));
/* rules that include the school year */
const YEARLY = TENANT.flatMap(t => (S.E[t].uniq || []).filter(g => g.includes('session_id')).map(g => [t, g]));
/* columns that older databases do not have yet */
const NEW_COLUMNS = [['school', 'code'], ['marks', 'session_id'], ['marks', 'section_id'], ['exam_schedule', 'session_id'],
  ['school', 'fee_due_day'], ['school', 'late_fee'], ['school', 'late_fee_from'], ['school', 'upi_id'], ['students', 'opening_due'], ['marks', 'absent'],
  ['fee_structure', 'session_id'], ['concessions', 'session_id'], ['payments', 'for_month'], ['payments', 'cancel_reason'], ['notices', 'class_id'],
  ['certificates', 'left_date'], ['certificates', 'conduct'], ['vehicles', 'staff_id'], ['students', 'disabled_on'], ['fee_heads', 'disabled_on'], ['routes', 'disabled_on'],
  ...['kinship', 'mobile2', 'qualification', 'job_title', 'income', 'office_address', 'office_phone', 'pan'].map(n => ['guardians', n]),
  ...['father_id', 'mother_id', 'local_guardian_id', 'family_id', 'lives_with', 'emergency_name', 'emergency_relation', 'emergency_mobile', 'pickup', 'staff_parent_id'].map(n => ['students', n]),
  ...['email', 'religion', 'perm_address', 'perm_pincode', 'birth_place', 'mother_tongue', 'nationality', 'aadhaar_name', 'rte', 'bpl', 'cwsn', 'height_cm', 'weight_kg',
    'health_alert', 'medical_history', 'prev_school', 'prev_class', 'prev_tc_no', 'prev_tc_date', 'consent', 'consent_date'].map(n => ['students', n]),
  ['staff', 'pan'], ['documents', 'guardian_id'], ['documents', 'staff_id'],
  ['school', 'board_name'], ['students', 'board_reg_no'], ['students', 'board_roll_no'],
  ['timetable', 'combined'], ...['day', 'date', 'start_time', 'end_time'].map(n => ['duties', n]),
  ...['sat_off', 'sat_half', 'staff_sat_off'].map(n => ['school', n]), ...['audience', 'class_ids', 'series'].map(n => ['events', n]),
  /* night build: fees, payments, salary, complaints */
  /* added after the version that is live: the house and pass mark, wardens, the conductor, hostel fees and room changes */
  ['allocations', 'reason'], ['fee_heads', 'for_hostel'], ['school', 'house_names'], ['school', 'pass_pct'], ['school', 'privacy_contact'], ['school', 'hpc_levels'], ['school', 'apply_open'], ['enquiries', 'dob'], ['school', 'warden_boys'], ['school', 'warden_girls'], ['students', 'house'],
  ['vehicles', 'helper_id'], ['vehicles', 'helper'], ['vehicles', 'helper_mobile'],
  ...['gstin', 'concession_cap', 'pf_rate', 'pf_er_rate', 'pf_admin_rate', 'pf_limit', 'esi_rate', 'esi_er_rate', 'esi_limit'].map(n => ['school', n]),
  ...['applies', 'due_month', 'no_concession', 'refundable', 'gst_pct'].map(n => ['fee_heads', n]),
  ['fee_structure', 'applies_to'],
  ...['category', 'pct', 'per', 'heads', 'from_month', 'proof', 'status', 'decided_by'].map(n => ['concessions', n]),
  ['students', 'fee_as'], ['students', 'fee_as_session'],
  ...['da', 'hra', 'other_pay', 'pf_on', 'uan', 'esi_on', 'esic_no'].map(n => ['staff', n]),
  ...['status', 'items', 'txn_id', 'bank', 'ref_date', 'reject_reason', 'decided_by'].map(n => ['payments', n]),
  ...['da', 'hra', 'pf', 'esi', 'ptax', 'tds', 'advance', 'lop', 'er_pf', 'er_esi', 'er_other', 'txn_id', 'cancelled', 'cancel_reason'].map(n => ['salaries', n]),
  ['complaints', 'assigned_to'], ['students', 'approval'], ['expenses', 'txn_id'], ['online_classes', 'recording'],
  ...['emergency_name', 'emergency_mobile', 'emergency_relation', 'father_name', 'blood', 'appoint_type', 'category', 'disability', 'pro_qualification', 'tet', 'teach_subjects', 'experience', 'training', 'perm_address',
    'bank_name', 'bank_account', 'ifsc', 'police_verify', 'police_date', 'medical', 'licence_no', 'licence_expiry', 'leave_date', 'leave_reason'].map(n => ['staff', n]),
  ['requests', 'staff_id'],
  ...['leave_date', 'leave_reason', 'alumni', 'batch'].map(n => ['students', n]),
  ...['photo', 'pass_no', 'valid_till'].map(n => ['visitors', n]),
  ...['person', 'staff_id', 'title', 'body', 'status', 'printed'].map(n => ['certificates', n]), ['school', 'medium'],
  ...['class_id', 'subject_id', 'price', 'link', 'cover'].map(n => ['books', n]),
  ...['staff_id', 'condition', 'replaced', 'fine_note', 'waived', 'waive_note', 'paid_date'].map(n => ['issues', n]),
  ...['lib_late_day', 'lib_slight_pct', 'lib_heavy_pct', 'lib_lost_pct', 'lib_max_books'].map(n => ['school', n]),
  ...['mess_breakfast', 'mess_lunch', 'mess_snacks', 'mess_dinner'].map(n => ['school', n]),
  ['subjects', 'classes'], ['subjects', 'grade_only'], ['marks', 'grade'], ['marks', 'practical'], ['marks', 'practical_max'], ['students', 'opted'], ['classes', 'card_style'], ['grades', 'point'], ['exam_types', 'weight'], ['exam_schedule', 'out_of']];
/* one parent (mobile may be left out), but never the same relation twice on one number */
const PER_SCHOOL = TENANT.flatMap(t => (S.E[t].perSchool || []).map(g => [t, g]));
/* what an older database still has too strict, and what it lacks besides columns */
const LATER = {
  /* a child goes out only with the parent's yes and the warden's approval, and comes back only after going */
  gate_passes: [`alter table public."gate_passes" drop constraint if exists gate_passes_parent_check, add constraint gate_passes_parent_check check ("status" is distinct from 'approved' or coalesce("parent_ok", false));`,
    `alter table public."gate_passes" drop constraint if exists gate_passes_left_check, add constraint gate_passes_left_check check ("left_on" is null or "status" = 'approved');`,
    `alter table public."gate_passes" drop constraint if exists gate_passes_came_check, add constraint gate_passes_came_check check ("came_on" is null or "left_on" is not null);`],
  /* a book may now have no paper copy at all */
  books: [`alter table public."books" drop constraint if exists books_copies_check, add constraint books_copies_check check ("copies" between 0 and 999);`],
  /* the library lends to staff as well: a book is with a child or with a member of staff, never both */
  issues: [`alter table public."issues" alter column "student_id" drop not null;`,
    `alter table public."issues" drop constraint if exists issues_borrower_check, add constraint issues_borrower_check check (("student_id" is null) <> ("staff_id" is null));`],
  events: [`alter table public."events" drop constraint if exists events_kind_check, add constraint events_kind_check check ("kind" in (${S.E.events.fields.find(f => f.n === 'kind').opts.map(lit).join(', ')}));`],
  certificates: [`alter table public."certificates" alter column "student_id" drop not null;`, `alter table public."certificates" alter column "number" drop not null;`,
    `alter table public."certificates" drop constraint if exists certificates_kind_check, add constraint certificates_kind_check check ("kind" in (${S.E.certificates.fields.find(f => f.n === 'kind').opts.map(lit).join(', ')}));`],
  /* more places a file can belong to than there were */
  files: [`alter table public."files" drop constraint if exists files_area_check, add constraint files_area_check check ("area" in (${S.E.files.fields.find(f => f.n === 'area').opts.map(lit).join(', ')}));`],
  /* more school boards than there were */
  school: [`alter table public."school" drop constraint if exists school_board_check, add constraint school_board_check check ("board" in (${S.E.school.fields.find(f => f.n === 'board').opts.map(lit).join(', ')}));`],
  guardians: [`alter table public."guardians" alter column "mobile" drop not null;`],
  /* a concession is rupees or a percent, and one of the two */
  concessions: [`alter table public."concessions" alter column "amount" drop not null;`,
    `do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.concessions'::regclass and conname = 'concessions_amount_or_pct') then
    alter table public."concessions" add constraint concessions_amount_or_pct check (amount is not null or pct is not null);
  end if;
end $$;`],
  /* staff send their own details too: a request need not be about a child */
  requests: [`alter table public."requests" alter column "student_id" drop not null;`,
    `alter table public."requests" drop constraint if exists requests_kind_check, add constraint requests_kind_check check ("kind" in (${S.E.requests.fields.find(f => f.n === 'kind').opts.map(lit).join(', ')}));`],
  /* a cancelled salary stays, and the month can be paid again */
  salaries: [`alter table public."salaries" drop constraint if exists salaries_staff_id_month_key;`],
  /* a paper belongs to a child, a parent or a member of staff: exactly one */
  documents: [`alter table public."documents" alter column "student_id" drop not null;`,
    `do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.documents'::regclass and conname = 'documents_one_owner') then
    alter table public."documents" add constraint documents_one_owner check (num_nonnulls("student_id", "guardian_id", "staff_id") = 1);
  end if;
end $$;`,
    /* more kinds of paper than there were: the older list is let go */
    `alter table public."documents" drop constraint if exists documents_kind_check, add constraint documents_kind_check check ("kind" in (${S.E.documents.fields.find(f => f.n === 'kind').opts.map(lit).join(', ')}));`]
};

const keyName = (t, g) => t + '_' + g.join('_') + '_key';
const uniqueRule = g => (g.includes('session_id') ? 'unique nulls not distinct' : 'unique') + ` (${g.map(q).join(', ')})`;

function column(t, f) {
  const c = q(f.n);
  const type = { int: 'integer', money: 'numeric(12,2)', num: 'numeric(8,2)', bool: 'boolean', date: 'date', json: 'jsonb' }[f.type] || 'text';
  const parts = [c, type];
  const checks = [];
  if (f.r && f.type !== 'bool' && !f.soft) parts.push('not null');
  if (f.type === 'bool') parts.push('default false');
  else if (f.d === 'today') parts.push('default current_date');
  else if (f.d !== undefined && f.d !== 'now' && !f.soft) parts.push('default ' + (typeof f.d === 'number' ? f.d : lit(f.d)));
  if (f.type === 'ref') parts.push('references public.' + q(table(f.ref)) + '(id) on delete ' + (f.weak ? 'cascade' : 'restrict'));
  /* a request holds one paper or photo at the most */
  if (f.type === 'json') checks.push(`jsonb_typeof(${c}) = 'object' and char_length(${c}::text) < 1600000`);
  if (f.type === 'select') checks.push(`${c} in (${f.opts.map(lit).join(', ')})`);
  if (f.type === 'name') checks.push(`char_length(${c}) between 2 and 60 and ${c} !~ '[0-9<>@#$%^&*=+|~;:?!_]'`);
  if (['mobile', 'email', 'aadhaar4', 'pan', 'phone', 'pin', 'udise', 'pen', 'apaar', 'time', 'month', 'code', 'username', 'upi', 'utr', 'url'].includes(f.type)) checks.push(`${c} ~ ${lit(S.PATTERN[f.type])}`);
  if (['text', 'area', 'email', 'code', 'url'].includes(f.type)) checks.push(`char_length(${c}) <= ${f.max || S.MAXLEN[f.type] || 100}`);
  if (f.type === 'int' || f.type === 'money' || f.type === 'num') {
    const lo = f.min !== undefined ? f.min : f.signed ? -100000000 : f.type === 'int' ? -10000000 : 0;
    const hi = f.max !== undefined ? f.max : 100000000;
    checks.push(`${c} between ${lo} and ${hi}`);
  }
  if (f.type === 'image') checks.push(`${c} like 'data:image/%' and char_length(${c}) < 1500000`);
  if (f.after) checks.push(`${c} >= ${q(f.after)}`);
  return parts.join(' ') + checks.map(x => ` check (${x})`).join('');
}
const addColumn = (t, n) => `alter table public.${q(t)} add column if not exists ${column(t, S.E[t].fields.find(f => f.n === n))};`;
const BOARD_ROLL_INDEX = `create unique index if not exists "students_board_roll_key" on public."students" (school_id, lower("board_roll_no")) where "board_roll_no" is not null and "active";`;
const CODE_INDEX = `create unique index if not exists "school_code_key" on public."school" (lower("code"));`;
const PROFILE_SCHOOL = `alter table public."profiles" add column if not exists "school_id" text references public."school"(id) on delete restrict;`;
const PROFILE_RIGHTS = ['confirm_pay', 'admission_cell', 'complaint_incharge'].map(n => `alter table public."profiles" add column if not exists "${n}" boolean not null default false;`).join('\n');
const LOG_SCHOOL = `alter table public."audit_log" add column if not exists "school_id" text;`;
const LOG_CHANGES = `alter table public."audit_log" add column if not exists "changes" jsonb;`;
const MUST_CHANGE = `alter table public."profiles" add column if not exists "must_change" boolean not null default false;`;
const SEE_PRIVATE = `alter table public."profiles" add column if not exists "see_private" boolean default false;`;

/* ---------- functions ---------- */
const who = (name, body) => `create or replace function app.${name}() returns text language sql stable security definer set search_path = '' as $$\n  ${body}\n$$;`;
const trigger = (name, body, declare, definer = true) =>
  `create or replace function app.${name}() returns trigger language plpgsql ${definer ? 'security definer ' : ''}set search_path = '' as $$\n${declare ? 'declare ' + declare + '\n' : ''}begin\n${body}\nend $$;`;
const APPROVED = `p.id = auth.uid() and p.status = 'active' and p.active`;

/* values the diary must not copy */
const PRIVATE_KEYS = () => [...new Set(S.ORDER.flatMap(t => S.E[t].fields.filter(f => f.pii || f.type === 'image').map(f => f.n)))].map(lit).join(', ');

const fn = {
  /* a login of a school that is switched off is nobody until the school is switched on again */
  my_role: who('my_role', `select p.role from public.profiles p where ${APPROVED}
    and (p.role = 'super_admin' or exists (select 1 from public.school s where s.id = p.school_id and s.active))`),
  my_staff_id: who('my_staff_id', `select p.staff_id from public.profiles p where ${APPROVED}`),
  my_guardian_id: who('my_guardian_id', `select p.guardian_id from public.profiles p where ${APPROVED}`),
  my_students: `create or replace function app.my_students() returns setof text language sql stable security definer set search_path = '' as $$
  select s.id from public.students s join public.profiles p on ${APPROVED}
  where (p.role = 'student' and s.id = p.student_id) or (p.role = 'parent' and p.guardian_id in (s.guardian_id, s.father_id, s.mother_id, s.local_guardian_id) and s.active)
$$;`,
  my_sections: `create or replace function app.my_sections() returns setof text language sql stable security definer set search_path = '' as $$
  select s.section_id from public.students s where s.id in (select app.my_students())
$$;`,
  /* the children now staying in a hostel that the person signed in looks after
     (plpgsql, so that it can be made before the school columns are added) */
  my_hostel_students: `create or replace function app.my_hostel_students() returns setof text language plpgsql stable security definer set search_path = '' as $$
begin
  return query select a.student_id from public.allocations a join public.rooms m on m.id = a.room_id join public.school k on k.id = m.school_id
    where m.school_id = app.my_school() and a.active and (a.to_date is null or a.to_date > (now() at time zone 'Asia/Kolkata')::date)
      and app.my_staff_id() is not null
      and ((m.kind = 'girls' and k.warden_girls = app.my_staff_id()) or (m.kind = 'boys' and k.warden_boys = app.my_staff_id()));
end $$;`,
  is_warden: `create or replace function app.is_warden() returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (select 1 from public.school k where k.id = app.my_school() and app.my_staff_id() in (k.warden_girls, k.warden_boys));
end $$;`,
  my_classes: `create or replace function app.my_classes() returns setof text language sql stable security definer set search_path = '' as $$
  select c.class_id from public.sections c where c.id in (select app.my_sections())
$$;`,
  /* the school a login belongs to; an owner of a single school belongs to that one */
  my_school: who('my_school', `select coalesce(p.school_id, case when p.role = 'super_admin' and (select count(*) from public.school) = 1 then (select s.id from public.school s) end)
  from public.profiles p where ${APPROVED}`),
  /* may the signed-in person see private details? Admins always; teachers and office staff when allowed */
  sees_private: `create or replace function app.sees_private() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(app.my_role() in ('super_admin', 'admin')
    or (app.my_role() in ('teacher', 'staff') and exists (select 1 from public.profiles p where p.id = auth.uid() and p.see_private)), false)
$$;`,
  complaint_incharge: `create or replace function app.complaint_incharge() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(exists (select 1 from public.profiles p where p.id = auth.uid() and p.complaint_incharge and app.my_role() in ('teacher', 'staff')), false)
$$;`,
  /* a child reads an online paper only after starting it (the clock is then running) and while it is open,
     or once the result is out; and only their section's */
  exam_visible: `create or replace function app.exam_visible(p_exam text) returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (select 1 from public.online_exams e where e.id = p_exam and e.school_id = app.my_school() and e.active
    and e.section_id in (select app.my_sections())
    and (coalesce(e.released, false) or (now() >= (e.date + e.from_time::time) at time zone 'Asia/Kolkata' and now() <= (e.date + e.to_time::time) at time zone 'Asia/Kolkata'
      and exists (select 1 from public.exam_attempts a where a.online_exam_id = e.id and a.student_id in (select app.my_students())))));
end $$;`,
  /* the right answers, once the result is out and the school chose to show them */
  exam_answers_shown: `create or replace function app.exam_answers_shown(p_exam text) returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (select 1 from public.online_exams e where e.id = p_exam and e.school_id = app.my_school() and e.active
    and e.section_id in (select app.my_sections()) and coalesce(e.released, false) and coalesce(e.show_answers, false));
end $$;`,
  exam_released: `create or replace function app.exam_released(p_attempt text) returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (select 1 from public.exam_attempts a join public.online_exams e on e.id = a.online_exam_id
    where a.id = p_attempt and coalesce(e.released, false));
end $$;`,
  /* the signed-in family's own paper, while answers may still be added */
  attempt_open: `create or replace function app.attempt_open(p_attempt text) returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (select 1 from public.exam_attempts a join public.online_exams e on e.id = a.online_exam_id
    where a.id = p_attempt and a.student_id in (select app.my_students()) and a.submitted_at is null and e.active and not coalesce(e.released, false)
      and now() <= least(a.started_at::timestamptz + make_interval(mins => e.minutes), (e.date + e.to_time::time) at time zone 'Asia/Kolkata') + interval '2 minutes');
end $$;`,
  in_admission_cell: `create or replace function app.in_admission_cell() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(exists (select 1 from public.profiles p where p.id = auth.uid() and p.admission_cell), false)
$$;`,
  is_owner: `create or replace function app.is_owner() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(app.my_role() = 'super_admin', false)
$$;`,
  my_guardians: `create or replace function app.my_guardians() returns setof text language sql stable security definer set search_path = '' as $$
  select unnest(array[s.guardian_id, s.father_id, s.mother_id, s.local_guardian_id]) from public.students s where s.id in (select app.my_students())
$$;`,
  /* the buses of the routes the family's children ride */
  my_routes: `create or replace function app.my_routes() returns setof text language plpgsql stable security definer set search_path = '' as $$
begin
  return query select s.route_id from public.students s where s.id in (select app.my_students()) and s.route_id is not null;
end $$;`,
  my_vehicles: `create or replace function app.my_vehicles() returns setof text language sql stable security definer set search_path = '' as $$
  select r.vehicle_id from public.routes r join public.students s on s.route_id = r.id where s.id in (select app.my_students())
$$;`,
  /* the children who ride the bus that this driver or conductor is on */
  bus_students: `create or replace function app.bus_students() returns setof text language plpgsql stable security definer set search_path = '' as $$
begin
  return query select s.id from public.students s join public.routes r on r.id = s.route_id join public.vehicles v on v.id = r.vehicle_id
    where app.my_staff_id() in (v.staff_id, v.helper_id) and v.school_id = app.my_school() and v.active and s.active;
end $$;`,
  /* a teacher's own classes: class teacher of the section, or takes a period there (that subject, for marks).
     A school that has not given any class or period to anyone does not limit its teachers yet. */
  /* plpgsql: school_id is added further down, when the database is new */
  teaches: `create or replace function app.teaches(p_student text, p_subject text) returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (
    select 1 from public.students st join public.sections c on c.id = st.section_id
    where st.id = p_student and st.school_id = app.my_school() and (
      c.teacher_id = app.my_staff_id()
      or exists (select 1 from public.timetable t where t.section_id = c.id and t.teacher_id = app.my_staff_id() and t.active and (p_subject is null or t.subject_id = p_subject))
      or (not exists (select 1 from public.sections x where x.school_id = st.school_id and x.teacher_id is not null and x.active)
          and not exists (select 1 from public.timetable y where y.school_id = st.school_id and y.teacher_id is not null and y.active))));
end $$;`,

  /* the children of the class this teacher is class teacher of: their leaves and change requests are for this teacher to answer */
  class_students: `create or replace function app.class_students() returns setof text language plpgsql stable security definer set search_path = '' as $$
begin
  return query select s.id from public.students s join public.sections c on c.id = s.section_id
    where app.my_role() = 'teacher' and c.teacher_id = app.my_staff_id() and s.school_id = app.my_school();
end $$;`,
  /* an approved leave covers this day, so it may be marked as leave however far ahead it is */
  on_leave: `create or replace function app.on_leave(p_student text, p_date date) returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (select 1 from public.leaves l where l.student_id = p_student and l.school_id = app.my_school()
    and l.status = 'approved' and l.active and p_date between l.from_date and l.to_date);
end $$;`,

  /* the day a record was switched off (fees are counted up to it) */
  mark_off: trigger('mark_off', `  if new.active is distinct from old.active then
    new.disabled_on := case when new.active then null else coalesce(new.disabled_on, (now() at time zone 'Asia/Kolkata')::date) end;
  end if;
  return new;`, null, false),
  /* a child moved into another section, or brought back, lets go of a roll number that is taken there */
  free_roll: trigger('free_roll', `  if new.roll_no is not null and new.roll_no is not distinct from old.roll_no and coalesce(new.active, true)
     and (new.section_id is distinct from old.section_id or not coalesce(old.active, true))
     and exists (select 1 from public.students s where s.school_id = new.school_id and s.section_id = new.section_id
       and s.roll_no = new.roll_no and s.active and s.id <> new.id) then
    new.roll_no := null;
  end if;
  if new.board_roll_no is not null and coalesce(new.active, true) and not coalesce(old.active, true)
     and exists (select 1 from public.students s where s.school_id = new.school_id and lower(s.board_roll_no) = lower(new.board_roll_no)
       and s.active and s.id <> new.id) then
    new.board_roll_no := null;
  end if;
  return new;`),
  /* admission and roll numbers are given by the app; an admin or the class teacher changes them (set_numbers).
     The office may fill an empty roll number and move a child to another section, not renumber. */
  guard_numbers: trigger('guard_numbers', `  if auth.uid() is null or coalesce(current_setting('app.renumber', true), '') = 'on'
     or coalesce(app.my_role(), '') in ('super_admin', 'admin') then
    return new;
  end if;
  if new.adm_no is distinct from old.adm_no
     or (new.roll_no is distinct from old.roll_no and new.roll_no is not null and old.roll_no is not null
       and new.section_id is not distinct from old.section_id and (coalesce(old.active, true) or not coalesce(new.active, true))) then
    raise exception 'Only an admin or the class teacher changes these numbers.' using errcode = '42501';
  end if;
  return new;`),
  /* a library fine, once written, is reduced or forgiven only by an admin */
  guard_fine: trigger('guard_fine', `  if auth.uid() is not null and coalesce(app.my_role(), '') not in ('super_admin', 'admin') then
    if tg_op = 'INSERT' then
      if coalesce(new.waived, 0) <> 0 then raise exception 'You cannot reduce a library fine. Ask an admin.' using errcode = '42501'; end if;
    elsif coalesce(new.waived, 0) <> coalesce(old.waived, 0)
       or (old.return_date is not null and (new.return_date is null or coalesce(new.fine, 0) < coalesce(old.fine, 0))) then
      raise exception 'You cannot reduce a library fine. Ask an admin.' using errcode = '42501';
    end if;
  end if;
  return new;`, null, false),
  stamp: trigger('stamp', `  if auth.uid() is not null then
    if tg_op = 'INSERT' then new.by_user := auth.uid()::text;
    else new.by_user := old.by_user; end if;
  end if;
  return new;`, null, false),
  lock_receipt: trigger('lock_receipt', `  if auth.uid() is not null and (new.receipt_no, new.student_id, new.date, new.amount, new.mode, new.for_month, new.items, new.txn_id, new.bank, new.ref_date)
     is distinct from (old.receipt_no, old.student_id, old.date, old.amount, old.mode, old.for_month, old.items, old.txn_id, old.bank, old.ref_date) then
    raise exception 'A receipt cannot be changed. Cancel it and make a new one.' using errcode = '42501';
  end if;
  if auth.uid() is not null and old.cancelled and not new.cancelled then
    raise exception 'A cancelled receipt stays cancelled.' using errcode = '42501';
  end if;
  if auth.uid() is not null and new.cancelled and not coalesce(old.cancelled, false) and coalesce(trim(new.cancel_reason), '') = '' then
    raise exception 'Write why the receipt is cancelled.' using errcode = '23514';
  end if;
  return new;`, null, false),
  /* a child admitted by an office login outside the admission cell waits for an answer */
  /* a gate pass: a parent asks (or says yes), the warden approves and notes going and coming;
     the child is taken only by a parent or somebody holding a pickup card */
  guard_gatepass: trigger('guard_gatepass', `  if auth.uid() is null or coalesce(app.my_role(), '') in ('super_admin', 'admin') then return new; end if;
  warden := new.student_id in (select app.my_hostel_students());
  if tg_op = 'INSERT' then
    new.status := 'asked'; new.note := null; new.decided_by := null;
    new.left_on := null; new.left_time := null; new.came_on := null; new.came_time := null;
    if app.my_role() = 'parent' then new.parent_ok := true; new.parent_how := 'app';
    else new.parent_ok := false; new.parent_how := null;
    end if;
    if not exists (select 1 from public.students s where s.id = new.student_id and new.escort_id in (s.father_id, s.mother_id, s.guardian_id, s.local_guardian_id))
       and not exists (select 1 from public.pickups p where p.id = new.escort_id and p.student_id = new.student_id and p.status = 'active' and p.active) then
      raise exception 'Not allowed. A child goes only with a parent or a pickup card holder.' using errcode = '42501';
    end if;
    return new;
  end if;
  if app.my_role() = 'parent' and old.student_id in (select app.my_students()) then
    if (to_jsonb(new) - 'status' - 'parent_ok' - 'parent_how' - 'by_user') is distinct from (to_jsonb(old) - 'status' - 'parent_ok' - 'parent_how' - 'by_user')
       or old.status <> 'asked' or new.status not in ('asked', 'cancelled') or (coalesce(old.parent_ok, false) and not coalesce(new.parent_ok, false)) then
      raise exception 'You cannot change this pass.' using errcode = '42501';
    end if;
    if coalesce(new.parent_ok, false) and not coalesce(old.parent_ok, false) then new.parent_how := 'app'; end if;
    return new;
  end if;
  if not coalesce(warden, false)
     or (to_jsonb(new) - array['status', 'parent_ok', 'parent_how', 'note', 'decided_by', 'left_on', 'left_time', 'came_on', 'came_time', 'by_user'])
        is distinct from (to_jsonb(old) - array['status', 'parent_ok', 'parent_how', 'note', 'decided_by', 'left_on', 'left_time', 'came_on', 'came_time', 'by_user'])
     or (coalesce(old.parent_ok, false) and not coalesce(new.parent_ok, false))
     or (coalesce(new.parent_ok, false) and not coalesce(old.parent_ok, false) and coalesce(new.parent_how, '') not in ('phone', 'person'))
     or (old.left_on is not null and (new.left_on is distinct from old.left_on or new.left_time is distinct from old.left_time or new.status is distinct from old.status))
     or old.came_on is not null then
    raise exception 'You cannot change this pass.' using errcode = '42501';
  end if;
  return new;`, 'warden boolean;'),
  guard_admission: trigger('guard_admission', `  if auth.uid() is not null and coalesce(app.my_role(), '') = 'staff' and not app.in_admission_cell() then
    new.approval := 'pending'; new.active := false;
  end if;
  return new;`),
  /* a salary paid stays as it was; a wrong one is cancelled, with a reason */
  lock_salary: trigger('lock_salary', `  if auth.uid() is null then return new; end if;
  if (to_jsonb(new) - 'cancelled' - 'cancel_reason' - 'by_user' - 'active') is distinct from (to_jsonb(old) - 'cancelled' - 'cancel_reason' - 'by_user' - 'active') then
    raise exception 'A salary paid cannot be changed. Cancel it and pay again.' using errcode = '42501';
  end if;
  if old.cancelled and not new.cancelled then raise exception 'A cancelled salary stays cancelled.' using errcode = '42501'; end if;
  if new.cancelled and not coalesce(old.cancelled, false) and coalesce(trim(new.cancel_reason), '') = '' then
    raise exception 'Write why the salary is cancelled.' using errcode = '23514';
  end if;
  return new;`, null, false),
  /* an online payment: the family only says what it paid; the office decides, and only once */
  guard_claim: trigger('guard_claim', `  if auth.uid() is null then return new; end if;
  may := coalesce(r, '') in ('super_admin', 'admin', 'staff');
  if tg_op = 'INSERT' then
    if not may then new.status := 'pending'; new.reason := null; new.payment_id := null; new.decided_by := null; end if;
    if new.status = 'pending' and (select count(*) from public.claims c where c.student_id = new.student_id and c.status = 'pending') >= 3 then
      raise exception 'Three payments of this child are already waiting for the office.' using errcode = '23514';
    end if;
    return new;
  end if;
  if not may then raise exception 'Not allowed.' using errcode = '42501'; end if;
  if old.status <> 'pending' then raise exception 'This payment is already decided.' using errcode = '42501'; end if;
  if (new.student_id, new.amount, new.utr, new.date) is distinct from (old.student_id, old.amount, old.utr, old.date) then
    raise exception 'What the family wrote cannot be changed.' using errcode = '42501';
  end if;
  if new.status = 'received' then
    if not exists (select 1 from public.payments p where p.id = new.payment_id and p.student_id = new.student_id and p.amount = new.amount and not coalesce(p.cancelled, false)) then
      raise exception 'Make the receipt first.' using errcode = '23514';
    end if;
  else
    new.payment_id := null;
    if new.status = 'rejected' and exists (select 1 from public.payments p where p.id = new.id and not coalesce(p.cancelled, false)) then
      raise exception 'A receipt has already been made for this payment.' using errcode = '23514';
    end if;
  end if;
  return new;`, 'r text := app.my_role(); may boolean;'),
  /* a child's leave is answered by the class teacher of that child or an admin, a staff leave by an admin only;
     the one who asked may change it only while it is waiting */
  guard_leave: trigger('guard_leave', `  if auth.uid() is null then return new; end if;
  boss := coalesce(r in ('super_admin', 'admin'), false);
  ct := coalesce(r = 'teacher' and new.person = 'student' and new.student_id in (select app.class_students()), false);
  if tg_op = 'INSERT' then
    if not (boss or ct) then new.status := 'pending'; new.decided_by := null; end if;
    if not boss and new.student_id is not null and new.staff_id is not null then
      raise exception 'A leave is of one person.' using errcode = '23514';
    end if;
    return new;
  end if;
  if boss then return new; end if;
  if (new.person, new.student_id, new.staff_id) is distinct from (old.person, old.student_id, old.staff_id) then
    raise exception 'You cannot change whose leave this is.' using errcode = '42501';
  end if;
  if (new.status, new.decided_by) is distinct from (old.status, old.decided_by) and not ct then
    raise exception 'You cannot approve this leave.' using errcode = '42501';
  end if;
  if (new.from_date, new.to_date, new.reason, new.leave_type_id, new.active) is distinct from (old.from_date, old.to_date, old.reason, old.leave_type_id, old.active)
     and not coalesce(old.by_user = auth.uid()::text and old.status = 'pending', false) then
    raise exception 'You cannot change this leave.' using errcode = '42501';
  end if;
  return new;`, 'r text := app.my_role(); boss boolean; ct boolean;'),
  /* going home early: the family asks, the class teacher or an admin answers; the gate only writes the time left */
  guard_early: trigger('guard_early', `  if auth.uid() is null then return new; end if;
  boss := coalesce(r in ('super_admin', 'admin'), false);
  ct := coalesce(r = 'teacher' and new.student_id in (select app.class_students()), false);
  if tg_op = 'INSERT' then
    if not (boss or ct) then new.status := 'pending'; new.decided_by := null; new.left_time := null; end if;
    return new;
  end if;
  if boss then return new; end if;
  if new.student_id is distinct from old.student_id then
    raise exception 'You cannot change whose request this is.' using errcode = '42501';
  end if;
  if (new.status, new.decided_by) is distinct from (old.status, old.decided_by) and not ct then
    raise exception 'You cannot approve this.' using errcode = '42501';
  end if;
  if (new.date, new.at_time, new.who, new.mobile, new.reason, new.active) is distinct from (old.date, old.at_time, old.who, old.mobile, old.reason, old.active)
     and not ct and not coalesce(old.by_user = auth.uid()::text and old.status = 'pending', false) then
    raise exception 'You cannot change this.' using errcode = '42501';
  end if;
  if new.left_time is distinct from old.left_time and not (r in ('staff', 'teacher', 'other') and old.status = 'approved') then
    raise exception 'Only an approved child can be marked as gone.' using errcode = '42501';
  end if;
  return new;`, 'r text := app.my_role(); boss boolean; ct boolean;'),
  /* a family answers a slip for its own child, of the slip's class, up to the last date */
  guard_slip: trigger('guard_slip', `  if auth.uid() is null or coalesce(app.my_role(), '') in ('super_admin', 'admin', 'staff', 'teacher') then return new; end if;
  if tg_op = 'UPDATE' and (new.slip_id, new.student_id) is distinct from (old.slip_id, old.student_id) then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.slips s join public.students k on k.id = new.student_id
      left join public.sections c on c.id = k.section_id
      where s.id = new.slip_id and s.active and (s.class_id is null or s.class_id = c.class_id)
        and (now() at time zone 'Asia/Kolkata')::date <= s.last_date) then
    raise exception 'The last date to answer has passed.' using errcode = '23514';
  end if;
  return new;`),
  /* a driver or conductor ticks only for today, and a tick stays with its child */
  /* a family joins, or asks under, a lesson of the child's own section only; the answer is the teacher's */
  guard_online: trigger('guard_online', `  if auth.uid() is null or coalesce(app.my_role(), '') in ('super_admin', 'admin', 'staff', 'teacher') then return new; end if;
  if not exists (select 1 from public.online_classes o join public.students k on k.id = new.student_id
      where o.id = new.online_class_id and o.active and o.section_id = k.section_id
        and (tg_table_name <> 'class_joins' or o.date = (now() at time zone 'Asia/Kolkata')::date)) then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  new.date := (now() at time zone 'Asia/Kolkata')::date;
  if tg_table_name = 'doubts' then
    new.answer := null;
    new.answered_by := null;
  end if;
  return new;`),
  /* a test is answered once, by its own section, up to the last date; the marks are the teacher's to give */
  guard_quiz: trigger('guard_quiz', `  if auth.uid() is null or coalesce(app.my_role(), '') in ('super_admin', 'admin', 'staff', 'teacher') then return new; end if;
  if not exists (select 1 from public.quizzes z join public.students k on k.id = new.student_id
      where z.id = new.quiz_id and z.active and z.section_id = k.section_id and not coalesce(z.released, false)
        and (now() at time zone 'Asia/Kolkata')::date <= z.last_date) then
    raise exception 'The last date to answer has passed.' using errcode = '23514';
  end if;
  new.date := (now() at time zone 'Asia/Kolkata')::date;
  new.score := null;
  new.total := null;
  return new;`),
  /* a child starts a paper only while it is open, changes answers only until sent or the time is over,
     and never writes the start time or anything the teacher gives */
  guard_attempt: trigger('guard_attempt', `  if auth.uid() is null or coalesce(app.my_role(), '') in ('super_admin', 'admin', 'teacher', 'staff') then return new; end if;
  select x.* into e from public.online_exams x join public.students k on k.id = new.student_id
    where x.id = new.online_exam_id and x.active and x.section_id = k.section_id and not coalesce(x.released, false);
  if not found then
    raise exception 'This exam is not open.' using errcode = '23514';
  end if;
  opens := (e.date + e.from_time::time) at time zone 'Asia/Kolkata';
  closes := (e.date + e.to_time::time) at time zone 'Asia/Kolkata';
  if tg_op = 'INSERT' then
    if now() < opens or now() > closes then
      raise exception 'This exam is not open.' using errcode = '23514';
    end if;
    new.started_at := to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
    new.submitted_at := null;
    new.away := 0;
    return new;
  end if;
  if old.submitted_at is not null then
    raise exception 'The answers are already sent.' using errcode = '23514';
  end if;
  if (new.online_exam_id, new.student_id, new.started_at, new.active) is distinct from (old.online_exam_id, old.student_id, old.started_at, old.active) then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  if now() > least(old.started_at::timestamptz + make_interval(mins => e.minutes), closes) + interval '2 minutes' then
    raise exception 'The time is over.' using errcode = '23514';
  end if;
  new.away := greatest(coalesce(new.away, 0), coalesce(old.away, 0));
  if new.submitted_at is not null then
    new.submitted_at := to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
  end if;
  return new;`, 'e record; opens timestamptz; closes timestamptz;'),
  guard_bus: trigger('guard_bus', `  if auth.uid() is null or coalesce(app.my_role(), '') <> 'other' then return new; end if;
  if new.date is distinct from (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'Only today can be ticked.' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and (new.student_id, new.date, new.trip) is distinct from (old.student_id, old.date, old.trip) then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  return new;`),
  /* what a family asks: it starts waiting, holds only things that may be asked for, and says by name what is in it */
  guard_request: trigger('guard_request', `  if auth.uid() is null or coalesce(app.my_role(), '') in ('super_admin', 'admin') then return new; end if;
  if new.data is null or new.data = '{}'::jsonb then
    raise exception 'Nothing is asked.' using errcode = '23514';
  end if;
  if (new.kind = 'parent') <> (new.guardian_id is not null) and new.kind not in ('document', 'removedoc') then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  if (new.kind = 'selfstaff') <> (new.staff_id is not null) or (new.kind = 'selfstaff' and new.staff_id is distinct from app.my_staff_id()) then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  allowed := case new.kind
    when 'student' then case when app.my_role() = 'staff' then array[${S.DESK_ASKABLE.students.map(lit).join(', ')}] else array[${S.ASKABLE.students.map(lit).join(', ')}] end
    when 'parent' then array[${S.ASKABLE.guardians.map(lit).join(', ')}]
    when 'newparent' then array[${S.ASKABLE.guardians.concat('slot').map(lit).join(', ')}]
    when 'document' then array['kind', 'title', 'image']
    when 'removedoc' then array['kind', 'doc_id']
    when 'selfstaff' then array[${S.STAFF_ASKABLE.map(lit).join(', ')}]
  end;
  if allowed is null or exists (select 1 from jsonb_object_keys(new.data) as k where k <> all(allowed)) then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  new.status := 'pending'; new.reason := null; new.decided_by := null; new.old := null;
  if new.kind in ('document', 'removedoc') then
    new.fields := 'document:' || left(coalesce(new.data ->> 'kind', 'other'), 30);
    new.private := true;
  else
    select string_agg(k, ',' order by k collate "C") into names from jsonb_object_keys(new.data) as k where k <> 'slot';
    new.fields := concat_ws(',', case when new.data ? 'slot' then 'slot:' || left(new.data ->> 'slot', 10) end, names);
    new.private := exists (select 1 from jsonb_object_keys(new.data) as k where k = any(case new.kind when 'student'
      then array[${S.E.students.fields.filter(f => f.pii).map(f => lit(f.n)).join(', ')}]
      when 'selfstaff' then array[${S.E.staff.fields.filter(f => f.pii).map(f => lit(f.n)).join(', ')}]
      else array[${S.E.guardians.fields.filter(f => f.pii).map(f => lit(f.n)).join(', ')}] end));
  end if;
  if (select count(*) from public.requests x where x.by_user = auth.uid()::text and x.status = 'pending') >= (case when app.my_role() = 'staff' then 500 else 30 end) then
    raise exception 'Too many waiting requests.' using errcode = '23514';
  end if;
  return new;`, 'allowed text[]; names text;'),
  /* a complaint: only the admin gives it to somebody; whoever has it may change only its state and reply */
  guard_complaint: trigger('guard_complaint', `  if auth.uid() is null or coalesce(app.my_role(), '') in ('super_admin', 'admin') then return new; end if;
  if tg_op = 'INSERT' then
    new.status := 'open'; new.reply := null; new.assigned_to := null;
    return new;
  end if;
  if not coalesce(old.assigned_to = app.my_staff_id(), false) and not app.complaint_incharge() then
    raise exception 'Only the person it is given to answers a complaint.' using errcode = '42501';
  end if;
  if (to_jsonb(new) - 'status' - 'reply' - 'by_user') is distinct from (to_jsonb(old) - 'status' - 'reply' - 'by_user') then
    raise exception 'Only the state and the reply can be changed here.' using errcode = '42501';
  end if;
  return new;`),
  /* money that is not cash waits for someone who may confirm it; others may not answer it */
  guard_payment: trigger('guard_payment', `  if auth.uid() is null then return new; end if;
  may := coalesce(r in ('super_admin', 'admin'), false)
    or (r = 'staff' and exists (select 1 from public.profiles p where p.id = auth.uid() and p.confirm_pay));
  if tg_op = 'INSERT' then
    if coalesce(new.mode, 'cash') = 'cash' then new.status := 'confirmed';
    elsif not may then new.status := 'pending'; new.decided_by := null;
    end if;
    if coalesce(r, '') not in ('super_admin', 'admin') and coalesce(new.mode, 'cash') <> 'cash' and coalesce(trim(new.txn_id), '') = '' then
      raise exception 'Write the transaction number.' using errcode = '23514';
    end if;
    return new;
  end if;
  if coalesce(r, '') in ('super_admin', 'admin') then return new; end if;
  if not may or old.status is distinct from 'pending'
     or (to_jsonb(new) - 'status' - 'decided_by' - 'reject_reason' - 'by_user') is distinct from (to_jsonb(old) - 'status' - 'decided_by' - 'reject_reason' - 'by_user') then
    raise exception 'Only a waiting payment can be answered, by someone allowed to.' using errcode = '42501';
  end if;
  return new;`, 'r text := app.my_role(); may boolean;'),
  /* a pickup person a family adds waits for the admin; only an admin switches a card on */
  guard_pickup: trigger('guard_pickup', `  if auth.uid() is null or coalesce(app.my_role(), '') in ('super_admin', 'admin', 'staff') then return new; end if;
  new.status := 'pending';
  return new;`, null, false),
  /* a concession or a refund typed by the office waits for the admin */
  guard_money_request: trigger('guard_money_request', `  if auth.uid() is not null and coalesce(app.my_role(), '') not in ('super_admin', 'admin') then
    new.status := 'pending'; new.decided_by := null;
  end if;
  return new;`, null, false),
  guard_profile: trigger('guard_profile', `  if auth.uid() is null then return new; end if; -- SQL editor and server function
  if old.id = auth.uid() and not new.must_change and (to_jsonb(new) - 'must_change') = (to_jsonb(old) - 'must_change') then return new; end if;
  if new.id <> old.id or coalesce(r, '') not in ('super_admin', 'admin') then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  if (old.role = 'super_admin' or new.role = 'super_admin') and r <> 'super_admin' then
    raise exception 'Only the owner can change an owner login.' using errcode = '42501';
  end if;
  if old.id = auth.uid() and (new.role, new.status, new.active) is distinct from (old.role, old.status, old.active) then
    raise exception 'You cannot change your own access.' using errcode = '42501';
  end if;
  if new.school_id is distinct from old.school_id and r <> 'super_admin' then
    raise exception 'Only the owner can move a login to another school.' using errcode = '42501';
  end if;
  return new;`, 'r text := app.my_role();'),
  new_profile: trigger('new_profile', `  base := left(regexp_replace(split_part(coalesce(new.email, ''), '@', 1), '[^A-Za-z0-9_.]', '', 'g'), 16);
  if char_length(base) < 4 then base := base || 'user'; end if;
  uname := base;
  while exists (select 1 from public.profiles p where lower(p.username) = lower(uname)) loop
    n := n + 1;
    uname := base || n::text;
  end loop;
  phone := new.raw_user_meta_data ->> 'mobile';
  if phone is null or phone !~ ${lit(S.PATTERN.mobile)} then phone := null; end if;
  wanted := new.raw_user_meta_data ->> 'wanted';
  if wanted is null or wanted not in ('parent', 'student', 'teacher', 'staff') then wanted := 'parent'; end if;
  who := left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), uname), 60);
  -- the school they named by its code, or the only one there is; otherwise the owner chooses
  select s.id into school from public.school s where s.active and lower(s.code) = lower(trim(coalesce(new.raw_user_meta_data ->> 'school', '')));
  if school is null and (select count(*) from public.school s where s.active) = 1 then
    select s.id into school from public.school s where s.active;
  end if;
  insert into public.profiles (id, username, name, role, mobile, email, status, school_id)
  values (new.id, uname, who, wanted, phone, new.email, 'pending', school)
  on conflict (id) do nothing;
  return new;`, 'base text; uname text; n int := 0; phone text; wanted text; who text; school text;'),
  write_log: trigger('write_log', `  if auth.uid() is null then return null; end if; -- the server function writes its own entries
  if coalesce(current_setting('app.renumber', true), '') = 'on' then return null; end if; -- and so does set_numbers
  select p.username into who from public.profiles p where p.id = auth.uid();
  if tg_op = 'DELETE' then j := to_jsonb(old); else j := to_jsonb(new); end if;
  if tg_op = 'UPDATE' then
    was := to_jsonb(old);
    -- what was changed, from what to what; private details and pictures are only named, never copied
    select jsonb_object_agg(k, case when k = any(array[${PRIVATE_KEYS()}]) then 'true'::jsonb else jsonb_build_array(was -> k, j -> k) end)
      into diff from jsonb_object_keys(j) as k
      where (j -> k) is distinct from (was -> k) and k not in ('id', 'by_user', 'created_at', 'school_id');
    if diff is null then return null; end if;
  end if;
  insert into public.audit_log (by_user, action, entity, record_id, school_id, changes)
  values (coalesce(who, ''), case tg_op when 'INSERT' then 'create' when 'UPDATE' then 'update' else 'delete' end,
          case tg_table_name when 'profiles' then 'users' else tg_table_name end, j ->> 'id',
          case tg_table_name when 'school' then j ->> 'id' else j ->> 'school_id' end, diff);
  return null;`, 'who text; j jsonb; was jsonb; diff jsonb;'),

  keep_school: trigger('keep_school', `  if auth.uid() is not null and old.school_id is not null and new.school_id is distinct from old.school_id then
    raise exception 'A record cannot move to another school.' using errcode = '42501';
  end if;
  return new;`, null, false),
  /* marks and the date sheet belong to a school year; marks also remember the class */
  fill_session: trigger('fill_session', `  if new.session_id is null then
    if tg_table_name in ('fee_structure', 'concessions') then
      select s.id into new.session_id from public.sessions s where s.school_id = new.school_id
        order by s.is_current desc, (coalesce(new.created_at, now())::date between s.start_date and s.end_date) desc, s.start_date desc limit 1;
    else
      if tg_table_name = 'marks' then day := coalesce(new.created_at, now())::date; else day := new.date; end if;
      select s.id into new.session_id from public.sessions s where s.school_id = new.school_id
        order by (day between s.start_date and s.end_date) desc, s.is_current desc, s.start_date desc limit 1;
    end if;
  end if;
  if tg_table_name = 'marks' then
    if new.section_id is null then
      select st.section_id into new.section_id from public.students st where st.id = new.student_id;
    end if;
  end if;
  return new;`, 'day date;'),
  school_code: trigger('school_code', `  if coalesce(trim(new.code), '') = '' then new.code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)); end if;
  return new;`, null, false),
  guard_school: trigger('guard_school', `  if auth.uid() is not null and new.active is distinct from old.active and not app.is_owner() then
    raise exception 'Only the owner can switch a school on or off.' using errcode = '42501';
  end if;
  return new;`)
};
const LOCK_FUNCTIONS = `revoke all on all functions in schema app from public;
grant execute on all functions in schema app to authenticated, service_role;`;
const NEW_PROFILE_TRIGGER = `drop trigger if exists erp_new_profile on auth.users;
create trigger erp_new_profile after insert on auth.users for each row execute function app.new_profile();`;

/* ---------- row rules ---------- */
const me = '(select auth.uid())::text';
const role = '(select app.my_role())';
const own = {
  self_staff: '"id" = (select app.my_staff_id())',
  guardian: '"id" = (select app.my_guardian_id())',
  self_student: '"id" in (select app.my_students())',
  student_id: '"student_id" in (select app.my_students())',
  section_id: '"section_id" in (select app.my_sections())',
  class_id: '"class_id" in (select app.my_classes())',
  staff_id: '"staff_id" = (select app.my_staff_id())',
  by_user: `"by_user" = ${me}`,
  route_vehicle: '"id" in (select app.my_vehicles())',
  own_route: '"id" in (select app.my_routes())',
  wish: '"student_id" in (select app.my_students()) or "staff_id" = (select app.my_staff_id())',
  /* a class note for the whole class, or one written for one child */
  diary: '("student_id" is null and "section_id" in (select app.my_sections())) or "student_id" in (select app.my_students())',
  early: `"by_user" = ${me} or "student_id" in (select app.my_students())`,
  slip: '"class_id" is null or "class_id" in (select app.my_classes())',
  bus: '"student_id" in (select app.my_students()) or "student_id" in (select app.bus_students())',
  leave: `"by_user" = ${me} or "student_id" in (select app.my_students()) or "staff_id" = (select app.my_staff_id()) or "student_id" in (select app.class_students())`,
  paper: `"student_id" in (select app.my_students()) or "guardian_id" = (select app.my_guardian_id()) or "staff_id" = (select app.my_staff_id())`,
  complaint: `"by_user" = ${me} or "assigned_to" = (select app.my_staff_id()) or (select app.complaint_incharge())`
};
const AUDIENCE = { parent: ['all', 'parents'], student: ['all', 'students'], other: ['all', 'staff'] };
const roles = S.OPT.role;

/* rule for one action: the roles with full rights, plus the roles limited to their own rows */
function rule(t, action, ownRule) {
  const full = ['super_admin'], limited = [], asked = [];
  for (const r of roles) {
    if (r === 'super_admin' || !S.can(r, t, action)) continue;
    if (action === 'r' && S.viaView(r, t)) continue; /* reads through a view instead (see VIEWS) */
    if (action === 'r' && S.asks(r, t)) asked.push(r); /* only when an admin has allowed that login */
    else (S.ownOnly(r, t) ? limited : full).push(r);
  }
  const parts = [`${role} in (${full.map(lit).join(', ')})`];
  if (asked.length) parts.push(`(${role} in (${asked.map(lit).join(', ')}) and (select app.sees_private()))`);
  if (limited.length && ownRule) parts.push(`(${role} in (${limited.map(lit).join(', ')}) and (${ownRule}))`);
  else if (limited.length) parts.push(`${role} in (${limited.map(lit).join(', ')})`);
  return parts.join('\n    or ');
}
const policySql = (t, name, cmd, using, check, restrictive) =>
  `drop policy if exists ${q(name)} on public.${q(t)};\ncreate policy ${q(name)} on public.${q(t)} ${restrictive ? 'as restrictive ' : ''}for ${cmd} to authenticated` +
  (using ? `\n  using (${using})` : '') + (check ? `\n  with check (${check})` : '') + ';';

/* what a family asks to have changed: an admin sees all of it, a class teacher that of the class (private
   details only with permission), a family its own; only the database's own function answers it */
function requestRules() {
  const boss = `${role} in ('super_admin', 'admin')`;
  const mine = `"by_user" = ${me} and ${role} is not null`;
  return [
    policySql('requests', 'read', 'select', `${boss}\n    or (${role} = 'teacher' and "student_id" in (select app.class_students()) and (not coalesce("private", false) or (select app.sees_private())))\n    or (${mine})`),
    policySql('requests', 'add', 'insert', null, `${boss}\n    or (${role} = 'staff' and "by_user" = ${me} and "status" = 'pending')\n    or ("kind" = 'selfstaff' and "staff_id" = (select app.my_staff_id()) and "by_user" = ${me} and "status" = 'pending')\n    or (${role} in ('parent', 'student') and "by_user" = ${me} and "status" = 'pending' and "student_id" in (select app.my_students())\n      and ("guardian_id" is null or (${role} = 'parent' and "guardian_id" = (select app.my_guardian_id())) or (${role} = 'student' and "guardian_id" in (select app.my_guardians()))))`),
    policySql('requests', 'change', 'update', boss, boss),
    policySql('requests', 'remove', 'delete', `${boss}\n    or (${mine} and "status" = 'pending')`)
  ].join('\n');
}

/* certificates: the office writes a child's, an admin anyone's; a family and each member of staff may
   ask for their own, and see what is theirs */
/* A file goes with a record: e-book pages are for the whole school; a child's own work is for that family and
   the teaching side; a file on a notice, a teacher's homework, a leave or a complaint is seen by whoever may see
   that record (its own rules answer that). The path must sit in the school's own folder, so that no row can
   point at another school's file. */
function fileRules() {
  const boss = `${role} in ('super_admin', 'admin')`;
  const staff = `${role} in ('super_admin', 'admin', 'staff', 'teacher')`;
  const ownKid = `(${role} in ('parent', 'student') and "student_id" in (select app.my_students()))`;
  /* (the school column is added further down; a record's school is the signed-in person's own, but for the owner) */
  const inPlace = `split_part("path", '/', 2) = "area" and ((select app.is_owner()) or split_part("path", '/', 1) = (select app.my_school()))`;
  /* answer papers and vivas: a teacher handles only the children they teach in that subject (ref_id: year.exam.subject) */
  const theirs = `("area" <> 'answer' or ${role} <> 'teacher' or app.teaches("student_id", split_part("ref_id", '.', 3)))`;
  /* ... and a family sees one once that result is in */
  const marked = `exists (select 1 from public.marks m where m.student_id = files.student_id and m.session_id = split_part(files.ref_id, '.', 1)
      and m.exam_type_id = split_part(files.ref_id, '.', 2) and m.subject_id = split_part(files.ref_id, '.', 3))`;
  const seen = (area, table) => `("area" = '${area}' and exists (select 1 from public.${table} x where x.id = "ref_id"))`;
  return [
    policySql('files', 'read', 'select', [`("by_user" = ${me} and ${role} is not null)`, boss, `("area" = 'ebook' and ${role} is not null)`,
      `("area" = 'homework' and (${staff} or ${ownKid}))`,
      `("area" = 'answer' and (${staff} or (${ownKid} and ${marked})))`,
      `("area" = 'homework' and "student_id" is null and exists (select 1 from public.homework x where x.id = "ref_id"))`,
      `("area" = 'exam' and (${role} in ('super_admin', 'admin', 'teacher') or ${ownKid}))`,
      seen('notice', 'notices'), seen('leave', 'leaves'), seen('complaint', 'complaints'), seen('gallery', 'events'), seen('expense', 'expenses'), seen('lesson', 'online_classes')].join('\n    or ')),
    policySql('files', 'add', 'insert', null, `${inPlace}\n    and (("area" = 'ebook' and ${staff})\n    or ("area" = 'homework' and (${staff} or (${ownKid} and exists (select 1 from public.homework x where x.id = "ref_id"))))\n    or ("area" = 'answer' and ${role} in ('super_admin', 'admin', 'teacher') and ${theirs})\n    or ("area" = 'exam' and (${boss} or (${ownKid} and app.attempt_open(split_part("ref_id", '.', 1)))))\n    or ("area" = 'notice' and ${staff} and exists (select 1 from public.notices x where x.id = "ref_id"))\n    or (${seen('leave', 'leaves')})\n    or (${seen('complaint', 'complaints')})\n    or ("area" = 'gallery' and ${staff} and exists (select 1 from public.events x where x.id = "ref_id"))\n    or ("area" = 'expense' and ${role} in ('super_admin', 'admin', 'staff') and exists (select 1 from public.expenses x where x.id = "ref_id"))\n    or ("area" = 'lesson' and ${role} in ('super_admin', 'admin', 'teacher') and exists (select 1 from public.online_classes x where x.id = "ref_id")))`),
    policySql('files', 'change', 'update', `${staff} and ${theirs}`, `${staff} and ${inPlace} and ${theirs}`),
    policySql('files', 'remove', 'delete', `("area" in ('ebook', 'notice') and ${staff})\n    or ("area" = 'gallery' and ${staff} and "by_user" = ${me})\n    or ${boss}\n    or (${role} = 'teacher' and "area" not in ('expense', 'exam') and ${theirs})\n    or ("area" = 'exam' and "by_user" = ${me} and app.attempt_open(split_part("ref_id", '.', 1)))\n    or ("area" in ('leave', 'complaint', 'expense') and "by_user" = ${me})`)
  ].join('\n');
}

/* The files themselves are in private storage. Who may open one is decided by the rules on public.files
   above: storage asks them each time a link is made. A plain database (tests) has no storage; then nothing. */
const FILE_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'video/*', 'audio/*', 'text/plain',
  'application/msword', 'application/vnd.ms-excel', 'application/vnd.ms-powerpoint',
  ...['wordprocessingml.document', 'spreadsheetml.sheet', 'presentationml.presentation'].map(x => 'application/vnd.openxmlformats-officedocument.' + x),
  ...['text', 'spreadsheet', 'presentation'].map(x => 'application/vnd.oasis.opendocument.' + x)];
const STORAGE = `-- files (e-books, work handed in): a private place of 50 MB a file, never programs
do $storage$
begin
  if to_regclass('storage.objects') is null or to_regclass('storage.buckets') is null then return; end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('erp-files', 'erp-files', false, 52428800, array[${FILE_TYPES.map(lit).join(', ')}])
    on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  drop policy if exists "erp_files_read" on storage.objects;
  create policy "erp_files_read" on storage.objects for select to authenticated using (bucket_id = 'erp-files' and (
    owner_id = (select auth.uid())::text
    or exists (select 1 from public.files f where f.path = objects.name)
    or ((select app.my_role()) in ('super_admin', 'admin', 'staff', 'teacher') and (storage.foldername(name))[2] not in ('leave', 'complaint', 'expense')
      and ((select app.is_owner()) or (storage.foldername(name))[1] = (select app.my_school())))));
  drop policy if exists "erp_files_add" on storage.objects;
  create policy "erp_files_add" on storage.objects for insert to authenticated with check (bucket_id = 'erp-files'
    and ((select app.is_owner()) or (storage.foldername(name))[1] = (select app.my_school()))
    and case (storage.foldername(name))[2]
      when 'ebook' then (select app.my_role()) in ('super_admin', 'admin', 'staff', 'teacher')
      when 'homework' then (select app.my_role()) is not null
      when 'leave' then (select app.my_role()) is not null
      when 'complaint' then (select app.my_role()) is not null
      when 'notice' then (select app.my_role()) in ('super_admin', 'admin', 'staff', 'teacher')
      when 'answer' then (select app.my_role()) in ('super_admin', 'admin', 'teacher')
      when 'exam' then (select app.my_role()) in ('super_admin', 'admin') or app.attempt_open(split_part((storage.foldername(name))[3], '.', 1))
      when 'gallery' then (select app.my_role()) in ('super_admin', 'admin', 'staff', 'teacher')
      when 'expense' then (select app.my_role()) in ('super_admin', 'admin', 'staff')
      when 'lesson' then (select app.my_role()) in ('super_admin', 'admin', 'teacher')
      else false end);
  drop policy if exists "erp_files_remove" on storage.objects;
  create policy "erp_files_remove" on storage.objects for delete to authenticated using (bucket_id = 'erp-files'
    and ((select app.is_owner()) or (storage.foldername(name))[1] = (select app.my_school()))
    and ((owner_id = (select auth.uid())::text and ((storage.foldername(name))[2] <> 'exam' or app.attempt_open(split_part((storage.foldername(name))[3], '.', 1))))
      or (select app.my_role()) in ('super_admin', 'admin')
      or ((select app.my_role()) in ('staff', 'teacher') and (storage.foldername(name))[2] not in ('expense', 'answer', 'exam'))
      or ((select app.my_role()) = 'teacher' and (storage.foldername(name))[2] = 'answer'
        and exists (select 1 from public.files f where f.path = objects.name and app.teaches(f.student_id, split_part(f.ref_id, '.', 3))))));
end $storage$;`;

function certificateRules() {
  const boss = `${role} in ('super_admin', 'admin')`;
  const office = `(${role} = 'staff' and "staff_id" is null)`;
  const ownKid = `(${role} in ('parent', 'student') and "student_id" in (select app.my_students()))`;
  const ownStaff = `(${role} is not null and "staff_id" = (select app.my_staff_id()))`;
  return [
    policySql('certificates', 'read', 'select', `${boss}\n    or ${office}\n    or ${ownKid}\n    or ${ownStaff}\n    or ("by_user" = ${me} and ${role} is not null)`),
    policySql('certificates', 'add', 'insert', null, `${boss}\n    or ${office}\n    or ("status" = 'requested' and "number" is null and "by_user" = ${me} and (${ownKid} or ${ownStaff}))`),
    policySql('certificates', 'change', 'update', `${boss}\n    or ${office}`, `${boss}\n    or ${office}`),
    `drop policy if exists "remove" on public."certificates";`
  ].join('\n');
}

/* the hostel: the admin and the office see it all, a warden the children of their own hostel,
   a family its own child; the mess menu is for the whole school, written by whoever runs the hostel */
function hostelRules(t) {
  const boss = `${role} in ('super_admin', 'admin')`;
  const warden = `(${role} is not null and "student_id" in (select app.my_hostel_students()))`;
  const ownKid = `(${role} in ('parent', 'student') and "student_id" in (select app.my_students()))`;
  const parent = `(${role} = 'parent' and "student_id" in (select app.my_students()))`;
  const today = "(now() at time zone 'Asia/Kolkata')::date";
  if (t === 'gate_passes') {
    const change = `${boss}\n    or ${warden}\n    or ${parent}`;
    return [
      policySql(t, 'read', 'select', `${boss}\n    or ${role} = 'staff'\n    or ${warden}\n    or ${ownKid}\n    or ("by_user" = ${me} and ${role} is not null)`),
      policySql(t, 'add', 'insert', null, `${boss}\n    or ("by_user" = ${me} and (${role} = 'staff' or ${warden} or ${parent}))`),
      policySql(t, 'change', 'update', change, change),
      policySql(t, 'remove', 'delete', boss)
    ].join('\n');
  }
  if (t === 'hostel_attendance') {
    const mark = `${boss}\n    or (${warden} and "date" between ${today} - 7 and ${today})`;
    return [
      policySql(t, 'read', 'select', `${boss}\n    or ${role} = 'staff'\n    or ${warden}\n    or ${ownKid}`),
      policySql(t, 'add', 'insert', null, mark),
      policySql(t, 'change', 'update', mark, mark),
      policySql(t, 'remove', 'delete', boss)
    ].join('\n');
  }
  const runs = `${boss}\n    or ${role} = 'staff'\n    or (${role} is not null and (select app.is_warden()))`;
  return [
    policySql(t, 'read', 'select', `${role} is not null`),
    policySql(t, 'add', 'insert', null, runs),
    policySql(t, 'change', 'update', runs, runs),
    policySql(t, 'remove', 'delete', runs)
  ].join('\n');
}

function rowRules(t) {
  const def = S.E[t];
  if (['gate_passes', 'hostel_attendance', 'mess_menu'].includes(t)) return hostelRules(t);
  if (t === 'requests') return requestRules();
  if (t === 'certificates') return certificateRules();
  if (t === 'files') return fileRules();
  const list = [];
  let read = rule(t, 'r', own[def.own]);
  if (t === 'events') {
    /* a family sees what is for everyone, for their side, or for a class of theirs; nothing meant for staff only */
    const full = ['super_admin', 'admin', 'staff', 'teacher'];
    const mineClass = `"audience" = 'classes' and exists (select 1 from app.my_classes() as c(id) where c.id = any(string_to_array(coalesce("class_ids", ''), ',')))`;
    read = `${role} in (${full.map(lit).join(', ')})\n    or (${role} in ('parent', 'student') and ("audience" is null or "audience" in ('all', ${role} || 's') or (${mineClass})))` +
      `\n    or (${role} = 'other' and ("audience" is null or "audience" in ('all', 'staff')))`;
  } else if (def.own === 'audience') {
    const full = ['super_admin'].concat(roles.filter(r => r !== 'super_admin' && S.can(r, t, 'r') && !AUDIENCE[r]));
    const classed = def.fields.some(f => f.n === 'class_id');
    read = `${role} in (${full.map(lit).join(', ')})` + Object.entries(AUDIENCE).map(([r, a]) => `\n    or (${role} = ${lit(r)} and "audience" in (${a.map(lit).join(', ')})` +
      (classed && (r === 'parent' || r === 'student') ? ' and ("class_id" is null or "class_id" in (select app.my_classes()))' : '') + ')').join('');
  }
  /* scanned papers: a family sees its own (a child also their parents'), each member of staff their own,
     and with the admin's permission the office sees all and a teacher those of children and parents */
  if (t === 'documents') {
    read = [`${role} in ('super_admin', 'admin')`, `(${role} = 'staff' and (select app.sees_private()))`,
      `(${role} = 'teacher' and (select app.sees_private()) and "staff_id" is null)`,
      `(${role} is not null and "staff_id" = (select app.my_staff_id()))`,
      `(${role} = 'parent' and ("student_id" in (select app.my_students()) or "guardian_id" = (select app.my_guardian_id())))`,
      `(${role} = 'student' and ("student_id" in (select app.my_students()) or "guardian_id" in (select app.my_guardians())))`].join('\n    or ');
  }
  /* an online paper: a child sees the questions only while it is open, the answers and marks only after */
  if (t === 'exam_sheets' || t === 'exam_keys' || t === 'exam_checks') {
    const ownExam = t === 'exam_sheets' ? 'app.exam_visible("online_exam_id")'
      : t === 'exam_keys' ? 'app.exam_answers_shown("online_exam_id")'
        : '"student_id" in (select app.my_students()) and app.exam_released("attempt_id")';
    read = `${role} in ('super_admin', 'admin', 'teacher')\n    or (${role} in ('parent', 'student') and ${ownExam})`;
  }
  /* a person always sees what they themselves added (the app reads a new row back);
     not through this door for those who read a view, or private columns would slip out */
  const viewers = roles.filter(r => S.viaView(r, t));
  list.push(policySql(t, 'read', 'select', `${read}\n    or ("by_user" = ${me} and ${viewers.length ? `${role} not in (${viewers.map(lit).join(', ')})` : `${role} is not null`})`));

  /* adding: someone limited to their own rows may only file things about themselves */
  const mineOnly = [`"by_user" = ${me}`];
  /* a class teacher may also file a leave for a child of that class */
  if (t === 'complaints') mineOnly.push(`(${role} in ('teacher', 'staff') or "student_id" is null or "student_id" in (select app.my_students()))`);
  /* the one who ticks the bus is no child's own family: the child must ride that bus */
  else if (t === 'bus_ticks') mineOnly.push('"student_id" in (select app.bus_students())');
  else if (def.fields.some(f => f.n === 'student_id')) mineOnly.push(t === 'leaves'
    ? '("student_id" is null or "student_id" in (select app.my_students()) or "student_id" in (select app.class_students()))'
    : '("student_id" is null or "student_id" in (select app.my_students()))');
  if (def.fields.some(f => f.n === 'staff_id')) mineOnly.push('("staff_id" is null or "staff_id" = (select app.my_staff_id()))');
  if (roles.some(r => r !== 'super_admin' && S.can(r, t, 'c'))) list.push(policySql(t, 'add', 'insert', null, rule(t, 'c', mineOnly.join(' and '))));
  else list.push(policySql(t, 'add', 'insert', null, `${role} = 'super_admin'`));

  const upd = rule(t, 'u', own[def.own]);
  list.push(policySql(t, 'change', 'update', upd, upd));

  if (!def.keep) {
    let del = rule(t, 'd', own[def.own]);
    if (t === 'leaves') del += `\n    or ("by_user" = ${me} and "status" = 'pending' and ${role} is not null)`;
    /* what a family has asked can be taken back while nobody has answered it */
    if (t === 'early_pickups') del = `${role} in ('super_admin', 'admin')\n    or ("by_user" = ${me} and "status" = 'pending' and ${role} is not null)`;
    list.push(policySql(t, 'remove', 'delete', del));
  } else list.push(`drop policy if exists "remove" on public.${q(t)};`);

  /* some roles may only change what they wrote themselves */
  if (def.mineToEdit) {
    const mine = `${role} not in (${def.mineToEdit.map(lit).join(', ')}) or "by_user" = ${me}`;
    list.push(policySql(t, 'own_change', 'update', mine, mine, true));
    list.push(policySql(t, 'own_remove', 'delete', mine, null, true));
  }
  /* a teacher writes only for their own classes; attendance only for the class they are class teacher of */
  const today = "(now() at time zone 'Asia/Kolkata')::date";
  if (def.teaches) {
    const attendance = def.teaches === 'attendance';
    const cond = def.teaches === 'marks' ? 'app.teaches("student_id", "subject_id")' : attendance ? '"student_id" in (select app.class_students())' : 'app.teaches("student_id", null)';
    /* attendance: the last week; an approved leave may be marked further ahead */
    const days = `"date" between ${today} - 7 and ${today}`;
    const check = `${role} <> 'teacher' or (${cond}${attendance ? ` and (${days} or ("status" = 'L' and app.on_leave("student_id", "date")))` : ''})`;
    const before = attendance ? `${role} <> 'teacher' or (${cond} and (${days} or app.on_leave("student_id", "date")))` : check;
    list.push(policySql(t, 'teach_add', 'insert', null, check, true));
    list.push(policySql(t, 'teach_change', 'update', before, check, true));
  }
  if (t === 'exam_attempts' || t === 'exam_checks') list.push(policySql(t, 'teach_remove', 'delete', `${role} <> 'teacher' or app.teaches("student_id", null)`, null, true));
  /* nobody marks attendance for a day that has not come; only a leave may be written ahead */
  if (t === 'student_attendance' || t === 'staff_attendance') {
    const notAhead = `"date" <= ${today} or "status" = 'L'`;
    list.push(policySql(t, 'past_add', 'insert', null, notAhead, true));
    list.push(policySql(t, 'past_change', 'update', 'true', notAhead, true));
  }
  return list.join('\n');
}

/* ---------- many schools ---------- */
const MINE = '(select app.is_owner()) or school_id = (select app.my_school())';
const manySchools = () => `-- Many schools in one database: every record belongs to one school, links never cross
-- schools, and names and numbers are unique inside a school.
do $many$
declare
  t text; f record; first_school text; has boolean;
  mine text := '${MINE}';
  tenant text[] := array[${TENANT.map(lit).join(', ')}];
begin
  foreach t in array tenant loop
    execute format('alter table public.%I add column if not exists school_id text references public.school(id) on delete restrict', t);
    execute format('select exists (select 1 from public.%I where school_id is null)', t) into has;
    if has then
      -- records from before there were many schools go to the first school
      select id into first_school from public.school order by created_at, id limit 1;
      if first_school is null then
        insert into public.school (id, name) values ('school', 'My School') returning id into first_school;
      end if;
      execute format('update public.%I set school_id = %L where school_id is null', t, first_school);
    end if;
    execute format('alter table public.%I alter column school_id set default app.my_school(), alter column school_id set not null', t);
    if not exists (select 1 from pg_constraint where conrelid = format('public.%I', t)::regclass and conname = t || '_school_id_id_key') then
      execute format('alter table public.%I add constraint %I unique (school_id, id)', t, t || '_school_id_id_key');
    end if;
    execute format('drop policy if exists "tenant" on public.%I', t);
    execute format('create policy "tenant" on public.%I as restrictive for all to authenticated using (%s) with check (%s)', t, mine, mine);
    execute format('drop trigger if exists erp_keep on public.%I', t);
    execute format('create trigger erp_keep before update on public.%I for each row execute function app.keep_school()', t);
  end loop;

  update public.school set code = upper(substr(md5(id || random()::text), 1, 6)) where code is null;
  -- fee rates and concessions made before years were kept apart count for every year there already is
  alter table public.fee_structure drop constraint if exists fee_structure_class_id_fee_head_id_key;
  insert into public.fee_structure (class_id, fee_head_id, amount, session_id, school_id, active, created_at)
    select old.class_id, old.fee_head_id, old.amount, s.id, old.school_id, old.active, old.created_at from public.fee_structure old
    join public.sessions s on s.school_id = old.school_id
    where old.session_id is null and s.id <> (select x.id from public.sessions x where x.school_id = old.school_id order by x.is_current desc, x.start_date desc limit 1);
  update public.fee_structure old set session_id = (select s.id from public.sessions s where s.school_id = old.school_id order by s.is_current desc, s.start_date desc limit 1)
    where old.session_id is null;
  insert into public.concessions (student_id, amount, reason, session_id, school_id, active, created_at)
    select old.student_id, old.amount, old.reason, s.id, old.school_id, old.active, old.created_at from public.concessions old
    join public.sessions s on s.school_id = old.school_id
    where old.session_id is null and s.id <> (select x.id from public.sessions x where x.school_id = old.school_id order by x.is_current desc, x.start_date desc limit 1);
  update public.concessions old set session_id = (select s.id from public.sessions s where s.school_id = old.school_id order by s.is_current desc, s.start_date desc limit 1)
    where old.session_id is null;
  -- an absent child has no score, and a graded-only subject has a grade instead
  alter table public.marks alter column score drop not null;
  alter table public.marks drop constraint if exists marks_score_or_absent;
  alter table public.marks add constraint marks_score_or_absent check (coalesce(absent, false) or score is not null or grade is not null);
  update public.marks m set session_id = (select s.id from public.sessions s where s.school_id = m.school_id
      order by (m.created_at::date between s.start_date and s.end_date) desc, s.is_current desc, s.start_date desc limit 1)
    where m.session_id is null;
  update public.marks m set section_id = (select st.section_id from public.students st where st.id = m.student_id) where m.section_id is null;
  update public.exam_schedule e set session_id = (select s.id from public.sessions s where s.school_id = e.school_id
      order by (e.date between s.start_date and s.end_date) desc, s.is_current desc, s.start_date desc limit 1)
    where e.session_id is null;
  if (select count(*) from public.school) = 1 then
    select id into first_school from public.school;
    update public.profiles p set school_id = first_school
      where p.school_id is null and (p.role <> 'super_admin' or coalesce(p.staff_id, p.student_id, p.guardian_id) is not null);
    update public.audit_log set school_id = first_school where school_id is null;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.profiles'::regclass and conname = 'profiles_links_need_school') then
    alter table public.profiles add constraint profiles_links_need_school check (school_id is not null or coalesce(staff_id, student_id, guardian_id) is null);
  end if;
  -- every screen counts by the running year, so it can never be switched off
  if not exists (select 1 from pg_constraint where conrelid = 'public.sessions'::regclass and conname = 'sessions_current_is_open') then
    update public.sessions set active = true where is_current and not active;
    alter table public.sessions add constraint sessions_current_is_open check (active or not coalesce(is_current, false));
  end if;

  for f in select * from (values ${LINKS.map(([t, c, r, d]) => `(${lit(t)},${lit(c)},${lit(r)},${lit(d)})`).join(',')}) v(t, c, r, d) loop
    execute format('alter table public.%I drop constraint if exists %I', f.t, f.t || '_' || f.c || '_fkey');
    if not exists (select 1 from pg_constraint where conrelid = format('public.%I', f.t)::regclass and conname = f.t || '_' || f.c || '_school_fkey') then
      execute format('alter table public.%I add constraint %I foreign key (school_id, %I) references public.%I (school_id, id) on delete %s', f.t, f.t || '_' || f.c || '_school_fkey', f.c, f.r, f.d);
    end if;
    execute format('drop index if exists public.%I', f.t || '_' || f.c || '_idx');
    execute format('create index if not exists %I on public.%I (%I, school_id)', f.t || '_' || f.c || '_sidx', f.t, f.c);
  end loop;
  for f in select * from (values ${UNIQUE.map(([t, c, low]) => `(${lit(t)},${lit(c)},${low})`).join(',')}) v(t, c, low) loop
    execute format('drop index if exists public.%I', f.t || '_' || f.c || '_key');
    execute format('create unique index if not exists %I on public.%I (school_id, %s)', f.t || '_' || f.c || '_school_key', f.t,
      case when f.low then format('lower(%I)', f.c) else format('%I', f.c) end);
  end loop;
  -- father and mother may share one phone, so a parent's number is unique only with the relation
  drop index if exists public.guardians_mobile_key;
  drop index if exists public.guardians_mobile_school_key;
${PER_SCHOOL.map(([t, g]) => `  create unique index if not exists "${t}_${g.join('_')}_school_key" on public.${q(t)} (school_id, ${g.map(q).join(', ')});`).join('\n')}
${YEARLY.map(([t, g]) => `  alter table public.${t} drop constraint if exists ${keyName(t, g.filter(x => x !== 'session_id'))};
  if not exists (select 1 from pg_constraint where conrelid = 'public.${t}'::regclass and conname = '${keyName(t, g)}') then
    alter table public.${t} add constraint ${keyName(t, g)} ${uniqueRule(g)};
  end if;`).join('\n')}
end $many$;

${policySql('school', 'tenant', 'all', '(select app.is_owner()) or "id" = (select app.my_school())', '(select app.is_owner()) or "id" = (select app.my_school())', true)}
${policySql('profiles', 'tenant', 'all', `"id" = (select auth.uid()) or ${MINE}`, MINE, true)}
${policySql('audit_log', 'tenant', 'select', MINE, null, true)}

drop trigger if exists erp_code on public."school";
create trigger erp_code before insert or update on public."school" for each row execute function app.school_code();
drop trigger if exists erp_guard on public."school";
create trigger erp_guard before update on public."school" for each row execute function app.guard_school();
${['marks', 'exam_schedule', 'fee_structure', 'concessions'].map(t => `drop trigger if exists erp_fill on public.${q(t)};
create trigger erp_fill before insert or update on public.${q(t)} for each row execute function app.fill_session();`).join('\n')}
`;

/* ---------- what is shown without the row rules ---------- */
/* a column of a view: private details only when allowed, last year's dues not for teachers */
const viewColumn = f => (f.pii ? `case when (select app.sees_private()) then ${q(f.n)} end as ${q(f.n)}`
  : f.office ? `case when ${role} <> 'teacher' then ${q(f.n)} end as ${q(f.n)}` : q(f.n));
const basicView = (t, who) => {
  const cols = [q('id')].concat(S.E[t].fields.map(viewColumn), ['active', 'created_at', 'by_user', 'school_id'].map(q));
  const name = S.E[t].view;
  return `drop view if exists public.${q(name)};
create view public.${q(name)} as
  select ${cols.join(',\n    ')}
  from public.${q(t)}
  where school_id = (select app.my_school()) and (${who});`;
};
const BASIC = `-- teachers and office staff read children and parents here: address, Aadhaar and category come
-- only when an admin has allowed that login; a child sees their own parent without them
${basicView('students', `${role} in ('teacher', 'staff')`)}
${basicView('guardians', `${role} in ('teacher', 'staff') or (${role} = 'student' and "id" in (select app.my_guardians()))`)}`;

/* The office clerk cannot read those two tables directly, so changing and removing go through here.
   Private columns are taken only from someone who may see them. The day a record was switched off
   is not taken from the office at all: the database writes it, so it cannot be set back. */
const columnsOf = (t, hidden) => S.E[t].fields.filter(f => !!f.pii === hidden && f.n !== 'disabled_on').map(f => f.n).concat(hidden ? [] : ['active']);
const keysCase = hidden => `case p_table ${['students', 'guardians'].map(t => `when '${t}' then array[${columnsOf(t, hidden).map(lit).join(', ')}]`).join(' ')} end`;
const DESK = `create or replace function public.desk_save(p_table text, p_id text, p_patch jsonb) returns integer language plpgsql security definer set search_path = '' as $$
declare keys text[]; cols text; n integer := 0;
begin
  keys := ${keysCase(false)};
  if coalesce(app.my_role(), '') <> 'staff' or not app.in_admission_cell() or keys is null then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  if app.sees_private() then keys := keys || ${keysCase(true)}; end if;
  select string_agg(format('%I = r.%I', k, k), ', ') into cols from jsonb_object_keys(p_patch) as k where k = any(keys);
  if cols is not null then
    execute format('update public.%I t set %s from jsonb_populate_record(null::public.%I, $1) r where t.id = $2 and t.school_id = app.my_school()', p_table, cols, p_table)
      using p_patch, p_id;
    get diagnostics n = row_count;
  end if;
  return n;
end $$;
create or replace function public.desk_delete(p_table text, p_id text) returns integer language plpgsql security definer set search_path = '' as $$
declare n integer := 0;
begin
  if coalesce(app.my_role(), '') <> 'staff' or not app.in_admission_cell() or p_table not in ('students', 'guardians') then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  execute format('delete from public.%I where id = $1 and school_id = app.my_school()', p_table) using p_id;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.desk_save(text, text, jsonb) from public, anon;
grant execute on function public.desk_save(text, text, jsonb) to authenticated;
revoke all on function public.desk_delete(text, text) from public, anon;
grant execute on function public.desk_delete(text, text) to authenticated;`;

/* The office clerk reads no other staff records, but admission asks which member of staff is the parent:
   names to choose from, and for the one chosen what the form needs. No salary, address or identity numbers. */
const STAFF_CONTACTS = `create or replace function public.staff_contacts(p_id text default null) returns json language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(case when p_id is null
      then json_build_object('id', s.id, 'name', s.name, 'designation_id', s.designation_id, 'active', s.active)
      else json_build_object('id', s.id, 'name', s.name, 'mobile', s.mobile, 'email', s.email, 'qualification', s.qualification, 'designation_id', s.designation_id, 'photo', s.photo)
      end order by s.name), '[]'::json)
  from public.staff s
  where (select app.my_role()) in ('super_admin', 'admin', 'staff') and s.school_id = (select app.my_school()) and (p_id is null or s.id = p_id)
$$;
revoke all on function public.staff_contacts(text) from public, anon;
grant execute on function public.staff_contacts(text) to authenticated;`;

/* Yes or no to what a family asked. The answerer is checked here (an admin, or the class teacher of that
   child) and the change is made here, so that a teacher needs no right to write students or parents. */
const askable = t => `case when asker = 'staff' then array[${S.DESK_ASKABLE[t].map(lit).join(', ')}] else array[${S.ASKABLE[t].map(lit).join(', ')}] end`;
/* from what was asked, the columns that may be written; an emptied box becomes NULL */
const wanted = t => `select coalesce(jsonb_object_agg(key, case when value = '""'::jsonb then 'null'::jsonb else value end), '{}'::jsonb) into patch
        from jsonb_each(r.data) where key = any(${askable(t)});`;
const write = (t, row) => `select string_agg(format('%I = x.%I', k, k), ', '), coalesce(jsonb_object_agg(k, to_jsonb(${row}) -> k), '{}'::jsonb) into cols, was
        from jsonb_object_keys(patch) as k;
      if cols is not null then
        execute format('update public.${t} t set %s from jsonb_populate_record(null::public.${t}, $1) x where t.id = $2', cols) using patch, ${row}.id;
      end if;`;
const DECIDE = `create or replace function public.decide_request(p_id text, p_ok boolean, p_reason text default null) returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.requests; st public.students; p public.guardians;
  who text := app.my_role(); school text := app.my_school();
  patch jsonb; was jsonb; cols text; vals text; col text; gid text; asker text;
begin
  select * into r from public.requests where id = p_id and school_id = school for update;
  select role into asker from public.profiles where id::text = r.by_user;
  if r.kind = 'selfstaff' then
    if r.id is null or not coalesce(who in ('super_admin', 'admin'), false) then raise exception 'Not allowed.' using errcode = '42501'; end if;
    if r.status is distinct from 'pending' then raise exception 'Already decided.' using errcode = '42501'; end if;
    if coalesce(p_ok, false) then
      select coalesce(jsonb_object_agg(key, case when value = '""'::jsonb then 'null'::jsonb else value end), '{}'::jsonb) into patch
        from jsonb_each(r.data) where key = any(array[${S.STAFF_ASKABLE.map(lit).join(', ')}]);
      select string_agg(format('%I = x.%I', k, k), ', '), coalesce(jsonb_object_agg(k, to_jsonb(s) -> k), '{}'::jsonb) into cols, was
        from jsonb_object_keys(patch) as k, public.staff s where s.id = r.staff_id and s.school_id = school;
      if cols is not null then
        execute format('update public.staff t set %s from jsonb_populate_record(null::public.staff, $1) x where t.id = $2 and t.school_id = $3', cols) using patch, r.staff_id, school;
      end if;
    end if;
    update public.requests set status = case when coalesce(p_ok, false) then 'approved' else 'rejected' end, reason = nullif(left(trim(coalesce(p_reason, '')), 100), ''),
      decided_by = (select left(x.name, 60) from public.profiles x where x.id = auth.uid()), "old" = was where id = r.id;
    return;
  end if;
  if r.id is null or not coalesce(who in ('super_admin', 'admin') or (who = 'teacher' and r.student_id in (select app.class_students())
      and (not coalesce(r.private, false) or app.sees_private())), false) then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  if r.status is distinct from 'pending' then raise exception 'Already decided.' using errcode = '42501'; end if;
  if coalesce(p_ok, false) then
    select * into st from public.students where id = r.student_id and school_id = school for update;
    if r.guardian_id is not null and not coalesce(r.guardian_id in (st.guardian_id, st.father_id, st.mother_id, st.local_guardian_id), false) then
      raise exception 'Not allowed.' using errcode = '42501';
    end if;
    if r.kind = 'student' then
      ${wanted('students')}
      if patch ->> 'consent' = 'true' then
        patch := patch || jsonb_build_object('consent_date', (now() at time zone 'Asia/Kolkata')::date);
      end if;
      ${write('students', 'st')}
    elsif r.kind = 'parent' then
      select * into p from public.guardians where id = r.guardian_id and school_id = school for update;
      ${wanted('guardians')}
      ${write('guardians', 'p')}
    elsif r.kind = 'newparent' then
      col := case r.data ->> 'slot' when 'father' then 'father_id' when 'mother' then 'mother_id' when 'guardian' then 'local_guardian_id' end;
      if col is null then raise exception 'Not allowed.' using errcode = '42501'; end if;
      -- someone is in that place already (a child saved long ago has only a first contact)
      if (to_jsonb(st) ->> col) is not null or exists (select 1 from public.guardians x where x.id = st.guardian_id and x.relation = r.data ->> 'slot'
          and x.id is distinct from st.father_id and x.id is distinct from st.mother_id and x.id is distinct from st.local_guardian_id) then
        raise exception 'Already filled.' using errcode = '23514';
      end if;
      -- a brother or sister may have this person already
      select x.id into gid from public.guardians x where x.school_id = school and x.relation = r.data ->> 'slot' and x.mobile = r.data ->> 'mobile' limit 1;
      if gid is null then
        ${wanted('guardians')}
        select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) || jsonb_build_object('relation', r.data ->> 'slot') into patch from jsonb_each(patch) where value <> 'null'::jsonb;
        select string_agg(format('%I', k), ', '), string_agg(format('x.%I', k), ', ') into cols, vals from jsonb_object_keys(patch) as k;
        execute format('insert into public.guardians (school_id, %s) select $2, %s from jsonb_populate_record(null::public.guardians, $1) x returning id', cols, vals)
          into gid using patch, school;
      end if;
      execute format('update public.students set %I = $1, guardian_id = coalesce(guardian_id, $1) where id = $2', col) using gid, st.id;
    elsif r.kind = 'document' then
      insert into public.documents (school_id, student_id, guardian_id, kind, title, image)
        values (school, case when r.guardian_id is null then st.id end, r.guardian_id, coalesce(r.data ->> 'kind', 'other'), nullif(r.data ->> 'title', ''), r.data ->> 'image');
    elsif r.kind = 'removedoc' then
      delete from public.documents d where d.id = r.data ->> 'doc_id' and d.school_id = school
        and (d.student_id = st.id or d.guardian_id in (st.guardian_id, st.father_id, st.mother_id, st.local_guardian_id));
    end if;
  end if;
  update public.requests set status = case when coalesce(p_ok, false) then 'approved' else 'rejected' end, reason = nullif(left(trim(coalesce(p_reason, '')), 100), ''),
    decided_by = (select left(x.name, 60) from public.profiles x where x.id = auth.uid()), "old" = was where id = r.id;
end $$;
revoke all on function public.decide_request(text, boolean, text) from public, anon;
grant execute on function public.decide_request(text, boolean, text) to authenticated;`;

/* Yes or no to a child the office added outside the admission cell: an admin, or the class teacher of
   that section. No takes the child out again. */
const DECIDE_ADMISSION = `create or replace function public.decide_admission(p_id text, p_ok boolean) returns void language plpgsql security definer set search_path = '' as $$
declare st public.students; who text := app.my_role();
begin
  select * into st from public.students where id = p_id and school_id = app.my_school() and approval = 'pending' for update;
  if st.id is null or not coalesce(who in ('super_admin', 'admin') or (who = 'teacher' and exists (select 1 from public.sections c where c.id = st.section_id and c.teacher_id = app.my_staff_id())), false) then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  if coalesce(p_ok, false) then
    perform set_config('app.renumber', 'on', true);
    update public.students set approval = 'ok', active = true, disabled_on = null where id = st.id;
    perform set_config('app.renumber', '', true);
  else
    delete from public.documents where student_id = st.id;
    delete from public.students where id = st.id;
  end if;
end $$;
revoke all on function public.decide_admission(text, boolean) from public, anon;
grant execute on function public.decide_admission(text, boolean) to authenticated;`;

/* Admission, roll and board numbers of several children written together, so that two can change places.
   For an admin, or the class teacher of every one of those children. The old numbers are let go first,
   then the new ones written; a number used twice stops the whole lot. */
const SET_NUMBERS = `create or replace function public.set_numbers(p_rows jsonb) returns integer language plpgsql security definer set search_path = '' as $$
declare
  who text := app.my_role(); ids text[]; school text; was jsonb; me text; n integer := 0;
begin
  if coalesce(who, '') not in ('super_admin', 'admin', 'teacher') or jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  select array_agg(e ->> 'id') into ids from jsonb_array_elements(p_rows) as e;
  if ids is null or cardinality(ids) > 500 or cardinality(ids) <> (select count(distinct x) from unnest(ids) as x) then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  -- every child is on record, all of one school: the caller's own, except for the owner of many
  select min(s.school_id) into school from public.students s where s.id = any(ids);
  if (select count(*) from public.students s where s.id = any(ids) and s.school_id = school) <> cardinality(ids)
     or (who <> 'super_admin' and school is distinct from app.my_school()) then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  if who = 'teacher' and exists (select 1 from unnest(ids) as x where x not in (select app.class_students())) then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  -- the old numbers, for the diary
  select jsonb_object_agg(s.id, jsonb_build_object('adm_no', s.adm_no, 'roll_no', s.roll_no, 'board_reg_no', s.board_reg_no, 'board_roll_no', s.board_roll_no))
    into was from public.students s where s.id = any(ids);
  perform set_config('app.renumber', 'on', true);
  update public.students s set
    adm_no = case when e ? 'adm_no' and trim(e ->> 'adm_no') is distinct from s.adm_no then 'T' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 11) else s.adm_no end,
    roll_no = case when e ? 'roll_no' then null else s.roll_no end,
    board_reg_no = case when e ? 'board_reg_no' then null else s.board_reg_no end,
    board_roll_no = case when e ? 'board_roll_no' then null else s.board_roll_no end
  from jsonb_array_elements(p_rows) as e where s.id = e ->> 'id';
  update public.students s set
    adm_no = case when e ? 'adm_no' then trim(e ->> 'adm_no') else s.adm_no end,
    roll_no = case when e ? 'roll_no' then nullif(trim(e ->> 'roll_no'), '')::integer else s.roll_no end,
    board_reg_no = case when e ? 'board_reg_no' then nullif(trim(e ->> 'board_reg_no'), '') else s.board_reg_no end,
    board_roll_no = case when e ? 'board_roll_no' then nullif(trim(e ->> 'board_roll_no'), '') else s.board_roll_no end
  from jsonb_array_elements(p_rows) as e where s.id = e ->> 'id';
  select p.username into me from public.profiles p where p.id = auth.uid();
  insert into public.audit_log (by_user, action, entity, record_id, school_id, changes)
  select coalesce(me, ''), 'update', 'students', s.id, s.school_id, d.diff
    from public.students s cross join lateral (
      select jsonb_object_agg(k, jsonb_build_array(was -> s.id -> k, to_jsonb(s) -> k)) as diff
        from unnest(array['adm_no', 'roll_no', 'board_reg_no', 'board_roll_no']) as k
        where (was -> s.id -> k) is distinct from (to_jsonb(s) -> k)) as d
    where s.id = any(ids) and d.diff is not null;
  get diagnostics n = row_count;
  perform set_config('app.renumber', '', true);
  return n;
end $$;
revoke all on function public.set_numbers(jsonb) from public, anon;
grant execute on function public.set_numbers(jsonb) to authenticated;`;

/* the driver's bus: the children on it and whom to call, nothing else */
const MY_BUS = `create or replace function public.my_bus() returns json language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', v.id, 'number', v.number, 'routes', (
    select coalesce(json_agg(json_build_object('id', r.id, 'name', r.name, 'stops', r.stops, 'children', (
      select coalesce(json_agg(json_build_object('id', s.id, 'name', s.name, 'class', c.name || '-' || x.name, 'parent', g.name, 'mobile', coalesce(g.mobile, s.mobile)) order by c.order_no, x.name, s.name), '[]'::json)
      from public.students s join public.sections x on x.id = s.section_id join public.classes c on c.id = x.class_id
        left join public.guardians g on g.id = s.guardian_id
      where s.route_id = r.id and s.active)) order by r.name), '[]'::json)
    from public.routes r where r.vehicle_id = v.id and r.active)) order by v.number), '[]'::json)
  from public.vehicles v where app.my_staff_id() in (v.staff_id, v.helper_id) and v.school_id = app.my_school() and v.active
$$;
revoke all on function public.my_bus() from public, anon;
grant execute on function public.my_bus() to authenticated;

-- a warden's own hostel: the rooms, the children in them and whom to call, nothing else
create or replace function public.my_hostel() returns json language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', m.id, 'name', m.name, 'kind', m.kind, 'capacity', m.capacity, 'children', (
    select coalesce(json_agg(json_build_object('id', s.id, 'name', s.name, 'class', c.name || '-' || x.name, 'parent', g.name, 'mobile', coalesce(g.mobile, s.mobile)) order by c.order_no, x.name, s.name), '[]'::json)
    from public.allocations a join public.students s on s.id = a.student_id join public.sections x on x.id = s.section_id join public.classes c on c.id = x.class_id
      left join public.guardians g on g.id = s.guardian_id
    where a.room_id = m.id and a.active and (a.to_date is null or a.to_date > (now() at time zone 'Asia/Kolkata')::date))) order by m.name), '[]'::json)
  from public.rooms m join public.school k on k.id = m.school_id
  where m.school_id = app.my_school() and m.active and app.my_staff_id() is not null
    and ((m.kind = 'girls' and k.warden_girls = app.my_staff_id()) or (m.kind = 'boys' and k.warden_boys = app.my_staff_id()))
$$;
revoke all on function public.my_hostel() from public, anon;
grant execute on function public.my_hostel() to authenticated;

-- after the first sign-in with a password from the office, the person has set their own
create or replace function public.password_changed() returns void language sql security definer set search_path = '' as $$
  update public.profiles set must_change = false where id = auth.uid() and must_change
$$;
revoke all on function public.password_changed() from public, anon;
grant execute on function public.password_changed() to authenticated;

-- the server's clock, for the online exam timer
create or replace function public.server_now() returns text language sql stable set search_path = '' as $$
  select to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
$$;
revoke all on function public.server_now() from public, anon;
grant execute on function public.server_now() to authenticated;`;

const VIEWS = `-- how many points each house has, day by day, without saying whose they are
create or replace view public."house_scores" as
  select s.school_id || ':' || coalesce(s.house, k.house) || ':' || s.date as id, s.school_id, coalesce(s.house, k.house) as house, s.date, sum(s.points)::int as points
  from public.stars s left join public.students k on k.id = s.student_id
  where s.active and coalesce(s.house, k.house) is not null and (select app.my_role()) is not null and ((select app.is_owner()) or s.school_id = (select app.my_school()))
  group by 2, 3, 4;

-- names of teachers for parents and children, without their private details
create or replace view public."staff_names" as
  select id, name, kind, designation_id, active, created_at, school_id from public.staff
  where (select app.my_role()) is not null and ((select app.is_owner()) or school_id = (select app.my_school()));

-- what the front page may show before anyone signs in: one school, found by its code or because it is the only one
drop function if exists public.school_public();
create or replace function public.school_public(p_code text default null) returns json language sql stable security definer set search_path = '' as $$
  with live as (select * from public.school where active),
  pick as (
    select * from live where lower(code) = lower(trim(coalesce(p_code, '')))
    union all
    select * from live where (select count(*) from live) = 1
    limit 1)
  select json_build_object('schools', (select count(*) from live), 'id', s.id, 'code', s.code, 'name', s.name, 'tagline', s.tagline,
    'logo', s.logo, 'logo_emoji', s.logo_emoji, 'photo', s.photo, 'phone', s.phone, 'email', s.email, 'address', s.address)
  from (select 1) one left join pick s on true
$$;
revoke all on function public.school_public(text) from public;
grant execute on function public.school_public(text) to anon, authenticated;`;

/* ---------- signing in with a username, and the school list on the front page ---------- */
/* Wrong tries are counted here, on the server. After three wrong tries from one place (the phone's
   address) that name is locked there for five minutes, so a stranger cannot lock the real person out;
   thirty wrong tries from anywhere in fifteen minutes lock the name everywhere for five minutes.
   The e-mail address of a login (made up, for people without one) is given back only when the
   password was right. */
const LOGIN_SQL = `create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists app.login_locks (
  login text primary key,
  fails int not null default 0,
  locked_until timestamptz,
  seen_at timestamptz not null default now()
);
alter table app.login_locks enable row level security;
revoke all on app.login_locks from public, anon, authenticated;

create or replace function public.sign_in_check(p_login text, p_password text) returns json language plpgsql volatile security definer set search_path = '' as $$
declare
  k text := lower(trim(coalesce(p_login, '')));
  head json := nullif(current_setting('request.headers', true), '')::json;
  place text := left(trim(coalesce(nullif(head ->> 'cf-connecting-ip', ''), split_part(head ->> 'x-forwarded-for', ',', 1), '')), 60);
  here text;
  everywhere text;
  l app.login_locks;
  a app.login_locks;
  found_email text;
  found_hash text;
  n int;
  m int;
begin
  if char_length(k) not between 3 and 120 or char_length(coalesce(p_password, '')) not between 1 and 200 then
    return json_build_object('ok', false);
  end if;
  here := k || ' | ' || place;
  everywhere := k || ' *';
  delete from app.login_locks where seen_at < now() - interval '1 day';
  -- a stranger typing endless made-up names must not fill the database
  delete from app.login_locks where login in (select x.login from app.login_locks x where x.locked_until is null order by x.seen_at desc offset 5000);
  insert into app.login_locks (login) values (here), (everywhere) on conflict (login) do nothing;
  select * into l from app.login_locks where login = here for update;
  select * into a from app.login_locks where login = everywhere for update;
  if greatest(l.locked_until, a.locked_until) > now() then
    return json_build_object('ok', false, 'wait', ceil(extract(epoch from greatest(l.locked_until, a.locked_until) - now()))::int);
  end if;
  if position('@' in k) > 0 then
    select u.email, u.encrypted_password into found_email, found_hash from auth.users u where lower(u.email) = k limit 1;
  else
    select u.email, u.encrypted_password into found_email, found_hash
      from public.profiles p join auth.users u on u.id = p.id where lower(p.username) = k;
  end if;
  -- an unknown name costs the same work as a known one, so they cannot be told apart
  if coalesce(found_hash, '') = '' then
    perform extensions.crypt(p_password, extensions.gen_salt('bf', 10));
  elsif extensions.crypt(p_password, found_hash) = found_hash then
    delete from app.login_locks where login in (here, everywhere);
    return json_build_object('ok', true, 'email', found_email);
  end if;
  n := l.fails + 1;
  update app.login_locks set fails = case when n >= 3 then 0 else n end,
    locked_until = case when n >= 3 then now() + interval '5 minutes' end, seen_at = now() where login = here;
  m := case when a.seen_at < now() - interval '15 minutes' then 1 else a.fails + 1 end;
  update app.login_locks set fails = case when m >= 30 then 0 else m end,
    locked_until = case when m >= 30 then now() + interval '5 minutes' end, seen_at = now() where login = everywhere;
  if n >= 3 or m >= 30 then return json_build_object('ok', false, 'wait', 300); end if;
  return json_build_object('ok', false, 'left', 3 - n);
end $$;
revoke all on function public.sign_in_check(text, text) from public;
grant execute on function public.sign_in_check(text, text) to anon, authenticated;

-- a new password from the school office also opens a locked name
create or replace function public.clear_login_lock(p_user uuid) returns void language sql security definer set search_path = '' as $$
  delete from app.login_locks where split_part(login, ' ', 1) in (
    select lower(u.email) from auth.users u where u.id = p_user
    union select lower(p.username) from public.profiles p where p.id = p_user)
$$;
revoke all on function public.clear_login_lock(uuid) from public, anon, authenticated;
grant execute on function public.clear_login_lock(uuid) to service_role;

-- the schools to choose from on the front page: names and badges only
create or replace function public.school_list() returns json language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', s.id, 'code', s.code, 'name', s.name, 'tagline', s.tagline, 'logo', s.logo, 'logo_emoji', s.logo_emoji)
    order by (s.id not in ('kv', 'sun', 'star')), s.created_at, s.name), '[]'::json)
  from public.school s where s.active
$$;
revoke all on function public.school_list() from public;
grant execute on function public.school_list() to anon, authenticated;`;

/* ---------- the online admission form ---------- */
/* The only things a visitor can do without signing in, and only for a school that has turned the form on:
   read its name and classes, and send one enquiry. A limit keeps a flood of forms out. */
const APPLY = `-- the online admission form: off until a school turns it on
create or replace function public.apply_form(p_code text) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('id', s.id, 'code', s.code, 'name', s.name, 'logo', s.logo, 'logo_emoji', s.logo_emoji, 'phone', s.phone, 'principal', s.principal, 'privacy_contact', s.privacy_contact,
    'sample', coalesce(s.email ~* '(@|[.])example([.](com|net|org))?$', false),
    'classes', (select coalesce(json_agg(json_build_object('id', c.id, 'name', c.name) order by c.order_no, c.name), '[]'::json) from public.classes c where c.school_id = s.id and c.active))
  from public.school s where s.active and s.apply_open and lower(s.code) = lower(trim(coalesce(p_code, '')))
$$;
revoke all on function public.apply_form(text) from public;
grant execute on function public.apply_form(text) to anon, authenticated;

create or replace function public.apply_admission(p_code text, p_child text, p_parent text, p_mobile text, p_class text, p_consent boolean, p_dob date default null, p_note text default null) returns json
language plpgsql security definer set search_path = '' as $$
declare
  sch text; made text; today date := (now() at time zone 'Asia/Kolkata')::date;
  child text := left(regexp_replace(trim(coalesce(p_child, '')), '\\s+', ' ', 'g'), 61);
  parent text := left(regexp_replace(trim(coalesce(p_parent, '')), '\\s+', ' ', 'g'), 61);
begin
  select s.id into sch from public.school s where s.active and s.apply_open and lower(s.code) = lower(trim(coalesce(p_code, '')));
  if sch is null then raise exception 'Not allowed: the form is closed'; end if;
  if p_consent is not true then raise exception 'Not allowed: consent is needed'; end if;
  if char_length(child) not between 2 and 60 or char_length(parent) not between 2 and 60 or child ~ '[0-9<>@#$%^&*=+|~;:?!_]' or parent ~ '[0-9<>@#$%^&*=+|~;:?!_]' then raise exception 'Not allowed: names'; end if;
  if coalesce(p_mobile, '') !~ '^[6-9][0-9]{9}$' then raise exception 'Not allowed: mobile number'; end if;
  if not exists (select 1 from public.classes c where c.id = p_class and c.school_id = sch and c.active) then raise exception 'Not allowed: class'; end if;
  if p_dob is not null and (p_dob > today or p_dob < today - 9500) then raise exception 'Not allowed: date of birth'; end if;
  -- one at a time for a school, so that the counts below are true: 3 a day from one number, 60 an hour and 300 a day in all
  perform pg_advisory_xact_lock(hashtext('apply:' || sch));
  if (select count(*) from public.enquiries e where e.school_id = sch and e.source = 'online' and e.by_user is null and e.mobile = p_mobile and e.created_at > now() - interval '1 day') >= 3
    or (select count(*) from public.enquiries e where e.school_id = sch and e.source = 'online' and e.by_user is null and e.created_at > now() - interval '1 hour') >= 60
    or (select count(*) from public.enquiries e where e.school_id = sch and e.source = 'online' and e.by_user is null and e.created_at > now() - interval '1 day') >= 300
  then raise exception 'Not allowed: too many forms, try again later'; end if;
  insert into public.enquiries (school_id, child_name, parent_name, mobile, class_id, dob, note, date, source, status)
  values (sch, child, parent, p_mobile, p_class, p_dob, nullif(left(trim(coalesce(p_note, '')), 100), ''), today, 'online', 'new') returning id into made;
  return json_build_object('ok', true, 'ref', upper(right(made, 6)));
end $$;
revoke all on function public.apply_admission(text, text, text, text, text, boolean, date, text) from public;
grant execute on function public.apply_admission(text, text, text, text, text, boolean, date, text) to anon, authenticated;`;

/* phones that asked to hear their family's news (the Android app). A phone holds a long random word of its
   own, and with it can read only this: absences, notices, birthday wishes and fee reminders of its person. */
const PHONE = `-- news for phones: only the three functions below touch this table
create table if not exists public."phone_devices" (
  "id" text primary key default gen_random_uuid()::text,
  "profile_id" uuid not null references public."profiles"("id") on delete cascade,
  "token_hash" text not null unique,
  "created_at" timestamptz not null default now(),
  "seen_at" timestamptz
);
create index if not exists "phone_devices_profile_idx" on public."phone_devices" ("profile_id");
alter table public."phone_devices" enable row level security;
revoke all on public."phone_devices" from anon, authenticated;

create or replace function public.phone_on() returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); word text;
begin
  if me is null or app.my_role() is null then raise exception 'Not allowed: sign in first'; end if;
  word := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  -- five phones for one login; the oldest makes room
  delete from public.phone_devices where id in (select d.id from public.phone_devices d where d.profile_id = me order by d.created_at desc offset 4);
  insert into public.phone_devices (profile_id, token_hash) values (me, encode(sha256(convert_to(word, 'UTF8')), 'hex'));
  return word;
end $$;
revoke all on function public.phone_on() from public, anon;
grant execute on function public.phone_on() to authenticated;

create or replace function public.phone_off(p_key text) returns void language sql security definer set search_path = '' as $$
  delete from public.phone_devices where token_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex')
$$;
revoke all on function public.phone_off(text) from public;
grant execute on function public.phone_off(text) to anon, authenticated;

create or replace function public.phone_news(p_key text) returns json language plpgsql security definer set search_path = '' as $$
declare
  word text := encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex');
  me record; kids text[]; classes text[]; today date := (now() at time zone 'Asia/Kolkata')::date; list json;
begin
  select p.role, p.school_id, p.staff_id, p.student_id, p.guardian_id into me from public.phone_devices d join public.profiles p on p.id = d.profile_id
    where d.token_hash = word and p.status = 'active' and p.active
      and (p.role = 'super_admin' or exists (select 1 from public.school s where s.id = p.school_id and s.active));
  if not found then return json_build_object('ok', false); end if;
  update public.phone_devices set seen_at = now() where token_hash = word;
  kids := array(select s.id from public.students s where s.school_id = me.school_id and ((me.role = 'student' and s.id = me.student_id)
    or (me.role = 'parent' and me.guardian_id in (s.guardian_id, s.father_id, s.mother_id, s.local_guardian_id) and s.active)));
  classes := array(select c.class_id from public.sections c join public.students s on s.section_id = c.id where s.id = any(kids));
  select coalesce(json_agg(json_build_object('id', x.id, 'kind', x.kind, 'name', x.name, 'date', to_char(x.day, 'DD-MM-YYYY'), 'today', x.day = today, 'title', x.title, 'body', x.body) order by x.day desc, x.id), '[]'::json) into list from (
    select 'abs:' || a.id as id, 'absent' as kind, split_part(s.name, ' ', 1) as name, a.date as day, null::text as title, null::text as body
      from public.student_attendance a join public.students s on s.id = a.student_id
      where a.student_id = any(kids) and a.status = 'A' and a.active and a.date between today - 2 and today
    union all
    select 'ntc:' || n.id, 'notice', null, n.date, n.title, left(coalesce(n.body, ''), 200)
      from public.notices n where n.school_id = me.school_id and n.active and n.date between today - 6 and today
        and n.audience = any(case me.role when 'parent' then array['all', 'parents'] when 'student' then array['all', 'students'] when 'teacher' then array['all', 'teachers', 'staff']
          when 'staff' then array['all', 'staff'] when 'other' then array['all', 'staff'] else array['all', 'parents', 'students', 'teachers', 'staff'] end)
        and (n.class_id is null or me.role not in ('parent', 'student') or n.class_id = any(classes))
    union all
    select 'wsh:' || w.id, 'wish', split_part(coalesce(s.name, t.name, ''), ' ', 1), w.date, null, w.message
      from public.wishes w left join public.students s on s.id = w.student_id left join public.staff t on t.id = w.staff_id
      where w.school_id = me.school_id and w.active and w.date = today and (w.student_id = any(kids) or (me.staff_id is not null and w.staff_id = me.staff_id))
    union all
    select 'alt:' || f.id, 'fee', split_part(s.name, ' ', 1), f.date, null, f.body
      from public.alerts f join public.students s on s.id = f.student_id
      where f.school_id = me.school_id and f.active and f.student_id = any(kids) and f.date between today - 6 and today
  ) x;
  return json_build_object('ok', true, 'school', (select s.name from public.school s where s.id = me.school_id), 'items', list);
end $$;
revoke all on function public.phone_news(text) from public;
grant execute on function public.phone_news(text) to anon, authenticated;`;

/* ================= supabase/schema.sql ================= */
const out = [];
const say = s => out.push(s);

say(`-- Gyanodaya school ERP: database for Supabase (PostgreSQL)
-- GENERATED by tools/make-sql.mjs from js/schema.js. Do not edit by hand.
--
-- How to use: Supabase dashboard > SQL Editor > New query > paste this whole file > Run.
-- It is safe to run again; it does not delete data. One database can hold many schools.

create schema if not exists app;
grant usage on schema app to authenticated, service_role;
`);

/* ---------- tables ---------- */
for (const t of ORDER) {
  const def = S.E[t];
  const cols = [`"id" text primary key default gen_random_uuid()::text`, ...def.fields.map(f => column(t, f)),
    `"active" boolean not null default true`, `"created_at" timestamptz not null default now()`, `"by_user" text`];
  for (const g of def.uniq || []) cols.push(`constraint ${q(keyName(t, g))} ${uniqueRule(g)}`);
  say(`create table if not exists public.${q(t)} (\n  ${cols.join(',\n  ')}\n);`);
  for (const [tt, n] of NEW_COLUMNS) if (tt === t) say(addColumn(t, n));
  if (t === 'school') say(CODE_INDEX);
  (LATER[t] || []).forEach(say);
  say('');
}

/* ---------- logins ---------- */
say(`-- One row for every person who can sign in. The row is made automatically at sign-up.
create table if not exists public."profiles" (
  "id" uuid primary key references auth.users(id) on delete cascade,
  "username" text not null check ("username" ~ ${lit(S.PATTERN.username)}),
  "name" text not null check (char_length("name") between 1 and 60),
  "role" text not null default 'parent' check ("role" in (${roles.map(lit).join(', ')})),
  "school_id" text references public."school"(id) on delete restrict,
  "mobile" text check ("mobile" ~ ${lit(S.PATTERN.mobile)}),
  "email" text,
  "status" text not null default 'pending' check ("status" in (${S.OPT.userStatus.map(lit).join(', ')})),
  "staff_id" text references public."staff"(id) on delete restrict,
  "student_id" text references public."students"(id) on delete restrict,
  "guardian_id" text references public."guardians"(id) on delete restrict,
  "active" boolean not null default true,
  "created_at" timestamptz not null default now(),
  "by_user" text
);
${PROFILE_SCHOOL}
${MUST_CHANGE}
${SEE_PRIVATE}
${PROFILE_RIGHTS}
create unique index if not exists "profiles_username_key" on public."profiles" (lower("username"));
create index if not exists "profiles_mobile_idx" on public."profiles" ("mobile");
create index if not exists "profiles_school_id_idx" on public."profiles" ("school_id");

create table if not exists public."audit_log" (
  "id" text primary key default gen_random_uuid()::text,
  "at" timestamptz not null default now(),
  "by_user" text,
  "action" text not null,
  "entity" text not null,
  "record_id" text,
  "school_id" text
);
${LOG_SCHOOL}
${LOG_CHANGES}
create index if not exists "audit_log_at_idx" on public."audit_log" ("at" desc);
create index if not exists "audit_log_school_idx" on public."audit_log" ("school_id", "at" desc);

-- WhatsApp: messages already handled, and the question waiting for a yes or no.
create table if not exists public."wa_inbox" (
  "id" text primary key,
  "from_phone" text,
  "body" text,
  "received_at" timestamptz not null default now()
);
create table if not exists public."wa_sessions" (
  "phone" text primary key,
  "state" jsonb not null default '{}'::jsonb,
  "updated_at" timestamptz not null default now()
);
`);

say(`-- Who is signed in? These answer nothing for a login that is not approved, so it sees nothing.
${['my_role', 'sees_private', 'my_staff_id', 'my_guardian_id', 'my_students', 'my_sections', 'my_classes', 'my_school', 'complaint_incharge', 'in_admission_cell', 'is_owner', 'my_guardians', 'my_vehicles', 'my_routes', 'bus_students', 'teaches', 'class_students', 'on_leave', 'my_hostel_students', 'is_warden', 'exam_visible', 'exam_answers_shown', 'exam_released', 'attempt_open'].map(n => fn[n]).join('\n')}
${LOCK_FUNCTIONS}
`);

for (const t of ORDER) say(`-- ${t}\nalter table public.${q(t)} enable row level security;\n${rowRules(t)}\n`);

/* ---------- profiles, log, WhatsApp ---------- */
const boss = `${role} in ('super_admin', 'admin')`;
say(`alter table public."profiles" enable row level security;
${policySql('profiles', 'read', 'select', `"id" = (select auth.uid()) or ${boss}`)}
${policySql('profiles', 'change', 'update', boss, boss)}

alter table public."audit_log" enable row level security;
${policySql('audit_log', 'read', 'select', boss)}

-- only the WhatsApp server function (service key) touches these two
alter table public."wa_inbox" enable row level security;
alter table public."wa_sessions" enable row level security;
`);

/* ---------- what has changed ---------- */
/* one number per school and list, raised by every change: between screens the app fetches only what moved */
const VERSIONS = `create table if not exists public."table_versions" (
  "school_id" text not null default '',
  "name" text not null,
  "version" bigint not null default 1,
  primary key ("school_id", "name")
);
alter table public."table_versions" enable row level security;
${policySql('table_versions', 'read', 'select', `"school_id" = '' or "school_id" = (select app.my_school()) or (select app.is_owner())`)}
create or replace function app.touch() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.table_versions as v (school_id, name)
  select distinct coalesce(to_jsonb(f)->>'school_id', ''), tg_table_name::text from fresh f order by 1
  on conflict (school_id, name) do update set version = v.version + 1;
  return null;
end $$;`;
const TOUCHED = `do $$
declare t text; k text[];
begin
  foreach t in array array[${ORDER.concat(['profiles']).map(lit).join(', ')}] loop
    foreach k slice 1 in array array[['add', 'insert', 'new'], ['change', 'update', 'new'], ['remove', 'delete', 'old']] loop
      execute format('drop trigger if exists erp_touch_%s on public.%I', k[1], t);
      execute format('create trigger erp_touch_%s after %s on public.%I referencing %s table as fresh for each statement execute function app.touch()', k[1], k[2], t, k[3]);
    end loop;
  end loop;
end $$;`;

/* ---------- guards that row rules cannot express ---------- */
say(`-- remember who added each row
${fn.stamp}

-- write down the day a student, a fee or a bus route is switched off: fees are counted up to it
${fn.mark_off}

-- roll numbers: one per child in a section
${fn.free_roll}

-- admission and roll numbers: not the office's to change
${fn.guard_numbers}

-- receipts: the money facts never change; a wrong receipt is cancelled, not edited
${fn.lock_receipt}
${fn.guard_fine}
${fn.guard_gatepass}

-- leave: the class teacher or an admin answers a child's, only an admin a staff leave
${fn.guard_leave}

-- going home early, and permission slips
${fn.guard_early}
${fn.guard_slip}
${fn.guard_online}
${fn.guard_quiz}
${fn.guard_attempt}
${fn.guard_bus}

-- what a family asks to have changed
${fn.guard_request}

-- online payments
${fn.guard_claim}
-- complaints: given to somebody only by the admin; answered by whoever has them
${fn.guard_complaint}

-- money other than cash is confirmed by someone allowed to; concessions and refunds by the admin
${fn.guard_payment}
${fn.guard_money_request}

-- salaries paid are not rewritten
${fn.lock_salary}

-- a pickup person added by a family waits for the admin
${fn.guard_pickup}

-- admissions by the office outside the admission cell wait for an answer
${fn.guard_admission}

-- logins: only the office changes roles; only the owner handles owner logins and moves a login
-- between schools; nobody locks themselves out
${fn.guard_profile}

-- a new sign-up gets a waiting profile; the office approves it
${fn.new_profile}
${NEW_PROFILE_TRIGGER}

-- a diary of who changed what (seen by the office)
${fn.write_log}

-- many schools: a record stays in its school; marks and date sheets carry their school year;
-- every school has a code; only the owner switches a school off
${['keep_school', 'fill_session', 'school_code', 'guard_school'].map(n => fn[n]).join('\n')}

-- what has changed since a screen was loaded
${VERSIONS}
${LOCK_FUNCTIONS}
`);

for (const t of ORDER.concat(['profiles'])) {
  const trig = (name, when, f) => say(`drop trigger if exists ${name} on public.${q(t)};\ncreate trigger ${name} ${when} on public.${q(t)} for each row execute function app.${f}();`);
  if (t !== 'profiles') trig('erp_stamp', 'before insert or update', 'stamp');
  if (t === 'payments') trig('erp_lock', 'before update', 'lock_receipt');
  if (t === 'issues') trig('erp_fine', 'before insert or update', 'guard_fine');
  if (t === 'gate_passes') trig('erp_gate', 'before insert or update', 'guard_gatepass');
  if (t === 'salaries') trig('erp_lock', 'before update', 'lock_salary');
  if (t === 'students') trig('erp_admit', 'before insert', 'guard_admission');
  if (t === 'students') trig('erp_roll', 'before update', 'free_roll');
  if (t === 'students') trig('erp_numbers', 'before update', 'guard_numbers');
  if (S.E[t] && S.E[t].fields.some(f => f.n === 'disabled_on')) trig('erp_off', 'before update', 'mark_off');
  if (t === 'leaves') trig('erp_guard', 'before insert or update', 'guard_leave');
  if (t === 'early_pickups') trig('erp_guard', 'before insert or update', 'guard_early');
  if (t === 'slip_answers') trig('erp_guard', 'before insert or update', 'guard_slip');
  if (t === 'class_joins' || t === 'doubts') trig('erp_guard', 'before insert', 'guard_online');
  if (t === 'quiz_answers') trig('erp_guard', 'before insert', 'guard_quiz');
  if (t === 'exam_attempts') trig('erp_guard', 'before insert or update', 'guard_attempt');
  if (t === 'bus_ticks') trig('erp_guard', 'before insert or update', 'guard_bus');
  if (t === 'requests') trig('erp_guard', 'before insert', 'guard_request');
  if (t === 'claims') trig('erp_guard', 'before insert or update', 'guard_claim');
  if (t === 'complaints') trig('erp_guard', 'before insert or update', 'guard_complaint');
  if (t === 'payments') trig('erp_guard', 'before insert or update', 'guard_payment');
  if (t === 'concessions' || t === 'refunds') trig('erp_guard', 'before insert', 'guard_money_request');
  if (t === 'pickups') trig('erp_guard', 'before insert', 'guard_pickup');
  if (t === 'profiles') trig('erp_guard', 'before update', 'guard_profile');
  /* attendance is marked for whole classes; only later corrections are worth a diary line */
  trig('erp_log', t.endsWith('_attendance') ? 'after update or delete' : 'after insert or update or delete', 'write_log');
}

say('\n' + manySchools());
say(TOUCHED + '\n'); /* after the tables have their school: see VERSIONS */
say(`
-- a UPI, bank or cheque number is used once; a month of salary is paid once (cancelled ones do not count)
create unique index if not exists "payments_txn_key" on public."payments" (school_id, "mode", coalesce(lower("bank"), ''), lower("txn_id")) where "txn_id" is not null and not coalesce("cancelled", false) and coalesce("status", '') <> 'rejected';
create unique index if not exists "salaries_month_key" on public."salaries" (school_id, "staff_id", "month") where not coalesce("cancelled", false);
-- one teacher is class teacher of one class (where two classes already share one, said and left for later)
do $$ begin
  create unique index if not exists "sections_one_teacher_key" on public."sections" (school_id, "teacher_id") where "teacher_id" is not null and "active";
exception when unique_violation then
  raise warning 'One teacher is class teacher of two classes: correct it, then run this file again.';
end $$;

-- a driver or conductor has one bus, and no bus has the same person twice (what is already written stays)
create or replace function app.guard_crew() returns trigger language plpgsql security definer set search_path = '' as $$
declare who text; other text; kept text[] := '{}';
begin
  if tg_op = 'UPDATE' then kept := array[old.staff_id, old.helper_id]; end if;
  if new.staff_id is not null and new.staff_id = new.helper_id then
    raise exception 'Driver and conductor must be two different people';
  end if;
  foreach who in array array[new.staff_id, new.helper_id] loop
    if who is null or who = any(kept) then continue; end if;
    select v.number into other from public.vehicles v
      where v.school_id = new.school_id and v.id <> new.id and v.active and who in (v.staff_id, v.helper_id) limit 1;
    if found then raise exception 'This person is already on bus %', other; end if;
  end loop;
  return new;
end $$;
drop trigger if exists guard_crew on public."vehicles";
create trigger guard_crew before insert or update of staff_id, helper_id on public."vehicles" for each row execute function app.guard_crew();

-- a hostel bed: a room of the child's own side, with a bed free, and one room for one child
create or replace function app.guard_room() returns trigger language plpgsql security definer set search_path = '' as $$
declare today date := (now() at time zone 'Asia/Kolkata')::date; room_kind text; beds int; child text; inside int;
begin
  if not coalesce(new.active, true) or (new.to_date is not null and new.to_date <= today) then return new; end if;
  if tg_op = 'UPDATE' then
    /* a running stay in the same room is left as it is */
    if new.room_id = old.room_id and new.student_id = old.student_id and coalesce(old.active, true) and (old.to_date is null or old.to_date > today) then return new; end if;
  end if;
  select r.kind, r.capacity into room_kind, beds from public.rooms r where r.id = new.room_id and r.school_id = new.school_id for update;
  select s.gender into child from public.students s where s.id = new.student_id;
  if (child = 'female' and room_kind <> 'girls') or (child = 'male' and room_kind <> 'boys') then raise exception 'Not allowed: this room is for the other hostel'; end if;
  if exists (select 1 from public.allocations a where a.student_id = new.student_id and a.id <> new.id and a.active and (a.to_date is null or a.to_date > today)) then raise exception 'Not allowed: this child already has a room'; end if;
  select count(*) into inside from public.allocations a where a.room_id = new.room_id and a.id <> new.id and a.active and (a.to_date is null or a.to_date > today);
  if inside >= beds then raise exception 'Not allowed: this room is full'; end if;
  return new;
end $$;
drop trigger if exists guard_room on public."allocations";
create trigger guard_room before insert or update on public."allocations" for each row execute function app.guard_room();
-- one UPI number pays once (one turned down may be sent again), and one receipt answers one payment
create unique index if not exists "claims_utr_key" on public."claims" (school_id, "utr") where "status" <> 'rejected';
create unique index if not exists "claims_payment_key" on public."claims" ("payment_id") where "payment_id" is not null;
-- a roll number is used once in a section. Where two children already share one, this is said and left for later.
do $$ begin
  create unique index if not exists "students_roll_key" on public."students" (school_id, "section_id", "roll_no") where "roll_no" is not null and "active";
exception when unique_violation then
  raise warning 'Two children of one section have the same roll number: correct them, then run this file again.';
end $$;
${BOARD_ROLL_INDEX}
`);

const ours = ORDER.concat(['profiles', 'audit_log', 'wa_inbox', 'wa_sessions', 'table_versions', 'staff_names', 'house_scores', 'student_basic', 'guardian_basic']).map(t => 'public.' + q(t)).join(', ');
say(`${VIEWS}

${BASIC}

${DESK}

${STAFF_CONTACTS}

${DECIDE}

${DECIDE_ADMISSION}

${MY_BUS}

${SET_NUMBERS}

-- access for the API: signed-in people go through the row rules above; visitors get nothing but school_public()
grant usage on schema public to anon, authenticated, service_role;
revoke all on ${ours} from anon, authenticated;
grant select, insert, update, delete on ${ours} to service_role;
grant select, insert, update, delete on ${ORDER.map(t => 'public.' + q(t)).join(', ')} to authenticated;
grant select, update on public."profiles" to authenticated;
grant select on public."audit_log", public."table_versions", public."staff_names", public."house_scores", public."student_basic", public."guardian_basic" to authenticated;
`);
say(LOGIN_SQL + '\n');
say(APPLY + '\n');
say(PHONE + '\n');
say(STORAGE + '\n');

/* ================= supabase/migrate-multischool.sql ================= */
const migrate = [`-- Brings a school database made before "many schools" up to date. Safe to run again.
-- GENERATED by tools/make-sql.mjs. A new database only needs schema.sql.`,
  ...NEW_COLUMNS.map(([t, n]) => addColumn(t, n)), ...Object.values(LATER).flat(), CODE_INDEX, PROFILE_SCHOOL, SEE_PRIVATE, LOG_SCHOOL,
  `create index if not exists "profiles_school_id_idx" on public."profiles" ("school_id");`,
  `create index if not exists "audit_log_school_idx" on public."audit_log" ("school_id", "at" desc);`,
  ...['my_role', 'my_school', 'is_owner', 'my_students', 'my_guardians', 'guard_profile', 'new_profile', 'write_log', 'keep_school', 'fill_session', 'school_code', 'guard_school'].map(n => fn[n]),
  LOCK_FUNCTIONS,
  manySchools(),
  policySql('school', 'add', 'insert', null, `${role} = 'super_admin'`),
  VIEWS,
  LOGIN_SQL
].join('\n') + '\n';

/* ================= supabase/migrate-numbers.sql ================= */
/* from the database before admission, roll and board numbers were looked after, in one short file */
const numbers = [`-- Admission, roll and board numbers: new columns, who may change them, and the other school boards.
-- GENERATED by tools/make-sql.mjs. Safe to run again. A new database only needs schema.sql.`,
  ...[['school', 'board_name'], ['students', 'board_reg_no'], ['students', 'board_roll_no']].map(([t, n]) => addColumn(t, n)),
  ...LATER.school,
  `create unique index if not exists "students_board_reg_no_school_key" on public."students" (school_id, lower("board_reg_no"));`,
  BOARD_ROLL_INDEX, fn.write_log, fn.free_roll, fn.guard_numbers, LOCK_FUNCTIONS,
  `drop trigger if exists erp_numbers on public."students";\ncreate trigger erp_numbers before update on public."students" for each row execute function app.guard_numbers();`,
  basicView('students', `${role} in ('teacher', 'staff')`),
  `revoke all on public."student_basic" from anon, authenticated;
grant select, insert, update, delete on public."student_basic" to service_role;
grant select on public."student_basic" to authenticated;`,
  DESK, SET_NUMBERS
].join('\n') + '\n';

fs.mkdirSync(path.join(root, 'supabase'), { recursive: true });
fs.writeFileSync(path.join(root, 'supabase/migrate-numbers.sql'), numbers);
fs.writeFileSync(path.join(root, 'supabase/schema.sql'), out.join('\n'));
fs.writeFileSync(path.join(root, 'supabase/migrate-multischool.sql'), migrate);
fs.writeFileSync(path.join(root, 'supabase/migrate-logins.sql'), '-- Username sign-in, the 3-try lock and the school list. Safe to run again.\n-- GENERATED by tools/make-sql.mjs. A new database only needs schema.sql.\n' + LOGIN_SQL + '\n');
console.log('supabase/schema.sql', (out.join('\n').length / 1024).toFixed(0), 'KB,', ORDER.length + 4, 'tables; migrate-multischool.sql', (migrate.length / 1024).toFixed(0), 'KB');
