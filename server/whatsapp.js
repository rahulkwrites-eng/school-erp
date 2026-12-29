/* whatsapp.js - the server side of WhatsApp. tools/build.mjs puts this file, the data model and
   the command reader (bot.js) into supabase/functions/whatsapp/index.ts.
   Secrets (Supabase dashboard > Edge Functions > Secrets):
     WA_VERIFY_TOKEN  any long word you make up; type the same one in Meta
     WA_APP_SECRET    Meta app > App settings > Basic > App secret
     WA_TOKEN         permanent access token of the WhatsApp system user
     WA_PHONE_ID      "Phone number ID" from WhatsApp > API Setup
     WA_API_VERSION   optional, default v26.0
     WA_LANG          optional reply language, default en */
(function (g) {
  'use strict';
  const S = g.SCHEMA;
  const PER_TEN_MINUTES = 30;            /* messages from one number before we stop answering */
  const MAX_AGE = 15 * 60;               /* seconds: very old messages are not acted on */
  const ROLE_ORDER = ['super_admin', 'admin', 'teacher', 'staff', 'other', 'parent', 'student'];
  const table = t => (t === 'users' ? 'profiles' : t);
  const blankToNull = row => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v === '' || v === undefined ? null : v]));
  const fail = error => { const e = new Error(error.message || 'database error'); e.code = error.code; throw e; };

  /* the same five calls the practice chat uses, on the real database.
     The secret key opens every school, so each call is held to the sender's school. */
  function adapter(sb, user, school) {
    const only = (q, t) => q.eq(t === 'school' ? 'id' : 'school_id', school);
    const log = async (action, entity, id) => {
      if (entity.endsWith('_attendance') && action === 'create') return;
      await sb.from('audit_log').insert({ school_id: school, by_user: user.username + ' (WhatsApp)', action, entity, record_id: id });
    };
    return {
      async list(t, query) {
        const all = [];
        for (let from = 0; ; from += 1000) {
          let q = only(sb.from(table(t)).select('*'), t);
          for (const [k, v] of Object.entries(query || {})) q = v === null || v === '' ? q.is(k, null) : q.eq(k, v);
          const { data, error } = await q.order('id').range(from, from + 999);
          if (error) fail(error);
          all.push(...data);
          if (data.length < 1000) return all;
        }
      },
      async get(t, id) {
        if (!id) return null;
        const { data, error } = await only(sb.from(table(t)).select('*').eq('id', id), t).maybeSingle();
        if (error) fail(error);
        return data;
      },
      async insert(t, row) {
        const rec = Object.assign({ by_user: user.id }, row, t === 'school' ? {} : { school_id: school });
        const { data, error } = await sb.from(table(t)).insert(blankToNull(rec)).select().single();
        if (error) fail(error);
        await log('create', t, data.id);
        return data;
      },
      async update(t, id, patch) {
        const clean = blankToNull(patch);
        delete clean.school_id;
        const { error } = await only(sb.from(table(t)).update(clean).eq('id', id), t);
        if (error) fail(error);
        await log('update', t, id);
      },
      async remove(t, id) {
        const { error } = await only(sb.from(table(t)).delete().eq('id', id), t);
        if (error && error.code === '23503') return { ok: false, refs: [] };
        if (error) fail(error);
        await log('delete', t, id);
        return { ok: true };
      }
    };
  }

  /* the schools a number may ask about, each with the login to use there */
  async function schoolsOf(sb, people) {
    const { data, error } = await sb.from('school').select('*').eq('active', true).order('id');
    if (error) fail(error);
    const out = [];
    for (const school of (data || []).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))) {
      const user = people.find(u => u.school_id === school.id) || people.find(u => u.role === 'super_admin');
      if (user) out.push({ school, user });
    }
    return out;
  }

  async function goodSignature(secret, raw, header) {
    if (!secret || !header || !header.startsWith('sha256=')) return false;
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw)));
    const want = Array.from(mac, b => b.toString(16).padStart(2, '0')).join('');
    const got = header.slice(7).toLowerCase();
    if (got.length !== want.length) return false;
    let diff = 0;
    for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
    return diff === 0;
  }

  const SCRIPTS = [['hi', /[\u0900-\u097F]/], ['bn', /[\u0980-\u09FF]/], ['pa', /[\u0A00-\u0A7F]/], ['gu', /[\u0A80-\u0AFF]/], ['or', /[\u0B00-\u0B7F]/],
    ['ta', /[\u0B80-\u0BFF]/], ['te', /[\u0C00-\u0C7F]/], ['kn', /[\u0C80-\u0CFF]/], ['ml', /[\u0D00-\u0D7F]/], ['ur', /[\u0600-\u06FF]/]];
  const todayInIndia = now => new Date(now + 330 * 60000).toISOString().slice(0, 10);

  /* every message in one delivery from Meta */
  function messagesIn(body) {
    const out = [];
    for (const entry of body.entry || []) for (const change of entry.changes || []) {
      for (const m of (change.value || {}).messages || []) {
        const reply = m.interactive && (m.interactive.button_reply || m.interactive.list_reply);
        out.push({ id: String(m.id || ''), from: String(m.from || ''), at: Number(m.timestamp) || 0,
          text: (m.text && m.text.body) || (m.button && m.button.text) || (reply && reply.title) || '' });
      }
    }
    return out;
  }

  function createHandler({ env, createClient, fetch: http = fetch, now = () => Date.now() }) {
    let client = null;
    const database = () => {
      if (client) return client;
      let key = '';
      try { key = JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}').default || ''; } catch (e) { /* old projects */ }
      client = createClient(env('SUPABASE_URL'), key || env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });
      return client;
    };

    async function send(to, text) {
      const url = `https://graph.facebook.com/${env('WA_API_VERSION') || 'v26.0'}/${env('WA_PHONE_ID')}/messages`;
      const res = await http(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env('WA_TOKEN') },
        body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'text', text: { preview_url: false, body: text.slice(0, 4096) } }) });
      if (!res.ok) console.error('WhatsApp send failed', res.status, (await res.text()).slice(0, 300));
    }

    async function one(msg) {
      const sb = database();
      if (!msg.id || !msg.from) return;
      /* Meta repeats a delivery when it is unsure; act on each message once */
      const seen = await sb.from('wa_inbox').insert({ id: msg.id, from_phone: msg.from, body: msg.text.slice(0, 500) });
      if (seen.error) { if (seen.error.code !== '23505') console.error(seen.error); return; }
      if (msg.at && now() / 1000 - msg.at > MAX_AGE) return;

      const since = new Date(now() - 10 * 60000).toISOString();
      const recent = await sb.from('wa_inbox').select('id', { count: 'exact', head: true }).eq('from_phone', msg.from).gte('received_at', since);
      if ((recent.count || 0) > PER_TEN_MINUTES) return;

      /* only Indian mobiles: a foreign number with the same last ten digits must not get in */
      const phone = /^91([6-9]\d{9})$/.exec(msg.from);
      let choices = [];
      if (phone) {
        const { data, error } = await sb.from('profiles').select('*').eq('mobile', phone[1]).eq('status', 'active').eq('active', true);
        if (error) return console.error(error);
        const people = (data || []).sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role));
        if (people.length) choices = await schoolsOf(sb, people);
      }
      if (!choices.length) {
        const day = new Date(now() - 24 * 60 * 60000).toISOString();
        const before = await sb.from('wa_inbox').select('id', { count: 'exact', head: true }).eq('from_phone', msg.from).gte('received_at', day);
        if ((before.count || 0) <= 1) await send(msg.from, 'This number is not registered with the school. Please ask the office to add it.\nयह नंबर स्कूल में दर्ज नहीं है। कृपया स्कूल ऑफ़िस से जुड़वाएँ।');
        return;
      }

      const saved = await sb.from('wa_sessions').select('state').eq('phone', msg.from).maybeSingle();
      const state = (saved.data && saved.data.state) || {};
      if (!state.lang) { const hit = SCRIPTS.find(([, re]) => re.test(msg.text)); if (hit) state.lang = hit[0]; }
      let reply, next = state;
      /* a number that belongs to more than one school picks one with "school CODE" */
      const many = choices.length > 1;
      let pick = choices.find(c => c.school.id === state.school) || choices[0];
      const asked = many && /^\s*(?:school|स्कूल)(?:\s+(\S+))?\s*$/i.exec(msg.text);
      if (asked) {
        const word = String(asked[1] || '').toLowerCase();
        const found = choices.find((c, i) => String(c.school.code || '').toLowerCase() === word || String(i + 1) === word);
        if (found) { pick = found; delete state.pending; }
        state.school = pick.school.id;
        reply = '🏫 ' + (found ? pick.school.name + ' ✅' : g.I18N.tl(state.lang || env('WA_LANG') || 'en', 'changeSchool') + '\n' +
          choices.map(c => (c === pick ? '✅ ' : '• ') + 'school ' + c.school.code + ' — ' + c.school.name).join('\n'));
      } else if (!msg.text.trim()) reply = g.SchoolBot.text(state.lang || env('WA_LANG') || 'en', 'unknown');
      else {
        const user = pick.user;
        try {
          const out = await g.SchoolBot.handle({ text: msg.text, user, db: adapter(sb, user, pick.school.id), state, lang: env('WA_LANG') || 'en', today: todayInIndia(now()) });
          reply = (many ? '🏫 ' + pick.school.name + '\n' : '') + out.reply; next = out.state || {};
          if (state.school) next.school = state.school;
        } catch (e) {
          console.error(e);
          reply = '⚠️ ' + g.I18N.tl(state.lang || env('WA_LANG') || 'en', 'errInvalid');
        }
      }
      const kept = await sb.from('wa_sessions').upsert({ phone: msg.from, state: next, updated_at: new Date(now()).toISOString() });
      if (kept.error) console.error(kept.error);
      await send(msg.from, reply);
    }

    return async function handle(req) {
      const url = new URL(req.url);
      if (req.method === 'GET') { /* Meta checks the address once */
        const p = url.searchParams;
        if (p.get('hub.mode') === 'subscribe' && env('WA_VERIFY_TOKEN') && p.get('hub.verify_token') === env('WA_VERIFY_TOKEN')) return new Response(p.get('hub.challenge') || '', { status: 200 });
        return new Response('Forbidden', { status: 403 });
      }
      if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
      const raw = await req.text();
      if (raw.length > 200000) return new Response('Too large', { status: 413 });
      if (!(await goodSignature(env('WA_APP_SECRET'), raw, req.headers.get('x-hub-signature-256')))) return new Response('Bad signature', { status: 401 });
      let body;
      try { body = JSON.parse(raw); } catch (e) { return new Response('Bad request', { status: 400 }); }
      for (const msg of messagesIn(body)) {
        try { await one(msg); } catch (e) { console.error(e); }
      }
      return new Response('ok', { status: 200 });
    };
  }

  g.WhatsAppServer = { createHandler, adapter, goodSignature, table, S };
})(typeof globalThis !== 'undefined' ? globalThis : this);
