/* auth.js - landing page, sign in, sign up, forgot details and the lock after 3 wrong tries. */
(function (g) {
  'use strict';
  const { h, btn, ibtn, clear, beep, modal, tell, oops, celebrate, toast, guide, form, icon } = g.UI;
  const { t, tv } = g.I18N;
  const DB = g.DB, U = g.U;

  const MAX_TRIES = 3;
  const LOCK_MINUTES = 5;

  /* ---------- password hashing (only for the no-database mode) ---------- */
  const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  function sha256(text) {
    const K = [], H = [];
    for (let n = 2, c = 0; c < 64; n++) {
      let prime = true;
      for (let i = 2; i * i <= n; i++) if (n % i === 0) { prime = false; break; }
      if (!prime) continue;
      if (c < 8) H[c] = (Math.pow(n, 1 / 2) * 4294967296) | 0;
      K[c++] = (Math.pow(n, 1 / 3) * 4294967296) | 0;
    }
    const data = [...new TextEncoder().encode(text)], bits = data.length * 8;
    data.push(0x80);
    while (data.length % 64 !== 56) data.push(0);
    for (let i = 7; i >= 0; i--) data.push(i > 3 ? 0 : (bits >>> (i * 8)) & 255);
    const rot = (x, n) => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < data.length; off += 64) {
      const w = [];
      for (let i = 0; i < 16; i++) w[i] = (data[off + 4 * i] << 24) | (data[off + 4 * i + 1] << 16) | (data[off + 4 * i + 2] << 8) | data[off + 4 * i + 3];
      for (let i = 16; i < 64; i++) {
        const s0 = rot(w[i - 15], 7) ^ rot(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = rot(w[i - 2], 17) ^ rot(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, gg, hh] = H;
      for (let i = 0; i < 64; i++) {
        const t1 = (hh + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & gg)) + K[i] + w[i]) | 0;
        const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        hh = gg; gg = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      [a, b, c, d, e, f, gg, hh].forEach((v, i) => { H[i] = (H[i] + v) | 0; });
    }
    return H.map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
  }
  async function derive(alg, password, salt) {
    if (alg === 'p' && g.crypto && g.crypto.subtle) {
      const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
      return 'p:' + hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 60000 }, key, 256));
    }
    let x = salt + password;
    for (let i = 0; i < 300; i++) x = sha256(x + salt);
    return 's:' + x;
  }
  async function secret(password) {
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    return { salt, hash: await derive(g.crypto.subtle ? 'p' : 's', password, salt) };
  }
  const matches = async (user, password) => !!user.hash && (await derive(user.hash[0], password, user.salt)) === user.hash;

  /* ---------- lock ---------- */
  const lockKey = name => String(name).trim().toLowerCase();
  function lockState(name) {
    const all = DB.meta('locks', {});
    const l = all[lockKey(name)] || { fails: 0, until: 0 };
    if (l.until && l.until < Date.now()) return { fails: 0, until: 0 };
    return l;
  }
  function setLock(name, value) {
    const all = DB.meta('locks', {});
    if (value) all[lockKey(name)] = value; else delete all[lockKey(name)];
    DB.setMeta('locks', all);
  }
  function fail(name) {
    const l = lockState(name);
    l.fails++;
    if (l.fails >= MAX_TRIES) l.until = Date.now() + LOCK_MINUTES * 60000;
    setLock(name, l);
    return l;
  }

  /* ---------- demo: one tap to sign in as anyone ---------- */
  const DEMO_ROLES = [['👑', 'super', 'super_admin'], ['🛠️', 'admin', 'admin'], ['👩‍🏫', 'teacher', 'teacher'], ['🧑‍💼', 'staff', 'staff'], ['🧒', 'demo', 'student'], ['👪', 'parent', 'parent'], ['🚌', 'driver', 'other']];
  /* every demo school has its own set of logins: admin, admin2, admin3 */
  const demoUser = base => DB.rows('users').find(u => (base === 'super' ? u.role === 'super_admin' : u.school_id === DB.sid() && String(u.username).replace(/\d+$/, '') === base));

  function demoPanel() {
    const sid = DB.sid();
    return h('div', { class: 'demo-box' },
      h('div', { class: 'chips', role: 'group', 'aria-label': t('school') }, DB.rows('school').map(s => h('button', { type: 'button', class: 'pickchip' + (s.id === sid ? ' on' : ''), 'data-school': s.id, 'aria-pressed': String(s.id === sid),
        onclick: () => { beep('pop'); DB.setSchool(s.id); g.App.route(true); } }, (s.logo_emoji || '🏫') + ' ' + s.name))),
      h('p', null, '👇 ' + t('tapToEnter')),
      h('div', { class: 'logins' }, DEMO_ROLES.map(([i, base, role]) => {
        const u = demoUser(base);
        return u ? h('button', { type: 'button', class: 'login', 'data-login': base, onclick: () => oneTap(u) }, icon(i), h('strong', null, t('o_' + role)), h('small', null, '@' + u.username)) : null;
      })),
      h('p', { class: 'note' }, t('demoAccounts') + ' · Demo@1234'));
  }
  /* the same locks and switches as a typed sign-in, so the demo shows how they work */
  function oneTap(u) {
    const l = lockState(u.username);
    if (l.until > Date.now()) { beep('lock'); return tell('🔒', t('lockedTitle'), t('lockedText', { n: Math.max(1, Math.ceil((l.until - Date.now()) / 60000)) }), 'shake'); }
    if (u.status !== 'active' || u.active === false) return tell('⏳', t('waitTitle'), t('waitText'));
    if (schoolOff(u)) return tell('🏫', t('schoolOff'), t('schoolOffText'));
    Auth.remember(u);
    DB.log('login', 'users', u.id);
    beep('ok');
    g.App.enter();
  }

  /* ---------- the front page when the records are online ---------- */
  const SAMPLES = ['kv', 'sun', 'star'];
  const full = {}; /* school id -> its photo, phone and address, fetched once */
  const choices = () => (g.Remote.schools().length ? g.Remote.schools() : DB.rows('school').slice());
  /* the school used last on this device; a new visitor starts at the school's own one */
  function pickedSchool() {
    const list = choices();
    return list.find(s => s.id === DB.meta('sid', '')) || list.find(s => !SAMPLES.includes(s.id)) || list[0] || null;
  }
  /* put a school on screen before anyone signs in; paint() runs again when its photo arrives */
  function showSchool(school, paint) {
    DB.setSchool(school.id);
    DB.cache.school = [Object.assign({}, school, full[school.id])];
    paint();
    if (full[school.id] || !school.code) return;
    g.Remote.findSchool(school.code).then(found => {
      if (!found) return;
      full[school.id] = found;
      if (!DB.remote && DB.sid() === school.id) { DB.cache.school = [Object.assign({}, school, found)]; paint(); }
    }, () => { /* offline: the name and badge are enough */ });
  }
  function signInProblem(e, hearts) {
    if (e.code === 'locked') {
      beep('lock');
      hearts.textContent = '🔒';
      return tell('🔒', t('lockedTitle'), t('lockedText', { n: Math.max(1, Math.ceil((e.wait || 300) / 60)) }), 'shake');
    }
    if (e.code === 'waiting') return tell('⏳', t('waitTitle'), t('waitText'));
    if (e.code === 'unconfirmed') return tell('📬', t('checkEmail'), t('confirmEmail'));
    if (e.code !== 'wrong') return oops(t('oops'), e.code === 'network' ? t('errNetwork') : e.message || t('errInvalid'));
    if (e.left === undefined) return oops(t('wrongTitle'));
    hearts.textContent = '❤️'.repeat(e.left) + '🤍'.repeat(Math.max(0, MAX_TRIES - e.left));
    oops(t('wrongTitle'), t('triesLeft', { n: e.left }));
  }

  /* ---------- which school a login belongs to ---------- */
  const isOwner = u => u.role === 'super_admin';
  const schoolOff = u => !isOwner(u) && !!u.school_id && (DB.get('school', u.school_id) || {}).active === false;
  /* a school's own people always see their own school; the owner keeps the one on screen */
  const toOwnSchool = u => { if (!isOwner(u) && u.school_id) DB.setSchool(u.school_id); };

  /* ---------- session ---------- */
  const SESSION = 'erp1:session' + (DB.demo ? ':demo' : '');
  const Auth = {
    user: null,
    remember(user) {
      this.user = user; DB.actor = user;
      toOwnSchool(user);
      try { sessionStorage.setItem(SESSION, JSON.stringify({ id: user.id, remote: DB.remote ? DB.remote.session : null })); } catch (e) { /* private window */ }
    },
    async resume() {
      let s = null;
      try { s = JSON.parse(sessionStorage.getItem(SESSION)); } catch (e) { /* nothing saved */ }
      if (!s) return null;
      if (g.Remote && g.Remote.configured()) {
        if (!(await g.Remote.resume(s.remote))) return null;
        return this.user;
      }
      const u = DB.get('users', s.id);
      if (u && u.status === 'active' && u.active !== false && !schoolOff(u)) { this.user = u; DB.actor = u; toOwnSchool(u); }
      return this.user;
    },
    async logout() {
      if (this.user) DB.log('logout', 'users', this.user.id);
      if (DB.remote) await g.Remote.signOut();
      this.user = null; DB.actor = null;
      try { sessionStorage.removeItem(SESSION); } catch (e) { /* private window */ }
    },
    async createUser(data, password) {
      const s = await secret(password);
      return DB.insert('users', Object.assign({}, data, s));
    },
    async setPassword(userId, password) {
      return DB.update('users', userId, await secret(password));
    },
    secret,

    /* ---------- screens ---------- */
    landing(root) {
      const school = g.App.brand();
      const hasData = DB.rows('school').length > 0 || DB.cloud();
      /* demo records that an earlier version put among the real ones */
      const oldDemo = !DB.demo && DB.meta('mode', '') === 'demo';
      const actions = h('div', { class: 'hero-actions' });
      if (!hasData) {
        actions.append(
          btn('🌱', t('setupMySchool'), () => { beep('click'); g.App.go('wizard'); }, 'primary big'),
          btn('🎭', t('seeDemo'), () => g.App.loadDemo(), 'soft big'));
      } else {
        actions.append(
          btn('🔑', t('signIn'), () => { beep('click'); g.App.go('signin'); }, 'primary big'),
          btn('📝', t('signUp'), () => { beep('click'); g.App.go('signup'); }, 'soft big'));
      }
      clear(root).append(
        g.App.controls(),
        g.App.modes(),
        h('section', { class: 'hero' + (DB.demo ? ' demo' : '') },
          DB.demo ? null : h('div', { class: 'sky', svg: g.App.SCENE }), /* the demo's buttons need the room */
          school.photo ? h('img', { class: 'school-photo', src: school.photo, alt: t('schoolPhoto') }) : null,
          g.App.logo(school, 'big'),
          h('h1', null, school.name),
          h('p', { class: 'tag' }, school.tagline ? tv(school.tagline) : t('tagline')),
          DB.demo ? [demoPanel(), h('div', { class: 'links' },
            btn('🔑', t('signInPassword'), () => { beep('click'); g.App.go('signin'); }, 'link'),
            btn('📝', t('signUp'), () => { beep('click'); g.App.go('signup'); }, 'link'),
            btn('♻️', t('resetDemo'), () => g.App.resetDemo(), 'link'))] : actions,
          oldDemo ? h('div', { class: 'demo-note' }, h('span', { class: 'chip warn' }, '🎭 ' + t('demoSchool')),
            btn('🌱', t('setupMySchool'), () => g.App.startFresh(), 'link')) : null),
        g.App.footer());
    },

    /* the records are online: choose the school, then sign in (with a username or an e-mail) */
    front(root) {
      const list = choices();
      let school = pickedSchool();
      const hero = h('section', { class: 'hero' });
      const hearts = h('div', { class: 'hearts', 'aria-live': 'polite' });
      const paint = () => {
        const s = DB.rows('school')[0] || { name: 'Gyanodaya ERP' };
        clear(hero).append(
          s.photo ? h('img', { class: 'school-photo', src: s.photo, alt: t('schoolPhoto') }) : h('div', { class: 'sky', svg: g.App.SCENE }),
          g.App.logo(s, 'big'), h('h1', null, s.name), h('p', { class: 'tag' }, s.tagline ? tv(s.tagline) : t('tagline')));
      };
      const select = h('select', { id: 'schoolSel', onchange: () => choose(select.value) },
        list.map(s => h('option', { value: s.id }, (s.logo_emoji || '🏫') + ' ' + s.name)),
        h('option', { value: '+' }, '➕ ' + t('addSchoolNew')));
      function choose(id) {
        beep('pop');
        if (id === '+') {
          g.App.wantNewSchool = true;
          if (school) select.value = school.id;
          return tell('🏫', t('addSchoolNew'), t('addSchoolText'));
        }
        g.App.wantNewSchool = false;
        school = list.find(s => s.id === id);
        hearts.textContent = '';
        showSchool(school, paint);
      }
      const f = form([
        { n: 'username', type: 'login', l: 'usernameOrEmail', r: 1 },
        { n: 'password', type: 'password', r: 1 },
        { n: 'captcha', type: 'captcha', l: 'captcha', r: 1 }
      ], {}, { isNew: true });
      let busy = false;
      const go = btn('🚀', t('signIn'), () => submit(), 'primary big', { id: 'signinBtn' });
      f.onchange = ok => { go.disabled = !ok; };
      f.onenter = () => submit();
      async function submit() {
        if (busy) return;
        const v = f.values();
        if (!f.captcha.check()) { f.captcha.draw(); f.refresh(); f.setError('captcha', t('errCaptcha')); beep('err'); return; }
        busy = true; go.disabled = true;
        g.App.picked = school ? school.id : '';
        /* checking the password and fetching the records takes a while: the school bus shows that it is going on */
        const ride = g.Doodles.bus(t('busPass'));
        try {
          Auth.remember(await g.Remote.signIn(v.username, v.password));
          await ride.arrive(t('busNear'));
          beep('ok');
          g.App.enter();
          return ride.close();
        } catch (e) {
          ride.close();
          busy = false;
          if (school) showSchool(school, paint); /* a half-made sign-in leaves nothing behind */
          f.captcha.draw(); f.refresh();
          signInProblem(e, hearts);
        }
      }
      const front = h('div', { class: 'front' }, hero,
          h('section', { class: 'card' },
            list.length ? h('div', { class: 'fld always' }, h('div', { class: 'box' }, select, h('label', { for: 'schoolSel' }, t('chooseSchool'))))
              : g.Remote.listed() ? null : h('div', { class: 'note warn' }, t('errNetwork'), ' ', btn('🔄', t('retry'), () => g.location.reload(), 'soft')),
            guide(t('guideFront'), '🐵'), f.el, hearts, h('div', { class: 'actions' }, go),
            h('div', { class: 'links' },
              btn('🆘', t('forgot'), () => g.App.go('forgot'), 'link'),
              btn('📝', t('signUp'), () => g.App.go('signup'), 'link'))));
      clear(root).append(g.App.controls(), front, g.App.footer());
      if (school) { select.value = school.id; showSchool(school, paint); } else paint();
      /* a phone's keyboard would hide the school box, so only wide screens start in the first box */
      if (g.matchMedia && g.matchMedia('(min-width: 760px)').matches) setTimeout(() => f.first() && f.first().focus(), 50);
    },

    signin(root) {
      const fields = [
        { n: 'username', type: 'username', r: 1 },
        { n: 'password', type: 'password', r: 1 },
        { n: 'captcha', type: 'captcha', l: 'captcha', r: 1 }
      ];
      const f = form(fields, {}, { isNew: true });
      const hearts = h('div', { class: 'hearts', 'aria-live': 'polite' });
      const go = btn('🚀', t('signIn'), () => submit(), 'primary big', { id: 'signinBtn' });
      f.onchange = ok => { go.disabled = !ok; };
      f.onenter = () => submit();

      async function submit() {
        const v = f.values();
        if (!f.captcha.check()) { f.captcha.draw(); f.refresh(); f.setError('captcha', t('errCaptcha')); beep('err'); return; }
        const name = v.username;
        const l = lockState(name);
        if (l.until > Date.now()) return locked(l);
        go.disabled = true;
        let user = null, why = 'wrong';
        const u = DB.rows('users').find(x => x.username.toLowerCase() === name.toLowerCase());
        if (u && await matches(u, v.password)) {
          if (u.status !== 'active' || u.active === false) why = 'waiting';
          else if (schoolOff(u)) why = 'schoolOff';
          else user = u;
        }
        if (user) {
          setLock(name, null);
          Auth.remember(user);
          DB.log('login', 'users', user.id);
          beep('ok');
          return g.App.enter();
        }
        f.captcha.draw(); f.refresh();
        if (why === 'waiting') return tell('⏳', t('waitTitle'), t('waitText'));
        if (why === 'schoolOff') return tell('🏫', t('schoolOff'), t('schoolOffText'));
        const after = fail(name);
        if (after.until > Date.now()) return locked(after);
        const left = MAX_TRIES - after.fails;
        hearts.textContent = '❤️'.repeat(left) + '🤍'.repeat(after.fails);
        oops(t('wrongTitle'), t('triesLeft', { n: left }));
      }
      function locked(l) {
        beep('lock');
        const mins = Math.max(1, Math.ceil((l.until - Date.now()) / 60000));
        hearts.textContent = '🔒';
        tell('🔒', t('lockedTitle'), t('lockedText', { n: mins }), 'shake');
      }

      clear(root).append(g.App.controls(), g.App.modes(), g.App.authCard(t('signIn'), '🔑',
        guide(t('guideSignin'), '🐵'), f.el, hearts, h('div', { class: 'actions' }, go), DB.demo ? demoPanel() : null,
        h('div', { class: 'links' },
          btn('🆘', t('forgot'), () => g.App.go('forgot'), 'link'),
          btn('📝', t('signUp'), () => g.App.go('signup'), 'link'))));
      if (!DB.demo) setTimeout(() => f.first() && f.first().focus(), 50); /* in the demo the keyboard would cover the one-tap buttons */
    },

    signup(root) {
      const live = DB.cloud();
      /* online the front page has already said which school; without a database the new person says it by its code */
      const chosen = live ? pickedSchool() : null;
      const many = !live && DB.rows('school').length > 1;
      const linked = g.App.linkedSchool;
      const fields = [
        many ? { n: 'code', type: 'code', l: 'schoolCode', r: 1, max: 12 } : null,
        { n: 'name', type: 'name', r: 1 },
        { n: 'role', type: 'select', l: 'iAm', opts: ['parent', 'student', 'alumni', 'teacher', 'staff'], r: 1 },
        { n: 'mobile', type: 'mobile', r: 1 },
        live ? { n: 'email', type: 'email', r: 1 } : { n: 'email', type: 'email' },
        live ? null : { n: 'username', type: 'username', r: 1 },
        { n: 'password', type: 'password', r: 1, strong: 1, suggest: 1 },
        { n: 'password2', type: 'password', l: 'confirmPassword', r: 1, same: 'password' },
        { n: 'captcha', type: 'captcha', l: 'captcha', r: 1 }
      ].filter(Boolean);
      const f = form(fields, { code: linked || (DB.demo ? DB.school().code : '') }, { isNew: true });
      const go = btn('🎈', t('createAccount'), () => submit(), 'primary big', { id: 'signupBtn' });
      f.onchange = ok => { go.disabled = !ok; };
      f.onenter = () => submit();
      async function submit() {
        const v = f.values();
        /* an old student asks as a student: the office links the login to the alumni record */
        if (v.role === 'alumni') v.role = 'student';
        if (!f.captcha.check()) { f.captcha.draw(); f.refresh(); f.setError('captcha', t('errCaptcha')); beep('err'); return; }
        go.disabled = true;
        let ready = false;
        const code = String((live ? (chosen && chosen.code) : v.code) || linked || '').trim();
        const wrongCode = () => { go.disabled = false; f.setError('code', t('errSchoolCode')); beep('err'); };
        const ride = live ? g.Doodles.bus(t('loading')) : null;
        try {
          if (live) {
            ready = await g.Remote.signUp(v.email, v.password, Object.assign({ name: v.name, mobile: v.mobile, wanted: v.role }, code ? { school: code } : {}));
            ride.close();
          } else {
            const school = many ? DB.rows('school').find(s => s.active !== false && String(s.code || '').toLowerCase() === code.toLowerCase()) : DB.rows('school')[0];
            if (many && !school) return wrongCode();
            if (DB.rows('users').some(u => u.username.toLowerCase() === v.username.toLowerCase())) { go.disabled = false; return f.setError('username', t('errUnique')); }
            await Auth.createUser({ username: v.username, name: v.name, role: v.role, mobile: v.mobile, email: v.email, status: 'pending', school_id: school ? school.id : null }, v.password);
            if (school) DB.setSchool(school.id);
          }
          await celebrate(t('accountMade'), live && !ready ? t('confirmEmail') : t('waitText'));
          g.App.go('signin');
        } catch (e) { if (ride) ride.close(); go.disabled = false; oops(t('oops'), e.code === 'network' ? t('errNetwork') : (e.message || t('errInvalid'))); }
      }
      if (chosen) showSchool(chosen, () => {});
      clear(root).append(g.App.controls(), g.App.modes(), g.App.authCard(t('signUp'), '📝', guide(t('guideSignup'), '🐵'),
        chosen ? h('p', { class: 'note' }, (chosen.logo_emoji || '🏫') + ' ' + chosen.name) : null,
        f.el, h('div', { class: 'actions' }, go)));
      setTimeout(() => f.first() && f.first().focus(), 50);
    },

    /* Forgot username or password. Without a database the code is shown on screen. */
    forgot(root) {
      const live = DB.cloud();
      const body = h('div');
      const card = g.App.authCard(t('forgot'), '🆘', guide(t('guideForgot'), '🙈'), body);
      clear(root).append(g.App.controls(), g.App.modes(), card);
      if (live) {
        const f = form([{ n: 'email', type: 'email', r: 1 }, { n: 'captcha', type: 'captcha', l: 'captcha', r: 1 }], {}, { isNew: true });
        const go = btn('📨', t('sendLink'), async () => {
          if (!f.captcha.check()) { f.captcha.draw(); f.refresh(); return f.setError('captcha', t('errCaptcha')); }
          const ride = g.Doodles.bus(t('loading'));
          try { await g.Remote.recover(f.values().email); ride.close(); await tell('📬', t('checkEmail')); g.App.go('signin'); } catch (e) { ride.close(); oops(t('oops'), t('errNetwork')); }
        }, 'primary');
        f.onchange = ok => { go.disabled = !ok; };
        body.append(h('p', { class: 'note' }, '💡 ' + t('forgotNote')), f.el, h('div', { class: 'actions' }, go));
        return;
      }
      let mode = '';
      const pickMode = h('div', { class: 'choices' },
        btn('🙋', t('forgotUser'), () => start('user'), 'soft big'),
        btn('🔑', t('forgotPass'), () => start('pass'), 'soft big'));
      body.append(pickMode);
      function start(m) {
        mode = m; beep('click');
        const fields = [{ n: 'mobile', type: 'mobile', r: 1 }];
        if (mode === 'pass') fields.unshift({ n: 'username', type: 'username', r: 1 });
        fields.push({ n: 'captcha', type: 'captcha', l: 'captcha', r: 1 });
        const f = form(fields, {}, { isNew: true });
        const go = btn('📨', t('sendCode'), () => {
          if (!f.captcha.check()) { f.captcha.draw(); f.refresh(); return f.setError('captcha', t('errCaptcha')); }
          const v = f.values();
          const user = DB.rows('users').find(u => u.mobile === v.mobile && (mode === 'user' || u.username.toLowerCase() === v.username.toLowerCase()));
          otpStep(user);
        }, 'primary');
        f.onchange = ok => { go.disabled = !ok; };
        clear(body).append(f.el, h('div', { class: 'actions' }, go));
        f.first().focus();
      }
      function otpStep(user) {
        const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
        const fields = [{ n: 'otp', type: 'pin', l: 'code', r: 1 }];
        if (mode === 'pass') fields.push({ n: 'password', type: 'password', l: 'newPassword', r: 1, strong: 1, suggest: 1 }, { n: 'password2', type: 'password', l: 'confirmPassword', r: 1, same: 'password' });
        const f = form(fields, {}, { isNew: true });
        const go = btn('✅', t('ok'), async () => {
          const v = f.values();
          if (v.otp !== code || !user) { beep('err'); return f.setError('otp', t('errCode')); }
          if (mode === 'user') { await tell('🙋', t('yourUsername'), user.username); }
          else { await Auth.setPassword(user.id, v.password); setLock(user.username, null); await celebrate(t('passwordChanged')); }
          g.App.go('signin');
        }, 'primary');
        f.onchange = ok => { go.disabled = !ok; };
        clear(body).append(h('p', { class: 'note' }, '📱 ' + t('demoCode', { code })), f.el, h('div', { class: 'actions' }, go));
        f.first().focus();
      }
    },

    /* Shown when a school exists but nobody can sign in yet (e.g. after a restore). */
    firstAdmin(root) {
      const f = form([
        { n: 'name', type: 'name', r: 1 }, { n: 'mobile', type: 'mobile', r: 1 }, { n: 'username', type: 'username', r: 1 },
        { n: 'password', type: 'password', r: 1, strong: 1, suggest: 1 }, { n: 'password2', type: 'password', l: 'confirmPassword', r: 1, same: 'password' }
      ], {}, { isNew: true });
      const go = btn('👑', t('createAccount'), async () => {
        const v = f.values();
        const user = await Auth.createUser({ username: v.username, name: v.name, mobile: v.mobile, role: 'super_admin', status: 'active' }, v.password);
        Auth.remember(user);
        await celebrate(t('accountMade'));
        g.App.enter();
      }, 'primary big');
      f.onchange = ok => { go.disabled = !ok; };
      clear(root).append(g.App.controls(), g.App.authCard(t('adminAccount'), '👑', guide(t('guideAdmin'), '🐵'), f.el, h('div', { class: 'actions' }, go)));
    }
  };

  g.Auth = Auth;
})(window);
