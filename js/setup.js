/* setup.js - builds a whole school by asking one easy question at a time. */
(function (g) {
  'use strict';
  const { h, btn, ibtn, clear, beep, modal, celebrate, oops, guide, form, shrink, icon } = g.UI;
  const { t, tv } = g.I18N;
  const DB = g.DB, U = g.U, Auth = g.Auth;
  const q = { quiet: true };

  const CLASSES = ['Nursery', 'LKG', 'UKG', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
  const SECTIONS = ['A', 'B', 'C', 'D'];
  const SUBJECTS = [['🔤', 'English'], ['🪔', 'Hindi'], ['➗', 'Mathematics'], ['🌿', 'EVS'], ['🔬', 'Science'], ['🌍', 'Social Science'], ['💻', 'Computer'], ['🎨', 'Art'], ['🧠', 'General Knowledge'], ['⚽', 'Sports']];
  const LOGOS = ['🌅', '📚', '🦉', '⭐', '🌳', '🏫', '🪔', '🚀'];

  const blank = () => ({ step: 0, name: '', emoji: '🌅', logo: '', classes: ['1', '2', '3', '4', '5'], sections: 1, subjects: ['English', 'Hindi', 'Mathematics', 'EVS'],
    fees: {}, teachers: [], students: [], admin: { name: '', mobile: '', username: '', password: '' } });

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
    if (here && !state.name) Object.assign(state, { name: here.name, emoji: here.logo_emoji || state.emoji, logo: here.logo || '' });
    const steps = (inside ? [] : ['lang']).concat(['school', 'classes', 'sections', 'subjects', 'fees', 'teachers', 'students'], inside ? [] : ['admin'], ['review']);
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
        const paint = () => { clear(preview); if (state.logo) preview.append(h('img', { src: state.logo, alt: t('logo') }), ibtn('🗑️', t('remove'), () => { state.logo = ''; paint(); changed(); })); };
        const file = h('input', { id: 'wizLogo', type: 'file', accept: 'image/png,image/jpeg,image/webp', class: 'hide' });
        file.addEventListener('change', async () => { if (!file.files[0]) return; try { state.logo = await shrink(file.files[0], 300); beep('ok'); } catch (e) { oops(t('oops'), t('errImage')); } paint(); changed(); });
        paint();
        return { icon: '🏫', title: t('schoolName'), say: t('wizSchool'), focus: name, ok: () => state.name.length >= 3,
          body: h('div', { class: 'stack' }, h('div', { class: 'fld' }, h('div', { class: 'box' }, name, h('label', { for: 'wizName' }, t('schoolName') + ' *'))),
            h('h3', null, t('logoEmoji')), chips(LOGOS, v => state.emoji === v && !state.logo, v => { state.emoji = v; state.logo = ''; paint(); changed(); }, null, 'huge'),
            h('div', { class: 'actions start' }, h('label', { class: 'btn soft up', for: 'wizLogo' }, icon('📤'), h('span', null, t('upload'))), file), preview) };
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

      fees: () => ({ icon: '💰', title: t('monthlyFee'), say: t('wizFees'), body: h('div', { class: 'rows' }, state.classes.map(c => {
        if (state.fees[c] === undefined) state.fees[c] = 500 + 100 * CLASSES.indexOf(c);
        const input = h('input', { type: 'text', inputMode: 'numeric', class: 'num', maxLength: 6, value: String(state.fees[c]), 'aria-label': t('class') + ' ' + c, 'data-class': c });
        const set = v => { state.fees[c] = Math.max(0, Math.min(100000, v)); input.value = String(state.fees[c]); keep(); };
        input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, ''); state.fees[c] = Math.min(100000, Number(input.value) || 0); keep(); });
        return h('div', { class: 'row static' }, h('span', { class: 'grow' }, h('strong', null, t('class') + ' ' + c)),
          ibtn('➖', t('less'), () => { beep('click'); set(state.fees[c] - 100); }), h('span', { 'aria-hidden': 'true' }, '₹'), input, ibtn('➕', t('more'), () => { beep('click'); set(state.fees[c] + 100); }));
      })) }),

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
        ['📚 ' + t('subjects'), state.subjects.map(tv).join(', ')],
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
          await DB.saveSchool({ name: state.name, logo_emoji: state.logo ? '' : state.emoji, logo: state.logo || '' });
          await g.Seed.masters();
          for (const name of state.subjects) if (!DB.live('subjects').some(s => s.name.toLowerCase() === name.toLowerCase())) await DB.insert('subjects', { name, max_marks: 100 }, q);
          const tuition = DB.live('fee_heads').find(x => x.freq === 'monthly');
          const sectionOf = {};
          for (const name of state.classes) {
            const cls = DB.live('classes').find(c => c.name === name) || await DB.insert('classes', { name, order_no: CLASSES.indexOf(name) + 1 }, q);
            for (const letter of SECTIONS.slice(0, state.sections)) {
              const sec = DB.where('sections', { class_id: cls.id, name: letter })[0] || await DB.insert('sections', { class_id: cls.id, name: letter, capacity: 40 }, q);
              if (!sectionOf[name]) sectionOf[name] = sec.id;
            }
            if (tuition && state.fees[name] > 0 && !DB.where('fee_structure', { class_id: cls.id, fee_head_id: tuition.id }).length) await DB.insert('fee_structure', { class_id: cls.id, fee_head_id: tuition.id, amount: state.fees[name] }, q);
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
            await DB.insert('students', { name: x.name, section_id: sectionOf[x.cls], guardian_id: gd.id, adm_no: String(adm), roll_no: DB.where('students', { section_id: sectionOf[x.cls] }).length + 1, join_date: U.today() }, q);
          }
          if (!inside) user = await Auth.createUser({ username: state.admin.username, name: state.admin.name, mobile: state.admin.mobile, role: 'super_admin', status: 'active' }, state.admin.password);
        });
        DB.setMeta(KEY, {});
        if (!inside) DB.setMeta('locks', {});
        wait.close();
        if (user) Auth.remember(user);
        await celebrate(t('schoolReady'), t('schoolReadyText'), '🏫');
        if (inside) g.App.go('home'); else g.App.enter();
      } catch (e) {
        wait.close();
        console.error(e);
        oops(t('oops'), e.code === 'network' ? t('errNetwork') : String(e.message || e));
      }
    }

    render();
  }

  g.Setup = { open };
  g.Modules.wizard = root => open(root, { inside: true });
})(window);
