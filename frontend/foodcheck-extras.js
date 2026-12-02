// =====================================================
// foodcheck-extras.js: three small tools inside the Food Checker.
// 1. Drinks & fluid gauge: + buttons for water, kanji vellam, soup, coconut water, tea, buttermilk, ORS. Adds up
//    with the fluid in today's food, against the doctor's fluid limit (from the report) or a general goal.
//    Warns at 80% and 100% of a limit; coconut water warns about potassium for kidney patients.
//    Saved per issue: neutrixFluid { days: { 'YYYY-MM-DD': [{ k, ml, t }] } }
// 2. Shopping list: "Add to shopping list" on safe foods, grouped, tick off, share on WhatsApp. Family see it.
//    Saved per issue: neutrixShopping { items: [{ id, n, g, done }] }
// 3. "Make it safe for me": for risky cooked dishes, how to cook the family's dish so the patient can eat it
//    (rules from the food's own tags and the person's conditions and medicines; no AI, so nothing made up).
// =====================================================
(function () {
    'use strict';
    const ML = () => window.neutrixLang === 'Malayalam';
    const T = (en, ml) => (ML() ? ml : en);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const dk = () => (window.dayKey ? dayKey(new Date()) : new Date().toISOString().slice(0, 10));
    const F = () => window.NxFC;
    const sync = () => { if (window.NxFamily) { try { NxFamily.update(); } catch (e) {} } };

    // ---------- 1. Drinks & fluid ----------
    const DRINKS = [
        { k: 'water', id: null, ml: 250, ic: '💧', en: 'Water', mlx: 'വെള്ളം' },
        { k: 'kanji_water', id: 'kanji_water', ml: 200, ic: '🍚', en: 'Kanji vellam', mlx: 'കഞ്ഞിവെള്ളം' },
        { k: 'veg_soup', id: 'veg_soup', ml: 200, ic: '🥣', en: 'Soup', mlx: 'സൂപ്പ്' },
        { k: 'coconut_water', id: 'coconut_water', ml: 200, ic: '🥥', en: 'Coconut water', mlx: 'ഇളനീർ' },
        { k: 'tea', id: 'tea', ml: 150, ic: '☕', en: 'Tea', mlx: 'ചായ' },
        { k: 'buttermilk', id: 'buttermilk', ml: 200, ic: '🥛', en: 'Buttermilk', mlx: 'മോര്' },
        { k: 'ors', id: 'ors', ml: 200, ic: '🧂', en: 'ORS', mlx: 'ORS' }
    ];
    const getFl = () => { const v = window.storeGet && storeGet('neutrixFluid'); return v && v.days ? v : { days: {} }; };
    function logToday() { return getFl().days[dk()] || []; }
    function addDrink(d) {
        const v = getFl(); const day = v.days[dk()] = v.days[dk()] || [];
        day.push({ k: d.k, ml: d.ml, t: new Date().toISOString() });
        Object.keys(v.days).sort().slice(0, -14).forEach(x => delete v.days[x]);
        storeSet('neutrixFluid', v); sync();
    }
    function undoDrink() { const v = getFl(); const day = v.days[dk()] || []; day.pop(); v.days[dk()] = day; storeSet('neutrixFluid', v); sync(); }
    // fluid (ml), potassium and sodium from the drinks logged today
    function drinkSum() {
        const out = { fl: 0, k: 0, na: 0, n: 0 };
        logToday().forEach(e => {
            const d = DRINKS.find(x => x.k === e.k); const f = d && d.id && F().food(d.id);
            if (!f) { out.fl += e.ml; out.n++; return; }
            const p = NxFood.per(f, e.ml / f.g);
            out.fl += Math.round(p.fl || 0); out.k += p.k || 0; out.na += p.na || 0; out.n++;
        });
        return out;
    }
    function fluidState() {
        const ctx = F().ctx(), t = F().totals(), d = drinkSum();
        const total = Math.round((t.sum.fl || 0) + d.fl);
        const lim = (ctx.orders && ctx.orders.fluidMl) || 0;
        const strict = !lim && (ctx.conds.hf || ctx.conds.dialysis);
        return { total, lim, goal: lim || (strict ? 0 : 2000), strict, d, ctx };
    }
    function gauge() {
        const s = fluidState();
        const pc = s.goal ? Math.min(100, Math.round(s.total / s.goal * 100)) : 0;
        let cls = '', note = '';
        if (s.lim) {
            if (s.total >= s.lim) { cls = 'over'; note = T(`You have reached your fluid limit of ${(s.lim / 1000).toFixed(1)} L for today. Only sips now, unless your doctor said otherwise.`, `ഇന്നത്തെ ${(s.lim / 1000).toFixed(1)} ലിറ്റർ പരിധി എത്തി. ഇനി കുറച്ച് മാത്രം.`); }
            else if (s.total >= s.lim * 0.8) { cls = 'near'; note = T(`Close to your fluid limit: ${s.lim - s.total} ml left for today.`, `പരിധിയോട് അടുത്തു: ഇന്ന് ${s.lim - s.total} മില്ലി കൂടി.`); }
            else note = T(`Your doctor's limit: ${(s.lim / 1000).toFixed(1)} L a day (soups, kanji, tea and juicy fruits count too).`, `ഡോക്ടറുടെ പരിധി: ദിവസം ${(s.lim / 1000).toFixed(1)} ലിറ്റർ (സൂപ്പ്, കഞ്ഞി, ചായ എല്ലാം കൂട്ടും).`);
        } else if (s.strict) note = T('With your condition, fluids may need a limit. Ask your doctor how much you can drink a day.', 'നിങ്ങളുടെ അവസ്ഥയിൽ വെള്ളത്തിന് പരിധി വേണ്ടിവരാം. എത്ര കുടിക്കാമെന്ന് ഡോക്ടറോട് ചോദിക്കുക.');
        else note = s.total >= 2000 ? T('Good, you have had enough to drink today.', 'നല്ലത്, ഇന്ന് ആവശ്യത്തിന് കുടിച്ചു.') : T('A general goal is about 2 L a day after surgery, to clear the anaesthesia and avoid constipation. Follow your doctor if they said differently.', 'ശസ്ത്രക്രിയയ്ക്ക് ശേഷം ദിവസം ഏകദേശം 2 ലിറ്റർ നല്ലതാണ്. ഡോക്ടർ വേറെ പറഞ്ഞാൽ അത് പാലിക്കുക.');
        // salt and potassium in drinks
        const warn = [];
        if ((s.ctx.conds.ckd || s.ctx.conds.dialysis || s.ctx.kHigh) && logToday().some(e => e.k === 'coconut_water')) warn.push(T('Coconut water is high in potassium. With kidney trouble, ask your doctor before having it.', 'ഇളനീരിൽ പൊട്ടാസ്യം കൂടുതലാണ്. വൃക്കരോഗമുള്ളവർ ഡോക്ടറോട് ചോദിക്കുക.'));
        if ((s.ctx.strictSalt || s.ctx.conds.bp) && s.d.na > 600) warn.push(T('Soups, buttermilk and ORS add salt. Keep them small today.', 'സൂപ്പ്, മോര്, ORS എന്നിവയിൽ ഉപ്പുണ്ട്. ഇന്ന് കുറച്ച് മതി.'));
        if (s.d.n >= 6 && logToday().filter(e => e.k === 'water').length >= 6 && !logToday().some(e => /ors|buttermilk|kanji|soup|coconut/.test(e.k)) && !s.lim && !s.strict && s.total > 3000) warn.push(T('Lots of plain water today. If you are also losing fluid (loose stools, sweating), add kanji vellam or ORS for salts.', 'ഇന്ന് ധാരാളം വെള്ളം. വയറിളക്കമോ വിയർപ്പോ ഉണ്ടെങ്കിൽ കഞ്ഞിവെള്ളം/ORS കൂടി.'));
        const shop = getShop().items.filter(x => !x.done).length;
        return `<div class="fcx-tools">
            <div class="fcx-fluid ${cls}">
                <div class="fcx-fl-top"><b>💧 ${esc(T('Drinks today', 'ഇന്നത്തെ പാനീയം'))}</b><span>${(s.total / 1000).toFixed(2).replace(/0$/, '')} L${s.goal ? ' / ' + (s.goal / 1000).toFixed(1) + ' L' : ''}</span></div>
                ${s.goal ? `<div class="fcx-track" role="progressbar" aria-valuemin="0" aria-valuemax="${s.goal}" aria-valuenow="${s.total}"><div style="width:${pc}%"></div>${s.lim ? '<i style="left:80%"></i>' : ''}</div>` : ''}
                <p>${esc(note)}</p>${warn.map(w => `<p class="fcx-w">⚠️ ${esc(w)}</p>`).join('')}
                <div class="fcx-drinks">${DRINKS.map(d => `<button type="button" data-fx-drink="${d.k}">${d.ic} ${esc(ML() ? d.mlx : d.en)} <small>+${d.ml}</small></button>`).join('')}${logToday().length ? `<button type="button" data-fx-undo="1" class="u">↶ ${esc(T('Undo', 'തിരുത്തുക'))}</button>` : ''}</div>
            </div>
            <button type="button" class="fcx-shopbtn" data-fx-shop="1">🛒 ${esc(T('Shopping list', 'ഷോപ്പിങ് ലിസ്റ്റ്'))}${shop ? ` <span>${shop}</span>` : ''}</button>
        </div>`;
    }
    function tools() {
        const box = document.getElementById('fcTools'); if (!box || !F()) return;
        box.innerHTML = gauge();
    }

    // ---------- 2. Shopping list ----------
    const GROUPS = { fruit: ['🍎', 'Fruits', 'പഴങ്ങൾ'], curry: ['🥬', 'Vegetables & curries', 'പച്ചക്കറി / കറി'], rice: ['🌾', 'Rice & grains', 'അരി / ധാന്യം'], breakfast: ['🌾', 'Rice & grains', 'അരി / ധാന്യം'],
        meat: ['🍗', 'Meat, fish & eggs', 'ഇറച്ചി / മീൻ / മുട്ട'], fish: ['🍗', 'Meat, fish & eggs', 'ഇറച്ചി / മീൻ / മുട്ട'], dairy: ['🥛', 'Milk & dairy', 'പാൽ ഉൽപ്പന്നങ്ങൾ'],
        drink: ['🥤', 'Drinks', 'പാനീയങ്ങൾ'], snack: ['🍪', 'Snacks', 'ലഘുഭക്ഷണം'], sweet: ['🍪', 'Snacks', 'ലഘുഭക്ഷണം'], extra: ['🧂', 'Other', 'മറ്റുള്ളവ'], other: ['🧂', 'Other', 'മറ്റുള്ളവ'] };
    const getShop = () => { const v = window.storeGet && storeGet('neutrixShopping'); return v && Array.isArray(v.items) ? v : { items: [] }; };
    const putShop = v => { storeSet('neutrixShopping', v); sync(); };
    function addShop(f) {
        const v = getShop();
        if (v.items.some(x => x.id === f.id && !x.done)) return false;
        v.items = v.items.filter(x => x.id !== f.id);
        v.items.push({ id: f.id, n: f.en, nm: f.ml, g: f.cat, done: false });
        putShop(v); return true;
    }
    function shopText() {
        const v = getShop(), by = {};
        v.items.filter(x => !x.done).forEach(x => { const g = (GROUPS[x.g] || GROUPS.other)[1]; (by[g] = by[g] || []).push(ML() && x.nm ? x.nm : x.n); });
        let t = '🛒 ' + T('Shopping list (safe foods)', 'ഷോപ്പിങ് ലിസ്റ്റ് (സുരക്ഷിത ഭക്ഷണം)') + '\n';
        Object.entries(by).forEach(([g, l]) => { t += `\n${g}:\n` + l.map(x => '• ' + x).join('\n') + '\n'; });
        return t + '\n— Neutrix';
    }
    function openShop() {
        const v = getShop(), groups = {};
        v.items.forEach((x, i) => { const g = GROUPS[x.g] || GROUPS.other; const key = g[1]; (groups[key] = groups[key] || { g, list: [] }).list.push({ x, i }); });
        let h = `<div class="fc-sh-top"><h3>🛒 ${esc(T('Shopping list', 'ഷോപ്പിങ് ലിസ്റ്റ്'))}</h3><button type="button" class="fc-ibtn fc-close" aria-label="${esc(T('Close', 'അടയ്ക്കുക'))}">✕</button></div>
            <p class="hint">${esc(T('Safe foods for you. Your family can see this list on their Family Sharing card.', 'നിങ്ങൾക്ക് സുരക്ഷിതമായവ. ഫാമിലി ഷെയറിങ്ങിൽ കുടുംബത്തിനും കാണാം.'))}</p>
            <div class="fcx-add"><input type="text" id="fcxNew" maxlength="60" placeholder="${esc(T('Add something else…', 'മറ്റെന്തെങ്കിലും ചേർക്കുക…'))}"><button type="button" data-fx-new="1">+</button></div>`;
        if (!v.items.length) h += `<p class="hint" style="margin-top:12px">${esc(T('Empty. Open a food and tap "Add to shopping list", or add safe foods from today\'s plate.', 'ശൂന്യം. ഒരു ഭക്ഷണം തുറന്ന് "ഷോപ്പിങ് ലിസ്റ്റിൽ ചേർക്കുക" അമർത്തുക.'))}</p>`;
        Object.values(groups).forEach(({ g, list }) => {
            h += `<div class="fc-meal">${g[0]} ${esc(ML() ? g[2] : g[1])}</div>`;
            list.forEach(({ x, i }) => { h += `<label class="fcx-item${x.done ? ' done' : ''}"><input type="checkbox" data-fx-tick="${i}" ${x.done ? 'checked' : ''}><span>${esc(ML() && x.nm ? x.nm : x.n)}</span><button type="button" class="fc-ibtn" data-fx-rm="${i}" aria-label="${esc(T('Remove', 'നീക്കുക'))}">✕</button></label>`; });
        });
        h += `<div class="fc-sh-acts fcx-acts"><button type="button" class="btn-secondary" data-fx-plate="1">🍽️ ${esc(T("Add safe foods from today's plate", 'ഇന്നത്തെ പ്ലേറ്റിൽ നിന്ന്'))}</button>
            ${v.items.some(x => x.done) ? `<button type="button" class="btn-secondary" data-fx-cleardone="1">${esc(T('Clear ticked', 'ടിക്ക് ചെയ്തവ മാറ്റുക'))}</button>` : ''}
            <button type="button" class="btn-primary" data-fx-shopshare="1">💬 ${esc(T('Share on WhatsApp', 'വാട്സ്ആപ്പിൽ'))}</button></div>`;
        F().showSheet(h);
    }

    // ---------- 3. Make it safe for me ----------
    const DISH = ['curry', 'meat', 'fish', 'snack', 'breakfast', 'rice'];
    function adapt(f, v) {
        const ctx = F().ctx(), C = ctx.conds || {}, tags = new Set(f.tags || []), n = f.n || {}, meds = ctx.meds || {}, out = [];
        const add = (ic, en, ml) => out.push([ic, T(en, ml)]);
        const swapNames = (f.sw || []).map(id => F().food(id)).filter(x => x && F().verdict(x, 1).level <= 0).map(x => (ML() ? x.ml : x.en)).slice(0, 2);
        if (tags.has('fried') || tags.has('trans')) add('🍳', "Don't deep-fry it: steam, boil, bake, or shallow-fry with just 1 teaspoon of oil.", 'എണ്ണയിൽ വറുക്കരുത്: ആവിയിൽ, വേവിച്ച്, അല്ലെങ്കിൽ 1 ടീസ്പൂൺ എണ്ണയിൽ.');
        if (tags.has('redmeat') && (C.heart || C.chol || C.ckd || C.gout || C.bp || C.surgery || v.level >= 1)) add('🐟', `Swap the red meat for fish or skinless chicken${swapNames.length ? ` (try ${swapNames.join(' or ')})` : ''}, cooked the same way.`, `ചുവന്ന ഇറച്ചിക്ക് പകരം മീനോ തൊലിയില്ലാത്ത ചിക്കനോ${swapNames.length ? ` (${swapNames.join(' / ')})` : ''}.`);
        const salty = tags.has('salted') || tags.has('pickle') || (n.na || 0) * (f.g / 100) >= 450;
        if (salty && (C.bp || C.heart || C.hf || C.ckd || C.dialysis || ctx.strictSalt)) add('🧂', 'Use half the salt. Add taste with lemon, ginger, garlic, curry leaves, pepper or kudampuli instead. No pickle or pappadam on the side.', 'ഉപ്പ് പകുതി മതി. നാരങ്ങ, ഇഞ്ചി, വെളുത്തുള്ളി, കറിവേപ്പില, കുരുമുളക് കൊണ്ട് രുചി. അച്ചാറും പപ്പടവും വേണ്ട.');
        if (tags.has('spicy') && (C.surgery || C.gerd || ctx.phase === 'soft' || ctx.phase === 'liquid' || v.level >= 1)) add('🌶️', 'Make it mild: skip the red chilli powder and green chillies in your portion. Take your share out before the chilli goes in.', 'എരിവ് കുറയ്ക്കുക: മുളകുപൊടിയും പച്ചമുളകും വേണ്ട. മുളക് ചേർക്കും മുമ്പ് നിങ്ങളുടെ ഭാഗം മാറ്റിവെക്കുക.');
        if (tags.has('coconut') && (C.heart || C.chol)) add('🥥', 'Use much less coconut or coconut milk. A spoon of blended cooked dal or a little milk keeps it creamy.', 'തേങ്ങ / തേങ്ങാപ്പാൽ വളരെ കുറയ്ക്കുക. പകരം അരച്ച പരിപ്പോ കുറച്ച് പാലോ.');
        if (C.diabetes && (tags.has('maida') || (n.c || 0) * (f.g / 100) >= 45)) add('🍚', 'Have a smaller portion with a big bowl of vegetables. Use whole wheat, ragi or oats instead of maida.', 'ചെറിയ അളവ്, കൂടെ ഒരു പാത്രം പച്ചക്കറി. മൈദയ്ക്ക് പകരം ഗോതമ്പ്, റാഗി, ഓട്സ്.');
        if ((C.ckd || C.dialysis || ctx.kHigh) && (tags.has('potato') || (n.k || 0) * (f.g / 100) >= 350)) add('💧', 'Lower the potassium: peel and cut vegetables small, soak in warm water for 2 hours, boil in lots of water and throw that water away before cooking.', 'പൊട്ടാസ്യം കുറയ്ക്കാൻ: പച്ചക്കറി ചെറുതായി അരിഞ്ഞ് 2 മണിക്കൂർ കുതിർത്ത്, ധാരാളം വെള്ളത്തിൽ വേവിച്ച് ആ വെള്ളം കളയുക.');
        if (ctx.phase === 'soft' || ctx.phase === 'liquid') add('🥄', 'Cook it until very soft, then mash or blend it. No raw vegetables or hard pieces.', 'നന്നായി വേവിച്ച് ഉടയ്ക്കുകയോ അരയ്ക്കുകയോ ചെയ്യുക. പച്ചക്കറി വേവിക്കാതെ വേണ്ട.');
        if (meds.warfarin && tags.has('vitK')) add('🥬', 'You take a blood thinner: keep the amount of these greens about the same every day. Don\'t suddenly eat much more or less.', 'രക്തം നേർപ്പിക്കുന്ന മരുന്ന് ഉള്ളതിനാൽ ഈ ഇലക്കറി ദിവസവും ഒരേ അളവിൽ.');
        if (!out.length) return [];
        add('👨‍👩‍👧', 'One pot for everyone: cook the base together, take your portion out, then the family adds their extra salt, chilli and fried tadka.', 'എല്ലാവർക്കും ഒരേ പാത്രം: ആദ്യം ഒരുമിച്ച് പാകം ചെയ്യുക, നിങ്ങളുടെ ഭാഗം മാറ്റിവെച്ച ശേഷം ബാക്കിയുള്ളവർക്ക് ഉപ്പും മുളകും വറവും ചേർക്കാം.');
        return out;
    }
    function foodExtras(f, v) {
        let h = '';
        if (v.level >= 1 && DISH.includes(f.cat)) {
            const tips = adapt(f, v);
            if (tips.length) h += `<details class="fcx-adapt" open><summary>👨‍🍳 ${esc(T('Make it safe for me', 'എനിക്ക് സുരക്ഷിതമാക്കാം'))}</summary>
                <p class="hint">${esc(T('How to cook this family dish so you can eat it too:', 'ഈ വീട്ടു വിഭവം നിങ്ങൾക്കും കഴിക്കാൻ പറ്റുന്ന വിധം:'))}</p>
                <ul>${tips.map(([ic, t]) => `<li><span aria-hidden="true">${ic}</span>${esc(t)}</li>`).join('')}</ul>
                <button type="button" class="btn-secondary fcx-adapt-share" data-fx-adaptshare="${esc(f.id)}">💬 ${esc(T('Send to the cook', 'പാചകം ചെയ്യുന്നയാൾക്ക് അയയ്ക്കുക'))}</button></details>`;
        }
        const inList = getShop().items.some(x => x.id === f.id && !x.done);
        if (v.level <= 0) h += `<button type="button" class="btn-secondary fcx-shopadd" data-fx-shopadd="${esc(f.id)}">${inList ? '✓ ' + esc(T('On your shopping list', 'ലിസ്റ്റിലുണ്ട്')) : '🛒 ' + esc(T('Add to shopping list', 'ഷോപ്പിങ് ലിസ്റ്റിൽ ചേർക്കുക'))}</button>`;
        return h;
    }
    function bindFood() {}

    // ---------- Clicks ----------
    document.addEventListener('click', e => {
        const t = e.target.closest('[data-fx-drink],[data-fx-undo],[data-fx-shop],[data-fx-shopadd],[data-fx-tick],[data-fx-rm],[data-fx-plate],[data-fx-cleardone],[data-fx-shopshare],[data-fx-new],[data-fx-adaptshare]');
        if (!t || !F()) return;
        const d = t.dataset;
        if (d.fxDrink) { const x = DRINKS.find(y => y.k === d.fxDrink); if (x) { addDrink(x); tools(); F().toast(`${x.ic} +${x.ml} ml`); try { navigator.vibrate && navigator.vibrate(15); } catch (e2) {} } return; }
        if (d.fxUndo) { undoDrink(); tools(); return; }
        if (d.fxShop) { openShop(); return; }
        if (d.fxShopadd) { const f = F().food(d.fxShopadd); if (f) { addShop(f); t.textContent = '✓ ' + T('On your shopping list', 'ലിസ്റ്റിലുണ്ട്'); tools(); } return; }
        if (d.fxTick != null) { const v = getShop(); const it = v.items[+d.fxTick]; if (it) { it.done = !it.done; putShop(v); openShop(); tools(); } return; }
        if (d.fxRm != null) { e.preventDefault(); const v = getShop(); v.items.splice(+d.fxRm, 1); putShop(v); openShop(); tools(); return; }
        if (d.fxPlate) { let n = 0; F().plate().forEach(it => { const f = F().food(it.id); if (f && F().verdict(f, 1).level <= 0 && addShop(f)) n++; }); F().toast(T(`${n} added`, `${n} ചേർത്തു`)); openShop(); tools(); return; }
        if (d.fxCleardone) { const v = getShop(); v.items = v.items.filter(x => !x.done); putShop(v); openShop(); tools(); return; }
        if (d.fxShopshare) { const txt = shopText(); if (navigator.share && /Android|iPhone|iPad/i.test(navigator.userAgent) && !window.NX_EMBED) navigator.share({ text: txt }).catch(() => {}); else window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank'); return; }
        if (d.fxNew) { const i = document.getElementById('fcxNew'); const name = (i && i.value || '').trim(); if (!name) return; const v = getShop(); v.items.push({ id: 'own_' + Date.now(), n: name, nm: name, g: 'other', done: false }); putShop(v); openShop(); tools(); return; }
        if (d.fxAdaptshare) {
            const f = F().food(d.fxAdaptshare); if (!f) return;
            const tips = adapt(f, F().verdict(f, 1));
            const txt = `👨‍🍳 ${T(`How to make ${f.en} safe for me`, `${f.ml} എനിക്ക് സുരക്ഷിതമായി ഉണ്ടാക്കാൻ`)}:\n\n` + tips.map(([ic, x]) => `${ic} ${x}`).join('\n') + '\n\n— Neutrix';
            if (navigator.share && /Android|iPhone|iPad/i.test(navigator.userAgent) && !window.NX_EMBED) navigator.share({ text: txt }).catch(() => {}); else window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank');
        }
    });
    document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target && e.target.id === 'fcxNew') { const b = document.querySelector('[data-fx-new]'); b && b.click(); } });

    const css = `
    .fcx-tools { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; margin: 12px 0 14px; } .fcx-tools > * { min-width: 0; }
    .fcx-fluid { border: 1px solid var(--border-color, #e5e5e5); border-radius: 18px; padding: 12px 14px; }
    .fcx-fluid.near { border-color: #f59e0b; background: rgba(245,158,11,.06); } .fcx-fluid.over { border-color: #dc2626; background: rgba(220,38,38,.06); }
    .fcx-fl-top { display: flex; justify-content: space-between; font-size: 15px; } .fcx-fl-top span { font-weight: 800; }
    .fcx-track { position: relative; height: 12px; border-radius: 8px; background: rgba(127,127,127,.18); margin: 8px 0; overflow: hidden; }
    .fcx-track div { height: 100%; border-radius: 8px; background: #3b82f6; transition: width .4s; } .fcx-fluid.near .fcx-track div { background: #f59e0b; } .fcx-fluid.over .fcx-track div { background: #dc2626; }
    .fcx-track i { position: absolute; top: 0; bottom: 0; width: 2px; background: rgba(0,0,0,.35); }
    .fcx-fluid p { margin: 4px 0; font-size: 13px; color: var(--text-muted, #6b7280); line-height: 1.4; } .fcx-fluid .fcx-w { color: #b45309; font-weight: 600; }
    .fcx-drinks { display: flex; gap: 6px; overflow-x: auto; padding: 6px 0 2px; scrollbar-width: none; } .fcx-drinks::-webkit-scrollbar { display: none; }
    .fcx-drinks button { flex: none; border: 1.5px solid var(--border-color, #e5e5e5); background: transparent; color: inherit; border-radius: 999px; padding: 8px 12px; font: 600 13.5px Inter, system-ui, sans-serif; cursor: pointer; white-space: nowrap; }
    .fcx-drinks button small { color: var(--text-muted, #6b7280); font-weight: 600; } .fcx-drinks .u { border-style: dashed; }
    .fcx-shopbtn { justify-self: start; border: 1.5px solid var(--border-color, #e5e5e5); background: transparent; color: inherit; border-radius: 14px; padding: 10px 14px; font: 700 14px Inter, system-ui, sans-serif; cursor: pointer; }
    .fcx-shopbtn span { display: inline-block; min-width: 22px; padding: 2px 6px; border-radius: 10px; background: #10b981; color: #fff; font-size: 12px; margin-left: 4px; }
    .fcx-add { display: flex; gap: 6px; margin: 8px 0 4px; } .fcx-add input { flex: 1; min-width: 0; padding: 11px 12px; border-radius: 12px; border: 1.5px solid var(--border-color, #e5e5e5); background: transparent; color: inherit; font: 500 15px Inter, system-ui, sans-serif; }
    .fcx-add button { width: 46px; border: 0; border-radius: 12px; background: #10b981; color: #fff; font-size: 22px; cursor: pointer; }
    .fcx-item { display: flex; align-items: center; gap: 10px; padding: 9px 2px; border-bottom: 1px solid rgba(127,127,127,.15); cursor: pointer; }
    .fcx-item input { width: 20px; height: 20px; accent-color: #10b981; } .fcx-item span { flex: 1; } .fcx-item.done span { text-decoration: line-through; opacity: .55; }
    .fcx-acts { flex-wrap: wrap; }
    .fcx-adapt { border: 1.5px solid #10b981; border-radius: 16px; padding: 10px 14px; margin: 12px 0; background: rgba(16,185,129,.05); }
    .fcx-adapt summary { font-weight: 800; cursor: pointer; font-size: 15.5px; } .fcx-adapt ul { list-style: none; padding: 0; margin: 6px 0 10px; }
    .fcx-adapt li { display: flex; gap: 8px; padding: 6px 0; font-size: 14px; line-height: 1.45; border-bottom: 1px dashed rgba(127,127,127,.2); } .fcx-adapt li:last-child { border: 0; }
    .fcx-adapt-share, .fcx-shopadd { width: auto !important; }
    .fcx-shopadd { margin: 10px 0 0; }`;
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

    window.NxFCX = { tools, foodExtras, bindFood, shopText, getShop };
})();
