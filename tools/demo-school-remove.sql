-- Takes the demo school out again: every demo_ row, and whatever was recorded against it.
-- Run it in Supabase > SQL Editor. Sign-ins are kept.
-- It deletes nothing if you have added students of your own, so that real records cannot be lost.
do $demo$
declare
  r record;
begin
  if exists (select 1 from public.students where id not like 'demo\_%') then
    raise exception 'You have added students of your own, so nothing was removed.';
  end if;
  update public.profiles set staff_id = null where staff_id like 'demo\_%';
  update public.profiles set student_id = null where student_id like 'demo\_%';
  update public.profiles set guardian_id = null where guardian_id like 'demo\_%';
  /* rows that point at other rows go first */
  for r in select * from (values
    ('allocations', 'student_id'), ('stock_moves', 'item_id'), ('issues', 'student_id'), ('certificates', 'student_id'), ('documents', 'student_id'),
    ('complaints', 'student_id'), ('leaves', 'leave_type_id'), ('concessions', 'student_id'), ('payments', 'student_id'), ('marks', 'student_id'),
    ('exam_schedule', 'class_id'), ('student_attendance', 'student_id'), ('staff_attendance', 'staff_id'), ('homework', 'section_id'), ('timetable', 'section_id'),
    ('salaries', 'staff_id'), ('fee_structure', 'class_id'), ('enquiries', 'class_id'), ('expenses', 'expense_head_id'), ('visitors', 'id'), ('notices', 'id'),
    ('events', 'id'), ('students', 'id'), ('guardians', 'id'), ('sections', 'class_id'), ('routes', 'id'), ('vehicles', 'id'), ('rooms', 'id'), ('books', 'id'),
    ('items', 'id'), ('staff', 'id'), ('designations', 'id'), ('departments', 'id'), ('subjects', 'id'), ('periods', 'id'), ('exam_types', 'id'), ('grades', 'id'),
    ('fee_heads', 'id'), ('expense_heads', 'id'), ('leave_types', 'id'), ('classes', 'id'), ('sessions', 'id')) t(name, ref)
  loop
    execute format('delete from public.%I where id like %L or %I like %L', r.name, 'demo\_%', r.ref, 'demo\_%');
  end loop;
  delete from public.school where id = 'school' and udise = '00000000000';
end $demo$;

select (select count(*) from public.students) as students_left, (select count(*) from public.staff) as staff_left, (select count(*) from public.profiles) as sign_ins_kept;
