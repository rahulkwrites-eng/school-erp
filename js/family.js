/* family.js - admission on one form: the child, father, mother and guardian, brothers and sisters.
   Every person keeps their own record, and their own login; the child points at them. */
(function (g) {
  'use strict';
  const { h, btn, clear, beep, modal, oops, tell, confirm, toast, saved, confetti, form, title, icon } = g.UI;
  const { t } = g.I18N;
  const S = g.SCHEMA, DB = g.DB, U = g.U, C = g.Calc, Auth = g.Auth;

  /* where each person stands on the child's record */
  const SLOTS = [['father', 'father_id', '👨'], ['mother', 'mother_id', '👩'], ['guardian', 'local_guardian_id', '🧓']];
  /* shown under "more details" of a person */
  const MORE = ['mobile2', 'email', 'qualification', 'occupation', 'job_title', 'income', 'office_address', 'office_phone', 'aadhaar4', 'pan', 'photo'];
  /* about the home, not about the child alone: these have places of their own on the form */
  const SECOND = ['emergency_name', 'emergency_relation', 'emergency_mobile', 'pickup'];
  const HOME = ['lives_with', 'staff_parent_id', ...SECOND];
  const LINKS = ['guardian_id', 'father_id', 'mother_id', 'local_guardian_id', 'family_id'];
  /* the papers asked for at admission, and those a parent or a member of staff is asked for */
  const PAPERS = {
    student: ['birth', 'transfer', 'marksheet', 'caste', 'income', 'medical', 'address', 'aadhaar', 'other'],
    guardian: ['idproof', 'address', 'aadhaar', 'pan', 'income', 'other'],
    staff: ['idproof', 'address', 'qualification', 'experience', 'aadhaar', 'pan', 'medical', 'other']
  };

  const plain = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  /* whole years from a birth date to today */
  const years = d => { const today = U.today(); return Number(today.slice(0, 4)) - Number(d.slice(0, 4)) - (today.slice(5) < d.slice(5) ? 1 : 0); };
  const classOf = s => title('sections', DB.get('sections', s.section_id));
  /* the class stays beside the name's last word: "2-A" never breaks over two lines */
  const kidLine = s => s.name + '\u00a0·\u00a0' + classOf(s).replace(/-/g, '-\u2060');
  /* a parent sees only their own details, never the other parent's */
  const mayShow = p => !!p && (Auth.user.role !== 'parent' || p.id === Auth.user.guardian_id);

  /* Who stands where. A child saved before there were three places has only a first contact,
     who is put where their relation says (or in a free place, so that nobody drops out). */
  function slots(s) {
    const out = {};
    for (const [slot, col] of SLOTS) out[slot] = (s[col] && DB.get('guardians', s[col])) || null;
    const main = s.guardian_id && DB.get('guardians', s.guardian_id);
    if (main && !SLOTS.some(([, col]) => s[col] === main.id)) {
      const free = [main.relation, 'guardian', 'mother', 'father'].find(k => k in out && !out[k]);
      if (free) out[free] = main;
    }
    return out;
  }

  /* brothers and sisters: joined by hand, or with a parent in common */
  function siblings(s) {
    const mine = new Set(C.parentIds(s));
    return DB.all('students').filter(x => x.id !== s.id &&
      ((s.family_id && x.family_id === s.family_id) || C.parentIds(x).some(id => mine.has(id))));
  }
  const childrenOf = (guardianId, but) => DB.all('students').filter(x => x.id !== but && C.isParentOf(x, guardianId));

  /* ---------- can two children be brother and sister? ---------- */
  const samePerson = (a, b) => (!!a.id && a.id === b.id) || (!!a.mobile && a.mobile === b.mobile && plain(a.name) === plain(b.name));
  /* only the number or only the name is alike: it may well be one person, but somebody has to say so */
  const maybeSame = (a, b) => samePerson(a, b) || (!!a.mobile && a.mobile === b.mobile) || (!!a.name && plain(a.name) === plain(b.name));
  /* 'yes', 'ask' or 'no', from the father, mother and guardian of each. A father or mother in common makes
     them family; two different fathers and two different mothers never do, nor do two children with nobody
     alike between them. */
  function kin(a, b) {
    const all = x => SLOTS.map(([s]) => x[s]).filter(Boolean);
    const meet = test => all(a).some(p => all(b).some(q => test(p, q)));
    const both = ['father', 'mother'].filter(s => a[s] && b[s]);
    if (both.some(s => samePerson(a[s], b[s]))) return 'yes';
    if (both.length && !both.some(s => maybeSame(a[s], b[s]))) return 'no';
    if (!both.length && meet(samePerson)) return 'yes';
    return meet(maybeSame) || !all(a).length || !all(b).length ? 'ask' : 'no';
  }
  /* the two side by side, so that whoever links them sees who the parents are */
  const parentsSaid = people => SLOTS.filter(([s]) => people[s]).map(([s]) => t('o_' + s) + ' ' + people[s].name + (people[s].mobile ? ' (' + g.UI.maskMobile(people[s].mobile) + ')' : '')).join(', ') || '—';
  const kinRows = rows => h('div', { class: 'kin' }, rows.map(([who, people]) => h('p', null, h('strong', null, who + ': '), parentsSaid(people))));

  /* give these children, and whoever already shares a mark with them, one family mark */
  async function join(list) {
    const marks = [...new Set(list.map(s => s.family_id).filter(Boolean))];
    const everyone = new Map(list.map(s => [s.id, s]));
    DB.all('students').forEach(s => { if (marks.includes(s.family_id)) everyone.set(s.id, s); });
    const mark = marks[0] || U.uid();
    for (const s of everyone.values()) if (s.family_id !== mark) await DB.update('students', s.id, { family_id: mark });
  }

  /* ---------- papers ---------- */
  /* The papers of one child, parent or member of staff: those already there, and a button for each still missing.
     `owner` is { student_id } and so on; while the person is not saved yet it is null, and pictures wait in `pending`.
     A family cannot put a paper in itself: with `ask` ({ student_id, guardian_id }) it sends it to the school to agree to. */
  function docsBox({ owner, kinds, pending, after, ask }) {
    const Sc = g.Screens;
    const box = h('div', { class: 'docs' });
    const asking = !!ask && g.Requests.mayAskDoc(ask);
    const can = { c: Sc.can('documents', 'c') || asking, u: Sc.can('documents', 'u'), d: Sc.can('documents', 'd') };
    const label = d => t('o_' + d.kind) + (d.title ? ' · ' + d.title : '');
    const done = () => { paint(); if (after) after(); };
    const add = kind => g.Photo.menu({ title: t('o_' + kind), value: '', square: false, onChange: async v => {
      if (!v) return;
      if (asking) await g.Requests.askDoc(ask, kind, v);
      else if (owner) { await DB.insert('documents', Object.assign({}, owner, { kind, image: v })); saved(); } else pending.push({ kind, image: v });
      done();
    } });
    /* a family may look at a paper on record, and ask for it to be taken away */
    const look = (d, image) => modal({ title: label(d), wide: true, body: h('img', { class: 'photoview', src: image, alt: label(d) }), actions: [
      { icon: '🗑️', label: t('askRemove'), kind: 'danger', id: 'askRemove', run: async () => {
        if (!(await confirm(t('askRemove'), label(d), { icon: '🗑️', danger: true, yes: t('sendRequest'), yesIcon: '📨' }))) return false;
        await g.Requests.askRemoveDoc(ask, d);
        done();
      } },
      { icon: '👍', label: t('ok'), kind: 'primary' }] });
    const open = async d => {
      const image = d.id ? await DB.picture('documents', d.id, 'image') : d.image;
      if (!image) return toast(t('errNetwork'), '📡');
      if (d.id && asking) return look(d, image);
      if (d.id && !can.u) return g.Photo.view(image, label(d));
      g.Photo.menu({ title: label(d), value: image, square: false, keep: !!d.id && !can.d, onChange: async v => {
        if (!d.id) { if (v) d.image = v; else pending.splice(pending.indexOf(d), 1); }
        else if (v) await DB.update('documents', d.id, { image: v });
        else await DB.remove('documents', d.id);
        saved(); done();
      } });
    };
    function paint() {
      const there = owner ? Sc.scoped('documents', DB.live('documents')).filter(x => Object.keys(owner).every(k => x[k] === owner[k])) : [];
      const all = there.concat(pending || []);
      /* papers sent and not answered yet */
      const sent = asking ? g.Requests.waitingDocs(ask).filter(r => r.kind === 'document').map(r => ({ r, kind: g.Requests.docOf(r) })) : [];
      clear(box).append(...all.map(d => h('button', { type: 'button', class: 'docchip has', 'data-doc': d.kind, onclick: () => { beep('click'); open(d); } }, '✅ ' + label(d))),
        ...sent.map(x => h('button', { type: 'button', class: 'docchip wait', 'data-wait': x.kind, onclick: () => { beep('click'); g.Requests.open(x.r, done); } }, '⏳ ' + t('o_' + x.kind))),
        ...(can.c ? kinds.filter(k => k === 'other' || !all.concat(sent).some(d => d.kind === k))
          .map(k => h('button', { type: 'button', class: 'docchip', 'data-add': k, onclick: () => { beep('click'); add(k); } }, '＋ ' + t('o_' + k))) : []));
      if (!box.firstChild) box.append(h('span', { class: 'note' }, t('noDocs')));
    }
    paint();
    return box;
  }

  /* the same, shut away behind one line that says how many are there */
  function docsFold(opts) {
    const label = h('span');
    let box = null;
    const count = () => { const n = box.querySelectorAll('.has').length; label.textContent = t('documents') + (n ? ' · ' + n : ''); };
    box = docsBox(Object.assign({}, opts, { after: count }));
    count();
    return h('details', { class: 'fpart papers' }, h('summary', null, icon('📎'), label), box);
  }

  /* ---------- the one form ---------- */
  const field = (entity, n) => S.E[entity].fields.find(f => f.n === n);
  /* nothing in a person's part is required until it is the first contact or something is written in it */
  const loose = n => Object.assign({}, field('guardians', n), { r: 0 });
  function personFields(slot) {
    return ['name', 'mobile'].concat(slot === 'guardian' ? ['kinship'] : []).map(loose)
      .concat({ type: 'head', label: t('moreDetails') }, MORE.map(loose), { type: 'head', end: true });
  }
  const classNameOf = id => (DB.get('classes', id) || {}).name || '';
  /* the child's boxes, in their parts; the permanent address can be copied from the present one. The class is
     picked first and offers its sections; board numbers are asked from class 9, or when already written. */
  function childFields(hidden, had) {
    const list = S.E.students.fields.filter(f => !LINKS.includes(f.n) && !HOME.includes(f.n) && !['consent', 'consent_date', 'photo'].includes(f.n));
    const out = [];
    let part = '';
    for (const f of list) {
      if ((f.part || '') !== part) {
        if (part) out.push({ type: 'head', end: true });
        part = f.part || '';
        if (part) out.push({ type: 'head', label: t(part) });
      }
      if (f.n === 'perm_address' && !hidden.includes('address')) out.push({ n: 'same_address', type: 'bool', l: 'sameAddress' });
      if (f.n === 'section_id') out.push({ n: 'class_id', type: 'ref', ref: 'classes', l: 'class', r: 1, order: c => Number(c.order_no) || 0 });
      const board = f.n === 'board_reg_no' ? 'reg' : f.n === 'board_roll_no' ? 'roll' : '';
      out.push(board ? Object.assign({}, f, { showIf: ['class_id', v => !!had[f.n] || C.boardNumbers(classNameOf(v))[board]] }) : f);
    }
    if (part) out.push({ type: 'head', end: true });
    out.push(field('students', 'photo'));
    return out;
  }
  const written = values => Object.values(values).some(v => v !== '' && v !== false && v !== undefined && v !== null);
  /* a part that opens when it is tapped, with the cursor in its first empty box; the name written in it shows on top */
  function fold(slot, ic, name, open, ...inside) {
    const summary = h('summary', null, icon(ic), name);
    const el = h('details', { class: 'fpart big', 'data-slot': slot, open }, summary, ...inside);
    summary.addEventListener('click', () => setTimeout(() => {
      const first = el.open && [...el.querySelectorAll('input:not([type="checkbox"]), textarea')].find(x => !x.value && !x.disabled);
      if (first) first.focus();
    }, 0));
    return el;
  }
  /* what differs from the record; with onlyEmpty, only what the record does not have yet */
  function changes(rec, values, onlyEmpty) {
    const patch = {};
    for (const [k, v] of Object.entries(values)) {
      const had = rec[k] === undefined || rec[k] === null ? '' : rec[k];
      if (String(had) === String(v) || (onlyEmpty && had !== '')) continue;
      patch[k] = v;
    }
    return patch;
  }
  /* a member of staff as a parent: what the school already knows about them */
  async function staffInfo(id) {
    let s = DB.get('staff', id);
    if ((!s || !s.mobile) && DB.remote) { try { s = await DB.remote.staffContact(id); } catch (e) { s = null; } }
    if (!s || !s.mobile) return null;
    return { name: s.name, mobile: s.mobile, gender: s.gender, email: s.email, qualification: s.qualification, job_title: (DB.get('designations', s.designation_id) || {}).name || '', photo: s.photo };
  }

  function edit(rec, after, opt) {
    const Sc = g.Screens;
    opt = opt || {};
    const isNew = !rec;
    const hook = Sc.HOOKS.students;
    const rules = Sc.formRules('students', rec);
    const preset = opt.preset || {};
    const start = rec ? Object.assign({}, rec) : Object.assign({}, hook.defaults(), rules.fixed, preset);
    delete start.newParent;
    if (!rec) for (const f of S.E.students.fields) if (start[f.n] === undefined && f.d !== undefined) start[f.n] = f.d;
    /* this form makes one child: a second Save finds the first one under the same number */
    const newId = isNew ? U.uid() : '';
    const selfId = rec ? rec.id : newId;
    const canLogin = !!DB.remote && Sc.isBoss();
    const mayPaper = Sc.can('documents', 'c') && !S.withheld(Auth.user, 'documents');
    const school = DB.school();

    /* ----- the child ----- */
    start.same_address = !!(start.address && start.perm_address === start.address && (start.perm_pincode || '') === (start.pincode || ''));
    const inClass = (sectionId, classId) => (DB.get('sections', sectionId) || {}).class_id === classId;
    start.class_id = (DB.get('sections', start.section_id) || {}).class_id || '';
    /* the roll number the app gives: a child stays on theirs until they change section */
    const rollFor = sectionId => {
      const now = rec && (DB.get('students', rec.id) || rec);
      if (now && sectionId === (now.section_id || '') && (now.roll_no || now.active === false)) return now.roll_no || '';
      return sectionId ? C.nextRoll(DB.all('students').filter(s => s.id !== selfId), sectionId) : '';
    };
    if (isNew) start.roll_no = rollFor(start.section_id);
    const openClass = c => DB.all('sections').some(s => s.class_id === c.id && g.Modules.takesNew(s));
    const openRef = Sc.openFor('students');
    const given = () => t(isNew ? 'autoNumber' : 'autoNumberKept');
    /* a section that is not there yet is made from here */
    const addSection = () => {
      const cls = child.get('class_id'), had = new Set(DB.all('sections').map(s => s.id));
      g.Modules.addSections(cls, () => { DB.all('sections').filter(s => !had.has(s.id) && (!cls || s.class_id === cls)).reverse().forEach(s => child.add('section_id', s.id, g.Modules.sectionName(s.id))); });
    };
    const child = form(childFields(rules.hide, rec || {}), start, { isNew, hide: rules.hide, scope: Sc.scopeFor(), adders: Sc.can('sections', 'c') && !DB.pastYear() ? { section_id: addSection } : undefined,
      open: (f, r) => (f.n === 'class_id' ? openClass(r) : openRef(f, r)),
      /* the birth date is said back in words, with the age, so that a slip is seen at once */
      say: { dob: v => g.I18N.dateWords(v) + ' · ' + t('ageYears', { n: years(v) }), adm_no: given, roll_no: given } });
    child.el.dataset.part = 'child';
    /* the app gives these two; whoever may change them does it for the whole class at once */
    child.hold('adm_no', true);
    child.hold('roll_no', true);
    if (rec && child.part('roll_no') && g.Numbers.mayOpen(rec.section_id)) child.part('roll_no').append(btn('🔢', t('numbersBtn'), () => {
      beep('click');
      g.Numbers.open(() => { child.set('adm_no', (DB.get('students', rec.id) || rec).adm_no); check(); }, rec.section_id);
    }, 'link', { id: 'formNumbers' }));
    /* the class picked offers its own sections, the one with the fewest children ready chosen */
    let classNow = start.class_id;
    child.narrow('section_id', id => !classNow || inClass(id, classNow));
    function place() {
      const cls = child.get('class_id');
      if (cls !== classNow) {
        classNow = cls;
        child.narrow('section_id', id => !cls || inClass(id, cls));
        const best = rec && inClass(rec.section_id, cls) ? rec.section_id : (C.roomiest(g.Modules.openSections().filter(s => s.class_id === cls), DB.all('students')) || {}).id;
        if (cls && best) child.set('section_id', best);
      }
      child.set('roll_no', rollFor(child.get('section_id')));
    }
    function sameAddress() {
      const on = !!child.get('same_address');
      if (on) { child.set('perm_address', child.get('address')); child.set('perm_pincode', child.get('pincode')); }
      child.hold('perm_address', on); child.hold('perm_pincode', on);
    }

    /* ----- whom to call, where the child lives, a parent who works here ----- */
    const before = slots(start);
    const newParent = preset.newParent || null;
    const mainBefore = SLOTS.map(([s]) => s).find(s => before[s] && before[s].id === start.guardian_id) || (newParent && newParent.slot) || 'father';
    /* which of the three the member of staff is, worked out from the number on record */
    const staffNow = start.staff_parent_id && DB.get('staff', start.staff_parent_id);
    const relNow = staffNow ? SLOTS.map(([s]) => s).find(s => before[s] && (before[s].mobile === staffNow.mobile || plain(before[s].name) === plain(staffNow.name))) || '' : '';
    const top = form([
      { n: 'first', type: 'select', l: 'firstContact', opts: ['father', 'mother', 'guardian'], r: 1, d: 'father' },
      field('students', 'lives_with'),
      field('students', 'staff_parent_id'),
      { n: 'staff_relation', type: 'select', l: 'staffRelation', opts: ['father', 'mother', 'guardian'], showIf: ['staff_parent_id', v => !!v] }
    ], Object.assign({}, start, { first: mainBefore, staff_relation: relNow }),
    { isNew, hide: rules.hide, open: Sc.openFor('students'), refList: f => (f.n === 'staff_parent_id' && DB.remote && DB.remote.staffList) || null });
    top.el.dataset.part = 'top';

    const second = form(SECOND.map(n => field('students', n)), start, { isNew, hide: rules.hide, free: true });
    second.el.dataset.part = 'second';
    second.prefix = t('secondContact');
    const secondName = h('span');
    const secondPart = fold('second', '📞', secondName, false, second.el);

    const last = form([field('students', 'consent')], start, { isNew, hide: rules.hide });
    last.el.dataset.part = 'last';

    /* ----- father, mother, guardian ----- */
    const person = {};   /* slot -> { record, form, part, fromSibling, fromStaff, pending, must } */
    const holder = {};   /* slot -> the place on screen */
    const want = {};     /* logins ticked */
    const childPapers = [];
    let chosen = null;   /* a brother or sister picked on this form */
    let agreed = '';     /* ... whose parents somebody has said are these, though not clearly the same */
    const cut = new Set(); /* saved people somebody has already agreed to take off this child */
    const staffRecs = new Map();   /* member of staff picked -> what the school's record says of them */

    function makePerson(slot, record, typed, from) {
      const ic = SLOTS.find(x => x[0] === slot)[2];
      const hide = record ? Sc.formRules('guardians', record).hide : [];
      const f = form(personFields(slot), Object.assign({}, typed || {}, record || {}, { relation: slot }), { isNew: !record, hide, free: true });
      f.prefix = t('o_' + slot);
      const others = record ? childrenOf(record.id, selfId) : [];
      /* one tap by mistake must not empty the box: ask first */
      const drop = record ? btn('✂️', t('notThisPerson'), async () => {
        beep('click');
        if (!(await confirm(t('dropAsk', { name: record.name }), t('dropNote'), { icon: '✂️', yes: t('remove'), yesIcon: '✂️', no: t('cancel'), danger: true }))) return;
        cut.add(record.id);
        makePerson(slot, null); check();
      }, 'link drop') : null;
      const old = person[slot];
      const pending = old && !record ? old.pending : [];
      /* the guardian's part stays shut until it is tapped, or until it is needed */
      const name = h('span');
      /* said when the staff member picked for this place is somebody else than the one written here.
         Built once: a button made again while it is being tapped would miss the tap */
      const clashText = h('p');
      const clash = h('div', { class: 'note warn clash', role: 'alert', hidden: true }, clashText,
        h('div', { class: 'actions start' }, btn('🧑‍🏫', t('staffUse'), () => { beep('click'); useStaff(); }, 'soft small', { 'data-use-staff': slot })));
      /* a parent already on record can be picked instead of typed again */
      const choose = !record && Sc.can('guardians', 'r') ? g.UI.lookup({ label: t('pickExisting'), aria: t('pickExisting'), inputId: 'pick-' + slot,
        items: () => DB.all('guardians').filter(x => x.active !== false && x.relation === slot).map(x => ({ id: x.id, name: x.name, sub: childrenOf(x.id, selfId).map(kidLine).join(', ') || g.UI.maskMobile(x.mobile), more: x.mobile })),
        onpick: id => { if (!id) return; setTimeout(() => { makePerson(slot, DB.get('guardians', id)); person[slot].box.open = true; check(); }, 0); } }) : null;
      const box = fold(slot, ic, name, !!typed || (old ? old.box.open : false) || (slot !== 'guardian' && !!record),
        others.length ? h('p', { class: 'note' }, '👨‍👩‍👧 ' + t('alsoParentOf', { names: others.map(kidLine).join(', ') })) : null,
        clash,
        choose ? choose.el : null,
        f.el,
        mayPaper ? docsFold({ owner: record ? { guardian_id: record.id } : null, kinds: PAPERS.guardian, pending }) : null,
        drop ? h('div', { class: 'actions start' }, drop) : null);
      person[slot] = { record, form: f, box, name, pending, clash, clashText, fromSibling: from === 'sibling', fromStaff: from === 'staff' };
      f.onchange = () => check();
      f.onenter = () => submit();
      clear(holder[slot]).append(box);
    }
    for (const [slot] of SLOTS) {
      holder[slot] = h('div');
      makePerson(slot, before[slot], newParent && newParent.slot === slot ? { name: newParent.name, mobile: newParent.mobile } : null);
    }

    /* until somebody picks who is called first, it is the father, or else whoever has been written down */
    let firstChosen = !isNew || !!newParent;
    for (const ev of ['input', 'change']) top.el.addEventListener(ev, e => { if (e.target.dataset.field === 'first') firstChosen = true; }, true);

    /* the first contact (and the guardian a child lives with) must have a name and a number; their part opens */
    function needs() {
      if (!firstChosen) top.set('first', SLOTS.map(([s]) => s).find(s => written(person[s].form.values())) || 'father');
      const first = top.get('first'), lives = top.get('lives_with');
      for (const [slot] of SLOTS) {
        const p = person[slot];
        const must = slot === first || (slot === 'guardian' && lives === 'guardian');
        const some = written(p.form.values());
        p.form.need('name', must || some);
        p.form.need('mobile', must);
        if (must && !p.must) p.box.open = true;
        p.must = must;
        const who = p.form.get('name');
        p.name.textContent = t('o_' + slot) + (who ? ' · ' + who : '') + (slot === first ? ' · 📞 ' + t('firstContact') : '');
      }
      secondName.textContent = t('secondContact') + (second.get('emergency_name') ? ' · ' + second.get('emergency_name') : '');
      const any = ['emergency_name', 'emergency_relation', 'emergency_mobile'].some(n => second.get(n));
      second.need('emergency_name', any);
      second.need('emergency_mobile', any);
      top.need('staff_relation', !!top.get('staff_parent_id'));
      /* a child who lives with a guardian: that guardian gets a login, unless the box is unticked again */
      if (lives === 'guardian' && want.guardian === undefined) want.guardian = true;
    }

    /* a parent who works at the school: their part is filled from the staff record and they are called first */
    let staffFilled = relNow ? start.staff_parent_id + '|' + relNow : '';
    const staffData = s => {
      const data = { name: s.name, mobile: s.mobile, email: s.email, qualification: s.qualification, job_title: s.job_title, photo: s.photo, office_address: school.address || '', office_phone: school.phone || '' };
      for (const k of Object.keys(data)) if (!data[k]) delete data[k];
      return data;
    };
    async function fillStaff() {
      const id = top.get('staff_parent_id'), rel = top.get('staff_relation');
      if (id && !staffRecs.has(id)) {
        staffRecs.set(id, null);
        const s = await staffInfo(id);
        if (!s) return;
        staffRecs.set(id, s);
        /* a saved staff child whose relation could not be worked out before: the number says which */
        if (!rel && id === start.staff_parent_id) {
          const found = SLOTS.map(([x]) => x).find(x => person[x].form.get('mobile') === s.mobile);
          if (found) { staffFilled = id + '|' + found; top.set('staff_relation', found); }
        }
        return check(); /* comes back here with the record at hand */
      }
      const key = id && rel ? id + '|' + rel : '';
      if (key === staffFilled) return;
      const s = staffRecs.get(id);
      if (key && !s) return; /* still on its way */
      staffFilled = key;
      for (const [slot] of SLOTS) if (person[slot].fromStaff && !person[slot].record) makePerson(slot, null);
      if (!key) return check();
      const p = person[rel];
      if (!p.record) {
        const v = p.form.values();
        if (!written(v)) makePerson(rel, null, staffData(s), 'staff');
        /* details are added only to the same person, never to somebody else written there */
        else if ((!v.name || plain(v.name) === plain(s.name)) && (!v.mobile || v.mobile === s.mobile)) for (const [k, x] of Object.entries(staffData(s))) p.form.fill(k, x);
      }
      firstChosen = true;
      top.set('first', rel);
      person[rel].box.open = true;
      check();
    }
    /* the staff member picked has to be the one written in that place: the record says who they are */
    function staffProblem() {
      const rel = top.get('staff_relation'), id = top.get('staff_parent_id'), s = staffRecs.get(id);
      if (!rel || !s) return null;
      if ((rel === 'father' && s.gender === 'female') || (rel === 'mother' && s.gender === 'male')) return { kind: 'sex', slot: rel, rec: s };
      const v = Object.assign({}, person[rel].record || {}, person[rel].form.values());
      return plain(v.name) === plain(s.name) && v.mobile === s.mobile ? null : { kind: 'other', slot: rel, rec: s };
    }
    /* put the member of staff where somebody else was written */
    function useStaff() {
      const rel = top.get('staff_relation'), s = staffRecs.get(top.get('staff_parent_id'));
      if (!rel || !s) return;
      const p = person[rel];
      /* the same number is the same person, spelled another way; another number is another person */
      if (p.form.get('mobile') === s.mobile) p.form.set('name', s.name);
      else makePerson(rel, null, staffData(s), 'staff');
      person[rel].box.open = true;
      check();
    }

    /* ----- brother or sister ----- */
    const known = rec ? siblings(rec) : [];
    const sibNote = h('p', { class: 'note', role: 'status', hidden: true });
    let sibling = null, pick = null;
    if (!known.length) {
      const mates = DB.live('students').filter(s => s.id !== selfId).map(s => [s.id, kidLine(s) + ' · ' + s.adm_no]).sort((a, b) => a[1].localeCompare(b[1], undefined, { numeric: true }));
      pick = h('select', { id: 'sibPick', onchange: () => take(pick.value) }, h('option', { value: '' }, t('choose')), mates.map(([v, l]) => h('option', { value: v }, l)));
      sibling = h('div', { class: 'stack' }, h('div', { class: 'fld always' }, h('div', { class: 'box' }, pick, h('label', { for: 'sibPick' }, t('siblingPick')))), sibNote);
    } else sibling = h('p', { class: 'note' }, '👫 ' + t('siblings') + ': ' + known.map(kidLine).join(', '));

    /* who is written on the form; with `own`, leaving out what came over from a brother or sister */
    function peopleNow(own) {
      const out = {};
      for (const [slot] of SLOTS) {
        const p = person[slot];
        if (own && p.fromSibling) continue;
        const v = p.form.values();
        if (written(v)) out[slot] = { id: p.record && p.record.id, name: v.name, mobile: v.mobile };
      }
      return out;
    }

    /* the parents of the child picked come over, wherever nothing was written by hand - but only when
       those already on the form can be that child's parents too */
    let turn = 0;
    async function take(id) {
      const mine = peopleNow(true), now = ++turn;
      let next = id ? DB.get('students', id) : null;
      const verdict = next && Object.keys(mine).length ? kin(mine, slots(next)) : '';
      if (verdict === 'no' || verdict === 'ask') {
        const rows = kinRows([[child.get('name') || t('o_student'), mine], [next.name, slots(next)]]);
        const yes = verdict === 'ask' && await confirm(t('sibAsk'), rows, { icon: '👫', yes: t('sibYes'), no: t('cancel') });
        if (now !== turn) return;
        if (yes) agreed = next.id;
        else {
          if (verdict === 'no') oops(t('sibNo'), rows);
          next = null;
          pick.value = '';
        }
      }
      chosen = next;
      const theirs = chosen ? slots(chosen) : {};
      for (const [slot] of SLOTS) {
        const now = person[slot];
        const typedByHand = !now.fromSibling && !now.record && written(now.form.values());
        if (before[slot] || typedByHand) continue;
        if (theirs[slot]) makePerson(slot, theirs[slot], null, 'sibling');
        else if (now.fromSibling) makePerson(slot, null);
      }
      if (chosen) {
        for (const n of ['address', 'pincode', 'perm_address', 'perm_pincode', 'route_id', 'religion', 'category', 'mother_tongue']) if (chosen[n] && !rules.hide.includes(n)) child.fill(n, chosen[n]);
        if (chosen.address && chosen.perm_address === chosen.address) child.set('same_address', true);
        for (const n of SECOND) if (chosen[n]) second.fill(n, chosen[n]);
        if (chosen.lives_with) top.fill('lives_with', chosen.lives_with);
        const first = SLOTS.map(([s]) => s).find(s => theirs[s] && theirs[s].id === chosen.guardian_id);
        if (first) { firstChosen = true; top.set('first', first); }
      }
      check();
    }

    /* ----- logins ----- */
    const loginBox = h('div', { class: 'logins' });
    const filled = slot => written(person[slot].form.values());
    function paintLogins() {
      if (!canLogin) return;
      const users = DB.all('users');
      const row = (key, label, has) => (has ? h('p', { class: 'had' }, '✅ ' + label + ' · ' + has.username)
        : h('label', { class: 'fld switch' }, h('input', { type: 'checkbox', 'data-login': key, checked: !!want[key], onchange: e => { want[key] = e.target.checked; } }),
          h('span', { class: 'knob', 'aria-hidden': 'true' }), h('span', null, label)));
      clear(loginBox).append(row('student', t('o_student'), rec && users.find(u => u.student_id === rec.id)),
        ...SLOTS.filter(([slot]) => filled(slot)).map(([slot]) => row(slot, t('o_' + slot), person[slot].record && users.find(u => u.guardian_id === person[slot].record.id))));
    }

    /* ----- is the birth date right for the class? ----- */
    const year = C.startYear(DB.current(), U.today());
    const ageNote = h('p', { class: 'agenote', role: 'status', hidden: true });
    if (child.part('dob')) child.part('dob').append(ageNote);
    const range = a => t(a.max ? 'ageRange' : 'ageRangeMin', { cls: a.cls, min: a.min, max: a.max, year: a.year, from: g.I18N.date(a.from), to: g.I18N.date(a.to) });
    /* a child already on record is held to the rule only when the class or the birth date is changed */
    const ageMatters = () => isNew || child.get('dob') !== (rec.dob || '') || child.get('section_id') !== (rec.section_id || '');
    function paintAge() {
      const section = DB.get('sections', child.get('section_id')), cls = section ? (DB.get('classes', section.class_id) || {}).name : '';
      const typed = child.get('dob');
      const dob = typed && !g.UI.problem(field('students', 'dob'), typed, {}) ? typed : '';
      /* the class of a child who has left is the one they left from: today's age says nothing about it */
      const a = cls && !(rec && rec.active === false) ? C.ageCheck(dob, cls, year, !!child.get('cwsn')) : null;
      ageNote.hidden = !a;
      const input = child.part('dob') && child.part('dob').querySelector('input');
      if (input) { /* the calendar offers only what can be saved */
        input.min = a && ageMatters() ? a.lowest : '';
        input.max = a && ageMatters() && a.highest < U.today() ? a.highest : U.today();
      }
      if (!a) return null;
      a.cls = cls;
      ageNote.className = 'agenote ' + a.verdict;
      ageNote.textContent = ({ ok: '✅ ', ask: '⚠️ ', no: '⛔ ' }[a.verdict] || '🎂 ') + range(a);
      return a;
    }

    /* ----- what is wrong between the parts: said where it is, listed above Save, and Save waits for it ----- */
    let problems = [];
    const between = { showAll() {}, missing: () => problems };
    const goTo = el => () => {
      if (!el) return;
      for (let d = el.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) d.open = true;
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      const first = el.querySelector('button, input, select');
      if (first) first.focus({ preventScroll: true });
    };
    function judge() {
      problems = [];
      const staff = staffProblem();
      for (const [slot] of SLOTS) {
        const p = person[slot], bad = !!staff && staff.kind === 'other' && staff.slot === slot;
        if (bad) {
          p.clashText.textContent = '⛔ ' + t('staffClash', { name: staff.rec.name, mobile: staff.rec.mobile });
          if (p.clash.hidden) p.box.open = true;
          problems.push({ label: t('o_' + slot) + ': ' + t('staffDiffers'), go: goTo(p.clash) });
        }
        p.clash.hidden = !bad;
      }
      if (staff && staff.kind === 'sex') {
        const message = t('staffSex', { name: staff.rec.name, sex: t('o_' + staff.rec.gender), relation: t('o_' + staff.slot) });
        top.setError('staff_relation', message, true);
        problems.push({ label: message, go: goTo(top.part('staff_relation')) });
      }

      const family = chosen ? kin(peopleNow(), slots(chosen)) : '';
      sibNote.hidden = !family;
      sibNote.className = family === 'no' || (family === 'ask' && agreed !== chosen.id) ? 'note warn' : 'note';
      sibNote.textContent = !family ? '' : family === 'no' ? '⛔ ' + t('sibNo') : family === 'yes' || agreed === chosen.id ? '✅ ' + t('sibMatch') : '⚠️ ' + t('sibUnsure');
      if (family === 'no') problems.push({ label: t('sibDiffer'), go: goTo(sibNote.parentElement) });

      const age = paintAge();
      if (age && age.verdict === 'no' && ageMatters()) {
        child.setError('dob', t('ageWrong', { n: age.age, cls: age.cls }), true);
        problems.push({ label: t('ageWrong', { n: age.age, cls: age.cls }), go: goTo(child.part('dob')) });
      }
    }

    /* ----- saving ----- */
    const parts = () => [child, top, ...SLOTS.map(([s]) => person[s].form), second, last, between];
    const todo = g.UI.todo(parts);
    let saveBtn = null, checking = false;
    function check() {
      if (checking) return;
      checking = true;
      try { sameAddress(); place(); needs(); judge(); } finally { checking = false; }
      const ok = todo.update();
      if (saveBtn) saveBtn.classList.toggle('pending', !ok);
      paintLogins();
      fillStaff();
    }
    const wrong = (f, n, message) => { f.setError(n, message || t('errUnique')); beep('err'); return false; };

    let busy = false;
    async function submit() {
      if (busy) return false;
      busy = true;
      try { return await save(); } finally { busy = false; }
    }
    async function save() {
      /* the staff record has to be at hand before anything can be said about it */
      const staffId = top.get('staff_parent_id');
      if (staffId && !staffRecs.get(staffId)) { const s = await staffInfo(staffId); if (s) staffRecs.set(staffId, s); }
      check();
      if (!todo.go()) return false;
      const topValues = top.values();
      const main = topValues.first;
      const values = Object.assign({}, isNew ? rules.fixed : {}, child.values(), second.values(), last.values(),
        { lives_with: topValues.lives_with, staff_parent_id: topValues.staff_parent_id });
      delete values.same_address;
      delete values.class_id; /* the class is the section's */
      /* the app gives the numbers: a new child the next free ones, a child who changes section the next roll
         number there; a number already on record is not touched by this form */
      if (isNew) Object.assign(values, hook.numbers(values));
      else {
        delete values.adm_no;
        const now = DB.get('students', rec.id) || rec;
        if (values.section_id === (now.section_id || '') && (now.roll_no || now.active === false)) delete values.roll_no;
        else values.roll_no = rollFor(values.section_id);
      }
      /* boxes this login was not shown stay out of the record */
      for (const n of rules.hide) delete values[n];
      if ('consent' in values) values.consent_date = values.consent ? (start.consent && start.consent_date) || U.today() : null;

      /* who is on the form */
      const typed = {};
      for (const [slot] of SLOTS) {
        const v = person[slot].form.values();
        if (!written(v)) continue;
        if (!v.name) return wrong(person[slot].form, 'name', t('errRequired'));
        typed[slot] = v;
      }
      const named = SLOTS.map(([s]) => s).filter(s => typed[s]);
      if (!typed[main]) return wrong(person[main].form, 'name', t('needContact'));
      if (!typed[main].mobile) return wrong(person[main].form, 'mobile', t('errRequired'));

      /* numbers that stay as they are on record are not held against this save */
      const same = Object.assign({}, rec || {}, values);
      if (!isNew) { same.adm_no = ''; if (!('roll_no' in values)) same.roll_no = ''; }
      const clash = DB.clash('students', same, selfId);
      if (clash) return wrong(child, clash, clash === 'roll_no' ? t('rollTaken') : undefined);

      /* a brother or sister whose parents are not clearly these: somebody has to say so */
      if (chosen && agreed !== chosen.id && kin(peopleNow(), slots(chosen)) === 'ask') {
        const rows = kinRows([[child.get('name'), peopleNow()], [chosen.name, slots(chosen)]]);
        if (!(await confirm(t('sibAsk'), rows, { icon: '👫', yes: t('sibYes'), no: t('cancel') }))) return false;
        agreed = chosen.id;
      }
      /* an age a little outside the class's range can be right, so it is asked, not refused */
      const age = paintAge();
      if (age && age.verdict === 'ask' && ageMatters() && !(await confirm(t('ageAsk'), t('ageIs', { n: age.age, year: age.year }) + ' ' + range(age), { icon: '🎂', yes: t('saveAnyway'), no: t('cancel') }))) return false;

      /* the same child twice is easy to do by mistake: a same name and birth date are pointed out first */
      if (isNew) {
        const twin = DB.all('students').find(x => x.dob && x.dob === values.dob && plain(x.name) === plain(values.name));
        if (twin && !(await confirm(t('twinAsk'), t('twinText', { name: twin.name, cls: classOf(twin), no: twin.adm_no }), { icon: '👯', yes: t('addAnyway'), no: t('cancel') }))) return false;
      }

      /* people already on record first; then the new ones, who may turn out to be on record too */
      const use = {}, updates = [], fresh = {}, related = chosen ? [chosen] : [], kept = [];
      const order = named.filter(s => person[s].record).concat(named.filter(s => !person[s].record));
      for (const slot of order) {
        const p = person[slot], v = typed[slot];
        let old = p.record, reused = false;
        if (!old && v.mobile) {
          const match = DB.all('guardians').filter(x => x.mobile === v.mobile && (x.relation === slot || plain(x.name) === plain(v.name)) && !Object.values(use).some(u => u.id === x.id));
          const found = match.find(x => x.relation === slot) || match[0];
          if (found) {
            const kids = childrenOf(found.id, selfId);
            if (await confirm(t('samePerson'), t('samePersonText', { name: found.name, kids: kids.map(kidLine).join(', ') || '—' }), { icon: '👨‍👩‍👧', yes: t('yesSame'), no: t('differentPerson') })) {
              old = found; reused = true; related.push(...kids);
            } else if (found.relation === slot) return wrong(p.form, 'mobile');
          }
        }
        const data = Object.assign({ relation: slot }, v);
        const patch = old ? changes(old, data, reused) : null;
        if (patch) {
          /* what this login may not see it may not change either: the record keeps it, and the person is told */
          const locked = Sc.formRules('guardians', old).hide.filter(k => k in patch);
          if (locked.length) { kept.push(old.name); locked.forEach(k => delete patch[k]); }
        }
        if (patch && old.relation !== slot) patch.relation = slot;
        if (patch && reused && old.active === false) patch.active = true;
        const taken = DB.clash('guardians', old ? Object.assign({}, old, patch) : data, old ? old.id : '');
        if (taken) return wrong(p.form, taken);
        if (old) { use[slot] = old; if (Object.keys(patch).length) updates.push([old.id, patch]); }
        else fresh[slot] = data;
      }

      /* a father, mother or guardian on record is never taken off a child without saying so */
      const gone = isNew ? [] : SLOTS.map(([s]) => s).filter(s => before[s] && !cut.has(before[s].id) && !Object.values(use).some(u => u.id === before[s].id));
      if (gone.length && !(await confirm(t('parentCutAsk'), h('div', { class: 'kin' }, gone.map(s => h('p', null, h('strong', null, t('o_' + s) + ': '), before[s].name))), { icon: '✂️', yes: t('saveAnyway'), no: t('cancel') }))) return false;

      /* the office outside the admission cell: changes are sent for an answer, a new child waits */
      const asking = g.Requests.desk();
      if (asking && !isNew) {
        const now = DB.get('students', rec.id) || rec;
        const diff = {};
        for (const n of S.DESK_ASKABLE.students) {
          if (!(n in values)) continue;
          const type = (S.E.students.fields.find(x => x.n === n) || {}).type;
          const same = type === 'bool' ? !!now[n] === !!values[n] : String(now[n] ?? '') === String(values[n] ?? '');
          if (!same) diff[n] = values[n] === null ? '' : values[n];
        }
        const sent = [];
        if (Object.keys(diff).length) sent.push({ student_id: now.id, kind: 'student', data: diff });
        for (const [id, patch] of updates) sent.push({ student_id: now.id, guardian_id: id, kind: 'parent', data: patch });
        for (const [slot, data] of Object.entries(fresh)) { const d = Object.assign({ slot }, data); delete d.relation; for (const k of Object.keys(d)) if (d[k] === '' || d[k] === null) delete d[k]; sent.push({ student_id: now.id, kind: 'newparent', data: d }); }
        if (!sent.length) { beep('err'); toast(t('nothingChanged'), '🤷'); return false; }
        for (const r of sent) await g.Requests.send(r);
        for (const d of childPapers) { try { await DB.insert('documents', Object.assign({ student_id: now.id }, d)); } catch (e) { /* shown on the child's page later */ } }
        m.close();
        if (after) after(now);
        return false;
      }
      if (asking) {
        Object.assign(values, { approval: 'pending', active: false });
        const relative = related.find(x => x.family_id);
        if (relative) values.family_id = relative.family_id;
      }

      const made = [];
      let out;
      try {
        for (const [slot, data] of Object.entries(fresh)) { use[slot] = await DB.insert('guardians', data); made.push(use[slot]); }
        for (const [slot, col] of SLOTS) values[col] = use[slot] ? use[slot].id : null;
        values.guardian_id = use[main].id;
        if (isNew) out = await Sc.insertOne('students', hook, Object.assign(values, { id: newId }), start);
        else out = await DB.update('students', rec.id, values);
      } catch (e) {
        /* the child was not saved: the parents made for it go again */
        for (const p of made) { try { await DB.remove('guardians', p.id, { quiet: true }); } catch (x) { /* stays in the parents' list */ } }
        throw e;
      }
      if (asking) for (const [id, patch] of updates) await g.Requests.send({ student_id: out.id, guardian_id: id, kind: 'parent', data: patch });
      else {
        for (const [id, patch] of updates) await DB.update('guardians', id, patch);
        if (related.length) await join([out, ...related]);
      }

      /* the papers picked before there was anybody to hang them on */
      const papers = childPapers.map(d => Object.assign({ student_id: out.id }, d))
        .concat(...SLOTS.map(([slot]) => (use[slot] ? person[slot].pending.map(d => Object.assign({ guardian_id: use[slot].id }, d)) : [])));
      let lost = 0;
      for (const d of papers) { try { await DB.insert('documents', d); } catch (e) { lost++; } }

      /* logins are made by the server: only where there is one, and only by whoever may */
      const people = [];
      if (canLogin && want.student && !DB.all('users').some(u => u.student_id === out.id)) people.push({ role: 'student', link: out.id });
      for (const [slot] of SLOTS) if (canLogin && want[slot] && use[slot] && !DB.all('users').some(u => u.guardian_id === use[slot].id)) people.push({ role: 'parent', link: use[slot].id });
      m.close();
      if (asking) await tell('📨', t('sentToAdmin'), t('admissionWaits', { name: out.name }));
      else if (isNew) { beep('win'); confetti(); toast(t('admittedWith', { name: out.name, adm: out.adm_no, roll: out.roll_no || '—' }), S.E.students.icon); } else saved();
      if (after) after(out);
      if (!isNew) await Sc.afterLeaving('students', rec, DB.get('students', out.id) || out);
      if (kept.length || lost) {
        await new Promise(r => setTimeout(r, 60)); /* a page change made by after() closes pop-ups: let it happen first */
        if (kept.length) await tell('🔒', t('saved'), t('privateKept', { name: kept.join(', ') }));
        if (lost) await tell('📎', t('saved'), t('papersLost', { n: lost }));
      }
      if (people.length) await g.Access.makeFor(people);
      return false;
    }

    const head = (ic, label) => h('h3', { class: 'fhead' }, icon(ic), h('span', null, label));
    const body = h('div', { class: 'family' },
      head('🧒', t('childDetails')), child.el,
      head('👨‍👩‍👧', t('parents')), sibling, top.el, SLOTS.map(([slot]) => holder[slot]), secondPart,
      mayPaper ? [head('📎', t('documents')), docsBox({ owner: rec ? { student_id: rec.id } : null, kinds: PAPERS.student, pending: childPapers })] : null,
      last.el,
      canLogin ? [head('🔑', t('loginsSeparate')), loginBox] : null,
      todo.el);
    const m = modal({ icon: S.E.students.icon, title: t(isNew ? 'addNew' : 'editThing', { what: t(S.E.students.one) }), body, actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '💾', label: t('save'), kind: 'primary', id: 'saveBtn', run: submit }] });
    saveBtn = m.box.querySelector('#saveBtn');
    for (const f of [child, top, second, last]) { f.onchange = () => check(); f.onenter = submit; }
    check();
    /* the cursor starts in the first box, but is not pulled back from a box already tapped */
    setTimeout(() => { if (!body.contains(document.activeElement) && child.first()) child.first().focus(); }, 60);
    return m;
  }

  /* ---------- on the child's own page ---------- */
  function parentPanels(s, again, extra) {
    const Sc = g.Screens;
    const found = slots(s);
    const papers = Sc.can('documents', 'r') && !S.withheld(Auth.user, 'documents');
    return SLOTS.filter(([slot]) => mayShow(found[slot])).map(([slot, , ic]) => {
      const p = found[slot];
      const asks = g.Requests.mayAskParent(s, p.id);
      return h('section', { class: 'person', 'data-slot': slot },
        h('h3', null, icon(ic), ' ', t('o_' + slot), p.id === s.guardian_id ? h('span', { class: 'chip ok' }, '📞 ' + t('firstContact')) : null),
        p.photo || Sc.can('guardians', 'u') || asks ? h('div', { class: 'facewrap' }, Sc.personFace('guardians', p.id, ic, again)) : null,
        Sc.details('guardians', p, { skip: ['photo', 'relation'], noNote: true }),
        papers ? h('div', { class: 'papers' }, h('h4', null, icon('📎'), ' ', t('documents')), docsBox({ owner: { guardian_id: p.id }, kinds: PAPERS.guardian, ask: { student_id: s.id, guardian_id: p.id } })) : null,
        asks ? h('div', { class: 'actions' }, btn('✏️', t('changeDetails'), () => g.Requests.askParent(s, p, again), 'soft', { 'data-ask': slot })) : null,
        extra ? extra(p) : null);
    });
  }

  function siblingPanel(s, again) {
    const Sc = g.Screens;
    const list = siblings(s).filter(x => Sc.scoped('students', [x]).length);
    const canEdit = Sc.can('students', 'u');
    if (!list.length && !canEdit) return null;
    return h('section', { class: 'siblings' }, h('h3', null, icon('👫'), ' ', t('siblings')),
      list.length ? h('div', { class: 'rows' }, list.map(x => h('div', { class: 'row static', 'data-id': x.id },
        h('button', { type: 'button', class: 'grow linklike', onclick: () => { beep('click'); g.App.go('student-' + x.id); } },
          h('strong', null, x.name + (x.active === false ? ' 🚫' : '')), h('small', null, t('class') + ' ' + classOf(x))),
        /* two joined by hand whose parents differ: whoever may put it right is told */
        canEdit && kin(slots(s), slots(x)) === 'no' ? h('span', { class: 'chip warn odd' }, '⚠️ ' + t('sibDiffer')) : null,
        canEdit ? btn('✂️', t('unlinkSibling'), () => unlink(s, x, again), 'soft small') : null)))
        : h('p', { class: 'note' }, t('noSiblings')),
      canEdit ? h('div', { class: 'actions' }, btn('➕', t('addSibling'), () => addSibling(s, again), 'soft', { id: 'addSibling' })) : null);
  }

  function addSibling(s, done) {
    const already = new Set([s.id, ...siblings(s).map(x => x.id)]);
    const list = DB.live('students').filter(x => !already.has(x.id)).map(x => [x.id, kidLine(x) + ' · ' + x.adm_no]).sort((a, b) => a[1].localeCompare(b[1], undefined, { numeric: true }));
    /* said as soon as a child is picked: whether the parents fit, and who they are */
    const said = h('div', { class: 'stack', role: 'status' });
    const pair = other => [[s.name, slots(DB.get('students', s.id) || s)], [other.name, slots(other)]];
    const fit = other => { const p = pair(other); return kin(p[0][1], p[1][1]); };
    const picked = () => {
      const other = DB.get('students', select.value), v = other ? fit(other) : '';
      clear(said);
      if (other) said.append(h('p', { class: v === 'yes' ? 'note' : 'note warn' }, v === 'yes' ? '✅ ' + t('sibMatch') : v === 'no' ? '⛔ ' + t('sibNo') : '⚠️ ' + t('sibUnsure')), kinRows(pair(other)));
      ok.disabled = !other || v === 'no';
    };
    const select = h('select', { id: 'sibAdd', onchange: () => picked() }, h('option', { value: '' }, t('choose')), list.map(([v, l]) => h('option', { value: v }, l)));
    const share = h('input', { type: 'checkbox', id: 'sibShare', checked: true });
    const m = modal({ icon: '👫', title: t('addSibling'), body: h('div', { class: 'stack' },
      h('div', { class: 'fld always' }, h('div', { class: 'box' }, select, h('label', { for: 'sibAdd' }, t('student')))),
      said,
      h('label', { class: 'fld switch' }, share, h('span', { class: 'knob', 'aria-hidden': 'true' }), h('span', null, t('copyParents')))), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '💾', label: t('save'), kind: 'primary', id: 'sibSave', run: async () => {
        const other = DB.get('students', select.value);
        if (!other) return false;
        const v = fit(other);
        if (v === 'no') return false;
        if (v === 'ask' && !(await confirm(t('sibAsk'), kinRows(pair(other)), { icon: '👫', yes: t('sibYes'), no: t('cancel') }))) return false;
        if (share.checked && !(await shareParents(s, other))) return false;
        await join([DB.get('students', s.id), DB.get('students', other.id)]);
        saved(); done();
        return true;
      } }] });
    const ok = m.box.querySelector('#sibSave');
    ok.disabled = true;
  }

  /* of two entries for one place, the one to keep: the one with a login, else the one with more children,
     else the older one. It does not matter from which child's page the two are joined. */
  function better(a, b) {
    const weight = p => [DB.all('users').some(u => u.guardian_id === p.id) ? 1 : 0, childrenOf(p.id, '').length];
    const [loginA, kidsA] = weight(a), [loginB, kidsB] = weight(b);
    if (loginA !== loginB) return loginA > loginB ? a : b;
    if (kidsA !== kidsB) return kidsA > kidsB ? a : b;
    return String(a.created_at) <= String(b.created_at) ? a : b;
  }

  /* one record for each parent: what either child has, both get; two entries for one place become one */
  async function shareParents(s, other) {
    const mine = slots(s), theirs = slots(other);
    const keep = {}, swap = new Map(), replaced = [];
    for (const [slot] of SLOTS) {
      const a = mine[slot], b = theirs[slot];
      if (!a && !b) continue;
      /* two different people in one place (two fathers, say): each child keeps their own */
      if (a && b && a.id !== b.id && !maybeSame(a, b)) continue;
      keep[slot] = a && b && a.id !== b.id ? better(a, b) : a || b;
      for (const p of [a, b]) if (p && p.id !== keep[slot].id && !swap.has(p.id)) { swap.set(p.id, keep[slot].id); replaced.push(p); }
    }
    if (replaced.length && !(await confirm(t('copyParents'), t('replaceParents', { names: replaced.map(p => p.name).join(', ') }), { icon: '👨‍👩‍👧' }))) return false;

    /* everyone who pointed at a replaced entry points at the kept one; the first contact stays the same person */
    const touched = new Map([[s.id, s], [other.id, other]]);
    for (const p of replaced) for (const x of childrenOf(p.id, '')) touched.set(x.id, x);
    for (const x of touched.values()) {
      const patch = {};
      for (const col of C.PARENT_LINKS) if (swap.has(x[col])) patch[col] = swap.get(x[col]);
      if (x.id === s.id || x.id === other.id) for (const [slot, col] of SLOTS) if (keep[slot] && x[col] !== keep[slot].id) patch[col] = keep[slot].id;
      if (Object.keys(patch).length) await DB.update('students', x.id, patch);
    }
    /* the papers of an entry that goes are kept under the one that stays */
    for (const [from, to] of swap) for (const d of DB.where('documents', { guardian_id: from })) await DB.update('documents', d.id, { guardian_id: to }, { quiet: true });
    /* an entry that now belongs to nobody would only be a double: it goes, unless a login hangs on it */
    for (const p of replaced) if (!DB.refs('guardians', p.id).length) { try { await DB.remove('guardians', p.id); } catch (e) { /* stays in the parents' list */ } }
    return true;
  }

  async function unlink(s, other, done) {
    const both = C.parentIds(s).filter(id => C.parentIds(other).includes(id));
    if (both.length) {
      const names = both.map(id => DB.get('guardians', id)).filter(Boolean).map(p => p.name).join(', ');
      return oops(t('oops'), t('sameParentsStill', { names }));
    }
    if (!(await confirm(t('unlinkSibling'), t('unlinkSiblingAsk', { name: other.name }), { icon: '✂️' }))) return;
    const mark = other.family_id;
    await DB.update('students', other.id, { family_id: null });
    const left = DB.all('students').filter(x => x.family_id === mark);
    if (mark && left.length === 1) await DB.update('students', left[0].id, { family_id: null });
    saved(); done();
  }

  g.Family = { slots, siblings, mayShow, edit, parentPanels, siblingPanel, docsBox, PAPERS };
})(window);
