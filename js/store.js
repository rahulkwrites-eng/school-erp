/* store.js
   All records live here. Without a database they are kept in this browser
   (localStorage). With Supabase set up in config.js the same calls also write
   to the database. Screens never talk to storage directly. */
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

  const DB = {
    cache: {},
    remote: null,
    actor: null,
    onStorageFull: null,

    meta(key, fallback) { return json(read('m:' + key), fallback); },
    setMeta(key, value) { write('m:' + key, JSON.stringify(value)); },

    rows(t) {
      if (!this.cache[t]) this.cache[t] = this.remote ? [] : json(read('t:' + t), []);
      return this.cache[t];
    },
    pending: null,
    save(t) {
      if (this.remote) return;
      if (this.pending) { this.pending.add(t); return; }
      if (!write('t:' + t, JSON.stringify(this.rows(t))) && this.onStorageFull) this.onStorageFull();
    },
    /* many changes, one write to storage */
    async batch(work) {
      const outer = this.pending;
      this.pending = outer || new Set();
      try { return await work(); }
      finally {
        if (!outer) { const touched = this.pending; this.pending = null; touched.forEach(t => this.save(t)); }
      }
    },

    all(t) { return this.rows(t); },
    live(t) { return this.rows(t).filter(r => r.active !== false); },
    get(t, id) { if (!id) return null; return this.rows(t).find(r => r.id === id) || null; },
    where(t, q) { return this.rows(t).filter(r => Object.keys(q).every(k => r[k] === q[k])); },
    one(t, q) { return this.where(t, q)[0] || null; },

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
      for (const group of def.uniq || []) {
        if (group.every(n => row[n] !== undefined && row[n] !== '') &&
            others.some(r => group.every(n => String(r[n] ?? '').toLowerCase() === String(row[n]).toLowerCase()))) return group[group.length - 1];
      }
      return null;
    },

    async insert(t, row, opt) {
      const rec = Object.assign({ id: uid(), active: true, created_at: new Date().toISOString() }, row);
      if (this.remote) Object.assign(rec, await this.remote.insert(t, rec));
      this.rows(t).push(rec);
      this.save(t);
      if (!(opt && opt.quiet)) this.log('create', t, rec.id);
      return rec;
    },

    /* A receipt or admission number can be taken from another device in the meantime: look again and take the next one. */
    async insertNumbered(t, field, make, row, opt) {
      for (let tries = 0; ; tries++) {
        try { return await this.insert(t, Object.assign({}, row, { [field]: make() }), opt); }
        catch (e) {
          if (!this.remote || e.code !== '23505' || tries >= 2) throw e;
          await this.remote.reloadTable(t);
        }
      }
    },

    async update(t, id, patch, opt) {
      const rec = this.get(t, id);
      if (!rec) return null;
      if (this.remote) await this.remote.update(t, id, patch);
      Object.assign(rec, patch);
      this.save(t);
      if (!(opt && opt.quiet)) this.log('update', t, id);
      return rec;
    },

    /* Which records still point at this one. */
    refs(t, id) {
      const out = [];
      for (const { entity, field } of g.SCHEMA.REFS[t] || []) {
        const n = this.rows(entity).filter(r => r[field] === id).length;
        if (n) out.push({ entity, field, n });
      }
      return out;
    },

    async remove(t, id, opt) {
      const used = this.refs(t, id);
      if (used.length) { const e = new Error('in_use'); e.code = 'in_use'; e.refs = used; throw e; }
      if (this.remote) await this.remote.remove(t, id);
      const list = this.rows(t);
      const i = list.findIndex(r => r.id === id);
      if (i < 0) return false;
      list.splice(i, 1);
      this.save(t);
      if (!(opt && opt.quiet)) this.log('delete', t, id);
      return true;
    },

    setActive(t, id, on) { return this.update(t, id, { active: !!on }); },

    log(action, entity, recordId) {
      if (this.remote || entity === 'audit_log') return; /* the database writes its own log */
      const list = this.rows('audit_log');
      list.push({ id: uid(), at: new Date().toISOString(), by_user: this.actor ? this.actor.username : '', action, entity, record_id: recordId || '' });
      if (list.length > 400) list.splice(0, list.length - 400);
      this.save('audit_log');
    },

    school() { return this.get('school', 'school') || { id: 'school', name: 'Gyanodaya Public School' }; },
    async saveSchool(patch) {
      if (this.get('school', 'school')) return this.update('school', 'school', patch);
      return this.insert('school', Object.assign({ id: 'school' }, patch));
    },

    /* One JSON file with everything, to move data from this phone to a computer or database. */
    backup() {
      const tables = {};
      for (const t of g.SCHEMA.ORDER) if (this.rows(t).length) tables[t] = this.rows(t);
      return { app: 'gyanodaya-erp', version: 1, at: new Date().toISOString(), tables };
    },

    check(data) {
      return !!(data && data.app === 'gyanodaya-erp' && data.tables && typeof data.tables === 'object');
    },

    wipe() {
      for (const t of g.SCHEMA.ORDER.concat(['audit_log'])) drop('t:' + t);
      this.cache = {};
    },

    async restore(data) {
      if (!this.check(data)) throw new Error('bad_file');
      if (!this.remote) this.wipe();
      /* online nothing is wiped, so a file whose names clash with what is already there cannot go in */
      else if (IMPORT_ORDER.some(t => t !== 'users' && Array.isArray(data.tables[t]) && data.tables[t].some(r => r && typeof r.id === 'string' && this.clash(t, r, r.id)))) throw new Error('not_empty');
      let count = 0;
      /* parents before children, so the database accepts every link */
      for (const t of IMPORT_ORDER) {
        const list = data.tables[t];
        if (!Array.isArray(list)) continue;
        const allowed = new Set(g.SCHEMA.E[t].fields.map(f => f.n).concat(['id', 'active', 'created_at', 'salt', 'hash', 'by_user']));
        const clean = list.filter(r => r && typeof r.id === 'string').map(r => {
          const o = {};
          for (const k of Object.keys(r)) if (allowed.has(k)) o[k] = r[k];
          return o;
        });
        if (this.remote) {
          if (t === 'users') continue; /* logins are made in Supabase itself */
          await this.remote.upsert(t, clean);
        } else {
          this.cache[t] = clean;
          this.save(t);
        }
        count += clean.length;
      }
      return count;
    }
  };

  const IMPORT_ORDER = ['school', 'sessions', 'classes', 'departments', 'designations', 'subjects', 'periods', 'exam_types', 'grades', 'fee_heads', 'expense_heads', 'leave_types',
    'staff', 'sections', 'guardians', 'vehicles', 'routes', 'students', 'rooms', 'books', 'items', 'fee_structure', 'documents', 'timetable', 'homework',
    'student_attendance', 'staff_attendance', 'exam_schedule', 'marks', 'concessions', 'payments', 'expenses', 'salaries', 'leaves', 'events', 'notices',
    'complaints', 'enquiries', 'visitors', 'certificates', 'issues', 'allocations', 'stock_moves', 'users'];

  g.DB = DB;
  g.U = { uid, today, ymd, nowTime, pad, read, write, drop, IMPORT_ORDER };
})(typeof globalThis !== 'undefined' ? globalThis : this);
