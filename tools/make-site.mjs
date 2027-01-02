/* make-site.mjs - the words of the school website (gyanodaya/), from strings.tsv
   and the app's own subject names.  Run: node tools/make-site.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const site = path.join(root, 'gyanodaya');
const LANGS = [['en', 'English'], ['hi', 'हिन्दी'], ['bn', 'বাংলা'], ['mr', 'मराठी'], ['te', 'తెలుగు'], ['ta', 'தமிழ்'], ['gu', 'ગુજરાતી'],
  ['kn', 'ಕನ್ನಡ'], ['ml', 'മലയാളം'], ['pa', 'ਪੰਜਾਬੀ'], ['or', 'ଓଡ଼ିଆ'], ['as', 'অসমীয়া'], ['ur', 'اردو']];
const SUBJECTS = ['english', 'hindi', 'mathematics', 'science', 'social science', 'sanskrit', 'computer', 'evs', 'art', 'sports',
  'physics', 'chemistry', 'biology', 'accountancy', 'business studies', 'economics'];

const rows = file => fs.readFileSync(file, 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#')).map(l => l.split('|'));
const words = {};
for (const row of rows(path.join(site, 'strings.tsv'))) {
  if (row.length !== LANGS.length + 1) throw new Error('strings.tsv: ' + row[0] + ' has ' + (row.length - 1) + ' languages');
  words[row[0]] = row.slice(1);
}
const all = Object.fromEntries(rows(path.join(root, 'i18n', 'words.tsv')).map(r => [r[0], r.slice(1)]));
const subjects = {};
for (const s of SUBJECTS) {
  if (!all[s]) throw new Error('words.tsv has no ' + s);
  subjects[s] = all[s];
}
fs.writeFileSync(path.join(site, 'words.js'),
  '/* made by tools/make-site.mjs from strings.tsv - change the words there */\n' +
  'window.SITE_WORDS = ' + JSON.stringify({ langs: LANGS, t: words, subjects }) + ';\n');
console.log('website words: ' + Object.keys(words).length + ' in ' + LANGS.length + ' languages');
