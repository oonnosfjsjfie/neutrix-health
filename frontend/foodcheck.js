// =====================================================
// foodcheck.js: Food Checker page ("Can I eat this?")
// Checks every food against THIS person's reports: conditions, the doctor's diet orders, blood tests,
// medicines and allergies (food-engine.js). Today's plate adds up salt, potassium, fluid and sugar.
// Saved: neutrixFoodCheck (per issue: changes + plates by day), neutrixFoodFavs (per person).
// =====================================================
(function () {
    const T = {
        English: {
            title: '🍽️ Food Checker', forName: 'Checked for {n}', sub: 'Type a food to see if it is okay for you. It uses your reports, blood tests, medicines and allergies.',
            checking: 'Checking for', change: '✏️ Change', done: 'Done', nothing: 'Nothing found in your reports yet, so this shows general advice. Tap Change to add a condition.',
            fromReport: 'From your report', fromProfile: 'From your profile', fromLab: 'From your blood test', fromYou: 'You added this', fromOrder: 'Doctor’s diet advice',
            lowSalt: 'Low salt', fluid: 'Fluid {v} L a day', stage: { clear: 'Clear liquids only', liquid: 'Liquid diet', soft: 'Soft diet', normal: 'Normal diet' },
            avoidTag: 'Avoid {x}', allergy: 'Allergy: {x}', meds: 'Medicines', labK: 'Potassium {v}', labEgfr: 'eGFR {v}', labCr: 'Creatinine {v}', labA1c: 'HbA1c {v}%', labUa: 'Uric acid {v}', labHb: 'Hb {v}',
            editHint: 'Untick anything that is not right. Tick to also check for it.', stageLabel: 'Diet stage after surgery', auto: 'From my report', stageNone: 'Not set',
            search: 'Search a food… e.g. puttu, meen curry, ചായ', clear: 'Clear',
            yes: '✅ Yes, you can have it', good: '✅ Good choice for you', some: '⚠️ Yes, but only a small amount', no: '⛔ Better not',
            badge: { '-1': 'Good for you', 0: 'Okay', 1: 'Small amount', 2: 'Avoid' },
            details: 'Details', add: '+ Add to today', added: 'Added to today’s plate', save: '❤️ Save', saved: '❤️ Saved',
            cats: { all: 'All', breakfast: 'Breakfast', rice: 'Meals & noodles', curry: 'Curries & vegetables', meat: 'Fish, meat & egg', fruit: 'Fruits', snack: 'Snacks & sweets', drink: 'Drinks & milk', extra: 'Salt & oil' },
            goodOnly: '✅ Good for me', favs: '❤️ Saved', shown: '{n} foods', more: 'Show more', noMatch: 'No food found. Try another name, in English or Malayalam.',
            serving: 'One serving', portion: 'How much?', why: 'Why', tips: 'How to make it better', nutrition: 'In this amount', swaps: 'Better for you',
            noReason: 'Nothing in your reports is against this food.', source: 'Values: {s}. Approximate; home recipes vary.',
            nut: { kcal: 'Energy', p: 'Protein', c: 'Carbohydrate', s: 'Added / free sugar', f: 'Fat', sf: 'Saturated fat', fib: 'Fibre', salt: 'Salt', k: 'Potassium', ph: 'Phosphorus', fl: 'Fluid' },
            plate: 'Today', items: '{n} items', plateTitle: '🍽️ Today’s plate', plateEmpty: 'Nothing added today. Tap “+ Add to today” on any food.',
            meals: { breakfast: 'Breakfast', lunch: 'Lunch', snack: 'Evening snack', dinner: 'Dinner' }, remove: 'Remove',
            limits: { na: 'Salt', k: 'Potassium', ph: 'Phosphorus', fl: 'Fluid', s: 'Sugar' }, limitNote: 'Daily limits are general targets. Your doctor or dietitian may give you different numbers.',
            over: 'Over the limit', share: '📤 Share', clearDay: 'Clear today', close: 'Close', overall: { 0: 'Today’s food looks fine for you.', 1: 'Some foods today need a small amount only.', 2: 'Today has foods you should avoid.' },
            shareHead: 'Neutrix food check for {n} ({d})', shareFoot: 'Checked with Neutrix Health against the reports. Follow your doctor’s advice first.',
            howTitle: 'HOW IT DECIDES', how: ['Reads your conditions, the doctor’s diet advice and blood tests from your reports, plus your medicines and allergies.', 'Checks salt, sugar, potassium, phosphorus, fat and fluid in one serving of each food.', 'The strictest reason wins, and every reason says where it comes from.', 'Your doctor’s written advice always comes first.'],
            srcTitle: 'Where the food values come from', reviewed: 'Reviewed by a dietitian: not yet.',
            notice: 'General guidance matched to your reports, not a diet plan. If anything here is different from what your doctor or dietitian told you, follow them.',
            aiAsk: 'Not the food you meant? Check “{q}” with AI', aiNone: 'No food called “{q}” in the list yet.', aiBtn: '🤖 Check with AI',
            aiWait: 'Finding the nutrition of “{q}”…', aiFail: 'Could not check this food right now. Check the internet and try again.', aiNotFood: '“{q}” doesn’t look like a food. Try another name.',
            aiOffline: 'Checking a new food needs the internet. The foods in the list work offline.', aiTag: 'AI estimate',
            aiSource: 'Values: AI estimate from standard food tables, less exact than the listed foods. The safety rules are the same.',
            labUpdated: 'Updated with your blood test results.', loadFail: 'Could not load the food list. Check the internet and reload once; after that it works offline.'
        },
        Malayalam: {
            title: '🍽️ ഭക്ഷണ പരിശോധന', forName: '{n} എന്നവർക്കായി പരിശോധിച്ചത്', sub: 'ഒരു ഭക്ഷണം ടൈപ്പ് ചെയ്യുക, നിങ്ങൾക്ക് കഴിക്കാമോ എന്ന് കാണാം. റിപ്പോർട്ട്, രക്തപരിശോധന, മരുന്ന്, അലർജി എന്നിവ നോക്കുന്നു.',
            checking: 'പരിശോധിക്കുന്നത്', change: '✏️ മാറ്റുക', done: 'ശരി', nothing: 'റിപ്പോർട്ടിൽ ഇതുവരെ ഒന്നും കണ്ടില്ല, അതിനാൽ പൊതുവായ നിർദ്ദേശം കാണിക്കുന്നു. രോഗം ചേർക്കാൻ മാറ്റുക അമർത്തുക.',
            fromReport: 'റിപ്പോർട്ടിൽ നിന്ന്', fromProfile: 'പ്രൊഫൈലിൽ നിന്ന്', fromLab: 'രക്തപരിശോധനയിൽ നിന്ന്', fromYou: 'നിങ്ങൾ ചേർത്തത്', fromOrder: 'ഡോക്ടറുടെ ഭക്ഷണ നിർദ്ദേശം',
            lowSalt: 'ഉപ്പ് കുറച്ച്', fluid: 'ദിവസം {v} ലിറ്റർ വെള്ളം', stage: { clear: 'തെളിഞ്ഞ ദ്രാവകം മാത്രം', liquid: 'ദ്രാവക ഭക്ഷണം', soft: 'മൃദു ഭക്ഷണം', normal: 'സാധാരണ ഭക്ഷണം' },
            avoidTag: '{x} ഒഴിവാക്കുക', allergy: 'അലർജി: {x}', meds: 'മരുന്നുകൾ', labK: 'പൊട്ടാസ്യം {v}', labEgfr: 'eGFR {v}', labCr: 'ക്രിയാറ്റിനിൻ {v}', labA1c: 'HbA1c {v}%', labUa: 'യൂറിക് ആസിഡ് {v}', labHb: 'Hb {v}',
            editHint: 'ശരിയല്ലാത്തത് ടിക്ക് മാറ്റുക. കൂടി പരിശോധിക്കാൻ ടിക്ക് ചെയ്യുക.', stageLabel: 'ശസ്ത്രക്രിയയ്ക്ക് ശേഷമുള്ള ഭക്ഷണ ഘട്ടം', auto: 'റിപ്പോർട്ടിൽ നിന്ന്', stageNone: 'ഇല്ല',
            search: 'ഭക്ഷണം തിരയുക… ഉദാ: പുട്ട്, മീൻ കറി, chaya', clear: 'മായ്ക്കുക',
            yes: '✅ കഴിക്കാം', good: '✅ നിങ്ങൾക്ക് നല്ലതാണ്', some: '⚠️ കഴിക്കാം, പക്ഷേ കുറച്ച് മാത്രം', no: '⛔ ഒഴിവാക്കുന്നതാണ് നല്ലത്',
            badge: { '-1': 'നല്ലത്', 0: 'കഴിക്കാം', 1: 'കുറച്ച് മാത്രം', 2: 'ഒഴിവാക്കുക' },
            details: 'വിശദമായി', add: '+ ഇന്നത്തേതിൽ ചേർക്കുക', added: 'ഇന്നത്തെ പ്ലേറ്റിൽ ചേർത്തു', save: '❤️ സേവ്', saved: '❤️ സേവ് ചെയ്തു',
            cats: { all: 'എല്ലാം', breakfast: 'പ്രഭാതഭക്ഷണം', rice: 'ഭക്ഷണം, നൂഡിൽസ്', curry: 'കറികൾ, പച്ചക്കറി', meat: 'മീൻ, ഇറച്ചി, മുട്ട', fruit: 'പഴങ്ങൾ', snack: 'പലഹാരം, മധുരം', drink: 'പാനീയം, പാൽ', extra: 'ഉപ്പ്, എണ്ണ' },
            goodOnly: '✅ എനിക്ക് നല്ലത്', favs: '❤️ സേവ് ചെയ്തവ', shown: '{n} ഭക്ഷണങ്ങൾ', more: 'കൂടുതൽ കാണിക്കുക', noMatch: 'ഭക്ഷണം കണ്ടെത്തിയില്ല. ഇംഗ്ലീഷിലോ മലയാളത്തിലോ മറ്റൊരു പേര് നോക്കുക.',
            serving: 'ഒരു തവണ', portion: 'എത്ര?', why: 'എന്തുകൊണ്ട്', tips: 'നല്ലതാക്കാൻ', nutrition: 'ഈ അളവിൽ', swaps: 'നിങ്ങൾക്ക് കൂടുതൽ നല്ലത്',
            noReason: 'നിങ്ങളുടെ റിപ്പോർട്ടിൽ ഈ ഭക്ഷണത്തിന് എതിരായി ഒന്നുമില്ല.', source: 'അളവുകൾ: {s}. ഏകദേശ കണക്ക്; വീട്ടിലെ പാചകം അനുസരിച്ച് മാറും.',
            nut: { kcal: 'ഊർജം', p: 'പ്രോട്ടീൻ', c: 'അന്നജം', s: 'ചേർത്ത പഞ്ചസാര', f: 'കൊഴുപ്പ്', sf: 'പൂരിത കൊഴുപ്പ്', fib: 'നാര്', salt: 'ഉപ്പ്', k: 'പൊട്ടാസ്യം', ph: 'ഫോസ്ഫറസ്', fl: 'വെള്ളം' },
            plate: 'ഇന്ന്', items: '{n} എണ്ണം', plateTitle: '🍽️ ഇന്നത്തെ പ്ലേറ്റ്', plateEmpty: 'ഇന്ന് ഒന്നും ചേർത്തിട്ടില്ല. ഏത് ഭക്ഷണത്തിലും “+ ഇന്നത്തേതിൽ ചേർക്കുക” അമർത്തുക.',
            meals: { breakfast: 'പ്രഭാതഭക്ഷണം', lunch: 'ഉച്ചഭക്ഷണം', snack: 'വൈകുന്നേരം', dinner: 'അത്താഴം' }, remove: 'മാറ്റുക',
            limits: { na: 'ഉപ്പ്', k: 'പൊട്ടാസ്യം', ph: 'ഫോസ്ഫറസ്', fl: 'വെള്ളം', s: 'പഞ്ചസാര' }, limitNote: 'ദിവസ പരിധികൾ പൊതുവായ ലക്ഷ്യങ്ങളാണ്. ഡോക്ടർ / ഡയറ്റീഷ്യൻ വേറെ അളവ് പറഞ്ഞേക്കാം.',
            over: 'പരിധി കഴിഞ്ഞു', share: '📤 പങ്കിടുക', clearDay: 'ഇന്നത്തേത് മായ്ക്കുക', close: 'അടയ്ക്കുക', overall: { 0: 'ഇന്നത്തെ ഭക്ഷണം നിങ്ങൾക്ക് കുഴപ്പമില്ല.', 1: 'ഇന്നത്തെ ചില ഭക്ഷണങ്ങൾ കുറച്ച് മാത്രം കഴിക്കേണ്ടതാണ്.', 2: 'ഇന്ന് ഒഴിവാക്കേണ്ട ഭക്ഷണങ്ങളുണ്ട്.' },
            shareHead: '{n} – ന്യൂട്രിക്സ് ഭക്ഷണ പരിശോധന ({d})', shareFoot: 'റിപ്പോർട്ടുകൾ നോക്കി Neutrix Health പരിശോധിച്ചത്. ആദ്യം ഡോക്ടറുടെ നിർദ്ദേശം അനുസരിക്കുക.',
            howTitle: 'എങ്ങനെ തീരുമാനിക്കുന്നു', how: ['റിപ്പോർട്ടിലെ രോഗങ്ങൾ, ഡോക്ടറുടെ ഭക്ഷണ നിർദ്ദേശം, രക്തപരിശോധന, കൂടാതെ മരുന്നുകളും അലർജിയും നോക്കുന്നു.', 'ഓരോ ഭക്ഷണത്തിന്റെയും ഒരു തവണയിലെ ഉപ്പ്, പഞ്ചസാര, പൊട്ടാസ്യം, ഫോസ്ഫറസ്, കൊഴുപ്പ്, വെള്ളം നോക്കുന്നു.', 'ഏറ്റവും കർശനമായ കാരണം ജയിക്കും; ഓരോ കാരണവും എവിടെ നിന്നാണെന്ന് പറയും.', 'ഡോക്ടർ എഴുതിയ നിർദ്ദേശമാണ് എപ്പോഴും ആദ്യം.'],
            srcTitle: 'ഭക്ഷണ അളവുകൾ എവിടെ നിന്ന്', reviewed: 'ഡയറ്റീഷ്യൻ പരിശോധിച്ചത്: ഇതുവരെ ഇല്ല.',
            notice: 'നിങ്ങളുടെ റിപ്പോർട്ടുമായി ഒത്തുനോക്കിയ പൊതു നിർദ്ദേശമാണ്, ഡയറ്റ് പ്ലാൻ അല്ല. ഡോക്ടറോ ഡയറ്റീഷ്യനോ പറഞ്ഞതിൽ നിന്ന് വ്യത്യാസമുണ്ടെങ്കിൽ അവരെ അനുസരിക്കുക.',
            aiAsk: 'ഉദ്ദേശിച്ച ഭക്ഷണം അല്ലേ? “{q}” AI ഉപയോഗിച്ച് പരിശോധിക്കുക', aiNone: '“{q}” എന്ന ഭക്ഷണം ലിസ്റ്റിൽ ഇതുവരെ ഇല്ല.', aiBtn: '🤖 AI ഉപയോഗിച്ച് പരിശോധിക്കുക',
            aiWait: '“{q}” ന്റെ പോഷകങ്ങൾ കണ്ടെത്തുന്നു…', aiFail: 'ഇപ്പോൾ പരിശോധിക്കാനായില്ല. ഇന്റർനെറ്റ് നോക്കി വീണ്ടും ശ്രമിക്കുക.', aiNotFood: '“{q}” ഒരു ഭക്ഷണമായി തോന്നുന്നില്ല. മറ്റൊരു പേര് നോക്കുക.',
            aiOffline: 'പുതിയ ഭക്ഷണം പരിശോധിക്കാൻ ഇന്റർനെറ്റ് വേണം. ലിസ്റ്റിലുള്ളവ ഓഫ്‌ലൈനിലും പ്രവർത്തിക്കും.', aiTag: 'AI കണക്ക്',
            aiSource: 'അളവുകൾ: സാധാരണ ഭക്ഷണ പട്ടികകളിൽ നിന്നുള്ള AI കണക്ക്, ലിസ്റ്റിലുള്ളവയെക്കാൾ കൃത്യത കുറവ്. സുരക്ഷാ നിയമങ്ങൾ ഒന്നുതന്നെ.',
            labUpdated: 'രക്തപരിശോധന ഫലങ്ങൾ ചേർത്ത് പുതുക്കി.', loadFail: 'ഭക്ഷണ ലിസ്റ്റ് ലോഡ് ചെയ്യാനായില്ല. ഇന്റർനെറ്റ് പരിശോധിച്ച് ഒരിക്കൽ റീലോഡ് ചെയ്യുക; പിന്നെ ഓഫ്‌ലൈനിലും പ്രവർത്തിക്കും.'
        }
    };
    const CATS = { all: null, breakfast: ['breakfast'], rice: ['rice'], curry: ['curry'], meat: ['meat', 'fish'], fruit: ['fruit'], snack: ['snack', 'sweet'], drink: ['drink', 'dairy'], extra: ['extra'] };
    // Cuisine filter: [codes, English, Malayalam]
    const CUISINES = {
        all: [null, 'All cuisines', 'എല്ലാ നാടുകളും'], kl: [['kl'], 'Kerala', 'കേരളം'], in: [['in', 'lk', 'np'], 'Rest of India & South Asia', 'മറ്റ് ഇന്ത്യൻ, ദക്ഷിണേഷ്യ'],
        cn: [['cn'], 'Chinese', 'ചൈനീസ്'], jp: [['jp'], 'Japanese', 'ജാപ്പനീസ്'], kr: [['kr'], 'Korean', 'കൊറിയൻ'], th: [['th'], 'Thai', 'തായ്'],
        sea: [['vn', 'id', 'ph'], 'Vietnam, Malaysia, Indonesia, Philippines', 'വിയറ്റ്നാം, മലേഷ്യ, ഇന്തോനേഷ്യ'], it: [['it'], 'Italian', 'ഇറ്റാലിയൻ'],
        eu: [['fr', 'es', 'uk', 'de', 'eu'], 'European', 'യൂറോപ്യൻ'], us: [['us', 'ca', 'au'], 'American & fast food', 'അമേരിക്കൻ, ഫാസ്റ്റ് ഫുഡ്'],
        la: [['mx', 'la'], 'Mexican & Latin American', 'മെക്സിക്കൻ, ലാറ്റിൻ'], me: [['me'], 'Arabic & Mediterranean', 'അറബിക്, മെഡിറ്ററേനിയൻ'],
        af: [['af'], 'African', 'ആഫ്രിക്കൻ'], gen: [['gen'], 'Single ingredients', 'ഒറ്റ ചേരുവകൾ']
    };
    let cu = 'all';
    const lang = () => (window.neutrixLang === 'Malayalam' ? 'Malayalam' : 'English');
    const l = () => T[lang()];
    const mi = () => (lang() === 'Malayalam' ? 1 : 0);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
    const today = () => (window.dayKey ? dayKey(new Date()) : new Date().toISOString().slice(0, 10));
    const app = document.getElementById('fcApp');

    let DB = null, byId = {}, ctx = null, editing = false, openWhy = null;
    let q = '', cat = 'all', onlyGood = false, onlyFav = false, shown = 30, cache = {};

    // ---------- Saved data ----------
    const getFC = () => { const v = storeGet('neutrixFoodCheck'); return v && typeof v === 'object' ? v : {}; };
    const setFC = v => storeSet('neutrixFoodCheck', v);
    const favs = () => { const v = storeGet('neutrixFoodFavs'); return Array.isArray(v) ? v : []; };
    function plate(day) { const p = (getFC().plates || {})[day || today()]; return Array.isArray(p) ? p : []; }
    function setPlate(list) {
        const fc = getFC(); fc.plates = fc.plates || {};
        fc.plates[today()] = list;
        Object.keys(fc.plates).sort().slice(0, -7).forEach(d => delete fc.plates[d]);   // keep one week
        setFC(fc);
    }
    function mealNow() { const h = new Date().getHours(); return h < 11 ? 'breakfast' : h < 16 ? 'lunch' : h < 19 ? 'snack' : 'dinner'; }

    // ---------- Who we check for ----------
    function medNames() {
        const out = [];
        try {
            const s = storeGet('neutrixSchedule');
            if (s && window.dosesForDay) dosesForDay(s, today()).forEach(d => d && d.medicine && out.push(d.medicine));
        } catch (e) {}
        const prof = storeGet('neutrix_hospital_profile') || {};
        (prof.medications || []).forEach(m => out.push(typeof m === 'string' ? m : (m && (m.name || m.medicine)) || ''));
        return out.filter(Boolean);
    }
    function reportText() {
        try { const r = window.loadReport ? loadReport() : storeGet('neutrixReport'); return r && window.fullReportText ? fullReportText(r) : ''; } catch (e) { return ''; }
    }
    function buildCtx() {
        const lab = storeGet('neutrixLabTrends');
        ctx = NxFood.readContext(reportText(), storeGet('neutrix_hospital_profile') || {}, lab && lab.data && lab.data.tests, medNames(), getFC().edits || {});
        cache = {};
    }
    const verdict = (f, mult) => {
        const key = f.id + '|' + (mult || 1) + '|' + lang();
        return cache[key] || (cache[key] = NxFood.check(f, ctx, mult || 1, lang()));
    };
    function personName() {
        const p = storeGet('neutrix_hospital_profile') || {};
        return String(p.patientName || localStorage.getItem('neutrix_patient_name') || '').replace(/^"|"$/g, '').trim();
    }

    // ---------- Drawing ----------
    function forPanel() {
        const L = l(), m = mi();
        const chips = [];
        const srcName = s => ({ report: L.fromReport, profile: L.fromProfile, lab: L.fromLab, you: L.fromYou, order: L.fromOrder }[s] || '');
        Object.entries(ctx.conds).forEach(([id, c]) => {
            const def = NxFood.CONDS.find(x => x[0] === id);
            chips.push({ cls: '', label: def[2][m], from: c.from, src: srcName(c.src) });
        });
        const o = ctx.orders;
        if (o.lowSalt) chips.push({ cls: 'order', label: '🧂 ' + L.lowSalt, from: o.from.lowSalt, src: L.fromOrder });
        if (o.fluidMl) chips.push({ cls: 'order', label: '💧 ' + fill(L.fluid, { v: (o.fluidMl / 1000).toFixed(1).replace(/\.0$/, '') }), from: o.from.fluid, src: L.fromOrder });
        if (ctx.phase) chips.push({ cls: 'order', label: '🥣 ' + L.stage[ctx.phase], from: o.from.phase || '', src: (getFC().edits || {}).phase && getFC().edits.phase !== 'auto' ? L.fromYou : L.fromOrder });
        Object.entries(o.avoidTags || {}).forEach(([t, from]) => chips.push({ cls: 'order', label: '🚫 ' + fill(L.avoidTag, { x: NxFood.TAGWORD[t][m] }), from, src: L.fromOrder }));
        const lab = ctx.labs, labChip = (k, key) => lab[k] && chips.push({ cls: 'lab', label: '🩸 ' + fill(L[key], { v: lab[k].v }), from: lab[k].date ? lab[k].date : '', src: L.fromLab });
        if (ctx.conds.ckd || ctx.conds.dialysis || ctx.kHigh) { labChip('k', 'labK'); labChip('egfr', 'labEgfr'); labChip('creat', 'labCr'); }
        if (ctx.conds.diabetes) labChip('hba1c', 'labA1c');
        if (ctx.conds.gout) labChip('ua', 'labUa');
        if (ctx.conds.anaemia) labChip('hb', 'labHb');
        ctx.allergies.forEach(a => chips.push({ cls: 'alg', label: '⚠️ ' + fill(L.allergy, { x: NxFood.ALG[a][m] }), from: '', src: L.fromProfile }));
        const meds = [...new Set(Object.values(ctx.meds))];
        if (meds.length) chips.push({ cls: 'med', label: '💊 ' + meds.join(', '), from: '', src: L.meds });

        let h = `<div class="fc-for"><div class="fc-for-top"><b>${esc(L.checking)}</b><button type="button" class="btn-secondary fc-editbtn" style="min-height:36px">${esc(editing ? L.done : L.change)}</button></div>`;
        if (!chips.length) h += `<p class="fc-none">${esc(L.nothing)}</p>`;
        else h += `<div class="fc-chips">${chips.map((c, i) => `<button type="button" class="fc-chip ${c.cls}" data-chip="${i}" aria-expanded="${openWhy === i}">${esc(c.label)}${c.from || c.src ? ' <small>ⓘ</small>' : ''}</button>`).join('')}</div>`;
        if (openWhy != null && chips[openWhy]) { const c = chips[openWhy]; h += `<div class="fc-from"><b>${esc(c.src)}</b>${c.from ? `: “${esc(c.from)}”` : ''}</div>`; }
        if (editing) h += editPanel();
        h += '</div>';
        return { h, chips };
    }
    function editPanel() {
        const L = l(), m = mi(), ed = getFC().edits || {};
        let h = `<div class="fc-edit"><p class="hint" style="margin:0 0 8px">${esc(L.editHint)}</p><div class="fc-edit-grid">`;
        NxFood.CONDS.forEach(([id, , label]) => {
            h += `<label class="fc-ck"><input type="checkbox" data-cond="${id}" ${ctx.conds[id] ? 'checked' : ''}> <span>${esc(label[m])}</span></label>`;
        });
        h += `</div><label class="fc-ck" style="margin-top:8px;flex-wrap:wrap">${esc(L.stageLabel)}
            <select id="fcStage"><option value="auto">${esc(L.auto)}${ctx.orders.phase ? ' (' + esc(L.stage[ctx.orders.phase]) + ')' : ''}</option>
            ${['normal', 'soft', 'liquid', 'clear'].map(s => `<option value="${s}" ${ed.phase === s ? 'selected' : ''}>${esc(L.stage[s])}</option>`).join('')}</select></label></div>`;
        return h;
    }
    function badge(level) { return `<span class="fc-badge b${level}">${esc(l().badge[level])}</span>`; }
    function filtered() {
        let list = NxFood.search(DB.foods, q);
        if (CATS[cat]) list = list.filter(f => CATS[cat].includes(f.cat));
        if (CUISINES[cu][0]) list = list.filter(f => CUISINES[cu][0].includes(f.cu || 'kl'));
        if (onlyFav) { const fv = favs(); list = list.filter(f => fv.includes(f.id)); }
        if (onlyGood) list = list.filter(f => verdict(f).level <= 0);
        if (!q) list = list.slice().sort((a, b) => (verdict(a).level <= 0 ? 0 : verdict(a).level) - (verdict(b).level <= 0 ? 0 : verdict(b).level) || 0);
        return list;
    }
    function card(f) {
        const v = verdict(f), L = l(), m = mi(), fv = favs().includes(f.id);
        const top = v.reasons.find(r => r.lvl === v.level) || v.reasons[0];
        return `<div class="fc-card fc-l${v.level}" role="button" tabindex="0" data-open="${f.id}">
            <div class="fc-card-main"><h4>${esc(m ? f.ml : f.en)}</h4><div class="fc-alt">${esc(m ? f.en : f.ml)}</div>
            <div class="fc-meas">${esc(f.m[m])} · ${f.g} ${(/drink/.test(f.cat) || f.tex === 'clear' || f.tex === 'liquid') ? 'ml' : 'g'}</div>
            ${badge(v.level)}${f.ai ? ` <span class="fc-aitag">🤖 ${esc(l().aiTag)}</span>` : ''}${top && v.level !== 0 ? `<div class="fc-why">${esc(top.text)}</div>` : ''}</div>
            <div class="fc-card-side"><button type="button" class="fc-ibtn ${fv ? 'on' : ''}" data-fav="${f.id}" aria-label="${esc(L.save)}">${fv ? '❤️' : '🤍'}</button>
            <button type="button" class="fc-ibtn" data-add="${f.id}" aria-label="${esc(L.add)}">＋</button></div></div>`;
    }
    function quick(f) {
        const v = verdict(f), L = l(), m = mi();
        const ans = v.level === 2 ? L.no : v.level === 1 ? L.some : v.level === -1 ? L.good : L.yes;
        const rs = v.reasons.filter(r => r.lvl === v.level || (v.level <= 0 && r.lvl <= 0)).slice(0, 3);
        return `<div class="fc-quick fc-l${v.level}" data-open="${f.id}" role="button" tabindex="0">
            <p class="fc-q-ans">${esc(ans)}</p><div class="fc-q-food">${esc(m ? f.ml : f.en)} · ${esc(f.m[m])}</div>
            ${rs.length ? `<ul>${rs.map(r => `<li>${esc(r.text)}</li>`).join('')}</ul>` : ''}
            <div class="fc-q-acts"><button type="button" class="btn-secondary" data-open="${f.id}">${esc(L.details)}</button><button type="button" class="btn-primary" data-add="${f.id}">${esc(L.add)}</button></div></div>`;
    }
    function render() {
        if (!DB) return;
        const L = l();
        const name = personName();
        const fp = forPanel();
        const list = filtered();
        let h = `<div class="fc-head"><h2 class="section-title">${esc(L.title)}</h2>${name ? `<p class="fc-for-name">${esc(fill(L.forName, { n: name }))}</p>` : ''}<p class="hint">${esc(L.sub)}</p></div>`;
        h += fp.h;
        h += '<div id="fcTools"></div>';
        h += `<div class="fc-search"><span class="fc-glass">🔍</span><input id="fcQ" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" placeholder="${esc(L.search)}" value="${esc(q)}">${q ? `<button type="button" class="fc-clear" id="fcClear" aria-label="${esc(L.clear)}">×</button>` : ''}</div>`;
        h += `<div id="fcResults">${results(list)}</div>`;
        app.innerHTML = h;
        wire(fp.chips);
        paintPlateBar();
        if (window.NxFCX) try { NxFCX.tools(); } catch (e) { console.warn('[food] tools', e); }
    }
    function results(list) {
        const L = l();
        let h = '';
        const qq = q.trim().toLowerCase();
        const strong = list.length && (`${list[0].en} ${list[0].ml} ${list[0].al}`.toLowerCase().includes(qq));
        if (q && list.length && strong) h += quick(list[0]);
        if (qq.length >= 3 && !strong) h += aiBox(q, !list.length);
        else if (qq.length >= 3 && list.length) h += `<p class="fc-ai-more"><button type="button" class="fc-link" data-ai="1">${esc(fill(L.aiAsk, { q: q.trim() }))}</button></p>`;
        h += `<div class="fc-cats">${Object.keys(CATS).map(k => `<button type="button" class="fc-cat ${cat === k ? 'on' : ''}" data-cat="${k}">${esc(L.cats[k])}</button>`).join('')}
            <button type="button" class="fc-cat ${onlyGood ? 'on' : ''}" data-good="1">${esc(L.goodOnly)}</button><button type="button" class="fc-cat ${onlyFav ? 'on' : ''}" data-favs="1">${esc(L.favs)}</button></div>`;
        h += `<div class="fc-cu"><select id="fcCu" aria-label="Cuisine">${Object.entries(CUISINES).map(([k, v]) => `<option value="${k}" ${cu === k ? 'selected' : ''}>${esc(v[mi() + 1])}</option>`).join('')}</select>
            <span class="fc-count">${esc(fill(L.shown, { n: list.length }))}</span></div>`;
        if (!list.length) return h;
        h += `<div class="fc-list">${list.slice(q && strong ? 1 : 0, shown).map(card).join('')}</div>`;
        if (list.length > shown) h += `<button type="button" class="btn-secondary fc-more" id="fcMore">${esc(L.more)}</button>`;
        return h;
    }
    // ---------- Foods not in the list: AI estimate, checked with the same rules ----------
    let aiState = {};      // query -> 'wait' | 'fail' | 'notfood' | 'offline'
    function aiBox(query, none) {
        const L = l(), k = query.trim().toLowerCase(), st = aiState[k];
        const msg = st === 'wait' ? L.aiWait : st === 'fail' ? L.aiFail : st === 'notfood' ? L.aiNotFood : st === 'offline' ? L.aiOffline : (none ? L.aiNone : '');
        return `<div class="fc-ai">${msg ? `<p>${esc(fill(msg, { q: query.trim() }))}</p>` : ''}${st === 'wait' ? '<div class="fc-ai-spin" aria-hidden="true"></div>' : `<button type="button" class="btn-primary" data-ai="1">${esc(L.aiBtn)}</button>`}</div>`;
    }
    function aiSaved() { try { const v = JSON.parse(localStorage.getItem('nxFoodAI') || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
    function aiAdd(item) {
        if (!item || !item.id) return;
        if (!byId[item.id]) { DB.foods.push(item); }
        byId[item.id] = item;
        try { const list = aiSaved().filter(x => x.id !== item.id); list.unshift(item); localStorage.setItem('nxFoodAI', JSON.stringify(list.slice(0, 60))); } catch (e) {}
    }
    async function askAI() {
        const query = q.trim(), k = query.toLowerCase();
        if (!query || aiState[k] === 'wait') return;
        if (!navigator.onLine) { aiState[k] = 'offline'; refreshResults(); return; }
        aiState[k] = 'wait'; refreshResults();
        try {
            const res = await fetch(`${API_BASE}/api/food-estimate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: query }) });
            if (!res.ok) throw new Error('food estimate ' + res.status);
            const d = await res.json();
            if (!d || d.food === false || !d.item) { aiState[k] = 'notfood'; refreshResults(); return; }
            aiAdd(d.item);
            delete aiState[k];
            if (q.trim().toLowerCase() === k) { refreshResults(); openFood(d.item.id); }
        } catch (e) {
            console.warn('[foodcheck] AI', e);
            aiState[k] = 'fail'; refreshResults();
        }
    }

    function refreshResults() {
        const box = document.getElementById('fcResults');
        if (!box) return render();
        box.innerHTML = results(filtered());
        const clr = document.getElementById('fcClear');
        if (q && !clr) { const b = document.createElement('button'); b.type = 'button'; b.className = 'fc-clear'; b.id = 'fcClear'; b.textContent = '×'; b.setAttribute('aria-label', l().clear); document.querySelector('.fc-search').appendChild(b); b.onclick = clearQ; }
        if (!q && clr) clr.remove();
    }
    function clearQ() { q = ''; shown = 30; const i = document.getElementById('fcQ'); if (i) { i.value = ''; i.focus(); } refreshResults(); }

    function wire(chips) {
        const inp = document.getElementById('fcQ');
        let tm;
        // On phones, bring the search box to the top so the answer shows above the keyboard
        inp.addEventListener('focus', () => { if (innerWidth < 700) setTimeout(() => { const y = inp.getBoundingClientRect().top + scrollY - 90; scrollTo({ top: y, behavior: 'smooth' }); }, 250); });
        inp.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { q = inp.value; shown = 30; refreshResults(); }, 120); });
        const clr = document.getElementById('fcClear'); if (clr) clr.onclick = clearQ;
        app.querySelector('.fc-editbtn').onclick = () => { editing = !editing; render(); };
        app.querySelectorAll('[data-chip]').forEach(b => b.onclick = () => { const i = +b.dataset.chip; openWhy = openWhy === i ? null : i; render(); });
        app.querySelectorAll('[data-cond]').forEach(cb => cb.onchange = () => {
            const fc = getFC(), ed = fc.edits || { off: [], add: [] }, id = cb.dataset.cond;
            ed.off = (ed.off || []).filter(x => x !== id); ed.add = (ed.add || []).filter(x => x !== id);
            const found = NxFood.readContext(reportText(), storeGet('neutrix_hospital_profile') || {}, (storeGet('neutrixLabTrends') || {}).data?.tests, medNames(), { phase: ed.phase }).conds[id];
            if (cb.checked && !found) ed.add.push(id);
            if (!cb.checked && found) ed.off.push(id);
            fc.edits = ed; setFC(fc); buildCtx(); render();
        });
        const st = document.getElementById('fcStage');
        if (st) st.onchange = () => { const fc = getFC(); fc.edits = fc.edits || {}; fc.edits.phase = st.value; setFC(fc); buildCtx(); render(); };
    }
    // One click handler for the whole page (cards are redrawn often)
    document.addEventListener('click', e => {
        const t = e.target.closest('[data-fav],[data-add],[data-open],[data-cat],[data-good],[data-favs],#fcMore,[data-swap],[data-mult],[data-rm],[data-act],[data-ai]');
        if (!t || !DB) return;
        if (t.dataset.ai) { askAI(); return; }
        if (t.dataset.fav) { e.stopPropagation(); toggleFav(t.dataset.fav); return; }
        if (t.dataset.add) { e.stopPropagation(); addToPlate(t.dataset.add, +(t.dataset.mult || 1)); return; }
        if (t.dataset.swap) { openFood(t.dataset.swap); return; }
        if (t.dataset.mult && t.closest('.fc-sheet')) { sheetMult = +t.dataset.mult; openFood(sheetFood, true); return; }
        if (t.dataset.rm != null) { const p = plate(); p.splice(+t.dataset.rm, 1); setPlate(p); openPlate(); paintPlateBar(); return; }
        if (t.dataset.act) { plateAction(t.dataset.act); return; }
        if (t.dataset.open) { openFood(t.dataset.open); return; }
        if (t.dataset.cat) { cat = t.dataset.cat; shown = 30; refreshResults(); return; }
        if (t.dataset.good) { onlyGood = !onlyGood; shown = 30; refreshResults(); return; }
        if (t.dataset.favs) { onlyFav = !onlyFav; shown = 30; refreshResults(); return; }
        if (t.id === 'fcMore') { shown += 30; refreshResults(); }
    });
    document.addEventListener('change', e => { if (e.target && e.target.id === 'fcCu') { cu = e.target.value; shown = 30; refreshResults(); } });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') closeSheet();
        if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.fc-card,.fc-quick')) { e.preventDefault(); openFood(e.target.dataset.open); }
    });

    function toggleFav(id) {
        let fv = favs();
        fv = fv.includes(id) ? fv.filter(x => x !== id) : [...fv, id];
        storeSet('neutrixFoodFavs', fv);
        if (sheetFood === id && !document.getElementById('fcSheet').hidden) openFood(id, true);
        refreshResults();
    }
    function toast(msg) {
        const d = document.createElement('div');
        d.textContent = msg;
        d.setAttribute('role', 'status');
        d.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(150px + env(safe-area-inset-bottom));background:var(--text-primary);color:var(--card-bg,#fff);padding:10px 18px;border-radius:20px;font-weight:700;z-index:5100;box-shadow:0 6px 20px rgba(0,0,0,.25);max-width:86vw;text-align:center';
        document.body.appendChild(d);
        setTimeout(() => d.remove(), 1900);
    }
    function addToPlate(id, mult) {
        const p = plate();
        p.push({ id, mult: mult || 1, at: new Date().toISOString(), meal: mealNow() });
        setPlate(p);
        paintPlateBar();
        toast(l().added);
        try { navigator.vibrate && navigator.vibrate(15); } catch (e) {}
    }

    // ---------- Food details (bottom sheet) ----------
    let sheetFood = null, sheetMult = 1;
    const sheet = document.getElementById('fcSheet');
    function showSheet(html) {
        sheet.innerHTML = `<div class="fc-sheet" role="dialog" aria-modal="true"><div class="fc-grab"></div>${html}</div>`;
        sheet.hidden = false;
        document.documentElement.style.overflow = 'hidden';
        sheet.onclick = e => { if (e.target === sheet) closeSheet(); };
        const c = sheet.querySelector('.fc-close'); if (c) c.onclick = closeSheet;
    }
    function closeSheet() { sheet.hidden = true; sheet.innerHTML = ''; document.documentElement.style.overflow = ''; }
    function openFood(id, keepMult) {
        const f = byId[id]; if (!f) return;
        if (!keepMult || sheetFood !== id) sheetMult = 1;
        sheetFood = id;
        const L = l(), m = mi(), v = verdict(f, sheetMult), p = v.per;
        const ans = v.level === 2 ? L.no : v.level === 1 ? L.some : v.level === -1 ? L.good : L.yes;
        const unit = (/drink/.test(f.cat) || f.tex === 'clear' || f.tex === 'liquid') ? 'ml' : 'g';
        const hl = new Set();
        if (ctx.conds.bp || ctx.conds.heart || ctx.conds.hf || ctx.conds.ckd || ctx.orders.lowSalt) hl.add('salt');
        if (ctx.conds.ckd || ctx.conds.dialysis || ctx.kHigh) { hl.add('k'); hl.add('ph'); }
        if (ctx.conds.diabetes) { hl.add('c'); hl.add('s'); }
        if (ctx.conds.heart || ctx.conds.chol) hl.add('sf');
        if (ctx.orders.fluidMl || ctx.conds.hf || ctx.conds.dialysis) hl.add('fl');
        const rows = [['kcal', Math.round(p.kcal) + ' kcal'], ['p', p.p + ' g'], ['c', p.c + ' g'], ['s', p.s + ' g'], ['fib', p.fib + ' g'], ['f', p.f + ' g'], ['sf', p.sf + ' g'],
            ['salt', `${v.salt} g (${Math.round(p.na)} mg sodium)`], ['k', Math.round(p.k) + ' mg'], ['ph', Math.round(p.ph) + ' mg']];
        if (p.fl > 0) rows.push(['fl', Math.round(p.fl) + ' ml']);
        const swaps = v.level >= 1 ? NxFood.swapsFor(f, byId, ctx, lang()) : [];
        const fv = favs().includes(f.id);
        let h = `<div class="fc-sh-top"><div><h3>${esc(m ? f.ml : f.en)}</h3><div class="fc-alt">${esc(m ? f.en : f.ml)}</div></div><button type="button" class="fc-ibtn fc-close" aria-label="${esc(L.close)}">✕</button></div>`;
        h += `<div class="fc-portion"><span>${esc(L.portion)}</span>${[0.5, 1, 1.5, 2].map(x => `<button type="button" class="fc-pbtn ${sheetMult === x ? 'on' : ''}" data-mult="${x}">${x === 0.5 ? '½' : x === 1.5 ? '1½' : x}×</button>`).join('')}
            <span>= ${esc(f.m[m])}${sheetMult !== 1 ? ' × ' + (sheetMult === 0.5 ? '½' : sheetMult === 1.5 ? '1½' : sheetMult) : ''} (${p.g} ${unit})</span></div>`;
        h += `<div class="fc-verdict fc-l${v.level}">${esc(ans)}</div>`;
        h += `<div class="fc-h">${esc(L.why)}</div>`;
        if (!v.reasons.length) h += `<p>${esc(L.noReason)}</p>`;
        else h += `<ul class="fc-reasons">${v.reasons.map(r => `<li class="r${r.lvl}"><span class="fc-who">${esc(r.who)}</span>${esc(r.text)}${r.note ? `<small>${esc(r.note)}</small>` : ''}${r.from ? `<details><summary>🔎 ${esc(L.fromReport)}</summary><div class="fc-from">“${esc(r.from)}”</div></details>` : ''}</li>`).join('')}</ul>`;
        if (swaps.length) h += `<div class="fc-h">${esc(L.swaps)}</div><div class="fc-swaps">${swaps.map(s => `<button type="button" class="fc-swap" data-swap="${s.f.id}">🔄 ${esc(m ? s.f.ml : s.f.en)} · ${esc(L.badge[s.r.level])}</button>`).join('')}</div>`;
        if (v.tips.length && v.level >= 1) h += `<div class="fc-h">${esc(L.tips)}</div><ul class="fc-tips">${v.tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`;
        h += `<div class="fc-h">${esc(L.nutrition)}</div><table class="fc-nut">${rows.map(([k, val]) => `<tr class="${hl.has(k) ? 'hl' : ''}"><td>${esc(L.nut[k])}</td><td>${esc(val)}</td></tr>`).join('')}</table>`;
        h += `<p class="fc-srcline">${f.ai ? esc(L.aiSource) : esc(fill(L.source, { s: DB.sources[f.src] || f.src })) + (f.gi ? ' · GI ' + f.gi + ' (Atkinson 2021)' : '')}</p>`;
        if (window.NxFCX) try { h += NxFCX.foodExtras(f, v); } catch (e) { console.warn('[food] extras', e); }
        h += `<div class="fc-sh-acts"><button type="button" class="btn-secondary" data-fav="${f.id}">${esc(fv ? L.saved : L.save)}</button><button type="button" class="btn-primary" data-add="${f.id}" data-mult="${sheetMult}">${esc(L.add)}</button></div>`;
        showSheet(h);
        if (window.NxFCX) try { NxFCX.bindFood(f, v); } catch (e) {}
    }

    // ---------- Today's plate ----------
    function plateLevel(list) { let lv = 0; list.forEach(it => { const f = byId[it.id]; if (f) lv = Math.max(lv, verdict(f, it.mult).level); }); return lv; }
    function paintPlateBar() {
        const bar = document.getElementById('fcPlateBar');
        if (!DB) return;
        const list = plate(), L = l();
        const t = NxFood.totals(list, byId, ctx);
        const over = Object.keys(t.lim).filter(k => t.lim[k] && t.sum[k] > t.lim[k]);
        const salt = (t.sum.na * 2.54 / 1000).toFixed(1), saltLim = (t.lim.na * 2.54 / 1000).toFixed(1);
        bar.innerHTML = `<button type="button" id="fcPlateBtn"><span>🍽️ ${esc(L.plate)}: ${esc(fill(L.items, { n: list.length }))}</span><span>${esc(L.limits.na)} ${salt}/${saltLim} g ${over.length ? `<span class="fc-pb-warn">${esc(L.over)}</span>` : ''}</span></button>`;
        bar.hidden = false;
        bar.classList.toggle('above-tabs', !!document.querySelector('.nx-tabbar'));
        document.getElementById('fcPlateBtn').onclick = openPlate;
    }
    function openPlate() {
        const L = l(), m = mi(), list = plate();
        const t = NxFood.totals(list, byId, ctx);
        let h = `<div class="fc-sh-top"><h3>${esc(L.plateTitle)}</h3><button type="button" class="fc-ibtn fc-close" aria-label="${esc(L.close)}">✕</button></div>`;
        if (!list.length) h += `<p class="hint" style="margin-top:14px">${esc(L.plateEmpty)}</p>`;
        else {
            const lv = plateLevel(list);
            h += `<div class="fc-verdict fc-l${lv}" style="font-size:16px">${esc(L.overall[lv])}</div>`;
            const bars = [['na', t.sum.na, t.lim.na, v => (v * 2.54 / 1000).toFixed(1) + ' g']];
            if (t.lim.k) bars.push(['k', t.sum.k, t.lim.k, v => Math.round(v) + ' mg']);
            if (t.lim.ph) bars.push(['ph', t.sum.ph, t.lim.ph, v => Math.round(v) + ' mg']);
            if (t.lim.fl) bars.push(['fl', t.sum.fl, t.lim.fl, v => Math.round(v) + ' ml']);
            if (t.lim.s) bars.push(['s', t.sum.s, t.lim.s, v => Math.round(v) + ' g']);
            h += bars.map(([k, v, lim, f]) => { const pc = Math.min(100, (v / lim) * 100); return `<div class="fc-bar"><div class="fc-bar-top"><span>${esc(L.limits[k])}</span><span>${f(v)} / ${f(lim)}</span></div><div class="fc-bar-track"><div class="fc-bar-fill ${v > lim ? 'over' : pc >= 80 ? 'near' : ''}" style="width:${pc}%"></div></div></div>`; }).join('');
            h += `<p class="hint" style="font-size:12.5px">${esc(L.limitNote)} · ${Math.round(t.sum.kcal)} kcal · ${L.nut.p} ${Math.round(t.sum.p)} g</p>`;
            ['breakfast', 'lunch', 'snack', 'dinner'].forEach(meal => {
                const items = list.map((it, i) => ({ it, i })).filter(x => (x.it.meal || 'lunch') === meal);
                if (!items.length) return;
                h += `<div class="fc-meal">${esc(L.meals[meal])}</div>`;
                items.forEach(({ it, i }) => {
                    const f = byId[it.id]; if (!f) return;
                    const v = verdict(f, it.mult);
                    h += `<div class="fc-pitem"><span class="fc-dot d${Math.max(0, v.level)}"></span><div>${esc(m ? f.ml : f.en)}${it.mult !== 1 ? ' ×' + it.mult : ''}<small>${esc(L.badge[v.level])}${v.level >= 1 && v.reasons[0] ? ' · ' + esc(v.reasons[0].text) : ''}</small></div><button type="button" class="fc-ibtn" data-rm="${i}" aria-label="${esc(L.remove)}">✕</button></div>`;
                });
            });
            h += `<div class="fc-sh-acts"><button type="button" class="btn-secondary" data-act="clear">${esc(L.clearDay)}</button><button type="button" class="btn-primary" data-act="share">${esc(L.share)}</button></div>`;
        }
        showSheet(h);
    }
    async function plateAction(a) {
        const L = l(), m = mi(), list = plate();
        if (a === 'clear') { setPlate([]); paintPlateBar(); closeSheet(); return; }
        if (a === 'share') {
            const t = NxFood.totals(list, byId, ctx);
            const d = new Date().toLocaleDateString(window.localeFor ? localeFor() : 'en-IN', { day: 'numeric', month: 'short' });
            let txt = fill(L.shareHead, { n: personName() || '', d }).replace(/^ – |^\s*–\s*/, '') + '\n\n';
            list.forEach(it => { const f = byId[it.id]; if (!f) return; const v = verdict(f, it.mult); txt += `${v.level === 2 ? '⛔' : v.level === 1 ? '⚠️' : '✅'} ${m ? f.ml : f.en}${it.mult !== 1 ? ' ×' + it.mult : ''}${v.level >= 1 && v.reasons[0] ? ' – ' + v.reasons[0].text : ''}\n`; });
            txt += `\n${L.limits.na}: ${(t.sum.na * 2.54 / 1000).toFixed(1)} / ${(t.lim.na * 2.54 / 1000).toFixed(1)} g`;
            if (t.lim.k) txt += `\n${L.limits.k}: ${Math.round(t.sum.k)} / ${t.lim.k} mg`;
            if (t.lim.fl) txt += `\n${L.limits.fl}: ${Math.round(t.sum.fl)} / ${t.lim.fl} ml`;
            if (t.lim.s) txt += `\n${L.limits.s}: ${Math.round(t.sum.s)} / ${t.lim.s} g`;
            txt += `\n\n${L.shareFoot}`;
            try { if (navigator.share) { await navigator.share({ text: txt }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
            window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank');
        }
    }

    // For foodcheck-extras.js (drinks gauge, shopping list, "make it safe for me")
    window.NxFC = { food: id => byId[id], all: () => (DB ? DB.foods : []), ctx: () => ctx, verdict, lang, mi, showSheet, closeSheet, toast, plate,
        totals: () => NxFood.totals(plate(), byId, ctx), refresh: () => render() };

    // ---------- Side card ----------
    function side() {
        const L = l();
        document.getElementById('fcHowTitle').textContent = L.howTitle;
        document.getElementById('fcHow').innerHTML = L.how.map(x => `<li>${esc(x)}</li>`).join('');
        document.getElementById('fcNotice').textContent = L.notice;
        if (DB) document.getElementById('fcSrc').innerHTML = `<b>${esc(L.srcTitle)}</b><ul>${Object.values(DB.sources).map(s => `<li>${esc(s)}</li>`).join('')}<li>GI: ${esc(DB.gi_source)}</li></ul><b>${esc(L.reviewed)}</b>`;
        document.title = 'Neutrix | ' + L.title.replace(/^\S+\s/, '');
    }

    // ---------- Blood tests in the background (once per report version) ----------
    async function fetchLabs() {
        try {
            const rec = storeGet('neutrixReport');
            if (!rec || !window.reportVersion || typeof window.API_BASE !== 'string' || !navigator.onLine) return;
            const version = reportVersion(rec);
            const saved = storeGet('neutrixLabTrends');
            if (saved && saved.version === version) return;
            const res = await fetch(`${API_BASE}/api/lab-trends`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ report: fullReportText(rec) }) });
            if (!res.ok) return;
            const d = await res.json();
            if (!d || !Array.isArray(d.tests)) return;
            storeSet('neutrixLabTrends', { version, data: d, at: new Date().toISOString() });
            const before = JSON.stringify(ctx.labs);
            buildCtx();
            if (JSON.stringify(ctx.labs) !== before) { render(); toast(l().labUpdated); }
        } catch (e) { console.warn('[foodcheck] lab trends', e); }
    }

    async function start() {
        side();
        try {
            const res = await fetch('assets/food/foods.json?v=20261201b');
            DB = await res.json();
        } catch (e) {
            console.warn('[foodcheck]', e);
            app.innerHTML = `<p class="hint">${esc(l().loadFail)}</p>`;
            return;
        }
        byId = Object.fromEntries(DB.foods.map(f => [f.id, f]));
        aiSaved().forEach(f => { if (f && f.id && f.n && !byId[f.id]) { DB.foods.push(f); byId[f.id] = f; } });
        buildCtx();
        side();
        const pre = new URLSearchParams(location.search).get('q');
        if (pre) q = pre;
        render();
        setTimeout(fetchLabs, 800);
    }
    document.addEventListener('neutrix:langchange', () => { cache = {}; side(); render(); if (!sheet.hidden) { if (sheetFood && sheet.querySelector('.fc-portion')) openFood(sheetFood, true); else openPlate(); } });
    // Data changed on another device / in the app
    addEventListener('storage', e => { if (DB && e.key && /neutrix(Report|Schedule|LabTrends|_hospital_profile|FoodCheck)/.test(e.key)) { buildCtx(); render(); } });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
