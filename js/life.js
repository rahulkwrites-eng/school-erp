/* life.js - school life beyond the registers: the school diary, going home early, permission slips,
   stars and house points, and who takes the periods of a teacher who is away. */
(function (g) {
  'use strict';
  const { h, btn, ibtn, beep, modal, clear, icon, avatar, toast, celebrate, confetti, confirm, oops, saved } = g.UI;
  const { t, money } = g.I18N;
  const DB = g.DB, U = g.U, Auth = g.Auth, C = g.Calc, S = g.SCHEMA;
  const Sc = () => g.Screens, M = () => g.Modules;

  const role = () => Sc().role();
  const family = () => ['parent', 'student'].includes(role());
  const boss = () => Sc().isBoss();
  const live = () => !DB.pastYear();
  const date = d => g.I18N.date(d, true);
  const children = () => Sc().mine().students.filter(s => s.active !== false);
  const stu = id => DB.get('students', id) || {};
  const first = s => String(s.name || '').split(' ')[0];
  const classOf = s => (s.section_id ? M().sectionName(s.section_id) : '');
  const redraw = () => g.App.route();
  const empty = (text, face) => Sc().empty(text, face);
  /* the sections this person writes for: a teacher their own, the office every one */
  const mySections = () => (role() === 'teacher' && M().mySections().length ? M().mySections() : M().sections());

  /* ---------- the school diary ---------- */
  const notesFor = s => DB.live('diary').filter(n => (n.student_id ? n.student_id === s.id : n.section_id === s.section_id))
    .sort((a, b) => String(b.date).localeCompare(a.date) || String(b.created_at || '').localeCompare(a.created_at || ''));
  const hasRead = (n, sid) => DB.all('diary_reads').some(r => r.diary_id === n.id && r.student_id === sid);
  /* a month-old note is history, not news */
  const unread = s => notesFor(s).filter(n => !hasRead(n, s.id) && Date.parse(U.today()) - Date.parse(n.date) < 31 * 864e5);

  function noteRow(n, s, repaint, many) {
    const seen = s && hasRead(n, s.id);
    const sub = [date(n.date), n.from_name, many && s ? first(s) : '', n.student_id ? '' : t('wholeClass')].filter(Boolean).join(' · ');
    return h('div', { class: 'row static note-row' + (s && !seen ? ' fresh' : ''), 'data-note': n.id },
      h('span', { class: 'avatar', 'aria-hidden': 'true' }, s && !seen ? '📬' : '📔'),
      h('span', { class: 'grow' }, h('strong', { dir: 'auto' }, n.note), h('small', null, sub)),
      !s ? null : seen ? h('span', { class: 'chip ok' }, '✓ ' + t('readDone'))
        : role() === 'parent' && live() ? btn('✓', t('readIt'), async () => {
          try { await DB.insert('diary_reads', { diary_id: n.id, student_id: s.id }, { quiet: true }); beep('ok'); } catch (e) { oops(t('oops'), e.message); }
          repaint();
        }, 'primary small', { 'data-read': n.id }) : null);
  }
  function familyNotes(list, repaint) {
    const all = list.flatMap(s => notesFor(s).map(n => ({ n, s }))).sort((a, b) => String(b.n.date).localeCompare(a.n.date));
    return all.length ? h('div', { class: 'rows' }, all.slice(0, 60).map(({ n, s }) => noteRow(n, s, repaint, list.length > 1))) : empty(t('noNotes'), '📔');
  }
  /* the Diary button on a child's card */
  function openDiary(s) {
    const box = h('div');
    const paint = () => clear(box).append(familyNotes([s], paint));
    paint();
    modal({ icon: '📔', title: t('diary') + ' · ' + first(s), body: box, actions: [{ icon: '👍', label: t('ok'), kind: 'soft', run: () => { setTimeout(redraw, 0); } }] });
  }
  /* in a note's own pop-up: who has read it and who has not */
  function readers(n) {
    const list = (n.student_id ? [stu(n.student_id)] : M().studentsIn(n.section_id)).filter(s => s.id);
    const done = list.filter(s => hasRead(n, s.id)).length;
    return h('div', { class: 'readers' }, h('p', { class: 'note' }, '👀 ' + t('readCount', { n: done, total: list.length })),
      h('div', { class: 'chips' }, list.map(s => h('span', { class: 'chip ' + (hasRead(n, s.id) ? 'ok' : '') }, (hasRead(n, s.id) ? '✓ ' : '') + s.name))));
  }
  const pick = {};
  function diary(root) {
    if (family()) return Sc().shell(root, { title: t('diary'), icon: '📔', body: familyNotes(children(), redraw) });
    const list = mySections();
    if (!list.length) return Sc().shell(root, { title: t('diary'), icon: '📔', body: empty(t('noClassGiven')) });
    let section = (list.find(s => s.id === pick.diary) || list[0]).id;
    const box = h('div');
    const write = () => Sc().edit('diary', null, redraw, { preset: { section_id: section } });
    const paint = () => {
      const notes = DB.live('diary').filter(n => n.section_id === section).sort((a, b) => String(b.date).localeCompare(a.date) || String(b.created_at || '').localeCompare(a.created_at || ''));
      clear(box).append(notes.length ? h('div', { class: 'rows' }, notes.slice(0, 60).map(n => {
        const total = n.student_id ? 1 : M().studentsIn(n.section_id).length;
        const done = DB.all('diary_reads').filter(r => r.diary_id === n.id).length;
        return h('button', { type: 'button', class: 'row', 'data-note': n.id, onclick: () => { beep('click'); Sc().detail('diary', n, redraw); } },
          h('span', { class: 'avatar', 'aria-hidden': 'true' }, n.student_id ? '🧒' : '👨‍👩‍👧'),
          h('span', { class: 'grow' }, h('strong', { dir: 'auto' }, n.note), h('small', null, [date(n.date), n.student_id ? stu(n.student_id).name : t('wholeClass'), n.from_name].filter(Boolean).join(' · '))),
          h('span', { class: 'chip ' + (done >= total && total ? 'ok' : '') }, '👀 ' + done + '/' + total));
      })) : empty(t('noNotes'), '📔'));
    };
    const picker = M().sectionPicker(section, v => { section = v; pick.diary = v; paint(); }, 'diarySec', list);
    paint();
    Sc().shell(root, { title: t('diary'), icon: '📔', body: h('div', { class: 'stack' }, h('div', { class: 'tools' }, picker),
      Sc().can('diary', 'c') && live() ? h('div', { class: 'actions start' }, btn('✏️', t('newNote'), write, 'primary', { id: 'addNote' })) : null, box) });
  }

  /* ---------- going home early ---------- */
  const mayDecideEarly = r => live() && (boss() || (role() === 'teacher' && Sc().mine().classStudents.includes(r.student_id)));
  const atGate = () => ['super_admin', 'admin', 'staff', 'teacher', 'other'].includes(role());
  function earlyActions(rec, done) {
    const decide = status => async () => { await DB.update('early_pickups', rec.id, { status, decided_by: Auth.user.name }); saved(); done(); };
    const acts = [];
    if (rec.status === 'pending' && mayDecideEarly(rec)) acts.push({ icon: '👎', label: t('o_rejected'), kind: 'soft', run: decide('rejected') }, { icon: '👍', label: t('o_approved'), kind: 'primary', id: 'earlyOk', run: decide('approved') });
    if (rec.status === 'approved' && !rec.left_time && live() && atGate() && rec.date === U.today()) acts.push({ icon: '👋', label: t('markLeft'), kind: 'primary', id: 'goneBtn', run: async () => { await DB.update('early_pickups', rec.id, { left_time: U.nowTime() }); saved(); done(); } });
    return acts;
  }
  /* today's list for the gate (and for the gate check screen) */
  function gateBox(repaint) {
    if (!Sc().can('early_pickups', 'r')) return null;
    const list = DB.live('early_pickups').filter(r => r.date === U.today() && r.status !== 'rejected').sort((a, b) => String(a.at_time).localeCompare(b.at_time));
    return h('section', { class: 'early', id: 'earlyBox' }, h('h3', null, '🏃 ' + t('earlyToday')), list.length ? h('div', { class: 'rows' }, list.map(r => {
      const s = stu(r.student_id);
      return h('div', { class: 'row static', 'data-early': r.id }, avatar(s, '🧒'),
        h('span', { class: 'grow' }, h('strong', null, s.name), h('small', null, [classOf(s), String(r.at_time).slice(0, 5), r.who].filter(Boolean).join(' · '))),
        r.left_time ? h('span', { class: 'chip ok' }, '👋 ' + t('goneAt', { time: String(r.left_time).slice(0, 5) }))
          : r.status === 'approved' && live() && atGate() ? btn('👋', t('markLeft'), async () => {
            try { await DB.update('early_pickups', r.id, { left_time: U.nowTime() }); beep('ok'); toast(t('markLeft') + ' · ' + s.name, '👋'); } catch (e) { oops(t('oops'), e.message); }
            repaint();
          }, 'primary small', { 'data-gone': r.id })
            : h('span', { class: 'chip warn' }, t('o_' + r.status)));
    })) : h('p', { class: 'muted' }, t('noEarlyToday')));
  }
  /* waiting for this person's yes or no */
  const earlyWaiting = () => DB.live('early_pickups').filter(r => r.status === 'pending' && String(r.date) >= U.today() && mayDecideEarly(r));

  /* ---------- permission slips ---------- */
  const answerOf = (slip, sid) => DB.all('slip_answers').find(a => a.slip_id === slip.id && a.student_id === sid);
  const open = s => U.today() <= String(s.last_date);
  const inSlip = (slip, s) => !slip.class_id || (DB.get('sections', s.section_id) || {}).class_id === slip.class_id;
  const askedOf = slip => DB.live('students').filter(s => s.section_id && inSlip(slip, s))
    .sort((a, b) => classOf(a).localeCompare(classOf(b), undefined, { numeric: true }) || (a.roll_no || 999) - (b.roll_no || 999));
  const counts = (slip, list) => {
    const yes = list.filter(k => (answerOf(slip, k.id) || {}).answer === 'yes').length;
    const no = list.filter(k => (answerOf(slip, k.id) || {}).answer === 'no').length;
    return { yes, no, wait: list.length - yes - no };
  };
  const slipHead = s => [t('slipDate') + ': ' + date(s.date), Number(s.fee) ? t('fee') + ': ' + money(s.fee) : '', t('answerBy') + ': ' + date(s.last_date)].filter(Boolean).join(' · ');
  function answerButtons(slip, sid, repaint, may) {
    const had = answerOf(slip, sid);
    return h('span', { class: 'seg yesno', role: 'group' }, ['yes', 'no'].map(v => h('button', { type: 'button', class: 'st-' + (v === 'yes' ? 'P' : 'A') + (had && had.answer === v ? ' on' : ''), 'data-answer': v, disabled: !may, 'aria-pressed': String(!!had && had.answer === v), onclick: async () => {
      beep('click');
      try {
        const now = answerOf(slip, sid);
        if (now) await DB.update('slip_answers', now.id, { answer: v });
        else await DB.insert('slip_answers', { slip_id: slip.id, student_id: sid, answer: v }, { quiet: true });
        beep('ok');
      } catch (e) { oops(t('oops'), e.message); }
      repaint();
    } }, h('span', null, t('o_' + v)))));
  }
  function familySlips(repaint) {
    const mine = children();
    const list = DB.live('slips').filter(s => mine.some(k => inSlip(s, k))).sort((a, b) => String(b.date).localeCompare(a.date));
    if (!list.length) return empty(t('empty'), '🎟️');
    return h('div', { class: 'stack' }, list.map(s => h('section', { class: 'panel slip', 'data-slip-card': s.id },
      h('h3', null, '🎟️ ' + s.title), h('p', { class: 'muted' }, slipHead(s)), s.details ? h('p', { dir: 'auto' }, s.details) : null,
      open(s) ? null : h('p', { class: 'note warn' }, '⌛ ' + t('slipClosed')),
      h('div', { class: 'rows' }, mine.filter(k => inSlip(s, k)).map(k => h('div', { class: 'row static', 'data-kid': k.id }, avatar(k, '🧒'), h('span', { class: 'grow' }, h('strong', null, k.name)),
        answerButtons(s, k.id, repaint, role() === 'parent' && open(s) && live())))))));
  }
  function printSlip(s) {
    const list = askedOf(s), c = counts(s, list);
    g.Print.sheet(t('permSlip') + ' · ' + s.title, [h('p', null, slipHead(s)), s.details ? h('p', null, s.details) : null, h('p', null, t('slipCounts', c)),
      g.Print.table([t('student'), t('class'), t('answer')], list.map(k => { const a = answerOf(s, k.id); return [k.name, classOf(k), a ? t('o_' + a.answer) : '—']; }))].filter(Boolean), {});
  }
  function slipBox(s) {
    const box = h('div', { class: 'stack' });
    const paint = () => {
      const list = askedOf(s);
      clear(box).append(h('p', { class: 'muted' }, slipHead(s)), s.details ? h('p', { dir: 'auto' }, s.details) : '', h('p', { class: 'note', id: 'slipCounts' }, t('slipCounts', counts(s, list))),
        h('div', { class: 'rows' }, list.slice(0, 300).map(k => h('div', { class: 'row static', 'data-kid': k.id }, avatar(k, '🧒'), h('span', { class: 'grow' }, h('strong', null, k.name), h('small', null, classOf(k))),
          answerButtons(s, k.id, paint, Sc().can('slip_answers', 'c') && live())))));
    };
    paint();
    const mine = boss() || s.by_user === Auth.user.id;
    const m = modal({ icon: '🎟️', title: s.title, body: box, actions: [
      mine && Sc().can('slips', 'u') && live() ? { icon: '✏️', label: t('edit'), kind: 'soft', run: () => { Sc().edit('slips', s, redraw); } } : null,
      mine && Sc().can('slips', 'd') && live() ? { icon: '🗑️', label: t('delete'), kind: 'danger', id: 'slipDel', run: () => { Sc().removeFlow('slips', s, () => { m.close(); redraw(); }); return false; } } : null,
      { icon: '🖨️', label: t('print'), kind: 'soft', run: () => { printSlip(s); return false; } },
      { icon: '👍', label: t('ok'), kind: 'soft', run: () => { setTimeout(redraw, 0); } }].filter(Boolean) });
  }
  function slips(root) {
    if (family()) return Sc().shell(root, { title: t('permSlips'), icon: '🎟️', body: familySlips(redraw) });
    const list = DB.live('slips').sort((a, b) => String(b.date).localeCompare(a.date));
    Sc().shell(root, { title: t('permSlips'), icon: '🎟️', body: h('div', { class: 'stack' },
      Sc().can('slips', 'c') && live() ? h('div', { class: 'actions start' }, btn('➕', t('addNew', { what: t('permSlip') }), () => Sc().edit('slips', null, redraw), 'primary', { id: 'addSlip' })) : null,
      list.length ? h('div', { class: 'rows' }, list.map(s => h('button', { type: 'button', class: 'row', 'data-slip-card': s.id, onclick: () => { beep('click'); slipBox(s); } },
        h('span', { class: 'avatar', 'aria-hidden': 'true' }, '🎟️'), h('span', { class: 'grow' }, h('strong', null, s.title), h('small', null, slipHead(s)), h('small', null, t('slipCounts', counts(s, askedOf(s))))),
        h('span', { class: 'chip ' + (open(s) ? 'ok' : '') }, open(s) ? '⏳' : '✓')))) : empty(t('empty'), '🎟️')) });
  }
  /* slips a child's family has still to answer */
  const slipsWaiting = s => DB.live('slips').filter(x => inSlip(x, s) && open(x) && !answerOf(x, s.id));

  /* ---------- stars and house points ---------- */
  const HOUSES = ['h1', 'h2', 'h3', 'h4'];
  const FLAG = { h1: '🔴', h2: '🔵', h3: '🟢', h4: '🟡' };
  const houseName = c => String(DB.school().house_names || '').split(',').map(x => x.trim())[HOUSES.indexOf(c)] || t('o_' + c);
  const inYear = d => { const y = DB.year(); return !y || ((!y.start_date || d >= y.start_date) && (!y.end_date || d <= y.end_date)); };
  const starsOf = sid => DB.live('stars').filter(x => x.student_id === sid && inYear(x.date)).sort((a, b) => String(b.date).localeCompare(a.date) || String(b.created_at || '').localeCompare(a.created_at || ''));
  /* every house's points this year; a family reads them from the database's own total, which hides who got what */
  function totals() {
    const sum = { h1: 0, h2: 0, h3: 0, h4: 0 };
    const rows = DB.remote && family() ? (DB.cache.house_scores || []).filter(x => inYear(x.date))
      : DB.live('stars').filter(x => inYear(x.date)).map(x => ({ house: x.house || stu(x.student_id).house, points: x.points }));
    for (const x of rows) if (x.house in sum) sum[x.house] += Number(x.points) || 0;
    return sum;
  }
  function scoreboard() {
    const sum = totals(), top = Math.max(0, ...Object.values(sum));
    return h('div', { class: 'houses', id: 'houses' }, HOUSES.map(c => h('div', { class: 'house ' + c, 'data-house': c },
      h('span', { class: 'hn' }, FLAG[c] + ' ' + houseName(c)), h('b', null, String(sum[c]), top && sum[c] === top ? h('span', { class: 'crown', 'aria-hidden': 'true' }, ' 👑') : null),
      h('span', { class: 'track' }, h('span', { class: 'fill', style: 'width:' + (top ? Math.round(sum[c] * 100 / top) : 0) + '%' })))));
  }
  /* on the home page, once anybody has points */
  function homeBoard() {
    if (DB.pastYear() || !Sc().can('stars', 'r') || !Object.values(totals()).some(Boolean)) return null;
    return h('section', { class: 'panel board' }, h('h3', null, '🏆 ' + t('scoreboard')), scoreboard());
  }
  const WHY = ['whyHelped', 'whyWork', 'whyTime', 'whyNeat', 'whyBrave'];
  function starForm(title, o, done) {
    const input = h('input', { type: 'text', maxLength: 100, id: 'starWhy', placeholder: t('reason'), 'aria-label': t('reason') });
    const points = o.house ? h('input', { type: 'text', inputMode: 'numeric', maxLength: 3, value: '5', id: 'starPoints', 'aria-label': t('points'), oninput: e => { e.target.value = e.target.value.replace(/\D/g, ''); } }) : null;
    const house = o.house ? h('select', { id: 'starHouse', 'aria-label': t('house') }, HOUSES.map(c => h('option', { value: c }, FLAG[c] + ' ' + houseName(c)))) : null;
    modal({ icon: '⭐', title, body: h('div', { class: 'stack' }, house, points,
      h('div', { class: 'chips pick' }, WHY.map(k => h('button', { type: 'button', class: 'chip', onclick: () => { beep('click'); input.value = t(k); } }, t(k)))), input),
      actions: [{ icon: '↩️', label: t('cancel') }, { icon: '⭐', label: o.house ? t('save') : t('giveStar'), kind: 'primary', id: 'starOk', run: async () => {
        const reason = input.value.trim();
        const n = o.house ? Number(points.value) : 1;
        if (!reason || !n || n > 100) { (reason ? points : input).focus(); beep('err'); return false; }
        await DB.insert('stars', { student_id: o.student ? o.student.id : null, house: o.house ? house.value : (o.student.house || null), points: n, reason, date: U.today() }, { quiet: true });
        confetti(); beep('win'); toast(o.student ? t('gotStar', { name: first(o.student) }) : t('saved'), '⭐');
        done();
      } }] });
  }
  /* every child without a house gets one, the houses kept even */
  async function giveHouses() {
    const size = { h1: 0, h2: 0, h3: 0, h4: 0 };
    const all = DB.live('students').filter(s => s.section_id);
    for (const s of all) if (s.house in size) size[s.house]++;
    const need = all.filter(s => !(s.house in size)).sort((a, b) => classOf(a).localeCompare(classOf(b), undefined, { numeric: true }) || (a.roll_no || 999) - (b.roll_no || 999));
    await DB.batch(async () => {
      for (const s of need) {
        const c = HOUSES.reduce((x, y) => (size[y] < size[x] ? y : x));
        size[c]++;
        await DB.update('students', s.id, { house: c }, { quiet: true });
      }
    });
    celebrate(t('housesGiven', { n: all.length }), '', '🏆');
  }
  function renameHouses() {
    const boxes = HOUSES.map(c => h('input', { type: 'text', maxLength: 18, value: houseName(c), 'data-name': c, 'aria-label': t('o_' + c) }));
    modal({ icon: '🏆', title: t('houses'), body: h('div', { class: 'stack' }, boxes.map((b, i) => h('label', { class: 'findbox' }, icon(FLAG[HOUSES[i]]), b))), actions: [{ icon: '↩️', label: t('cancel') }, { icon: '💾', label: t('save'), kind: 'primary', id: 'houseSave', run: async () => {
      await DB.saveSchool({ house_names: boxes.map((b, i) => b.value.replace(/,/g, ' ').trim() || t('o_' + HOUSES[i])).join(',') });
      saved(); redraw();
    } }] });
  }
  function stars(root) {
    if (family()) {
      return Sc().shell(root, { title: t('stars'), icon: '⭐', body: h('div', { class: 'stack' }, scoreboard(), children().map(s => {
        const got = starsOf(s.id);
        return h('section', { class: 'panel', 'data-stars': s.id }, h('h3', null, '🧒 ' + first(s), h('small', null, ' · ⭐ ' + got.length + (s.house ? ' · ' + houseName(s.house) : ''))),
          got.length ? h('div', { class: 'rows' }, got.slice(0, 30).map(x => h('div', { class: 'row static' }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, '⭐'), h('span', { class: 'grow' }, h('strong', { dir: 'auto' }, x.reason), h('small', null, date(x.date)))))) : h('p', { class: 'muted' }, t('noStars')));
      })) });
    }
    const list = mySections();
    let section = (list.find(s => s.id === pick.stars) || list[0] || {}).id;
    const may = Sc().can('stars', 'c') && live();
    const board = h('div'), kidsBox = h('div'), recent = h('div');
    const paint = () => {
      clear(board).append(scoreboard());
      const here = section ? M().studentsIn(section) : [];
      clear(kidsBox).append(here.length ? h('div', { class: 'rows' }, here.map(s => {
        const n = starsOf(s.id).length;
        return h('div', { class: 'row static', 'data-kid': s.id }, avatar(s, '🧒'), h('span', { class: 'grow' }, h('strong', null, s.name), h('small', null, [s.house ? FLAG[s.house] + ' ' + houseName(s.house) : '', n ? '⭐ ' + n : ''].filter(Boolean).join(' · '))),
          may ? btn('⭐', t('giveStar'), () => starForm(s.name, { student: s }, paint), 'soft small', { 'data-star': s.id }) : null);
      })) : empty(t('empty')));
      const last = DB.live('stars').filter(x => inYear(x.date)).sort((a, b) => String(b.created_at || b.date).localeCompare(a.created_at || a.date)).slice(0, 8);
      clear(recent).append(last.length ? h('div', { class: 'rows' }, last.map(x => h('div', { class: 'row static', 'data-given': x.id }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, x.student_id ? '⭐' : FLAG[x.house] || '🏆'),
        h('span', { class: 'grow' }, h('strong', { dir: 'auto' }, x.student_id ? stu(x.student_id).name : houseName(x.house) + ' +' + x.points), h('small', null, x.reason + ' · ' + date(x.date))),
        live() && (boss() || x.by_user === Auth.user.id) && Sc().can('stars', 'd') ? ibtn('🗑️', t('delete') + ' ' + x.reason, async () => {
          if (!(await confirm(t('deleteAsk', { name: x.reason }), ''))) return;
          await DB.remove('stars', x.id); beep('del'); paint();
        }) : null))) : '');
    };
    const lacking = boss() && live() && DB.live('students').some(s => s.section_id && !s.house);
    const tools = may ? h('div', { class: 'actions start wrap' }, btn('🏆', t('housePointsBtn'), () => starForm(t('housePointsBtn'), { house: true }, paint), 'soft', { id: 'housePoints' }),
      lacking ? btn('🎽', t('giveHouses'), async () => { await giveHouses(); redraw(); }, 'primary', { id: 'giveHouses' }) : null,
      boss() ? btn('✏️', t('houses'), renameHouses, 'soft', { id: 'renameHouses' }) : null) : null;
    const picker = list.length ? M().sectionPicker(section, v => { section = v; pick.stars = v; paint(); }, 'starSec', list) : null;
    paint();
    Sc().shell(root, { title: t('stars'), icon: '⭐', body: h('div', { class: 'stack' }, board, tools, h('div', { class: 'tools' }, picker), kidsBox, recent) });
  }

  /* ---------- a teacher is away: who takes the periods ---------- */
  const periodOf = id => DB.get('periods', id) || {};
  const overlaps = (a, b) => String(a.start_time) < String(b.end_time) && String(b.start_time) < String(a.end_time);
  const slotsToday = () => { const day = String(C.weekdayOf(U.today())); return DB.live('timetable').filter(x => String(x.day) === day && x.teacher_id && !periodOf(x.period_id).is_break); };
  function awayToday() {
    const d = U.today();
    const ids = new Set(DB.where('staff_attendance', { date: d }).filter(a => a.status === 'A' || a.status === 'L').map(a => a.staff_id));
    for (const l of DB.live('leaves')) if (l.person === 'staff' && l.status === 'approved' && l.from_date <= d && l.to_date >= d) ids.add(l.staff_id);
    return ids;
  }
  /* the periods handed to this person today */
  const takenBy = staff => DB.live('arrangements').filter(a => a.date === U.today() && a.teacher_id === staff);
  function arrange(root) {
    const off = M().holidayName(U.today(), { staff: true });
    const away = awayToday();
    const slots = slotsToday();
    const gone = DB.live('staff').filter(s => away.has(s.id) && slots.some(x => x.teacher_id === s.id));
    const teachers = DB.live('staff').filter(s => s.kind === 'teacher' && !away.has(s.id));
    const body = h('div', { class: 'stack' });
    const paint = () => {
      const rows = DB.live('arrangements').filter(a => a.date === U.today());
      /* who already has a class at that hour, today */
      const busyAt = (staff, p) => slots.some(x => x.teacher_id === staff && overlaps(periodOf(x.period_id), p))
        || rows.some(a => a.teacher_id === staff && overlaps(periodOf(a.period_id), p));
      const load = staff => slots.filter(x => x.teacher_id === staff).length + rows.filter(a => a.teacher_id === staff).length;
      clear(body).append(...gone.map(who => h('section', { class: 'panel away', 'data-away': who.id },
        h('h3', null, '🚫 ' + t('arrangementFor', { name: who.name })),
        h('div', { class: 'rows' }, slots.filter(x => x.teacher_id === who.id).sort((a, b) => String(periodOf(a.period_id).start_time).localeCompare(periodOf(b.period_id).start_time)).map(x => {
          const p = periodOf(x.period_id);
          const had = rows.find(a => a.section_id === x.section_id && a.period_id === x.period_id);
          const free = teachers.filter(s => (had && had.teacher_id === s.id) || !busyAt(s.id, p)).sort((a, b) => load(a.id) - load(b.id) || a.name.localeCompare(b.name));
          const sel = h('select', { 'data-slot': x.section_id + ':' + x.period_id, 'aria-label': t('freeTeachers', { n: free.length }), disabled: !live() },
            h('option', { value: '' }, '— ' + t('freeTeachers', { n: free.length }) + ' —'), free.map(s => h('option', { value: s.id }, s.name + ' (' + load(s.id) + ')')));
          sel.value = had ? had.teacher_id : '';
          sel.addEventListener('change', async () => {
            try {
              if (!sel.value) { if (had) await DB.remove('arrangements', had.id, { quiet: true }); }
              else if (had) await DB.update('arrangements', had.id, { teacher_id: sel.value });
              else await DB.insert('arrangements', { date: U.today(), section_id: x.section_id, period_id: x.period_id, absent_id: who.id, teacher_id: sel.value }, { quiet: true });
              beep('ok'); if (sel.value) toast(t('arranged'), '✅');
            } catch (e) { oops(t('oops'), e.message); }
            paint();
          });
          return h('div', { class: 'row static arrange' + (had ? ' done' : '') }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, had ? '✅' : '⏳'),
            h('span', { class: 'grow' }, h('strong', null, String(p.start_time).slice(0, 5) + ' · ' + M().sectionName(x.section_id)), h('small', null, [p.name, (DB.get('subjects', x.subject_id) || {}).name].filter(Boolean).join(' · '))), sel);
        })))));
      if (!gone.length) body.append(empty(off ? t('closedToday', { name: off }) : t('noAbsent'), '😊'));
    };
    paint();
    Sc().shell(root, { title: t('arrangement'), icon: '🔁', body });
  }

  /* ---------- filling the forms ---------- */
  const hooks = () => g.Screens.HOOKS;
  hooks().diary = { fill: (values, rec) => { if (!rec) values.from_name = Auth.user.name; } };
  hooks().early_pickups = {
    defaults: () => {
      const mine = family() ? children() : [];
      const p = Auth.user.guardian_id ? DB.get('guardians', Auth.user.guardian_id) : null;
      return Object.assign({}, mine.length === 1 ? { student_id: mine[0].id } : {}, p ? { who: p.name, mobile: p.mobile || '' } : {});
    },
    check: (v, rec) => (!rec && v.date < U.today() ? t('errPastDay') : '')
  };
  hooks().slips = { check: v => (v.last_date && v.date && v.last_date > v.date ? t('errLastDate') : '') };
  g.Screens.EXTRA.early_pickups = earlyActions;

  /* ---------- the syllabus: the chapters of each subject, and which of them a class has been taught ---------- */
  const chaptersOf = (classId, subjectId) => DB.live('chapters').filter(x => x.class_id === classId && x.subject_id === subjectId).sort((a, b) => (a.no || 0) - (b.no || 0));
  const doneRow = (chapterId, sectionId) => DB.live('chapter_done').find(x => x.chapter_id === chapterId && x.section_id === sectionId);
  const taught = (chapterId, sectionId) => { const r = doneRow(chapterId, sectionId); return !!r && inYear(r.date); };
  /* the subjects of a class: those with chapters, marks settings or periods; all of them when nothing says */
  const subjectsFor = (classId, sectionId) => {
    const ids = new Set(DB.live('class_subjects').filter(r => r.class_id === classId).map(r => r.subject_id));
    DB.live('timetable').filter(x => x.section_id === sectionId && x.subject_id).forEach(x => ids.add(x.subject_id));
    DB.live('chapters').filter(x => x.class_id === classId).forEach(x => ids.add(x.subject_id));
    const all = Sc().sortRows('subjects', DB.live('subjects')), some = all.filter(x => ids.has(x.id));
    return some.length ? some : all;
  };
  const progress = (list, sectionId) => {
    const done = list.filter(c => taught(c.id, sectionId)).length;
    return h('span', { class: 'syl-bar' }, h('span', { class: 'progress', 'aria-hidden': 'true' }, h('span', { class: 'fill', style: 'width:' + (list.length ? Math.round(100 * done / list.length) : 0) + '%' })),
      h('small', null, t('taughtN', { n: done, total: list.length })));
  };
  const subjectName = s => g.I18N.tv(s.name);
  function syllabus(root) {
    const done = body => Sc().shell(root, { title: t('syllabus'), icon: '📑', body });
    if (family()) {
      const kids = children();
      const panels = kids.map(k => {
        const cls = (DB.get('sections', k.section_id) || {}).class_id;
        const rows = subjectsFor(cls, k.section_id).map(s => ({ s, list: chaptersOf(cls, s.id) })).filter(x => x.list.length);
        if (!rows.length) return null;
        return h('section', { class: 'panel', 'data-syl': k.id }, kids.length > 1 ? h('h3', null, '🧒 ' + first(k)) : null,
          h('div', { class: 'rows' }, rows.map(({ s, list }) => h('button', { type: 'button', class: 'row', 'data-sub': s.id, onclick: () => {
            beep('click');
            modal({ icon: '📑', title: subjectName(s), body: h('div', { class: 'rows' }, list.map(c => h('div', { class: 'row static' + (taught(c.id, k.section_id) ? ' ticked' : '') },
              h('span', { class: 'avatar', 'aria-hidden': 'true' }, taught(c.id, k.section_id) ? '✅' : '⬜'), h('span', { class: 'grow' }, h('strong', null, (c.no ? c.no + '. ' : '') + c.title))))) });
          } }, h('span', { class: 'grow' }, h('strong', null, subjectName(s)), progress(list, k.section_id))))));
      }).filter(Boolean);
      return done(panels.length ? h('div', { class: 'stack' }, panels) : empty(t('noChapters')));
    }
    const list = mySections();
    if (!list.length) return done(empty(t('noClassGiven')));
    let section = (list.find(s => s.id === pick.syl) || list[0]).id, subject = pick.sylSub || '';
    const box = h('div', { class: 'stack' });
    const may = () => Sc().can('chapter_done', 'c') && live();
    const tick = async c => {
      const row = doneRow(c.id, section);
      try {
        if (row && inYear(row.date)) await DB.remove('chapter_done', row.id, { quiet: true });
        else if (row) await DB.update('chapter_done', row.id, { date: U.today() }, { quiet: true });
        else await DB.insert('chapter_done', { chapter_id: c.id, section_id: section, date: U.today() }, { quiet: true });
        beep('ok');
      } catch (e) { oops(t('oops'), e.message); }
      paint();
    };
    const addMany = (cls, sub) => {
      const text = h('textarea', { id: 'chapterLines', rows: 8, maxlength: 4000, 'aria-label': t('addChapters') });
      modal({ icon: '📑', title: t('addChapters'), body: h('div', { class: 'stack' }, h('p', { class: 'note' }, t('chaptersHint')), text),
        actions: [{ icon: '✅', label: t('save'), kind: 'primary', id: 'chaptersSave', run: async () => {
          const lines = text.value.split('\n').map(x => x.trim().slice(0, 100)).filter(Boolean).slice(0, 60);
          if (!lines.length) return false;
          const from = Math.max(0, ...chaptersOf(cls, sub).map(c => c.no || 0));
          try { await DB.insertMany('chapters', lines.map((title, i) => ({ class_id: cls, subject_id: sub, no: Math.min(200, from + i + 1), title }))); saved(); }
          catch (e) { oops(t('oops'), e.message); return false; }
          paint();
        } }] });
    };
    const drop = async c => {
      if (!(await confirm(t('delete'), c.title, { icon: '🗑️', yes: t('delete'), danger: true }))) return;
      try { await DB.remove('chapters', c.id, { quiet: true }); } catch (e) { oops(t('oops'), e.message); }
      paint();
    };
    const paint = () => {
      const cls = (DB.get('sections', section) || {}).class_id, subs = subjectsFor(cls, section);
      if (!subs.some(s => s.id === subject)) subject = (subs.find(s => chaptersOf(cls, s.id).length) || subs[0] || {}).id || '';
      const chapters = chaptersOf(cls, subject);
      clear(box);
      if (!subs.length) return box.append(empty(t('noChapters')));
      box.append(h('div', { class: 'chips pick' }, subs.map(s => h('button', { type: 'button', class: 'chip' + (s.id === subject ? ' on' : ''), 'data-sylsub': s.id, 'aria-pressed': String(s.id === subject),
        onclick: () => { subject = s.id; pick.sylSub = s.id; beep('click'); paint(); } }, subjectName(s)))));
      if (chapters.length) box.append(h('p', { class: 'center' }, progress(chapters, section)));
      box.append(chapters.length ? h('div', { class: 'rows' }, chapters.map(c => {
        const on = taught(c.id, section);
        return h('div', { class: 'row static chapter' + (on ? ' ticked' : ''), 'data-chapter': c.id },
          h('button', { type: 'button', class: 'tickbox', 'aria-pressed': String(on), 'aria-label': t('markTaught', { title: c.title }), disabled: !may(), onclick: () => tick(c) }, on ? '✅' : '⬜'),
          h('span', { class: 'grow' }, h('strong', null, (c.no ? c.no + '. ' : '') + c.title), on ? h('small', null, date(doneRow(c.id, section).date)) : null),
          Sc().can('chapters', 'd') && live() ? ibtn('🗑️', t('delete'), () => drop(c), '', { 'data-drop': c.id }) : null);
      })) : empty(t('noChapters')));
      if (Sc().can('chapters', 'c') && live() && subject) box.append(h('div', { class: 'actions' }, btn('➕', t('addChapters'), () => addMany(cls, subject), 'primary', { id: 'addChapters' })));
    };
    const picker = M().sectionPicker(section, v => { section = v; pick.syl = v; paint(); }, 'sylSec', list);
    paint();
    done(h('div', { class: 'stack' }, h('div', { class: 'tools' }, picker), box));
  }

  /* ---------- photos of school events ---------- */
  const photosOf = ev => g.Files.of('gallery', ev.id);
  const mayAddPhotos = () => live() && ['super_admin', 'admin', 'teacher', 'staff'].includes(role());
  const mayDropPhoto = f => live() && (boss() || role() === 'teacher' || (role() === 'staff' && f.by_user === Auth.user.id));
  /* a phone photo is far larger than a screen needs: it is made smaller before it is sent */
  const smaller = file => new Promise(res => {
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) return res(file);
    const link = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = h('canvas', { width: Math.max(1, Math.round(img.width * k)), height: Math.max(1, Math.round(img.height * k)) }), x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      x.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(link);
      c.toBlob(b => res(b && b.size < file.size ? new File([b], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file), 'image/jpeg', 0.8);
    };
    img.onerror = () => { URL.revokeObjectURL(link); res(file); };
    img.src = link;
  });
  const thumb = (f, cls) => {
    const img = h('img', { class: cls, alt: f.name, loading: 'lazy' });
    g.Files.url(f).then(u => { if (u) img.src = u; }, () => {});
    return img;
  };
  const eventTitle = e => g.I18N.tv(e.title);
  function album(ev, done) {
    const grid = h('div', { class: 'photos' });
    const paint = () => {
      clear(grid).append(...photosOf(ev).map(f => h('figure', { 'data-photo': f.id },
        h('button', { type: 'button', class: 'plain', 'aria-label': f.name, onclick: () => { beep('click'); g.Files.view(f); } }, thumb(f, 'photo')),
        mayDropPhoto(f) ? ibtn('🗑️', t('delete'), async () => {
          if (!(await confirm(t('delete'), f.name, { icon: '🗑️', yes: t('delete'), danger: true }))) return;
          try { await g.Files.remove(f); } catch (e) { oops(t('oops'), e.message); }
          paint(); done();
        }) : null)));
    };
    paint();
    modal({ icon: '📸', title: eventTitle(ev), body: h('div', { class: 'stack' }, h('p', { class: 'center muted' }, date(ev.date)), grid), wide: true,
      actions: [mayAddPhotos() ? { icon: '📷', label: t('addPhotos'), kind: 'primary', run: () => { pickPhotos(ev, done); } } : null, { icon: '👍', label: t('ok'), kind: 'soft' }].filter(Boolean) });
  }
  function pickPhotos(ev, done) {
    const input = h('input', { type: 'file', multiple: true, accept: 'image/*', id: 'photoFiles' });
    const title = h('input', { type: 'text', maxlength: 80, id: 'albumName', placeholder: t('newEvent') });
    const recent = Sc().scoped('events', DB.live('events')).filter(e => e.kind !== 'working').sort((a, b) => String(b.date).localeCompare(a.date)).slice(0, 40);
    const select = h('select', { id: 'albumEvent', 'aria-label': t('pickEvent'), onchange: () => { title.hidden = select.value !== ''; } },
      h('option', { value: '' }, '➕ ' + t('newEvent')), recent.map(e => h('option', { value: e.id }, eventTitle(e) + ' · ' + date(e.date))));
    if (ev) { select.value = ev.id; title.hidden = true; }
    modal({ icon: '📷', title: t('addPhotos'), body: h('div', { class: 'stack' }, h('label', { class: 'field' }, h('span', null, t('pickEvent')), select), title, h('p', { class: 'note' }, t('photosHint')), input),
      actions: [{ icon: '⬆️', label: t('upload'), kind: 'primary', id: 'photoSave', run: async () => {
        const files = [...input.files].slice(0, 40);
        if (!files.length) return false;
        if (!select.value && title.value.trim().length < 3) { title.focus(); return false; }
        const ride = g.Doodles.bus(t('uploading'));
        try {
          const id = select.value || (await DB.insert('events', { title: title.value.trim().slice(0, 80), date: U.today(), kind: 'event', audience: 'all' })).id;
          for (const f of files) await g.Files.save(await smaller(f), { area: 'gallery', ref_id: id });
          confetti(); beep('win'); toast(t('photosN', { n: files.length }), '📸');
        } catch (e) { oops(t('oops'), e.message); return false; }
        finally { ride.close(); }
        done();
      } }] });
  }
  function gallery(root) {
    const box = h('div', { class: 'stack' });
    const paint = () => {
      const events = Sc().scoped('events', DB.live('events')).filter(e => photosOf(e).length).sort((a, b) => String(b.date).localeCompare(a.date));
      clear(box);
      if (mayAddPhotos()) box.append(h('div', { class: 'actions' }, btn('📷', t('addPhotos'), () => pickPhotos(null, paint), 'primary', { id: 'addPhotos' })));
      box.append(events.length ? h('div', { class: 'albums' }, events.map(e => h('button', { type: 'button', class: 'album', 'data-album': e.id, onclick: () => { beep('click'); album(e, paint); } },
        thumb(photosOf(e)[0], 'cover'), h('strong', null, eventTitle(e)), h('small', null, date(e.date) + ' · ' + t('photosN', { n: photosOf(e).length }))))) : empty(t('noPhotos'), '📸'));
    };
    paint();
    Sc().shell(root, { title: t('gallery'), icon: '📸', body: box });
  }

  /* ---------- today's own work, for a teacher and for the office ---------- */
  function jobs() {
    const me = Auth.user.staff_id, today = U.today(), list = [], M = g.Modules, can = (e, a) => Sc().can(e, a);
    const add = (id, ic, text, done, go) => list.push({ id, ic, text, done, go });
    if (role() === 'teacher' && me) {
      const off = M.holidayName(today, { staff: true });
      if (!off) for (const sec of DB.live('sections').filter(x => x.teacher_id === me)) {
        const kids = new Set(M.studentsIn(sec.id).map(x => x.id));
        if (kids.size) add('att', '🙋', t('todoAttendance', { cls: M.sectionName(sec.id) }), DB.live('student_attendance').some(a => a.date === today && kids.has(a.student_id)), 'do-attendance');
      }
      const slots = DB.live('timetable').filter(x => x.teacher_id === me && x.subject_id && x.section_id);
      if (!off && slots.length) add('hw', '✏️', t('todoHomework'), DB.live('homework').some(w => w.assigned === today && (w.teacher_id === me || w.by_user === Auth.user.id)), 'list-homework');
      /* papers of the last month whose marks are not in yet */
      const from = U.ymd(new Date(Date.now() - 30 * 864e5)), seen = new Set();
      let papers = 0, waiting = 0;
      for (const slot of slots) {
        const key = slot.section_id + '|' + slot.subject_id;
        if (seen.has(key)) continue;
        seen.add(key);
        const cls = (DB.get('sections', slot.section_id) || {}).class_id;
        for (const e of DB.live('exam_schedule').filter(x => x.class_id === cls && x.subject_id === slot.subject_id && x.date >= from && x.date < today)) {
          const kids = M.studentsIn(slot.section_id).filter(k => M.takesSubject(k, cls, e.subject_id));
          if (!kids.length) continue;
          const ids = new Set(kids.map(k => k.id));
          papers++;
          if (!DB.live('marks').some(m => m.exam_type_id === e.exam_type_id && m.subject_id === e.subject_id && ids.has(m.student_id))) waiting++;
        }
      }
      if (papers) add('marks', '💯', waiting ? t('todoMarks', { n: waiting }) : t('todoMarksDone'), !waiting, 'do-marks');
      const extra = takenBy(me, today).length;
      if (extra) add('extra', '🔁', t('todoExtra', { n: extra }), null, 'home');
    }
    if (role() === 'staff') {
      if (g.Money.mayConfirm()) { const n = g.Money.waitingCount(); add('pay', '💰', t('todoPayments', { n }), !n, 'do-paywait'); }
      if (can('enquiries', 'r')) {
        const n = DB.live('enquiries').filter(x => (x.status === 'new' || x.status === 'followup') && x.followup && x.followup <= today).length;
        add('enq', '📞', t('todoEnquiries', { n }), !n, 'list-enquiries');
      }
      const asked = can('requests', 'r') ? g.Requests.waitingCount() : 0;
      if (asked || Auth.user.admission_cell) add('req', '📝', t('todoApprovals', { n: asked }), !asked, 'do-approvals');
      const certs = can('certificates', 'r') ? DB.live('certificates').filter(c => c.status === 'requested').length : 0;
      if (certs) add('cert', '📜', t('todoCerts', { n: certs }), false, 'list-certificates');
    }
    return list;
  }

  function todo() {
    if (DB.pastYear()) return null;
    const list = jobs();
    if (!list.length) return null;
    const tasks = list.filter(x => x.done !== null), left = tasks.filter(x => !x.done).length;
    /* the first time in a day that nothing is left, a small cheer */
    const key = 'allDone:' + Auth.user.id;
    if (tasks.length && !left && DB.meta(key, '') !== U.today()) { DB.setMeta(key, U.today()); setTimeout(() => { confetti(); beep('ok'); }, 250); }
    return h('section', { class: 'panel todo', id: 'todo' }, h('h3', null, '📋 ' + t('todaysWork'), tasks.length ? h('small', null, ' · ' + t('doneOf', { n: tasks.length - left, total: tasks.length })) : null),
      tasks.length && !left ? h('p', { class: 'center cheer' }, '🎉 ' + t('allDone')) : null,
      h('div', { class: 'rows' }, list.map(x => h('button', { type: 'button', class: 'row' + (x.done ? ' ticked' : ''), 'data-job': x.id, onclick: () => { beep('click'); g.App.go(x.go); } },
        h('span', { class: 'avatar', 'aria-hidden': 'true' }, x.done ? '✅' : x.ic), h('span', { class: 'grow' }, h('strong', null, x.text)), h('span', { class: 'go', 'aria-hidden': 'true' }, '›')))));
  }

  /* ---------- privacy: what the school keeps, a parent's yes, a copy of one's own records, and asking to delete ---------- */
  /* a parent's yes: ticked on the admission form, or given here */
  const agreed = s => (s.consent ? s.consent_date || true : (DB.where('consents', { student_id: s.id })[0] || {}).date || null);
  function privacyNotice(school) {
    const s = school || DB.school();
    const who = s.privacy_contact || [s.principal, s.phone].filter(Boolean).join(' · ') || s.name;
    return h('div', { class: 'stack' }, h('ul', { class: 'plain' }, ['privacyWhat', 'privacyWhy', 'privacyWho', 'privacyKeep', 'privacyRights'].map(k => h('li', null, t(k)))),
      h('p', { class: 'note' }, t('privacyAsk', { who })));
  }
  /* everything the app holds about one child that this login may see, as a page that opens in any browser */
  function myData(kid) {
    const skip = ['student_id', 'session_id', 'by_user', 'photo'];
    const cols = e => S.E[e].fields.filter(f => !f.hidden && f.type !== 'image' && !skip.includes(f.n) && g.SCHEMA.mayField(Auth.user, e, f));
    const cell = (e, f, row) => String(g.UI.show(e, f.n, row) || '');
    const record = (e, row) => h('table', null, h('tbody', null, cols(e).filter(f => cell(e, f, row)).map(f => h('tr', null, h('th', null, g.UI.fieldLabel(f)), h('td', null, cell(e, f, row))))));
    const list = (e, rows) => { const used = cols(e).filter(f => rows.some(r => cell(e, f, r))); return h('table', null, h('thead', null, h('tr', null, used.map(f => h('th', null, g.UI.fieldLabel(f))))),
      h('tbody', null, rows.map(r => h('tr', null, used.map(f => h('td', null, cell(e, f, r))))))); };
    const parents = [kid.father_id, kid.mother_id, kid.local_guardian_id, kid.guardian_id].filter((id, i, all) => id && all.indexOf(id) === i).map(id => DB.get('guardians', id)).filter(Boolean);
    const parts = [h('h1', null, DB.school().name), h('h2', null, kid.name + ' · ' + date(U.today())), h('h3', null, t('students')), record('students', kid)];
    for (const p of parents) parts.push(h('h3', null, p.name), record('guardians', p));
    for (const [e, def] of Object.entries(S.E)) {
      if (['students', 'files', 'users'].includes(e) || !def.fields.some(f => f.n === 'student_id') || !Sc().can(e, 'r')) continue;
      const rows = Sc().scoped(e, DB.live(e)).filter(x => x.student_id === kid.id).sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
      if (rows.length) parts.push(h('h3', null, t(def.label)), list(e, rows));
    }
    const page = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + t('downloadMine').replace(/[<&]/g, '') + '</title>' +
      '<style>body{font:14px/1.4 system-ui,"Noto Sans",sans-serif;margin:16px}table{border-collapse:collapse;margin:0 0 16px;max-width:100%}td,th{border:1px solid #99a;padding:4px 8px;text-align:start;vertical-align:top}h3{border-bottom:2px solid #3d3b8e}</style>' +
      h('div', null, parts).outerHTML;
    g.Print.download('my-data-' + String(kid.adm_no || kid.id).replace(/[^A-Za-z0-9]+/g, '-') + '-' + U.today() + '.html', page, 'text/html;charset=utf-8');
  }
  function askDelete(kid, done) {
    const what = h('textarea', { rows: 4, maxlength: 500, id: 'eraseWhat' });
    modal({ icon: '🗑️', title: t('askDelete'), body: h('label', { class: 'field' }, h('span', null, t('deleteWhat')), what),
      actions: [{ icon: '↩️', label: t('cancel') }, { icon: '📨', label: t('send'), kind: 'primary', id: 'eraseSend', run: async () => {
        if (!what.value.trim()) { what.focus(); return false; }
        try { await DB.insert('complaints', { student_id: kid.id, title: t('eraseTitle'), body: what.value.trim(), status: 'open' }); }
        catch (e) { oops(t('oops'), e.message); return false; }
        toast(t('sentToAdmin'), '📨'); done();
      } }] });
  }
  function privacy(root) {
    const box = h('div', { class: 'stack' });
    const paint = () => {
      clear(box);
      box.append(h('section', { class: 'panel', id: 'notice' }, privacyNotice()));
      if (family()) for (const kid of children()) {
        const when = agreed(kid);
        const yes = role() === 'parent' && !when ? btn('👍', t('privacyAgree'), async () => {
          try { await DB.insert('consents', { student_id: kid.id, date: U.today(), given_by: Auth.user.name }); } catch (e) { return oops(t('oops'), e.message); }
          confetti(); beep('win'); paint();
        }, 'primary', { 'data-agree': kid.id }) : null;
        box.append(h('section', { class: 'panel', 'data-privacy': kid.id }, h('h3', null, first(kid)),
          h('p', null, when === true ? '✅ ' + t('parentConsent') : when ? '✅ ' + t('agreedOn', { date: date(when) }) : '⚠️ ' + t('noConsentYet')),
          h('div', { class: 'actions' }, yes, btn('⬇️', t('downloadMine'), () => myData(kid), '', { 'data-download': kid.id }),
            btn('✏️', t('correctMine'), () => g.App.go('student-' + kid.id)), btn('🗑️', t('askDelete'), () => askDelete(kid, paint), '', { 'data-erase': kid.id }))));
      }
      else if (boss() || role() === 'staff') {
        const kids = DB.live('students'), missing = kids.filter(s => !agreed(s));
        box.append(h('section', { class: 'panel', id: 'consentList' }, h('h3', null, '🔏 ' + t('consentOf', { n: kids.length - missing.length, total: kids.length })),
          missing.length ? h('div', { class: 'rows' }, missing.slice(0, 50).map(s => h('button', { type: 'button', class: 'row', onclick: () => { beep('click'); g.App.go('student-' + s.id); } },
            h('span', { class: 'avatar', 'aria-hidden': 'true' }, '⚠️'), h('span', { class: 'grow' }, h('strong', null, s.name), h('small', null, classOf(s))), h('span', { class: 'go', 'aria-hidden': 'true' }, '›')))) : null,
          boss() ? h('div', { class: 'actions' }, btn('🏫', t('privacyContact'), () => g.App.go('do-school'))) : null));
      }
    };
    paint();
    Sc().shell(root, { title: t('privacyTitle'), icon: '🔒', body: box });
  }

  g.Life = { privacyNotice, agreed, notesFor, unread, openDiary, readers, gateBox, earlyWaiting, slipsWaiting, homeBoard, scoreboard, houseName, starsOf, takenBy, todo };
  Object.assign(g.Modules, { diary, slips, stars, arrange, syllabus, gallery, privacy });
})(window);
