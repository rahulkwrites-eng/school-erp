/* store.js
   All records live here. When config.js has a Supabase project they are in that online database.
   Without one, the app keeps them in this browser, and a switch on the front page picks:
   - Demo: made-up schools, built on this device and kept in their own box (IndexedDB).
   - Real: the school's own records (localStorage).
   One installation can hold many schools. The screens see one school at a time
   (the one on screen); the logins and the list of schools are shared.
   Screens never talk to storage directly. */
(function (g) {
  'use strict';

  const PREFIX = 'erp1:';
  const memory = {};

  function read(key) {
    try { const v = localStorage.getItem(PREFIX + key); if (v !== null) return v; } catch (e) { /* storage blocked */ }
    return key in memory ? memory[key] : null;
  }
  function write(key, value) {
    memory[key] = value;
    try { localStorage.setItem(PREFIX + key, value); return true; } catch (e) { return false; }
  }
  function drop(key) {
    delete memory[key];
    try { localStorage.removeItem(PREFIX + key); } catch (e) { /* storage blocked */ }
  }
  const json = (s, fallback) => { try { return s ? JSON.parse(s) : fallback; } catch (e) { return fallback; } };

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => ymd(new Date());
  const nowTime = () => { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const currentYear = () => Object.assign(new Error('current_session'), { code: 'current_session' });

  /* ?mode=demo or ?mode=real in a link picks the side; after that it is remembered */
  function startMode() {
    if (g.CONFIG && g.CONFIG.SUPABASE_URL && g.CONFIG.SUPABASE_KEY) return false; /* a school with its own database has no demo side */
    let wanted = '';
    try { wanted = new URLSearchParams(g.location.search).get('mode') || ''; } catch (e) { /* no address bar */ }
    if (wanted === 'demo' || wanted === 'real') write('appmode', wanted);
    return read('appmode') === 'demo';
  }

  /* look and feel choices are the same on both sides; everything else is kept apart */
  const PREFS = ['skin', 'lang', 'big', 'mute', 'idle'];

  /* ---------- the demo's own box: IndexedDB holds far more than localStorage ---------- */
  const shelf = {
    db: null,
    open() {
      if (this.db) return Promise.resolve(this.db);
      return new Promise(res => {
        let req;
        try { req = g.indexedDB.open('erp1-demo', 1); } catch (e) { return res(null); }
        req.onupgradeneeded = () => req.result.createObjectStore('t');
        req.onsuccess = () => res((this.db = req.result));
        req.onerror = req.onblocked = () => res(null);
      });
    },
    async all() {
      const db = await this.open();
      if (!db) return null;
      return new Promise(res => {
        const out = {};
        const cursor = db.transaction('t').objectStore('t').openCursor();
        cursor.onsuccess = () => { const c = cursor.result; if (c) { out[c.key] = c.value; c.continue(); } else res(out); };
        cursor.onerror = () => res(null);
      });
    },
    async put(key, value) {
      const db = await this.open();
      if (!db) return;
      try { db.transaction('t', 'readwrite').objectStore('t').put(value, key); } catch (e) { /* full or closing */ }
    },
    async replace(entries) {
      const db = await this.open();
      if (!db) return;
      await new Promise(res => {
        const tx = db.transaction('t', 'readwrite'), box = tx.objectStore('t');
        box.clear();
        for (const [k, v] of Object.entries(entries)) box.put(v, k);
        tx.oncomplete = tx.onerror = tx.onabort = () => res();
      });
    }
  };

  const DB = {
    demo: startMode(),
    cache: {},
    remote: null,
    actor: null,
    active: null,    /* id of the school on screen */
    viewYear: null,  /* a school year picked on screen, per school */
    onStorageFull: null,

    setMode(mode) { write('appmode', mode === 'demo' ? 'demo' : 'real'); },
    /* is this the online database? */
    cloud() { return !this.demo && !!(this.remote || (g.Remote && g.Remote.configured())); },

    metaKey(key) { return 'm:' + (this.demo && !PREFS.includes(key) ? 'demo:' : '') + key; },
    meta(key, fallback) { return json(read(this.metaKey(key)), fallback); },
    setMeta(key, value) { write(this.metaKey(key), JSON.stringify(value)); },

    /* ---------- which school ---------- */
    sid() {
      if (this.active) return this.active;
      const list = this.rows('school');
      const saved = this.meta('sid', '');
      const found = list.find(s => s.id === saved) || list.find(s => s.active !== false) || list[0];
      if (found) this.active = found.id;
      return found ? found.id : 'school';
    },
    setSchool(id) { this.active = id || null; this.viewYear = null; this.setMeta('sid', id || ''); },
    schools() { return this.rows('school'); },

    /* each school's records sit in their own place; the first school keeps the plain names.
       Online, only the school on screen is in memory, so the plain name is used. */
    keyOf(t) {
      if (this.cloud() || g.SCHEMA.SHARED.includes(t)) return t;
      const s = this.sid();
      return s === 'school' ? t : s + '/' + t;
    },

    rows(t) {
      const k = this.keyOf(t);
      if (!this.cache[k]) this.cache[k] = this.demo || this.cloud() ? [] : json(read('t:' + k), []);
      return this.cache[k];
    },

    pending: null,
    save(t) {
      if (this.cloud()) return;
      const k = this.keyOf(t);
      if (this.pending) this.pending.add(k); else this.persist(k);
    },
    persist(k) {
      const list = this.cache[k] || [];
      if (this.demo) {
        shelf.put(k, list);
        /* once something is changed by hand, keep it: see loadDemo */
        if (this.demoInfo && !this.demoInfo.touched && !k.endsWith('audit_log')) { this.demoInfo.touched = true; shelf.put('_info', this.demoInfo); }
        return;
      }
      if (!write('t:' + k, JSON.stringify(list)) && this.onStorageFull) this.onStorageFull();
    },
    /* many changes, one write to storage */
    async batch(work) {
      const outer = this.pending;
      this.pending = outer || new Set();
      try { return await work(); }
      finally {
        if (!outer) { const touched = this.pending; this.pending = null; touched.forEach(k => this.persist(k)); }
      }
    },

    /* logins of all schools are kept together: show this school's (an owner also sees owners) */
    all(t) {
      const list = this.rows(t);
      if (t !== 'users') return list;
      const s = this.sid(), boss = !!this.actor && this.actor.role === 'super_admin';
      return list.filter(u => u.school_id === s || (!u.school_id && boss));
    },
    live(t) { return this.all(t).filter(r => r.active !== false); },
    get(t, id) { if (!id) return null; return this.rows(t).find(r => r.id === id) || null; },
    where(t, q) { return this.all(t).filter(r => Object.keys(q).every(k => r[k] === q[k])); },
    /* online, a scanned paper is not sent with the lists: it is fetched when somebody opens it */
    async picture(t, id, field) {
      const rec = this.get(t, id);
      if (rec && rec[field]) return rec[field];
      return this.remote && this.remote.picture ? this.remote.picture(t, id, field) : '';
    },
    one(t, q) { return this.where(t, q)[0] || null; },

    /* ---------- which year ---------- */
    year() {
      const list = this.live('sessions');
      const picked = this.viewYear && this.viewYear[this.sid()];
      return list.find(s => s.id === picked) || this.current();
    },
    setYear(id) { this.viewYear = Object.assign({}, this.viewYear, { [this.sid()]: id }); },
    /* the year the school is in now */
    current() {
      const list = this.live('sessions');
      if (list.some(s => s.is_current)) return list.find(s => s.is_current);
      /* no year is marked: take the one today falls in, else the newest */
      const day = today();
      return list.find(s => String(s.start_date) <= day && day <= String(s.end_date)) || list.slice().sort((a, b) => String(b.start_date).localeCompare(String(a.start_date)))[0] || null;
    },
    /* the year on screen when it is an earlier one: that one is only for looking */
    pastYear() {
      const now = this.current(), shown = this.year();
      return now && shown && shown.id !== now.id && String(shown.start_date) < String(now.start_date) ? shown : null;
    },

    /* Returns the name of the field that clashes with another record, or null. */
    clash(t, row, id) {
      const def = g.SCHEMA.E[t];
      const others = this.rows(t).filter(r => r.id !== id);
      for (const f of def.fields) {
        if (f.u && row[f.n] !== undefined && row[f.n] !== '' && row[f.n] !== null) {
          const v = String(row[f.n]).trim().toLowerCase();
          if (others.some(r => String(r[f.n] ?? '').trim().toLowerCase() === v)) return f.n;
        }
      }
      for (const group of (def.uniq || []).concat(def.perSchool || [])) {
        if (group.every(n => row[n] !== undefined && row[n] !== '') &&
            others.some(r => group.every(n => String(r[n] ?? '').toLowerCase() === String(row[n]).toLowerCase()))) return group[group.length - 1];
      }
      /* one payment of salary for a month; one UPI, bank or cheque number for one payment */
      if (t === 'salaries' && !row.cancelled && others.some(r => !r.cancelled && r.staff_id === row.staff_id && r.month === row.month)) return 'month';
      if (t === 'payments' && row.txn_id && !row.cancelled && row.status !== 'rejected') {
        const key = r => [r.mode, String(r.bank || '').toLowerCase(), String(r.txn_id || '').trim().toLowerCase()].join('|');
        if (others.some(r => r.txn_id && !r.cancelled && r.status !== 'rejected' && key(r) === key(row))) return 'txn_id';
      }
      if (t === 'students' && g.Calc.rollTaken(others, Object.assign({}, row, { id }))) return 'roll_no';
      if (t === 'students' && g.Calc.boardRollTaken(others, Object.assign({}, row, { id }))) return 'board_roll_no';
      return null;
    },

    /* what a new record also needs: a login's school; the year and class of marks */
    complete(t, rec) {
      if (t === 'users') {
        if (!rec.school_id) rec.school_id = rec.role === 'super_admin' ? null : this.sid();
      } else if (t === 'fee_structure' || t === 'concessions') {
        /* fee rates and discounts belong to one school year: the running one, unless another was named */
        if (!rec.session_id) { const y = this.current(); if (y) rec.session_id = y.id; }
      } else if (t === 'requests') {
        /* what is asked about, said by name (online the database works this out again for itself) */
        Object.assign(rec, g.Calc.requestMarks(rec.kind, rec.data || {}));
        if (!rec.status) rec.status = 'pending';
      } else if (t === 'marks' || t === 'exam_schedule') {
        if (!rec.session_id) { const y = this.year(); if (y) rec.session_id = y.id; }
        if (t === 'marks' && !rec.section_id) { const s = this.get('students', rec.student_id); if (s) rec.section_id = s.section_id; }
      }
      return rec;
    },

    async insert(t, row, opt) {
      const rec = this.complete(t, Object.assign({ id: uid(), active: true, created_at: new Date().toISOString() }, row));
      /* who added it (online the database writes this down itself) */
      if (!this.cloud() && this.actor && !rec.by_user) rec.by_user = this.actor.id;
      if (this.remote) Object.assign(rec, await this.remote.insert(t, rec));
      this.rows(t).push(rec);
      this.save(t);
      if (!(opt && opt.quiet)) this.log('create', t, rec.id);
      return rec;
    },

    /* many records at once (from a file): online they travel in a few big requests */
    async insertMany(t, list, progress) {
      const recs = list.map(row => this.complete(t, Object.assign({ id: uid(), active: true, created_at: new Date().toISOString() }, row)));
      if (!this.cloud() && this.actor) for (const rec of recs) if (!rec.by_user) rec.by_user = this.actor.id;
      if (this.remote) await this.remote.insertMany(t, recs, progress);
      this.rows(t).push(...recs);
      this.save(t);
      this.log('create', t, '');
      return recs;
    },

    /* a day's attendance: the new marks and the changed ones travel together, not one by one */
    async saveDay(t, fresh, changed) {
      const now = new Date().toISOString();
      const added = fresh.map(row => this.complete(t, Object.assign({ id: uid(), active: true, created_at: now }, row)));
      if (!this.cloud() && this.actor) for (const r of added) r.by_user = r.by_user || this.actor.id;
      const updated = changed.map(c => Object.assign({}, this.get(t, c.id), c.patch));
      if (this.remote && (added.length || updated.length)) await this.remote.upsert(t, added.concat(updated));
      const list = this.rows(t), byId = new Map(updated.map(r => [r.id, r]));
      if (byId.size) for (const r of list) if (byId.has(r.id)) Object.assign(r, byId.get(r.id));
      list.push(...added);
      this.save(t);
    },

    /* admission, roll and board numbers of several children written together, so that two can change places */
    async setNumbers(rows) {
      if (!rows.length) return;
      if (this.remote) return this.remote.setNumbers(rows);
      for (const r of rows) {
        const patch = Object.assign({}, r);
        delete patch.id;
        await this.update('students', r.id, patch);
      }
    },

    /* A receipt or admission number can be taken from another device in the meantime: look again and take the next one.
       `make` gives the number for `field`, or (with no field) every number the record needs. */
    async insertNumbered(t, field, make, row, opt) {
      for (let tries = 0; ; tries++) {
        try { return await this.insert(t, Object.assign({}, row, field ? { [field]: make() } : make()), opt); }
        catch (e) {
          if (!this.remote || e.code !== '23505' || tries >= 2 || /_pkey/.test(e.raw || '')) throw e;
          await this.remote.reloadTable(t);
        }
      }
    },

    async update(t, id, patch, opt) {
      const rec = this.get(t, id);
      if (!rec) return null;
      if (t === 'users' && 'school_id' in patch && !patch.school_id) {
        patch = Object.assign({}, patch, { school_id: (patch.role || rec.role) === 'super_admin' ? null : rec.school_id || this.sid() });
      }
      if (this.losesCurrentYear(t, rec, patch)) throw currentYear();
      if ('active' in patch && !!patch.active !== (rec.active !== false) && (g.SCHEMA.E[t] || { fields: [] }).fields.some(f => f.n === 'disabled_on')) {
        patch = Object.assign({}, patch, { disabled_on: patch.active ? null : patch.disabled_on || today() });
      }
      /* a child moved to another section gets the next roll number there; one brought back keeps theirs
         unless somebody else has it by now */
      if (t === 'students') {
        const moved = 'section_id' in patch && patch.section_id !== rec.section_id;
        const back = patch.active === true && rec.active === false;
        const next = Object.assign({}, rec, patch);
        if ((moved || back) && next.active !== false && !('roll_no' in patch) && (moved || !next.roll_no || g.Calc.rollTaken(this.rows(t), next))) {
          patch = Object.assign({}, patch, { roll_no: g.Calc.nextRoll(this.rows(t).filter(x => x.id !== id), next.section_id) });
        }
        if (back && g.Calc.boardRollTaken(this.rows(t), next)) patch = Object.assign({}, patch, { board_roll_no: null });
      }
      if (this.remote) await this.remote.update(t, id, patch);
      const changes = this.cloud() || (opt && opt.quiet) ? null : this.diff(t, rec, patch);
      Object.assign(rec, patch);
      this.save(t);
      if (changes) this.log('update', t, id, changes);
      return rec;
    },

    /* what an update changes, from what to what; private details and pictures are only named, never copied */
    diff(t, rec, patch) {
      const def = g.SCHEMA.E[t], out = {};
      for (const k of Object.keys(patch)) {
        if (k === 'salt' || k === 'hash') { out.password = true; continue; }
        const f = def.fields.find(x => x.n === k);
        if (!f && k !== 'active') continue;
        const bool = k === 'active' || f.type === 'bool';
        const was = bool ? (k === 'active' ? rec[k] !== false : !!rec[k]) : rec[k] ?? '';
        const now = bool ? !!patch[k] : patch[k] ?? '';
        if (String(was) !== String(now)) out[k] = f && (f.pii || f.type === 'image') ? true : [was, now];
      }
      return Object.keys(out).length ? out : null;
    },

    /* Every screen counts by the running year: it may not be switched off or left with no year marked. */
    losesCurrentYear(t, rec, patch) {
      if (t !== 'sessions' || !('active' in patch || 'is_current' in patch)) return false;
      const on = 'active' in patch ? !!patch.active : rec.active !== false;
      const marked = 'is_current' in patch ? !!patch.is_current : !!rec.is_current;
      if (marked) return !on;
      return !!rec.is_current && !this.all('sessions').some(s => s.id !== rec.id && s.is_current);
    },

    /* Which records still point at this one. A record that points twice (a child whose father
       is also the first contact) is counted once. */
    refs(t, id) {
      const found = new Map();
      for (const { entity, field } of g.SCHEMA.REFS[t] || []) {
        for (const r of this.rows(entity)) {
          if (r[field] !== id) continue;
          if (!found.has(entity)) found.set(entity, { field, ids: new Set() });
          found.get(entity).ids.add(r.id);
        }
      }
      return [...found].map(([entity, x]) => ({ entity, field: x.field, n: x.ids.size }));
    },

    /* The people further down, told first: a class holds its children through its sections. */
    people(t, id) {
      const through = { classes: ['sections', 'class_id', 'students', 'section_id'], departments: ['designations', 'department_id', 'staff', 'designation_id'], vehicles: ['routes', 'vehicle_id', 'students', 'route_id'] }[t];
      if (!through) return [];
      const [mid, up, entity, field] = through;
      const ids = new Set(this.rows(mid).filter(r => r[up] === id).map(r => r.id));
      const n = this.rows(entity).filter(r => ids.has(r[field]) && r.active !== false).length;
      return n ? [{ entity, n }] : [];
    },

    /* several records at once, in one request; none goes if any of them is still in use */
    async removeMany(t, ids) {
      if (!ids.length) return 0;
      for (const id of ids) { const used = this.refs(t, id); if (used.length) { const e = new Error('in_use'); e.code = 'in_use'; e.refs = used; throw e; } }
      if (this.remote) await this.remote.removeMany(t, ids);
      const gone = new Set(ids), list = this.rows(t);
      for (let i = list.length - 1; i >= 0; i--) if (gone.has(list[i].id)) list.splice(i, 1);
      this.save(t);
      for (const name of g.SCHEMA.ORDER) for (const f of g.SCHEMA.E[name].fields) {
        if (!f.weak || f.ref !== t) continue;
        const rows = this.rows(name), had = rows.length;
        for (let k = rows.length - 1; k >= 0; k--) if (gone.has(rows[k][f.n])) rows.splice(k, 1);
        if (rows.length !== had) this.save(name);
      }
      this.log('delete', t, '');
      return ids.length;
    },

    async remove(t, id, opt) {
      if (t === 'sessions' && (this.get(t, id) || {}).is_current) throw currentYear();
      /* a school is switched off, never deleted: all its records hang on it */
      const used = t === 'school' ? [] : this.refs(t, id);
      if (t === 'school' || used.length) { const e = new Error('in_use'); e.code = 'in_use'; e.refs = used; throw e; }
      if (this.remote) await this.remote.remove(t, id);
      const list = this.rows(t);
      const i = list.findIndex(r => r.id === id);
      if (i < 0) return false;
      list.splice(i, 1);
      this.save(t);
      /* what only notes something about this record (a family's requests) goes with it, as the database does */
      for (const name of g.SCHEMA.ORDER) for (const f of g.SCHEMA.E[name].fields) {
        if (!f.weak || f.ref !== t) continue;
        const rows = this.rows(name), had = rows.length;
        for (let k = rows.length - 1; k >= 0; k--) if (rows[k][f.n] === id) rows.splice(k, 1);
        if (rows.length !== had) this.save(name);
      }
      if (!(opt && opt.quiet)) this.log('delete', t, id);
      return true;
    },

    setActive(t, id, on) { return this.update(t, id, { active: !!on }); },

    log(action, entity, recordId, changes) {
      if (this.cloud() || entity === 'audit_log') return; /* the database writes its own log */
      const list = this.rows('audit_log');
      list.push(Object.assign({ id: uid(), at: new Date().toISOString(), by_user: this.actor ? this.actor.username : '', action, entity, record_id: recordId || '' }, changes ? { changes } : {}));
      if (list.length > 400) list.splice(0, list.length - 400);
      this.save('audit_log');
    },

    /* ---------- the school on screen ---------- */
    school() { const s = this.sid(); return this.get('school', s) || { id: s, name: 'Gyanodaya Public School' }; },
    async saveSchool(patch) {
      const s = this.sid();
      if (this.get('school', s)) return this.update('school', s, patch);
      const row = Object.assign({ id: s }, patch);
      if (!row.code && !this.cloud()) row.code = this.newCode(row.name); /* online the database makes it */
      return this.insert('school', row);
    },
    /* a short school code from the initials, like GV01 */
    newCode(name) {
      const initials = (String(name || '').toUpperCase().match(/\b[A-Z0-9]/g) || []).join('').slice(0, 3) || 'SCH';
      const taken = new Set(this.rows('school').map(s => String(s.code || '').toUpperCase()));
      for (let i = 1; ; i++) { const code = initials + pad(i); if (!taken.has(code)) return code; }
    },

    /* records kept in this browser by the one-school version get a school, a code and a year */
    upgrade() {
      if (this.demo || this.cloud()) return;
      const schools = this.rows('school');
      if (!schools.length) return;
      let n = 0;
      for (const u of this.rows('users')) if (u.school_id === undefined) { u.school_id = u.role === 'super_admin' ? null : schools[0].id; n++; }
      if (n) this.save('users');
      n = 0;
      for (const s of schools) if (!s.code) { s.code = this.newCode(s.name); n++; }
      if (n) this.save('school');
      const year = this.year();
      if (!year) return;
      /* fee rates and discounts from before they were kept year by year: the running year keeps them, the others get a copy */
      const running = this.current();
      for (const t of ['fee_structure', 'concessions']) {
        const loose = this.rows(t).filter(r => !r.session_id);
        if (!loose.length) continue;
        const same = t === 'fee_structure' ? ['class_id', 'fee_head_id'] : ['student_id', 'reason'];
        for (const r of loose) {
          for (const y of this.all('sessions')) {
            if (y.id !== running.id && !this.rows(t).some(x => x.session_id === y.id && same.every(k => x[k] === r[k]))) this.rows(t).push(Object.assign({}, r, { id: uid(), session_id: y.id }));
          }
          r.session_id = running.id;
        }
        this.save(t);
      }
      for (const t of ['marks', 'exam_schedule']) {
        n = 0;
        for (const r of this.rows(t)) {
          if (!r.session_id) { r.session_id = year.id; n++; }
          if (t === 'marks' && !r.section_id) { const s = this.get('students', r.student_id); if (s) { r.section_id = s.section_id; n++; } }
        }
        if (n) this.save(t);
      }
    },

    /* ---------- demo schools ---------- */
    /* Built on this device the first time. An untouched demo is made again each day, so that today's
       attendance and this month's fees look current; a changed one is kept for a week. */
    async loadDemo(make, version) {
      const saved = await shelf.all();
      const info = saved && saved._info;
      if (info && info.version === version && Date.now() - info.made < 7 * 864e5 && (info.touched || info.day === today())) {
        delete saved._info;
        this.cache = saved;
        this.demoInfo = info;
      } else {
        const built = await make();
        this.cache = { school: built.schools, users: built.users };
        for (const [s, tables] of Object.entries(built.data)) for (const [t, list] of Object.entries(tables)) this.cache[s === 'school' ? t : s + '/' + t] = list;
        this.demoInfo = { version, made: Date.now(), day: today() };
        await shelf.replace(Object.assign({ _info: this.demoInfo }, this.cache));
      }
      this.active = null;
    },
    resetDemo() { return shelf.replace({}); },

    /* ---------- backup ---------- */
    /* One JSON file with everything of the school on screen, to move it to a computer or database. */
    /* full = lists asked from the database because this device holds only part of them */
    backup(full) {
      const tables = {};
      const sid = this.sid();
      for (const t of g.SCHEMA.ORDER) {
        const list = t === 'school' ? this.rows(t).filter(r => r.id === sid) : (full && full[t]) || this.all(t);
        if (list.length) tables[t] = list;
      }
      return { app: 'gyanodaya-erp', version: 1, at: new Date().toISOString(), tables };
    },

    check(data) {
      return !!(data && data.app === 'gyanodaya-erp' && data.tables && typeof data.tables === 'object');
    },

    /* everything of every school kept in this browser */
    wipe() {
      if (this.demo || this.cloud()) return;
      try { for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX + 't:')) localStorage.removeItem(k); } catch (e) { /* storage blocked */ }
      for (const k of Object.keys(memory)) if (k.startsWith('t:')) delete memory[k];
      this.cache = {};
      this.setSchool(null);
    },
    /* the records of the school on screen (its profile and logins stay) */
    clearSchool() {
      for (const t of g.SCHEMA.ORDER.concat(['audit_log'])) {
        if (g.SCHEMA.SHARED.includes(t)) continue;
        this.cache[this.keyOf(t)] = [];
        this.save(t);
      }
    },

    /* the file's records, made ready for the school on screen */
    prepare(data) {
      const S = g.SCHEMA, sid = this.sid();
      const from = Array.isArray(data.tables.school) && data.tables.school[0];
      /* online, another school's file gets new record ids, so that school is never touched */
      const prefix = this.cloud() && from && from.id !== sid ? sid + '_' : '';
      const clean = (t, list) => {
        const fields = S.E[t].fields;
        const allowed = new Set(fields.map(f => f.n).concat(['id', 'active', 'created_at', 'salt', 'hash', 'by_user']));
        return list.filter(r => r && typeof r.id === 'string').map(r => {
          const o = {};
          for (const k of Object.keys(r)) if (allowed.has(k)) o[k] = r[k];
          if (prefix && !S.SHARED.includes(t)) {
            o.id = prefix + o.id;
            for (const f of fields) if (f.type === 'ref' && !S.SHARED.includes(f.ref) && o[f.n]) o[f.n] = prefix + o[f.n];
          }
          return o;
        });
      };
      const tables = {};
      for (const t of IMPORT_ORDER) if (Array.isArray(data.tables[t])) tables[t] = clean(t, data.tables[t]);
      /* a file's place in storage carries its school's id, so another school's files are left behind */
      if (prefix) delete tables.files;
      const profile = tables.school && tables.school[0];
      if (profile) {
        profile.id = sid;
        if (profile.code && this.rows('school').some(x => x.id !== sid && String(x.code || '').toLowerCase() === String(profile.code).toLowerCase())) delete profile.code;
        const here = this.get('school', sid);
        if (!profile.code && here && here.code) profile.code = here.code;
        else if (!profile.code && !this.cloud()) profile.code = this.newCode(profile.name);
      }
      return { tables, profile };
    },

    /* what putting the file in would do: records that are new, changed or the same and, in this browser, the ones that would go */
    compare(data, full) {
      const { tables } = this.prepare(data);
      const S = g.SCHEMA, out = { added: 0, changed: 0, same: 0, removed: 0 };
      for (const t of IMPORT_ORDER) {
        if (t === 'users') continue;
        const list = tables[t];
        if (!list) { if (!this.cloud() && !S.SHARED.includes(t)) out.removed += this.all(t).length; continue; }
        const old = new Map((t === 'school' ? this.rows('school').filter(r => r.id === this.sid()) : (full && full[t]) || this.all(t)).map(r => [r.id, r]));
        const fields = S.E[t].fields;
        const value = (r, k, f) => (k === 'active' ? r.active !== false : f.type === 'bool' ? !!r[k] : String(r[k] ?? ''));
        for (const r of list) {
          const o = old.get(r.id);
          if (!o) out.added++;
          else if (r.active !== undefined && value(r, 'active') !== value(o, 'active') || fields.some(f => r[f.n] !== undefined && value(r, f.n, f) !== value(o, f.n, f))) out.changed++;
          else out.same++;
          old.delete(r.id);
        }
        if (!this.cloud() && t !== 'school') out.removed += old.size;
      }
      return out;
    },

    /* puts a backup into the school on screen */
    async restore(data) {
      if (!this.check(data)) throw new Error('bad_file');
      const S = g.SCHEMA, sid = this.sid();
      const { tables, profile } = this.prepare(data);
      /* online nothing is wiped, so a file whose names clash with what is already there cannot go in */
      if (this.cloud() && IMPORT_ORDER.some(t => t !== 'users' && t !== 'school' && tables[t] && tables[t].some(r => this.clash(t, r, r.id)))) throw new Error('not_empty');
      if (!this.cloud()) this.clearSchool();
      let count = 0;
      /* parents before children, so the database accepts every link */
      for (const t of IMPORT_ORDER) {
        const list = tables[t];
        if (!list) continue;
        if (t === 'users') {
          if (!this.cloud()) count += this.restoreUsers(list, sid); /* online, logins are made in Supabase itself */
        } else if (t === 'school') {
          if (!profile) continue;
          if (!this.cloud()) {
            const schools = this.rows('school'), i = schools.findIndex(x => x.id === sid);
            if (i < 0) schools.push(profile); else schools[i] = profile;
            this.save('school');
          } else if (this.get('school', sid)) {
            const patch = Object.assign({}, profile);
            delete patch.id;
            await this.remote.update('school', sid, patch); /* a school's office may change its profile, not add one */
          } else await this.remote.upsert('school', [profile]);
          count++;
        } else {
          if (this.cloud()) await this.remote.upsert(t, list);
          else { this.cache[this.keyOf(t)] = list; this.save(t); }
          count += list.length;
        }
      }
      this.upgrade();
      return count;
    },
    /* the file's logins replace this school's, if the file has logins that can sign in */
    restoreUsers(list, sid) {
      const incoming = list.filter(u => u.hash);
      if (!incoming.length) return 0;
      const keep = this.rows('users').filter(u => u.school_id !== sid);
      const names = new Set(keep.map(u => String(u.username).toLowerCase()));
      const added = incoming.filter(u => !names.has(String(u.username).toLowerCase()) && !keep.some(k => k.id === u.id))
        .map(u => Object.assign(u, { school_id: u.role === 'super_admin' ? null : sid }));
      this.cache.users = keep.concat(added);
      this.save('users');
      return added.length;
    }
  };

  const IMPORT_ORDER = ['school', 'sessions', 'classes', 'departments', 'designations', 'subjects', 'class_subjects', 'periods', 'exam_types', 'grades', 'fee_heads', 'expense_heads', 'leave_types',
    'staff', 'duties', 'sections', 'guardians', 'vehicles', 'routes', 'students', 'pickups', 'enrolments', 'rooms', 'books', 'items', 'fee_structure', 'documents', 'timetable', 'homework', 'online_classes', 'class_joins', 'doubts', 'quizzes', 'quiz_keys', 'quiz_answers', 'questions', 'papers', 'online_exams', 'exam_sheets', 'exam_keys', 'exam_attempts', 'exam_checks',
    'student_attendance', 'staff_attendance', 'exam_schedule', 'marks', 'remarks', 'concessions', 'student_fees', 'payments', 'refunds', 'claims', 'expenses', 'salaries', 'leaves', 'requests', 'events', 'notices',
    'complaints', 'wishes', 'alerts', 'diary', 'diary_reads', 'early_pickups', 'slips', 'slip_answers', 'stars', 'arrangements', 'bus_ticks', 'chapters', 'chapter_done', 'consents', 'hpc', 'hpc_home', 'enquiries', 'visitors', 'certificates', 'issues', 'book_losses', 'allocations', 'gate_passes', 'hostel_attendance', 'mess_menu', 'stock_moves', 'files', 'users'];

  g.DB = DB;
  /* the website's own address, for links that go to other people (the Android app runs from its own files) */
  const site = () => (!g.location ? '' : g.location.hostname === 'appassets.androidplatform.net' ? (g.CONFIG && g.CONFIG.PUBLIC_URL) || 'https://rahulkwrites-eng.github.io/school-erp/' : g.location.origin + g.location.pathname);
  g.U = { uid, today, ymd, nowTime, pad, read, write, drop, site, IMPORT_ORDER };
})(typeof globalThis !== 'undefined' ? globalThis : this);
