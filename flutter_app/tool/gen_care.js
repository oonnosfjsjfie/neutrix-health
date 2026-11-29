// Makes assets/care_data.json from the website's own safety and care rules (frontend/nx-care.js, care.js, nx-env.js),
// so the Flutter app gives exactly the same checks and words, in English and Malayalam.
// Run: npm i --no-save acorn && node tool/gen_care.js   (from flutter_app/)
const fs = require('fs'), path = require('path'), vm = require('vm');
const acorn = require('acorn');
const FE = path.join(__dirname, '..', '..', 'frontend');
const src = f => fs.readFileSync(path.join(FE, f), 'utf8');

// 1. every L('English', 'Malayalam') pair -> { "English with {0}": "Malayalam with {0}" }
const ml = {};
function tpl(node, code) {
  if (node.type === 'Literal' && typeof node.value === 'string') return { text: node.value, exprs: [] };
  if (node.type === 'TemplateLiteral') {
    // a ? 'text' : ''  -> matched by its condition (the text itself is translated separately)
    const exprs = node.expressions.map(e => e.type === 'ConditionalExpression' ? 'COND:' + code.slice(e.test.start, e.test.end) : code.slice(e.start, e.end).replace('.toLowerCase()', ''));
    node.expressions.forEach(e => { if (e.type === 'ConditionalExpression' && e.consequent.type === 'Literal') (tpl.conds = tpl.conds || []).push(e.consequent.value); });
    let text = '';
    node.quasis.forEach((q, i) => { text += q.value.cooked; if (i < exprs.length) text += '\u0000' + exprs[i] + '\u0000'; });
    return { text, exprs };
  }
  if (node.type === 'BinaryExpression' && node.operator === '+') return tpl(node.left, code);   // 'text' + why
  return null;
}
function walk(n, fn) { if (!n || typeof n.type !== 'string') return; fn(n); for (const k in n) { const v = n[k]; if (Array.isArray(v)) v.forEach(x => walk(x, fn)); else if (v && typeof v.type === 'string') walk(v, fn); } }
for (const f of ['nx-care.js', 'care.js', 'nx-env.js']) {
  const code = src(f);
  walk(acorn.parse(code, { ecmaVersion: 'latest' }), n => {
    if (n.type !== 'CallExpression' || n.callee.type !== 'Identifier' || n.callee.name !== 'L' || n.arguments.length < 2) return;
    tpl.conds = [];
    const en = tpl(n.arguments[0], code); const enC = tpl.conds; tpl.conds = [];
    const mal = tpl(n.arguments[1], code); const malC = tpl.conds;
    if (enC.length && enC.length === malC.length) enC.forEach((t, i) => { if (t) ml[t] = malC[i]; });
    if (!en || !mal) return;
    const idx = new Map(); en.exprs.forEach(e => { if (!idx.has(e)) idx.set(e, idx.size); });
    const fix = t => t.replace(/\u0000([^\u0000]*)\u0000/g, (_, e) => idx.has(e) ? `{${idx.get(e)}}` : '{?}');
    const k = fix(en.text), v = fix(mal.text);
    if (!v.includes('{?}')) ml[k] = v;
  });
}

// 2. the fixed tables and the combination checks, straight from nx-care.js
const care = src('nx-care.js').replace('    window.NxCare = {', `    window.__data = { BRANDS, MAX_DOSE, GROUPS, BLEED,
        CONDITIONS: CONDITIONS.map(c => ({ ...c, re: c.re.source })), DIET: DIET.map(d => ({ re: d.re.source, tips: d.tips })) };
    window.__safety = safety;
    window.NxCare = {`).replace('const pair = (a, b, level, en, mal) => {', 'const pair = (a, b, level, en, mal) => { (window.__pairs = window.__pairs || []).push({ a, b, level, en, mal: mal });');
const run = lang => {
  const w = { neutrixLang: lang, document: {}, localStorage: {} };
  w.window = w;
  vm.runInNewContext(care, w);
  w.__safety([]);
  return w;
};
const en = run('English'), mal = run('Malayalam');
const pairs = en.__pairs.map((p, i) => ({ a: p.a, b: p.b, level: p.level, en: p.en, ml: mal.__pairs[i].mal }));
const d = en.__data;
const out = { ml, brands: d.BRANDS, maxDose: d.MAX_DOSE, groups: d.GROUPS, conditions: d.CONDITIONS, bleed: d.BLEED, diet: d.DIET, pairs };
fs.mkdirSync(path.join(__dirname, '..', 'assets'), { recursive: true });
fs.writeFileSync(path.join(__dirname, '..', 'assets', 'care_data.json'), JSON.stringify(out));
console.log('care_data.json:', Object.keys(ml).length, 'phrases,', pairs.length, 'combinations,', d.CONDITIONS.length, 'conditions');
