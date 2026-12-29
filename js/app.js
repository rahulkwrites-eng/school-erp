/* app.js - themes, language, navigation and start-up. */
(function (g) {
  'use strict';
  const { h, btn, ibtn, clear, beep, modal, tell, confirm, toast, oops, icon } = g.UI;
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

  const App = {
    SCENE, stack: [], idle: null, warned: false,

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

    footer() {
      const page = (ic, key, text) => btn(ic, t(key), () => { beep('click'); tell(ic, t(key), t(text)); }, 'link');
      return h('footer', { class: 'footlinks' },
        page('ℹ️', 'about', 'aboutText'), page('🔒', 'privacy', 'privacyText'), page('❓', 'help', 'helpText'),
        btn('📞', t('contact'), () => {
          const s = DB.school();
          modal({ icon: '📞', title: t('contact'), body: h('div', { class: 'kv' },
            [[t('mobile'), s.phone], [t('email'), s.email], [t('address'), s.address]].map(([k, v]) => h('p', null, h('b', null, k + ': '), v || '—'))) });
        }, 'link'));
    },

    authCard(title, ic, ...kids) {
      const school = DB.school();
      return h('main', { class: 'auth' },
        h('div', { class: 'card' },
          h('div', { class: 'cardtop' }, btn('⬅️', t('back'), () => { beep('click'); this.back('landing'); }, 'soft'), h('div', { class: 'brand' }, this.logo(school, 'small'), h('span', null, school.name))),
          h('h1', null, icon(ic), ' ', title), ...kids));
    },

    /* ---------- moving around ---------- */
    go(route) {
      if (location.hash.slice(1) === route) return this.route();
      this.stack.push(location.hash.slice(1));
      location.hash = route;
    },
    back(fallback) {
      if (this.stack.length) { this.stack.pop(); history.back(); } else { location.hash = fallback || 'home'; }
    },

    /* with a database, other people and WhatsApp change data too: fetch it again between screens */
    async arrive() {
      if (DB.remote && Auth.user && g.Remote.age() > 90000) {
        clear(document.getElementById('app')).append(h('p', { class: 'boot' }, '⏳ ' + t('loading')));
        try { await g.Remote.reload(); } catch (e) { toast(t('errNetwork'), '📡'); }
      }
      this.route();
    },

    route(keepScroll) {
      const root = document.getElementById('app');
      let route = location.hash.slice(1);
      const [page, a, ...rest] = route.split('-');
      const user = Auth.user;
      g.UI.closeAll();
      if (!user) {
        const pages = { signin: 1, signup: 1, forgot: 1, wizard: 1 };
        const hasSchool = DB.rows('school').length > 0;
        if (hasSchool && !DB.remote && !(g.Remote && g.Remote.configured()) && !DB.rows('users').length) return Auth.firstAdmin(root);
        if (page === 'wizard' && !hasSchool) return g.Setup.open(root);
        if (pages[page] && page !== 'wizard') Auth[page](root); else Auth.landing(root);
      } else {
        g.Screens.show(root, page || 'home', a, rest.join('-'));
      }
      if (!keepScroll) { g.scrollTo(0, 0); }
    },

    /* ---------- signed in ---------- */
    enter() {
      this.stack = [];
      this.watchIdle();
      if (location.hash.slice(1) === 'home') this.route(); else location.hash = 'home';
      setTimeout(() => g.Screens.welcome(), 250);
    },
    async logout(silent) {
      clearInterval(this.idle);
      await Auth.logout();
      if (!silent) { beep('pop'); toast(t('signedOut'), '👋'); }
      this.stack = [];
      if (location.hash.slice(1) === 'signin') this.route(); else location.hash = 'signin';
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
        const gone = (Date.now() - last) / 60000;
        if (gone >= minutes) this.logout();
        else if (gone >= minutes - 1 && !this.warned) {
          this.warned = true;
          beep('pop');
          modal({ icon: '😴', title: t('stillThere'), fun: 'bounce', focusAction: true, actions: [{ icon: '🙋', label: t('iAmHere'), kind: 'primary' }], onClose: () => { this.warned = false; touch(); } });
        }
      }, 15000);
    },

    /* ---------- demo / fresh start ---------- */
    async loadDemo() {
      const wait = modal({ icon: '⏳', title: t('loading'), noX: true });
      await g.Seed.demo();
      wait.close();
      await g.UI.celebrate(t('demoReady'), t('demoAccounts') + ' · Demo@1234', '🎭');
      this.go('signin');
    },
    async startFresh() {
      if (!(await confirm(t('startFresh'), t('startFreshText'), { icon: '🌱', danger: true }))) return;
      if (Auth.user) await this.logout(true);
      DB.wipe();
      DB.setMeta('mode', 'real');
      DB.setMeta('locks', {});
      DB.setMeta('wizard', {});
      this.stack = [];
      if (location.hash.slice(1) === 'wizard') this.route(); else location.hash = 'wizard';
    },

    async boot() {
      this.applyPrefs();
      DB.onStorageFull = () => oops(t('storageFull'), t('storageFullText'));
      g.addEventListener('hashchange', () => this.arrive());
      g.addEventListener('unhandledrejection', e => { console.error(e.reason); oops(t('oops'), e.reason && e.reason.code === 'network' ? t('errNetwork') : String((e.reason && e.reason.message) || e.reason)); });
      const root = document.getElementById('app');
      if (g.Remote && g.Remote.wrongKey()) {
        clear(root).append(h('main', { class: 'auth' }, h('div', { class: 'card' }, h('h1', null, icon('🛑'), ' ', t('oops')), h('p', { class: 'note warn' }, t('secretKey')))));
        return;
      }
      if (g.Remote && g.Remote.configured()) {
        clear(root).append(h('p', { class: 'boot' }, '⏳ ' + t('loading')));
        try { await g.Remote.start(); } catch (e) { oops(t('oops'), t('errNetwork')); }
      }
      await Auth.resume();
      if (Auth.user) this.watchIdle();
      this.route();
      if (g.Remote && g.Remote.configured()) g.Remote.greet();
    }
  };

  g.App = App;
})(window);
