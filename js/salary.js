/* salary.js - paying the staff month by month: pay made of its parts, PF and ESI, payslips,
   cancelling a wrong payment and the month's PF and ESI list. */
(function (g) {
  'use strict';
  const { h, btn, clear, beep, modal, tell, confirm, toast, saved, form, avatar, icon, celebrate } = g.UI;
  const { t, money } = g.I18N;
  const S = g.SCHEMA, DB = g.DB, U = g.U, Auth = g.Auth, C = g.Calc;
  const Sc = () => g.Screens;

  const num = v => Number(v) || 0;
  const field = n => S.E.salaries.fields.find(f => f.n === n);
  const PARTS = ['basic', 'da', 'hra', 'allowance'], CUTS = ['lop', 'pf', 'esi', 'ptax', 'tds', 'advance'];
  const NOT_PAID_YET = ['absent', 'half', 'gross', 'pfWage'];
  const live = r => !r.cancelled && r.active !== false;
  const paidFor = (staffId, month) => DB.where('salaries', { staff_id: staffId, month }).find(live) || null;
  const monthDays = (staffId, month) => DB.where('staff_attendance', { staff_id: staffId }).filter(r => String(r.date).startsWith(month));

  /* what this person would be paid for a month; tax and professional tax are typed by hand, so last time's are kept */
  function suggest(s, month) {
    const x = C.salary({ staff: s, school: DB.school(), days: monthDays(s.id, month), month });
    const last = DB.where('salaries', { staff_id: s.id }).filter(live).sort((a, b) => b.month.localeCompare(a.month))[0];
    if (last) { x.ptax = num(last.ptax); x.tds = num(last.tds); }
    x.deduction = CUTS.reduce((n, k) => n + num(x[k]), 0);
    x.net = Math.max(0, x.gross - x.deduction);
    return Object.assign({ staff_id: s.id, month, paid_date: U.today(), mode: 'bank' }, x);
  }
  const record = x => { const r = Object.assign({}, x); NOT_PAID_YET.forEach(k => delete r[k]); return r; };

  function page(root) {
    const may = S.can(Auth.user.role, 'salaries', 'c') && !DB.pastYear();
    if (!may) return ownSlips(root);
    const now = new Date();
    const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); return d.getFullYear() + '-' + U.pad(d.getMonth() + 1); });
    let month = months[1];
    const box = h('div', { class: 'stack' });
    function draw() {
      const staff = DB.live('staff').slice().sort((a, b) => a.name.localeCompare(b.name));
      const paid = DB.where('salaries', { month }).filter(live);
      const total = paid.reduce((n, r) => n + num(r.net), 0);
      const rows = staff.map(s => {
        const done = paidFor(s.id, month);
        const x = done || suggest(s, month);
        const info = [t('net') + ' ' + money(x.net), x.deduction ? t('deduction') + ' ' + money(x.deduction) : '', !done && x.absent ? '🔴 ' + t('o_A') + ' ' + x.absent : '', !done && x.half ? '🌓 ' + t('o_H') + ' ' + x.half : ''].filter(Boolean).join(' · ');
        return h('div', { class: 'row static payrow', 'data-id': s.id }, avatar(s, '🧑‍🏫'),
          h('span', { class: 'grow' }, h('strong', null, s.name), h('small', null, info)),
          h('div', { class: 'acts' }, done
            ? [h('span', { class: 'chip ok' }, '✅ ' + t('paid')), btn('🧾', t('slip'), () => g.Print.salarySlip(done), 'soft', { 'data-slip': s.id }),
              btn('❌', t('cancel'), () => cancel(done, draw), 'soft', { 'data-cancel': s.id })]
            : num(s.salary) ? btn('💵', t('payNow'), () => payOne(s, month, draw), 'primary', { 'data-pay': s.id })
              : btn('✏️', t('setPay'), () => Sc().edit('staff', s, draw), 'soft')));
      });
      const cancelled = DB.where('salaries', { month }).filter(r => r.cancelled);
      clear(box).append(...[
        h('p', { class: 'count' }, t('paidCount', { n: paid.length, total: staff.length }) + ' · ' + money(total)),
        h('div', { class: 'rows' }, rows.length ? rows : Sc().empty(t('empty'))),
        cancelled.length ? h('details', { class: 'panel' }, h('summary', null, '❌ ' + t('cancelled') + ' (' + cancelled.length + ')'),
          h('div', { class: 'rows' }, cancelled.map(r => h('div', { class: 'row static' }, h('span', { class: 'grow' }, h('strong', null, (DB.get('staff', r.staff_id) || {}).name || '—'), h('small', null, money(r.net) + ' · ' + (r.cancel_reason || ''))))))) : null].filter(Boolean));
    }
    async function payAll() {
      if (DB.remote) await DB.remote.reloadTable('salaries');
      const due = DB.live('staff').filter(s => num(s.salary) && !paidFor(s.id, month));
      if (!due.length) return tell('👍', t('allPaid'));
      const rows = due.map(s => suggest(s, month));
      const total = rows.reduce((n, x) => n + x.net, 0);
      const ref = h('input', { type: 'text', id: 'batchRef', maxLength: 40, placeholder: t('txnId'), 'aria-label': t('txnId') });
      modal({ icon: '💵', title: t('payAllAsk', { n: due.length }), body: h('div', { class: 'stack' }, h('p', { class: 'sum-big center' }, money(total)), h('label', { class: 'pick' }, h('span', null, t('txnId')), ref)), actions: [
        { icon: '↩️', label: t('cancel') },
        { icon: '✅', label: t('payNow'), kind: 'primary', id: 'payAllGo', run: async () => {
          await DB.batch(async () => {
            for (const x of rows) if (!paidFor(x.staff_id, month)) await DB.insert('salaries', Object.assign(record(x), ref.value.trim() ? { txn_id: ref.value.trim() } : {}), { quiet: true });
          });
          DB.log('payroll', 'salaries', month);
          celebrate(t('saved'), money(total), '💵');
          draw();
        } }] });
    }
    draw();
    Sc().shell(root, { title: t('salaries'), icon: '💵', body: h('div', { class: 'stack' },
      h('div', { class: 'tools' }, g.Modules.picker('payMonth', t('month'), months.map(m => [m, g.I18N.monthName(m)]), month, v => { month = v; draw(); }), btn('💵', t('payAll'), payAll, 'primary', { id: 'payAll' })),
      h('div', { class: 'actions start' }, btn('📑', t('pfReport'), () => report(month), 'soft', { id: 'pfReport' }), btn('⚙️', t('payRules'), () => rules(draw), 'soft', { id: 'payRules' })),
      box) });
  }

  function payOne(s, month, done) {
    const x = suggest(s, month);
    const names = PARTS.concat(CUTS, ['deduction', 'net', 'er_pf', 'er_esi', 'er_other', 'paid_date', 'mode', 'txn_id']);
    const fields = names.map(n => {
      const f = field(n);
      if (n === 'txn_id') return Object.assign({}, f, { showIf: ['mode', ['upi', 'bank', 'cheque']] });
      return f;
    });
    const f = form(fields, x, { isNew: false });
    const input = n => f.el.querySelector('[data-field="' + n + '"]');
    for (const n of ['deduction', 'net', 'er_pf', 'er_esi', 'er_other']) if (input(n)) input(n).readOnly = true;
    const recompute = () => {
      const v = f.values();
      const cut = CUTS.reduce((n, k) => n + num(v[k]), 0);
      input('deduction').value = String(cut);
      input('net').value = String(Math.max(0, PARTS.reduce((n, k) => n + num(v[k]), 0) - cut));
    };
    f.el.addEventListener('input', e => { if (['deduction', 'net'].includes(e.target.dataset.field)) return; recompute(); f.refresh(); });
    const m = modal({ icon: '💵', title: s.name + ' · ' + g.I18N.monthName(month), wide: true, body: h('div', { class: 'stack' },
      x.absent || x.half ? h('p', { class: 'note' }, [x.absent ? '🔴 ' + t('o_A') + ' ' + x.absent : '', x.half ? '🌓 ' + t('o_H') + ' ' + x.half : ''].filter(Boolean).join(' · ')) : null,
      f.el, h('p', { class: 'small' }, t('caNote'))), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '✅', label: t('payNow'), kind: 'primary', id: 'payBtn', run: async () => {
        if (!f.ok) { beep('err'); return false; }
        if (DB.remote) await DB.remote.reloadTable('salaries');
        if (paidFor(s.id, month)) { toast(t('allPaid'), 'ℹ️'); done(); return; }
        const rec = await DB.insert('salaries', Object.assign({ staff_id: s.id, month }, f.values()));
        beep('win'); toast(t('saved'), '💵'); done();
        g.Print.salarySlip(rec);
      } }] });
    const ok = m.box.querySelector('#payBtn');
    f.onchange = v => { ok.disabled = !v; };
    ok.disabled = !f.ok;
  }

  function cancel(rec, done) {
    const f = form([{ n: 'cancel_reason', type: 'text', l: 'cancelReason', r: 1, max: 80 }], {}, { isNew: true });
    const m = modal({ icon: '❌', title: t('cancelSalary'), body: h('div', null, h('p', null, t('cancelSalaryText')), f.el), actions: [
      { icon: '↩️', label: t('close') },
      { icon: '❌', label: t('cancelSalary'), kind: 'danger', id: 'cancelPayGo', run: async () => {
        f.refresh();
        if (!f.ok) { beep('err'); return false; }
        await DB.update('salaries', rec.id, { cancelled: true, cancel_reason: f.values().cancel_reason });
        beep('del'); toast(t('cancelled'), '❌'); done();
      } }] });
    const ok = m.box.querySelector('#cancelPayGo');
    f.onchange = v => { ok.disabled = !v; };
    ok.disabled = !f.ok;
  }

  /* the month's PF and ESI, person by person, to print or to send */
  function report(month) {
    const rows = DB.where('salaries', { month }).filter(live).map(r => ({ r, s: DB.get('staff', r.staff_id) || {} }))
      .filter(x => num(x.r.pf) || num(x.r.esi) || num(x.r.er_pf) || num(x.r.er_esi)).sort((a, b) => a.s.name.localeCompare(b.s.name));
    if (!rows.length) return tell('ℹ️', t('empty'));
    const sum = k => rows.reduce((n, x) => n + num(x.r[k]), 0);
    const head = [t('name'), t('uan'), t('pf'), t('erPf'), t('erOther'), t('esicNo'), t('esi'), t('erEsi')];
    const body = rows.map(x => [x.s.name, g.UI.mask(x.s.uan || ''), money(x.r.pf), money(x.r.er_pf), money(x.r.er_other), g.UI.mask(x.s.esic_no || ''), money(x.r.esi), money(x.r.er_esi)])
      .concat([[h('b', null, t('total')), '', money(sum('pf')), money(sum('er_pf')), money(sum('er_other')), '', money(sum('esi')), money(sum('er_esi'))]]);
    g.Print.sheet(t('pfReport') + ' · ' + g.I18N.monthName(month), [g.Print.table(head, body), h('p', null, t('caNote'))]);
  }

  /* the rates of PF and ESI, changed only when the law does */
  function rules(done) {
    const school = DB.school();
    const names = { pf_rate: 'pfRate', pf_er_rate: 'pfErRate', pf_admin_rate: 'erOther', pf_limit: 'pfLimit', esi_rate: 'esiRate', esi_er_rate: 'esiErRate', esi_limit: 'esiLimit' };
    const fields = Object.entries(names).map(([n, l]) => Object.assign({}, S.E.school.fields.find(f => f.n === n), { hidden: false, l }));
    const start = Object.assign({}, school);
    for (const f of fields) if (start[f.n] === undefined || start[f.n] === null || start[f.n] === '') start[f.n] = f.d;
    const f = form(fields, start, { isNew: false });
    const m = modal({ icon: '⚙️', title: t('payRules'), body: h('div', { class: 'stack' }, f.el, h('p', { class: 'note' }, t('caNote'))), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '💾', label: t('save'), kind: 'primary', id: 'rulesSave', run: async () => {
        if (!f.ok) { beep('err'); return false; }
        await DB.saveSchool(f.values());
        saved(); done();
      } }] });
    const ok = m.box.querySelector('#rulesSave');
    f.onchange = v => { ok.disabled = !v; };
    ok.disabled = !f.ok;
  }

  /* a teacher or driver sees only their own slips; in an old year the admin looks back at everyone's */
  function ownSlips(root) {
    const past = DB.pastYear(), all = !!past && (Auth.user.role === 'admin' || Auth.user.role === 'super_admin');
    const list = (all ? DB.all('salaries') : DB.where('salaries', { staff_id: Auth.user.staff_id })).filter(r => !past || Sc().inYear('salaries', r, past))
      .sort((a, b) => b.month.localeCompare(a.month));
    const who = r => (DB.get('staff', r.staff_id) || {}).name || '—';
    Sc().shell(root, { title: t('salaries'), icon: '💵', body: list.length ? Sc().paged(list, r => h('button', { type: 'button', class: 'row' + (r.cancelled ? ' dim' : ''), onclick: () => g.Print.salarySlip(r) },
      h('span', { class: 'avatar', 'aria-hidden': 'true' }, r.cancelled ? '❌' : '💵'), h('span', { class: 'grow' }, h('strong', null, all ? who(r) : g.I18N.monthName(r.month)), h('small', null, all ? g.I18N.monthName(r.month) : g.I18N.date(r.paid_date))), h('span', { class: 'chip ' + (r.cancelled ? 'off' : 'ok') }, money(r.net))), 60) : Sc().empty(t('empty')) });
  }

  g.Salary = { page, suggest, report, rules };
})(window);
