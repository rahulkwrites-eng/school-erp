/* phone.js - news on the family's phone, in the Android app: a child marked absent, a new notice, a
   birthday wish and a fee reminder. The phone asks the school's database every 15 minutes or so, with a
   long word of its own made when the news is turned on. Nothing else is needed: no paid service. */
(function (g) {
  'use strict';
  const { h, btn, oops, toast, icon } = g.UI;
  const { t } = g.I18N;
  const DB = g.DB, Auth = g.Auth;

  /* only the Android app can do this (an older copy of it cannot) */
  const app = () => (g.AndroidApp && g.AndroidApp.newsOn ? g.AndroidApp : null);
  const ask = (name, ...args) => { try { return app() ? String(app()[name](...args) || '') : ''; } catch (e) { return ''; } };
  const mine = () => !!Auth.user && ask('newsOwner') === Auth.user.id;
  const family = () => ['parent', 'student'].includes(Auth.user.role);
  /* the phone itself may have notifications switched off for the app */
  const blocked = () => ask('newsBlocked') === '1';
  /* the words the phone puts around each piece of news, in the person's own language */
  const words = () => JSON.stringify({ channel: t('phoneNews'), absentTitle: t('o_A'), absent: t('newsAbsent'), wishTitle: t('birthdayWish'), wish: t('newsWish'), feeTitle: t('o_fee') });

  async function on() {
    if (!app() || !DB.remote) return;
    try {
      const key = await g.Remote.phoneOn();
      const c = g.Remote.phoneConfig();
      app().newsOn(c.url, c.key, String(key), Auth.user.id, words());
      toast(t('phoneNewsOn'), '🔔');
    } catch (e) { oops(t('oops'), e.code === 'network' ? t('errNetwork') : e.message); }
  }
  /* on signing out (or when someone else signs in on this phone) the news stops */
  async function off() {
    if (!app()) return;
    const key = ask('newsKey');
    app().newsOff();
    if (key) try { await g.Remote.phoneOff(key); } catch (e) { /* the phone has already forgotten its word */ }
  }
  function signedIn() {
    const who = ask('newsOwner');
    if (who && Auth.user && who !== Auth.user.id) off();
  }

  /* the card in Settings */
  function card() {
    const body = [h('h3', null, '🔔 ' + t('phoneNews'))];
    if (!app()) body.push(h('p', null, t('phoneNewsApp')));
    else if (!DB.remote) body.push(h('p', null, t('phoneNewsDemo')));
    else {
      body.push(h('p', null, mine() ? '✅ ' + t('phoneNewsOn') : t('phoneNewsText')));
      if (mine() && blocked()) body.push(h('p', { class: 'note warn', id: 'newsBlocked' }, '⚠️ ' + t('phoneNewsBlocked')),
        h('div', { class: 'actions' }, btn('⚙️', t('phoneNewsAllow'), () => ask('newsAllow'), 'primary', { id: 'newsAllow' })));
      body.push(h('div', { class: 'actions' }, mine()
        ? btn('🔕', t('turnOff'), async () => { await off(); g.App.route(true); }, 'soft', { id: 'newsOff' })
        : btn('🔔', t('turnOn'), async () => { await on(); g.App.route(true); }, 'primary', { id: 'newsOn' })));
    }
    return h('section', { class: 'panel center', id: 'phoneCard' }, body);
  }
  /* a family that has not turned it on is asked once on the home page */
  function nudge() {
    if (!app() || !DB.remote || !family() || mine() || DB.meta('newsLater', false)) return null;
    return h('section', { class: 'panel nudge', id: 'newsNudge' }, h('p', null, icon('🔔'), ' ', t('phoneNewsText')),
      h('div', { class: 'actions' }, btn('🔔', t('turnOn'), async () => { await on(); g.App.route(true); }, 'primary', { id: 'newsOn' }),
        btn('🕒', t('later'), () => { DB.setMeta('newsLater', true); g.App.route(true); }, 'soft small', { id: 'newsLater' })));
  }

  g.Phone = { card, nudge, on, off, signedIn };
})(typeof window !== 'undefined' ? window : globalThis);
