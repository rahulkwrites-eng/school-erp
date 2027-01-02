/* cards.js - ID cards for children and staff, pickup cards for those who take a child home,
   the check at the gate, and a joining form for staff. */
(function (g) {
  'use strict';
  const { h, btn, clear, beep, modal, tell, confirm, toast, saved, form, title, show, fieldLabel, avatar, icon, mask } = g.UI;
  const { t } = g.I18N;
  const S = g.SCHEMA, DB = g.DB, U = g.U, Auth = g.Auth, C = g.Calc;
  const Sc = () => g.Screens, M = () => g.Modules;

  const role = () => Auth.user.role;
  const office = () => ['super_admin', 'admin', 'staff'].includes(role());
  const family = () => role() === 'parent' || role() === 'student';
  const field = n => S.E.pickups.fields.find(f => f.n === n);
  const kidLine = s => (s ? s.name + ' · ' + t('class') + ' ' + M().sectionName(s.section_id) : '');
  const year = () => (DB.current() || {}).id || null;
  const good = p => p.active !== false && p.status === 'active' && (!p.session_id || p.session_id === year());
  const nextCard = () => 'P-' + String(DB.all('pickups').reduce((n, p) => Math.max(n, Number(String(p.card_no || '').replace(/\D/g, '')) || 0), 0) + 1).padStart(4, '0');
  /* one card for one person: the same number and name, whatever the child */
  const cardOf = (mobile, name) => (DB.all('pickups').find(p => p.mobile === mobile && p.name.trim().toLowerCase() === String(name).trim().toLowerCase() && p.status !== 'blocked') || {}).card_no;

  /* ---------- the ID card screen ---------- */
  function idcards(root, pick) {
    let tab = pick || 'students';
    let section = (M().sections()[0] || {}).id || '';
    const box = h('div', { class: 'stack' });
    const tabs = h('div', { class: 'chips quick' });
    const row = (p, sub, onclick, extra) => h('button', { type: 'button', class: 'row', 'data-id': p.id, onclick }, avatar(p, '🪪'), h('span', { class: 'grow' }, h('strong', null, p.name), h('small', null, sub)), extra || null, h('span', { class: 'go', 'aria-hidden': 'true' }, '›'));
    function draw() {
      clear(tabs).append(...[['students', '🧒', 'students'], ['staff', '🧑‍🏫', 'staffAll'], ['pickup', '🤝', 'pickups']].map(([k, ic, label]) =>
        h('button', { type: 'button', class: 'pickchip' + (tab === k ? ' on' : ''), 'data-idtab': k, 'aria-pressed': String(tab === k), onclick: () => { beep('click'); tab = k; draw(); } }, ic + ' ' + t(label))));
      clear(box);
      if (tab === 'students') {
        const people = M().studentsIn(section);
        box.append(h('div', { class: 'tools' }, M().picker('idPick', t('class'), M().sections().map(s => [s.id, title('sections', s)]), section, v => { section = v; draw(); })),
          people.length ? btn('🖨️', t('printAllIds'), () => g.Print.idCards(people, false), 'primary big') : null,
          h('div', { class: 'rows' }, people.length ? people.map(p => row(p, p.adm_no, () => g.Print.idCards([p], false))) : Sc().empty(t('empty'))));
      } else if (tab === 'staff') {
        const people = DB.live('staff').slice().sort((a, b) => a.name.localeCompare(b.name));
        box.append(btn('🖨️', t('printAllIds'), () => g.Print.idCards(people, true), 'primary big'),
          h('div', { class: 'rows' }, people.map(p => row(p, p.emp_code, () => g.Print.idCards([p], true)))));
      } else {
        const cards = groupCards(DB.all('pickups').filter(p => p.active !== false));
        box.append(h('div', { class: 'actions start' }, btn('🔎', t('gateCheck'), () => g.App.go('do-gate'), 'primary', { id: 'toGate' }),
          office() && !DB.pastYear() ? btn('👨‍👩‍👧', t('makeParentCards'), () => parentCards(section, draw), 'soft', { id: 'parentCards' }) : null),
          h('div', { class: 'tools' }, M().picker('pickSection', t('class'), M().sections().map(s => [s.id, title('sections', s)]), section, v => { section = v; draw(); })),
          office() ? btn('🖨️', t('printAllIds'), () => printPickups(cards.filter(c => c.rows.some(r => (DB.get('students', r.student_id) || {}).section_id === section) && c.rows.every(good))), 'soft') : null,
          h('div', { class: 'rows' }, cards.filter(c => c.rows.some(r => (DB.get('students', r.student_id) || {}).section_id === section)).map(c => h('button', { type: 'button', class: 'row', 'data-card': c.no, onclick: () => cardDetail(c.no, draw) },
            avatar(c.first, '🤝'), h('span', { class: 'grow' }, h('strong', null, c.first.name), h('small', null, [c.no, t('o_' + c.first.relation), c.rows.map(r => (DB.get('students', r.student_id) || {}).name).join(', ')].filter(Boolean).join(' · '))),
            h('span', { class: 'chip ' + (c.rows.every(good) ? 'ok' : 'warn') }, t('o_' + c.first.status))))));
      }
    }
    draw();
    Sc().shell(root, { title: t('idCard'), icon: '🪪', body: h('div', { class: 'stack' }, tabs, box) });
  }

  function groupCards(rows) {
    const by = new Map();
    for (const r of rows) { if (!by.has(r.card_no)) by.set(r.card_no, { no: r.card_no, rows: [], first: r }); by.get(r.card_no).rows.push(r); }
    return [...by.values()].sort((a, b) => a.no.localeCompare(b.no));
  }

  /* father, mother and guardian may always take their child: make their cards for a class */
  async function parentCards(section, done) {
    const kids = M().studentsIn(section);
    let made = 0;
    await DB.batch(async () => {
      for (const s of kids) for (const [col, rel] of [['father_id', 'father'], ['mother_id', 'mother'], ['local_guardian_id', 'guardian']]) {
        const p = DB.get('guardians', s[col]);
        if (!p || !p.mobile) continue;
        if (DB.all('pickups').some(x => x.student_id === s.id && x.mobile === p.mobile && x.name === p.name && x.status !== 'blocked')) continue;
        const card_no = cardOf(p.mobile, p.name) || nextCard();
        await DB.insert('pickups', { card_no, student_id: s.id, name: p.name, relation: rel, mobile: p.mobile, photo: p.photo || null, status: 'active', session_id: year() }, { quiet: true });
        made++;
      }
    });
    saved(t('addedN', { n: made }));
    done();
  }

  /* somebody else who may take a child: a grandparent, a driver. A family's asking waits for the admin. */
  function addPickup(s, done) {
    const fields = ['name', 'relation', 'mobile', 'photo'].map(field);
    const f = form(fields, {}, { isNew: true });
    const m = modal({ icon: '🤝', title: t('addPickup') + ' · ' + s.name, body: f.el, actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '💾', label: t('save'), kind: 'primary', id: 'pickupSave', run: async () => {
        f.refresh();
        if (!f.ok) { beep('err'); return false; }
        const v = f.values();
        const waits = family();
        const row = Object.assign(v, { card_no: cardOf(v.mobile, v.name) || nextCard(), student_id: s.id, status: waits ? 'pending' : 'active', session_id: year() });
        if (DB.clash('pickups', row)) { await tell('ℹ️', t('errUnique')); return false; }
        await DB.insert('pickups', row);
        saved();
        if (waits) await tell('📨', t('sentToAdmin'), t('sentToAdminText'));
        done();
      } }] });
    const ok = m.box.querySelector('#pickupSave');
    f.onchange = v => { ok.disabled = !v; };
    ok.disabled = !f.ok;
  }

  function cardDetail(no, done) {
    const rows = DB.where('pickups', { card_no: no });
    const p = rows[0];
    const isAdmin = role() === 'admin' || role() === 'super_admin';
    const set = async (status) => { for (const r of rows) await DB.update('pickups', r.id, Object.assign({ status }, status === 'active' ? { session_id: year() } : {})); saved(); done(); };
    modal({ icon: '🤝', title: p.name + ' · ' + no, body: h('div', { class: 'stack center' }, avatar(p, '🤝'), h('p', null, t('o_' + p.relation) + ' · ', g.UI.phone(p.mobile)),
      h('ul', { class: 'plain' }, rows.map(r => h('li', null, kidLine(DB.get('students', r.student_id))))), h('span', { class: 'chip ' + (rows.every(good) ? 'ok' : 'warn') }, t('o_' + p.status))), actions: [
      { icon: '✖️', label: t('close') },
      p.status === 'pending' && isAdmin ? { icon: '👍', label: t('approve'), kind: 'primary', id: 'cardOk', run: async () => { await set('active'); } } : null,
      good(p) && office() ? { icon: '🖨️', label: t('print'), kind: 'soft', run: () => { printPickups([{ no, rows, first: p }]); return false; } } : null,
      p.status !== 'blocked' && office() ? { icon: '🔒', label: t('lostCard'), kind: 'danger', id: 'blockCard', run: async () => {
        if (!(await confirm(t('lostCardAsk', { no }), t('lostCardText'), { icon: '🔒', danger: true }))) return false;
        const fresh = nextCard();
        for (const r of rows) {
          await DB.update('pickups', r.id, { status: 'blocked' });
          await DB.insert('pickups', { card_no: fresh, student_id: r.student_id, name: r.name, relation: r.relation, mobile: r.mobile, photo: r.photo || null, status: 'active', session_id: year() });
        }
        saved(t('newCard', { no: fresh })); done();
      } } : null,
      office() && p.status === 'blocked' ? { icon: '🗑️', label: t('delete'), kind: 'danger', run: async () => { if (!isAdmin) return false; for (const r of rows) await DB.remove('pickups', r.id); done(); } } : null
    ].filter(Boolean) });
  }

  function printPickups(cards) {
    if (!cards.length) return tell('ℹ️', t('empty'));
    const school = DB.school(), session = DB.current() || {};
    const card = c => {
      const p = c.first;
      return h('div', { class: 'idcard pickup' },
        h('div', { class: 'band' }, g.App.logo(school, 'small'), h('div', null, h('b', null, school.name), h('small', null, t('pickupCard') + ' · ' + (session.name || '')))),
        p.photo && /^data:image\//.test(p.photo) ? h('img', { class: 'photo', src: p.photo, alt: '' }) : h('span', { class: 'photo none', 'aria-hidden': 'true' }, h('b', null, '🤝')),
        h('b', { class: 'who' }, p.name),
        h('span', { class: 'what' }, t('o_' + p.relation) + ' · ' + p.mobile),
        h('dl', null, c.rows.map(r => { const s = DB.get('students', r.student_id) || {}; return h('div', null, h('dt', null, s.name), h('dd', null, M().sectionName(s.section_id))); })),
        h('div', { class: 'foot' }, t('cardNo') + ' ' + c.no));
    };
    g.Print.sheet(t('pickupCard'), h('div', { class: 'idcards' }, cards.map(card)), { noHead: true, noTitle: true, sign: false });
  }

  /* the guard types the number on the card and sees who should be standing there */
  function gate(root) {
    const out = h('div', { class: 'stack', 'aria-live': 'polite' });
    const input = h('input', { id: 'cardNo', type: 'text', inputMode: 'numeric', autocomplete: 'off', placeholder: 'P-0001', maxLength: 12, oninput: () => look() });
    function look() {
      const q = input.value.trim().toUpperCase().replace(/^P?-?0*/, '');
      clear(out);
      if (!q) return;
      const rows = DB.all('pickups').filter(p => p.active !== false && String(p.card_no).replace(/^P-0*/, '') === q);
      if (!rows.length) return out.append(h('p', { class: 'note warn big' }, '❌ ' + t('noSuchCard')));
      const p = rows[0], ok = rows.every(good);
      out.append(h('section', { class: 'panel center gate ' + (ok ? 'yes' : 'no') }, h('div', { class: 'facewrap' }, avatar(p, '🤝')),
        h('h2', null, p.name), h('p', null, t('o_' + p.relation)), h('p', { class: 'sum-big' }, ok ? '✅ ' + t('mayTake') : '⛔ ' + (p.status === 'active' ? t('cardExpired') : t('o_' + p.status))),
        h('ul', { class: 'plain' }, rows.map(r => h('li', null, kidLine(DB.get('students', r.student_id)))))));
      beep(ok ? 'ok' : 'err');
    }
    const early = h('div');
    const paintEarly = () => clear(early).append(g.Life.gateBox(paintEarly) || '');
    paintEarly();
    Sc().shell(root, { title: t('gateCheck'), icon: '🛂', body: h('div', { class: 'stack' }, h('label', { class: 'findbox' }, icon('🪪'), input), out, early) });
    setTimeout(() => input.focus(), 60);
  }

  /* on a child's page: who may take them */
  function pickupPanel(s, repaint) {
    const may = (office() || role() === 'parent') && !DB.pastYear();
    const rows = DB.where('pickups', { student_id: s.id }).filter(p => p.active !== false && p.status !== 'blocked');
    if (!rows.length && !may) return null;
    return h('section', { class: 'pickups' }, h('h3', null, '🤝 ' + t('pickups')),
      rows.length ? h('div', { class: 'rows' }, rows.map(p => h('div', { class: 'row static' }, avatar(p, '🤝'), h('span', { class: 'grow' }, h('strong', null, p.name), h('small', null, t('o_' + p.relation) + ' · ' + p.card_no)),
        h('span', { class: 'chip ' + (good(p) ? 'ok' : 'warn') }, t('o_' + p.status))))) : h('p', { class: 'muted' }, t('pickupHint')),
      may ? h('div', { class: 'actions start' }, btn('➕', t('addPickup'), () => addPickup(s, repaint), 'soft', { id: 'addPickup' })) : null);
  }

  /* ---------- a member of staff's joining form ---------- */
  function joiningForm(s) {
    const lines = S.E.staff.fields.filter(f => f.type !== 'image' && !f.hidden && s[f.n] !== undefined && s[f.n] !== null && s[f.n] !== '' && s[f.n] !== false && S.mayField(Auth.user, 'staff', f))
      .map(f => [fieldLabel(f), f.pii ? mask(s[f.n]) : show('staff', f.n, s)]);
    const docs = DB.all('documents').filter(d => d.staff_id === s.id && d.active !== false).map(d => t('o_' + d.kind));
    g.Print.sheet(t('joiningForm') + ' · ' + s.name, [
      s.photo && /^data:image\//.test(s.photo) ? h('img', { class: 'doc small', src: s.photo, alt: '' }) : null,
      g.Print.kv(lines), docs.length ? h('p', null, h('b', null, t('documents') + ': '), docs.join(', ')) : null,
      h('p', null, t('joiningNote')),
      h('div', { class: 'sign' }, h('span', null, t('signature') + ' (' + s.name + ') ________'), h('span', null, t('principal') + ' ________'))].filter(Boolean), { sign: false });
  }

  g.Cards = { idcards, pickupPanel, addPickup, parentCards, printPickups, gate, joiningForm, groupCards, good };
})(window);
/* ---------- adding a paper: first whose, then the person by name, then what it is ---------- */
(function (g) {
  'use strict';
  const { h, btn, beep, modal, saved, clear, icon } = g.UI;
  const { t } = g.I18N;
  const DB = g.DB, U = g.U, C = g.Calc;
  const Sc = () => g.Screens;

  const WHO = [['student', '🧒', 'student'], ['parents', '👨‍👩‍👧', 'parentsWho'], ['guardian', '🧓', 'o_guardian'], ['staff', '🧑‍🏫', 'staffOne']];
  /* whose paper a record is */
  const whoOf = d => (d.student_id ? 'student' : d.staff_id ? 'staff' : ((DB.get('guardians', d.guardian_id) || {}).relation === 'guardian' ? 'guardian' : 'parents'));
  const classOf = s => (s.section_id ? t('class') + ' ' + g.Modules.sectionName(s.section_id) : '');
  const kidsOf = p => DB.all('students').filter(s => s.active !== false && C.isParentOf(s, p.id)).map(s => s.name).join(', ');
  function people(who) {
    if (who === 'student') return Sc().scoped('students', DB.live('students')).map(s => ({ id: s.id, name: s.name, sub: [classOf(s), t('admNo') + ' ' + s.adm_no].filter(Boolean).join(' · ') }));
    if (who === 'staff') return DB.live('staff').map(s => ({ id: s.id, name: s.name, sub: s.emp_code }));
    return DB.all('guardians').filter(p => p.active !== false && (who === 'guardian' ? p.relation === 'guardian' : p.relation !== 'guardian'))
      .map(p => ({ id: p.id, name: p.name, sub: [t('o_' + p.relation), kidsOf(p)].filter(Boolean).join(' · ') }));
  }

  function addPaper(done, who) {
    if (!who) {
      const m = modal({ icon: '📎', title: t('whosePaper'), body: h('div', { class: 'tiles four' }, WHO.map(([k, ic, label]) =>
        h('button', { type: 'button', class: 'tile big', 'data-paper': k, onclick: () => { beep('click'); m.close(); addPaper(done, k); } }, h('span', { class: 'tic', 'aria-hidden': 'true' }, ic), h('span', null, t(label))))) });
      return;
    }
    const kinds = g.Family.PAPERS[who === 'student' ? 'student' : who === 'staff' ? 'staff' : 'guardian'];
    let image = '';
    const name = g.UI.lookup({ label: t('name') + ' *', aria: t('name'), items: () => people(who), inputId: 'paperName' });
    const kind = h('select', { id: 'paperKind', 'aria-label': t('type') }, kinds.map(k => h('option', { value: k }, t('o_' + k))));
    const titleBox = h('input', { type: 'text', id: 'paperTitle', maxLength: 60, placeholder: t('title'), 'aria-label': t('title') });
    const face = h('button', { type: 'button', class: 'photofield free', id: 'paperPhoto', onclick: () => {
      beep('click');
      g.Photo.menu({ title: t('photo'), value: image, square: false, onChange: v => { image = v; paint(); } });
    } });
    const paint = () => { clear(face).append(image ? h('img', { src: image, alt: '' }) : h('span', { class: 'ph', 'aria-hidden': 'true' }, '📷'), h('span', { class: 'phlabel' }, image ? t('photoChange') : t('photoAdd'))); };
    paint();
    modal({ icon: '📎', title: t('addNew', { what: t('document') }) + ' · ' + t(WHO.find(x => x[0] === who)[2]), body: h('div', { class: 'stack' }, name.el,
      h('label', { class: 'pick' }, h('span', null, t('type')), kind), h('label', { class: 'pick' }, h('span', null, t('title')), titleBox), face), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '💾', label: t('save'), kind: 'primary', id: 'paperSave', run: async () => {
        const id = name.get().id;
        if (!id) { beep('err'); name.input.focus(); await g.UI.oops(t('oops'), t('pickFromList')); return false; }
        if (!image) { await g.UI.oops(t('oops'), t('needPhoto')); return false; }
        const owner = who === 'student' ? { student_id: id } : who === 'staff' ? { staff_id: id } : { guardian_id: id };
        await DB.insert('documents', Object.assign(owner, { kind: kind.value, title: titleBox.value.trim() || null, image }));
        saved();
        if (done) done();
      } }] });
    setTimeout(() => name.input.focus(), 60);
  }

  g.Papers = { WHO, whoOf, people, addPaper };
})(window);
