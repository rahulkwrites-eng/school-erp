/* setup.js - builds a whole school by asking one easy question at a time. */
(function (g) {
  'use strict';
  const { h, btn, ibtn, clear, beep, modal, celebrate, oops, guide, form, icon } = g.UI;
  const { t, tv } = g.I18N;
  const DB = g.DB, U = g.U, Auth = g.Auth;
  const q = { quiet: true };

  const CLASSES = ['Nursery', 'LKG', 'UKG', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
  const SECTIONS = ['A', 'B', 'C', 'D'];
  const SUBJECTS = [['🔤', 'English'], ['🪔', 'Hindi'], ['➗', 'Mathematics'], ['🌿', 'EVS'], ['🔬', 'Science'], ['🌍', 'Social Science'], ['💻', 'Computer'], ['🎨', 'Art'], ['🧠', 'General Knowledge'], ['⚽', 'Sports']];
  const LOGOS = ['🌅', '📚', '🦉', '⭐', '🌳', '🏫', '🪔', '🚀'];
  /* fees besides the monthly one, and who pays each to begin with */
  const OTHER_FEES = [['Admission Fee', 'newadm'], ['Exam Fee', 'anyadm'], ['Activity Fee', 'anyadm']];
  /* which classes usually study a subject: EVS up to 5, science and social science from 6 */
  const usual = (subject, cls) => { const n = g.Calc.classNumber(cls); return subject === 'EVS' ? n <= 5 : subject === 'Science' || subject === 'Social Science' ? n >= 6 : true; };

  const blank = () => ({ step: 0, name: '', emoji: '🌅', logo: '', classes: ['1', '2', '3', '4', '5'], sections: 1, subjects: ['English', 'Hindi', 'Mathematics', 'EVS'],
    board: 'CBSE', subjectClasses: {}, fees: {}, other: {}, card: '', holisticSmall: false, teachers: [], students: [], admin: { name: '', mobile: '', username: '', password: '' } });

  function chips(values, isOn, pick, label, cls) {
    const row = h('div', { class: 'chips ' + (cls || ''), role: 'group' });
    const paint = () => row.querySelectorAll('button').forEach((b, k) => { const on = !!isOn(values[k]); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    values.forEach(v => row.append(h('button', { type: 'button', class: 'pickchip', 'data-value': String(Array.isArray(v) ? v[1] : v), onclick: () => { beep('pop'); pick(v); paint(); } }, label ? label(v) : String(v))));
    paint();
    return row;
  }

  /* a small form in a pop-up, used to add a teacher or a child */
  function ask(iconChar, heading, fields, extra, onSave) {
    const f = form(fields, {}, { isNew: true });
    const m = modal({ icon: iconChar, title: heading, body: h('div', { class: 'stack' }, f.el, extra || null), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '➕', label: t('add'), kind: 'primary', id: 'wizAdd', run: () => { if (!f.ok) { beep('err'); return false; } return onSave(f.values(), f); } }] });
    const ok = m.box.querySelector('#wizAdd');
    f.onchange = v => { ok.disabled = !v; };
    f.onenter = () => ok.click();
    ok.disabled = !f.ok;
    setTimeout(() => f.first() && f.first().focus(), 60);
  }

  function people(list, iconChar, sub, redraw) {
    const box = h('div', { class: 'rows' });
    list.forEach((x, k) => box.append(h('div', { class: 'row static' }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, iconChar),
      h('span', { class: 'grow' }, h('strong', null, x.name), h('small', null, sub(x))), ibtn('🗑️', t('remove'), () => { beep('del'); list.splice(k, 1); redraw(); }))));
    return box;
  }

  function open(root, opt) {
    const inside = !!(opt && opt.inside);
    /* half-filled answers are kept for this school only */
    const KEY = inside ? 'wizard:' + DB.sid() : 'wizard';
    const state = Object.assign(blank(), DB.meta(KEY, {}));
    state.admin = Object.assign(blank().admin, state.admin);
    /* a school added by the owner already has a name */
    const here = inside ? DB.get('school', DB.sid()) : null;
    if (here && !state.name) Object.assign(state, { name: here.name, emoji: here.logo_emoji || state.emoji, logo: here.logo || '', board: here.board || state.board });
    const steps = (inside ? [] : ['lang']).concat(['school', 'classes', 'sections', 'subjects', 'who', 'fees', 'card', 'teachers', 'students'], inside ? [] : ['admin'], ['review']);
    /* the classes that study a subject: what was ticked, else the usual ones, else all */
    const studied = name => {
      const set = state.subjectClasses[name];
      if (set) return set.filter(c => state.classes.includes(c));
      const list = state.classes.filter(c => usual(name, c));
      return list.length ? list : state.classes.slice();
    };
    const other = name => state.other[name] || (state.other[name] = { amount: '', adm: OTHER_FEES.find(x => x[0] === name)[1] });
    const cardOf = () => state.card || g.Calc.cardDefault(state.board);
    const optionOf = (entity, field, v) => g.UI.optionLabel(g.SCHEMA.E[entity].fields.find(f => f.n === field), v);
    let i = Math.min(Math.max(0, state.step || 0), steps.length - 1);
    if (!inside && i > steps.indexOf('admin') && !state.admin.password) i = steps.indexOf('admin');
    let view = null, okBtn = null;

    /* the password is never written to storage */
    const keep = () => DB.setMeta(KEY, Object.assign({}, state, { step: i, admin: Object.assign({}, state.admin, { password: '' }) }));
    const changed = () => { if (okBtn && view) okBtn.disabled = view.ok ? !view.ok() : false; keep(); };
    const go = n => { i = n; keep(); render(); };

    const VIEWS = {
      lang: () => ({ icon: '🌐', title: t('chooseLanguage'), say: t('wizHello'), body: h('div', { class: 'choices grid' }, g.I18N.LANGS.map(([code, name]) =>
        h('button', { type: 'button', class: 'pickchip big' + (g.I18N.lang === code ? ' on' : ''), 'data-lang': code, onclick: () => { beep('pop'); i = 1; keep(); g.App.setPref('lang', code); } }, name))) }),

      school: () => {
        const name = h('input', { id: 'wizName', type: 'text', placeholder: ' ', maxLength: 60, value: state.name, autocomplete: 'off' });
        name.addEventListener('input', () => { const c = g.UI.clean('text', name.value); if (c !== name.value) name.value = c; state.name = name.value.trim(); changed(); });
        name.addEventListener('keydown', e => { if (e.key === 'Enter' && okBtn && !okBtn.disabled) okBtn.click(); });
        const preview = h('div', { class: 'preview' });
        const pickLogo = btn('📷', t('photoAdd'), () => { beep('click'); g.Photo.menu({ title: t('logo'), value: state.logo, square: true, round: true, onChange: v => { state.logo = v; paint(); changed(); } }); }, 'soft', { id: 'wizLogo' });
        const paint = () => { clear(preview); if (state.logo) preview.append(h('img', { src: state.logo, alt: t('logo') })); pickLogo.lastChild.textContent = t(state.logo ? 'photoChange' : 'photoAdd'); };
        paint();
        return { icon: '🏫', title: t('schoolName'), say: t('wizSchool'), focus: name, ok: () => state.name.length >= 3,
          body: h('div', { class: 'stack' }, h('div', { class: 'fld' }, h('div', { class: 'box' }, name, h('label', { for: 'wizName' }, t('schoolName') + ' *'))),
            h('h3', null, t('logoEmoji')), chips(LOGOS, v => state.emoji === v && !state.logo, v => { state.emoji = v; state.logo = ''; paint(); changed(); }, null, 'huge'),
            h('div', { class: 'actions start' }, pickLogo), preview,
            h('h3', null, t('board')), chips(g.SCHEMA.OPT.board, v => state.board === v, v => { state.board = v; keep(); }, v => optionOf('school', 'board', v), '')) };
      },

      classes: () => {
        const row = () => chips(CLASSES, c => state.classes.includes(c), c => {
          state.classes = state.classes.includes(c) ? state.classes.filter(x => x !== c) : CLASSES.filter(x => x === c || state.classes.includes(x));
          changed();
        }, null, 'huge');
        const holder = h('div', null, row());
        const set = list => { state.classes = list.slice(); clear(holder).append(row()); changed(); };
        return { icon: '🎒', title: t('classes'), say: t('wizClasses'), ok: () => state.classes.length > 0, body: h('div', { class: 'stack' }, holder,
          h('div', { class: 'actions start' }, btn('🌟', t('all'), () => set(CLASSES), 'soft'), btn('🧹', t('none'), () => set([]), 'soft'))) };
      },

      sections: () => ({ icon: '🔤', title: t('sections'), say: t('wizSections'),
        body: chips([1, 2, 3, 4], v => state.sections === v, v => { state.sections = v; changed(); }, v => SECTIONS.slice(0, v).join(' · '), 'huge') }),

      subjects: () => {
        const known = SUBJECTS.map(s => s[1]);
        const holder = h('div');
        const draw = () => {
          const all = SUBJECTS.concat(state.subjects.filter(s => !known.includes(s)).map(s => ['📘', s]));
          clear(holder).append(chips(all, v => state.subjects.includes(v[1]), v => { state.subjects = state.subjects.includes(v[1]) ? state.subjects.filter(x => x !== v[1]) : state.subjects.concat(v[1]); changed(); }, v => v[0] + ' ' + tv(v[1]), 'huge'));
        };
        const own = h('input', { id: 'wizSubject', type: 'text', maxLength: 40, placeholder: t('addOwn'), 'aria-label': t('addOwn') });
        const addOwn = () => {
          const v = g.UI.clean('text', own.value).trim();
          if (!v || state.subjects.some(s => s.toLowerCase() === v.toLowerCase())) return;
          state.subjects = state.subjects.concat(v); own.value = ''; beep('ok'); draw(); changed();
        };
        own.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addOwn(); } });
        draw();
        return { icon: '📚', title: t('subjects'), say: t('wizSubjects'), ok: () => state.subjects.length > 0,
          body: h('div', { class: 'stack' }, holder, h('div', { class: 'sendrow' }, own, ibtn('➕', t('add'), addOwn))) };
      },

      /* which classes study which subject: the usual pattern is ticked already */
      who: () => ({ icon: '🧩', title: t('wizWhoTitle'), say: t('wizWho'), ok: () => state.subjects.every(s => studied(s).length),
        body: h('div', { class: 'rows' }, state.subjects.map(name => h('div', { class: 'row static stackrow', 'data-who': name }, h('strong', null, tv(name)),
          chips(state.classes, c => studied(name).includes(c), c => {
            const list = studied(name);
            state.subjectClasses[name] = list.includes(c) ? list.filter(x => x !== c) : state.classes.filter(x => x === c || list.includes(x));
            changed();
          }, null, 'mini')))) }),

      fees: () => ({ icon: '💰', title: t('monthlyFee'), say: t('wizFees'), body: h('div', { class: 'stack' }, h('div', { class: 'rows' }, state.classes.map(c => {
        if (state.fees[c] === undefined) state.fees[c] = 500 + 100 * CLASSES.indexOf(c);
        const input = h('input', { type: 'text', inputMode: 'numeric', class: 'num', maxLength: 6, value: String(state.fees[c]), 'aria-label': t('class') + ' ' + c, 'data-class': c });
        const set = v => { state.fees[c] = Math.max(0, Math.min(100000, v)); input.value = String(state.fees[c]); keep(); };
        input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, ''); state.fees[c] = Math.min(100000, Number(input.value) || 0); keep(); });
        return h('div', { class: 'row static' }, h('span', { class: 'grow' }, h('strong', null, t('class') + ' ' + c)),
          ibtn('➖', t('less'), () => { beep('click'); set(state.fees[c] - 100); }), h('span', { 'aria-hidden': 'true' }, '₹'), input, ibtn('➕', t('more'), () => { beep('click'); set(state.fees[c] + 100); }));
      })), h('h3', null, t('otherFees')), h('p', { class: 'note' }, t('otherFeesHint')), h('div', { class: 'rows' }, OTHER_FEES.map(([name]) => {
        const o = other(name);
        const input = h('input', { type: 'text', inputMode: 'numeric', class: 'num', maxLength: 6, value: String(o.amount), 'aria-label': tv(name), 'data-fee': name });
        input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, ''); o.amount = input.value === '' ? '' : Math.min(100000, Number(input.value)); keep(); });
        return h('div', { class: 'row static stackrow' }, h('div', { class: 'feeline' }, h('strong', { class: 'grow' }, tv(name)), h('span', { 'aria-hidden': 'true' }, '₹'), input),
          chips(g.SCHEMA.OPT.admFor, v => o.adm === v, v => { o.adm = v; keep(); }, v => optionOf('fee_structure', 'applies_to', v), 'mini'));
      }))) }),

      card: () => {
        const small = state.classes.some(c => g.Calc.hpcStage(c) === 1);
        const row = chips(g.SCHEMA.OPT.cardStyle, v => cardOf() === v, v => { state.card = v; keep(); }, v => optionOf('classes', 'card_style', v), 'huge');
        const toggle = small && h('button', { type: 'button', class: 'pickchip' + (state.holisticSmall ? ' on' : ''), id: 'wizHolistic', 'aria-pressed': String(!!state.holisticSmall), onclick: () => {
          beep('pop'); state.holisticSmall = !state.holisticSmall; toggle.classList.toggle('on', state.holisticSmall); toggle.setAttribute('aria-pressed', String(state.holisticSmall)); keep();
        } }, '🌈 ' + t('wizHolistic'));
        return { icon: '📋', title: t('cardStyle'), say: t('wizCard'), body: h('div', { class: 'stack' }, row, toggle || null) };
      },

      teachers: () => {
        const holder = h('div');
        const draw = () => { clear(holder).append(people(state.teachers, '🧑‍🏫', x => x.mobile, () => { draw(); changed(); relabel(); })); };
        draw();
        return { icon: '🧑‍🏫', title: t('teachers'), say: t('wizTeachers'), optional: () => !state.teachers.length,
          body: h('div', { class: 'stack' }, btn('➕', t('addNew', { what: t('o_teacher') }), () => ask('🧑‍🏫', t('o_teacher'),
            [{ n: 'name', type: 'name', r: 1 }, { n: 'mobile', type: 'mobile', r: 1 }], null, (v, f) => {
              if (state.teachers.some(x => x.mobile === v.mobile)) { f.setError('mobile', t('errUnique')); beep('err'); return false; }
              state.teachers.push(v); beep('ok'); draw(); changed(); relabel();
            }), 'primary big', { id: 'wizTeacher' }), holder) };
      },

      students: () => {
        const holder = h('div');
        const draw = () => { clear(holder).append(people(state.students, '🧒', x => t('class') + ' ' + x.cls + '-' + SECTIONS[0] + ' · ' + x.parent + ' · ' + x.mobile, () => { draw(); changed(); relabel(); })); };
        draw();
        return { icon: '🧒', title: t('students'), say: t('wizStudents'), optional: () => !state.students.length,
          body: h('div', { class: 'stack' }, btn('➕', t('addNew', { what: t('student') }), () => {
            let cls = state.classes[0];
            ask('🧒', t('student'), [{ n: 'name', type: 'name', r: 1, l: 'childName' }, { n: 'parent', type: 'name', r: 1, l: 'parentName' }, { n: 'mobile', type: 'mobile', r: 1 }],
              h('div', null, h('p', null, t('class')), chips(state.classes, v => v === cls, v => { cls = v; }, null, '')), v => {
                state.students.push(Object.assign(v, { cls })); beep('ok'); draw(); changed(); relabel();
              });
          }, 'primary big', { id: 'wizStudent' }), holder) };
      },

      admin: () => {
        const f = form([
          { n: 'name', type: 'name', r: 1 }, { n: 'mobile', type: 'mobile', r: 1 }, { n: 'username', type: 'username', r: 1 },
          { n: 'password', type: 'password', r: 1, strong: 1, suggest: 1 }, { n: 'password2', type: 'password', l: 'confirmPassword', r: 1, same: 'password' }
        ], state.admin, { isNew: true });
        /* coming back to this page keeps what was typed (in memory only) */
        if (state.admin.password) ['password', 'password2'].forEach(n => { const el = f.el.querySelector('[data-field="' + n + '"]'); el.disabled = false; el.value = state.admin.password; });
        f.refresh();
        let good = f.ok;
        f.onchange = ok => { good = ok; const v = f.values(); state.admin = { name: v.name, mobile: v.mobile, username: v.username, password: ok ? v.password : '' }; changed(); };
        f.onenter = () => okBtn && okBtn.click();
        const nameBox = f.el.querySelector('[data-field="name"]'), userBox = f.el.querySelector('[data-field="username"]');
        /* suggest a username from the name, so there is one thing less to think about */
        nameBox.addEventListener('blur', () => setTimeout(() => {
          const base = nameBox.value.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12);
          if (base && !userBox.value) { userBox.value = (base + '1234').slice(0, Math.max(4, base.length)); userBox.dispatchEvent(new Event('input', { bubbles: true })); }
        }, 0));
        return { icon: '👑', title: t('adminAccount'), say: t('wizAdmin'), body: f.el, ok: () => good, focus: f.first() };
      },

      review: () => ({ icon: '🚀', title: t('readyTitle'), say: t('wizReady'), okLabel: t('buildSchool'), okIcon: '🚀', body: h('dl', { class: 'kv' }, [
        ['🏫 ' + t('schoolName'), (state.logo ? '' : state.emoji + ' ') + state.name],
        ['🎒 ' + t('classes'), state.classes.join(', ')],
        ['🔤 ' + t('sections'), SECTIONS.slice(0, state.sections).join(', ')],
        ['🎓 ' + t('board'), optionOf('school', 'board', state.board)],
        ['📚 ' + t('subjects'), state.subjects.map(tv).join(', ')],
        ['💰 ' + t('otherFees'), OTHER_FEES.filter(([n]) => Number(other(n).amount) > 0).map(([n]) => tv(n) + ' ₹' + other(n).amount).join(', ') || '—'],
        ['📋 ' + t('cardStyle'), optionOf('classes', 'card_style', cardOf()) + (state.holisticSmall ? ' · 🌈' : '')],
        ['🧑‍🏫 ' + t('teachers'), String(state.teachers.length)],
        ['🧒 ' + t('students'), String(state.students.length)]
      ].concat(inside ? [] : [['👑 ' + t('username'), state.admin.username]]).map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v)))) })
    };

    function relabel() {
      if (!okBtn || !view) return;
      const skip = view.optional && view.optional();
      okBtn.firstChild.textContent = view.okIcon || (skip ? '⏭️' : '👍');
      okBtn.lastChild.textContent = view.okLabel || (skip ? t('skip') : t('ok'));
    }

    function render() {
      const key = steps[i];
      view = VIEWS[key]();
      okBtn = key === 'lang' ? btn('👍', t('ok'), () => { beep('click'); go(i + 1); }, 'primary big', { id: 'wizOk' })
        : btn(view.okIcon || '👍', view.okLabel || t('ok'), () => {
          if (view.ok && !view.ok()) return beep('err');
          if (key === 'review') return build();
          beep('ok'); go(i + 1);
        }, 'primary big', { id: 'wizOk' });
      okBtn.disabled = view.ok ? !view.ok() : false;
      relabel();
      const bar = h('div', { class: 'prog', role: 'progressbar', 'aria-valuemin': 1, 'aria-valuemax': steps.length, 'aria-valuenow': i + 1 }, h('i'), h('span', { 'aria-hidden': 'true' }, '🐵'));
      const pct = Math.round(i * 100 / (steps.length - 1));
      bar.firstChild.style.width = pct + '%';
      bar.lastChild.style.insetInlineStart = 'calc(' + pct + '% - ' + (pct * 0.3) + 'px)';
      const back = btn('⬅️', t('back'), () => {
        beep('click');
        if (i > 0) return go(i - 1);
        if (inside) g.App.go('home'); else g.App.go('landing');
      }, 'soft big', { id: 'wizBack' });
      clear(root).append(g.App.controls(), h('main', { class: 'auth' }, h('div', { class: 'card wizard' }, bar,
        h('h1', null, icon(view.icon), ' ', view.title), guide(view.say), view.body, h('div', { class: 'actions split' }, back, okBtn))));
      g.scrollTo(0, 0);
      if (view.focus) setTimeout(() => view.focus.focus(), 60);
    }

    async function build() {
      if (!inside && !state.admin.password) return go(steps.indexOf('admin'));
      const wait = modal({ icon: '🏗️', title: t('building'), noX: true, body: h('div', { class: 'building', 'aria-hidden': 'true' }, h('span', null, '🧱'), h('span', null, '🪵'), h('span', null, '🖍️')) });
      try {
        let user = null;
        await DB.batch(async () => {
          await DB.saveSchool({ name: state.name, logo_emoji: state.logo ? '' : state.emoji, logo: state.logo || '', board: state.board });
          await g.Seed.masters();
          const tuition = DB.live('fee_heads').find(x => x.freq === 'monthly');
          const sectionOf = {}, classOf = {};
          for (const name of state.classes) {
            let cls = DB.live('classes').find(c => c.name === name);
            if (!cls) cls = await DB.insert('classes', { name, order_no: CLASSES.indexOf(name) + 1, card_style: state.holisticSmall && g.Calc.hpcStage(name) === 1 ? 'card_holistic' : cardOf() }, q);
            classOf[name] = cls.id;
            for (const letter of SECTIONS.slice(0, state.sections)) {
              const sec = DB.where('sections', { class_id: cls.id, name: letter })[0] || await DB.insert('sections', { class_id: cls.id, name: letter, capacity: 40 }, q);
              if (!sectionOf[name]) sectionOf[name] = sec.id;
            }
            if (tuition && state.fees[name] > 0 && !DB.where('fee_structure', { class_id: cls.id, fee_head_id: tuition.id }).length) await DB.insert('fee_structure', { class_id: cls.id, fee_head_id: tuition.id, amount: state.fees[name] }, q);
            for (const [feeName] of OTHER_FEES) {
              const head = DB.live('fee_heads').find(x => x.name === feeName), o = other(feeName);
              if (head && Number(o.amount) > 0 && !DB.where('fee_structure', { class_id: cls.id, fee_head_id: head.id }).length) await DB.insert('fee_structure', { class_id: cls.id, fee_head_id: head.id, amount: Number(o.amount), applies_to: o.adm }, q);
            }
          }
          /* a subject studied by every class is left without a list */
          for (const name of state.subjects) {
            if (DB.live('subjects').some(s => s.name.toLowerCase() === name.toLowerCase())) continue;
            const list = studied(name);
            await DB.insert('subjects', { name, max_marks: 100, classes: list.length === state.classes.length ? '' : list.map(c => classOf[c]).join(',') }, q);
          }
          const teacherRole = DB.live('designations').find(d => d.name === 'Teacher');
          let emp = DB.all('staff').length;
          for (const x of state.teachers) {
            if (DB.all('staff').some(s => s.mobile === x.mobile)) continue;
            emp += 1;
            await DB.insert('staff', { emp_code: 'E' + String(emp).padStart(3, '0'), name: x.name, mobile: x.mobile, kind: 'teacher', designation_id: teacherRole ? teacherRole.id : '', join_date: U.today() }, q);
          }
          let adm = Math.max(100, ...DB.all('students').map(s => Number(s.adm_no) || 0));
          for (const x of state.students) {
            if (!sectionOf[x.cls]) continue;
            const gd = DB.where('guardians', { mobile: x.mobile })[0] || await DB.insert('guardians', { name: x.parent, relation: 'guardian', mobile: x.mobile }, q);
            adm += 1;
            await DB.insert('students', { name: x.name, section_id: sectionOf[x.cls], guardian_id: gd.id, adm_no: String(adm), roll_no: g.Calc.nextRoll(DB.all('students'), sectionOf[x.cls]), join_date: U.today() }, q);
          }
          if (!inside) user = await Auth.createUser({ username: state.admin.username, name: state.admin.name, mobile: state.admin.mobile, role: 'super_admin', status: 'active' }, state.admin.password);
        });
        DB.setMeta(KEY, {});
        if (!inside) DB.setMeta('locks', {});
        wait.close();
        if (user) Auth.remember(user);
        await celebrate(t('schoolReady'), t('schoolReadyText'), '🏫');
        if (inside) g.App.go('home'); else g.App.enter();
        /* the long lists, if the office has them in a file: the classes are ready for them now */
        setTimeout(nextLists, 400);
      } catch (e) {
        wait.close();
        console.error(e);
        oops(t('oops'), e.code === 'network' ? t('errNetwork') : String(e.message || e));
      }
    }

    render();
  }

  function nextLists() {
    const upload = (entity, id, icon) => btn(icon, t(g.SCHEMA.E[entity].label), () => { m.close(); g.Bulk.open(entity, () => g.App.route(true)); }, 'soft big', { id });
    const m = modal({ icon: '📥', title: t('nextLists'), body: h('div', { class: 'stack' }, h('p', null, t('nextListsText')), upload('students', 'nextStudents', '🧒'), upload('staff', 'nextStaff', '🧑‍🏫')),
      actions: [{ icon: '👍', label: t('later'), id: 'nextLater' }] });
  }

  g.Setup = { open };
  g.Modules.wizard = root => open(root, { inside: true });
})(window);
