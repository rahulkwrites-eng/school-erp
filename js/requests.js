/* requests.js - a family does not change the school's records itself: it asks here,
   and the class teacher, an admin or the super admin says yes or no.
   What can be asked: a change to the child's or a parent's details, a parent who is missing,
   a paper (document) to add or to take away, and a new photo. */
(function (g) {
  'use strict';
  const { h, btn, beep, modal, confirm, toast, form, title, show, fieldLabel, mask, icon } = g.UI;
  const { t } = g.I18N;
  const S = g.SCHEMA, DB = g.DB, U = g.U, C = g.Calc, Auth = g.Auth;

  const Sc = () => g.Screens;
  const role = () => Auth.user.role;
  const family = () => role() === 'parent' || role() === 'student';
  /* office staff outside the admission cell do not write children's records: they ask */
  const desk = () => role() === 'staff' && !Auth.user.admission_cell;
  /* children the office added that still need a yes: the admin's, and a class teacher those of the class */
  const admissions = () => (DB.pastYear() ? [] : DB.all('students').filter(s => s.approval === 'pending' &&
    (Sc().isBoss() || (role() === 'teacher' && (DB.get('sections', s.section_id) || {}).teacher_id === Auth.user.staff_id))));
  const SLOT_OF = { father: 'father_id', mother: 'mother_id', guardian: 'local_guardian_id' };
  const SLOT_ICON = { father: '👨', mother: '👩', guardian: '🧓' };
  /* asked for with its name and a number; the rest waits under "more details" */
  const MORE = ['mobile2', 'email', 'qualification', 'occupation', 'job_title', 'income', 'office_address', 'office_phone', 'address', 'aadhaar4', 'pan'];

  const tableOf = kind => (kind === 'parent' || kind === 'newparent' ? 'guardians' : kind === 'selfstaff' ? 'staff' : 'students');
  /* whom a request is about, by name */
  const about = r => (r.kind === 'selfstaff' ? DB.get('staff', r.staff_id) : DB.get('students', r.student_id)) || null;
  const fieldOf = (kind, n) => S.E[tableOf(kind)].fields.find(f => f.n === n) || { n, type: 'text' };
  const years = d => { const today = U.today(); return Number(today.slice(0, 4)) - Number(d.slice(0, 4)) - (today.slice(5) < d.slice(5) ? 1 : 0); };
  const newest = (a, b) => String(b.created_at || '').localeCompare(String(a.created_at || ''));
  const when = at => (at ? g.I18N.date(U.ymd(new Date(at)), true) : '');
  const classOf = s => (s && s.section_id ? t('class') + ' ' + title('sections', DB.get('sections', s.section_id)) : '');

  /* ---------- who may ask, who may answer ---------- */
  const mayAsk = s => !!s && family() && !DB.pastYear() && S.can(role(), 'requests', 'c') && Sc().mine().studentIds.includes(s.id);
  /* a child asks for father, mother and guardian; a parent only for their own details */
  const mayAskParent = (s, id) => mayAsk(s) && C.isParentOf(s, id) && (role() === 'student' || id === Auth.user.guardian_id);
  const canDecide = r => !DB.pastYear() && r.status === 'pending' &&
    (Sc().isBoss() || (r.kind !== 'selfstaff' && role() === 'teacher' && Sc().mine().classStudents.includes(r.student_id) && (!r.private || !!Auth.user.see_private)));
  const waiting = () => Sc().scoped('requests', DB.all('requests')).filter(r => r.status === 'pending');
  /* pickup people a family added that wait for the admin */
  const newPickups = () => (Sc().isBoss() && !DB.pastYear() ? DB.all('pickups').filter(p => p.status === 'pending' && p.active !== false) : []);
  /* how many things this person has still to answer: requests of families and leaves */
  const waitingCount = () => waiting().filter(canDecide).length + admissions().length + newPickups().length +
    Sc().scoped('leaves', DB.live('leaves')).filter(x => x.status === 'pending' && Sc().mayDecideLeave(x)).length;

  /* ---------- what a request says ---------- */
  /* "fields" lists the names; a first "slot:x" says which parent is new, "document:x" which paper */
  function parts(r) {
    const names = String(r.fields || '').split(',').filter(Boolean);
    let slot = '', doc = '';
    if (names[0] && names[0].startsWith('slot:')) slot = names.shift().slice(5);
    if (names[0] && names[0].startsWith('document:')) doc = names.shift().slice(9);
    return { slot, doc, names };
  }
  function what(r) {
    const p = parts(r);
    if (r.kind === 'document' || r.kind === 'removedoc') return t('o_' + r.kind) + ': ' + t('o_' + (p.doc || 'other'));
    if (r.kind === 'newparent') return t('o_newparent') + ': ' + t('o_' + (p.slot || 'guardian'));
    const parent = r.kind === 'parent' && DB.get('guardians', r.guardian_id);
    return t('o_' + r.kind) + (parent ? ' (' + parent.name + ')' : '') + ': ' + p.names.map(n => fieldLabel(fieldOf(r.kind, n))).join(', ');
  }
  const face = r => (r.kind === 'document' || r.kind === 'removedoc' ? '📎' : r.kind === 'newparent' ? '➕' : '✏️');
  function card(r, after) {
    const s = about(r);
    return h('button', { type: 'button', class: 'row', 'data-request': r.id, onclick: () => { beep('click'); open(r, after); } },
      h('span', { class: 'avatar', 'aria-hidden': 'true' }, face(r)),
      h('span', { class: 'grow' }, h('strong', null, [s ? s.name : '—', classOf(s)].filter(Boolean).join(' · ')), h('small', null, what(r) + ' · ' + when(r.created_at))),
      h('span', { class: 'chip st-' + r.status }, t('o_' + r.status)),
      h('span', { class: 'go', 'aria-hidden': 'true' }, '›'));
  }

  /* ---------- one request, old and new side by side ---------- */
  async function open(r, after) {
    const s = about(r);
    const data = (await DB.picture('requests', r.id, 'data')) || {};
    const old = r.status === 'approved' ? (await DB.picture('requests', r.id, 'old')) || {} : null;
    const p = parts(r);
    let reveal = false;
    const box = h('div', { class: 'stack' });
    const target = r.kind === 'student' || r.kind === 'selfstaff' ? s : r.kind === 'parent' ? DB.get('guardians', r.guardian_id) : null;
    const secret = n => !!fieldOf(r.kind, n).pii;
    const value = (n, v) => {
      const f = fieldOf(r.kind, n);
      if (v === '' || v === undefined || v === null) return '—';
      if (f.type === 'image') return h('img', { class: 'doc', src: v, alt: fieldLabel(f) });
      if (f.pii && !reveal) return ['select', 'bool', 'area'].includes(f.type) ? '••••' : mask(v);
      return show(tableOf(r.kind), n, { [n]: v }) || String(v);
    };
    async function seePaper() {
      beep('click');
      const image = r.kind === 'document' ? data.image : await DB.picture('documents', data.doc_id, 'image');
      if (image) g.Photo.view(image, t('o_' + p.doc)); else toast(t('errNetwork'), '📡');
    }
    function paint() {
      const rows = [];
      if (r.kind === 'student' || r.kind === 'parent' || r.kind === 'selfstaff') {
        for (const n of p.names) {
          const f = fieldOf(r.kind, n);
          /* 🔒: what is there now is not for this login to see */
          const was = old ? value(n, old[n]) : target && S.mayField(Auth.user, tableOf(r.kind), f) ? value(n, target[n]) : '🔒';
          rows.push(h('div', null, h('dt', null, fieldLabel(f)),
            h('dd', null, h('span', { class: 'was' }, was), h('span', { class: 'arrow', 'aria-hidden': 'true' }, ' → '), h('span', { class: 'will' }, value(n, data[n])))));
        }
      } else if (r.kind === 'newparent') {
        for (const n of p.names) rows.push(h('div', null, h('dt', null, fieldLabel(fieldOf(r.kind, n))), h('dd', null, value(n, data[n]))));
      }
      const twin = r.kind === 'newparent' && r.status === 'pending' && data.mobile && DB.all('guardians').find(x => x.relation === p.slot && x.mobile === data.mobile);
      box.replaceChildren(...[
        h('p', { class: 'note' }, h('strong', null, what(r))),
        h('p', { class: 'note' }, [classOf(s), when(r.created_at)].filter(Boolean).join(' · ')),
        rows.length ? h('dl', { class: 'kv changes' }, rows) : null,
        r.kind === 'document' || r.kind === 'removedoc' ? h('div', { class: 'actions' }, btn('👁️', t('viewPhoto'), seePaper, 'soft', { id: 'seePaper' })) : null,
        p.names.some(secret) || (r.kind === 'newparent' && p.names.some(secret)) ? h('div', { class: 'actions' }, btn(reveal ? '🐵' : '🙈', t(reveal ? 'hidePrivate' : 'showPrivate'), () => { reveal = !reveal; beep('pop'); paint(); }, 'soft', { id: 'piiBtn' })) : null,
        twin ? h('p', { class: 'note warn' }, '👨‍👩‍👧 ' + t('linkExisting', { name: twin.name })) : null,
        r.note ? h('p', { class: 'note' }, '📝 ' + r.note) : null,
        r.status !== 'pending' ? h('p', { class: 'note' }, h('span', { class: 'chip st-' + r.status }, t('o_' + r.status)), ' ' + [r.decided_by, r.reason].filter(Boolean).join(' · ')) : null
      ].filter(Boolean));
    }
    paint();
    const done = () => { m.close(); if (after) after(); };
    const actions = [];
    if (canDecide(r)) actions.push(
      { icon: '👎', label: t('reject'), kind: 'soft', id: 'rejectBtn', run: () => { rejectAsk(r, done); return false; } },
      { icon: '👍', label: t('approve'), kind: 'primary', id: 'approveBtn', run: async () => { await decide(r, true, ''); done(); return false; } });
    else if (family() && r.status === 'pending' && r.by_user === Auth.user.id && !DB.pastYear()) actions.push(
      { icon: '🗑️', label: t('cancelRequest'), kind: 'danger', id: 'cancelRequest', run: () => { cancel(r, done); return false; } });
    else actions.push({ icon: '👍', label: t('ok'), kind: 'primary' });
    const m = modal({ icon: face(r), title: s ? s.name : t('request'), body: box, actions });
    return m;
  }

  async function cancel(r, done) {
    if (!(await confirm(t('cancelRequest'), what(r), { icon: '🗑️', danger: true, yes: t('cancelRequest'), yesIcon: '🗑️' }))) return;
    await DB.remove('requests', r.id);
    beep('del'); toast(t('deleted'), '🗑️'); done();
  }

  /* "no" always comes with why, so that the family knows what to put right */
  function rejectAsk(r, done) {
    const f = form([{ n: 'reason', type: 'text', l: 'rejectReason', r: 1, max: 100 }], {}, { isNew: true });
    const m = modal({ icon: '👎', title: t('reject'), body: f.el, actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '👎', label: t('reject'), kind: 'danger', id: 'rejectGo', run: async () => {
        f.refresh();
        if (!f.ok) { f.showAll(); beep('err'); return false; }
        await decide(r, false, f.values().reason);
        done();
      } }] });
    setTimeout(() => f.first().focus(), 60);
    return m;
  }

  /* ---------- the answer ---------- */
  /* what the database says when it cannot do it, in the reader's own language */
  const SAYS = { 'Already filled.': 'alreadyFilled', 'Already decided.': 'alreadyDecided', 'Not allowed.': 'errNoAccess' };
  async function decide(r, ok, reason) {
    if (DB.remote) {
      try { await DB.remote.decide(r.id, ok, reason); }
      catch (e) { if (SAYS[e.raw]) throw new Error(t(SAYS[e.raw])); throw e; }
    } else await decideHere(r, ok, reason);
    beep(ok ? 'win' : 'del'); toast(t(ok ? 'o_approved' : 'o_rejected'), ok ? '✅' : '❌');
  }
  /* is there someone in this place already? (a child saved long ago has only a first contact) */
  const filled = (s, slot) => !!s[SLOT_OF[slot]] || !!g.Family.slots(s)[slot];

  /* Online the database does this itself (decide_request); a school kept in this browser does it here. */
  async function decideHere(r, ok, reason) {
    const data = (await DB.picture('requests', r.id, 'data')) || {};
    if (r.kind === 'selfstaff') {
      const p = DB.get('staff', r.staff_id), old = {}, patch = {};
      for (const n of S.STAFF_ASKABLE) if (ok && p && n in data) { patch[n] = data[n] === '' ? null : data[n]; old[n] = p[n] ?? ''; }
      if (ok && Object.keys(patch).length) await DB.update('staff', p.id, patch);
      await DB.update('requests', r.id, { status: ok ? 'approved' : 'rejected', reason: reason || '', decided_by: Auth.user.name, old });
      return;
    }
    const s = DB.get('students', r.student_id), old = {};
    const refuse = key => { throw new Error(t(key)); };
    /* the office may have asked for things a family may not */
    const asker = DB.get('users', r.by_user) || {};
    const pick = (table, rec) => {
      const patch = {};
      for (const n of (asker.role === 'staff' ? S.DESK_ASKABLE : S.ASKABLE)[table]) if (n in data) { patch[n] = data[n] === '' ? null : data[n]; old[n] = rec[n] ?? ''; }
      return patch;
    };
    const change = async (table, rec, patch) => {
      if (DB.clash(table, Object.assign({}, rec, patch), rec.id)) refuse('errUnique');
      if (Object.keys(patch).length) await DB.update(table, rec.id, patch);
    };
    if (ok && r.kind === 'student') {
      const patch = pick('students', s);
      if (patch.consent) patch.consent_date = U.today();
      await change('students', s, patch);
    } else if (ok && r.kind === 'parent') {
      const p = DB.get('guardians', r.guardian_id);
      if (!p || !C.isParentOf(s, p.id)) refuse('errNoAccess');
      await change('guardians', p, pick('guardians', p));
    } else if (ok && r.kind === 'newparent') {
      const col = SLOT_OF[data.slot];
      if (!col || filled(s, data.slot)) refuse('alreadyFilled');
      /* a brother or sister may have this person already */
      let p = DB.all('guardians').find(x => x.relation === data.slot && data.mobile && x.mobile === data.mobile);
      if (!p) {
        const row = { relation: data.slot };
        for (const n of S.ASKABLE.guardians) if (data[n] !== undefined && data[n] !== '') row[n] = data[n];
        p = await DB.insert('guardians', row);
      }
      await DB.update('students', s.id, Object.assign({ [col]: p.id }, s.guardian_id ? {} : { guardian_id: p.id }));
    } else if (ok && r.kind === 'document') {
      await DB.insert('documents', Object.assign(r.guardian_id ? { guardian_id: r.guardian_id } : { student_id: r.student_id }, { kind: data.kind, image: data.image }));
    } else if (ok && r.kind === 'removedoc') {
      const d = DB.get('documents', data.doc_id);
      if (d && (d.student_id === s.id || C.isParentOf(s, d.guardian_id))) await DB.remove('documents', d.id);
    }
    await DB.update('requests', r.id, { status: ok ? 'approved' : 'rejected', reason: reason || '', decided_by: Auth.user.name, old });
  }

  /* ---------- asking ---------- */
  async function send(rec) {
    try { await DB.insert('requests', Object.assign({ status: 'pending', by_user: Auth.user.id }, rec)); }
    catch (e) { if (e.raw === 'Too many waiting requests.') throw new Error(t('tooMany')); throw e; }
    beep('ok'); toast(t('sentForApproval'), '📨');
  }

  /* ---------- children added by the office, waiting ---------- */
  async function decideAdmission(s, ok) {
    if (!(await confirm(t(ok ? 'admitAsk' : 'rejectAdmitAsk', { name: s.name }), classOf(s), { icon: ok ? '✅' : '🗑️', danger: !ok }))) return false;
    if (DB.remote) await DB.remote.decideAdmission(s.id, ok);
    else if (ok) await DB.update('students', s.id, { approval: 'ok', active: true, disabled_on: null });
    else {
      for (const d of DB.where('documents', { student_id: s.id })) await DB.remove('documents', d.id);
      await DB.remove('students', s.id);
    }
    beep(ok ? 'win' : 'del'); toast(t(ok ? 'o_approved' : 'o_rejected'), ok ? '✅' : '❌');
    return true;
  }
  const admissionCard = (s, after) => h('div', { class: 'row static', 'data-admission': s.id }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, '🧒'),
    h('span', { class: 'grow' }, h('button', { type: 'button', class: 'plainlink', onclick: () => g.App.go('student-' + s.id) }, h('strong', null, s.name)), h('small', null, [classOf(s), s.adm_no].filter(Boolean).join(' · '))),
    h('div', { class: 'acts' }, btn('👍', t('approve'), async () => { if (await decideAdmission(s, true)) after(); }, 'primary', { 'data-admit': s.id }),
      btn('👎', t('reject'), async () => { if (await decideAdmission(s, false)) after(); }, 'soft', { 'data-refuse': s.id })));

  /* the fields of a table by name, in their parts */
  function grouped(table, names) {
    const out = [];
    let part = '';
    for (const f of S.E[table].fields) {
      if (!names.includes(f.n)) continue;
      if ((f.part || '') !== part) {
        if (part) out.push({ type: 'head', end: true });
        part = f.part || '';
        if (part) out.push({ type: 'head', label: t(part) });
      }
      if (f.n === 'perm_address') out.push({ n: 'same_address', type: 'bool', l: 'sameAddress' });
      out.push(f);
    }
    if (part) out.push({ type: 'head', end: true });
    return out;
  }

  /* only what was really changed is sent */
  function changed(fields, rec, values) {
    const out = {};
    for (const f of fields) {
      if (f.type === 'head' || f.n === 'same_address' || !(f.n in values)) continue;
      const v = values[f.n], had = rec[f.n];
      const same = f.type === 'bool' ? !!had === !!v : String(had ?? '') === String(v);
      if (!same && !(f.showIf && v === '')) out[f.n] = v;
    }
    return out;
  }

  /* one dialog for every kind of change: the boxes, a note, and "send" */
  function ask(o) {
    const f = form(o.fields, o.record, { isNew: !!o.isNew, free: true, say: { dob: v => g.I18N.dateWords(v) + ' · ' + t('ageYears', { n: years(v) }) } });
    const note = form([{ n: 'note', type: 'text', l: 'noteForSchool', max: 200 }], {}, { isNew: true });
    const same = () => {
      if (!f.part('same_address')) return;
      const on = !!f.get('same_address');
      if (on) { f.set('perm_address', f.get('address')); f.set('perm_pincode', f.get('pincode')); }
      f.hold('perm_address', on); f.hold('perm_pincode', on);
    };
    const todo = g.UI.todo(() => [f]);
    const body = h('div', null, h('p', { class: 'note' }, '📨 ' + t('askNote')), o.hint ? h('p', { class: 'note' }, '🔒 ' + o.hint) : null, f.el, note.el, todo.el);
    let busy = false;
    const submit = async () => {
      if (busy || !todo.go() || !note.ok) return false;
      const data = o.data(f.values());
      if (!data) { beep('err'); toast(t('nothingChanged'), '🤷'); return false; }
      busy = true;
      try { await send(Object.assign(o.staff ? { staff_id: o.staff.id } : { student_id: o.student.id }, { kind: o.kind, data, note: note.values().note }, o.guardian ? { guardian_id: o.guardian } : {})); }
      finally { busy = false; }
      m.close();
      if (o.after) o.after();
      return false;
    };
    const m = modal({ icon: o.icon, title: o.title, body, actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '📨', label: t('sendRequest'), kind: 'primary', id: 'sendRequest', run: submit }] });
    let checking = false;
    f.onchange = () => { if (checking) return; checking = true; try { same(); } finally { checking = false; } todo.update(); };
    f.onenter = submit;
    f.onchange();
    setTimeout(() => f.first() && f.first().focus(), 60);
    return m;
  }

  function askStudent(s, after) {
    const rec = DB.get('students', s.id) || s;
    const fields = grouped('students', S.ASKABLE.students.filter(n => n !== 'photo'));
    const record = Object.assign({}, rec, { same_address: !!(rec.address && rec.perm_address === rec.address && (rec.perm_pincode || '') === (rec.pincode || '')) });
    return ask({ icon: '🧒', title: t('changeDetails') + ' · ' + rec.name, student: rec, kind: 'student', fields, record, after,
      data: values => { const out = changed(fields, rec, values); return Object.keys(out).length ? out : null; } });
  }

  /* what this login may not see is empty on the form; left empty, the school keeps what it has */
  function askParent(s, p, after) {
    const rec = DB.get('guardians', p.id) || p;
    const fields = grouped('guardians', S.ASKABLE.guardians.filter(n => n !== 'photo'));
    const hidden = S.E.guardians.fields.some(f => f.pii && !S.mayField(Auth.user, 'guardians', f));
    return ask({ icon: SLOT_ICON[rec.relation] || '👤', title: t('changeDetails') + ' · ' + rec.name, student: s, guardian: rec.id, kind: 'parent', fields, record: rec, after,
      hint: hidden ? t('keepBlank') : '',
      data: values => { const out = changed(fields, rec, values); return Object.keys(out).length ? out : null; } });
  }

  function askNewParent(s, slot, after) {
    const field = n => S.E.guardians.fields.find(f => f.n === n);
    const fields = [Object.assign({}, field('name'), { r: 1 }), Object.assign({}, field('mobile'), { r: 1 })]
      .concat(slot === 'guardian' ? [field('kinship')] : [])
      .concat({ type: 'head', label: t('moreDetails') }, MORE.map(field), { type: 'head', end: true });
    return ask({ icon: SLOT_ICON[slot], title: t('addDetailsOf', { who: t('o_' + slot) }), student: s, kind: 'newparent', fields, record: { relation: slot }, isNew: true, after,
      data: values => {
        const out = { slot };
        for (const [k, v] of Object.entries(values)) if (v !== '' && v !== false && k !== 'relation') out[k] = v;
        return out;
      } });
  }

  /* a member of staff fills in their own details; an admin says yes or no */
  function askSelf(after) {
    const rec = DB.get('staff', Auth.user.staff_id);
    if (!rec) return;
    const fields = grouped('staff', S.STAFF_ASKABLE.filter(n => n !== 'photo'));
    return ask({ icon: '🧑‍🏫', title: t('changeDetails') + ' · ' + rec.name, staff: rec, kind: 'selfstaff', fields, record: rec, after,
      data: values => { const out = changed(fields, rec, values); return Object.keys(out).length ? out : null; } });
  }

  /* ---------- photo and papers ---------- */
  const childOf = id => DB.all('students').find(s => C.isParentOf(s, id));
  function mayAskPhoto(entity, rec) {
    if (rec && desk() && (entity === 'students' || (entity === 'guardians' && childOf(rec.id)))) return true;
    if (!rec || !family()) return false;
    const kids = Sc().mine().students;
    if (entity === 'students') return mayAsk(rec);
    if (entity === 'guardians') return kids.some(s => mayAskParent(s, rec.id));
    return false;
  }
  async function askPhoto(entity, rec, value) {
    const kid = entity === 'students' ? rec : desk() ? childOf(rec.id) : Sc().mine().students.find(s => C.isParentOf(s, rec.id));
    await send(Object.assign({ student_id: kid.id, kind: entity === 'students' ? 'student' : 'parent', data: { photo: value } }, entity === 'students' ? {} : { guardian_id: rec.id }));
  }
  /* `of` says whose paper: { student_id } of the child, with guardian_id for a parent's */
  const mayAskDoc = of => { const s = DB.get('students', of.student_id); return of.guardian_id ? mayAskParent(s, of.guardian_id) : mayAsk(s); };
  const askDoc = (of, kind, image) => send(Object.assign({ kind: 'document', data: { kind, image } }, of));
  const askRemoveDoc = (of, d) => send(Object.assign({ kind: 'removedoc', data: { doc_id: d.id, kind: d.kind } }, of));
  /* papers asked for and not answered yet */
  const waitingDocs = of => waiting().filter(r => r.student_id === of.student_id && (r.guardian_id || '') === (of.guardian_id || '') && (r.kind === 'document' || r.kind === 'removedoc'));
  const docOf = r => parts(r).doc;

  /* ---------- on the child's page ---------- */
  function panel(s, again) {
    const list = waiting().filter(r => r.student_id === s.id).sort(newest);
    const asks = mayAsk(s);
    if (!list.length && !asks) return null;
    return h('section', { class: 'requests' },
      asks ? h('div', { class: 'actions' }, btn('✏️', t('changeDetails'), () => askStudent(s, again), 'primary', { id: 'askChild' })) : null,
      list.length ? h('h3', null, icon('⏳'), ' ', t('waitingApproval')) : null,
      list.length ? h('div', { class: 'rows' }, list.map(r => card(r, again))) : null);
  }
  /* a father, mother or guardian the school has nothing about yet */
  function newParentButtons(s, again) {
    if (!mayAsk(s)) return null;
    const asked = waiting().filter(r => r.student_id === s.id && r.kind === 'newparent').map(r => parts(r).slot);
    const free = Object.keys(SLOT_OF).filter(slot => !filled(s, slot) && !asked.includes(slot));
    return free.length ? h('div', { class: 'actions' }, free.map(slot => btn('➕', t('addDetailsOf', { who: t('o_' + slot) }), () => askNewParent(s, slot, again), 'soft', { 'data-new': slot }))) : null;
  }

  /* ---------- pages ---------- */
  /* for the school: what waits for this person, and what was answered lately */
  function approvals(root) {
    const again = () => { if (location.hash === '#do-approvals') approvals(root); };
    const all = Sc().scoped('requests', DB.all('requests')).slice().sort(newest);
    const open_ = all.filter(r => r.status === 'pending');
    const past = all.filter(r => r.status !== 'pending');
    const leaves = Sc().scoped('leaves', DB.live('leaves')).filter(x => x.status === 'pending' && Sc().mayDecideLeave(x));
    const head = (ic, label, n) => h('h3', null, icon(ic), ' ', t(label) + (n ? ' (' + n + ')' : ''));
    const fresh = admissions();
    const body = h('div', { class: 'stack' },
      fresh.length ? h('section', { class: 'panel' }, head('🧒', 'newAdmissions', fresh.length), h('div', { class: 'rows' }, fresh.map(s => admissionCard(s, again)))) : null,
      newPickups().length ? h('section', { class: 'panel' }, head('🤝', 'pickups', newPickups().length), h('div', { class: 'rows' }, newPickups().map(p => {
        const kid = DB.get('students', p.student_id) || {};
        const say = async status => { await DB.update('pickups', p.id, { status }); toast(t(status === 'active' ? 'o_approved' : 'o_rejected'), status === 'active' ? '✅' : '❌'); again(); };
        return h('div', { class: 'row static' }, g.UI.avatar(p, '🤝'), h('span', { class: 'grow' }, h('strong', null, p.name + ' · ' + p.card_no), h('small', null, t('o_' + p.relation) + ' · ' + g.UI.maskMobile(p.mobile) + ' · ' + kid.name)),
          h('div', { class: 'acts' }, btn('👍', t('approve'), () => say('active'), 'primary', { 'data-pickok': p.id }), btn('👎', t('reject'), () => say('blocked'), 'soft')));
      }))) : null,
      h('section', { class: 'panel' }, head('⏳', 'waitingForYou', open_.length + leaves.length),
        open_.length ? Sc().paged(open_, r => card(r, again), 20) : null,
        leaves.length ? h('div', { class: 'rows' }, leaves.map(x => Sc().rowCard('leaves', x, () => Sc().detail('leaves', x, again)))) : null,
        !open_.length && !leaves.length ? Sc().empty(t('nothingWaiting'), '🎉') : null),
      past.length ? h('section', { class: 'panel' }, head('🗃️', 'decided'), Sc().paged(past, r => card(r, again), 10)) : null);
    Sc().shell(root, { title: t('approvals'), icon: '📝', hint: t('approvalsHint'), body });
  }
  /* for a family: everything they asked and what became of it */
  function myRequests(root) {
    const again = () => { if (location.hash === '#do-myrequests') myRequests(root); };
    const list = Sc().scoped('requests', DB.all('requests')).slice().sort(newest);
    const kids = Sc().mine().students;
    const body = h('div', { class: 'stack' },
      kids.length ? h('div', { class: 'actions' }, kids.map(k => btn('✏️', t('changeDetails') + (kids.length > 1 ? ' · ' + k.name : ''), () => g.App.go('student-' + k.id), 'soft', { 'data-kid': k.id }))) : null,
      h('section', { class: 'panel' }, list.length ? Sc().paged(list, r => card(r, again), 20) : Sc().empty(t('noRequests'))));
    Sc().shell(root, { title: t('myRequests'), icon: '📨', hint: t('askNote'), body });
  }

  g.Requests = { askSelf, about, desk, send, admissions, decideAdmission, mayAsk, mayAskParent, mayAskPhoto, mayAskDoc, askPhoto, askDoc, askRemoveDoc, waitingDocs, docOf, askStudent, askParent, askNewParent,
    panel, newParentButtons, card, open, decide, canDecide, waitingCount };
  g.Modules.approvals = approvals;
  g.Modules.myrequests = myRequests;
})(window);
