/* app.js - themes, language, navigation and start-up. */
(function (g) {
  'use strict';
  const { h, btn, ibtn, clear, beep, modal, tell, confirm, toast, oops, icon, celebrate } = g.UI;
  const { t } = g.I18N;
  const S = g.SCHEMA, DB = g.DB, U = g.U, Auth = g.Auth;

  const SKINS = [['sunrise', '🌅'], ['night', '🌙'], ['ocean', '🌊'], ['leaf', '🍃'], ['candy', '🍭'], ['jungle', '🦁'], ['contrast', '👓']];
  const FONTS = { bn: 'Baloo Da 2', as: 'Baloo Da 2', te: 'Baloo Tammudu 2', ta: 'Baloo Thambi 2', gu: 'Baloo Bhai 2', kn: 'Baloo Tamma 2', ml: 'Baloo Chettan 2', pa: 'Baloo Paaji 2', or: 'Baloo Bhaina 2', ur: 'Noto Nastaliq Urdu' };

  const SCENE = '<svg viewBox="0 0 360 150" width="100%" preserveAspectRatio="xMidYMax slice" aria-hidden="true">' +
    '<g class="rays" style="stroke:var(--sun)" stroke-width="5" stroke-linecap="round"><path d="M180 6v16M128 20l9 14M232 20l-9 14M90 56l15 8M270 56l-15 8M72 98h18M288 98h-18"/></g>' +
    '<circle cx="180" cy="100" r="52" style="fill:var(--sun)"/>' +
    '<path d="M0 150v-42q60-34 130-4t230-10v56z" style="fill:var(--hill)"/>' +
    '<path d="M0 150v-22q90-26 190-2t170-8v32z" style="fill:var(--hill2)"/>' +
    '<g style="fill:var(--card)"><path d="M128 132V94h104v38z"/><path d="M152 94l28-24 28 24z"/></g>' +
    '<g style="fill:var(--pri)"><path d="M172 132v-20q8-9 16 0v20z"/><rect x="138" y="102" width="14" height="12" rx="2"/><rect x="208" y="102" width="14" height="12" rx="2"/><circle cx="180" cy="86" r="5"/></g>' +
    '<path d="M180 70V48h20l-5 6 5 6h-20" style="fill:var(--coral);stroke:var(--coral)" stroke-width="2"/>' +
    '<g style="fill:var(--leaf)"><circle cx="66" cy="112" r="15"/><circle cx="300" cy="108" r="17"/></g>' +
    '<g style="stroke:var(--ink)" stroke-width="3"><path d="M66 124v14M300 122v16"/></g></svg>';

  const LOGO = '<svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="35" style="fill:var(--pri)"/><path d="M19 39a17 17 0 0 1 34 0z" style="fill:var(--sun)"/><path d="M36 12v6M18 20l4 4M54 20l-4 4" style="stroke:var(--sun)" stroke-width="3" stroke-linecap="round"/><path d="M13 43q12-5 23 3 11-8 23-3v13q-12-4-23 3-11-7-23-3z" style="fill:var(--on)"/></svg>';

  /* phones and computers can keep the app like any other one; some browsers hand us their own prompt for it */
  let installer = null;
  g.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; });
  g.addEventListener('appinstalled', () => { installer = null; document.querySelectorAll('.install').forEach(el => el.remove()); });

  const App = {
    SCENE, stack: [], idle: null, warned: false, linkedSchool: '', picked: '', wantNewSchool: false,

    canInstall() {
      const inside = (g.matchMedia && g.matchMedia('(display-mode: standalone)').matches) || g.navigator.standalone === true;
      /* the Android app is installed already */
      return !inside && !g.AndroidApp && /^https?:$/.test(location.protocol);
    },
    async install() {
      beep('click');
      if (!installer) return tell('📲', t('installApp'), t('installHelp'));
      const asked = installer;
      installer = null; /* a prompt can be shown once */
      asked.prompt();
      try { await asked.userChoice; } catch (e) { /* closed without choosing */ }
    },

    logo(school, size) {
      const cls = 'logo ' + (size || '');
      if (school.logo && /^data:image\//.test(school.logo)) return h('img', { class: cls, src: school.logo, alt: school.name });
      if (school.logo_emoji) return h('span', { class: cls + ' emoji', 'aria-hidden': 'true' }, school.logo_emoji);
      return h('span', { class: cls, svg: LOGO });
    },

    /* ---------- preferences ---------- */
    applyPrefs() {
      const root = document.documentElement;
      const skin = DB.meta('skin', '');
      if (skin) root.dataset.skin = skin; else delete root.dataset.skin;
      root.dataset.big = DB.meta('big', false) ? '1' : '';
      g.I18N.setLang(DB.meta('lang', 'en'));
      root.lang = g.I18N.lang;
      root.dir = g.I18N.rtl ? 'rtl' : 'ltr';
      const family = FONTS[g.I18N.lang] || 'Baloo 2';
      root.style.setProperty('--display', `"${family}", "Baloo 2", system-ui, sans-serif`);
      const id = 'font-' + family.replace(/\W/g, '');
      if (!document.getElementById(id)) document.head.append(h('link', { id, rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=' + family.replace(/ /g, '+') + ':wght@500;700&display=swap' }));
    },
    setPref(key, value) { DB.setMeta(key, value); this.applyPrefs(); this.route(true); },

    controls() {
      const langSel = h('select', { id: 'langSel', 'aria-label': t('language'), onchange: e => { beep('pop'); this.setPref('lang', e.target.value); } },
        g.I18N.LANGS.map(([v, n]) => h('option', { value: v }, n)));
      langSel.value = g.I18N.lang;
      const themeSel = h('select', { id: 'themeSel', class: 'symbols', 'aria-label': t('theme'), onchange: e => { beep('pop'); this.setPref('skin', e.target.value); } },
        SKINS.map(([v, i]) => h('option', { value: v }, i)));
      themeSel.value = DB.meta('skin', '') || (g.matchMedia && g.matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'sunrise');
      const mute = DB.meta('mute', false), big = DB.meta('big', false);
      return h('div', { class: 'controls' },
        h('label', { class: 'pick' }, icon('🌐'), langSel),
        themeSel,
        ibtn('🔠', t('biggerText'), () => this.setPref('big', !big), big ? 'on' : ''),
        ibtn(mute ? '🔇' : '🔊', t('sound'), () => { this.setPref('mute', !mute); beep('pop'); }));
    },

    /* the name and logo shown before anyone signs in */
    brand() { return DB.rows('school').length ? DB.school() : { name: 'Gyanodaya ERP' }; },

    /* the Demo | Real switch on the pages before sign-in (only when there is no database) */
    modes() {
      if (g.Remote && g.Remote.configured()) return document.createDocumentFragment();
      const now = DB.demo ? 'demo' : 'real';
      return h('div', { class: 'modes', role: 'group', 'aria-label': t('modeSwitch') },
        [['demo', '🎭', t('modeDemo')], ['real', '🏫', t('modeReal')]].map(([v, i, label]) =>
          h('button', { type: 'button', class: v === now ? 'on' : '', 'data-mode': v, 'aria-pressed': String(v === now), onclick: () => this.switchMode(v) }, icon(i), h('span', null, label))));
    },

    footer() {
      const page = (ic, key, text) => btn(ic, t(key), () => { beep('click'); tell(ic, t(key), t(text)); }, 'link');
      return h('footer', { class: 'footlinks' },
        this.canInstall() ? btn('📲', t('installApp'), () => this.install(), 'link install') : null,
        page('ℹ️', 'about', 'aboutText'), page('🔒', 'privacy', 'privacyText'), page('❓', 'help', 'helpText'),
        btn('📞', t('contact'), () => {
          const s = this.brand();
          modal({ icon: '📞', title: t('contact'), body: h('div', { class: 'kv' },
            [[t('mobile'), s.phone], [t('email'), s.email], [t('address'), s.address]].map(([k, v]) => h('p', null, h('b', null, k + ': '), v || '—'))) });
        }, 'link'));
    },

    authCard(title, ic, ...kids) {
      const school = this.brand();
      return h('main', { class: 'auth' },
        h('div', { class: 'card' },
          h('div', { class: 'cardtop' }, btn('⬅️', t('back'), () => { beep('click'); this.back('landing'); }, 'soft'), h('div', { class: 'brand' }, this.logo(school, 'small'), h('span', null, school.name))),
          h('h1', null, icon(ic), ' ', title), ...kids));
    },

    /* ---------- moving around ---------- */
    go(route) {
      g.UI.afterBack(() => {
        if (location.hash.slice(1) === route) return this.route();
        this.stack.push(location.hash.slice(1));
        this.forward = route;
        /* a pop-up has just closed and its stand-in step is still there: the page takes its place */
        if (g.UI.standIn() && !g.UI.popups()) { location.replace('#' + route); return; }
        location.hash = route;
      });
    },
    back(fallback) {
      if (this.stack.length) { this.stack.pop(); history.back(); } else { location.hash = fallback || 'home'; }
    },

    /* with a database, other people and WhatsApp change data too: fetch it again between screens.
       The page opens at once with what is here, and the fresh records follow. */
    arrive() {
      const now = location.hash.slice(1), spots = this.spots || (this.spots = new Map());
      if (this.shown !== undefined) spots.set(this.shown, g.scrollY);
      /* not asked for by a button here: the back (or forward) button, so the list is where it was left */
      const back = this.forward !== now;
      this.forward = null;
      this.route();
      if (back && spots.get(now)) { const y = spots.get(now); g.requestAnimationFrame(() => g.scrollTo(0, y)); }
      this.freshen();
    },
    async freshen() {
      if (!DB.remote || !Auth.user || this.freshening || !g.Remote.complete() || g.Remote.age() <= 90000) return;
      this.freshening = true;
      const who = Auth.user.id;
      try {
        const changed = await g.Remote.refresh();
        /* only the home page is drawn again: on other pages something may be half typed or half ticked */
        if (changed && Auth.user && Auth.user.id === who && /^(home)?$/.test(location.hash.slice(1)) && !document.querySelector('.shade')) this.route(true);
      } catch (e) { toast(t('errNetwork'), '📡'); }
      this.freshening = false;
    },

    /* a password handed out by the office is known to the office: the person chooses their own before going on */
    ownPassword() {
      const user = Auth.user;
      if (!DB.remote || !user || !user.must_change) return;
      const f = g.UI.form([{ n: 'password', type: 'password', l: 'newPassword', r: 1, strong: 1, suggest: 1 }, { n: 'password2', type: 'password', l: 'confirmPassword', r: 1, same: 'password' }], {}, { isNew: true });
      const m = modal({ icon: '🔑', title: t('ownPassword'), body: h('div', null, h('p', null, t('ownPasswordText')), f.el), noX: true, actions: [
        { icon: '🚪', label: t('signOut'), id: 'ownOut', run: () => { this.logout(); } },
        { icon: '💾', label: t('save'), kind: 'primary', id: 'ownSave', run: async () => {
          if (!f.ok) { beep('err'); return false; }
          try { await g.Remote.changePassword(f.values().password); }
          catch (e) { await oops(t('oops'), e.code === 'network' ? t('errNetwork') : e.message); return false; }
          user.must_change = false;
          setTimeout(() => { celebrate(t('passwordChanged')); }, 50);
        } }] });
      const ok = m.box.querySelector('#ownSave');
      f.onchange = v => { ok.disabled = !v; };
      ok.disabled = !f.ok;
    },

    route(keepScroll) {
      const root = document.getElementById('app');
      let route = location.hash.slice(1);
      const [page, a, ...rest] = route.split('-');
      const user = Auth.user;
      g.UI.closeAll();
      root.classList.remove('inapp'); /* pages with a menu add this again */
      document.body.classList.toggle('working', !!user); /* the drawings are fainter behind the work pages */
      if (page === 'apply') {
        /* the online admission form: open to anyone, signed in or not */
        g.Apply.page(root, route.slice(6));
      } else if (!user && DB.cloud()) {
        /* online there is one front page: choose the school, then sign in */
        if (page === 'signup' || page === 'forgot') Auth[page](root); else Auth.front(root);
      } else if (!user) {
        const pages = { signin: 1, signup: 1, forgot: 1, wizard: 1 };
        const hasSchool = DB.rows('school').length > 0;
        if (hasSchool && !DB.demo && !DB.cloud() && !DB.rows('users').length) return Auth.firstAdmin(root);
        if (page === 'wizard' && !hasSchool && !DB.demo && !DB.cloud()) return g.Setup.open(root);
        if (pages[page] && page !== 'wizard') Auth[page](root); else Auth.landing(root);
      } else {
        /* the home page shows before the long lists are in; every other page waits for them */
        if (DB.remote && DB.remote.complete && !DB.remote.complete() && page && page !== 'home') return this.waitFor();
        g.Screens.show(root, page || 'home', a, rest.join('-'));
        this.ownPassword();
      }
      this.shown = location.hash.slice(1);
      if (!keepScroll) { g.scrollTo(0, 0); }
    },

    waitFor() {
      const want = location.hash;
      if (this.holding === want) return;
      this.holding = want;
      let ride = null, over = false;
      /* a moment later, so that the sign-in's own bus has driven off */
      setTimeout(() => { if (!over) ride = g.Doodles.bus(t('busBooks'), { later: true }); }, 30);
      const done = () => { over = true; this.holding = ''; if (ride) ride.close(); };
      DB.remote.ready().then(() => {
        done();
        if (Auth.user && location.hash === want) this.route();
      }, async () => {
        done();
        await oops(t('oops'), t('errNetwork'));
        if (Auth.user && location.hash === want) location.hash = 'home';
      });
    },
    /* the long lists arrive after the home page is up: draw it again with them */
    whenFull() {
      if (!DB.remote || !DB.remote.complete || DB.remote.complete() || !Auth.user) return;
      const who = Auth.user.id;
      DB.remote.ready().then(() => {
        if (Auth.user && Auth.user.id === who && /^(home)?$/.test(location.hash.slice(1)) && !document.querySelector('.shade')) this.route(true);
      }, () => { /* asked again when a page needs them */ });
    },

    /* ---------- signed in ---------- */
    enter() {
      this.stack = [];
      this.watchIdle();
      /* "Add a new school" on the front page leads the owner straight to it */
      if (this.wantNewSchool && Auth.user.role !== 'super_admin') { this.wantNewSchool = false; }
      const to = this.wantNewSchool ? 'do-schools' : 'home';
      if (location.hash.slice(1) === to) this.route(); else location.hash = to;
      /* say so when the login belongs to another school than the one picked */
      if (this.picked && this.picked !== DB.sid()) toast(DB.school().name, DB.school().logo_emoji || '🏫');
      this.picked = '';
      if (DB.remote) g.Modules.sendHeld();
      g.Phone.signedIn();
      this.whenFull();
      setTimeout(() => { if (!(Auth.user && Auth.user.must_change)) g.Screens.welcome(); }, 250);
    },
    /* the sign-out button asks first: one stray tap must not throw the person out */
    async askLogout() {
      if (this.asking) return;
      this.asking = true;
      const yes = await confirm(t('signOutAsk'), t('signOutText'), { icon: '🚪', yes: t('signOut'), yesIcon: '🚪', no: t('cancel') });
      this.asking = false;
      if (yes) await this.logout(false, true);
    },
    async logout(silent, asked) {
      clearInterval(this.idle);
      /* signed out on purpose: this phone stops getting their news (an idle sign-out keeps it) */
      if (asked && g.Phone) await g.Phone.off();
      await Auth.logout();
      if (!silent) { beep('pop'); toast(t('signedOut'), '👋'); }
      this.stack = [];
      const to = DB.demo ? 'landing' : 'signin'; /* the demo front page has the one-tap logins */
      if (location.hash.slice(1) === to) this.route(); else location.hash = to;
    },
    watchIdle() {
      const minutes = Number(DB.meta('idle', 10)) || 10;
      let last = Date.now();
      const touch = () => { last = Date.now(); };
      ['pointerdown', 'keydown', 'scroll'].forEach(e => g.addEventListener(e, touch, { passive: true }));
      clearInterval(this.idle);
      this.warned = false;
      this.idle = setInterval(() => {
        if (!Auth.user) return clearInterval(this.idle);
        /* a child writing an exam may be reading, or writing on paper: that is not being away */
        if (g.Exams && g.Exams.writing()) touch();
        const gone = (Date.now() - last) / 60000;
        if (gone >= minutes) this.logout();
        else if (gone >= minutes - 1 && !this.warned) {
          this.warned = true;
          beep('pop');
          modal({ icon: '😴', title: t('stillThere'), fun: 'bounce', focusAction: true, actions: [{ icon: '🙋', label: t('iAmHere'), kind: 'primary' }], onClose: () => { this.warned = false; touch(); } });
        }
      }, 15000);
    },

    /* ---------- demo / real / fresh start ---------- */
    /* the two sides never share records: switching starts the app again on the other side */
    async switchMode(mode) {
      beep('pop');
      if ((mode === 'demo') === DB.demo) return;
      if (Auth.user) await this.logout(true);
      DB.setMode(mode);
      this.reload();
    },
    /* start again from the front page, without ?mode or ?school in the address */
    reload() {
      try {
        const url = new URL(location.href);
        url.searchParams.delete('mode');
        url.searchParams.delete('school');
        url.hash = '';
        history.replaceState(null, '', url.href);
      } catch (e) { /* an address that cannot be changed */ }
      location.reload();
    },
    loadDemo() { return this.switchMode('demo'); },
    async resetDemo() {
      if (!(await confirm(t('resetDemo'), t('resetDemoText'), { icon: '♻️', danger: true }))) return;
      if (Auth.user) await this.logout(true);
      await DB.resetDemo();
      DB.setMeta('locks', {});
      this.reload();
    },
    async startFresh() {
      if (!(await confirm(t('startFresh'), t('startFreshText'), { icon: '🌱', danger: true }))) return;
      if (Auth.user) await this.logout(true);
      DB.wipe();
      DB.setMeta('mode', '');
      DB.setMeta('locks', {});
      DB.setMeta('wizard', {});
      this.stack = [];
      if (location.hash.slice(1) === 'wizard') this.route(); else location.hash = 'wizard';
    },

    async boot() {
      this.applyPrefs();
      g.Doodles.wall(); /* the children's drawings, behind every page */
      let ride = null;
      DB.onStorageFull = () => oops(t('storageFull'), t('storageFullText'));
      g.addEventListener('hashchange', () => this.arrive());
      g.addEventListener('unhandledrejection', e => { console.error(e.reason); oops(t('oops'), e.reason && e.reason.code === 'network' ? t('errNetwork') : String((e.reason && e.reason.message) || e.reason)); });
      const root = document.getElementById('app');
      if (g.Remote && g.Remote.wrongKey()) {
        clear(root).append(h('main', { class: 'auth' }, h('div', { class: 'card' }, h('h1', null, icon('🛑'), ' ', t('oops')), h('p', { class: 'note warn' }, t('secretKey')))));
        return;
      }
      if (DB.demo) {
        clear(root).append(h('div', { class: 'boot', role: 'status' }, h('span', { class: 'bootbus', 'aria-hidden': 'true' }, '🚌'), h('span', { class: 'bootroad', 'aria-hidden': 'true' }), h('p', null, t('loading'))));
        await new Promise(r => setTimeout(r, 30)); /* let the words show before the work starts */
        await DB.loadDemo(g.Demo.make, g.Demo.VERSION);
      } else if (g.Remote && g.Remote.configured()) {
        ride = g.Doodles.bus(t('busGate'), { later: true });
        try { await g.Remote.start(); } catch (e) { oops(t('oops'), t('errNetwork')); }
      } else DB.upgrade();
      /* ?school=CODE in a link picks that school (online, Remote.start has done it) */
      try { this.linkedSchool = new URLSearchParams(location.search).get('school') || ''; } catch (e) { this.linkedSchool = ''; }
      if (this.linkedSchool) {
        const list = DB.cloud() ? g.Remote.schools() : DB.rows('school');
        const found = list.find(s => String(s.code || '').toLowerCase() === this.linkedSchool.toLowerCase());
        if (found) DB.setSchool(found.id);
      }
      await Auth.resume();
      if (Auth.user) this.watchIdle();
      if (ride) await ride.arrive();
      this.route();
      if (ride) ride.close();
      if (Auth.user && DB.remote) g.Modules.sendHeld();
      this.whenFull();
      if (g.Remote && g.Remote.configured()) g.Remote.greet();
    }
  };

  g.App = App;
})(window);
