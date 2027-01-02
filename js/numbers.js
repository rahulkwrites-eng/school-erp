/* numbers.js - admission, roll and board numbers of one class, filled in together, so that two children
   can change places. The app gives a new child their numbers; only an admin or the class teacher changes them. */
(function (g) {
  const { h, btn, clear, modal, confirm, toast, beep, oops, icon, title, avatar } = g.UI;
  const { t } = g.I18N;
  const S = g.SCHEMA, DB = g.DB, C = g.Calc, Auth = g.Auth;

  const isBoss = () => ['admin', 'super_admin'].includes(Auth.user.role);
  /* the sections this person may number: an admin every one with children, a teacher their own class */
  function sections() {
    const busy = new Set(DB.live('students').map(s => s.section_id));
    const all = g.Screens.sortRows('sections', DB.all('sections').filter(s => busy.has(s.id)));
    if (isBoss()) return all;
    return Auth.user.role === 'teacher' && Auth.user.staff_id ? all.filter(s => s.teacher_id === Auth.user.staff_id) : [];
  }
  const mayOpen = sectionId => !DB.pastYear() && sections().some(s => !sectionId || s.id === sectionId);

  const classOf = sectionId => (DB.get('classes', (DB.get('sections', sectionId) || {}).class_id) || {}).name || '';
  const byRoll = (a, b) => (Number(a.roll_no) || 1e6) - (Number(b.roll_no) || 1e6) || a.name.localeCompare(b.name);
  const byName = (a, b) => a.name.localeCompare(b.name) || String(a.adm_no).localeCompare(String(b.adm_no), undefined, { numeric: true });

  /* what a box holds, and what is wrong with it on its own */
  const BOXES = {
    roll_no: { l: 'rollNo', max: 3, mode: 'numeric', clean: v => v.replace(/\D/g, ''), bad: v => v !== '' && !(Number(v) >= 1) },
    adm_no: { l: 'admNo', max: 12, clean: v => v.replace(/[^A-Za-z0-9 ./_+-]/g, ''), bad: v => !new RegExp(S.PATTERN.code).test(v), need: true },
    board_reg_no: { l: 'boardRegNo', max: 20, clean: v => v.replace(/[^A-Za-z0-9 ./_+-]/g, ''), bad: v => v !== '' && !new RegExp(S.PATTERN.code).test(v) },
    board_roll_no: { l: 'boardRollNo', max: 20, clean: v => v.replace(/[^A-Za-z0-9 ./_+-]/g, ''), bad: v => v !== '' && !new RegExp(S.PATTERN.code).test(v) }
  };
  const norm = v => String(v ?? '').trim().toLowerCase();

  function open(after, sectionId) {
    const list = sections();
    if (!list.length) return oops(t('oops'), t('errNoAccess'));
    let current = list.some(s => s.id === sectionId) ? sectionId : list[0].id;
    let kids = [], rows = new Map(); /* child id -> { child, inputs: {box: input}, err, el } */
    /* typed numbers are not thrown away without asking */
    const drop = async () => !changed().length || confirm(t('numbersDrop'), t('numbersDropText'), { icon: '✋', yes: t('discardYes'), no: t('cancel'), danger: true });
    const pick = h('select', { id: 'numClass', onchange: async () => {
      if (!(await drop())) { pick.value = current; return; }
      current = pick.value;
      draw();
    } }, list.map(s => h('option', { value: s.id }, title('sections', s))));
    pick.value = current;
    const box = h('div', { class: 'numlist' });
    const status = h('p', { class: 'count', role: 'status' });

    /* which boxes this class has */
    function cols() {
      const board = C.boardNumbers(classOf(current));
      return ['roll_no', 'adm_no']
        .concat(board.reg || kids.some(s => s.board_reg_no) ? ['board_reg_no'] : [])
        .concat(board.roll || kids.some(s => s.board_roll_no) ? ['board_roll_no'] : []);
    }
    function draw() {
      kids = DB.live('students').filter(s => s.section_id === current).sort(byRoll);
      rows = new Map();
      const names = cols();
      clear(box);
      for (const child of kids) {
        const inputs = {};
        const err = h('small', { class: 'err', 'aria-live': 'polite' });
        const fields = names.map(n => {
          const def = BOXES[n], id = 'num_' + n + '_' + child.id;
          const input = h('input', { id, type: 'text', inputMode: def.mode || 'text', maxLength: def.max, autocomplete: 'off', 'data-num': n,
            value: String(child[n] ?? ''), oninput: () => {
              const v = def.clean(input.value);
              if (v !== input.value) input.value = v;
              check();
            } });
          inputs[n] = input;
          return h('label', { class: 'numbox', for: id }, h('span', null, g.UI.fieldLabel({ n, l: def.l })), input);
        });
        const el = h('div', { class: 'numrow', 'data-id': child.id },
          h('div', { class: 'numname' }, child.photo ? avatar(child) : h('span', { class: 'avatar', 'aria-hidden': 'true' }, '🧒'), h('strong', null, child.name)),
          h('div', { class: 'numboxes' }, fields), err);
        rows.set(child.id, { child, inputs, err, el });
        box.append(el);
      }
      check();
    }

    const value = (row, n) => String(row.inputs[n].value).trim();
    /* the children whose boxes differ from what is on record: {id, and only the changed numbers} */
    function changed() {
      const out = [];
      for (const row of rows.values()) {
        const patch = {};
        for (const [n, input] of Object.entries(row.inputs)) {
          const v = String(input.value).trim(), had = String(row.child[n] ?? '');
          if (v === had) continue;
          patch[n] = n === 'roll_no' ? (v === '' ? null : Number(v)) : v === '' ? null : v;
        }
        if (Object.keys(patch).length) out.push(Object.assign({ id: row.child.id }, patch));
      }
      return out;
    }

    /* every number as it would be after Save, to see which are used twice */
    function problems() {
      const found = new Map(); /* child id -> [box, message] */
      const say = (id, n, message) => { if (!found.has(id)) found.set(id, []); found.get(id).push([n, message]); };
      for (const row of rows.values()) {
        for (const n of Object.keys(row.inputs)) {
          const v = value(row, n);
          if (BOXES[n].need && !v) say(row.child.id, n, t('errRequired'));
          else if (BOXES[n].bad(v)) say(row.child.id, n, t('errInvalid'));
        }
      }
      /* roll numbers within the class; admission and registration numbers across the school; a board roll
         number among the children on the rolls */
      for (const n of ['roll_no', 'adm_no', 'board_reg_no', 'board_roll_no']) {
        const others = n === 'roll_no' ? [] : DB.all('students').filter(s => !rows.has(s.id) && (n !== 'board_roll_no' || s.active !== false));
        const used = new Map(others.filter(s => norm(s[n])).map(s => [norm(s[n]), s]));
        const mine = new Map();
        for (const row of rows.values()) {
          if (!row.inputs[n]) continue;
          const v = norm(value(row, n));
          if (!v) continue;
          const key = n === 'roll_no' ? String(Number(v)) : v;
          const twin = mine.get(key);
          if (twin) {
            say(row.child.id, n, t('numberTwice', { what: g.UI.fieldLabel({ n, l: BOXES[n].l }), name: twin.child.name }));
            say(twin.child.id, n, t('numberTwice', { what: g.UI.fieldLabel({ n, l: BOXES[n].l }), name: row.child.name }));
          } else mine.set(key, row);
          if (used.has(key)) say(row.child.id, n, t('numberTwice', { what: g.UI.fieldLabel({ n, l: BOXES[n].l }), name: used.get(key).name }));
        }
      }
      return found;
    }

    function check() {
      const found = problems();
      for (const row of rows.values()) {
        const list = found.get(row.child.id) || [];
        for (const [n, input] of Object.entries(row.inputs)) {
          const bad = list.some(([k]) => k === n);
          input.setAttribute('aria-invalid', String(bad));
          input.classList.toggle('bad', bad);
          input.classList.toggle('new', !bad && String(input.value).trim() !== String(row.child[n] ?? ''));
        }
        row.err.textContent = [...new Set(list.map(([, m]) => m))].join(' · ');
      }
      const count = changed().length;
      status.textContent = found.size ? '⚠️ ' + t('numbersFix', { n: found.size }) : count ? t('numbersChanged', { n: count }) : t('numbersSame');
      status.classList.toggle('warn', !!found.size);
      return found;
    }

    /* roll numbers 1, 2, 3 … in the order of the names */
    function alphabetical() {
      kids.slice().sort(byName).forEach((child, i) => { rows.get(child.id).inputs.roll_no.value = String(i + 1); });
      kids.slice().sort(byName).forEach(child => box.append(rows.get(child.id).el));
      beep('pop');
      check();
    }

    async function save() {
      const found = check();
      if (found.size) {
        beep('err');
        const row = rows.get([...found.keys()][0]);
        row.el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        row.inputs[found.get(row.child.id)[0][0]].focus({ preventScroll: true });
        return false;
      }
      const out = changed();
      if (!out.length) { toast(t('numbersSame'), 'ℹ️'); return false; }
      if (!(await confirm(t('numbersAsk'), t('numbersAskText', { n: out.length, cls: title('sections', DB.get('sections', current)) }), { icon: '🔢', yes: t('save'), no: t('cancel') }))) return false;
      try { await DB.setNumbers(out); }
      catch (e) { await oops(t('oops'), e.code === 'network' ? t('errNetwork') : e.message); return false; }
      beep('win');
      toast(t('saved'), '✅');
      if (after) after();
      return true;
    }

    draw();
    const m = modal({
      title: t('numbersBtn'), icon: '🔢', wide: true, guard: drop,
      body: h('div', { class: 'stack numbers' },
        h('p', { class: 'note' }, t('numbersHint')),
        h('div', { class: 'tools' }, h('label', { class: 'pick grow' }, icon('🏫'), pick),
          btn('🔤', t('numbersByName'), alphabetical, 'soft', { id: 'numByName' })),
        box),
      actions: [{ icon: '💾', label: t('save'), kind: 'primary', id: 'numSave', run: save }]
    });
    m.box.classList.add('numbering');
    /* what is wrong or changed stays in sight next to Save, however long the class is */
    m.box.querySelector('.actions').prepend(status);
    return m;
  }

  g.Numbers = { open, mayOpen, sections };
})(typeof globalThis !== 'undefined' ? globalThis : this);
