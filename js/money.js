/* money.js - the fee counter head by head, payments waiting to be confirmed, the fees of a class,
   concessions, a child's own extra fees and refunds. */
(function (g) {
  'use strict';
  const { h, btn, ibtn, clear, beep, modal, tell, oops, confirm, toast, saved, form, avatar, icon, confetti } = g.UI;
  const { t, tv, money } = g.I18N;
  const S = g.SCHEMA, DB = g.DB, U = g.U, Auth = g.Auth, C = g.Calc;
  const Sc = () => g.Screens, M = () => g.Modules;

  const num = v => Number(v) || 0;
  const round = v => Math.round(v * 100) / 100;
  const role = () => Auth.user.role;
  const isBoss = () => role() === 'admin' || role() === 'super_admin';
  /* who may say that money sent by UPI, bank or cheque has really come */
  const mayConfirm = () => isBoss() || (role() === 'staff' && !!Auth.user.confirm_pay);
  const family = () => role() === 'parent' || role() === 'student';
  const headOf = id => DB.get('fee_heads', id) || {};
  const headName = id => tv(headOf(id).name || '');
  const field = (e, n) => S.E[e].fields.find(f => f.n === n);
  const sectionName = s => M().sectionName(s.section_id);
  const parentOf = s => DB.get('guardians', s.guardian_id) || {};
  const amountBox = (value, attrs) => h('input', Object.assign({ type: 'text', inputMode: 'decimal', class: 'num', maxLength: 9, value: value || value === 0 ? String(value) : '',
    oninput: e => { e.target.value = g.UI.clean('num', e.target.value); } }, attrs || {}));

  /* the transaction number a way of paying needs: UPI 12 digits, cheque 6, a bank reference 6 or more */
  const TXN = { upi: /^\d{12}$/, cheque: /^\d{6}$/, bank: /^[A-Za-z0-9/-]{6,30}$/ };
  const txnLabel = mode => t(mode === 'upi' ? 'utrNo' : mode === 'cheque' ? 'chequeNo' : 'bankRef');

  /* ---------- what is still owed, head by head ---------- */
  function owing(l) {
    const by = new Map();
    for (const x of l.lines) {
      if (x.kind === 'refund' || x.kind === 'other' || !(x.balance > 0)) continue;
      const key = x.kind === 'fee' ? x.headId : x.kind;
      const old = by.get(key) || { key, kind: x.kind, label: x.kind === 'bus' ? t('busFee') : x.kind === 'late' ? t('lateFee') : x.kind === 'lib' ? t('libraryFine') : tv(x.head), balance: 0 };
      old.balance += x.balance;
      by.set(key, old);
    }
    const out = [...by.values()].map(x => Object.assign(x, { balance: round(x.balance) }));
    if (l.previous > 0) out.unshift({ key: 'prev', kind: 'prev', label: t('previousDue'), balance: l.previous });
    return out;
  }

  /* ---------- the fee counter ---------- */
  function collect(s, after) {
    const l = g.Fees.ledger(s);
    const rows = owing(l).map(x => ({ x }));
    const others = [];
    const total = h('p', { class: 'sum-big center', 'aria-live': 'polite' });
    let ok = null;

    const feeList = h('div', { class: 'picks' }, rows.map(r => {
      r.tick = h('input', { type: 'checkbox', value: r.x.key, onchange: () => { r.amt.disabled = !r.tick.checked; if (r.tick.checked && !r.amt.value) r.amt.value = String(r.x.balance); update(); } });
      r.amt = amountBox(r.x.balance, { 'data-key': r.x.key, disabled: true, 'aria-label': r.x.label });
      r.amt.addEventListener('input', () => update());
      return h('div', { class: 'pickfee' }, h('label', null, r.tick, h('span', { class: 'grow' }, h('strong', null, r.x.label), h('small', null, t('balance') + ': ' + money(r.x.balance)))), r.amt);
    }));
    const allBtn = rows.length ? btn('☑️', t('selectAll'), () => {
      const on = !rows.every(r => r.tick.checked);
      rows.forEach(r => { r.tick.checked = on; r.amt.disabled = !on; if (on && !r.amt.value) r.amt.value = String(r.x.balance); });
      update();
    }, 'soft', { id: 'pickAll' }) : null;

    const otherList = h('div', { class: 'picks' });
    const addOther = () => {
      const o = { name: h('input', { type: 'text', maxLength: 40, placeholder: t('feeName'), 'aria-label': t('feeName'), oninput: () => update() }),
        amt: amountBox('', { placeholder: '₹', 'aria-label': t('amount') }) };
      o.amt.addEventListener('input', () => update());
      o.row = h('div', { class: 'pickfee other' }, o.name, o.amt, ibtn('✖️', t('delete'), () => { others.splice(others.indexOf(o), 1); o.row.remove(); update(); }));
      others.push(o);
      otherList.append(o.row);
      o.name.focus();
    };
    const advance = amountBox('', { id: 'advanceAmt', 'aria-label': t('advancePay') });
    advance.addEventListener('input', () => update());

    const pf = n => Object.assign({}, field('payments', n), n === 'txn_id' || n === 'bank' || n === 'ref_date'
      ? { r: 1, showIf: ['mode', n === 'txn_id' ? ['upi', 'bank', 'cheque'] : ['cheque']] } : {});
    const f = form(['mode', 'txn_id', 'bank', 'ref_date', 'date', 'for_month', 'note'].map(pf),
      { mode: 'cash', date: U.today(), for_month: U.today().slice(0, 7) }, { isNew: false });
    const txnName = f.el.querySelector('[data-field="txn_id"]');
    const relabel = () => {
      const label = txnName && txnName.closest('.fld') && txnName.closest('.fld').querySelector('label');
      if (label && label.firstChild) label.firstChild.textContent = txnLabel(f.values().mode);
    };

    const sum = () => round(rows.filter(r => r.tick.checked).reduce((n, r) => n + num(r.amt.value), 0) + others.reduce((n, o) => n + num(o.amt.value), 0) + num(advance.value));
    function update() {
      const v = sum();
      total.textContent = t('total') + ': ' + money(v);
      if (ok) { ok.disabled = !(v > 0) || !f.ok; ok.lastChild.textContent = v > 0 ? t('receiveAmount', { amount: money(v) }) : t('receive'); }
    }
    f.onchange = () => { relabel(); update(); };

    const pendingNote = l.pending ? h('p', { class: 'note warn' }, '⏳ ' + t('pendingAmount', { amount: money(l.pending) })) : null;
    const key = U.uid(); /* one form, one receipt: a second tap cannot make a second one */
    const m = modal({ icon: '💰', title: t('collectFee') + ' · ' + s.name, wide: true, body: h('div', { class: 'stack collect' },
      h('p', { class: 'center' }, t('balance') + ': ' + money(l.balance)), pendingNote,
      rows.length ? feeList : h('p', { class: 'note' }, '🎉 ' + t('nothingDue')),
      h('div', { class: 'actions start' }, allBtn, btn('➕', t('otherFee'), addOther, 'soft', { id: 'addOther' })),
      otherList,
      h('label', { class: 'pickfee' }, h('span', { class: 'grow' }, t('advancePay')), advance),
      total, f.el), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '✅', label: t('receive'), kind: 'primary', id: 'receiveBtn', run: async () => {
        f.refresh();
        const v = f.values();
        if (!f.ok) { beep('err'); return false; }
        const picked = rows.filter(r => r.tick.checked);
        for (const r of picked) if (!(num(r.amt.value) > 0) || num(r.amt.value) > r.x.balance + 0.005) { await oops(t('oops'), t('errRange', { min: 1, max: r.x.balance })); r.amt.focus(); return false; }
        for (const o of others) if (o.name.value.trim().length < 2 || !(num(o.amt.value) > 0)) { await oops(t('oops'), t('otherNeedsName')); o.name.focus(); return false; }
        const amount = sum();
        if (!(amount > 0)) return false;
        if (!v.for_month) { f.setError('for_month', t('errRequired')); beep('err'); return false; }
        if (v.mode !== 'cash') {
          if (!TXN[v.mode].test(String(v.txn_id || '').trim())) { f.setError('txn_id', t(v.mode === 'upi' ? 'errUtr' : 'errInvalid')); beep('err'); return false; }
        }
        const extra = num(advance.value);
        if (extra > 0 && !(await confirm(t('moreThanDue', { amount: money(extra) }), t('moreThanDueText'), { icon: '⚠️', yes: t('takeAdvance') }))) return false;
        const items = { h: {}, o: others.map(o => [o.name.value.trim(), num(o.amt.value)]), g: {} };
        for (const r of picked) {
          if (r.x.kind === 'fee') { items.h[r.x.key] = num(r.amt.value); const gst = num(headOf(r.x.key).gst_pct); if (gst) items.g[r.x.key] = gst; }
          else if (r.x.kind === 'bus') items.t = num(r.amt.value);
          else if (r.x.kind === 'late') items.l = num(r.amt.value);
          else if (r.x.kind === 'lib') items.b = num(r.amt.value);
        }
        const ids = Object.keys(items.h);
        const pending = v.mode !== 'cash' && !mayConfirm();
        const row = Object.assign({ id: key, student_id: s.id, amount, cancelled: false, items, status: pending ? 'pending' : 'confirmed', decided_by: pending ? '' : Auth.user.name,
          fee_head_id: ids.length === 1 && !items.o.length && !items.t && !items.l && !items.b && !num(advance.value) ? ids[0] : null }, v);
        if (v.mode === 'cash') Object.assign(row, { txn_id: null, bank: null, ref_date: null });
        if (DB.remote) await DB.remote.reloadTable('payments');
        if (DB.clash('payments', row, key)) { f.setError('txn_id', t('errTxnUsed')); beep('err'); return false; }
        let rec;
        try { rec = await DB.insertNumbered('payments', 'receipt_no', () => Sc().nextNo('payments', 'receipt_no', 'R-', 5), row); }
        catch (e) { if (e.code === '23505' && /txn/.test(e.raw || '')) { f.setError('txn_id', t('errTxnUsed')); return false; } throw e; }
        m.close();
        done(s, rec);
        if (after) after();
        return false;
      } }] });
    ok = m.box.querySelector('#receiveBtn');
    relabel(); update();
  }

  /* received: say so, and offer the receipt */
  function done(s, rec) {
    const gd = parentOf(s);
    beep('win'); confetti();
    modal({ icon: rec.status === 'pending' ? '⏳' : '💰', title: t('received', { amount: money(rec.amount) }), fun: 'bounce', focusAction: true,
      body: h('div', null, h('p', null, s.name + ' · ' + rec.receipt_no), rec.status === 'pending' ? h('p', { class: 'note warn' }, t('pendingNote')) : null,
        M().waButton(gd.mobile, t(rec.status === 'pending' ? 'msgReceiptPending' : 'msgReceipt', { name: s.name, amount: money(rec.amount), no: rec.receipt_no, school: DB.school().name }))),
      actions: [{ icon: '🖨️', label: t('print'), kind: 'soft', run: () => { g.Print.receipt(rec); return false; } }, { icon: '👍', label: t('ok'), kind: 'primary' }] });
  }

  /* ---------- the parts of a receipt ---------- */
  function receiptLines(p) {
    const it = p.items || {};
    const rows = Object.entries(it.h || {}).map(([id, a]) => ({ label: headName(id), amount: num(a), gst: num((it.g || {})[id]) }));
    for (const [name, amount] of Array.isArray(it.o) ? it.o : []) rows.push({ label: String(name), amount: num(amount) });
    if (it.t) rows.push({ label: t('busFee'), amount: num(it.t) });
    if (it.l) rows.push({ label: t('lateFee'), amount: num(it.l) });
    if (it.b) rows.push({ label: t('libraryFine'), amount: num(it.b) });
    const rest = round(num(p.amount) - rows.reduce((n, r) => n + r.amount, 0));
    if (rest > 0.005) rows.push({ label: rows.length ? t('otherAmount') : p.fee_head_id ? headName(p.fee_head_id) : t('allFees'), amount: rest });
    return rows;
  }

  function payDetail(p) {
    const ref = p.txn_id ? txnLabel(p.mode) + ' ' + p.txn_id + (p.bank ? ' · ' + p.bank : '') + (p.ref_date ? ' · ' + g.I18N.date(p.ref_date) : '') : '';
    return h('div', { class: 'stack' },
      p.status === 'pending' ? h('p', { class: 'note warn' }, '⏳ ' + t('pendingNote')) : null,
      p.status === 'rejected' ? h('p', { class: 'note warn' }, '↩️ ' + t('o_rejected') + (p.reject_reason ? ': ' + p.reject_reason : '')) : null,
      h('table', { class: 'parts' }, h('tbody', null, receiptLines(p).map(r => h('tr', null, h('td', null, r.label), h('td', null, money(r.amount)))))),
      ref ? h('p', { class: 'small' }, ref) : null,
      p.decided_by && p.status !== 'pending' && p.mode !== 'cash' ? h('p', { class: 'small' }, t('confirmedBy', { name: p.decided_by })) : null);
  }

  /* ---------- waiting money: confirm it, or say why it did not come ---------- */
  async function fresh(table, id) {
    if (DB.remote) await DB.remote.reloadTable(table);
    const now = DB.get(table, id);
    return now && now.status === 'pending' ? now : null;
  }
  async function confirmPay(p, after) {
    const ref = [p.txn_id, p.bank].filter(Boolean).join(' · ');
    if (!(await confirm(t('confirmPayAsk', { amount: money(p.amount) }), ref || p.receipt_no, { icon: '🏦', yes: t('o_confirmed') }))) return;
    const now = await fresh('payments', p.id);
    if (!now) { toast(t('claimGone'), 'ℹ️'); if (after) after(); return; }
    await DB.update('payments', p.id, { status: 'confirmed', decided_by: Auth.user.name });
    saved(); if (after) after();
  }
  function rejectPay(p, after) {
    const f = form([{ n: 'reason', type: 'text', l: 'rejectReason', r: 1, max: 80 }], { reason: p.mode === 'cheque' ? t('chequeBounced') : t('notInBank') }, { isNew: false });
    const m = modal({ icon: '↩️', title: t('rejectPayTitle') + ' · ' + money(p.amount), body: f.el, actions: [
      { icon: '✖️', label: t('cancel') },
      { icon: '↩️', label: t('rejectPayTitle'), kind: 'danger', id: 'rejectPaySave', run: async () => {
        f.refresh();
        if (!f.ok) { beep('err'); return false; }
        const now = await fresh('payments', p.id);
        if (!now) { toast(t('claimGone'), 'ℹ️'); m.close(); if (after) after(); return false; }
        const reason = f.values().reason;
        await DB.update('payments', p.id, { status: 'rejected', reject_reason: reason, decided_by: Auth.user.name });
        m.close();
        const s = DB.get('students', p.student_id) || {}, gd = parentOf(s);
        modal({ icon: '📨', title: t('tellParent'), body: h('div', null, M().waButton(gd.mobile, t('msgBounced', { name: s.name, amount: money(p.amount), ref: p.txn_id || p.receipt_no, reason, school: DB.school().name }), t('tellParent'))),
          actions: [{ icon: '👍', label: t('ok'), kind: 'primary' }] });
        if (after) after();
        return false;
      } }] });
  }

  const pendingPays = () => DB.all('payments').filter(p => C.waiting(p));
  const pendingConcessions = () => DB.all('concessions').filter(c => c.status === 'pending' && c.active !== false);
  const pendingRefunds = () => DB.all('refunds').filter(r => r.status === 'pending' && r.active !== false);
  function waitingCount() {
    if (DB.pastYear()) return 0;
    return (mayConfirm() && S.can(role(), 'payments', 'r') ? pendingPays().length : 0) + (isBoss() ? pendingConcessions().length + pendingRefunds().length : 0);
  }
  function nudge() {
    const n = waitingCount();
    return n ? h('section', { class: 'panel nudge' }, h('p', null, icon('⏳'), ' ', t('moneyWaiting', { n })), btn('👀', t('checkNow'), () => g.App.go('do-paywait'), 'primary', { id: 'payNudge' })) : null;
  }

  /* a line of the bank statement that has the transaction number and the same amount */
  function inStatement(rows, list) {
    const amountOf = x => Number(String(x).replace(/inr|rs\.?|₹|,|\s|cr\.?$/gi, ''));
    return list.filter(p => {
      const ref = String(p.txn_id || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (!ref) return false;
      const has = new RegExp('(^|[^0-9A-Za-z])' + ref + '([^0-9A-Za-z]|$)', 'i');
      return rows.some(row => row.some(cell => has.test(cell)) && row.some(cell => cell !== '' && !has.test(cell) && amountOf(cell) === num(p.amount)));
    });
  }
  function bankMatch(box, redraw) {
    const file = h('input', { type: 'file', id: 'payFile', accept: '.csv,.xlsx,.txt,text/csv', class: 'hide', tabIndex: -1 });
    const found = h('div', { 'aria-live': 'polite' });
    file.addEventListener('change', async () => {
      const f = file.files[0];
      file.value = '';
      if (!f) return;
      let rows;
      try { rows = await g.Bulk.readTable(f); }
      catch (e) { clear(found).append(h('p', { class: 'note warn', role: 'alert' }, '⚠️ ' + (e.key ? t(e.key, e.vars) : t('errFile')))); return; }
      const list = pendingPays(), hits = inStatement(rows, list);
      clear(found).append(h('section', { class: 'panel' }, h('p', null, h('b', null, '📄 ' + t('foundInBank', { n: hits.length, total: list.length }))),
        hits.length ? h('ul', { class: 'plain' }, hits.map(p => h('li', null, ((DB.get('students', p.student_id) || {}).name || '—') + ' · ' + money(p.amount) + ' · ' + p.txn_id))) : null,
        hits.length ? btn('✅', t('confirmAll', { n: hits.length }), async () => {
          for (const p of hits) { const now = await fresh('payments', p.id); if (now) await DB.update('payments', p.id, { status: 'confirmed', decided_by: Auth.user.name }); }
          saved(); redraw();
        }, 'primary', { id: 'confirmAll' }) : null));
    });
    box.append(h('div', { class: 'actions' }, file, btn('📄', t('bankFile'), () => file.click(), 'soft', { id: 'payBankBtn' })), found);
  }

  /* one page for everything about money that waits for a yes */
  function paywait(root) {
    const box = h('div', { class: 'stack' });
    const who = id => DB.get('students', id) || {};
    const card = (rec, lines, actions) => {
      const s = who(rec.student_id);
      return h('article', { class: 'panel claim', 'data-id': rec.id },
        h('div', { class: 'claimhead' }, avatar(s, '🧒'), h('span', { class: 'grow' }, h('strong', null, s.name || '—'), h('small', null, [sectionName(s), s.adm_no].filter(Boolean).join(' · '))), h('b', { class: 'sum-big' }, rec.pct ? rec.pct + '%' : money(rec.amount))),
        lines.filter(Boolean).map(x => h('p', null, x)), h('div', { class: 'actions start' }, actions));
    };
    const decide = async (table, rec, status) => {
      const now = await fresh(table, rec.id);
      if (now) await DB.update(table, rec.id, { status, decided_by: Auth.user.name });
      saved(); draw();
    };
    function draw() {
      const out = [];
      if (mayConfirm()) for (const p of pendingPays()) out.push(card(p, [p.receipt_no + ' · ' + g.I18N.date(p.date) + ' · ' + t('o_' + p.mode), p.txn_id ? txnLabel(p.mode) + ' ' + p.txn_id + (p.bank ? ' · ' + p.bank : '') : null],
        [btn('✅', t('o_confirmed'), () => confirmPay(p, draw), 'primary', { 'data-confirm': p.id }), btn('↩️', t('rejectPayTitle'), () => rejectPay(p, draw), 'soft', { 'data-reject': p.id }),
          btn('🖨️', t('print'), () => g.Print.receipt(p), 'soft')]));
      if (isBoss()) {
        for (const c of pendingConcessions()) out.push(card(c, ['🎁 ' + t('concession') + ' · ' + (c.category ? t('o_' + c.category) + ' · ' : '') + c.reason, headList(c)],
          [btn('👍', t('o_approved'), () => decide('concessions', c, 'approved'), 'primary'), btn('👎', t('o_rejected'), () => decide('concessions', c, 'rejected'), 'soft')]));
        for (const r of pendingRefunds()) out.push(card(r, ['↪️ ' + t('refund') + ' · ' + r.reason, r.adjusted > 0 ? t('adjusted') + ': ' + money(r.adjusted) : null],
          [btn('👍', t('o_approved'), () => decide('refunds', r, 'approved'), 'primary'), btn('👎', t('o_rejected'), () => decide('refunds', r, 'rejected'), 'soft')]));
      }
      clear(box);
      if (mayConfirm() && pendingPays().some(p => p.txn_id)) bankMatch(box, draw);
      box.append(...(out.length ? out : [Sc().empty(t('nothingWaiting'), '👍')]));
    }
    draw();
    Sc().shell(root, { title: t('moneyWaitingTitle'), icon: '⏳', body: box });
  }

  /* ---------- the fees of one class, all on one page ---------- */
  function classfees(root, preset) {
    const heads = () => Sc().sortRows('fee_heads', DB.live('fee_heads'));
    const classes = Sc().sortRows('classes', DB.all('classes').filter(M().classInUse));
    let cls = preset || (classes[0] || {}).id, year = (DB.year() || DB.current() || {}).id;
    const box = h('div', { class: 'stack' });
    const own = () => DB.all('fee_structure').filter(r => r.class_id === cls && r.session_id === year && r.active !== false);
    /* the same rates for more classes, ticked below */
    const alsoIn = new Set();
    function draw(from) {
      if (!cls || !heads().length) return clear(box).append(Sc().empty(t('addFirst', { what: t(cls ? 'feeHeads' : 'classes') })));
      const session = DB.get('sessions', year) || {};
      let rows = own(), borrowed = false;
      if (from) { rows = C.ratesFor({ structure: DB.all('fee_structure'), sessions: DB.all('sessions') }, from, session); borrowed = true; }
      else if (!rows.length) { rows = C.ratesFor({ structure: DB.all('fee_structure'), sessions: DB.all('sessions') }, cls, session); borrowed = rows.length > 0; }
      const lines = heads().map(head => {
        const old = rows.find(r => r.fee_head_id === head.id);
        const amt = amountBox(old ? old.amount : '', { 'data-head': head.id, 'aria-label': tv(head.name) });
        const adm = h('select', { 'aria-label': t('admFor') + ': ' + tv(head.name), 'data-adm': head.id },
          [['', t('choose')], ['anyadm', t('o_anyadm')], ['newadm', t('o_newadm')], ['oldadm', t('o_oldadm')]].map(([v, l]) => h('option', { value: v }, l)));
        adm.value = old ? old.applies_to || (head.freq === 'once' ? 'newadm' : 'anyadm') : '';
        return { head, amt, adm, el: h('div', { class: 'feerow' }, h('span', { class: 'grow' }, h('strong', null, tv(head.name)),
          h('small', null, t('o_' + head.freq) + (head.applies === 'chosen' ? ' · ' + t('o_chosen') : ''))), amt, adm) };
      });
      const save = async () => {
        const missing = lines.find(x => x.amt.value !== '' && !x.adm.value);
        if (missing) { await oops(t('oops'), t('chooseAdm', { name: tv(missing.head.name) })); missing.adm.focus(); return; }
        const have = new Map(own().map(r => [r.fee_head_id, r]));
        const more = classes.filter(c => c.id !== cls && alsoIn.has(c.id));
        const rateOf = (c, head) => DB.all('fee_structure').find(r => r.class_id === c && r.fee_head_id === head && r.session_id === year);
        /* a rate another class already has is changed only with a yes */
        const changes = more.filter(c => lines.some(x => { const r = rateOf(c.id, x.head.id); return r && x.amt.value !== '' && (num(r.amount) !== num(x.amt.value) || r.applies_to !== x.adm.value); }));
        if (changes.length && !(await confirm(t('ratesChangeAsk'), changes.map(c => t('class') + ' ' + tv(c.name)).join(', '), { icon: '🔁', yes: t('save') }))) return;
        await DB.batch(async () => {
          for (const x of lines) {
            const old = have.get(x.head.id);
            if (x.amt.value === '') { if (old && S.can(role(), 'fee_structure', 'd')) await DB.remove('fee_structure', old.id, { quiet: true }); continue; }
            const patch = { amount: num(x.amt.value), applies_to: x.adm.value };
            if (!old) await DB.insert('fee_structure', Object.assign({ class_id: cls, fee_head_id: x.head.id, session_id: year }, patch), { quiet: true });
            else if (num(old.amount) !== patch.amount || old.applies_to !== patch.applies_to) await DB.update('fee_structure', old.id, patch, { quiet: true });
            for (const c of more) {
              const r = rateOf(c.id, x.head.id);
              if (!r) await DB.insert('fee_structure', Object.assign({ class_id: c.id, fee_head_id: x.head.id, session_id: year }, patch), { quiet: true });
              else if (num(r.amount) !== patch.amount || r.applies_to !== patch.applies_to || r.active === false) await DB.update('fee_structure', r.id, Object.assign({ active: true }, patch), { quiet: true });
            }
          }
        });
        DB.log('update', 'fee_structure', [cls, ...more.map(c => c.id)].join(',').slice(0, 200));
        alsoIn.clear();
        saved(); draw();
      };
      const copy = h('select', { id: 'copyFrom', 'aria-label': t('copyFromClass'), onchange: e => { if (e.target.value) draw(e.target.value); } },
        h('option', { value: '' }, t('copyFromClass')), classes.filter(c => c.id !== cls).map(c => h('option', { value: c.id }, t('class') + ' ' + tv(c.name))));
      clear(box).append(...[borrowed ? h('p', { class: 'note warn' }, '📋 ' + t('copiedNotSaved')) : null,
        h('p', { class: 'note' }, t('classFeesHelp')),
        h('div', { class: 'feegrid' }, lines.map(x => x.el)),
        S.can(role(), 'fee_structure', 'c') && !DB.pastYear() ? h('div', { class: 'actions start' }, copy) : null,
        S.can(role(), 'fee_structure', 'c') && !DB.pastYear() && classes.length > 1 ? h('details', { class: 'fpart', id: 'alsoBox' }, h('summary', null, t('alsoClasses')),
          g.UI.ticks(classes.filter(c => c.id !== cls).map(c => [c.id, t('class') + ' ' + tv(c.name)]), alsoIn, { label: t('alsoClasses'), id: 'alsoTicks' })) : null,
        S.can(role(), 'fee_structure', 'c') && !DB.pastYear() ? btn('💾', t('save'), save, 'primary big sticky', { id: 'saveClassFees' }) : null].filter(Boolean));
    }
    draw();
    Sc().shell(root, { title: t('classFees'), icon: '🧾', body: h('div', { class: 'stack' },
      h('div', { class: 'tools' }, M().picker('cfClass', t('class'), classes.map(c => [c.id, t('class') + ' ' + tv(c.name)]), cls, v => { cls = v; alsoIn.clear(); draw(); }),
        DB.live('sessions').length > 1 ? M().yearPicker('cfYear', year, v => { year = v; draw(); }) : null), box) });
  }

  /* ---------- concessions ---------- */
  const headList = c => {
    const ids = String(c.heads || '').split(',').filter(Boolean);
    return ids.length ? ids.map(headName).join(', ') : t('allFees');
  };
  /* what the school can see that may deserve a concession: a child of staff, brothers and sisters */
  function suggestions(s) {
    const out = [];
    if (s.staff_parent_id) out.push({ category: 'staffchild', reason: t('o_staffchild') + ': ' + ((DB.get('staff', s.staff_parent_id) || {}).name || '') });
    const parents = C.parentIds(s);
    const sibs = DB.live('students').filter(x => x.id !== s.id && ((s.family_id && x.family_id === s.family_id) || C.parentIds(x).some(p => parents.includes(p))));
    if (sibs.length) out.push({ category: 'sibling', reason: t('o_sibling') + ': ' + sibs.slice(0, 2).map(x => x.name).join(', ') });
    return out;
  }
  function concessionForm(rec, after, opt) {
    const isNew = !rec;
    const start = Object.assign({ per: 'year', session_id: (DB.year() || {}).id }, rec || {}, (opt && opt.preset) || {});
    const fields = ['student_id', 'category', 'amount', 'pct', 'per', 'from_month', 'reason', 'proof'].map(n => Object.assign({}, field('concessions', n),
      n === 'per' ? { showIf: ['amount', v => !!v] } : {}));
    const picked = new Set(String(start.heads || '').split(',').filter(Boolean));
    const heads = Sc().sortRows('fee_heads', DB.live('fee_heads').filter(x => !x.no_concession));
    const ticks = h('div', { class: 'chips', role: 'group', 'aria-label': t('concHeads') }, heads.map(x => {
      const b = h('button', { type: 'button', class: 'pickchip' + (picked.has(x.id) ? ' on' : ''), 'data-head': x.id, 'aria-pressed': String(picked.has(x.id)), onclick: () => {
        beep('click');
        if (picked.has(x.id)) picked.delete(x.id); else picked.add(x.id);
        b.classList.toggle('on', picked.has(x.id)); b.setAttribute('aria-pressed', String(picked.has(x.id)));
      } }, tv(x.name));
      return b;
    }));
    const tips = h('div', { class: 'chips' });
    const f = form(fields, start, { isNew, scope: Sc().scopeFor('concessions') });
    let tipsFor = '';
    const cap = num(DB.school().concession_cap) || 50;
    const m = modal({ icon: '🎁', title: t(isNew ? 'addNew' : 'editThing', { what: t('concession') }), wide: true, body: h('div', { class: 'stack' }, tips, f.el,
      h('p', null, h('b', null, t('concHeads'))), h('p', { class: 'small' }, t('concHeadsHelp')), ticks, h('p', { class: 'note' }, t('concCapNote', { pct: cap }))), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '💾', label: t('save'), kind: 'primary', id: 'concSave', run: async () => {
        f.refresh();
        if (!f.ok) { beep('err'); return false; }
        const v = f.values();
        if (!num(v.amount) === !num(v.pct)) { f.setError(num(v.amount) ? 'pct' : 'amount', t('oneOfAmountPct')); beep('err'); return false; }
        Object.assign(v, { heads: [...picked].join(','), amount: num(v.amount) || null, pct: num(v.pct) || null, per: num(v.amount) ? v.per || 'year' : 'year' });
        if (isNew) {
          Object.assign(v, { status: isBoss() ? 'approved' : 'pending', decided_by: isBoss() ? Auth.user.name : '', session_id: start.session_id });
          await DB.insert('concessions', v);
          if (!isBoss()) await tell('📨', t('sentToAdmin'), t('sentToAdminText'));
        } else await DB.update('concessions', rec.id, Object.assign(v, isBoss() ? {} : { status: 'pending' }));
        saved(); m.close();
        if (after) after();
        return false;
      } }] });
    const showTips = () => {
      const id = f.values().student_id;
      if (id === tipsFor) return;
      tipsFor = id;
      const s = id && DB.get('students', id);
      clear(tips);
      if (s) for (const x of suggestions(s)) tips.append(h('button', { type: 'button', class: 'pickchip', onclick: () => { beep('pop'); f.set('category', x.category); f.set('reason', x.reason); } }, '💡 ' + x.reason));
    };
    f.onchange = showTips;
    showTips();
    return m;
  }

  /* ---------- a child's own fees: optional ones added, class fees stopped ---------- */
  function extraForm(s, stop, done) {
    const l = g.Fees.ledger(s);
    const billed = new Set(l.lines.filter(x => x.kind === 'fee').map(x => x.headId));
    const heads = Sc().sortRows('fee_heads', DB.live('fee_heads').filter(x => (stop ? billed.has(x.id) : true)));
    if (!heads.length) return toast(t('empty'), 'ℹ️');
    const head = h('select', { 'aria-label': t('feeHead'), id: 'extraHead' }, heads.map(x => h('option', { value: x.id }, tv(x.name) + (x.applies === 'chosen' ? ' · ' + t('o_chosen') : ''))));
    const f = form(['from_month', 'to_month'].concat(stop ? [] : ['amount']).map(n => field('student_fees', n)), { from_month: U.today().slice(0, 7) }, { isNew: true });
    modal({ icon: stop ? '⛔' : '➕', title: t(stop ? 'stopFee' : 'addFeeForChild') + ' · ' + s.name, body: h('div', { class: 'stack' }, h('label', { class: 'pick' }, h('span', null, t('feeHead')), head), f.el), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '💾', label: t('save'), kind: 'primary', id: 'extraSave', run: async () => {
        f.refresh();
        if (!f.ok) { beep('err'); return false; }
        const v = f.values();
        if (v.to_month && v.to_month < v.from_month) { f.setError('to_month', t('errInvalid')); return false; }
        const row = { student_id: s.id, fee_head_id: head.value, from_month: v.from_month, to_month: v.to_month || null, amount: stop ? null : num(v.amount) || null, stop: !!stop };
        const rate = C.ratesFor({ structure: DB.all('fee_structure'), sessions: DB.all('sessions') }, (DB.get('sections', s.section_id) || {}).class_id, DB.year() || {}).find(r => r.fee_head_id === head.value);
        if (!stop && !row.amount && !rate) { f.setError('amount', t('errRequired')); beep('err'); return false; }
        if (DB.clash('student_fees', row)) { await oops(t('oops'), t('errUnique')); return false; }
        await DB.insert('student_fees', row);
        saved(); done();
      } }] });
  }
  function extrasPanel(s, repaint) {
    const rows = DB.where('student_fees', { student_id: s.id }).filter(x => x.active !== false).sort((a, b) => String(a.from_month).localeCompare(b.from_month));
    const may = S.can(role(), 'student_fees', 'c') && !DB.pastYear();
    if (!rows.length && !may) return null;
    return h('section', { class: 'extras' }, rows.length ? h('h3', null, '🧷 ' + t('studentFees')) : null,
      rows.length ? h('div', { class: 'rows' }, rows.map(x => h('div', { class: 'row static' }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, x.stop ? '⛔' : '➕'),
        h('span', { class: 'grow' }, h('strong', null, headName(x.fee_head_id)), h('small', null, [g.I18N.monthName(x.from_month) + (x.to_month ? ' – ' + g.I18N.monthName(x.to_month) : ''), x.stop ? t('feeStop') : x.amount ? money(x.amount) : t('classAmount')].join(' · '))),
        may ? ibtn('🗑️', t('delete'), async () => { if (await confirm(t('deleteAsk', { name: headName(x.fee_head_id) }), '', { icon: '🗑️', danger: true })) { await DB.remove('student_fees', x.id); repaint(); } }) : null))) : null,
      may ? h('div', { class: 'actions start' }, btn('➕', t('addFeeForChild'), () => extraForm(s, false, repaint), 'soft', { id: 'addExtra' }), btn('⛔', t('stopFee'), () => extraForm(s, true, repaint), 'soft', { id: 'stopExtra' })) : null);
  }
  /* one fee for many children at once, by their admission numbers */
  function addToMany(head, done) {
    const box = h('textarea', { rows: 4, placeholder: '101, 102, 103', 'aria-label': t('admNumbers'), id: 'manyAdm' });
    const f = form(['from_month', 'amount'].map(n => field('student_fees', n)), { from_month: U.today().slice(0, 7) }, { isNew: true });
    modal({ icon: '👥', title: t('addToMany') + ' · ' + tv(head.name), body: h('div', { class: 'stack' }, h('label', { class: 'pick' }, h('span', null, t('admNumbers')), box), f.el), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '💾', label: t('save'), kind: 'primary', id: 'manySave', run: async () => {
        f.refresh();
        if (!f.ok) { beep('err'); return false; }
        const v = f.values();
        const nums = box.value.split(/[\s,;]+/).filter(Boolean);
        const byAdm = new Map(DB.live('students').map(s => [String(s.adm_no).toLowerCase(), s]));
        const missing = nums.filter(n => !byAdm.has(n.toLowerCase()));
        if (!nums.length || missing.length) { await oops(t('oops'), t('admMissing', { list: missing.join(', ') || '—' })); return false; }
        const rows = nums.map(n => byAdm.get(n.toLowerCase())).map(s => ({ student_id: s.id, fee_head_id: head.id, from_month: v.from_month, amount: num(v.amount) || null, stop: false }))
          .filter(r => !DB.clash('student_fees', r));
        if (rows.length) await DB.insertMany('student_fees', rows);
        saved(t('addedN', { n: rows.length })); if (done) done();
      } }] });
  }

  /* ---------- refunds ---------- */
  /* refundable money still with the school, fee head by fee head, and money paid ahead */
  function refundable(s) {
    const mine = DB.where('payments', { student_id: s.id }).filter(C.counted);
    const back = DB.where('refunds', { student_id: s.id }).filter(r => r.status !== 'rejected' && r.active !== false);
    const heads = [];
    for (const head of DB.all('fee_heads').filter(x => x.refundable)) {
      const paid = mine.reduce((n, p) => n + num(((p.items || {}).h || {})[head.id]) + (!p.items && p.fee_head_id === head.id ? num(p.amount) : 0), 0);
      const given = back.reduce((n, r) => n + num(((r.items || {}).h || {})[head.id]), 0);
      if (paid - given > 0.005) heads.push({ id: head.id, name: tv(head.name), left: round(paid - given) });
    }
    const l = g.Fees.ledger(s);
    const waitingBack = back.filter(r => r.status === 'pending').reduce((n, r) => n + num(r.advance), 0);
    const advance = Math.max(0, round(-l.balance - waitingBack));
    return { heads, advance, due: Math.max(0, l.balance), total: heads.reduce((n, x) => n + x.left, 0) + advance };
  }
  function refundForm(s, done) {
    const r = refundable(s);
    if (!r.total) return toast(t('nothingToRefund'), 'ℹ️');
    const rows = r.heads.map(x => ({ x, amt: amountBox(x.left, { 'aria-label': x.name, 'data-head': x.id }) }));
    const adv = amountBox(r.advance || '', { 'aria-label': t('advance') });
    const sumUp = h('p', { class: 'note', 'aria-live': 'polite' });
    const parts = () => {
      const fromHeads = round(rows.reduce((n, x) => n + Math.min(x.x.left, num(x.amt.value)), 0)), ahead = Math.min(r.advance, num(adv.value));
      const adjusted = Math.min(r.due, fromHeads);
      return { fromHeads, ahead, adjusted: round(adjusted), pay: round(fromHeads + ahead - adjusted) };
    };
    const paint = () => { const p = parts(); sumUp.textContent = (p.adjusted ? t('adjustedNote', { amount: money(p.adjusted) }) + ' ' : '') + t('payBack', { amount: money(p.pay) }); };
    rows.forEach(x => x.amt.addEventListener('input', paint));
    adv.addEventListener('input', paint);
    const f = form(['mode', 'txn_id', 'reason'].map(n => Object.assign({}, field('refunds', n), n === 'txn_id' ? { showIf: ['mode', ['upi', 'bank', 'cheque']] } : {})), { mode: 'cash' }, { isNew: false });
    paint();
    modal({ icon: '↪️', title: t('refund') + ' · ' + s.name, wide: true, body: h('div', { class: 'stack' },
      rows.map(x => h('label', { class: 'pickfee' }, h('span', { class: 'grow' }, h('strong', null, x.x.name), h('small', null, t('upTo', { amount: money(x.x.left) }))), x.amt)),
      r.advance ? h('label', { class: 'pickfee' }, h('span', { class: 'grow' }, h('strong', null, t('advance')), h('small', null, t('upTo', { amount: money(r.advance) }))), adv) : null,
      sumUp, f.el), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '↪️', label: t('refund'), kind: 'primary', id: 'refundSave', run: async () => {
        f.refresh();
        if (!f.ok) { beep('err'); return false; }
        const v = f.values(), p = parts();
        if (!(p.fromHeads + p.ahead > 0)) { beep('err'); return false; }
        const items = { h: Object.fromEntries(rows.filter(x => num(x.amt.value) > 0).map(x => [x.x.id, Math.min(x.x.left, num(x.amt.value))])) };
        const row = { student_id: s.id, date: U.today(), items, advance: p.ahead, adjusted: p.adjusted, amount: p.pay, mode: v.mode, txn_id: v.mode === 'cash' ? null : v.txn_id || null,
          reason: v.reason, status: isBoss() ? 'approved' : 'pending', decided_by: isBoss() ? Auth.user.name : '' };
        const rec = await DB.insertNumbered('refunds', 'receipt_no', () => Sc().nextNo('refunds', 'receipt_no', 'RF-', 4), row);
        saved();
        if (isBoss()) g.Print.refund(rec); else await tell('📨', t('sentToAdmin'), t('sentToAdminText'));
        done();
      } }] });
  }
  function refundsPanel(s, repaint) {
    const list = DB.where('refunds', { student_id: s.id }).filter(r => r.active !== false).sort((a, b) => String(b.date).localeCompare(a.date));
    const may = S.can(role(), 'refunds', 'c') && !DB.pastYear() && refundable(s).total > 0;
    if (!list.length && !may) return null;
    return h('section', null, list.length ? h('h3', null, '↪️ ' + t('refunds')) : null,
      list.length ? h('div', { class: 'rows' }, list.map(r => h('button', { type: 'button', class: 'row', onclick: () => g.Print.refund(r) }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, '↪️'),
        h('span', { class: 'grow' }, h('strong', null, money(r.amount)), h('small', null, r.receipt_no + ' · ' + g.I18N.date(r.date) + ' · ' + r.reason)), h('span', { class: 'chip ' + (r.status === 'approved' ? 'ok' : 'warn') }, t('o_' + r.status))))) : null,
      may ? h('div', { class: 'actions start' }, btn('↪️', t('refund'), () => refundForm(s, repaint), 'soft', { id: 'refundBtn' })) : null);
  }
  /* a child who is leaving may have refundable money with the school: say so */
  async function leaving(s) {
    if (!s || !S.can(role(), 'refunds', 'c')) return;
    const r = refundable(s);
    if (!r.total) return;
    if (await confirm(t('refundDueAsk', { amount: money(r.total) }), s.name, { icon: '↪️', yes: t('refund') })) refundForm(s, () => {});
  }

  g.Money = { mayConfirm, owing, collect, receiptLines, payDetail, confirmPay, rejectPay, pendingPays, waitingCount, nudge, paywait, classfees, concessionForm, headList, extrasPanel, extraForm, addToMany, refundable, refundForm, refundsPanel, leaving };
})(window);
