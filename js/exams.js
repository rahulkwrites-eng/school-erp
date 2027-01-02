/* exams.js - examinations. A bank of questions of every kind a paper asks; question papers made from it
   (sections, "OR" choices, Sets A, B and C and an answer key, for the school's printer); and online exams
   with a clock: the app marks what it can, a teacher reads the written answers, then the result goes out
   to the family and to the report card.
   A child never gets the right answers with the paper: they are kept in a table of their own (exam_keys),
   and the database shows it only after the result, if the school chose so. */
(function (g) {
  'use strict';
  const { h, btn, ibtn, clear, beep, modal, oops, confirm, toast, saved, avatar, icon, celebrate, shrink, title } = g.UI;
  const { t, tv } = g.I18N;
  const DB = g.DB, U = g.U, Auth = g.Auth, C = g.Calc;
  const Sc = () => g.Screens, M = () => g.Modules;

  const role = () => Auth.user.role;
  const family = () => role() === 'parent' || role() === 'student';
  const boss = () => role() === 'admin' || role() === 'super_admin';
  const can = (e, a) => g.SCHEMA.can(role(), e, a);
  const mine = x => boss() || x.by_user === Auth.user.id;
  const live = () => !DB.pastYear();
  const day = d => g.I18N.date(d, true);
  const subName = id => tv((DB.get('subjects', id) || {}).name || '');
  const classLabel = id => { const c = DB.get('classes', id); return c ? t('class') + ' ' + tv(c.name) : ''; };
  const examName = id => tv((DB.get('exam_types', id) || {}).name || '');
  const copy = x => JSON.parse(JSON.stringify(x === undefined ? null : x));
  /* saving as one types must not bring up the "saving" bus each time */
  const quietly = fn => (DB.remote && g.Remote.hush ? g.Remote.hush(fn) : fn());
  /* fresh copies of some lists from the server (what is already here will do if it cannot be reached) */
  const refresh = async tables => {
    if (!DB.remote) return;
    try { for (const x of tables) await DB.remote.reloadTable(x); } catch (e) { toast(t('errNetwork'), '📡'); }
  };
  const field = (label, el) => h('label', { class: 'field' }, h('span', null, label), el);
  const select = (id, options, value, attrs) => {
    const el = h('select', Object.assign({ id }, attrs || {}), options.map(([v, l]) => h('option', { value: v }, l)));
    el.value = value;
    return el;
  };
  const text = (attrs, value) => { const el = h('input', Object.assign({ type: 'text' }, attrs || {})); el.value = value === undefined || value === null ? '' : value; return el; };
  const area = (attrs, value) => { const el = h('textarea', attrs || {}); el.value = value || ''; return el; };

  /* ---------- the kinds of question ---------- */
  const KINDS = ['mcq', 'multi', 'ar', 'tf', 'blank', 'match', 'oneword', 'order', 'numeric', 'odd', 'vsa', 'sa', 'la', 'case', 'diagram', 'map'];
  const WRITTEN = ['vsa', 'sa', 'la', 'diagram', 'map'];
  const PART_KINDS = ['mcq', 'tf', 'blank', 'oneword', 'numeric', 'vsa', 'sa'];
  const MARKS = { mcq: 1, multi: 2, ar: 1, tf: 1, blank: 1, match: 4, oneword: 1, order: 2, numeric: 1, odd: 1, vsa: 2, sa: 3, la: 5, case: 4, diagram: 3, map: 3 };
  const FACE = { mcq: '🔘', multi: '☑️', ar: '🧩', tf: '✅', blank: '✏️', match: '🔗', oneword: '🔤', order: '🔢', numeric: '🧮', odd: '🕵️', vsa: '📝', sa: '📄', la: '📜', case: '📚', diagram: '🖼️', map: '🗺️' };
  const kindName = k => t('o_' + k);
  const written = k => WRITTEN.includes(k);
  const single = k => k === 'mcq' || k === 'odd';
  const arWords = () => [t('arA'), t('arB'), t('arC'), t('arD')];
  const tfWords = () => [t('trueWord'), t('falseWord')];
  const abc = i => String.fromCharCode(97 + i);
  const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii'];
  const subjectsOf = classId => Sc().sortRows('subjects', DB.live('subjects').filter(s => !s.grade_only && C.subjectFits(s, classId)));

  /* answers compared the way a person would: no capitals, extra spaces or full stop; Hindi digits as digits */
  const norm = s => String(s === undefined || s === null ? '' : s).toLowerCase().replace(/[०-९]/g, d => '०१२३४५६७८९'.indexOf(d))
    .replace(/\s+/g, ' ').trim().replace(/^["'“‘]+|["'”’]+$/g, '').replace(/[.!?,;:।]+$/, '').trim();
  const number = s => { const v = norm(s).replace(/(\d),(?=\d{2,3}(\D|$))/g, '$1').replace(/\s/g, ''); return /^[-+]?(\d+(\.\d*)?|\.\d+)$/.test(v) ? Number(v) : null; };
  const same = (a, b) => norm(a) === norm(b) || (number(a) !== null && number(a) === number(b));
  const half = n => Math.round(n * 2) / 2;

  /* a mix that comes out the same every time for the same seed: Set B stays Set B */
  function rng(seed) {
    let x = 2166136261;
    for (const c of String(seed)) x = Math.imul(x ^ c.codePointAt(0), 16777619);
    x = x >>> 0 || 1;
    return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  }
  function mix(list, seed) {
    const r = rng(seed), a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  /* the places 0…n-1 mixed, never left in order when there is more than one */
  function jumble(n, seed) {
    let out = mix([...Array(n).keys()], seed);
    if (n > 1 && out.every((v, i) => v === i)) out = out.slice(1).concat(out[0]);
    return out;
  }

  /* the right answer in words, for the key and for checking */
  function answerText(kind, b) {
    b = b || {};
    const opt = i => (b.options && b.options[i] !== undefined ? '(' + abc(i) + ') ' + b.options[i] : '');
    if (single(kind)) return opt(b.answer);
    if (kind === 'multi') return (b.answers || []).map(opt).join(', ');
    if (kind === 'ar') return b.answer >= 0 ? '(' + abc(b.answer) + ') ' + arWords()[b.answer] : '';
    if (kind === 'tf') return tfWords()[b.answer] || '';
    if (kind === 'blank' || kind === 'oneword') return (b.accept || []).join(' / ');
    if (kind === 'match') return (b.pairs || []).map(p => p[0] + ' → ' + p[1]).join('; ');
    if (kind === 'order') return (b.items || []).join(' → ');
    if (kind === 'numeric') return b.value === undefined ? '' : String(b.value) + (b.tolerance ? ' ± ' + b.tolerance : '');
    if (kind === 'case') return (b.parts || []).map((p, i) => '(' + ROMAN[i] + ') ' + answerText(p.qtype, p.body)).join('; ');
    return b.model || '';
  }

  /* a question with its answer, as the teacher sees it */
  function questionView(q) {
    const b = q.body || {}, out = h('div', { class: 'qview' });
    if (q.qtype === 'ar') out.append(h('p', { dir: 'auto' }, h('b', null, t('assertion') + ': '), q.question), h('p', { dir: 'auto' }, h('b', null, t('reason') + ': '), b.reason || ''));
    else out.append(h('p', { class: 'qtext', dir: 'auto' }, q.question));
    if (q.image) out.append(h('img', { class: 'qimg', src: q.image, alt: t('image') }));
    if (q.qtype === 'case') {
      out.append(h('p', { class: 'passage', dir: 'auto' }, b.passage || ''));
      (b.parts || []).forEach((p, i) => out.append(h('div', { class: 'qpart' }, h('small', { class: 'muted' }, '(' + ROMAN[i] + ') ' + kindName(p.qtype) + ' · ' + t('marksShort', { n: p.marks })), questionView(p))));
      return out;
    }
    if (single(q.qtype) || q.qtype === 'multi') {
      const right = i => (q.qtype === 'multi' ? (b.answers || []).includes(i) : b.answer === i);
      out.append(h('ul', { class: 'qopts' }, (b.options || []).map((o, i) => h('li', { class: right(i) ? 'right' : '', dir: 'auto' }, '(' + abc(i) + ') ' + o))));
    } else {
      const key = answerText(q.qtype, b);
      if (key) out.append(h('p', { class: 'keyline', dir: 'auto' }, '🔑 ', h('b', null, t(written(q.qtype) ? 'modelAnswer' : 'correctAnswer') + ': '), key));
    }
    return out;
  }

  /* ---------- writing one question ---------- */
  /* the part of the box that differs from kind to kind: {el, peek() what is typed, read() {body} or {error}} */
  function answerBox(kind, b, p) {
    const el = h('div', { class: 'stack' });
    if (single(kind) || kind === 'multi') {
      const many = kind === 'multi', name = 'r' + U.uid(), rows = [], list = h('div', { class: 'stack tight' });
      const add = (value, right) => {
        if (rows.length >= 6) return;
        const i = rows.length;
        const tick = h('input', { type: many ? 'checkbox' : 'radio', name, checked: !!right, 'aria-label': t('rightChoice') + ' · ' + t('choiceN', { n: i + 1 }), 'data-right': p + i });
        const box = text({ maxLength: 200, placeholder: t('choiceN', { n: i + 1 }), 'data-opt': p + i }, value);
        rows.push({ tick, box });
        list.append(h('label', { class: 'optline' }, tick, box));
      };
      const options = b.options && b.options.length ? b.options : ['', '', '', ''];
      const right = new Set(many ? (b.answers || (b.answer >= 0 ? [b.answer] : [])) : b.answer >= 0 ? [b.answer] : (b.answers || []).slice(0, 1));
      options.forEach((o, i) => add(o, right.has(i)));
      el.append(h('p', { class: 'muted' }, t(many ? 'tickAll' : 'tickRight')), list, btn('➕', t('addChoice'), () => add('', false), 'soft small'));
      const filled = () => rows.map(r => ({ v: r.box.value.trim(), on: r.tick.checked })).filter(r => r.v);
      const on = f => f.map((r, i) => (r.on ? i : -1)).filter(i => i >= 0);
      return {
        el,
        peek: () => { const f = filled(); return { options: f.map(r => r.v), answers: on(f), answer: on(f)[0] }; },
        read: () => {
          const f = filled(), ans = on(f);
          if (f.length < 2 || !ans.length) return { error: t('needChoices') };
          return { body: many ? { options: f.map(r => r.v), answers: ans } : { options: f.map(r => r.v), answer: ans[0] } };
        }
      };
    }
    if (kind === 'ar' || kind === 'tf') {
      const name = 'a' + U.uid(), words = kind === 'ar' ? arWords() : tfWords();
      const radios = words.map((w, i) => h('input', { type: 'radio', name, checked: b.answer === i, 'data-right': p + i }));
      const reason = kind === 'ar' ? area({ rows: 2, maxLength: 1000, 'data-reason': p }, b.reason) : null;
      if (reason) el.append(field(t('reason'), reason));
      el.append(h('p', { class: 'muted' }, t('tickRight')), ...words.map((w, i) => h('label', { class: 'optline' }, radios[i], h('span', null, w))));
      const got = () => radios.findIndex(r => r.checked);
      return {
        el,
        peek: () => Object.assign({ answer: got() >= 0 ? got() : undefined }, reason ? { reason: reason.value } : {}),
        read: () => {
          if (got() < 0 || (reason && !reason.value.trim())) return { error: t(reason ? 'needReason' : 'needAnswer') };
          return { body: reason ? { reason: reason.value.trim(), answer: got() } : { answer: got() } };
        }
      };
    }
    if (kind === 'blank' || kind === 'oneword') {
      const acc = text({ maxLength: 300, 'data-accept': p }, (b.accept || []).join(', '));
      el.append(field(t('acceptAnswers'), acc), h('p', { class: 'muted' }, t(kind === 'blank' ? 'blankHint' : 'acceptHint')));
      const list = () => acc.value.split(acc.value.includes('|') ? '|' : ',').map(x => x.trim()).filter(Boolean);
      return { el, peek: () => ({ accept: list() }), read: () => (list().length ? { body: { accept: list() } } : { error: t('needAnswer') }) };
    }
    if (kind === 'match') {
      const rows = [], list = h('div', { class: 'stack tight' });
      const add = pair => {
        if (rows.length >= 8) return;
        const i = rows.length;
        const l = text({ maxLength: 100, 'aria-label': t('columnA') + ' ' + (i + 1), 'data-left': p + i }, pair[0]);
        const r = text({ maxLength: 100, 'aria-label': t('columnB') + ' ' + (i + 1), 'data-pair': p + i }, pair[1]);
        rows.push({ l, r });
        list.append(h('div', { class: 'pairline' }, l, h('span', { 'aria-hidden': 'true' }, '↔'), r));
      };
      (b.pairs && b.pairs.length ? b.pairs : [['', ''], ['', ''], ['', ''], ['', '']]).forEach(add);
      el.append(h('p', { class: 'muted' }, t('matchHint')), h('div', { class: 'pairline head' }, h('b', null, t('columnA')), h('span'), h('b', null, t('columnB'))), list, btn('➕', t('addPair'), () => add(['', '']), 'soft small'));
      const got = () => rows.map(x => [x.l.value.trim(), x.r.value.trim()]).filter(x => x[0] || x[1]);
      return {
        el, peek: () => ({ pairs: got() }),
        read: () => { const f = got(); return f.length >= 2 && f.every(x => x[0] && x[1]) ? { body: { pairs: f } } : { error: t('needPairs') }; }
      };
    }
    if (kind === 'order') {
      const rows = [], list = h('div', { class: 'stack tight' });
      const add = value => {
        if (rows.length >= 8) return;
        const i = rows.length;
        const box = text({ maxLength: 120, 'aria-label': t('itemN', { n: i + 1 }), placeholder: t('itemN', { n: i + 1 }), 'data-item': p + i }, value);
        rows.push(box);
        list.append(h('div', { class: 'optline' }, h('b', null, (i + 1) + '.'), box));
      };
      (b.items && b.items.length ? b.items : ['', '', '', '']).forEach(add);
      el.append(h('p', { class: 'muted' }, t('orderHint')), list, btn('➕', t('addItem'), () => add(''), 'soft small'));
      const got = () => rows.map(x => x.value.trim()).filter(Boolean);
      return { el, peek: () => ({ items: got() }), read: () => (got().length >= 2 ? { body: { items: got() } } : { error: t('needItems') }) };
    }
    if (kind === 'numeric') {
      const v = text({ inputMode: 'decimal', maxLength: 20, 'data-value': p }, b.value);
      const tol = text({ inputMode: 'decimal', maxLength: 20 }, b.tolerance || '');
      el.append(h('div', { class: 'two' }, field(t('correctNumber'), v), field(t('tolerance'), tol)));
      return {
        el, peek: () => ({ value: number(v.value) === null ? undefined : number(v.value), tolerance: number(tol.value) || 0 }),
        read: () => {
          const n = number(v.value), d = tol.value.trim() ? number(tol.value) : 0;
          return n === null || d === null || d < 0 ? { error: t('needNumber') } : { body: { value: n, tolerance: d } };
        }
      };
    }
    if (kind === 'case') {
      const passage = area({ rows: 5, maxLength: 3000, 'data-passage': p }, b.passage);
      const parts = [], list = h('div', { class: 'stack' });
      const add = part => {
        if (parts.filter(x => !x.gone).length >= 8) return;
        const n = parts.length + 1;
        const kindSel = select(null, PART_KINDS.map(k => [k, FACE[k] + ' ' + kindName(k)]), part.qtype || 'mcq', { 'aria-label': t('type'), 'data-partkind': p + n });
        const marks = h('input', { type: 'number', min: 0.5, step: 0.5, max: 20, 'aria-label': t('marks'), class: 'mini' });
        marks.value = part.marks || MARKS[kindSel.value] || 1;
        const q = text({ maxLength: 500, 'aria-label': t('question'), placeholder: t('question'), 'data-partq': p + n }, part.question);
        const holder = h('div', { class: 'stack' });
        const one = { kindSel, marks, q, box: null, draft: copy(part.body) || {}, gone: false };
        const draw = () => {
          if (one.box) Object.assign(one.draft, one.box.peek());
          one.box = answerBox(kindSel.value, one.draft, p + 'p' + n + '-');
          clear(holder).append(one.box.el);
        };
        kindSel.addEventListener('change', () => { marks.value = MARKS[kindSel.value] || 1; draw(); });
        const fs = h('fieldset', { class: 'qblock' }, h('legend', null, t('partN', { n })), h('div', { class: 'tools' }, kindSel, marks), q, holder,
          btn('🗑️', t('remove'), () => { one.gone = true; fs.remove(); }, 'soft small'));
        parts.push(one);
        list.append(fs);
        draw();
      };
      (b.parts && b.parts.length ? b.parts : [{}]).forEach(add);
      el.append(field(t('casePassage'), passage), list, btn('➕', t('addSubQuestion'), () => add({}), 'soft small'));
      const kept = () => parts.filter(x => !x.gone);
      return {
        el,
        peek: () => ({ passage: passage.value, parts: kept().map(x => ({ qtype: x.kindSel.value, marks: Number(x.marks.value), question: x.q.value, body: Object.assign(x.draft, x.box.peek()) })) }),
        read: () => {
          const out = [];
          for (const x of kept()) {
            const got = x.box.read(), m = Number(x.marks.value), q = x.q.value.trim();
            if (!q || got.error || !(m >= 0.5 && m <= 20)) return { error: got.error || t('needParts') };
            out.push({ qtype: x.kindSel.value, marks: m, question: q, body: got.body });
          }
          if (!passage.value.trim() || !out.length) return { error: t('needParts') };
          return { body: { passage: passage.value.trim(), parts: out } };
        }
      };
    }
    const model = area({ rows: 3, maxLength: 2000, 'data-model': p }, b.model);
    el.append(field(t('modelAnswer'), model));
    return { el, peek: () => ({ model: model.value }), read: () => ({ body: { model: model.value.trim() } }) };
  }

  /* o: { q, classId, subjectId, kind, lock (class and subject are fixed), keep (ask about the bank) };
     gives the question, or null */
  function editQuestion(o) {
    o = o || {};
    const q = o.q || {};
    return new Promise(res => {
      let result = null, image = q.image || '', part = null;
      const draft = copy(q.body) || {};
      const classes = Sc().sortRows('classes', DB.live('classes'));
      const classSel = select('qeClass', classes.map(c => [c.id, classLabel(c.id)]), q.class_id || o.classId || (classes[0] || {}).id || '');
      const subSel = h('select', { id: 'qeSub' });
      const chapters = h('datalist', { id: 'qeChapters' });
      const fillChapters = () => clear(chapters).append(...DB.live('chapters').filter(c => c.class_id === classSel.value && c.subject_id === subSel.value).map(c => h('option', { value: tv(c.title) })));
      const fill = keep => {
        const list = subjectsOf(classSel.value);
        clear(subSel).append(...list.map(s => h('option', { value: s.id }, tv(s.name))));
        subSel.value = list.some(s => s.id === keep) ? keep : (list[0] || {}).id || '';
        fillChapters();
      };
      classSel.addEventListener('change', () => fill(subSel.value));
      subSel.addEventListener('change', fillChapters);
      fill(q.subject_id || o.subjectId);
      if (o.lock) classSel.disabled = subSel.disabled = true;
      const kindSel = select('qeKind', KINDS.map(k => [k, FACE[k] + ' ' + kindName(k)]), q.qtype || o.kind || 'mcq');
      const marks = h('input', { type: 'number', id: 'qeMarks', min: 0.5, max: 100, step: 0.5 });
      marks.value = q.marks || MARKS[kindSel.value];
      const words = area({ id: 'qeText', rows: 3, maxLength: 1000 }, q.question);
      const wordsName = h('span', null, t('question'));
      const holder = h('div', { class: 'stack', id: 'qeArea' });
      const draw = () => {
        if (part) Object.assign(draft, part.peek());
        const kind = kindSel.value;
        part = answerBox(kind, draft, 'qe');
        clear(holder).append(part.el);
        wordsName.textContent = t(kind === 'ar' ? 'assertion' : 'question');
        marks.disabled = kind === 'case';
      };
      kindSel.addEventListener('change', () => { marks.value = MARKS[kindSel.value]; draw(); });
      draw();

      const pic = h('div', { class: 'qpic' });
      const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', hidden: true, id: 'qeImage', onchange: async e => {
        const f = e.target.files[0];
        if (!f) return;
        try { image = await shrink(f, 900); paintPic(); } catch (err) { oops(t('oops'), t('errImage')); }
        e.target.value = '';
      } });
      const paintPic = () => clear(pic).append(...[image ? h('img', { class: 'qimg', src: image, alt: t('image') }) : null,
        image ? btn('🗑️', t('remove'), () => { image = ''; paintPic(); }, 'soft small') : h('label', { class: 'btn soft small filebtn', tabIndex: 0, role: 'button', onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } } }, icon('🖼️'), h('span', null, t('addPicture')), file)].filter(Boolean));
      paintPic();

      const chapter = text({ maxLength: 100, list: 'qeChapters', id: 'qeChapter' }, q.chapter);
      const level = select('qeLevel', [['', '—']].concat(['easy', 'average', 'hard'].map(k => [k, t('o_' + k)])), q.level || '');
      const skill = select('qeSkill', [['', '—']].concat(['knowledge', 'understanding', 'application'].map(k => [k, t('o_' + k)])), q.skill || '');
      const keep = o.keep ? h('input', { type: 'checkbox', id: 'qeKeep', checked: true }) : null;
      const body = h('div', { class: 'stack qeditor' },
        h('div', { class: 'two' }, field(t('class'), classSel), field(t('subject'), subSel)),
        h('div', { class: 'two' }, field(t('type'), kindSel), field(t('marks'), marks)),
        h('label', { class: 'field' }, wordsName, words), pic, holder,
        h('details', { class: 'fpart', open: !!(q.chapter || q.level || q.skill) }, h('summary', null, t('more')), field(t('chapter'), chapter), chapters,
          h('div', { class: 'two' }, field(t('level'), level), field(t('skill'), skill))),
        keep ? h('label', { class: 'optline' }, keep, h('span', null, t('keepInBank'))) : null);
      const save = async () => {
        const kind = kindSel.value;
        if (!classSel.value || !subSel.value) { (classSel.value ? subSel : classSel).focus(); return false; }
        let question = words.value.trim();
        if (!question && ['match', 'order', 'case'].includes(kind)) question = kind === 'case' ? t('readPassage') : kindName(kind);
        if (!question) { words.focus(); return false; }
        const got = part.read();
        if (got.error) { await oops(t('oops'), got.error); return false; }
        const m = kind === 'case' ? got.body.parts.reduce((n, p) => n + p.marks, 0) : Number(marks.value);
        if (!(m >= 0.5 && m <= 100)) { marks.focus(); return false; }
        result = { class_id: classSel.value, subject_id: subSel.value, qtype: kind, marks: m, question, body: got.body, image, chapter: chapter.value.trim(), level: level.value, skill: skill.value };
        if (keep) result.keep = keep.checked;
        if (q.src) result.src = q.src;
        return true;
      };
      modal({ icon: '❓', title: t(q.question ? 'editQuestion' : 'newQuestion'), wide: true, body, onClose: () => res(result),
        actions: [{ icon: '↩️', label: t('cancel') }, { icon: '💾', label: t('save'), kind: 'primary', id: 'qeSave', run: save }] });
    });
  }

  /* a question as the bank keeps it */
  const bankRow = q => ({ class_id: q.class_id, subject_id: q.subject_id, qtype: q.qtype, marks: q.marks, question: q.question, body: q.body, image: q.image || '', chapter: q.chapter || '', level: q.level || '', skill: q.skill || '' });
  const imageOf = async q => (q.image ? q.image : (await DB.picture('questions', q.id, 'image')) || '');

  /* ---------- the question bank ---------- */
  const bank = { cls: '', sub: '', kind: '', find: '', shown: 30 };
  function bankPage(root) {
    const list = h('div', { class: 'stack', id: 'bankList' });
    const classes = Sc().sortRows('classes', DB.live('classes'));
    const subjects = () => Sc().sortRows('subjects', DB.live('subjects').filter(s => !s.grade_only && (!bank.cls || C.subjectFits(s, bank.cls))));
    const matches = () => {
      const find = bank.find.trim().toLowerCase();
      return DB.live('questions').filter(q => (!bank.cls || q.class_id === bank.cls) && (!bank.sub || q.subject_id === bank.sub) && (!bank.kind || q.qtype === bank.kind) &&
        (!find || (q.question + ' ' + (q.chapter || '')).toLowerCase().includes(find))).sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
    };
    const paint = () => {
      const all = matches();
      clear(list).append(...[
        h('p', { class: 'center muted' }, t('questionsN', { n: all.length })),
        all.length ? h('div', { class: 'rows' }, all.slice(0, bank.shown).map(q => h('button', { type: 'button', class: 'row', 'data-question': q.id, onclick: () => { beep('click'); openQuestion(q, paint); } },
          h('span', { class: 'avatar', 'aria-hidden': 'true' }, FACE[q.qtype] || '❓'),
          h('span', { class: 'grow' }, h('strong', { class: 'clamp', dir: 'auto' }, q.question), h('small', null, [classLabel(q.class_id), subName(q.subject_id), kindName(q.qtype), q.chapter].filter(Boolean).join(' · '))),
          h('span', { class: 'chip' }, t('marksShort', { n: q.marks }))))) : Sc().empty(t('noQuestions'), '🗃️'),
        all.length > bank.shown ? btn('⬇️', t('more'), () => { bank.shown += 30; paint(); }, 'soft') : null
      ].filter(Boolean));
    };
    const filter = (id, label, options, key, after) => M().picker(id, label, [['', t('all')]].concat(options), bank[key], v => { bank[key] = v; bank.shown = 30; if (after) after(); paint(); });
    const subBox = h('span', { class: 'pickhold' });
    const subPick = () => {
      if (bank.sub && !subjects().some(s => s.id === bank.sub)) bank.sub = '';
      clear(subBox).append(filter('bankSub', t('subject'), subjects().map(s => [s.id, tv(s.name)]), 'sub'));
    };
    subPick();
    let wait = 0;
    const find = h('input', { type: 'search', id: 'bankFind', placeholder: t('search'), 'aria-label': t('search'), value: bank.find,
      oninput: e => { clearTimeout(wait); wait = setTimeout(() => { bank.find = e.target.value; bank.shown = 30; paint(); }, 200); } });
    const tools = h('div', { class: 'tools bankfilters' }, filter('bankClass', t('class'), classes.map(c => [c.id, classLabel(c.id)]), 'cls', subPick), subBox,
      filter('bankKind', t('type'), KINDS.map(k => [k, kindName(k)]), 'kind'), h('label', { class: 'pick grow' }, h('span', null, '🔍'), find));
    const actions = can('questions', 'c') && live() ? h('div', { class: 'actions start' },
      btn('➕', t('newQuestion'), async () => {
        const q = await editQuestion({ classId: bank.cls, subjectId: bank.sub, kind: bank.kind });
        if (!q) return;
        try { await DB.insert('questions', bankRow(q)); } catch (e) { return oops(t('oops'), e.message); }
        saved(t('questionSaved'));
        paint();
      }, 'primary', { id: 'newQuestion' }),
      btn('📥', t('bulkUpload'), () => bulkQuestions(paint), 'soft', { id: 'bulkQuestions' })) : null;
    paint();
    Sc().shell(root, { title: t('qbank'), icon: '🗃️', body: h('div', { class: 'stack' }, tools, actions, list) });
  }

  /* one question of the bank, with what may be done to it */
  async function openQuestion(q, done) {
    let image = '';
    try { image = await imageOf(q); } catch (e) { /* the words show all the same */ }
    const may = mine(q) && can('questions', 'u') && live();
    const actions = [{ icon: '👍', label: t('ok'), kind: 'soft' }];
    if (can('questions', 'c') && live()) actions.push({ icon: '📋', label: t('copy'), kind: 'soft', id: 'qCopy', run: async () => {
      try { await DB.insert('questions', bankRow(Object.assign({}, q, { image }))); } catch (e) { oops(t('oops'), e.message); return false; }
      saved(t('questionSaved'));
      done();
      return true;
    } });
    if (may) actions.push({ icon: '✏️', label: t('edit'), kind: 'primary', id: 'qEdit', run: () => {
      editQuestion({ q: Object.assign({}, q, { image }) }).then(async next => {
        if (!next) return;
        try { await DB.update('questions', q.id, bankRow(next)); } catch (e) { return oops(t('oops'), e.message); }
        saved(t('questionSaved'));
        done();
      });
      return true;
    } }, { icon: '🗑️', label: t('delete'), kind: 'danger', id: 'qDelete', run: async () => {
      if (!(await confirm(t('deleteAsk', { name: q.question.slice(0, 40) }), '', { icon: '🗑️', danger: true }))) return false;
      try { await DB.remove('questions', q.id); } catch (e) { oops(t('oops'), e.message); return false; }
      done();
      return true;
    } });
    modal({ icon: FACE[q.qtype] || '❓', title: kindName(q.qtype), wide: true, body: h('div', { class: 'stack' },
      h('p', { class: 'note' }, [classLabel(q.class_id), subName(q.subject_id), q.chapter, t('marksShort', { n: q.marks }), q.level ? t('o_' + q.level) : '', q.skill ? t('o_' + q.skill) : ''].filter(Boolean).join(' · ')),
      questionView(Object.assign({}, q, { image }))), actions });
  }

  /* ---------- many questions from a sheet ---------- */
  const COLUMNS = ['class', 'subject', 'type', 'question', 'marks', 'option1', 'option2', 'option3', 'option4', 'answer', 'chapter', 'level'];
  const ALIAS = { mcq: ['mcq', 'multiple choice', 'choice'], multi: ['multi', 'multiple correct', 'more than one'], ar: ['ar', 'assertion', 'assertion reason', 'assertion-reason'],
    tf: ['tf', 'true false', 'true/false', 'true or false'], blank: ['blank', 'fill', 'fill in the blank', 'fill in the blanks', 'fill ups'], match: ['match', 'matching', 'match the following'],
    oneword: ['oneword', 'one word'], order: ['order', 'sequence', 'arrange'], numeric: ['numeric', 'number', 'numerical'], odd: ['odd', 'odd one out'],
    vsa: ['vsa', 'very short', 'very short answer'], sa: ['sa', 'short', 'short answer'], la: ['la', 'long', 'long answer'], diagram: ['diagram'], map: ['map'], case: ['case', 'passage'] };

  /* one line of the sheet as a question; why: what is wrong with it (nothing: it can go in) */
  function readLine(cell) {
    const why = [], classes = DB.live('classes');
    const named = (list, value, extra) => list.find(x => [x.name, tv(x.name)].concat(extra ? extra(x) : []).some(n => norm(n) === norm(value)));
    const cls = named(classes, cell.class, c => [t('class') + ' ' + c.name, 'class ' + c.name]);
    if (!cls) why.push(t('errClass', { v: cell.class || '—' }));
    const sub = cls && named(subjectsOf(cls.id), cell.subject);
    if (cls && !sub) why.push(t('errSubject', { v: cell.subject || '—' }));
    const typed = norm(cell.type || 'mcq');
    const kind = KINDS.find(k => ALIAS[k].includes(typed) || norm(kindName(k)) === typed);
    if (!kind) why.push(t('errType', { v: cell.type }));
    const question = (cell.question || '').trim();
    if (!question) why.push(t('errQuestion'));
    const marks = cell.marks ? number(cell.marks) : MARKS[kind] || 1;
    if (marks === null || marks < 0.5 || marks > 100) why.push(t('errMarks'));
    const options = [cell.option1, cell.option2, cell.option3, cell.option4].map(x => (x || '').trim()).filter(Boolean);
    const ans = (cell.answer || '').trim();
    /* which choice is meant: 1-4, a-d or the choice's own words */
    const place = (v, list) => { const s = norm(v).replace(/[()]/g, ''); if (/^[1-6]$/.test(s) && Number(s) <= list.length) return Number(s) - 1; if (/^[a-f]$/.test(s) && s.charCodeAt(0) - 97 < list.length) return s.charCodeAt(0) - 97; return list.findIndex(o => norm(o) === norm(v)); };
    const split = v => v.split(v.includes('|') ? '|' : v.includes(';') ? ';' : ',').map(x => x.trim()).filter(Boolean);
    let body = null;
    if (kind && (single(kind) || kind === 'multi')) {
      if (kind === 'multi') { const a = split(ans).map(v => place(v, options)); if (options.length >= 2 && a.length && a.every(i => i >= 0)) body = { options, answers: a }; }
      else { const a = place(ans, options); if (options.length >= 2 && a >= 0) body = { options, answer: a }; }
    } else if (kind === 'ar') {
      const a = place(ans, arWords());
      if (options[0] && a >= 0) body = { reason: options[0], answer: a };
    } else if (kind === 'tf') {
      const v = norm(ans), yes = ['true', 't', 'yes', 'सही', norm(t('trueWord'))], no = ['false', 'f', 'no', 'गलत', norm(t('falseWord'))];
      if (yes.includes(v) || no.includes(v)) body = { answer: yes.includes(v) ? 0 : 1 };
    } else if (kind === 'blank' || kind === 'oneword') {
      const a = split(ans);
      if (a.length) body = { accept: a };
    } else if (kind === 'numeric') {
      const n = number(ans), d = options[0] ? number(options[0]) : 0;
      if (n !== null && d !== null) body = { value: n, tolerance: Math.abs(d) };
    } else if (kind === 'match') {
      const pairs = options.map(o => o.split('=').map(x => x.trim())).filter(p => p.length === 2 && p[0] && p[1]);
      if (pairs.length >= 2 && pairs.length === options.length) body = { pairs };
    } else if (kind === 'order') {
      if (options.length >= 2) body = { items: options };
    } else if (kind === 'case') why.push(t('errCase'));
    else if (kind) body = { model: ans };
    if (kind && kind !== 'case' && !body) why.push(t('errAnswer'));
    const level = ['easy', 'average', 'hard'].find(k => norm(cell.level) === k || norm(cell.level) === norm(t('o_' + k))) || (norm(cell.level) === 'medium' ? 'average' : '');
    const q = { class_id: cls && cls.id, subject_id: sub && sub.id, qtype: kind || 'mcq', marks: marks || 1, question, body: body || (options.length ? { options } : {}), chapter: (cell.chapter || '').trim().slice(0, 100), level, skill: '', image: '' };
    return { q, why };
  }

  function sampleRows() {
    const c = Sc().sortRows('classes', DB.live('classes'))[0];
    const s = c && subjectsOf(c.id)[0];
    const cn = c ? c.name : '5', sn = s ? s.name : 'Science';
    return [[cn, sn, 'mcq', 'Which planet is called the red planet?', '1', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'b', 'Solar system', 'easy'],
      [cn, sn, 'tf', 'The sun is a star.', '1', '', '', '', '', 'true', '', ''],
      [cn, sn, 'blank', 'Plants make food by a process called ___.', '1', '', '', '', '', 'photosynthesis', '', ''],
      [cn, sn, 'match', 'Match the animals with their homes.', '4', 'Bird=Nest', 'Bee=Hive', 'Horse=Stable', 'Lion=Den', '', '', ''],
      [cn, sn, 'sa', 'Why do we see the moon at night?', '3', '', '', '', '', 'It reflects the light of the sun.', '', '']];
  }

  function bulkQuestions(done) {
    let ready = [], wrong = [];
    const report = h('div', { class: 'stack' });
    const file = h('input', { type: 'file', accept: '.csv,.xlsx,text/csv', id: 'bulkFile', hidden: true, onchange: async e => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      let rows;
      try { rows = await g.Bulk.readTable(f); } catch (err) { return oops(t('oops'), t(err.message) === err.message ? err.message : t(err.message)); }
      const head = rows.findIndex(r => r.some(c => norm(c) === 'question'));
      if (head < 0) return oops(t('oops'), t('noHeader'));
      const at = {};
      rows[head].forEach((c, i) => { const k = norm(c).replace(/[^a-z0-9]/g, ''); if (COLUMNS.includes(k)) at[k] = i; });
      const had = new Set(DB.live('questions').map(q => [q.class_id, q.subject_id, norm(q.question)].join('|')));
      ready = [];
      wrong = [];
      rows.slice(head + 1).forEach((r, i) => {
        if (!r.some(Boolean)) return;
        const cell = {};
        COLUMNS.forEach(k => { cell[k] = at[k] === undefined ? '' : r[at[k]] || ''; });
        const got = readLine(cell), line = head + i + 2;
        const key = [got.q.class_id, got.q.subject_id, norm(got.q.question)].join('|');
        if (!got.why.length && had.has(key)) got.why.push(t('errTwice'));
        had.add(key);
        (got.why.length ? wrong : ready).push({ line, q: got.q, why: got.why });
      });
      paint();
    } });
    const paint = () => {
      clear(report).append(...[
        ready.length || wrong.length ? h('p', { class: 'note' }, '✅ ' + t('rowsReady', { n: ready.length }) + (wrong.length ? ' · ⚠️ ' + t('rowsWrong', { n: wrong.length }) : '')) : null,
        wrong.length ? h('div', { class: 'rows' }, wrong.map(x => h('div', { class: 'row static', 'data-line': x.line },
          h('span', { class: 'avatar', 'aria-hidden': 'true' }, '⚠️'),
          h('span', { class: 'grow' }, h('strong', { class: 'clamp', dir: 'auto' }, t('bulkRow', { n: x.line }) + ': ' + (x.q.question || '—')), h('small', null, x.why.join(' '))),
          btn('✏️', t('fixRow'), async () => {
            const q = await editQuestion({ q: x.q });
            if (!q) return;
            wrong = wrong.filter(y => y !== x);
            ready.push({ line: x.line, q, why: [] });
            paint();
          }, 'soft small', { 'data-fix': x.line })))) : null
      ].filter(Boolean));
    };
    const pick = h('label', { class: 'btn primary filebtn', tabIndex: 0, role: 'button', onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } } }, icon('📂'), h('span', null, t('bulkChoose')), file);
    modal({ icon: '📥', title: t('bulkUpload'), wide: true, body: h('div', { class: 'stack' }, h('p', { class: 'muted' }, t('bulkQuestionHint')),
      h('div', { class: 'actions mid' }, btn('⤵️', t('bulkTemplate'), () => g.Print.csvRows('questions', COLUMNS, sampleRows()), 'soft', { id: 'bulkTemplate' }), pick), report),
    actions: [{ icon: '↩️', label: t('close') }, { icon: '➕', label: t('addQuestions'), kind: 'primary', id: 'bulkAdd', run: async () => {
      if (!ready.length) return false;
      try { await DB.insertMany('questions', ready.map(x => bankRow(x.q))); } catch (e) { oops(t('oops'), e.message); return false; }
      celebrate(t('autoFillDone', { n: ready.length }), wrong.length ? t('rowsWrong', { n: wrong.length }) : '', '🗃️');
      done();
      return true;
    } }] });
  }

  /* ---------- question papers ---------- */
  /* the shape of the usual papers: each section, and what it asks for [kinds, marks each, how many] */
  const PATTERNS = {
    cbse80: { minutes: 180, name: 'patternCbse80', sections: [['secObjective', [[['mcq'], 1, 18], [['ar'], 1, 2]]], ['o_vsa', [[['vsa'], 2, 5]]], ['o_sa', [[['sa'], 3, 6]]], ['o_la', [[['la'], 5, 4]]], ['o_case', [[['case'], 4, 3]]]] },
    unit40: { minutes: 90, name: 'pattern40', sections: [['secObjective', [[['mcq', 'tf', 'blank'], 1, 10]]], ['o_vsa', [[['vsa'], 2, 5]]], ['o_sa', [[['sa'], 3, 4]]], ['o_case', [[['case'], 4, 2]]]] },
    primary40: { minutes: 90, name: 'patternPrimary', sections: [['o_mcq', [[['mcq', 'odd'], 1, 10]]], ['o_blank', [[['blank'], 1, 5]]], ['o_tf', [[['tf'], 1, 5]]], ['o_match', [[['match'], 5, 1]]], ['o_oneword', [[['oneword'], 1, 5]]], ['o_vsa', [[['vsa'], 2, 5]]]] },
    blank: { minutes: 60, name: 'patternBlank', sections: [['', []]] }
  };
  const marksOf = data => (data.list || []).reduce((n, s) => n + (s.items || []).reduce((m, it) => m + (Number(it.q.marks) || 0), 0), 0);
  const itemsOf = data => (data.list || []).reduce((list, s) => list.concat(s.items || []), []);
  const snap = q => ({ qtype: q.qtype, marks: Number(q.marks), question: q.question, body: copy(q.body) || {}, image: q.image || '', src: q.id || q.src || '' });

  function newPaperData(pattern) {
    const p = PATTERNS[pattern] || PATTERNS.blank;
    return { list: p.sections.map(([name, want], i) => ({
      head: t('paperSectionN', { n: String.fromCharCode(65 + i) }) + (name ? ': ' + t(name) : ''),
      note: want.length ? t('eachMarks', { n: want[0][1] }) : '', want, items: [] })) };
  }
  const patternMarks = pattern => (PATTERNS[pattern] || PATTERNS.blank).sections.reduce((n, s) => n + s[1].reduce((m, w) => m + w[1] * w[2], 0), 0);

  const paperSort = (a, b) => String(b.created_at || '').localeCompare(String(a.created_at || ''));
  function papersPage(root) {
    const box = h('div', { class: 'stack' });
    const paint = () => {
      const list = DB.live('papers').slice().sort(paperSort);
      clear(box).append(list.length ? h('div', { class: 'rows' }, list.map(p => h('button', { type: 'button', class: 'row', 'data-paper': p.id, onclick: () => { beep('click'); g.App.go('do-exams-paper~' + p.id); } },
        h('span', { class: 'avatar', 'aria-hidden': 'true' }, '📄'),
        h('span', { class: 'grow' }, h('strong', { dir: 'auto' }, p.title), h('small', null, [classLabel(p.class_id), subName(p.subject_id), p.date ? day(p.date) : ''].filter(Boolean).join(' · '))),
        h('span', { class: 'chip' }, t('marksShort', { n: p.max_marks || 0 }))))) : Sc().empty(t('noPapers'), '📄'));
    };
    paint();
    Sc().shell(root, { title: t('papers'), icon: '📄', body: h('div', { class: 'stack' },
      can('papers', 'c') && live() ? h('div', { class: 'actions start' }, btn('➕', t('newPaper'), () => paperForm(null), 'primary', { id: 'newPaper' })) : null, box) });
  }

  /* the heading of a paper: a new one, or a change to one */
  function paperForm(p, done) {
    const classes = Sc().sortRows('classes', DB.live('classes'));
    const classSel = select('ppClass', classes.map(c => [c.id, classLabel(c.id)]), (p && p.class_id) || bank.cls || (classes[0] || {}).id || '');
    const subSel = h('select', { id: 'ppSub' });
    const fill = keep => {
      const list = subjectsOf(classSel.value);
      clear(subSel).append(...list.map(s => h('option', { value: s.id }, tv(s.name))));
      subSel.value = list.some(s => s.id === keep) ? keep : (list[0] || {}).id || '';
    };
    classSel.addEventListener('change', () => fill(subSel.value));
    fill((p && p.subject_id) || bank.sub);
    if (p && itemsCount(p)) classSel.disabled = subSel.disabled = true;
    const name = text({ id: 'ppTitle', maxLength: 100 }, p ? p.title : '');
    const exam = select('ppExam', [['', '—']].concat(DB.live('exam_types').map(e => [e.id, tv(e.name)])), (p && p.exam_type_id) || '');
    const date = h('input', { type: 'date', id: 'ppDate' });
    date.value = (p && p.date) || '';
    const minutes = h('input', { type: 'number', id: 'ppMinutes', min: 5, max: 360, step: 5 });
    minutes.value = (p && p.minutes) || 180;
    const max = h('input', { type: 'number', id: 'ppMax', min: 1, max: 1000 });
    max.value = (p && p.max_marks) || patternMarks('cbse80');
    const pattern = p ? null : select('ppPattern', Object.keys(PATTERNS).map(k => [k, t(PATTERNS[k].name)]), 'cbse80');
    if (pattern) pattern.addEventListener('change', () => { minutes.value = PATTERNS[pattern.value].minutes; max.value = patternMarks(pattern.value) || 40; });
    const inst = area({ id: 'ppInst', rows: 3, maxLength: 2000 }, p ? p.instructions : t('defaultInstructions').replace(/\\n/g, '\n'));
    modal({ icon: '📄', title: t(p ? 'paper' : 'newPaper'), wide: true, body: h('div', { class: 'stack' },
      h('div', { class: 'two' }, field(t('class'), classSel), field(t('subject'), subSel)), pattern ? field(t('pattern'), pattern) : null,
      field(t('title'), name), h('div', { class: 'two' }, field(t('exam'), exam), field(t('date'), date)),
      h('div', { class: 'two' }, field(t('timeMinutes'), minutes), field(t('maxMarks'), max)), field(t('instructions'), inst)),
    actions: [{ icon: '↩️', label: t('cancel') }, { icon: '💾', label: t('save'), kind: 'primary', id: 'ppSave', run: async () => {
      if (!subSel.value) { subSel.focus(); return false; }
      const row = { class_id: classSel.value, subject_id: subSel.value, exam_type_id: exam.value || null, title: name.value.trim() || [subName(subSel.value), classLabel(classSel.value)].join(' · '),
        date: date.value || null, minutes: Number(minutes.value) || null, max_marks: Number(max.value) || null, instructions: inst.value.trim() };
      try {
        if (p) { await DB.update('papers', p.id, row); saved(); if (done) done(); return true; }
        const y = DB.year();
        const made = await DB.insert('papers', Object.assign({ session_id: y && y.id, sections: newPaperData(pattern.value) }, row));
        g.App.go('do-exams-paper~' + made.id);
      } catch (e) { oops(t('oops'), e.message); return false; }
      return true;
    } }] });
  }
  const itemsCount = p => itemsOf(p.sections || { list: [] }).length;

  /* tick questions of the bank; gives the ticked ones, each with its picture */
  function pickFromBank(o) {
    return new Promise(res => {
      let got = [], kind = '', find = '';
      const picked = new Set();
      const box = h('div', { class: 'rows pickrows' });
      const list = () => DB.live('questions').filter(q => q.class_id === o.classId && q.subject_id === o.subjectId && (!kind || q.qtype === kind) &&
        (!find || q.question.toLowerCase().includes(find)) && !o.used.has(q.id)).sort((a, b) => KINDS.indexOf(a.qtype) - KINDS.indexOf(b.qtype) || a.marks - b.marks);
      const paint = () => {
        const all = list();
        clear(box).append(...all.slice(0, 150).map(q => h('label', { class: 'row check' },
          h('input', { type: o.single ? 'radio' : 'checkbox', name: 'bankpick', checked: picked.has(q.id), 'data-pickq': q.id, onchange: e => { if (o.single) picked.clear(); if (e.target.checked) picked.add(q.id); else picked.delete(q.id); } }),
          h('span', { class: 'grow' }, h('strong', { class: 'clamp', dir: 'auto' }, q.question), h('small', null, [FACE[q.qtype] + ' ' + kindName(q.qtype), t('marksShort', { n: q.marks }), q.chapter].filter(Boolean).join(' · '))))),
        all.length ? '' : h('p', { class: 'muted center' }, t('noQuestions')));
      };
      const kindSel = select('pickKind', [['', t('allTypes')]].concat(KINDS.map(k => [k, kindName(k)])), '', { 'aria-label': t('type'), onchange: e => { kind = e.target.value; paint(); } });
      const search = h('input', { type: 'search', placeholder: t('search'), 'aria-label': t('search'), oninput: e => { find = e.target.value.trim().toLowerCase(); paint(); } });
      paint();
      modal({ icon: '🗃️', title: t('qbank'), wide: true, body: h('div', { class: 'stack' }, h('div', { class: 'tools' }, h('label', { class: 'pick' }, h('span', null, t('type')), kindSel), h('label', { class: 'pick grow' }, h('span', { 'aria-hidden': 'true' }, '🔍'), search)), box), onClose: () => res(got),
        actions: [{ icon: '↩️', label: t('cancel') }, { icon: '➕', label: t('add'), kind: 'primary', id: 'pickAdd', run: async () => {
          if (!picked.size) return false;
          try { for (const q of DB.live('questions').filter(x => picked.has(x.id))) got.push(snap(Object.assign({}, q, { image: await imageOf(q) }))); }
          catch (e) { got = []; oops(t('oops'), e.message); return false; }
          return true;
        } }] });
    });
  }

  /* one paper: its sections and questions, saved as it is worked on */
  async function paperPage(root, id) {
    const p = DB.get('papers', id);
    if (!p) return papersPage(root);
    const holder = h('div', { class: 'stack' }, h('p', { class: 'muted center' }, t('loading')));
    Sc().shell(root, { title: t('paper'), icon: '📄', body: holder });
    let data;
    try { data = copy((await DB.picture('papers', id, 'sections')) || { list: [] }) || { list: [] }; }
    catch (e) { clear(holder).append(Sc().empty(t('errNetwork'), '📡')); return; }
    if (!Array.isArray(data.list)) data.list = [];
    const may = mine(p) && can('papers', 'u') && live();
    let timer = 0;
    const store = async () => {
      if (JSON.stringify(data).length > 1500000) { toast(t('paperTooBig'), '⚠️'); return; }
      try { await quietly(() => DB.update('papers', id, { sections: copy(data) }, { quiet: true })); }
      catch (e) { oops(t('oops'), e.message); }
    };
    const changed = () => { clearTimeout(timer); timer = setTimeout(store, 500); paint(); };
    const used = () => new Set(itemsOf(data).reduce((list, it) => list.concat([it.q.src, it.or && it.or.src]), []).filter(Boolean));

    /* a question written for this paper; also kept in the bank unless unticked */
    const writeOne = async () => {
      const q = await editQuestion({ classId: p.class_id, subjectId: p.subject_id, lock: true, keep: true });
      if (!q) return null;
      let src = '';
      if (q.keep && can('questions', 'c')) {
        try { src = (await DB.insert('questions', bankRow(q), { quiet: true })).id; } catch (e) { oops(t('oops'), e.message); }
      }
      return snap(Object.assign({}, q, { id: src }));
    };
    const fromBank = single => pickFromBank({ classId: p.class_id, subjectId: p.subject_id, used: used(), single });
    const move = (list, i, by) => { const j = i + by; if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; changed(); };

    const orButtons = it => (it.or
      ? btn('✖️', t('orWord'), () => { it.or = null; changed(); }, 'link small', { 'data-noor': it.k, 'aria-label': t('removeOr'), title: t('removeOr') })
      : btn('🔀', t('orWord'), () => {
        const m = modal({ icon: '🔀', title: t('addOr'), body: h('div', { class: 'actions mid' },
          btn('🗃️', t('addFromBank'), async () => { m.close(); const got = await fromBank(true); if (got[0]) { it.or = got[0]; changed(); } }, 'soft'),
          btn('✏️', t('newQuestion'), async () => { m.close(); const q = await writeOne(); if (q) { it.or = q; changed(); } }, 'primary')) });
      }, 'link small', { 'data-or': it.k }));

    const tool = (ic, label, run, what, k) => { const b = ibtn(ic, label, run, 'mini'); b.dataset[what] = k; return b; };
    const itemBox = (sec, it, i, no) => h('div', { class: 'qrow', 'data-k': it.k },
      h('b', { class: 'qno' }, no + '.'),
      h('div', { class: 'grow' },
        h('p', { class: 'clamp', dir: 'auto' }, it.q.question),
        h('small', { class: 'muted' }, [FACE[it.q.qtype] + ' ' + kindName(it.q.qtype), t('marksShort', { n: it.q.marks })].join(' · ')),
        it.or ? h('p', { class: 'clamp qor', dir: 'auto' }, h('b', null, t('orWord') + ' '), it.or.question) : null,
        h('div', { class: 'qtools' },
          tool('👁️', t('view'), () => modal({ icon: FACE[it.q.qtype], title: t('questionN', { n: no }), wide: true, body: h('div', { class: 'stack' }, questionView(it.q), it.or ? h('p', { class: 'center' }, h('b', null, t('orWord'))) : null, it.or ? questionView(it.or) : null) }), 'view', it.k),
          may ? tool('✏️', t('edit'), async () => {
            const q = await editQuestion({ q: Object.assign({}, it.q, { class_id: p.class_id, subject_id: p.subject_id }), lock: true });
            if (q) { it.q = snap(Object.assign({}, q, { id: it.q.src })); changed(); }
          }, 'editq', it.k) : null,
          may ? orButtons(it) : null,
          may ? ibtn('⬆️', t('moveUp'), () => move(sec.items, i, -1), 'mini') : null,
          may ? ibtn('⬇️', t('moveDown'), () => move(sec.items, i, 1), 'mini') : null,
          may ? ibtn('🗑️', t('remove'), () => { sec.items.splice(i, 1); changed(); }, 'mini') : null)));

    async function autoFill() {
      const taken = used();
      let added = 0, short = 0;
      for (const sec of data.list) {
        for (const [kinds, marks, count] of sec.want || []) {
          const have = (sec.items || []).filter(it => kinds.includes(it.q.qtype) && Number(it.q.marks) === marks).length;
          const pool = mix(DB.live('questions').filter(q => q.class_id === p.class_id && q.subject_id === p.subject_id && kinds.includes(q.qtype) && Number(q.marks) === marks && !taken.has(q.id)), U.uid());
          for (const q of pool.slice(0, Math.max(0, count - have))) {
            taken.add(q.id);
            sec.items.push({ k: U.uid(), q: snap(Object.assign({}, q, { image: await imageOf(q) })), or: null });
            added++;
          }
          short += Math.max(0, count - have - pool.length);
        }
      }
      if (added) changed();
      if (short) oops(t('autoFill'), t('autoFillShort', { n: added, m: short }));
      else toast(added ? t('autoFillDone', { n: added }) : t('autoFillNone'), '🪄');
    }

    function paint() {
      let no = 0;
      const total = marksOf(data), max = Number(p.max_marks) || 0;
      const sections = data.list.map((sec, si) => {
        sec.items = sec.items || [];
        const head = text({ maxLength: 80, 'aria-label': t('heading'), class: 'sechead', disabled: !may, 'data-head': si }, sec.head);
        head.addEventListener('change', () => { sec.head = head.value.trim(); changed(); });
        const note = text({ maxLength: 120, 'aria-label': t('instructions'), placeholder: t('instructions'), class: 'secnote', disabled: !may }, sec.note);
        note.addEventListener('change', () => { sec.note = note.value.trim(); changed(); });
        return h('section', { class: 'panel papersec', 'data-sec': si },
          head,
          h('div', { class: 'sectop' }, note, may ? ibtn('⬆️', t('moveUp'), () => move(data.list, si, -1), 'mini') : null, may ? ibtn('⬇️', t('moveDown'), () => move(data.list, si, 1), 'mini') : null,
            may ? ibtn('🗑️', t('delete'), async () => { if (sec.items.length && !(await confirm(t('deleteAsk', { name: sec.head }), '', { danger: true }))) return; data.list.splice(si, 1); changed(); }, 'mini') : null),
          sec.items.map((it, i) => itemBox(sec, it, i, ++no)),
          may ? h('div', { class: 'actions start' },
            btn('🗃️', t('addFromBank'), async () => { const got = await fromBank(false); if (got.length) { sec.items.push(...got.map(q => ({ k: U.uid(), q, or: null }))); changed(); } }, 'soft small', { 'data-bank': si }),
            btn('✏️', t('newQuestion'), async () => { const q = await writeOne(); if (q) { sec.items.push({ k: U.uid(), q, or: null }); changed(); } }, 'soft small', { 'data-write': si })) : null);
      });
      const chip = h('span', { class: 'chip ' + (max && total !== max ? 'warn' : 'ok'), id: 'paperTotal' }, t('totalOf', { got: total, max: max || total }));
      clear(holder).append(...[
        h('div', { class: 'panel' }, h('h2', { dir: 'auto' }, p.title), h('p', { class: 'muted' }, [classLabel(p.class_id), subName(p.subject_id), examName(p.exam_type_id), p.date ? day(p.date) : '', p.minutes ? t('minutes', { n: p.minutes }) : ''].filter(Boolean).join(' · ')), chip,
          h('div', { class: 'actions start paperacts' },
            btn('🖨️', t('print'), () => printPaper(p, data, 'A', false), 'primary', { id: 'paperPrint' }),
            can('online_exams', 'c') && live() ? btn('🖥️', t('holdOnline'), () => holdOnline(p, data, store), 'soft', { id: 'paperOnline' }) : null,
            may ? btn('🪄', t('autoFill'), autoFill, 'soft', { id: 'paperAuto' }) : null,
            may ? btn('✏️', t('details'), () => paperForm(p, () => paint()), 'soft', { id: 'paperDetails' }) : null,
            can('papers', 'c') && live() ? btn('📋', t('copy'), async () => {
              try {
                const made = await DB.insert('papers', { class_id: p.class_id, subject_id: p.subject_id, exam_type_id: p.exam_type_id || null, session_id: (DB.year() || {}).id, title: (p.title + ' (' + t('copy') + ')').slice(0, 100), date: null, minutes: p.minutes, max_marks: p.max_marks, instructions: p.instructions, sections: copy(data) });
                saved();
                g.App.go('do-exams-paper~' + made.id);
              } catch (e) { oops(t('oops'), e.message); }
            }, 'soft', { id: 'paperCopy' }) : null,
            may ? btn('🗑️', t('delete'), async () => {
              if (DB.where('online_exams', { paper_id: p.id }).length) return oops(t('oops'), t('paperHeld'));
              if (!(await confirm(t('deleteAsk', { name: p.title }), '', { icon: '🗑️', danger: true }))) return;
              clearTimeout(timer);
              try { await DB.remove('papers', p.id); } catch (e) { return oops(t('oops'), e.message); }
              g.App.back('do-exams-papers');
            }, 'soft', { id: 'paperDelete' }) : null)),
        ...sections,
        may ? h('div', { class: 'actions mid' }, btn('➕', t('addSection'), () => { data.list.push({ head: t('paperSectionN', { n: String.fromCharCode(65 + data.list.length) }), note: '', want: [], items: [] }); changed(); }, 'soft', { id: 'addSection' })) : null
      ].filter(Boolean));
    }
    paint();
  }

  /* ---------- a paper on paper ---------- */
  /* Set A is as written; B and C mix the questions inside each section and the choices */
  function setOf(q, set, seed) {
    const b = copy(q.body) || {};
    if (set !== 'A' && (single(q.qtype) || q.qtype === 'multi') && b.options) {
      const perm = mix([...b.options.keys()], seed + set);
      const options = perm.map(i => b.options[i]);
      if (single(q.qtype)) b.answer = perm.indexOf(b.answer);
      else b.answers = (b.answers || []).map(i => perm.indexOf(i)).sort((x, y) => x - y);
      b.options = options;
    }
    if (q.qtype === 'case') b.parts = (b.parts || []).map((x, i) => Object.assign({}, x, { body: setOf(x, set, seed + '.' + i).body }));
    return Object.assign({}, q, { body: b });
  }

  function printQuestion(q, seed) {
    const b = q.body || {}, out = [];
    if (q.qtype === 'ar') out.push(h('p', null, h('b', null, t('assertion') + ' (A): '), q.question), h('p', null, h('b', null, t('reason') + ' (R): '), b.reason || ''));
    else out.push(h('p', null, q.question));
    if (q.image) out.push(h('img', { class: 'qimg', src: q.image, alt: '' }));
    if (single(q.qtype) || q.qtype === 'multi') out.push(h('ol', { class: 'opts' }, (b.options || []).map((o, i) => h('li', null, '(' + abc(i) + ') ' + o))));
    else if (q.qtype === 'tf') out.push(h('p', { class: 'opts' }, '( ' + t('trueWord') + ' / ' + t('falseWord') + ' )'));
    else if (q.qtype === 'match') {
      const perm = jumble((b.pairs || []).length, seed);
      out.push(h('table', { class: 'matchtable' }, h('thead', null, h('tr', null, h('th', null, t('columnA')), h('th', null, t('columnB')))),
        h('tbody', null, (b.pairs || []).map((p, i) => h('tr', null, h('td', null, (i + 1) + '. ' + p[0]), h('td', null, '(' + abc(i) + ') ' + b.pairs[perm[i]][1]))))));
    } else if (q.qtype === 'order') {
      const perm = jumble((b.items || []).length, seed);
      out.push(h('ol', { class: 'opts' }, perm.map((j, i) => h('li', null, '(' + abc(i) + ') ' + b.items[j]))));
    } else if (q.qtype === 'case') {
      out.push(h('p', { class: 'passage' }, b.passage || ''));
      (b.parts || []).forEach((p, i) => out.push(h('div', { class: 'qpart' }, h('span', { class: 'qn' }, '(' + ROMAN[i] + ')'), h('div', null, ...printQuestion(p, seed + '.' + i)), h('span', { class: 'qm' }, '[' + p.marks + ']'))));
    }
    return out;
  }

  /* the choices of Assertion-Reason are printed once, above the first such question of a section */
  function paperSheet(p, data, set, key) {
    const out = [h('h2', { class: 'papername' }, p.title),
      h('p', { class: 'center' }, [classLabel(p.class_id), subName(p.subject_id), t('setN', { n: set })].filter(Boolean).join(' · ')),
      h('p', { class: 'paperline' }, h('span', null, p.minutes ? t('timeAllowed', { n: p.minutes }) : ''), h('span', null, t('maxMarksN', { n: p.max_marks || marksOf(data) })))];
    const lines = String(p.instructions || '').split('\n').map(x => x.trim()).filter(Boolean);
    if (lines.length) out.push(h('p', null, h('b', null, t('generalInstructions'))), h('ol', { class: 'rules' }, lines.map(x => h('li', null, x))));
    let no = 0;
    const keys = [];
    data.list.forEach((sec, si) => {
      const items = set === 'A' ? sec.items || [] : mix(sec.items || [], p.id + set + si);
      if (!items.length) return;
      out.push(h('h3', null, sec.head || ''), sec.note ? h('p', { class: 'secnote' }, sec.note) : null);
      let told = false;
      for (const it of items) {
        no++;
        const q = setOf(it.q, set, p.id + it.k), other = it.or && setOf(it.or, set, p.id + it.k + 'or');
        if ((q.qtype === 'ar' || (other && other.qtype === 'ar')) && !told) {
          told = true;
          out.push(h('div', { class: 'rules' }, h('p', null, t('arDirections')), h('ol', { class: 'opts one' }, arWords().map((w, i) => h('li', null, '(' + abc(i) + ') ' + w)))));
        }
        out.push(h('div', { class: 'q' }, h('span', { class: 'qn' }, no + '.'), h('div', null, ...printQuestion(q, p.id + it.k + set),
          other ? h('p', { class: 'center' }, h('b', null, t('orWord'))) : null, ...(other ? printQuestion(other, p.id + it.k + 'or' + set) : [])),
        h('span', { class: 'qm' }, '[' + q.marks + ']')));
        keys.push([no, answerText(q.qtype, q.body) + (other ? '  /  ' + t('orWord') + ' ' + answerText(other.qtype, other.body) : '')]);
      }
    });
    if (key) out.push(h('div', { class: 'page keypage' }, h('h3', null, t('answerKey') + ' · ' + t('setN', { n: set })), g.Print.table([t('qNo'), t('answer')], keys.map(([n, a]) => [String(n), a || '—']))));
    return out.filter(Boolean);
  }

  function printPaper(p, data, set, key) {
    const body = h('div', { class: 'exampaper' });
    const draw = () => clear(body).append(...paperSheet(p, data, set, key));
    const tools = h('div', { class: 'chips' }, ['A', 'B', 'C'].map(s => h('button', { type: 'button', class: 'pickchip' + (s === set ? ' on' : ''), 'data-set': s, onclick: () => { beep('click'); set = s; tools.querySelectorAll('[data-set]').forEach(x => x.classList.toggle('on', x.dataset.set === s)); draw(); } }, t('setN', { n: s }))),
      Number(p.max_marks) && marksOf(data) !== Number(p.max_marks) ? h('span', { class: 'chip warn', id: 'printShort' }, '⚠️ ' + t('totalOf', { got: marksOf(data), max: p.max_marks })) : null,
      h('button', { type: 'button', class: 'pickchip' + (key ? ' on' : ''), id: 'keyToggle', 'aria-pressed': String(key), onclick: e => { beep('click'); key = !key; e.currentTarget.classList.toggle('on', key); e.currentTarget.setAttribute('aria-pressed', String(key)); draw(); } }, '🔑 ' + t('answerKey')));
    draw();
    g.Print.sheet(p.title, body, { tools, noTitle: true, sign: false });
  }

  /* ---------- holding a paper online ---------- */
  /* what the students get (no answers in it), and apart from it what marks it */
  function split(q, seed) {
    const b = q.body || {}, v = { t: q.qtype, m: Number(q.marks), text: q.question }, k = { t: q.qtype };
    if (q.image) v.img = q.image;
    if (single(q.qtype)) { v.opts = b.options; k.a = b.answer; }
    else if (q.qtype === 'multi') { v.opts = b.options; k.a = b.answers; }
    else if (q.qtype === 'ar') { v.reason = b.reason; k.a = b.answer; }
    else if (q.qtype === 'tf') k.a = b.answer;
    else if (q.qtype === 'blank' || q.qtype === 'oneword') k.acc = b.accept;
    else if (q.qtype === 'numeric') { k.num = b.value; k.tol = b.tolerance || 0; }
    else if (q.qtype === 'match') {
      const perm = jumble(b.pairs.length, seed);
      v.left = b.pairs.map(p => p[0]);
      v.right = perm.map(i => b.pairs[i][1]);
      k.a = b.pairs.map((p, i) => perm.indexOf(i));
    } else if (q.qtype === 'order') {
      const perm = jumble(b.items.length, seed);
      v.items = perm.map(i => b.items[i]);
      k.a = b.items.map((x, i) => perm.indexOf(i));
    } else if (q.qtype === 'case') {
      const parts = (b.parts || []).map((p, i) => split(p, seed + '.' + i));
      v.passage = b.passage;
      v.parts = parts.map(x => x.v);
      k.parts = parts.map(x => x.k);
    } else k.model = b.model || '';
    return { v, k };
  }
  function build(data, mixed) {
    const key = {};
    const list = data.list.filter(s => (s.items || []).length).map(s => ({ head: s.head || '', note: s.note || '', items: s.items.map(it => {
      const a = split(it.q, U.uid()), b = it.or ? split(it.or, U.uid()) : null;
      key[it.k] = b ? { q: a.k, or: b.k } : { q: a.k };
      return b ? { k: it.k, q: a.v, or: b.v } : { k: it.k, q: a.v };
    }) }));
    return { sheet: { mix: !!mixed, list }, key };
  }

  const clock = (hm, add) => { const [a, b] = String(hm).split(':').map(Number); const x = Math.min(23 * 60 + 59, a * 60 + b + add); return C.clockOf(x); };

  async function holdOnline(p, data, store) {
    if (!itemsOf(data).length) return oops(t('oops'), t('emptyPaper'));
    const secs = M().mySections().filter(s => s.class_id === p.class_id);
    if (!secs.length) return oops(t('oops'), t('noSectionForClass'));
    await store();
    const picked = new Set(secs.map(s => s.id));
    const chips = h('div', { class: 'chips multi secpick', role: 'group', 'aria-label': t('section') }, secs.map(s => h('button', { type: 'button', class: 'pickchip on', 'data-sec': s.id, 'aria-pressed': 'true', onclick: e => {
      beep('click');
      const on = !picked.has(s.id);
      if (on) picked.add(s.id); else picked.delete(s.id);
      e.currentTarget.classList.toggle('on', on);
      e.currentTarget.setAttribute('aria-pressed', String(on));
    } }, M().sectionName(s.id))));
    const now = U.nowTime();
    const date = h('input', { type: 'date', id: 'hoDate', min: U.today() });
    date.value = p.date && p.date >= U.today() ? p.date : U.today();
    const from = h('input', { type: 'time', id: 'hoFrom' });
    from.value = clock(now, 10);
    const minutes = h('input', { type: 'number', id: 'hoMinutes', min: 5, max: 360, step: 5 });
    minutes.value = Math.min(360, p.minutes || 60);
    const to = h('input', { type: 'time', id: 'hoTo' });
    to.value = clock(from.value, Number(minutes.value) + 30);
    /* the closing time follows the start and the length, unless the teacher's own still leaves enough time */
    let own = false;
    const follow = () => { if (!own || to.value < clock(from.value, Number(minutes.value))) to.value = clock(from.value, Number(minutes.value) + 30); };
    to.addEventListener('change', () => { own = true; });
    from.addEventListener('change', follow);
    minutes.addEventListener('change', follow);
    const mixed = h('input', { type: 'checkbox', id: 'hoMix', checked: true });
    const show = h('input', { type: 'checkbox', id: 'hoShow', checked: true });
    modal({ icon: '🖥️', title: t('holdOnline'), wide: true, body: h('div', { class: 'stack' }, h('p', { class: 'note' }, [p.title, t('marksShort', { n: marksOf(data) })].join(' · ')),
      h('div', { class: 'field' }, h('b', null, t('section')), chips), field(t('date'), date),
      h('div', { class: 'two' }, field(t('opensAt'), from), field(t('closesAt'), to)), field(t('timeMinutes'), minutes),
      h('label', { class: 'optline' }, mixed, h('span', null, t('mixOrder'))), h('label', { class: 'optline' }, show, h('span', null, t('showAnswers'))),
      h('p', { class: 'muted' }, t('holdHint'))),
    actions: [{ icon: '↩️', label: t('cancel') }, { icon: '🚀', label: t('holdOnline'), kind: 'primary', id: 'hoSave', run: async () => {
      const m = Number(minutes.value);
      if (!picked.size) return false;
      if (!date.value || !from.value || !to.value || to.value <= from.value) { (date.value ? to : date).focus(); await oops(t('oops'), t('checkTimes')); return false; }
      if (!(m >= 5 && m <= 360)) { minutes.focus(); return false; }
      const total = marksOf(data);
      const { sheet, key } = build(data, mixed.checked);
      let made = 0;
      for (const sectionId of picked) {
        let exam = null;
        try {
          exam = await DB.insert('online_exams', { paper_id: p.id, section_id: sectionId, subject_id: p.subject_id, exam_type_id: p.exam_type_id || null, session_id: (DB.year() || {}).id,
            title: p.title, date: date.value, from_time: from.value, to_time: to.value, minutes: m, max_marks: total, instructions: p.instructions || '', released: false, show_answers: show.checked });
          await DB.insert('exam_sheets', { online_exam_id: exam.id, questions: sheet }, { quiet: true });
          await DB.insert('exam_keys', { online_exam_id: exam.id, answers: key }, { quiet: true });
          made++;
        } catch (e) {
          if (exam) await DB.remove('online_exams', exam.id).catch(() => {});
          oops(t('oops'), e.message);
          return false;
        }
      }
      celebrate(t('examSet'), t('examSetOn', { n: made, date: day(date.value), from: from.value, to: to.value }), '🖥️');
      g.App.go('do-exams-online');
      return true;
    } }] });
  }

  /* ---------- times and states ---------- */
  /* the school's clock is India's */
  const at = (date, time) => Date.parse(date + 'T' + String(time || '00:00').slice(0, 5) + ':00+05:30');
  const deadlineOf = (e, a) => Math.min(Date.parse(a.started_at) + (Number(e.minutes) || 0) * 60000, at(e.date, e.to_time));
  const attemptOf = (examId, studentId) => DB.where('exam_attempts', { online_exam_id: examId, student_id: studentId })[0];
  const checkOf = attemptId => DB.where('exam_checks', { attempt_id: attemptId })[0];
  function stateOf(e, a, now) {
    if (e.released) return a ? 'result' : 'missed';
    if (a) return a.submitted_at || now > deadlineOf(e, a) ? 'sent' : 'writing';
    return now < at(e.date, e.from_time) ? 'soon' : now <= at(e.date, e.to_time) ? 'open' : 'missed';
  }
  /* how far this device's clock is from the server's: the server's time decides */
  let offset = 0;
  async function syncClock() {
    if (!DB.remote || !DB.remote.serverNow) { offset = 0; return; }
    const before = Date.now();
    try { const s = Date.parse(await DB.remote.serverNow()); if (!isNaN(s)) offset = s - (before + Date.now()) / 2; }
    catch (e) { /* the device's own clock will do; the server still checks */ }
  }
  const now = () => Date.now() + offset;
  const when = e => day(e.date) + ' · ' + String(e.from_time).slice(0, 5) + '–' + String(e.to_time).slice(0, 5);

  /* ---------- marking ---------- */
  const isEmpty = a => a === undefined || a === null || a === '' || (Array.isArray(a) && !a.some(x => x !== null && x !== '' && x !== undefined)) || (typeof a === 'object' && !Array.isArray(a) && !Object.values(a).some(x => !isEmpty(x)));
  /* the marks the app can give by itself; null: a teacher has to read it */
  function autoMarks(v, k, a, photos) {
    const full = Number(v.m) || 0;
    if (v.t === 'case') {
      let sum = 0;
      for (let i = 0; i < (v.parts || []).length; i++) {
        const got = autoMarks(v.parts[i], k.parts[i], (a || {})[i]);
        if (got === null) return null;
        sum += got;
      }
      return photos ? null : sum;
    }
    if (written(v.t)) return isEmpty(a) && !photos ? 0 : null;
    if (isEmpty(a)) return 0;
    if (single(v.t) || v.t === 'ar' || v.t === 'tf') return Number(a) === k.a ? full : 0;
    if (v.t === 'multi') return [].concat(a).map(Number).sort().join() === [].concat(k.a).sort().join() ? full : 0;
    if (v.t === 'blank' || v.t === 'oneword') return (k.acc || []).some(x => same(x, a)) ? full : 0;
    if (v.t === 'numeric') { const n = number(a); return n !== null && Math.abs(n - k.num) <= (k.tol || 0) + 1e-9 ? full : 0; }
    if (v.t === 'match') {
      const right = k.a.filter((want, i) => !isEmpty(a[i]) && v.right[a[i]] === v.right[want]).length;
      return half(full * right / k.a.length);
    }
    if (v.t === 'order') return a.length === k.a.length && k.a.every((want, i) => v.items[a[i]] === v.items[want]) ? full : 0;
    return null;
  }
  const itemsIn = sheet => ((sheet && sheet.list) || []).reduce((list, s) => list.concat(s.items), []);
  const chosen = (it, ans) => (it.or && ans && ans.alt ? it.or : it.q);
  const keyFor = (key, it, ans) => { const x = key[it.k] || {}; return it.or && ans && ans.alt ? x.or : x.q; };
  const photosOf = (attemptId, k) => g.Files.of('exam', attemptId + '.' + k);
  /* every question with its marks: by hand where given, by the app where it can, else waiting */
  function tally(sheet, key, a, manual) {
    const answers = a.answers || {};
    let score = 0, max = 0, pending = 0;
    const marks = {}, rows = itemsIn(sheet).map(it => {
      const ans = answers[it.k] || {}, v = chosen(it, ans), k = keyFor(key, it, ans) || {};
      const photos = photosOf(a.id, it.k).length;
      const auto = autoMarks(v, k, ans.a, photos);
      const got = manual && manual[it.k] !== undefined && manual[it.k] !== null ? Number(manual[it.k]) : auto;
      max += Number(v.m) || 0;
      if (got === null) pending++; else { score += got; marks[it.k] = got; }
      return { it, ans, v, k, auto, got, photos };
    });
    return { rows, marks, score: half(score), max, pending };
  }

  /* an answer in words, as the student gave it */
  function givenText(v, a) {
    if (isEmpty(a)) return '';
    const words = v.t === 'ar' ? arWords() : v.t === 'tf' ? tfWords() : v.opts || [];
    if (single(v.t) || v.t === 'ar' || v.t === 'tf') return words[a] === undefined ? '' : '(' + abc(Number(a)) + ') ' + words[a];
    if (v.t === 'multi') return [].concat(a).map(i => '(' + abc(Number(i)) + ') ' + words[i]).join(', ');
    if (v.t === 'match') return v.left.map((l, i) => l + ' → ' + (isEmpty(a[i]) ? '—' : v.right[a[i]])).join('; ');
    if (v.t === 'order') return [].concat(a).map(i => v.items[i]).join(' → ');
    if (v.t === 'case') return v.parts.map((p, i) => '(' + ROMAN[i] + ') ' + (givenText(p, a[i]) || '—')).join('; ');
    return String(a);
  }
  const keyText = (v, k) => {
    if (!k) return '';
    if (single(v.t) || v.t === 'ar' || v.t === 'tf') return givenText(v, k.a);
    if (v.t === 'multi' || v.t === 'order' || v.t === 'match') return givenText(v, k.a);
    if (v.t === 'blank' || v.t === 'oneword') return (k.acc || []).join(' / ');
    if (v.t === 'numeric') return k.num + (k.tol ? ' ± ' + k.tol : '');
    if (v.t === 'case') return v.parts.map((p, i) => '(' + ROMAN[i] + ') ' + (keyText(p, k.parts[i]) || '—')).join('; ');
    return k.model || '';
  };
  /* the question as the sheet has it (no answers) */
  function sheetQuestion(v) {
    return [v.t === 'ar' ? h('p', { dir: 'auto' }, h('b', null, t('assertion') + ': '), v.text) : h('p', { class: 'qtext', dir: 'auto' }, v.text),
      v.t === 'ar' ? h('p', { dir: 'auto' }, h('b', null, t('reason') + ': '), v.reason || '') : null,
      v.img ? h('img', { class: 'qimg', src: v.img, alt: t('image') }) : null,
      v.passage ? h('p', { class: 'passage', dir: 'auto' }, v.passage) : null].filter(Boolean);
  }
  const photoRows = list => (list.length ? h('div', { class: 'chips' }, list.map((f, i) => h('button', { type: 'button', class: 'pickchip', 'data-photo': f.id, onclick: () => { beep('click'); g.Files.view(f); } }, '🖼️ ' + t('photoN', { n: i + 1 })))) : null);

  /* the sheet and key of an exam (the sheet is fetched only when somebody needs it) */
  async function papersOf(examId) {
    const row = DB.where('exam_sheets', { online_exam_id: examId })[0], keyRow = DB.where('exam_keys', { online_exam_id: examId })[0];
    const sheet = row ? (await DB.picture('exam_sheets', row.id, 'questions')) || null : null;
    return { sheet, key: keyRow ? keyRow.answers || {} : null };
  }

  /* ---------- the teacher's side of an online exam ---------- */
  const stateChip = e => {
    if (e.released) return h('span', { class: 'chip ok' }, '📣 ' + t('resultOut'));
    const n = now();
    if (n < at(e.date, e.from_time)) return h('span', { class: 'chip' }, '🕒 ' + t('examSoon'));
    if (n <= at(e.date, e.to_time)) return h('span', { class: 'chip warn' }, '🟢 ' + t('openNow'));
    return h('span', { class: 'chip warn' }, '📝 ' + t('toCheck'));
  };
  const onlinePick = { section: '' };
  function onlinePage(root) {
    const secs = M().mySections();
    const box = h('div', { class: 'stack' });
    const paint = () => {
      const ids = new Set(secs.map(s => s.id));
      const list = DB.live('online_exams').filter(e => (onlinePick.section ? e.section_id === onlinePick.section : ids.has(e.section_id)))
        .sort((a, b) => String(b.date + b.from_time).localeCompare(String(a.date + a.from_time)));
      clear(box).append(list.length ? h('div', { class: 'rows' }, list.map(e => {
        const atts = DB.where('exam_attempts', { online_exam_id: e.id }), total = M().studentsIn(e.section_id).length;
        return h('button', { type: 'button', class: 'row', 'data-exam': e.id, onclick: () => { beep('click'); g.App.go('do-exams-sit~' + e.id); } },
          h('span', { class: 'avatar', 'aria-hidden': 'true' }, '🖥️'),
          h('span', { class: 'grow' }, h('strong', { dir: 'auto' }, e.title), h('small', null, [M().sectionName(e.section_id), subName(e.subject_id), when(e), t('startedCount', { n: atts.length, total })].join(' · '))),
          stateChip(e));
      })) : Sc().empty(t('noExams'), '🖥️'));
    };
    const pick = secs.length ? M().picker('exSec', t('class'), [['', t('all')]].concat(secs.map(s => [s.id, M().sectionName(s.id)])), onlinePick.section, v => { onlinePick.section = v; paint(); }) : null;
    paint();
    Sc().shell(root, { title: t('onlineExams'), icon: '🖥️', body: h('div', { class: 'stack' }, h('div', { class: 'tools' }, pick), h('p', { class: 'muted center' }, t('onlineHow')), box) });
    refresh(['online_exams', 'exam_attempts']).then(() => { if (document.contains(box)) paint(); });
  }

  async function sitPage(root, id) {
    let e = DB.get('online_exams', id);
    if (!e) return onlinePage(root);
    const holder = h('div', { class: 'stack' }, h('p', { class: 'muted center' }, t('loading')));
    Sc().shell(root, { title: t('onlineExam'), icon: '🖥️', body: holder });
    await syncClock();
    await refresh(['online_exams', 'exam_attempts', 'exam_checks', 'exam_sheets', 'exam_keys', 'files']);
    let papers;
    try { papers = await papersOf(id); } catch (err) { clear(holder).append(Sc().empty(t('errNetwork'), '📡')); return; }
    const may = mine(e) && can('online_exams', 'u') && live();
    const paint = () => {
      e = DB.get('online_exams', id);
      if (!e) return;
      const kids = M().studentsIn(e.section_id);
      const atts = DB.where('exam_attempts', { online_exam_id: id });
      const rows = kids.map(s => {
        const a = atts.find(x => x.student_id === s.id), chk = a && checkOf(a.id);
        let chip, words = '';
        if (!a) chip = h('span', { class: 'chip off' }, t(now() > at(e.date, e.to_time) || e.released ? 'missedTest' : 'notStarted'));
        else {
          const writing = !a.submitted_at && !e.released && now() <= deadlineOf(e, a);
          const r = papers.sheet && papers.key ? tally(papers.sheet, papers.key, a, chk && chk.marks) : null;
          if (writing) chip = h('span', { class: 'chip warn' }, '✍️ ' + t('writingNow'));
          else if (r && r.pending) chip = h('span', { class: 'chip warn' }, '👀 ' + t('toCheckN', { n: r.pending }));
          else chip = h('span', { class: 'chip ok' }, r ? t('scoreOf', { score: chk ? chk.score : r.score, total: r.max }) : '✅');
          words = [a.away ? t('leftScreenN', { n: a.away }) : '', chk ? t('checked') : ''].filter(Boolean).join(' · ');
        }
        return h(a ? 'button' : 'div', Object.assign({ class: 'row' + (a ? '' : ' static'), 'data-pupil': s.id }, a ? { type: 'button', onclick: () => { beep('click'); g.App.go('do-exams-check~' + a.id); } } : {}),
          avatar(s, '🧒'), h('span', { class: 'grow' }, h('strong', null, s.name), h('small', null, [s.roll_no ? t('rollNo') + ' ' + s.roll_no : '', words].filter(Boolean).join(' · '))), chip);
      });
      const sent = atts.filter(a => a.submitted_at || now() > deadlineOf(e, a)).length;
      clear(holder).append(...[
        h('div', { class: 'panel' }, h('h2', { dir: 'auto' }, e.title), h('p', { class: 'muted' }, [M().sectionName(e.section_id), subName(e.subject_id), examName(e.exam_type_id)].filter(Boolean).join(' · ')),
          h('p', null, '🗓️ ' + when(e) + ' · ⏱️ ' + t('minutes', { n: e.minutes }) + ' · ' + t('marksShort', { n: e.max_marks })), stateChip(e),
          h('p', { class: 'muted' }, t('sitCount', { sent, writing: atts.length - sent, total: kids.length })),
          h('div', { class: 'actions start paperacts' },
            may && !e.released ? btn('📣', t('declareResult'), () => declare(e, papers, paint), 'primary', { id: 'declare' }) : null,
            e.released && e.exam_type_id && can('marks', 'c') && atts.length ? btn('💯', t('toReportCard'), () => toReport(e, atts), 'soft', { id: 'examReport' }) : null,
            may && !e.released ? btn('🕒', t('changeTime'), () => changeTime(e, paint), 'soft', { id: 'changeTime' }) : null,
            may && !atts.length ? btn('🗑️', t('delete'), async () => {
              if (!(await confirm(t('deleteAsk', { name: e.title }), '', { icon: '🗑️', danger: true }))) return;
              try { await DB.remove('online_exams', e.id); } catch (err) { return oops(t('oops'), err.message); }
              g.App.back('do-exams-online');
            }, 'soft', { id: 'examDelete' }) : null)),
        h('div', { class: 'rows' }, rows)
      ].filter(Boolean));
    };
    paint();
  }

  function changeTime(e, done) {
    const date = h('input', { type: 'date', id: 'ctDate' });
    date.value = e.date;
    const from = h('input', { type: 'time', id: 'ctFrom' });
    from.value = String(e.from_time).slice(0, 5);
    const to = h('input', { type: 'time', id: 'ctTo' });
    to.value = String(e.to_time).slice(0, 5);
    const minutes = h('input', { type: 'number', id: 'ctMinutes', min: 5, max: 360, step: 5 });
    minutes.value = e.minutes;
    modal({ icon: '🕒', title: t('changeTime'), body: h('div', { class: 'stack' }, field(t('date'), date), h('div', { class: 'two' }, field(t('opensAt'), from), field(t('closesAt'), to)), field(t('timeMinutes'), minutes)),
      actions: [{ icon: '↩️', label: t('cancel') }, { icon: '💾', label: t('save'), kind: 'primary', id: 'ctSave', run: async () => {
        const m = Number(minutes.value);
        if (!date.value || to.value <= from.value || !(m >= 5 && m <= 360)) { await oops(t('oops'), t('checkTimes')); return false; }
        try { await DB.update('online_exams', e.id, { date: date.value, from_time: from.value, to_time: to.value, minutes: m }); }
        catch (err) { oops(t('oops'), err.message); return false; }
        saved();
        done();
        return true;
      } }] });
  }

  async function declare(e, papers, done) {
    await refresh(['exam_attempts', 'exam_checks', 'files']);
    if (!papers.sheet || !papers.key) return oops(t('oops'), t('errNetwork'));
    const atts = DB.where('exam_attempts', { online_exam_id: e.id });
    const rows = atts.map(a => { const chk = checkOf(a.id); return { a, chk, r: tally(papers.sheet, papers.key, a, chk && chk.marks) }; });
    const left = rows.filter(x => x.r.pending).length;
    if (left) return oops(t('declareResult'), t('declareBlocked', { n: left }));
    const writing = atts.filter(a => !a.submitted_at && now() <= deadlineOf(e, a)).length;
    const open = now() <= at(e.date, e.to_time);
    const warn = writing ? t('declareWriting', { n: writing }) : open ? t('declareOpen') : '';
    if (!(await confirm(t('declareResult'), [warn, t('declareSure')].filter(Boolean).join(' '), { icon: '📣' }))) return;
    try {
      for (const x of rows) {
        const row = { marks: x.r.marks, score: x.r.score, max: x.r.max };
        if (x.chk) await DB.update('exam_checks', x.chk.id, row, { quiet: true });
        else await DB.insert('exam_checks', Object.assign({ attempt_id: x.a.id, student_id: x.a.student_id, remark: '' }, row), { quiet: true });
      }
      await DB.update('online_exams', e.id, { released: true });
    } catch (err) { return oops(t('oops'), err.message); }
    celebrate(t('resultOut'), e.title, '📣');
    done();
  }

  function toReport(e, atts) {
    const list = atts.map(a => { const chk = checkOf(a.id), s = DB.get('students', a.student_id); return chk && s ? { s, got: Number(chk.score), of: Number(chk.max) } : null; }).filter(Boolean);
    return g.Online.toMarks({ sectionId: e.section_id, subjectId: e.subject_id, examTypeId: e.exam_type_id, title: e.title, list });
  }

  /* one child's paper, question by question */
  async function checkPage(root, attemptId) {
    const a = DB.get('exam_attempts', attemptId);
    const e = a && DB.get('online_exams', a.online_exam_id);
    if (!e) return onlinePage(root);
    const holder = h('div', { class: 'stack' }, h('p', { class: 'muted center' }, t('loading')));
    Sc().shell(root, { title: t('checkAnswers'), icon: '👀', body: holder });
    await refresh(['exam_checks', 'files']);
    let papers;
    try { papers = await papersOf(e.id); } catch (err) { papers = {}; }
    if (!papers.sheet || !papers.key) { clear(holder).append(Sc().empty(t('errNetwork'), '📡')); return; }
    const s = DB.get('students', a.student_id) || {};
    const chk = checkOf(attemptId);
    const may = can('exam_checks', chk ? 'u' : 'c') && live();
    const first = tally(papers.sheet, papers.key, a, chk && chk.marks);
    const boxes = new Map();
    const total = h('p', { class: 'note center', id: 'checkTotal' });
    const sum = () => {
      let got = 0, left = 0;
      for (const [, b] of boxes) { if (b.value === '') left++; else got += Number(b.value); }
      total.textContent = t('scoreOf', { score: half(got), total: first.max }) + (left ? ' · ' + t('toCheckN', { n: left }) : '');
    };
    const cards = first.rows.map((r, i) => {
      const box = h('input', { type: 'number', min: 0, max: r.v.m, step: 0.5, class: 'mini', 'data-mark': r.it.k, 'aria-label': t('marks') + ' ' + (i + 1), disabled: !may });
      box.value = r.got === null ? '' : r.got;
      box.addEventListener('input', () => { if (box.value !== '' && (Number(box.value) < 0 || Number(box.value) > r.v.m)) box.value = Math.max(0, Math.min(r.v.m, Number(box.value))); sum(); });
      boxes.set(r.it.k, box);
      const given = givenText(r.v, r.ans.a), key = keyText(r.v, r.k);
      return h('div', { class: 'panel qcheck' + (r.auto === null ? ' wait' : ''), 'data-k': r.it.k },
        h('div', { class: 'qhead' }, h('b', null, t('questionN', { n: i + 1 })), r.it.or ? h('span', { class: 'chip' }, r.ans.alt ? 'B' : 'A') : null, h('span', { class: 'chip' }, FACE[r.v.t] + ' ' + kindName(r.v.t))),
        ...sheetQuestion(r.v),
        h('p', { class: 'given', dir: 'auto' }, h('b', null, t('theirAnswer') + ': '), given || h('span', { class: 'muted' }, t(r.photos ? 'seePhoto' : 'noAnswer'))),
        photoRows(photosOf(a.id, r.it.k)),
        key ? h('p', { class: 'keyline', dir: 'auto' }, '🔑 ' + key) : null,
        h('label', { class: 'markline' }, h('span', null, t('marks')), box, h('span', null, '/ ' + r.v.m), r.auto !== null ? h('span', { class: 'muted' }, t('autoMarked')) : null));
    });
    const remark = text({ maxLength: 300, id: 'checkRemark' }, chk ? chk.remark : '');
    const atts = DB.where('exam_attempts', { online_exam_id: e.id }).sort((x, y) => String((DB.get('students', x.student_id) || {}).name || '').localeCompare(String((DB.get('students', y.student_id) || {}).name || '')));
    const next = atts[atts.findIndex(x => x.id === attemptId) + 1];
    const save = async () => {
      const marks = {};
      let score = 0;
      for (const [k, b] of boxes) if (b.value !== '') { marks[k] = Number(b.value); score += Number(b.value); }
      const row = { marks, score: half(score), max: first.max, remark: remark.value.trim() };
      try {
        const old = checkOf(attemptId);
        if (old) await DB.update('exam_checks', old.id, row);
        else await DB.insert('exam_checks', Object.assign({ attempt_id: attemptId, student_id: a.student_id }, row));
      } catch (err) { oops(t('oops'), err.message); return false; }
      saved();
      return true;
    };
    clear(holder).append(...[
      h('div', { class: 'panel' }, h('h2', null, s.name || ''), h('p', { class: 'muted' }, [e.title, s.roll_no ? t('rollNo') + ' ' + s.roll_no : ''].filter(Boolean).join(' · ')),
        a.away ? h('p', { class: 'chip warn' }, t('leftScreenN', { n: a.away })) : null, total),
      ...cards,
      may ? h('div', { class: 'panel' }, field(t('remark'), remark), h('div', { class: 'actions mid' },
        btn('💾', t('save'), async () => { if (await save()) g.App.back('do-exams-sit~' + e.id); }, 'soft', { id: 'checkSave' }),
        next ? btn('➡️', t('saveNext'), async () => { if (await save()) { location.replace('#do-exams-check~' + next.id); } }, 'primary', { id: 'checkNext' }) : null)) : null
    ].filter(Boolean));
    sum();
  }

  /* ---------- the family's side ---------- */
  const myKids = () => Sc().mine().students.filter(s => s.active !== false);
  const examsOf = s => DB.live('online_exams').filter(e => e.section_id === s.section_id).sort((a, b) => String(b.date + b.from_time).localeCompare(String(a.date + a.from_time)));
  function familyRow(e, s) {
    const a = attemptOf(e.id, s.id), st = stateOf(e, a, now()), chk = a && checkOf(a.id);
    const go = () => g.App.go('do-exams-take~' + e.id + '~' + s.id);
    let chip = null, button = null;
    if (st === 'soon') chip = h('span', { class: 'chip' }, '🕒 ' + t('examSoon'));
    else if (st === 'open') button = live() && can('exam_attempts', 'c') ? btn('✏️', t('startExam'), go, 'primary small', { 'data-take': e.id + '-' + s.id }) : null;
    else if (st === 'writing') button = live() ? btn('✏️', t('continueExam'), go, 'primary small', { 'data-take': e.id + '-' + s.id }) : null;
    else if (st === 'sent') chip = h('span', { class: 'chip ok' }, '✅ ' + t('examSent'));
    else if (st === 'result') {
      chip = h('span', { class: 'chip ok' }, chk ? '🏆 ' + t('scoreOf', { score: chk.score, total: chk.max }) : '✅ ' + t('examSent'));
      if (chk) button = btn('👀', t('viewResult'), () => g.App.go('do-exams-result~' + a.id), 'soft small', { 'data-result': e.id + '-' + s.id });
    } else chip = h('span', { class: 'chip warn' }, '⌛ ' + t('missedTest'));
    return h('div', { class: 'row static examrow', 'data-exam': e.id }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, '🖥️'),
      h('span', { class: 'grow' }, h('strong', { dir: 'auto' }, e.title), h('small', null, [subName(e.subject_id), when(e), t('minutes', { n: e.minutes })].join(' · ')), chip), button);
  }
  function familyPage(root) {
    const box = h('div', { class: 'stack' });
    const paint = () => {
      const kids = myKids();
      clear(box);
      for (const s of kids) {
        const list = examsOf(s);
        if (!list.length) continue;
        if (kids.length > 1) box.append(h('h3', null, s.name));
        box.append(h('div', { class: 'rows' }, list.map(e => familyRow(e, s))));
      }
      if (!box.firstChild) box.append(Sc().empty(t('noExams'), '📝'));
    };
    paint();
    Sc().shell(root, { title: t('examination'), icon: '📝', body: box });
    syncClock().then(() => refresh(['online_exams', 'exam_attempts', 'exam_checks'])).then(() => { if (document.contains(box)) paint(); });
  }
  /* on the home page, while an exam is on */
  function nudge() {
    if (!family() || DB.pastYear()) return null;
    const on = [];
    for (const s of myKids()) {
      for (const e of examsOf(s)) {
        const st = stateOf(e, attemptOf(e.id, s.id), now());
        if (st === 'open' || st === 'writing' || (st === 'soon' && e.date === U.today())) on.push({ e, s, st });
      }
    }
    if (!on.length) return null;
    return h('section', { class: 'panel nudge', id: 'examNudge' }, h('h3', null, '🖥️ ' + t('onlineExam')), h('div', { class: 'rows' }, on.map(({ e, s, st }) => h('div', { class: 'row static' },
      h('span', { class: 'grow' }, h('strong', { dir: 'auto' }, e.title), h('small', null, [myKids().length > 1 ? s.name : '', subName(e.subject_id), when(e)].filter(Boolean).join(' · '))),
      st === 'soon' ? h('span', { class: 'chip' }, '🕒 ' + String(e.from_time).slice(0, 5)) : btn('✏️', t(st === 'writing' ? 'continueExam' : 'startExam'), () => g.App.go('do-exams-take~' + e.id + '~' + s.id), 'primary small')))));
  }

  /* the server's copy of a child's attempt, or a fresh one */
  let onScreen = null; /* the exam being written right now */
  async function takePage(root, examId, studentId) {
    const s = DB.get('students', studentId);
    let e = DB.get('online_exams', examId);
    if (!s || !e || !myKids().some(x => x.id === studentId)) return familyPage(root);
    const holder = h('div', { class: 'stack takepage' }, h('p', { class: 'muted center' }, t('loading')));
    Sc().shell(root, { title: e.title, icon: '✏️', body: holder });
    await syncClock();
    await refresh(['online_exams', 'exam_attempts', 'exam_sheets', 'files']);
    e = DB.get('online_exams', examId);
    if (!e || !document.contains(holder)) return;
    let a = attemptOf(examId, studentId);
    const st = stateOf(e, a, now());
    const say = (ic, words, more) => clear(holder).append(h('div', { class: 'panel center' }, h('p', { class: 'big', 'aria-hidden': 'true' }, ic), h('p', null, words), more || null,
      btn('↩️', t('back'), () => g.App.back('do-exams'), 'soft')));
    if (st === 'soon') return say('🕒', t('opensOn', { when: when(e) }));
    if (st === 'sent') return say('✅', t('examSubmitted'));
    if (st === 'missed') return say('⌛', t('examOver'));
    if (st === 'result') return resultPage(root, a.id);
    if (!a) {
      const lines = String(e.instructions || '').split('\n').map(x => x.trim()).filter(Boolean);
      clear(holder).append(h('div', { class: 'panel' }, h('h2', { dir: 'auto' }, e.title), h('p', null, [subName(e.subject_id), s.name].join(' · ')),
        h('p', null, '⏱️ ' + t('minutes', { n: e.minutes }) + ' · ' + t('marksShort', { n: e.max_marks }) + ' · ' + t('closesOn', { time: String(e.to_time).slice(0, 5) })),
        lines.length ? h('ol', { class: 'rules' }, lines.map(x => h('li', { dir: 'auto' }, x))) : null,
        h('p', { class: 'note' }, '📵 ' + t('stayHere')),
        h('div', { class: 'actions mid' }, btn('▶️', t('startExam'), async () => {
          if (!(await confirm(t('startExam'), t('startSure', { n: e.minutes }), { icon: '⏱️', yes: t('startExam') }))) return;
          try { await DB.insert('exam_attempts', { online_exam_id: examId, student_id: studentId, started_at: new Date(now()).toISOString(), answers: {}, away: 0 }, { quiet: true }); }
          catch (err) { return oops(t('oops'), err.message); }
          takePage(root, examId, studentId);
        }, 'primary', { id: 'examStart' }))));
      return;
    }
    let sheet = null;
    try { sheet = (await papersOf(examId)).sheet; } catch (err) { /* said below */ }
    if (!sheet) return say('📡', t('errNetwork'));
    writeExam(holder, e, a, s, sheet);
  }

  /* the paper being written: one question at a time, saved as it goes, sent by itself when time is up */
  function writeExam(holder, e, a, s, sheet) {
    const draftKey = 'exam:' + a.id;
    const local = (() => { try { return JSON.parse(U.read(draftKey) || 'null'); } catch (err) { return null; } })();
    const server = copy(a.answers) || {};
    const answers = local && (local._rev || 0) > (server._rev || 0) ? local : server;
    let away = Math.max(Number(a.away) || 0, 0), picking = false, over = false, chain = Promise.resolve(), waiting = 0, current = 0;
    const order = [];
    sheet.list.forEach((sec, si) => {
      const items = sheet.mix ? mix(sec.items, a.id + si) : sec.items;
      items.forEach(it => order.push({ it, head: sec.head, note: sec.note }));
    });
    const marked = new Set();
    const deadline = deadlineOf(e, a);
    const ansOf = k => answers[k] || (answers[k] = {});
    const doneQ = it => { const x = answers[it.k]; return !!(x && !isEmpty(x.a)) || photosOf(a.id, it.k).length > 0; };

    const saveState = h('span', { class: 'savestate', 'aria-live': 'polite' });
    /* saves go out one after another, so an older one never lands on top of a newer one */
    const push = extra => {
      const run = chain.then(async () => {
        const body = Object.assign({ answers: copy(answers), away }, extra || {});
        await quietly(() => DB.update('exam_attempts', a.id, body, { quiet: true }));
        saveState.textContent = '✅';
      });
      chain = run.catch(() => { saveState.textContent = '📡'; });
      return run;
    };
    const later = () => {
      answers._rev = (answers._rev || 0) + 1;
      U.write(draftKey, JSON.stringify(answers));
      saveState.textContent = '💾';
      paintTop();
      clearTimeout(waiting);
      waiting = setTimeout(() => push().catch(() => {}), 1500);
    };

    const timerBox = h('b', { class: 'clockface', id: 'examClock', role: 'timer' });
    const count = h('span', { id: 'answeredCount' });
    const palette = h('div', { class: 'palette', role: 'group', 'aria-label': t('question') });
    const qbox = h('div', { class: 'panel qcard', id: 'qcard' });
    const paintTop = () => {
      count.textContent = t('answeredN', { n: order.filter(x => doneQ(x.it)).length, total: order.length });
      clear(palette).append(...order.map((x, i) => h('button', { type: 'button', class: 'pal' + (i === current ? ' now' : '') + (doneQ(x.it) ? ' done' : '') + (marked.has(x.it.k) ? ' mark' : ''), 'data-go': i,
        'aria-current': i === current ? 'true' : null, 'aria-label': t('questionN', { n: i + 1 }), onclick: () => { beep('click'); show(i); } }, String(i + 1))));
    };

    /* the answer inputs of one question; set(value) keeps what is chosen */
    function inputs(v, value, set, seed) {
      const out = h('div', { class: 'stack answerbox' });
      const order4 = n => (sheet.mix ? mix([...Array(n).keys()], seed) : [...Array(n).keys()]);
      if (single(v.t) || v.t === 'ar' || v.t === 'tf') {
        const words = v.t === 'ar' ? arWords() : v.t === 'tf' ? tfWords() : v.opts, name = 'w' + seed;
        const idx = single(v.t) ? order4(words.length) : words.map((w, i) => i);
        idx.forEach((i, n) => out.append(h('label', { class: 'optline choice' }, h('input', { type: 'radio', name, checked: value !== undefined && value !== null && value !== '' && Number(value) === i, 'data-pick': i, onchange: () => set(i) }), h('span', { dir: 'auto' }, '(' + abc(n) + ') ' + words[i]))));
      } else if (v.t === 'multi') {
        const on = new Set([].concat(value || []).map(Number));
        order4(v.opts.length).forEach((i, n) => out.append(h('label', { class: 'optline choice' }, h('input', { type: 'checkbox', checked: on.has(i), 'data-pick': i, onchange: ev => { if (ev.target.checked) on.add(i); else on.delete(i); set([...on].sort((x, y) => x - y)); } }), h('span', { dir: 'auto' }, '(' + abc(n) + ') ' + v.opts[i]))));
        out.prepend(h('p', { class: 'muted' }, t('tickAll')));
      } else if (v.t === 'blank' || v.t === 'oneword' || v.t === 'numeric') {
        const box = text({ maxLength: 120, 'data-answer': seed, 'aria-label': t('yourAnswer'), placeholder: t('yourAnswer'), inputMode: v.t === 'numeric' ? 'decimal' : 'text', autocomplete: 'off' }, value);
        box.addEventListener('input', () => set(box.value));
        out.append(box);
      } else if (v.t === 'match') {
        const picked = v.left.map((l, i) => (value && value[i] !== undefined && value[i] !== null ? String(value[i]) : ''));
        v.left.forEach((l, i) => {
          const sel = select(null, [['', t('choose')]].concat(v.right.map((r, j) => [String(j), r])), picked[i], { 'aria-label': l, 'data-match': i });
          sel.addEventListener('change', () => { picked[i] = sel.value; set(picked.map(x => (x === '' ? '' : Number(x)))); });
          out.append(h('div', { class: 'pairline' }, h('span', { dir: 'auto' }, (i + 1) + '. ' + l), h('span', { 'aria-hidden': 'true' }, '→'), sel));
        });
      } else if (v.t === 'order') {
        let seq = [].concat(value || []).filter(x => x !== '' && x !== null).map(Number);
        const list = h('ol', { class: 'seq' }), pool = h('div', { class: 'chips' });
        const draw = () => {
          clear(list).append(...seq.map(i => h('li', { dir: 'auto' }, v.items[i])));
          clear(pool).append(...v.items.map((x, i) => h('button', { type: 'button', class: 'pickchip', 'data-seq': i, disabled: seq.includes(i), onclick: () => { beep('click'); seq.push(i); set(seq.slice()); draw(); } }, x)),
            seq.length ? h('button', { type: 'button', class: 'pickchip', 'data-seq': 'reset', onclick: () => { beep('click'); seq = []; set([]); draw(); } }, '↺ ' + t('startAgain')) : '');
        };
        draw();
        out.append(h('p', { class: 'muted' }, t('tapInOrder')), pool, list);
      } else if (v.t === 'case') {
        const values = Object.assign({}, value || {});
        v.parts.forEach((p, i) => out.append(h('div', { class: 'qpart' }, h('p', { dir: 'auto' }, h('b', null, '(' + ROMAN[i] + ') '), p.text, ' ', h('small', { class: 'muted' }, t('marksShort', { n: p.m }))),
          inputs(p, values[i], x => { values[i] = x; set(Object.assign({}, values)); }, seed + '-' + i))));
      } else {
        const box = area({ rows: v.t === 'la' ? 8 : 4, maxLength: 5000, 'data-answer': seed, 'aria-label': t('yourAnswer'), placeholder: t('writeAnswer') }, value);
        box.addEventListener('input', () => set(box.value));
        out.append(box);
      }
      return out;
    }

    /* photos of an answer written on paper */
    function photoBox(k) {
      const box = h('div', { class: 'stack ansphotos' });
      const draw = () => {
        const list = photosOf(a.id, k);
        const input = h('input', { type: 'file', accept: 'image/*', hidden: true, 'data-photoin': k, onchange: async ev => {
          const f = ev.target.files[0];
          ev.target.value = '';
          picking = false;
          if (!f) return;
          const ride = g.Doodles.bus(t('uploading'));
          try {
            let small = f;
            try { small = fromData(await shrink(f, 1600), 'answer-' + (list.length + 1) + '.jpg'); } catch (err) { /* a large photo goes as it is */ }
            await g.Files.save(small, { area: 'exam', ref_id: a.id + '.' + k, student_id: s.id });
            toast(t('fileSaved'), '📎');
          } catch (err) { oops(t('oops'), err.message); }
          finally { ride.close(); draw(); paintTop(); }
        } });
        const pick = h('label', { class: 'btn soft small filebtn', tabIndex: 0, role: 'button', onkeydown: ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); input.click(); } } }, icon('📷'), h('span', null, t('addAnswerPhoto')), input);
        input.addEventListener('click', () => { picking = true; });
        input.addEventListener('cancel', () => { picking = false; });
        clear(box).append(...[
          list.length ? h('div', { class: 'rows' }, list.map((f, i) => h('div', { class: 'row static' }, h('button', { type: 'button', class: 'grow plain', onclick: () => g.Files.view(f) }, h('strong', null, '🖼️ ' + t('photoN', { n: i + 1 }))),
            ibtn('🗑️', t('delete') + ' ' + t('photoN', { n: i + 1 }), async () => { try { await g.Files.remove(f); } catch (err) { return oops(t('oops'), err.message); } draw(); paintTop(); })))) : null,
          list.length < 4 ? pick : null].filter(Boolean));
      };
      draw();
      return box;
    }

    function show(i) {
      current = Math.max(0, Math.min(order.length - 1, i));
      const { it, head, note } = order[current], x = answers[it.k] || {};
      const v = chosen(it, x);
      const alt = it.or ? h('div', { class: 'chips' }, ['A', 'B'].map((name, n) => h('button', { type: 'button', class: 'pickchip' + ((x.alt || 0) === n ? ' on' : ''), 'data-alt': n, onclick: () => {
        if ((x.alt || 0) === n) return;
        beep('click');
        const y = ansOf(it.k);
        y.alt = n;
        delete y.a;
        later();
        show(current);
      } }, t('questionN', { n: name })))) : null;
      const keep = val => { ansOf(it.k).a = val; later(); };
      clear(qbox).append(...[
        head ? h('p', { class: 'muted sechead' }, [head, note].filter(Boolean).join(' · ')) : null,
        h('div', { class: 'qhead' }, h('h3', null, t('questionN', { n: current + 1 })), h('span', { class: 'chip' }, t('marksShort', { n: v.m }))),
        alt,
        ...sheetQuestion(v),
        inputs(v, x.a, keep, a.id + it.k + (x.alt || 0)),
        written(v.t) || v.t === 'case' ? photoBox(it.k) : null,
        h('div', { class: 'actions mid takenav' },
          btn('⬅️', t('previous'), () => { beep('click'); show(current - 1); }, 'soft', { id: 'qPrev', disabled: current === 0 }),
          btn('🔖', t(marked.has(it.k) ? 'marked' : 'markReview'), () => { beep('pop'); if (marked.has(it.k)) marked.delete(it.k); else marked.add(it.k); show(current); }, 'soft', { id: 'qMark' }),
          btn('➡️', t('next'), () => { beep('click'); show(current + 1); }, 'primary', { id: 'qNext', disabled: current === order.length - 1 }))
      ].filter(Boolean));
      paintTop();
    }

    const stop = () => {
      over = true;
      clearInterval(tick);
      clearTimeout(waiting);
      document.removeEventListener('visibilitychange', hidden);
      if (onScreen === holder) onScreen = null;
    };
    const finish = async auto => {
      if (over) return;
      const left = order.filter(x => !doneQ(x.it)).length;
      if (!auto && !(await confirm(t('submitExam'), [left ? t('unanswered', { n: left }) : '', t('submitSure')].filter(Boolean).join(' '), { icon: '📨', yes: t('submitExam') }))) return;
      if (over) return;
      stop();
      const body = { submitted_at: new Date(now()).toISOString() };
      let sent = false;
      try { await push(body); sent = true; }
      catch (err) {
        if (!auto) { over = false; tick = setInterval(step, 1000); document.addEventListener('visibilitychange', hidden); onScreen = holder; return oops(t('oops'), err.message); }
      }
      g.UI.closeAll();
      if (!sent) {
        /* time is up and the line is down: the server still takes the answers for two minutes */
        if (document.contains(holder)) clear(holder).append(h('div', { class: 'panel center', id: 'examWaiting' }, h('p', { class: 'big', 'aria-hidden': 'true' }, '📡'), h('p', null, t('errNetwork'))));
        for (let i = 0; i < 22 && !sent; i++) {
          await new Promise(res => setTimeout(res, 5000));
          try { await push(body); sent = true; } catch (err) { /* once more */ }
        }
      }
      if (sent) U.drop(draftKey);
      if (document.contains(holder)) {
        clear(holder).append(h('div', { class: 'panel center' }, h('p', { class: 'big', 'aria-hidden': 'true' }, !sent ? '📡' : auto ? '⌛' : '🎉'), h('p', null, t(!sent ? 'errNetwork' : auto ? 'timeUp' : 'examSubmitted')),
          btn('↩️', t('back'), () => g.App.back('do-exams'), 'primary', { id: 'examDone' })));
      }
      if (!auto && sent) celebrate(t('examSubmitted'), e.title, '🎉');
    };
    const step = () => {
      if (!document.contains(holder)) { stop(); push().catch(() => {}); return; }
      const left = Math.max(0, Math.round((deadline - now()) / 1000));
      timerBox.textContent = '⏱️ ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
      timerBox.classList.toggle('low', left <= 60);
      if (left === 60) { beep('pop'); toast(t('oneMinute'), '⏱️'); }
      if (left <= 0) finish(true);
    };
    const hidden = () => {
      if (document.hidden) { if (!picking && !over) { away++; later(); push().catch(() => {}); } }
      else { picking = false; step(); }
    };
    let tick = setInterval(step, 1000);
    document.addEventListener('visibilitychange', hidden);
    onScreen = holder;
    clear(holder).append(
      h('div', { class: 'exambar' }, timerBox, count, saveState),
      palette, qbox,
      h('div', { class: 'actions mid' }, btn('📨', t('submitExam'), () => finish(false), 'primary', { id: 'examSubmit' })),
      h('p', { class: 'muted center' }, '📵 ' + t('stayHere')));
    show(0);
    step();
  }
  const fromData = (data, name) => {
    const [head, b64] = data.split(','), bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new g.File([bytes], name, { type: (head.match(/:(.*?);/) || [])[1] || 'image/jpeg' });
  };
  /* a child reading or writing on paper is not "idle" */
  const writing = () => !!onScreen && document.contains(onScreen);

  /* ---------- a result, question by question ---------- */
  async function resultPage(root, attemptId) {
    const a = DB.get('exam_attempts', attemptId);
    const e = a && DB.get('online_exams', a.online_exam_id);
    const s = a && DB.get('students', a.student_id);
    if (!e || !s) return familyPage(root);
    const holder = h('div', { class: 'stack' }, h('p', { class: 'muted center' }, t('loading')));
    Sc().shell(root, { title: t('resultWord'), icon: '🏆', body: holder });
    await refresh(['exam_checks', 'exam_sheets', 'exam_keys', 'files']);
    const chk = checkOf(attemptId);
    if (!e.released || !chk) { clear(holder).append(Sc().empty(t('examSent'), '⏳')); return; }
    let papers = {};
    try { papers = await papersOf(e.id); } catch (err) { /* the total still shows */ }
    const answers = a.answers || {};
    const pct = Number(chk.max) ? Math.round(Number(chk.score) * 100 / Number(chk.max)) : 0;
    clear(holder).append(...[
      h('div', { class: 'panel center' }, h('h2', { dir: 'auto' }, e.title), h('p', { class: 'muted' }, [s.name, subName(e.subject_id)].join(' · ')),
        h('p', { class: 'score' }, t('scoreOf', { score: chk.score, total: chk.max })), h('p', null, t('percent') + ': ' + pct + '%'),
        chk.remark ? h('p', { class: 'note', dir: 'auto' }, '👩‍🏫 ' + chk.remark) : null),
      ...(papers.sheet ? itemsIn(papers.sheet).map((it, i) => {
        const ans = answers[it.k] || {}, v = chosen(it, ans), k = papers.key ? keyFor(papers.key, it, ans) : null;
        const got = (chk.marks || {})[it.k];
        const given = givenText(v, ans.a), key = k ? keyText(v, k) : '';
        return h('div', { class: 'panel qcheck' }, h('div', { class: 'qhead' }, h('b', null, t('questionN', { n: i + 1 })), h('span', { class: 'chip ' + (got >= v.m ? 'ok' : got > 0 ? 'warn' : 'st-rejected') }, (got === undefined ? '—' : got) + ' / ' + v.m)),
          ...sheetQuestion(v),
          h('p', { class: 'given', dir: 'auto' }, h('b', null, t('yourAnswer') + ': '), given || h('span', { class: 'muted' }, t(photosOf(a.id, it.k).length ? 'seePhoto' : 'noAnswer'))),
          photoRows(photosOf(a.id, it.k)),
          key ? h('p', { class: 'keyline', dir: 'auto' }, h('b', null, t(written(v.t) ? 'modelAnswer' : 'correctAnswer') + ': '), key) : null);
      }) : [])
    ].filter(Boolean));
  }

  /* ---------- the examination page ---------- */
  function hubPage(root) {
    const may = id => { const m = Sc().MODULES.find(x => x.id === id); return !!m && m.show(); };
    const card = (ic, label, sub, route, id) => h('button', { type: 'button', class: 'tile big', id, 'data-go': route, onclick: () => { beep('click'); g.App.go(route); } },
      h('span', { class: 'tic', 'aria-hidden': 'true' }, ic), h('span', null, label), sub ? h('small', null, sub) : null);
    const openNow = DB.live('online_exams').filter(e => !e.released && now() >= at(e.date, e.from_time) && now() <= at(e.date, e.to_time)).length;
    const tiles = [
      can('questions', 'r') ? card('🗃️', t('qbank'), t('questionsN', { n: DB.live('questions').length }), 'do-exams-bank', 'hubBank') : null,
      can('papers', 'r') ? card('📄', t('papers'), t('papersN', { n: DB.live('papers').length }), 'do-exams-papers', 'hubPapers') : null,
      can('online_exams', 'r') ? card('🖥️', t('onlineExams'), openNow ? t('openN', { n: openNow }) : '', 'do-exams-online', 'hubOnline') : null,
      may('exam_schedule') ? card('🗓️', t('dateSheet'), '', 'list-exam_schedule', 'hubDates') : null,
      may('marks') ? card('💯', t('marks'), '', 'do-marks', 'hubMarks') : null,
      may('reportcard') ? card('📄', t('reportCard'), '', 'do-reportcard', 'hubCards') : null,
      may('quiz') ? card('🧠', t('onlineTests'), t('quickTestHint'), 'do-quiz', 'hubQuiz') : null
    ].filter(Boolean);
    Sc().shell(root, { title: t('examination'), icon: '📝', body: h('div', { class: 'stack' }, h('p', { class: 'note center' }, t('examHow')), Sc().tileRow('menu', tiles)) });
  }

  function page(root, rest) {
    const [view, x, y] = String(rest || '').split('~');
    if (family()) {
      if (view === 'take') return takePage(root, x, y);
      if (view === 'result') return resultPage(root, x);
      return familyPage(root);
    }
    if (view === 'bank' && can('questions', 'r')) return bankPage(root);
    if (view === 'papers' && can('papers', 'r')) return papersPage(root);
    if (view === 'paper' && can('papers', 'r')) return paperPage(root, x);
    if (view === 'online') return onlinePage(root);
    if (view === 'sit') return sitPage(root, x);
    if (view === 'check') return checkPage(root, x);
    return hubPage(root);
  }

  g.Modules.exams = page;
  g.Exams = { nudge, writing, autoMarks, number, same, split, build, tally };
})(typeof window !== 'undefined' ? window : globalThis);
