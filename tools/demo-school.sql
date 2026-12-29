-- A made-up school in the style of a Kendriya Vidyalaya, with records from 2022-23 to today (30 Dec 2026).
-- Runs only on a database that has no school yet. Every row id starts with demo_ (the school row is 'school'),
-- so tools/demo-school-remove.sql can take it all out again. UDISE 00000000000 marks it as a demo in the app.
create or replace function pg_temp.pick(a text[]) returns text language sql volatile as
  'select a[1 + floor(random() * cardinality(a))::int]';
create or replace function pg_temp.subs(c int, s text) returns text[] language sql immutable as $f$
  select (case when c <= 2 then '{eng,hin,mat}' when c <= 5 then '{eng,hin,mat,evs,cs}' when c <= 8 then '{eng,hin,mat,sci,sst,san}'
    when c <= 10 then '{eng,hin,mat,sci,sst,cs}' when s = 'a' then '{eng,phy,che,mat,bio}' else '{eng,acc,bst,eco,mat}' end)::text[]
$f$;
create or replace function pg_temp.monthly(c int) returns int language sql immutable as
  'select 500 + case when c >= 11 then 400 when c >= 9 then 200 else 0 end + case when c >= 3 then 100 else 0 end';

do $demo$
declare
  today date := date '2026-12-30';
  male text[] := '{Aarav,Vivaan,Aditya,Vihaan,Arjun,Reyansh,Krishna,Ishaan,Kabir,Ansh,Dhruv,Atharv,Yash,Harsh,Kunal,Manav,Parth,Rohan,Tanmay,Utkarsh,Lakshya,Nakul,Aryan,Shaurya,Devansh,Pranav,Samar,Aayush,Neel,Daksh}';
  female text[] := '{Aadhya,Ananya,Diya,Saanvi,Anika,Navya,Myra,Sara,Ira,Kiara,Riya,Ishita,Kavya,Meher,Nisha,Pooja,Sneha,Tanvi,Vanya,Shreya,Avni,Jiya,Mahi,Khushi,Anvi,Prisha,Ritika,Swara,Tara,Zoya}';
  men text[] := '{Ramesh,Suresh,Mahesh,Rajesh,Sanjay,Vijay,Anil,Sunil,Deepak,Manoj,Ashok,Vinod,Amit,Rakesh,Mukesh,Dinesh,Naresh,Prakash,Ravi,Satish,Sandeep,Pradeep,Harish,Girish,Alok}';
  women text[] := '{Sunita,Anita,Kavita,Savita,Rekha,Meena,Neelam,Seema,Geeta,Suman,Poonam,Kiran,Mamta,Usha,Asha,Nirmala,Sarita,Preeti,Jyoti,Lata,Shalini,Madhu,Ritu,Vandana,Archana}';
  lasts text[] := '{Sharma,Verma,Gupta,Singh,Yadav,Meena,Jain,Agarwal,Khan,Joshi,Mehta,Nair,Reddy,Das,Patel,Choudhary,Saini,Mishra,Kaur,Ansari,Pillai,Bose,Thomas,Rathore,Tiwari,Chauhan,Iyer,Pandey,Dubey,Shekhawat}';
  areas text[] := '{Vidya Nagar,Shanti Nagar,Gandhi Colony,Lake Road,Station Road,Nehru Park,Cantonment,Air Force Colony,Railway Colony,Rose Garden}';
  jobs text[] := '{Indian Army,Indian Air Force,BSF,CRPF,Indian Railways,India Post,Central Govt Officer,Bank Officer,ISRO Staff,School Teacher,Doctor,Shopkeeper,Private Job}';
  v_day int; v_per int; v_cls int; v_sec text; v_i int; v_sub text; v_list text[]; v_t int; k int;
begin
  if exists (select 1 from public.students) or exists (select 1 from public.school) or exists (select 1 from public.classes) then
    raise exception 'The database already has school data.';
  end if;
  perform setseed(0.2026);

  insert into public.school (id, name, tagline, logo_emoji, board, udise, affiliation, principal, phone, email, address, pincode)
  values ('school', 'Gyanodaya Vidyalaya', 'विद्या ददाति विनयम् · Demo school', '🏫', 'CBSE', '00000000000', '0000000', 'Dr. Meera Sharma',
    '9000099999', 'office@gyanodaya.example.com', 'Sector 4, Vidya Nagar, Jaipur, Rajasthan', '302039');
  insert into public.sessions (id, name, start_date, end_date, is_current)
  select 'demo_ses' || y, y || '-' || right((y + 1)::text, 2), make_date(y, 4, 1), make_date(y + 1, 3, 31), y = 2026 from generate_series(2022, 2026) y;
  insert into public.classes (id, name, order_no) select 'demo_c' || n, n::text, n from generate_series(1, 12) n;
  insert into public.subjects (id, name, max_marks) select 'demo_sub_' || a, b, 100 from (values ('eng','English'),('hin','Hindi'),('mat','Mathematics'),
    ('evs','EVS'),('cs','Computer Science'),('sci','Science'),('sst','Social Science'),('san','Sanskrit'),('phy','Physics'),('che','Chemistry'),('bio','Biology'),
    ('acc','Accountancy'),('bst','Business Studies'),('eco','Economics'),('art','Art Education'),('pe','Health and PE')) s(a, b);
  insert into public.departments (id, name) values ('demo_dep1','Academics'), ('demo_dep2','Office'), ('demo_dep3','Support');
  insert into public.designations (id, name, department_id) select 'demo_des_' || a, b, 'demo_dep' || c from (values ('pri','Principal',1),('vp','Vice Principal',1),
    ('pgt','PGT',1),('tgt','TGT',1),('prt','PRT',1),('lib','Librarian',2),('hc','Head Clerk',2),('udc','Upper Division Clerk',2),('ldc','Lower Division Clerk',2),
    ('sub','Sub Staff',3),('grd','Security Guard',3),('drv','Driver',3)) d(a, b, c);

  /* staff: 46 working now, 4 who were transferred out in earlier years */
  create temp table _staff on commit drop as
  select n, des, subj, left_on, case when n = 1 or random() < case when des in ('pri','vp','pgt','tgt','prt') then 0.65 else 0.25 end then 'female' else 'male' end as gender,
    case when left_on is not null then date '2015-07-01' + floor(random() * 1800)::int else date '2012-07-01' + floor(random() * 4700)::int end as joined,
    case des when 'pri' then 118000 when 'vp' then 92000 when 'pgt' then 76000 when 'tgt' then 68000 when 'prt' then 55000 when 'lib' then 58000
      when 'hc' then 52000 when 'udc' then 42000 when 'ldc' then 34000 when 'sub' then 28000 when 'drv' then 30000 else 24000 end as salary
  from (values (1,'pri',null,null::date),(2,'vp',null,null),(3,'pgt','phy',null),(4,'pgt','che',null),(5,'pgt','mat',null),(6,'pgt','bio',null),(7,'pgt','cs',null),
    (8,'pgt','eng',null),(9,'pgt','acc',null),(10,'pgt','bst',null),(11,'pgt','eco',null),(12,'pgt','hin',null),(13,'tgt','eng',null),(14,'tgt','hin',null),(15,'tgt','mat',null),
    (16,'tgt','sci',null),(17,'tgt','sst',null),(18,'tgt','san',null),(19,'tgt','cs',null),(20,'tgt','pe',null),(21,'tgt','art',null),(22,'tgt','mat',null),(23,'tgt','sci',null),
    (24,'tgt','eng',null),(25,'prt',null,null),(26,'prt',null,null),(27,'prt',null,null),(28,'prt',null,null),(29,'prt',null,null),(30,'prt',null,null),(31,'prt',null,null),
    (32,'prt',null,null),(33,'prt',null,null),(34,'prt',null,null),(35,'lib',null,null),(36,'hc',null,null),(37,'udc',null,null),(38,'ldc',null,null),(39,'ldc',null,null),
    (40,'sub',null,null),(41,'sub',null,null),(42,'sub',null,null),(43,'sub',null,null),(44,'grd',null,null),(45,'grd',null,null),(46,'drv',null,null),
    (47,'prt',null,date '2023-06-30'),(48,'tgt','mat',date '2024-07-15'),(49,'pgt','phy',date '2025-06-30'),(50,'ldc',null,date '2024-03-31')) v(n, des, subj, left_on);
  insert into public.staff (id, emp_code, name, kind, mobile, designation_id, gender, dob, join_date, email, qualification, salary, address, aadhaar4, active)
  select 'demo_st' || n, 'GV' || lpad(n::text, 3, '0'), name, case when des in ('pri','vp','pgt','tgt','prt') then 'teacher' when des in ('lib','hc','udc','ldc') then 'office' else 'support' end,
    '90000' || lpad(n::text, 5, '0'), 'demo_des_' || des, gender, date '1968-01-01' + floor(random() * 10000)::int, joined, lower(replace(name, ' ', '.')) || n || '@example.com',
    case des when 'pri' then 'M.A, M.Ed, PhD' when 'vp' then 'M.Sc, M.Ed' when 'pgt' then 'Post Graduate, B.Ed' when 'tgt' then 'Graduate, B.Ed' when 'prt' then 'D.El.Ed, CTET'
      when 'lib' then 'B.Lib' when 'sub' then '10th pass' when 'grd' then '10th pass' when 'drv' then 'Heavy licence' else 'Graduate' end,
    salary, (1 + n * 7 % 90) || ', ' || pg_temp.pick(areas) || ', Jaipur', '00' || lpad((n % 100)::text, 2, '0'), left_on is null
  from (select s.*, case when n = 1 then 'Meera Sharma' else pg_temp.pick(case when gender = 'female' then women else men end) || ' ' || pg_temp.pick(lasts) end as name from _staff s order by n) x;

  insert into public.sections (id, class_id, name, teacher_id, room, capacity)
  select 'demo_s' || c || s, 'demo_c' || c, upper(s),
    'demo_st' || case when c <= 5 then 25 + (c - 1) * 2 + (s = 'b')::int when c <= 10 then 13 + (c - 6) * 2 + (s = 'b')::int else 3 + (c - 11) * 2 + (s = 'b')::int end,
    'R' || (c * 100 + case s when 'a' then 1 else 2 end), 40
  from generate_series(1, 12) c, unnest('{a,b}'::text[]) s;

  insert into public.periods (id, name, start_time, end_time, is_break)
  select 'demo_p' || i, n, s, e, b from (values (1,'P1','07:50','08:30',false),(2,'P2','08:30','09:10',false),(3,'P3','09:10','09:50',false),(4,'P4','09:50','10:30',false),
    (5,'Lunch','10:30','11:00',true),(6,'P5','11:00','11:40',false),(7,'P6','11:40','12:20',false),(8,'P7','12:20','13:00',false),(9,'P8','13:00','13:40',false)) p(i, n, s, e, b);

  /* timetable: nobody teaches two classes in the same period */
  create temp table _busy (d int, p int, t int) on commit drop;
  for v_day in 1..6 loop
    foreach v_per in array '{1,2,3,4,6,7,8,9}'::int[] loop
      v_i := 0;
      for v_cls in 1..12 loop
        foreach v_sec in array '{a,b}'::text[] loop
          v_i := v_i + 1;
          /* computer is taught a few periods a week, not every fifth one */
          v_list := case when v_cls between 3 and 5 then '{eng,hin,mat,evs,eng,hin,mat,evs,cs}'::text[]
            when v_cls between 9 and 10 then '{eng,hin,mat,sci,sst,eng,hin,mat,sci,sst,cs}'::text[] else pg_temp.subs(v_cls, v_sec) end;
          v_sub := v_list[1 + (v_day + v_per + v_i) % cardinality(v_list)];
          /* up to class 10: one games and one art period a week, spread so the two teachers are free */
          if v_cls <= 10 and v_per = (array[9,8,7,6])[1 + (v_i - 1) / 6] then
            if v_day = 1 + (v_i - 1) % 6 then v_sub := 'pe'; elsif v_day = 1 + (v_i + 2) % 6 then v_sub := 'art'; end if;
          end if;
          select s.n into v_t from _staff s
          where s.left_on is null and not exists (select 1 from _busy b where b.d = v_day and b.p = v_per and b.t = s.n)
            and case when v_cls <= 5 then s.n = 25 + (v_cls - 1) * 2 + (v_sec = 'b')::int or (v_sub in ('cs','pe','art') and s.subj = v_sub)
                     else s.subj = v_sub or (s.des in ('tgt','pgt') and s.subj not in ('pe','art')) end
          order by (s.subj is not distinct from v_sub) desc, (s.des = case when v_cls >= 11 then 'pgt' else 'tgt' end) desc, s.n limit 1;
          if v_t is not null then insert into _busy values (v_day, v_per, v_t); end if;
          insert into public.timetable (id, section_id, day, period_id, subject_id, teacher_id)
          values ('demo_tt' || v_cls || v_sec || v_day || v_per, 'demo_s' || v_cls || v_sec, v_day::text, 'demo_p' || v_per, 'demo_sub_' || v_sub,
            case when v_t is null then null else 'demo_st' || v_t end);
        end loop;
      end loop;
    end loop;
  end loop;

  insert into public.vehicles (id, number, kind, capacity, driver, driver_mobile) values
    ('demo_v1','RJ14 PA 4101','bus',40,'Ramesh Saini','9000400001'), ('demo_v2','RJ14 PB 4102','van',14,'Salim Khan','9000400002');
  insert into public.routes (id, name, vehicle_id, fee, stops) values
    ('demo_r1','Air Force Colony','demo_v1',600,'Air Force Colony, Cantonment, School'), ('demo_r2','Railway Colony','demo_v1',500,'Railway Colony, Station Road, School'),
    ('demo_r3','Shanti Nagar','demo_v2',400,'Shanti Nagar, Lake Road, School');

  /* children: 288 studying now (12 in every section), 24 who passed class 12 and 8 who moved away */
  create temp table _stu on commit drop as
  select n, (case when (n - 1) % 24 < 12 then 'a' else 'b' end) as sec, (n - 1) / 24 + 1 as cls, 2026 as last_y, null::date as left_on, null::text as why
  from generate_series(1, 288) n
  union all select 288 + n, case when n % 2 = 0 then 'a' else 'b' end, 12, 2022 + (n - 1) / 6, make_date(2023 + (n - 1) / 6, 3, 31), 'Passed Class 12' from generate_series(1, 24) n
  union all select 312 + n, case when n % 2 = 0 then 'a' else 'b' end, 2 + n % 7, 2022 + (n - 1) / 2, make_date(2023 + (n - 1) / 2, 3, 31), 'Parent transferred' from generate_series(1, 8) n;
  alter table _stu add join_y int, add gender text, add first text, add last text, add family int, add ability numeric, add adm int, add roll int;
  update _stu set
    join_y = case when random() < 0.8 then last_y - cls + 1 else last_y - floor(random() * cls)::int end,
    gender = case when random() < 0.47 then 'female' else 'male' end, last = pg_temp.pick(lasts), family = n, ability = (0.45 + random() * 0.5)::numeric;
  update _stu set first = pg_temp.pick(case when gender = 'female' then female else male end);
  for k in 1..28 loop /* brothers and sisters */
    update _stu y set family = o.family, last = o.last from _stu o where y.n = k * 5 and o.n = 150 + k * 4;
  end loop;
  /* numbers go by year of joining; those who have left sit below 101, so 101 onwards are children still here */
  update _stu s set adm = a.r + 100 - (select count(*) from _stu where left_on is not null) from (select n, row_number() over (order by left_on is null, join_y, n) r from _stu) a where a.n = s.n;
  update _stu s set roll = a.r from (select n, row_number() over (partition by cls, sec, left_on is null order by first, last, n) r from _stu) a where a.n = s.n;

  insert into public.guardians (id, name, relation, mobile, email, occupation, address, aadhaar4)
  select 'demo_g' || family, gname || ' ' || last, rel, '90001' || lpad(family::text, 5, '0'), lower(gname || '.' || last) || family || '@example.com', pg_temp.pick(jobs),
    (1 + family * 7 % 90) || ', ' || areas[1 + family % 10] || ', Jaipur', '00' || lpad((family % 100)::text, 2, '0')
  from (select family, last, rel, pg_temp.pick(case when rel = 'mother' then women else men end) as gname
        from (select distinct on (family) family, last, case when random() < 0.25 then 'mother' else 'father' end as rel from _stu order by family) f) g;

  insert into public.students (id, name, section_id, guardian_id, adm_no, roll_no, gender, dob, blood, category, route_id, address, pincode, aadhaar4, pen, apaar, join_date, active)
  select 'demo_stu' || n, first || ' ' || last, 'demo_s' || cls || sec, 'demo_g' || family, adm::text, roll, gender, make_date(last_y - 6 - cls, 4, 1) + floor(random() * 364)::int,
    pg_temp.pick('{A+,A+,B+,B+,O+,O+,AB+,A-,B-,O-,AB-}'), pg_temp.pick('{GEN,GEN,GEN,GEN,GEN,OBC,OBC,OBC,SC,ST,EWS}'),
    case when left_on is null and n % 9 = 4 then 'demo_r' || (1 + n % 3) end,
    (1 + family * 7 % 90) || ', ' || areas[1 + family % 10] || ', Jaipur', '3020' || lpad((1 + family % 20)::text, 2, '0'), '00' || lpad((n % 100)::text, 2, '0'),
    '1000000' || lpad(n::text, 4, '0'), '90000000' || lpad(n::text, 4, '0'), make_date(join_y, 4, 1 + n % 10), left_on is null
  from _stu;

  /* attendance: the last 30 school days (today is left for you to mark) */
  create temp table _days on commit drop as
  select d::date as d from generate_series(today - 60, today - 1, interval '1 day') d
  where extract(dow from d) <> 0 and d::date not in (date '2026-11-24', date '2026-12-25') order by d desc limit 30;
  insert into public.student_attendance (id, student_id, date, status)
  select 'demo_a' || n || '_' || to_char(d, 'MMDD'), 'demo_stu' || n, d,
    case when r < case when n % 23 = 0 then 0.72 else 0.93 end then 'P' when r < 0.96 then 'A' when r < 0.985 then 'L' else 'H' end
  from (select s.n, x.d, random() as r from _stu s cross join _days x where s.left_on is null) q;
  insert into public.staff_attendance (id, staff_id, date, status)
  select 'demo_b' || n || '_' || to_char(d, 'MMDD'), 'demo_st' || n, d, case when r < 0.94 then 'P' when r < 0.97 then 'L' else 'A' end
  from (select s.n, x.d, random() as r from _staff s cross join _days x where s.left_on is null) q;

  /* exams: the annual exam of every past year, PT-1 and half yearly of this year, the annual date sheet for March */
  insert into public.exam_types (id, name, max_marks, order_no) values ('demo_x22','Annual 2022-23',80,1), ('demo_x23','Annual 2023-24',80,2), ('demo_x24','Annual 2024-25',80,3),
    ('demo_x25','Annual 2025-26',80,4), ('demo_xp26','PT-1 2026-27',40,5), ('demo_xh26','Half Yearly 2026-27',80,6), ('demo_x26','Annual 2026-27',80,7);
  insert into public.exam_schedule (id, exam_type_id, class_id, subject_id, date, time)
  select 'demo_es' || x || '_' || c || sub, 'demo_' || x, 'demo_c' || c, 'demo_sub_' || sub, first_day + r + r / 6, '08:00'
  from (select x, first_day, c, sub, (row_number() over (partition by x, c order by sub) - 1)::int as r
        from (values ('xp26', date '2026-07-20'), ('xh26', date '2026-09-14'), ('x26', date '2027-03-08')) e(x, first_day),
          generate_series(1, 12) c, lateral (select distinct unnest(pg_temp.subs(c, 'a') || pg_temp.subs(c, 'b')) as sub) s) q;
  insert into public.marks (id, student_id, exam_type_id, subject_id, score, max_marks)
  select 'demo_m' || s.n || e.id || sub, 'demo_stu' || s.n, e.id, 'demo_sub_' || sub,
    greatest(0, least(e.full_marks, round(e.full_marks * (s.ability + (random()::numeric - 0.5) * 0.24)))), e.full_marks
  from _stu s
  join (values ('demo_x22',2022,80), ('demo_x23',2023,80), ('demo_x24',2024,80), ('demo_x25',2025,80), ('demo_xp26',2026,40), ('demo_xh26',2026,80)) e(id, y, full_marks)
    on e.y between s.join_y and s.last_y and s.cls - (s.last_y - e.y) >= 1
  cross join lateral unnest(pg_temp.subs(s.cls - (s.last_y - e.y), s.sec)) sub;
  insert into public.grades (id, name, min_pct, remark) select 'demo_gr' || a, a, b, c from (values ('A1',91,'Outstanding'),('A2',81,'Excellent'),('B1',71,'Very Good'),
    ('B2',61,'Good'),('C1',51,'Fair'),('C2',41,'Average'),('D',33,'Pass'),('E',0,'Needs Improvement')) g(a, b, c);

  /* fees: collected every quarter; this year some children still owe one or two quarters */
  insert into public.fee_heads (id, name, freq) values ('demo_fh_vvn','Vidyalaya Vikas Nidhi','monthly'), ('demo_fh_tui','Tuition Fee','monthly'),
    ('demo_fh_comp','Computer Fee','monthly'), ('demo_fh_exam','Exam Fee','yearly'), ('demo_fh_adm','Admission Fee','once');
  insert into public.fee_structure (id, class_id, fee_head_id, amount)
  select 'demo_fs' || c || h, 'demo_c' || c, 'demo_fh_' || h, amt from generate_series(1, 12) c,
    lateral (values ('vvn', 500), ('tui', case when c >= 11 then 400 when c >= 9 then 200 end), ('comp', case when c >= 3 then 100 end), ('exam', 100), ('adm', 25)) f(h, amt)
  where amt is not null;
  insert into public.concessions (id, student_id, amount, reason)
  select 'demo_con' || n, 'demo_stu' || n, 3 * pg_temp.monthly(cls), case when gender = 'female' then 'Single girl child' when n % 2 = 0 then 'Staff ward' else 'Merit scholarship' end
  from _stu where left_on is null and n % 29 = 5;
  create temp table _pay on commit drop as
  select s.n, y, qtr, make_date(y + (qtr = 4)::int, (array[4,7,10,1])[qtr], 5 + floor(random() * 15)::int) as d,
    3 * (pg_temp.monthly(s.cls - (s.last_y - y)) + case when s.left_on is null and s.n % 9 = 4 then (array[600,500,400])[1 + s.n % 3] else 0 end)
      + case when qtr = 1 then 100 + case when y = s.join_y then 25 else 0 end else 0 end as amt
  from _stu s cross join generate_series(2022, 2026) y cross join generate_series(1, 4) qtr
  where y between s.join_y and s.last_y and s.cls - (s.last_y - y) >= 1
    and make_date(y + (qtr = 4)::int, (array[4,7,10,1])[qtr], 20) <= today
    and not (y = 2026 and s.left_on is null and ((qtr = 3 and (s.n % 8 = 3 or s.n % 29 = 5)) or (qtr >= 2 and s.n % 19 = 7)));
  insert into public.payments (id, receipt_no, student_id, date, amount, mode, note, cancelled)
  select 'demo_pay' || r, 'R-' || lpad(r::text, 5, '0'), 'demo_stu' || n, d, amt,
    case when m < 0.14 then 'cash' when m < 0.70 then 'upi' when m < 0.97 then 'bank' else 'cheque' end,
    'Quarter ' || qtr || ', ' || y || '-' || right((y + 1)::text, 2), false
  from (select p.*, row_number() over (order by d, n) as r, random() as m from _pay p) q;

  /* salaries: every month from April 2022 to November 2026, a 3% raise each April */
  insert into public.salaries (id, staff_id, month, basic, allowance, deduction, net, paid_date, mode)
  select 'demo_sal' || n || '_' || to_char(m, 'YYYYMM'), 'demo_st' || n, to_char(m, 'YYYY-MM'), b, round(b * 0.4, -2), round(b * 0.1, -2),
    b + round(b * 0.4, -2) - round(b * 0.1, -2), (m + interval '27 days')::date, 'bank'
  from _staff s cross join generate_series(date '2022-04-01', date '2026-11-01', interval '1 month') m
  cross join lateral (select round(s.salary / power(1.03, 2026 - (extract(year from m)::int - (extract(month from m) < 4)::int)), -2) as b) x
  where m >= date_trunc('month', s.joined) and (s.left_on is null or m < s.left_on);

  insert into public.expense_heads (id, name) values ('demo_eh1','Electricity'), ('demo_eh2','Water'), ('demo_eh3','Stationery'), ('demo_eh4','Repairs'), ('demo_eh5','Sports'), ('demo_eh6','Lab material');
  insert into public.expenses (id, date, expense_head_id, amount, paid_to, mode)
  select 'demo_exp' || to_char(m, 'YYYYMM') || h, (m + (h * 4) * interval '1 day')::date, 'demo_eh' || h, round(base * (0.8 + random()::numeric * 0.5), -1), payee, 'bank'
  from generate_series(date '2022-04-01', date '2026-12-01', interval '1 month') m
  cross join (values (1,14000,'Electricity Board'),(2,1800,'Water Department'),(3,4500,'Lotus Stationers'),(4,6000,'City Carpenters'),(5,3500,'Sports Emporium'),(6,5000,'Vigyan Lab Supplies')) e(h, base, payee)
  where h <= 2 or random() < 0.6;

  insert into public.leave_types (id, name, days) values ('demo_lt1','Casual Leave',8), ('demo_lt2','Medical Leave',10), ('demo_lt3','Earned Leave',10);
  insert into public.leaves (id, person, staff_id, leave_type_id, from_date, to_date, reason, status, decided_by)
  select 'demo_lvs' || i, 'staff', 'demo_st' || (1 + i * 7 % 46), 'demo_lt' || (1 + i % 3), f, f + i % 3,
    (array['Family function','Fever','Personal work','Bank work','Child unwell'])[1 + i % 5], case when i % 9 = 0 then 'rejected' else 'approved' end, 'Principal'
  from (select i, date '2022-05-01' + (i * 27) as f from generate_series(1, 60) i) q;
  insert into public.leaves (id, person, student_id, leave_type_id, from_date, to_date, reason, status)
  select 'demo_lvc' || i, 'student', 'demo_stu' || (i * 11), 'demo_lt2', today + i, today + i + 1, (array['Fever','Family wedding','Going to village','Eye check-up'])[i], 'pending' from generate_series(1, 4) i;
  insert into public.leaves (id, person, staff_id, leave_type_id, from_date, to_date, reason, status) values
    ('demo_lvp1','staff','demo_st15','demo_lt1', today + 12, today + 12, 'Family function', 'pending'), ('demo_lvp2','staff','demo_st28','demo_lt3', today + 18, today + 20, 'Travel', 'pending');

  insert into public.events (id, title, date, end_date, kind)
  select 'demo_ev' || y || i, title, make_date(y + (m < 4)::int, m, d), case when len > 0 then make_date(y + (m < 4)::int, m, d) + len end, kind
  from generate_series(2022, 2026) y cross join (values (1,'Summer Break',5,15,45,'holiday'),(2,'Independence Day',8,15,0,'holiday'),(3,'Teachers Day',9,5,0,'event'),(4,'Gandhi Jayanti',10,2,0,'holiday'),
    (5,'Parent-Teacher Meeting',10,17,0,'ptm'),(6,'Science Exhibition',11,14,0,'event'),(7,'Annual Sports Day',12,18,0,'event'),(8,'Winter Break',12,31,10,'holiday'),(9,'Parent-Teacher Meeting',1,16,0,'ptm'),
    (10,'Annual Day',1,22,0,'event'),(11,'Republic Day',1,26,0,'holiday'),(12,'Annual Exam',3,8,12,'exam')) e(i, title, m, d, len, kind);
  insert into public.notices (id, title, body, audience, date, pinned)
  select 'demo_nt' || i, title, body, aud, today - ago, i <= 2 from (values
    (1,'Winter break from 31 December','School reopens on Monday, 11 January.','all',2),
    (2,'Annual exam date sheet is out','Annual exam starts on 8 March. See Date sheet.','all',6),
    (3,'Parent-Teacher Meeting on 16 January','Saturday, 8 am to 12 noon, in the classrooms.','parents',3),
    (4,'Fee for the last quarter','Please pay the January quarter by 20 January.','parents',1),
    (5,'Return library books before the break','Fine is charged after the due date.','students',8),
    (6,'Staff meeting on Friday','2 pm in the staff room.','staff',4),
    (7,'Submit PT-2 question papers','Send papers to the exam in-charge by 15 January.','teachers',5),
    (8,'Science Exhibition results','Class 9B won the first prize. Well done!','all',44),
    (9,'Annual Sports Day','Thank you to all parents for coming.','all',11),
    (10,'Admissions open for 2027-28','Online registration for Class 1 opens in March.','all',20)) n(i, title, body, aud, ago);
  insert into public.homework (id, section_id, subject_id, title, assigned, due, teacher_id)
  select 'demo_hw' || c || s || j, 'demo_s' || c || s, 'demo_sub_' || sub,
    (array['Read the next chapter','Solve the exercise sums','Write a short paragraph','Revise for PT-2','Make a chart'])[1 + (c + j + (s = 'b')::int) % 5],
    today - 1 - j, date '2027-01-11' + j, t.teacher_id
  from generate_series(1, 12) c cross join unnest('{a,b}'::text[]) s cross join generate_series(1, 2) j
  cross join lateral (select (pg_temp.subs(c, s))[1 + (c + j * 2) % cardinality(pg_temp.subs(c, s))] as sub) p
  join public.sections t on t.id = 'demo_s' || c || s;

  insert into public.books (id, title, author, copies, shelf)
  select 'demo_bk' || i, title, author, copies, 'S' || (1 + i % 6) from (values (1,'Panchatantra Stories','Vishnu Sharma',8),(2,'Malgudi Days','R. K. Narayan',6),(3,'The Jungle Book','Rudyard Kipling',4),
    (4,'Wings of Fire','A. P. J. Abdul Kalam',10),(5,'Godan','Premchand',5),(6,'Gitanjali','Rabindranath Tagore',4),(7,'Akbar and Birbal','Folk tales',7),(8,'Discovery of India','Jawaharlal Nehru',3),
    (9,'My Experiments with Truth','M. K. Gandhi',5),(10,'Tenali Raman','Folk tales',6),(11,'Atlas of the World','School Press',3),(12,'Science Is Fun','School Press',5),(13,'Vedic Mathematics','B. K. Tirtha',4),
    (14,'Rashmirathi','Ramdhari Singh Dinkar',3),(15,'The Room on the Roof','Ruskin Bond',5),(16,'Concise English Dictionary','Oxford',6)) b(i, title, author, copies);
  insert into public.issues (id, book_id, student_id, issue_date, due_date, return_date, fine)
  select 'demo_is' || i, 'demo_bk' || (1 + i % 16), sid, f, f + 14, case when i <= 66 then f + 6 + i % 12 end, case when i <= 66 and 6 + i % 12 > 14 then 2 * (i % 12 - 8) else 0 end
  from (select q.i, st.id as sid, greatest(q.first_day, st.join_date + 40) as f
        from (select i, case when i <= 66 then date '2022-07-01' + i * 23 else today - (i - 66) * 3 end as first_day from generate_series(1, 76) i) q
        join public.students st on st.id = 'demo_stu' || (25 + q.i * 3)) x;

  insert into public.items (id, name, unit, qty, min_qty)
  select 'demo_it' || i, name, unit, qty, low from (values (1,'Chalk box','box',6,10),(2,'Duster','pcs',30,10),(3,'Attendance register','pcs',60,25),(4,'Football','pcs',8,4),(5,'First-aid kit','pcs',5,3),
    (6,'Student desk','pcs',520,480),(7,'Computer','pcs',42,40),(8,'Microscope','pcs',12,8),(9,'Projector','pcs',9,6),(10,'Cricket bat','pcs',3,5)) t(i, name, unit, qty, low);
  insert into public.stock_moves (id, item_id, date, qty, note) values ('demo_mv1','demo_it1', today - 9, -6, 'Given to classrooms'), ('demo_mv2','demo_it3', today - 40, 40, 'New purchase'),
    ('demo_mv3','demo_it7', today - 200, 10, 'New computer lab'), ('demo_mv4','demo_it10', today - 20, -2, 'Broken in practice'), ('demo_mv5','demo_it6', today - 280, 40, 'New desks');

  insert into public.complaints (id, title, body, student_id, status, reply) values
    ('demo_cp1','Bus comes late','The Air Force Colony bus was late three times this week.','demo_stu13','open',null),
    ('demo_cp2','Water cooler not working','The cooler near Class 6 is not giving cold water.','demo_stu125','progress','Technician has been called.'),
    ('demo_cp3','Lost water bottle','A blue bottle was left in the playground.','demo_stu40','closed','Found. Please collect it from the office.'),
    ('demo_cp4','Fan noise in classroom','The fan in room 801 makes a loud noise.','demo_stu176','closed','Repaired on the same day.');
  insert into public.enquiries (id, child_name, parent_name, mobile, class_id, date, source, status, followup)
  select 'demo_eq' || i, pg_temp.pick(case when i % 2 = 0 then female else male end) || ' ' || ln, pg_temp.pick(men) || ' ' || ln, '90002' || lpad(i::text, 5, '0'),
    'demo_c' || case when i <= 10 then 1 else 1 + i % 9 end, today - i * 3, (array['walkin','phone','online','reference'])[1 + i % 4], (array['new','followup','followup','admitted','closed'])[1 + i % 5], today + i
  from (select i, pg_temp.pick(lasts) as ln from generate_series(1, 14) i) q;
  insert into public.visitors (id, name, mobile, purpose, meet, date, in_time, out_time)
  select 'demo_vs' || i, pg_temp.pick(case when i % 3 = 0 then women else men end) || ' ' || pg_temp.pick(lasts), '90003' || lpad(i::text, 5, '0'),
    (array['Admission enquiry','Fee payment','Book delivery','Meet class teacher','Repair work','TC request'])[1 + i % 6], (array['Office','Principal','Library','Class teacher'])[1 + i % 4],
    today - i / 2, to_char(time '09:00' + i * interval '17 minutes', 'HH24:MI'), to_char(time '09:25' + i * interval '17 minutes', 'HH24:MI')
  from generate_series(1, 12) i;
  insert into public.certificates (id, student_id, kind, number, date, reason)
  select 'demo_tc' || n, 'demo_stu' || n, 'tc', 'TC-' || extract(year from left_on) || '-' || lpad((n - 288)::text, 3, '0'), left_on, why from _stu where left_on is not null;
  insert into public.certificates (id, student_id, kind, number, date, reason)
  select 'demo_cf' || i, 'demo_stu' || (i * 31), case when i % 3 = 0 then 'character' else 'bonafide' end, 'C-2026-' || lpad(i::text, 3, '0'), today - i * 19,
    (array['Bank account','Passport','Scholarship form'])[1 + i % 3] from generate_series(1, 8) i;
  insert into public.documents (id, student_id, kind, title, image)
  select 'demo_doc' || i, 'demo_stu' || i, 'birth', 'Birth certificate (sample)',
    'data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22320%22%20height%3D%22200%22%3E%3Crect%20width%3D%22320%22%20height%3D%22200%22%20fill%3D%22%23eef0fb%22%2F%3E%3Ctext%20x%3D%22160%22%20y%3D%22105%22%20font-size%3D%2222%22%20text-anchor%3D%22middle%22%3ESample%20document%3C%2Ftext%3E%3C%2Fsvg%3E'
  from generate_series(1, 6) i;
end $demo$;

select (select count(*) from public.students) as students, (select count(*) from public.students where active) as studying, (select count(*) from public.staff) as staff,
  (select count(*) from public.guardians) as parents, (select count(*) from public.payments) as receipts, (select count(*) from public.marks) as marks,
  (select count(*) from public.student_attendance) as attendance, (select count(*) from public.salaries) as salaries;
