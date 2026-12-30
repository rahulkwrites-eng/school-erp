/* office.js - the server side of "User access" and of the three sample schools.
   tools/build.mjs puts this file and the sample-school maker into supabase/functions/office/index.ts.
   It holds the secret key, which never reaches a browser. It does nothing unless the caller is
   signed in as the super admin or as a school admin; an admin can only touch their own school. */
(function (g) {
  'use strict';

  const ROLES = ['admin', 'teacher', 'staff', 'other', 'parent', 'student'];
  /* which record a login stands for */
  const LINK = { admin: 'staff_id', teacher: 'staff_id', staff: 'staff_id', other: 'staff_id', parent: 'guardian_id', student: 'student_id' };
  const RECORDS = { staff_id: 'staff', guardian_id: 'guardians', student_id: 'students' };
  /* made-up addresses for people without e-mail: ".invalid" can never receive mail */
  const DOMAIN = '@login.gyanodaya.invalid';
  const WORDS = ['Aam', 'Kela', 'Neem', 'Tara', 'Chand', 'Nadi', 'Mor', 'Hira', 'Moti', 'Kamal', 'Gulab', 'Dhan', 'Sona', 'Lal', 'Hari', 'Nila',
    'Surya', 'Megh', 'Diya', 'Phool', 'Pankh', 'Geet', 'Rang', 'Jal', 'Van', 'Gagan', 'Kiran', 'Amrit', 'Sagar', 'Ganga', 'Khel', 'Gyan'];
  const SHORT = { kv: 'gyan', sun: 'sunrise', star: 'stars' };
  /* the sample logins of each sample school: username start, and which of the maker's people */
  const SAMPLE = [['admin', 'admin'], ['teacher', 'teacher'], ['staff', 'staff'], ['driver', 'driver'], ['student', 'demo'], ['parent', 'parent']];
  const MOST = 60;           /* logins in one request */
  const CHUNK = 1000;        /* rows in one insert */
  const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };

  const reply = (status, data) => new Response(JSON.stringify(data), { status, headers: Object.assign({ 'Content-Type': 'application/json' }, CORS) });
  const fail = (status, code, message) => Object.assign(new Error(message || code), { status, code });
  const eq = v => 'eq.' + encodeURIComponent(v);
  const tidy = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  function createHandler(opt) {
    const env = opt.env;
    const http = opt.fetch || ((u, o) => g.fetch(u, o));
    const random = opt.random || (n => g.crypto.getRandomValues(new Uint32Array(n)));
    const columns = opt.columns;       /* table -> the columns a row may have */
    const order = opt.order;           /* tables, the ones pointed at first */
    const base = String(env('SUPABASE_URL') || '').replace(/\/+$/, '');
    const dict = k => { try { return JSON.parse(env(k) || '{}').default || ''; } catch (e) { return ''; } };
    const secret = dict('SUPABASE_SECRET_KEYS') || env('SUPABASE_SERVICE_ROLE_KEY') || '';
    const open = dict('SUPABASE_PUBLISHABLE_KEYS') || env('SUPABASE_ANON_KEY') || secret;

    async function call(path, o) {
      o = o || {};
      const headers = Object.assign({ apikey: o.key || secret, 'Content-Type': 'application/json' }, o.headers || {});
      /* old style keys are tokens and also go in Authorization; new style keys must not */
      const bearer = o.token || (/^eyJ/.test(headers.apikey) ? headers.apikey : '');
      if (bearer) headers.Authorization = 'Bearer ' + bearer;
      const res = await http(base + path, { method: o.method || 'GET', headers, body: o.body === undefined ? undefined : JSON.stringify(o.body) });
      const text = await res.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch (e) { data = { message: text.slice(0, 200) }; }
      if (!res.ok) throw fail(res.status >= 500 ? 500 : 400, String((data && (data.error_code || data.code)) || res.status), String((data && (data.msg || data.message || data.error_description)) || res.status));
      return data;
    }
    const rows = (table, query) => call('/rest/v1/' + table + '?' + query);
    const first = async (table, query) => (await rows(table, query + '&limit=1'))[0] || null;
    const quiet = { Prefer: 'return=minimal' };
    const log = (me, action, entity, id, school) => call('/rest/v1/audit_log', { method: 'POST', headers: quiet, body: { by_user: me.username, action, entity, record_id: id, school_id: school } });

    /* the person who is asking, from their own sign-in */
    async function caller(req) {
      const token = String(req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
      if (!token) throw fail(401, 'signin');
      let who;
      try { who = await call('/auth/v1/user', { key: open, token }); } catch (e) { throw fail(401, 'signin'); }
      const me = who && who.id && await first('profiles', 'select=id,username,role,status,active,school_id&id=' + eq(who.id));
      if (!me || me.status !== 'active' || !me.active || !['super_admin', 'admin'].includes(me.role)) throw fail(403, 'notallowed');
      if (me.role === 'admin') {
        const school = await first('school', 'select=id,active&id=' + eq(me.school_id));
        if (!school || !school.active) throw fail(403, 'notallowed');
      }
      return me;
    }
    /* the school being worked on: an admin only ever their own */
    async function schoolFor(me, id) {
      const wanted = me.role === 'admin' ? me.school_id : String(id || '');
      const school = wanted && await first('school', 'select=id,name,code,active&id=' + eq(wanted));
      if (!school) throw fail(400, 'noschool');
      return school;
    }

    const password = () => { const r = random(2); return WORDS[r[0] % WORDS.length] + '@' + (1000 + (r[1] % 9000)); };
    const short = school => SHORT[school.id] || tidy((String(school.name).match(/\b[A-Za-z0-9]/g) || []).join('')).slice(0, 4) || 'sch';
    async function freeName(wanted) {
      let start = wanted.replace(/[^A-Za-z0-9_.]/g, '').toLowerCase().slice(0, 18);
      if (start.length < 4) start = (start + 'user').slice(0, 18);
      for (let n = 1; ; n++) {
        const name = n === 1 ? start : start.slice(0, 20 - String(n).length) + n;
        const taken = await rows('profiles', 'select=username&username=ilike.' + encodeURIComponent(name));
        if (!taken.some(p => String(p.username).toLowerCase() === name)) return name;
      }
    }

    /* make the sign-in first, then turn its waiting profile into a working one.
       A password from the office is replaced by the person at the first sign-in (the sample logins keep theirs). */
    async function makeLogin(me, school, p, keep) {
      const pass = password();
      const address = 'u.' + Array.from(random(3), x => x.toString(36)).join('') + DOMAIN;
      const made = await call('/auth/v1/admin/users', { method: 'POST', body: { email: address, password: pass, email_confirm: true, user_metadata: { name: p.name, school: school.code } } });
      const id = made.id || (made.user && made.user.id);
      try {
        const username = await freeName(p.username || tidy(String(p.name).split(' ')[0]) + '.' + short(school));
        const row = { username, name: String(p.name).slice(0, 60), role: p.role, mobile: /^[6-9][0-9]{9}$/.test(p.mobile || '') ? p.mobile : null, email: null, school_id: school.id, status: 'active', active: true };
        if (p.link) row[LINK[p.role]] = p.link;
        if (!keep) row.must_change = true;
        const saved = await call('/rest/v1/profiles?id=' + eq(id), { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: row });
        if (!saved || !saved.length) throw fail(500, 'noprofile');
        await log(me, 'create', 'users', id, school.id);
        return { id, username, password: pass, name: row.name, role: p.role };
      } catch (e) {
        await call('/auth/v1/admin/users/' + id, { method: 'DELETE' }).catch(() => {});
        throw e;
      }
    }

    /* new logins: for people in the records, or a free one (an admin or helper with no record) */
    async function logins(me, body) {
      const school = await schoolFor(me, body.school_id);
      const list = Array.isArray(body.people) ? body.people : [];
      if (!list.length || list.length > MOST) throw fail(400, 'toomany');
      const made = [], skipped = [];
      for (const p of list) {
        if (!ROLES.includes(p.role)) throw fail(400, 'badrole');
        const person = { role: p.role, username: p.username ? String(p.username) : '', link: p.link ? String(p.link) : '' };
        if (person.username && !/^[A-Za-z0-9_.]{4,20}$/.test(person.username)) throw fail(400, 'badusername');
        if (person.link) {
          const column = LINK[p.role];
          const record = await first(RECORDS[column], 'select=id,name,mobile,active&school_id=' + eq(school.id) + '&id=' + eq(person.link));
          if (!record || record.active === false) { skipped.push({ link: person.link, why: 'norecord' }); continue; }
          const has = await first('profiles', 'select=id,username&' + column + '=' + eq(person.link));
          if (has) { skipped.push({ link: person.link, name: record.name, username: has.username, why: 'haslogin' }); continue; }
          person.name = record.name; person.mobile = record.mobile;
        } else {
          if (!['admin', 'staff', 'other'].includes(p.role)) throw fail(400, 'needrecord');
          person.name = String(p.name || '').trim(); person.mobile = String(p.mobile || '');
          if (!person.name) throw fail(400, 'needname');
        }
        if (person.username) {
          const taken = await rows('profiles', 'select=username&username=ilike.' + encodeURIComponent(person.username));
          if (taken.some(x => x.username.toLowerCase() === person.username.toLowerCase())) throw fail(400, 'taken');
        }
        made.push(await makeLogin(me, school, person));
      }
      return { made, skipped };
    }

    /* a new password for logins that exist; the old one stops working */
    async function newPasswords(me, body) {
      const ids = Array.isArray(body.ids) ? body.ids.map(String) : [];
      if (!ids.length || ids.length > MOST) throw fail(400, 'toomany');
      const made = [], skipped = [];
      for (const id of ids) {
        const p = await first('profiles', 'select=id,username,name,role,school_id,email&id=' + eq(id));
        if (!p || p.id === me.id || p.role === 'super_admin' || (me.role === 'admin' && p.school_id !== me.school_id)) { skipped.push({ id, why: 'notallowed' }); continue; }
        const pass = password();
        await call('/auth/v1/admin/users/' + id, { method: 'PUT', body: { password: pass } });
        await call('/rest/v1/rpc/clear_login_lock', { method: 'POST', body: { p_user: id } });
        if (!SAMPLE.some(([start]) => Object.values(SHORT).some(end => p.username === start + '.' + end))) await call('/rest/v1/profiles?id=' + eq(id), { method: 'PATCH', headers: quiet, body: { must_change: true } });
        await log(me, 'update', 'users', id, p.school_id);
        const out = { id, username: p.username, password: pass, name: p.name, role: p.role };
        if (p.email && !p.email.endsWith(DOMAIN)) out.email = p.email;
        made.push(out);
      }
      return { made, skipped };
    }

    /* ---------- the three sample schools ---------- */
    async function put(table, list) {
      const groups = new Map(); /* one request holds rows with the same set of boxes */
      for (const r of list) {
        const shape = Object.keys(r).join(',');
        if (!groups.has(shape)) groups.set(shape, []);
        groups.get(shape).push(r);
      }
      for (const same of groups.values()) {
        for (let i = 0; i < same.length; i += CHUNK) {
          await call('/rest/v1/' + table + '?on_conflict=id', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: same.slice(i, i + CHUNK) });
        }
      }
    }
    const clean = (table, row, school) => {
      const out = {};
      for (const k of columns[table]) if (row[k] !== undefined) out[k] = row[k] === '' ? null : row[k];
      if (table !== 'school') out.school_id = school;
      return out;
    };
    /* half-made sample records are taken out again, newest tables first */
    async function wipe(id) {
      for (const t of order.slice().reverse()) if (t !== 'school' && t !== 'users') await call('/rest/v1/' + t + '?school_id=' + eq(id), { method: 'DELETE', headers: quiet });
      await call('/rest/v1/school?id=' + eq(id), { method: 'DELETE', headers: quiet });
    }

    async function sample(me, body) {
      if (me.role !== 'super_admin') throw fail(403, 'notallowed');
      const index = g.Demo.SCHOOLS.findIndex(s => s.id === body.school);
      if (index < 0) throw fail(400, 'noschool');
      const spec = g.Demo.SCHOOLS[index];
      const built = g.Demo.build(spec, index, g.U.today(), { history: true });
      const there = await first('school', 'select=id,active&id=' + eq(spec.id));
      const done = there && await first('audit_log', 'select=id&entity=eq.school&action=eq.create&record_id=' + eq(spec.id));
      let filled = false;
      if (!there || (!there.active && !done)) {
        if (there) await wipe(spec.id);
        try {
          await put('school', [clean('school', Object.assign({}, built.school, { active: false }))]);
          for (const t of order) {
            if (t === 'school' || t === 'users' || !built.tables[t] || !built.tables[t].length) continue;
            await put(t, built.tables[t].map(r => clean(t, r, spec.id)));
          }
          await log(me, 'create', 'school', spec.id, spec.id);
          await call('/rest/v1/school?id=' + eq(spec.id), { method: 'PATCH', headers: quiet, body: { active: true } });
          filled = true;
        } catch (e) {
          await wipe(spec.id).catch(() => {});
          throw e;
        }
      }
      const school = await schoolFor(me, spec.id);
      const made = [], skipped = [];
      for (const [start, maker] of SAMPLE) {
        const u = built.users.find(x => x.username.replace(/\d+$/, '') === maker);
        if (!u) continue;
        const column = LINK[u.role];
        const has = await first('profiles', 'select=id,username&' + column + '=' + eq(u[column]));
        if (has) { skipped.push({ username: has.username, why: 'haslogin' }); continue; }
        const username = start + '.' + SHORT[spec.id];
        made.push(await makeLogin(me, school, { role: u.role, name: u.name, mobile: u.mobile, link: u[column], username }, true));
      }
      return { school: { id: school.id, name: school.name }, filled, made, skipped };
    }

    return async function handle(req) {
      if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
      if (req.method !== 'POST') return reply(405, { error: 'post' });
      try {
        const me = await caller(req);
        let body = {};
        try { body = await req.json(); } catch (e) { throw fail(400, 'badrequest'); }
        const work = { logins, passwords: newPasswords, sample }[body.action];
        if (!work) throw fail(400, 'badrequest');
        return reply(200, await work(me, body));
      } catch (e) {
        if (!e.status) console.error(e);
        return reply(e.status || 500, { error: e.code || 'failed', message: e.message });
      }
    };
  }

  g.OfficeServer = { createHandler, DOMAIN };
})(typeof globalThis !== 'undefined' ? globalThis : this);
