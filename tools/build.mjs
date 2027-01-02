#!/usr/bin/env node
/* build.mjs - turns i18n/*.tsv into js/i18n-data.js and puts everything together.
   Run:  node tools/build.mjs
   The project folder itself is the website (index.html, css, js). This also makes:
     js/i18n-data.js                      all the words
     supabase/schema.sql                  the database (from js/schema.js)
     supabase/functions/whatsapp/index.ts the WhatsApp server function
     dist/standalone.html                 everything in one file (open it in any browser)
     dist/artifact.html                   the same, without the outer page tags */
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const jsDir = path.join(root, 'js'), i18nDir = path.join(root, 'i18n');
const LANGS = 13;
const ORDER = ['config', 'schema', 'i18n-data', 'i18n', 'calc', 'store', 'remote', 'ui', 'photo', 'files', 'reader', 'qr', 'doodles', 'auth', 'screens', 'modules', 'modules2', 'hostel', 'today', 'online', 'exams', 'phone', 'life', 'hpc', 'apply', 'money', 'salary', 'cards', 'access', 'family', 'numbers', 'requests', 'setup', 'seed', 'demo', 'print', 'reports', 'bulk', 'bot', 'app', 'start'];
const problems = [];
const read = f => fs.readFileSync(f, 'utf8');

/* ---------- translations ---------- */
const data = {}, words = {};
const placeholders = s => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',');
for (const file of fs.readdirSync(i18nDir).filter(f => f.endsWith('.tsv')).sort()) {
  const into = file === 'words.tsv' ? words : data;
  read(path.join(i18nDir, file)).split(/\r?\n/).forEach((line, n) => {
    if (!line.trim() || line.startsWith('#')) return;
    const [key, ...row] = line.split('|');
    const at = file + ':' + (n + 1) + ' ' + key;
    if (row.length !== LANGS) return problems.push(at + ' has ' + row.length + ' columns, needs ' + LANGS);
    if (into[key]) problems.push(at + ' is written twice');
    if (row.some(v => !v.trim())) problems.push(at + ' has an empty column');
    const want = placeholders(row[0]);
    row.forEach((v, i) => { if (placeholders(v) !== want) problems.push(at + ' column ' + (i + 1) + ' has different {blanks}'); });
    into[key] = row;
  });
}

/* ---------- every key the code can ask for ---------- */
const sandbox = { globalThis: null };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(read(path.join(jsDir, 'schema.js')), sandbox);
const S = sandbox.SCHEMA;
const used = new Map();
const need = (key, from) => { if (key && !used.has(key)) used.set(key, from); };
const code = fs.readdirSync(jsDir).filter(f => f.endsWith('.js') && !['i18n.js', 'i18n-data.js', 'schema.js'].includes(f)).map(f => [f, read(path.join(jsDir, f))]);
for (const [f, text] of code) {
  for (const m of text.matchAll(/(?<![\w.])(?:t|I\.t|g\.I18N\.t|ctx\.tl)\(\s*'([A-Za-z0-9_]+)'\s*[,)]/g)) need(m[1], f);
  for (const m of text.matchAll(/(?<![\w.])(?:t|g\.I18N\.t|ctx\.tl)\(\s*[^()'"]*\?\s*'([A-Za-z0-9_]+)'\s*:\s*'([A-Za-z0-9_]+)'/g)) { need(m[1], f); need(m[2], f); }
  for (const m of text.matchAll(/ctx\.say\(\s*(?:[^()'"]*\?\s*)?'([A-Za-z0-9_]+)'/g)) need('bot_' + m[1], f);
  for (const m of text.matchAll(/\b(?:no|usage)\(ctx, '([A-Za-z0-9_]+)'/g)) { if (f === 'bot.js') need('bot_' + m[1], f); }
  for (const m of text.matchAll(/'(h_[a-z]+)'/g)) need('bot_' + m[1], f);
  for (const m of text.matchAll(/\bl: '([A-Za-z0-9_]+)'/g)) need(m[1], f);
  for (const m of text.matchAll(/\bact\('[a-z]+', '([a-z]+)', '[^']*', '([A-Za-z0-9_]+)'/g)) { need(m[2], f); need('g_' + m[1], f); need('hint_' + m[1], f); }
  for (const m of text.matchAll(/'([qa]_[a-z]+)'/g)) need(m[1], f);
}
for (const [name, def] of Object.entries(S.E)) {
  need(def.label, name); need(def.one, name);
  for (const fld of def.fields) {
    if (!fld.hidden) need(fld.l || fld.n.replace(/_id$/, ''), name + '.' + fld.n);
    if (fld.type === 'select' && fld.opts !== S.OPT.blood && fld.opts !== S.OPT.category && fld.n !== 'day') {
      for (const o of fld.opts) if (!['CBSE', 'ICSE', 'NIOS', 'IB', 'Cambridge'].includes(o)) need('o_' + o, name + '.' + fld.n);
    }
  }
}
for (let i = 1; i <= 12; i++) { need('mon' + i, 'months'); need('mons' + i, 'months'); }
for (let i = 0; i <= 6; i++) { need('wd' + i, 'weekdays'); need('wds' + i, 'weekdays'); }
for (const o of ['P', 'A', 'L', 'H']) { need('o_' + o, 'attendance'); need('short_' + o, 'attendance'); }
for (const k of ['tc', 'bonafide', 'character']) { need('cert_' + k, 'certificates'); need('certText_' + k, 'certificates'); }
for (const k of ['create', 'update', 'delete', 'login', 'logout', 'attendance', 'marks', 'promote', 'payroll', 'whatsapp']) need('log_' + k, 'audit');
for (const k of S.OPT.role) need('o_' + k, 'roles');
for (const k of ['home', 'search', 'whatsapp', 'me', 'students', 'studentAttendance', 'fees', 'marks', 'notices']) need(k, 'lists');

/* a kind of record that restore does not know would be lost from a backup */
const restored = (read(path.join(jsDir, 'store.js')).match(/const IMPORT_ORDER = \[([^\]]*)\]/) || [, ''])[1];
const lost = S.ORDER.filter(t => !restored.includes("'" + t + "'"));
if (lost.length) problems.push('not in IMPORT_ORDER (js/store.js): ' + lost.join(', '));

const missing = [...used.keys()].filter(k => !data[k]).sort();
if (missing.length) problems.push('missing words: ' + missing.map(k => k + ' (' + used.get(k) + ')').join(', '));
const unused = Object.keys(data).filter(k => !used.has(k)).sort();

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}

fs.writeFileSync(path.join(jsDir, 'i18n-data.js'),
  '/* made by tools/build.mjs from i18n/*.tsv - change those files, not this one */\n' +
  'globalThis.I18N_DATA = ' + JSON.stringify(data) + ';\n' +
  'globalThis.I18N_WORDS = ' + JSON.stringify(words) + ';\n');

/* ---------- put the app together ---------- */
for (const name of ORDER) new vm.Script(read(path.join(jsDir, name + '.js')), { filename: name + '.js' });
/* the page and this list must name the same files, or the one-file build lacks a part */
const onPage = [...read(path.join(root, 'index.html')).matchAll(/<script src="js\/([\w-]+)\.js"><\/script>/g)].map(m => m[1]);
if (onPage.join() !== ORDER.join()) throw new Error('index.html and ORDER in build.mjs differ: ' + onPage.filter(n => !ORDER.includes(n)).concat(ORDER.filter(n => !onPage.includes(n))).join(', '));
const css = read(path.join(root, 'css', 'app.css'));
const html = read(path.join(root, 'index.html'));
const dist = path.join(root, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });
const inlineJs = ORDER.map(n => '<script>\n' + read(path.join(jsDir, n + '.js')).replace(/<\/(script)/gi, '<\\/$1') + '\n</script>').join('\n');
const inline = page => page
  .replace(/<link rel="(manifest|apple-touch-icon)"[^>]*>\s*/g, '')
  .replace(/<link rel="stylesheet" href="css\/app\.css">/, () => '<style>\n' + css + '\n</style>')
  .replace(/<!-- scripts -->[\s\S]*<!-- \/scripts -->/, () => inlineJs);
fs.writeFileSync(path.join(dist, 'standalone.html'), inline(html));
/* the hosted preview adds its own html, head and body tags */
const bare = html.replace(/<!doctype html>\s*/i, '').replace(/<\/?(html|head|body)\b[^>]*>\s*/gi, '').replace(/<meta charset[^>]*>\s*/i, '').replace(/<meta name="viewport"[^>]*>\s*/i, '');
fs.writeFileSync(path.join(dist, 'artifact.html'), inline(bare));

/* ---------- database and WhatsApp server ---------- */
await import('./make-sql.mjs');
/* the server only needs the words the bot can say */
const botCode = read(path.join(jsDir, 'bot.js')) + read(path.join(root, 'server', 'whatsapp.js'));
const serverKeys = new Set();
for (const m of botCode.matchAll(/(?<![\w.])(?:ctx\.tl|I\.tl\([^,]+,|g\.I18N\.tl\([^,]+,)\s*\(?\s*'([A-Za-z0-9_]+)'/g)) serverKeys.add(m[1]);
for (const k of Object.keys(data)) if (/^(bot_|mon\d|wd\d|o_)/.test(k)) serverKeys.add(k);
for (const def of Object.values(S.E)) { serverKeys.add(def.label); serverKeys.add(def.one); }
for (const k of ['class', 'rollNo', 'name', 'mobile', 'parent', 'student', 'exam', 'feeHead', 'disabled', 'errInvalid']) serverKeys.add(k);
const serverData = Object.fromEntries([...serverKeys].filter(k => data[k]).sort().map(k => [k, data[k]]));
const fn = [
  '// @ts-nocheck',
  '// GENERATED by tools/build.mjs. Do not edit here: change server/whatsapp.js, js/bot.js or js/schema.js.',
  "// Paste this whole file as a Supabase Edge Function named \"whatsapp\", with JWT verification OFF.",
  "import { createClient } from 'npm:@supabase/supabase-js@2';",
  'globalThis.I18N_DATA = ' + JSON.stringify(serverData) + ';',
  'globalThis.I18N_WORDS = ' + JSON.stringify(words) + ';',
  ...['js/schema.js', 'js/i18n.js', 'js/calc.js', 'js/bot.js', 'server/whatsapp.js'].map(f => '\n// ----- ' + f + ' -----\n' + read(path.join(root, f))),
  '\nDeno.serve(globalThis.WhatsAppServer.createHandler({ env: key => Deno.env.get(key), createClient }));',
  ''
].join('\n');
const fnDir = path.join(root, 'supabase', 'functions', 'whatsapp');
fs.mkdirSync(fnDir, { recursive: true });
fs.writeFileSync(path.join(fnDir, 'index.ts'), fn);

/* ---------- the school-office server: logins, new passwords and the sample schools ---------- */
const columns = {};
for (const [t, def] of Object.entries(S.E)) columns[t] = [...new Set(['id', ...def.fields.map(f => f.n), 'active', 'created_at', 'by_user'])];
const order = JSON.parse(read(path.join(jsDir, 'store.js')).match(/const IMPORT_ORDER = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"'));
/* comments at the start of a line are left out: the file has to stay small */
const slim = text => text.replace(/^[ \t]*\/\*[\s\S]*?\*\/[ \t]*\r?\n/gm, '').replace(/^[ \t]*\/\/.*\r?\n/gm, '').replace(/\n{2,}/g, '\n');
/* what only the browser needs, the sample password among it, stays out of the server's copy */
const forServer = text => text.replace(/^[ \t]*\/\* browser-only:start \*\/[\s\S]*?\/\* browser-only:end \*\/[ \t]*\r?\n/gm, '');
const office = [
  '// @ts-nocheck',
  '// GENERATED by tools/build.mjs. Do not edit here: change server/office.js, js/demo.js or js/calc.js.',
  '// Supabase Edge Function "office", with JWT verification OFF (it checks the sign-in itself).',
  'const two = n => String(n).padStart(2, "0");',
  '// days are counted in India, wherever the server is',
  'globalThis.U = { ymd: d => d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()), today: () => new Date(Date.now() + 19800000).toISOString().slice(0, 10) };',
  'const COLUMNS = ' + JSON.stringify(columns) + ';',
  'const ORDER = ' + JSON.stringify(order) + ';',
  ...['js/calc.js', 'js/demo.js', 'server/office.js'].map(f => '// ----- ' + f + ' -----\n' + slim(forServer(read(path.join(root, f))))),
  'Deno.serve(globalThis.OfficeServer.createHandler({ env: key => Deno.env.get(key), columns: COLUMNS, order: ORDER }));',
  ''
].join('\n');
const officeDir = path.join(root, 'supabase', 'functions', 'office');
fs.mkdirSync(officeDir, { recursive: true });
fs.writeFileSync(path.join(officeDir, 'index.ts'), office);

console.log('words: ' + Object.keys(data).length + ' (+' + Object.keys(words).length + ' data words) in ' + LANGS + ' languages');
if (unused.length) console.log('not used by the code: ' + unused.join(' '));
console.log('standalone.html ' + Math.round(fs.statSync(path.join(dist, 'standalone.html')).size / 1024) + ' KB, whatsapp/index.ts ' + Math.round(fn.length / 1024) + ' KB, office/index.ts ' + Math.round(Buffer.byteLength(office) / 1024) + ' KB');

await import('./make-site.mjs'); /* the school website's words */
