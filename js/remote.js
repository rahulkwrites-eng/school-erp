/* remote.js - talks to Supabase (sign-in and the database) with plain fetch.
   It is used only on the Real side, when config.js has a project address and key.
   One database can hold many schools; only the school on screen is loaded. */
(function (g) {
  'use strict';
  const DB = g.DB, S = g.SCHEMA, U = g.U;
  const KEY = 'erp1:supabase';
  const PAGE = 1000;
  const cfg = () => g.CONFIG || {};
  const base = () => String(cfg().SUPABASE_URL || '').replace(/\/+$/, '');
  const table = t => (t === 'users' ? 'profiles' : t);
  const here = () => g.location.origin + g.location.pathname;

  let session = null, publicInfo = null, schools = [], listed = false, afterPaint = null;

  /* The secret (service role) key opens every record to anyone who views the page source. */
  function isSecret(key) {
    if (/^sb_secret_/.test(key)) return true;
    try { return JSON.parse(atob(String(key).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role === 'service_role'; } catch (e) { return false; }
  }

  function keepSession(data) {
    session = data && data.access_token ? {
      access_token: data.access_token, refresh_token: data.refresh_token,
      expires_at: data.expires_at || Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600),
      uid: (data.user && data.user.id) || (session && session.uid) || ''
    } : null;
    try { if (session) sessionStorage.setItem(KEY, JSON.stringify(session)); else sessionStorage.removeItem(KEY); } catch (e) { /* private window */ }
  }

  function failure(status, data) {
    const code = String((data && (data.error_code || data.code || data.error)) || status);
    const t = g.I18N.t;
    const friendly = { 23505: t('errUnique'), 42501: t('errNoAccess'), 23514: t('errInvalid'), 23502: t('errRequired'), 23503: t('inUseText') }[code];
    const err = new Error(friendly || (data && (data.msg || data.message || data.error_description)) || String(status));
    err.code = code === '23503' ? 'in_use' : code;
    err.raw = String((data && (data.message || data.msg)) || ''); /* which rule refused it */
    err.refs = [];
    err.status = status;
    return err;
  }

  async function send(path, opt) {
    const headers = Object.assign({ apikey: cfg().SUPABASE_KEY, 'Content-Type': 'application/json' }, opt.headers || {});
    if (session && !opt.anon) headers.Authorization = 'Bearer ' + session.access_token;
    let res, body = '';
    try {
      res = await fetch(base() + path, { method: opt.method || 'GET', headers, body: opt.body === undefined ? undefined : JSON.stringify(opt.body) });
      body = await res.text();
    } catch (e) { const err = new Error(g.I18N.t('errNetwork')); err.code = 'network'; throw err; }
    let data = null;
    try { data = body ? JSON.parse(body) : null; } catch (e) { data = { message: body.slice(0, 200) }; }
    return { res, data };
  }

  async function refresh() {
    if (!session || !session.refresh_token) return false;
    const { res, data } = await send('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: session.refresh_token }, anon: true });
    if (!res.ok) { keepSession(null); return false; }
    keepSession(data);
    return true;
  }

  async function call(path, opt) {
    opt = opt || {};
    if (session && !opt.anon && session.expires_at - 30 < Date.now() / 1000) await refresh();
    let out = await send(path, opt);
    if (out.res.status === 401 && session && !opt.anon && await refresh()) out = await send(path, opt);
    if (!out.res.ok) throw failure(out.res.status, out.data);
    return out.data;
  }

  /* only known columns go to the database; empty boxes become NULL */
  function row(t, data) {
    const allowed = new Set(S.E[t].fields.map(f => f.n).concat(['id', 'active', 'created_at', 'by_user']));
    if (t !== 'school') allowed.add('school_id');
    const out = {};
    for (const [k, v] of Object.entries(data)) if (allowed.has(k)) out[k] = v === '' || v === undefined ? null : v;
    return out;
  }
  /* a new record belongs to the school on screen (logins are given their school by name) */
  const stamped = (t, data) => (t === 'school' || t === 'users' || data.school_id ? data : Object.assign({}, data, { school_id: DB.sid() }));

  async function fetchAll(name, filter) {
    const all = [];
    for (let from = 0; ; from += PAGE) {
      const part = await call('/rest/v1/' + name + '?select=*&order=id.asc&limit=' + PAGE + '&offset=' + from + (filter || ''));
      all.push(...part);
      if (part.length < PAGE) return all;
    }
  }

  /* the school year on screen and the running one, from a list of years that may not be on screen yet */
  function years(sessions) {
    const live = (sessions || DB.cache.sessions || []).filter(x => x.active !== false);
    const now = live.find(x => x.is_current) || live[0] || null;
    const picked = DB.viewYear && DB.viewYear[DB.sid()];
    const shown = live.find(x => x.id === picked) || now;
    return { shown, past: now && shown && shown.id !== now.id && String(shown.start_date) < String(now.start_date) ? shown : null };
  }

  /* attendance and marks grow fastest, so only the school year on screen is fetched */
  function since(t, sessions) {
    if (t === 'marks') { const y = years(sessions).shown; return y ? '&session_id=eq.' + encodeURIComponent(y.id) : ''; }
    if (t !== 'student_attendance' && t !== 'staff_attendance') return '';
    const past = years(sessions).past;
    if (past) return '&date=gte.' + past.start_date + '&date=lte.' + past.end_date;
    const year = Number(U.today().slice(0, 4)) - (U.today().slice(5, 7) < '04' ? 1 : 0);
    return '&date=gte.' + year + '-04-01';
  }

  /* the rows of the school on screen only */
  function only(t, sessions) {
    if (t === 'school') return '';
    const sid = encodeURIComponent(DB.sid());
    if (t === 'users') return '&or=(school_id.eq.' + sid + ',school_id.is.null)';
    return '&school_id=eq.' + sid + since(t, sessions);
  }

  /* teachers and office staff read children and parents from a view made for them: the database puts
     address, Aadhaar and category in only when an admin has allowed that login */
  const source = (t, role) => (role && S.viaView(role, t) ? S.E[t].view : table(t));
  /* the office clerk cannot read those tables directly, so changes and removals go through the database's own functions */
  const desk = t => !!(g.Auth.user && g.Auth.user.role === 'staff' && S.E[t].view);
  async function atDesk(fn, body) {
    const n = await call('/rest/v1/rpc/' + fn, { method: 'POST', body });
    if (!n) throw failure(403, { code: '42501' });
  }
  /* an admin can switch the permission on or off while this person is signed in */
  async function permission(user) {
    if (user.role !== 'teacher' && user.role !== 'staff') return;
    const mine = await call('/rest/v1/profiles?select=see_private&id=eq.' + encodeURIComponent(session.uid));
    user.see_private = !!(mine[0] && mine[0].see_private);
  }
  /* how many changes this device has sent: a list fetched meanwhile may not have them */
  let writes = 0;

  /* a school's people see their own school; the owner sees the one picked last */
  function pickSchool(user, list) {
    let id = user.role === 'super_admin' ? '' : user.school_id;
    if (!id) {
      const saved = DB.meta('sid', '');
      const found = list.find(s => s.id === saved) || list.find(s => s.active !== false) || list[0];
      id = found ? found.id : '';
    }
    if (DB.active !== (id || null)) DB.setSchool(id);
  }

  let loadedAt = 0;
  let watcher = null; /* told how much has arrived, so the waiting screen can show it */
  const diary = async () => (await call('/rest/v1/audit_log?select=*&order=at.desc&limit=200' + only('audit_log'))).reverse();
  /* Marks of other school years are big and seldom looked at, so no screen waits for them at sign-in.
     They follow right after; whoever needs them waits with history(). */
  let older = { cache: null, done: Promise.resolve() };
  function history() {
    const cache = DB.cache;
    if (!cache || !cache.marks) return Promise.resolve();
    if (older.cache !== cache) {
      const shown = years(cache.sessions).shown, sid = encodeURIComponent(DB.sid());
      older = { cache, done: !shown ? Promise.resolve() : fetchAll(table('marks'), '&school_id=eq.' + sid + '&or=(session_id.is.null,session_id.neq.' + encodeURIComponent(shown.id) + ')')
        .then(rows => { const have = new Set(cache.marks.map(r => r.id)); cache.marks = cache.marks.concat(rows.filter(r => !have.has(r.id))); })
        .catch(() => { older.cache = null; }) };
    }
    return older.done;
  }

  async function loadAll(user, quietly) {
    const before = writes;
    const schools = await fetchAll('school');
    pickSchool(user, schools);
    /* only what this person may read is asked for; the diary waits until its page is opened */
    const names = S.ORDER.filter(t => t !== 'school' && (t === 'users' || S.can(user.role, t, 'r')));
    let done = 0;
    const step = () => { done++; if (watcher && !quietly) watcher(done, names.length + 1); };
    step();
    /* the years first: they say which attendance and marks to ask for */
    const sessions = names.includes('sessions') ? await fetchAll('sessions', only('sessions')) : [];
    step();
    const parts = await Promise.all(names.map(async t => {
      if (t === 'sessions') return sessions;
      const rows = await fetchAll(source(t, user.role), only(t, sessions));
      step();
      return rows;
    }));
    const cache = { audit_log: [], school: schools };
    S.ORDER.forEach(t => { if (t !== 'school') cache[t] = []; });
    names.forEach((t, i) => { cache[t] = parts[i]; });
    /* parents and children may see teachers' names, not their private details */
    if (user.role === 'parent' || user.role === 'student') cache.staff = await fetchAll('staff_names', only('staff'));
    /* a change made while this was on its way is not thrown away by what was asked before it */
    if (quietly && writes !== before) return false;
    DB.cache = cache;
    loadedAt = Date.now();
    history();
    return true;
  }

  async function open() {
    const mine = await call('/rest/v1/profiles?select=*&id=eq.' + encodeURIComponent(session.uid));
    const profile = mine[0];
    if (!profile || profile.status !== 'active' || profile.active === false) {
      await Remote.signOut();
      const err = new Error('waiting'); err.code = 'waiting'; throw err;
    }
    DB.remote = Remote;
    await loadAll(profile);
    /* a login without a school, or of a school that is switched off, sees nothing */
    if (profile.role !== 'super_admin' && !DB.cache.school.some(s => s.id === profile.school_id)) {
      await Remote.signOut();
      const err = new Error('waiting'); err.code = 'waiting'; throw err;
    }
    const user = DB.get('users', profile.id) || profile;
    user.must_change = !!profile.must_change; /* still on the password the office gave */
    user.see_private = !!profile.see_private;
    g.Auth.user = user; DB.actor = user;
    return user;
  }

  /* the names to choose from on the front page; a database set up earlier may not have the list yet */
  async function loadSchools() {
    try { schools = (await call('/rest/v1/rpc/school_list', { method: 'POST', body: {}, anon: true })) || []; }
    catch (e) { if (e.status !== 404) throw e; schools = []; }
    listed = true;
  }

  /* after "forgot password", the e-mail link brings the person back here */
  function askNewPassword() {
    const { form, modal, beep, celebrate } = g.UI, t = g.I18N.t;
    const f = form([{ n: 'password', type: 'password', r: 1, strong: 1, suggest: 1 }, { n: 'password2', type: 'password', l: 'confirmPassword', r: 1, same: 'password' }], {}, { isNew: true });
    const m = modal({ icon: '🔑', title: t('newPassword'), body: f.el, noX: true, actions: [{ icon: '💾', label: t('save'), kind: 'primary', id: 'pwSave', run: async () => {
      if (!f.ok) { beep('err'); return false; }
      await Remote.changePassword(f.values().password);
      await Remote.signOut();
      await celebrate(t('passwordChanged'));
      g.App.go('signin');
    } }] });
    const ok = m.box.querySelector('#pwSave');
    f.onchange = v => { ok.disabled = !v; };
    ok.disabled = !f.ok;
  }

  const Remote = {
    configured: () => !DB.demo && !!(base() && cfg().SUPABASE_KEY),
    watch: fn => { watcher = fn; },
    /* how many schools there are, as the front page may know before anyone signs in */
    schoolCount: () => (publicInfo && publicInfo.schools) || 0,
    /* the public profile of the school with this code, or null */
    findSchool: async code => {
      const found = await call('/rest/v1/rpc/school_public', { method: 'POST', body: { p_code: code }, anon: true });
      return found && found.name && String(found.code || '').toLowerCase() === String(code).trim().toLowerCase() ? found : null;
    },
    wrongKey: () => isSecret(cfg().SUPABASE_KEY || ''),
    get session() { return session; },

    async start() {
      DB.cache = {};
      for (const t of S.ORDER.concat(['audit_log'])) DB.cache[t] = []; /* never show data left in this browser */
      const hash = g.location.hash.slice(1);
      if (/(^|&)access_token=/.test(hash)) {
        const p = new URLSearchParams(hash);
        g.history.replaceState(null, '', g.location.pathname + g.location.search);
        keepSession({ access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), expires_in: p.get('expires_in') });
        const who = await call('/auth/v1/user');
        session.uid = who.id;
        keepSession(Object.assign({}, session, { user: who }));
        if (p.get('type') === 'recovery') afterPaint = askNewPassword;
        else keepSession(null); /* e-mail confirmed: now sign in normally */
      } else if (/(^|&)error_description=/.test(hash)) {
        const why = new URLSearchParams(hash).get('error_description');
        g.history.replaceState(null, '', g.location.pathname + g.location.search);
        afterPaint = () => g.UI.oops(g.I18N.t('oops'), why);
      }
      /* ?school=CODE in the link shows that school's front page */
      let code = '';
      try { code = new URLSearchParams(g.location.search).get('school') || ''; } catch (e) { /* no address bar */ }
      publicInfo = await call('/rest/v1/rpc/school_public', { method: 'POST', body: code ? { p_code: code } : {}, anon: true });
      if (publicInfo && publicInfo.name) DB.cache.school = [Object.assign({}, publicInfo, { id: publicInfo.id || 'school' })];
      await loadSchools();
    },
    /* every school's name and badge, as anyone may see them before signing in */
    schools: () => schools,
    listed: () => listed, /* false: the database has not answered yet */

    async resume(saved) {
      try {
        let mine = null;
        try { mine = JSON.parse(sessionStorage.getItem(KEY)); } catch (e) { /* nothing saved */ }
        session = mine || saved || null;
        if (!session) return false;
        await open();
        return true;
      } catch (e) { keepSession(null); return false; }
    },

    /* A username or an e-mail. The database checks it first and counts the wrong tries:
       three lock the name for five minutes, on every device. */
    async signIn(login, password) {
      let check = null;
      try { check = await call('/rest/v1/rpc/sign_in_check', { method: 'POST', body: { p_login: login, p_password: password }, anon: true }); }
      catch (e) { if (e.status !== 404 || !String(login).includes('@')) throw e; }
      if (check && !check.ok) {
        const err = new Error('refused');
        err.code = check.wait ? 'locked' : 'wrong';
        err.wait = check.wait || 0;
        err.left = check.left;
        throw err;
      }
      const email = check ? check.email : login;
      let data;
      try { data = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password }, anon: true }); }
      catch (e) { if (e.code === 'email_not_confirmed') e.code = 'unconfirmed'; else if (e.code !== 'network') e.code = 'wrong'; throw e; }
      keepSession(data);
      return open();
    },

    /* true when the project lets people in without opening an e-mail link first */
    async signUp(email, password, meta) {
      const out = await call('/auth/v1/signup?redirect_to=' + encodeURIComponent(here()), { method: 'POST', body: { email, password, data: meta }, anon: true });
      return !!(out && out.access_token);
    },

    async recover(email) {
      await call('/auth/v1/recover?redirect_to=' + encodeURIComponent(here()), { method: 'POST', body: { email }, anon: true });
    },

    async changePassword(password) {
      await call('/auth/v1/user', { method: 'PUT', body: { password } });
      /* a password from the office has now been replaced by the person's own */
      try { await call('/rest/v1/rpc/password_changed', { method: 'POST', body: {} }); }
      catch (e) { if (e.status !== 404) throw e; }
    },
    /* the driver's children and phone numbers */
    myBus: () => call('/rest/v1/rpc/my_bus', { method: 'POST', body: {} }),

    async signOut() {
      try { if (session) await call('/auth/v1/logout', { method: 'POST' }); } catch (e) { /* already signed out */ }
      keepSession(null);
      const school = (DB.cache.school || []).filter(s => s.id === DB.sid());
      DB.remote = null;
      DB.cache = {};
      for (const t of S.ORDER.concat(['audit_log'])) DB.cache[t] = [];
      DB.cache.school = school;
      /* schools may have been added meanwhile: the sign-up page must know whether to ask for a code */
      try {
        publicInfo = await call('/rest/v1/rpc/school_public', { method: 'POST', body: {}, anon: true });
        await loadSchools();
      } catch (e) { /* offline: keep what we knew */ }
    },

    /* work that needs the secret key is done by the "office" server function */
    async office(body) {
      try { return await call('/functions/v1/office', { method: 'POST', body }); }
      catch (e) {
        if (e.status === 404) { const err = new Error(g.I18N.t('officeOff')); err.code = 'officeOff'; throw err; }
        throw e;
      }
    },
    /* the logins of some schools (only the owner is given other schools' rows) */
    loginsOf: ids => fetchAll('profiles', '&school_id=in.(' + ids.map(encodeURIComponent).join(',') + ')'),

    reload: () => permission(g.Auth.user).then(() => loadAll(g.Auth.user)),
    /* fetch again without holding up the screen; true when the new lists are in */
    refresh: () => permission(g.Auth.user).then(() => loadAll(g.Auth.user, true)),
    diary: async () => { DB.cache.audit_log = await diary(); },
    /* a pop-up asked for by an e-mail link: it must open after the first screen is drawn, or the screen would close it */
    greet() { const show = afterPaint; afterPaint = null; if (show) show(); },
    reloadTable: async t => {
      const rows = await fetchAll(source(t, g.Auth.user && g.Auth.user.role), only(t));
      /* only the year on screen is asked for: the marks of other years stay */
      const y = t === 'marks' && years().shown;
      DB.cache[t] = y ? rows.concat((DB.cache.marks || []).filter(m => m.session_id !== y.id)) : rows;
    },
    history,
    /* for a backup: the lists that are normally fetched only in part, whole */
    everything: async () => {
      const out = {}, sid = encodeURIComponent(DB.sid());
      for (const t of ['student_attendance', 'staff_attendance', 'marks']) out[t] = await fetchAll(table(t), '&school_id=eq.' + sid);
      return out;
    },
    age: () => Date.now() - loadedAt,

    async insert(t, rec) {
      writes++;
      if (desk(t)) { /* the row cannot be read back from the table: what was sent is what is saved */
        await call('/rest/v1/' + table(t), { method: 'POST', body: row(t, stamped(t, rec)), headers: { Prefer: 'return=minimal' } });
        return { by_user: g.Auth.user.id };
      }
      const out = await call('/rest/v1/' + table(t), { method: 'POST', body: row(t, stamped(t, rec)), headers: { Prefer: 'return=representation' } });
      return out && out[0] ? out[0] : {};
    },
    /* new records from a file: at most 200 to a request, each request saved whole or not at all */
    async insertMany(t, list, progress) {
      writes++;
      const groups = new Map();
      for (const r of list.map(x => row(t, stamped(t, x)))) {
        const shape = Object.keys(r).sort().join(',');
        if (!groups.has(shape)) groups.set(shape, []);
        groups.get(shape).push(r);
      }
      let done = 0;
      for (const same of groups.values()) {
        for (let i = 0; i < same.length; i += 200) {
          const part = same.slice(i, i + 200);
          await call('/rest/v1/' + table(t), { method: 'POST', body: part, headers: { Prefer: 'return=minimal' } });
          done += part.length;
          if (progress) progress(done);
        }
      }
    },
    async update(t, id, patch) {
      writes++;
      if (desk(t)) return atDesk('desk_save', { p_table: table(t), p_id: id, p_patch: row(t, patch) });
      const out = await call('/rest/v1/' + table(t) + '?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: row(t, patch), headers: { Prefer: 'return=representation' } });
      if (!out || !out.length) throw failure(403, { code: '42501' });
    },
    async remove(t, id) {
      writes++;
      if (desk(t)) return atDesk('desk_delete', { p_table: table(t), p_id: id });
      const out = await call('/rest/v1/' + table(t) + '?id=eq.' + encodeURIComponent(id), { method: 'DELETE', headers: { Prefer: 'return=representation' } });
      if (!out || !out.length) throw failure(403, { code: '42501' });
    },
    async upsert(t, list) {
      writes++;
      /* one request can only hold records with the same set of boxes */
      const groups = new Map();
      for (const r of list.map(x => row(t, stamped(t, x)))) {
        const shape = Object.keys(r).sort().join(',');
        if (!groups.has(shape)) groups.set(shape, []);
        groups.get(shape).push(r);
      }
      for (const same of groups.values()) {
        for (let i = 0; i < same.length; i += 500) {
          await call('/rest/v1/' + table(t) + '?on_conflict=id', { method: 'POST', body: same.slice(i, i + 500), headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
        }
      }
    }
  };

  g.Remote = Remote;
})(window);
