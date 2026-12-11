// =====================================================
// refills.js: Refills, its own page (optional; switched on here, in Settings or in the account menu).
//  • Every medicine in the plan with how many tablets are left, how many days that lasts and when it runs out
//  • Pick the medicines to re-order and how many days' supply (15 / 30 / 60 / 90): tablets are worked out from the dose
//  • Prices per tablet from your own pharmacy bill (else a typical MRP, marked "about"), and the cheaper generic
//  • Checkout inside Neutrix: home delivery or pick-up, address, pharmacy (your own pharmacy on WhatsApp, or
//    Tata 1mg / PharmEasy / Netmeds / Apollo 24|7), pay on delivery or at the shop
//  • Orders with a live tracker (placed → confirmed → on the way → received). "Received" adds the tablets to your count.
// Data (synced): neutrixRefills (counts, nx-care.js), neutrixOrders, neutrixRefillPrices; neutrixRefill / neutrixRefillPhone
// / neutrixDelivery are account-wide settings shared with nx-safety.js.
// Neutrix does not take payment: the pharmacy confirms the final price and you pay them.
// =====================================================
(function () {
    const C = window.NxCare;
    const app = document.getElementById('rfApp');
    if (!C || !app) return;
    const esc = C.esc, L = C.L;
    const raw = Storage.prototype.getItem, rawSet = Storage.prototype.setItem, rawDel = Storage.prototype.removeItem;
    const get = k => { try { return raw.call(localStorage, k); } catch (e) { return null; } };
    const set = (k, v) => { try { if (v == null || v === '') rawDel.call(localStorage, k); else rawSet.call(localStorage, k, String(v)); } catch (e) {} };
    const getJ = k => { try { return JSON.parse(get(k) || 'null'); } catch (e) { return null; } };
    const record = window.loadReport ? loadReport() : null;
    const STORES = {
        local: ['🏪', () => L('My pharmacy', 'എന്റെ ഫാർമസി'), null],
        '1mg': ['🟠', () => 'Tata 1mg', n => `https://www.1mg.com/search/all?name=${encodeURIComponent(n)}`],
        pharmeasy: ['🟢', () => 'PharmEasy', n => `https://pharmeasy.in/search/all?name=${encodeURIComponent(n)}`],
        netmeds: ['🔵', () => 'Netmeds', n => `https://www.netmeds.com/catalogsearch/result/${encodeURIComponent(n)}/all`],
        apollo: ['🔷', () => 'Apollo 24|7', n => `https://www.apollo247.com/search-medicines/${encodeURIComponent(n)}`]
    };
    const DAYS = [15, 30, 60, 90];
    const on = () => !!STORES[get('neutrixRefill')];
    const prof = () => { try { return JSON.parse(localStorage.getItem('neutrix_hospital_profile') || '{}') || {}; } catch (e) { return {}; } };
    const clean = n => String(n || '').replace(/^\s*(tablets?|tab|capsules?|cap|syrup|syp|syr|inj)\b\.?\s*/i, '').trim();
    const itemName = m => { const b = clean(m.name), num = String(m.strength || '').match(/\d+(\.\d+)?/); return b + (m.strength && !(num && b.includes(num[0])) ? ' ' + m.strength : ''); };
    const rupee = v => v == null ? '' : '₹' + (v >= 100 ? Math.round(v).toLocaleString('en-IN') : (Math.round(v * 100) / 100).toLocaleString('en-IN'));
    const fmtDay = k => { try { return new Date(k + 'T12:00:00').toLocaleDateString(window.neutrixLang === 'Malayalam' ? 'ml-IN' : 'en-IN', { day: 'numeric', month: 'short' }); } catch (e) { return k; } };
    const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? L('just now', 'ഇപ്പോൾ') : m < 60 ? L(`${m} min ago`, `${m} മിനിറ്റ് മുമ്പ്`) : m < 1440 ? L(`${Math.round(m / 60)} h ago`, `${Math.round(m / 60)} മണിക്കൂർ മുമ്പ്`) : new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }); };

    let cart = {};          // key → days of supply
    let step = 'shop';      // shop | checkout | placed
    let lastOrder = null;
    let quoting = false;
    const orders = () => (window.storeGet && storeGet('neutrixOrders')) || [];
    const saveOrders = l => storeSet('neutrixOrders', l.slice(0, 40));
    const prices = () => (window.storeGet && storeGet('neutrixRefillPrices')) || {};
    const delivery = () => getJ('neutrixDelivery') || {};

    // ---------- prices: your bill first, else a typical MRP ----------
    async function quote(meds, force) {
        const have = prices();
        const fresh = meds.every(m => have[m.key] && Date.now() - (have[m.key].at || 0) < 7 * 86400000);
        if ((fresh && !force) || quoting || !meds.length) return;
        quoting = true; render();
        try {
            const res = await fetch(`${window.API_BASE || ''}/api/refill-quote`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ medicines: meds.map(m => ({ name: m.name, strength: m.strength })), bill_text: (record && record.billText) || '' }) });
            const data = res.ok ? await res.json() : null;
            if (data && Array.isArray(data.items)) {
                const out = { ...have };
                data.items.forEach((it, i) => { if (meds[i]) out[meds[i].key] = { ...it, at: Date.now() }; });
                storeSet('neutrixRefillPrices', out);
            }
        } catch (e) {}
        quoting = false; render();
    }
    function line(m) {
        const days = cart[m.key] || 30;
        const per = m.perDay || 1;
        const need = Math.ceil(per * days);
        const qty = Math.ceil(need / 10) * 10;          // whole strips of 10
        const p = prices()[m.key] || {};
        return { qty, strips: qty / 10, unit: p.unit_price, src: p.source, generic: p.generic_price, total: p.unit_price != null ? p.unit_price * qty : null };
    }

    // ---------- look ----------
    const css = `
    .rf-main { grid-template-columns: 1fr !important; max-width: 1100px; margin: 0 auto; }
    .rf-card { padding: clamp(16px, 3vw, 30px) !important; }
    .rf-hero { position: relative; overflow: hidden; display: flex; align-items: center; gap: 18px; flex-wrap: wrap; padding: 22px; border-radius: 24px; margin-bottom: 18px; color: #fff;
        background: radial-gradient(120% 140% at 0% 0%, #14b8a6 0%, #0f766e 45%, #312e81 100%); box-shadow: 0 18px 40px rgba(15, 118, 110, .28); }
    .rf-hero::after { content: '💊'; position: absolute; right: -10px; bottom: -26px; font-size: 130px; opacity: .14; transform: rotate(-18deg); }
    .rf-hero h1 { margin: 0; font: 800 clamp(24px, 3.4vw, 32px)/1.15 Inter, system-ui, sans-serif; color: #fff; }
    .rf-hero p { margin: 6px 0 0; opacity: .9; font-size: 14.5px; line-height: 1.5; max-width: 560px; }
    .rf-hero .grow { flex: 1 1 260px; position: relative; z-index: 1; }
    .rf-sw { position: relative; z-index: 1; display: inline-flex; align-items: center; gap: 10px; min-height: 46px; padding: 0 16px 0 8px; border-radius: 99px; border: 0; cursor: pointer;
        background: rgba(255, 255, 255, .16); color: #fff; font: 800 14px Inter, system-ui, sans-serif; backdrop-filter: blur(6px); }
    .rf-sw i { width: 46px; height: 28px; border-radius: 99px; background: rgba(255, 255, 255, .3); position: relative; transition: .25s; }
    .rf-sw i::after { content: ''; position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%; background: #fff; transition: .25s; box-shadow: 0 2px 6px rgba(0, 0, 0, .25); }
    .rf-sw[aria-checked="true"] i { background: #fbbf24; } .rf-sw[aria-checked="true"] i::after { left: 21px; }
    .rf-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin-bottom: 18px; }
    .rf-stat { padding: 14px 16px; border-radius: 18px; background: rgba(127, 127, 127, .07); border: 1px solid var(--border-color, rgba(127,127,127,.2)); }
    .rf-stat b { display: block; font: 800 24px Inter, system-ui, sans-serif; color: var(--text-primary); }
    .rf-stat span { font-size: 13px; color: var(--text-secondary); }
    .rf-stat.low b { color: #dc2626; } [data-theme="dark"] .rf-stat.low b { color: #f87171; }
    .rf-h { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin: 22px 0 10px; }
    .rf-h h2 { margin: 0; font: 800 19px Inter, system-ui, sans-serif; color: var(--text-primary); }
    .rf-h small { color: var(--text-secondary); font-size: 13px; }
    .rf-meds { display: grid; gap: 12px; }
    .rf-med { display: grid; grid-template-columns: auto 1fr; gap: 14px; padding: 16px; border-radius: 20px; border: 1.5px solid var(--border-color, rgba(127,127,127,.22)); background: var(--card-bg, transparent); transition: border-color .2s, box-shadow .2s; }
    .rf-med.sel { border-color: #14b8a6; box-shadow: 0 10px 26px rgba(20, 184, 166, .14); }
    .rf-med.low:not(.sel) { border-color: rgba(220, 38, 38, .45); }
    .rf-chk { width: 30px; height: 30px; border-radius: 10px; border: 2px solid rgba(127, 127, 127, .45); background: transparent; cursor: pointer; display: grid; place-items: center; color: #fff; font-weight: 900; margin-top: 2px; }
    .rf-med.sel .rf-chk { background: #14b8a6; border-color: #14b8a6; }
    .rf-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
    .rf-name { font: 800 16.5px/1.3 Inter, system-ui, sans-serif; color: var(--text-primary); }
    .rf-name small { font-weight: 600; color: var(--text-secondary); font-size: 13px; margin-left: 6px; }
    .rf-tag { padding: 4px 10px; border-radius: 99px; font: 800 11.5px Inter, sans-serif; white-space: nowrap; }
    .rf-tag.low { background: rgba(220, 38, 38, .12); color: #dc2626; } .rf-tag.ok { background: rgba(20, 184, 166, .12); color: #0f766e; } .rf-tag.unk { background: rgba(245, 158, 11, .14); color: #b45309; }
    [data-theme="dark"] .rf-tag.low { color: #fca5a5; } [data-theme="dark"] .rf-tag.ok { color: #5eead4; } [data-theme="dark"] .rf-tag.unk { color: #fcd34d; }
    .rf-gauge { height: 10px; border-radius: 99px; background: rgba(127, 127, 127, .16); margin: 10px 0 6px; overflow: hidden; }
    .rf-gauge b { display: block; height: 100%; border-radius: 99px; background: linear-gradient(90deg, #14b8a6, #22c55e); transition: width .6s cubic-bezier(.2, .9, .3, 1); }
    .rf-med.low .rf-gauge b { background: linear-gradient(90deg, #ef4444, #f59e0b); }
    .rf-sub { font-size: 13.5px; color: var(--text-secondary); line-height: 1.45; }
    .rf-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; margin-top: 12px; }
    .rf-count { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; color: var(--text-secondary); font-weight: 600; }
    .rf-count input { width: 84px; min-height: 38px; padding: 0 10px; border-radius: 10px; border: 1.5px solid var(--border-color, rgba(127,127,127,.3)); background: transparent; color: var(--text-primary); font: 700 15px Inter, sans-serif; }
    .rf-days { display: inline-flex; gap: 6px; flex-wrap: wrap; }
    .rf-days button, .rf-opt { min-height: 38px; padding: 0 12px; border-radius: 10px; border: 1.5px solid var(--border-color, rgba(127,127,127,.3)); background: transparent; color: var(--text-primary); font: 700 13px Inter, sans-serif; cursor: pointer; }
    .rf-days button.on, .rf-opt.on { border-color: #14b8a6; background: rgba(20, 184, 166, .12); color: #0f766e; }
    [data-theme="dark"] .rf-days button.on, [data-theme="dark"] .rf-opt.on { color: #5eead4; }
    .rf-price { font-size: 13.5px; color: var(--text-primary); font-weight: 700; }
    .rf-price em { font-style: normal; font-weight: 600; color: var(--text-secondary); }
    .rf-gen { display: inline-block; margin-top: 6px; padding: 4px 10px; border-radius: 8px; background: rgba(34, 197, 94, .1); color: #15803d; font-size: 12.5px; font-weight: 700; }
    [data-theme="dark"] .rf-gen { color: #86efac; }
    .rf-bar { position: sticky; bottom: calc(12px + env(safe-area-inset-bottom, 0px)); z-index: 30; display: flex; align-items: center; gap: 12px; margin-top: 18px; padding: 12px 12px 12px 18px; border-radius: 20px;
        background: #0f172a; color: #fff; box-shadow: 0 18px 40px rgba(0, 0, 0, .3); }
    html.nx-app-ui .rf-bar { bottom: calc(92px + env(safe-area-inset-bottom, 0px)); }
    .rf-bar .t { flex: 1; min-width: 0; } .rf-bar .t b { display: block; font: 800 16px Inter, sans-serif; } .rf-bar .t span { font-size: 12.5px; opacity: .75; }
    .rf-go { min-height: 48px; padding: 0 20px; border-radius: 14px; border: 0; cursor: pointer; font: 800 15px Inter, system-ui, sans-serif; color: #fff; background: linear-gradient(135deg, #14b8a6, #6366f1); box-shadow: 0 10px 22px rgba(99, 102, 241, .35); }
    .rf-go:disabled { opacity: .45; cursor: not-allowed; box-shadow: none; }
    .rf-go.alt { background: transparent; color: var(--text-primary); border: 1.5px solid var(--border-color, rgba(127,127,127,.35)); box-shadow: none; }
    .rf-sec { padding: 16px; border-radius: 20px; border: 1px solid var(--border-color, rgba(127,127,127,.22)); margin-bottom: 12px; }
    .rf-sec h3 { margin: 0 0 10px; font: 800 15.5px Inter, system-ui, sans-serif; color: var(--text-primary); }
    .rf-opts { display: flex; flex-wrap: wrap; gap: 8px; }
    .rf-opt { min-height: 46px; padding: 0 14px; font-size: 14px; }
    .rf-f { display: grid; gap: 10px; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); }
    .rf-f label { display: grid; gap: 5px; font-size: 13px; font-weight: 700; color: var(--text-secondary); }
    .rf-f input, .rf-f textarea { min-height: 44px; padding: 10px 12px; border-radius: 12px; border: 1.5px solid var(--border-color, rgba(127,127,127,.3)); background: transparent; color: var(--text-primary); font: 600 15px Inter, sans-serif; }
    .rf-f .wide { grid-column: 1 / -1; }
    .rf-sum { display: grid; gap: 6px; font-size: 14px; }
    .rf-sum div { display: flex; justify-content: space-between; gap: 10px; color: var(--text-primary); }
    .rf-sum .tot { border-top: 1px dashed rgba(127, 127, 127, .4); padding-top: 8px; margin-top: 4px; font-weight: 800; font-size: 16px; }
    .rf-note { padding: 12px 14px; border-radius: 14px; background: rgba(245, 158, 11, .1); color: var(--text-primary); font-size: 13.5px; line-height: 1.5; border: 1px solid rgba(245, 158, 11, .3); }
    .rf-off { display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); margin: 4px 0 18px; }
    .rf-off div { padding: 18px; border-radius: 20px; background: rgba(127, 127, 127, .06); border: 1px solid var(--border-color, rgba(127,127,127,.2)); }
    .rf-off b { display: block; font-size: 30px; margin-bottom: 6px; } .rf-off h3 { margin: 0 0 4px; font: 800 16px Inter, sans-serif; color: var(--text-primary); } .rf-off p { margin: 0; font-size: 13.5px; color: var(--text-secondary); line-height: 1.5; }
    .rf-order { padding: 16px; border-radius: 20px; border: 1.5px solid var(--border-color, rgba(127,127,127,.22)); margin-bottom: 12px; }
    .rf-order .hd { display: flex; justify-content: space-between; gap: 10px; flex-wrap: wrap; align-items: baseline; }
    .rf-order .hd b { font: 800 15.5px Inter, sans-serif; color: var(--text-primary); }
    .rf-track { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; margin: 14px 0 10px; }
    .rf-track span { position: relative; text-align: center; font-size: 11.5px; font-weight: 700; color: var(--text-secondary); padding-top: 26px; }
    .rf-track span::before { content: ''; position: absolute; top: 8px; left: 0; right: 0; height: 4px; border-radius: 99px; background: rgba(127, 127, 127, .2); }
    .rf-track span::after { content: attr(data-i); position: absolute; top: 0; left: 50%; transform: translateX(-50%); width: 20px; height: 20px; border-radius: 50%; background: rgba(127, 127, 127, .3); color: #fff; font-size: 11px; line-height: 20px; }
    .rf-track span.done { color: #0f766e; } [data-theme="dark"] .rf-track span.done { color: #5eead4; }
    .rf-track span.done::before { background: #14b8a6; } .rf-track span.done::after { content: '✓'; background: #14b8a6; }
    .rf-track span.now::after { box-shadow: 0 0 0 5px rgba(20, 184, 166, .25); animation: rfPulse 1.6s ease-in-out infinite; }
    @keyframes rfPulse { 50% { box-shadow: 0 0 0 9px rgba(20, 184, 166, .08); } }
    .rf-acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    .rf-acts button, .rf-acts a { display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 14px; border-radius: 12px; border: 1.5px solid var(--border-color, rgba(127,127,127,.3)); background: transparent; color: var(--text-primary); font: 700 13.5px Inter, sans-serif; cursor: pointer; text-decoration: none; }
    .rf-acts .pri { border: 0; color: #fff; background: linear-gradient(135deg, #14b8a6, #0f766e); }
    .rf-acts .red { color: #dc2626; border-color: rgba(220, 38, 38, .35); }
    .rf-done { text-align: center; padding: 26px 16px; }
    .rf-done .big { width: 86px; height: 86px; margin: 0 auto 12px; border-radius: 28px; display: grid; place-items: center; font-size: 44px; background: rgba(20, 184, 166, .14); animation: rfPop .5s cubic-bezier(.2, .9, .3, 1.4) both; }
    @keyframes rfPop { from { transform: scale(.4); opacity: 0; } }
    .rf-done h2 { margin: 0 0 6px; font: 800 22px Inter, sans-serif; color: var(--text-primary); }
    .rf-skel { height: 12px; width: 120px; border-radius: 99px; background: linear-gradient(90deg, rgba(127,127,127,.12), rgba(127,127,127,.28), rgba(127,127,127,.12)); background-size: 200% 100%; animation: rfSk 1.2s linear infinite; display: inline-block; vertical-align: middle; }
    @keyframes rfSk { to { background-position: -200% 0; } }
    html.nx-elder .rf-days button, html.nx-elder .rf-opt, html.nx-elder .rf-acts button { min-height: 52px; font-size: 16px; }`;
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

    // ---------- the page ----------
    function hero() {
        return `<div class="rf-hero"><div class="grow"><h1>🛒 ${esc(L('Refills', 'റീഫിൽ'))}</h1>
            <p>${esc(L('Never run out. See how long each medicine lasts, pick what to re-order, and send the order to your pharmacy from here.', 'മരുന്ന് തീരാതിരിക്കാൻ. ഓരോ മരുന്നും എത്ര ദിവസം, എന്ത് ഓർഡർ ചെയ്യണം, ഇവിടെ നിന്ന് ഫാർമസിയിലേക്ക്.'))}</p></div>
            <button type="button" class="rf-sw" role="switch" aria-checked="${on()}" data-rf="toggle"><i></i>${esc(on() ? L('On', 'ഓൺ') : L('Off', 'ഓഫ്'))}</button></div>`;
    }
    function offView() {
        return hero() + `<div class="rf-off">
            <div><b>⏳</b><h3>${esc(L('Know before you run out', 'തീരുന്നതിന് മുമ്പ് അറിയാം'))}</h3><p>${esc(L('Count your tablets once. Neutrix counts down with every day and warns you 5 days before.', 'ഒരിക്കൽ എണ്ണുക. ഓരോ ദിവസവും കുറച്ച് 5 ദിവസം മുമ്പ് മുന്നറിയിപ്പ്.'))}</p></div>
            <div><b>🧾</b><h3>${esc(L('Prices from your own bill', 'നിങ്ങളുടെ ബില്ലിൽ നിന്നുള്ള വില'))}</h3><p>${esc(L('See the cost before you order, and whether a cheaper generic exists.', 'ഓർഡറിന് മുമ്പ് വില, വില കുറഞ്ഞ ജനറിക് ഉണ്ടോ എന്നും.'))}</p></div>
            <div><b>🚚</b><h3>${esc(L('Order in a minute', 'ഒരു മിനിറ്റിൽ ഓർഡർ'))}</h3><p>${esc(L('Home delivery or pick-up, from your own pharmacy or 1mg, PharmEasy, Netmeds, Apollo. Track it here.', 'ഹോം ഡെലിവറി അല്ലെങ്കിൽ പിക്കപ്പ്. ഇവിടെ ട്രാക്ക് ചെയ്യാം.'))}</p></div></div>
            <button type="button" class="rf-go" data-rf="toggle">✨ ${esc(L('Turn on Refills', 'റീഫിൽ ഓണാക്കുക'))}</button>
            <p class="rf-sub" style="margin-top:10px">${esc(L('Optional. You can turn it off any time; nothing is ordered without you.', 'ഓപ്ഷണൽ. എപ്പോൾ വേണമെങ്കിലും ഓഫാക്കാം.'))}</p>`;
    }
    function medCard(m) {
        const sel = cart[m.key] != null;
        const l = line(m);
        const pct = m.count == null ? 0 : Math.max(4, Math.min(100, (m.daysLeft / 30) * 100));
        const tag = m.count == null ? `<span class="rf-tag unk">${esc(L('Not counted', 'എണ്ണിയിട്ടില്ല'))}</span>`
            : m.low ? `<span class="rf-tag low">${esc(m.daysLeft <= 0 ? L('Run out', 'തീർന്നു') : L(`${m.daysLeft} days left`, `${m.daysLeft} ദിവസം ബാക്കി`))}</span>`
            : `<span class="rf-tag ok">${esc(L(`${m.daysLeft} days left`, `${m.daysLeft} ദിവസം ബാക്കി`))}</span>`;
        const sub = m.count == null ? L('Type how many tablets you have now to see when they run out.', 'ഇപ്പോൾ എത്ര ഗുളിക ഉണ്ടെന്ന് നൽകുക.')
            : L(`About ${m.left} left · ${m.perDay} a day · runs out ${fmtDay(m.runsOut)}`, `ഏകദേശം ${m.left} ബാക്കി · ദിവസം ${m.perDay} · ${fmtDay(m.runsOut)} തീരും`);
        const price = quoting && l.unit == null ? `<span class="rf-skel"></span>`
            : l.unit != null ? `<span class="rf-price">${l.src === 'bill' ? '' : '≈ '}${rupee(l.total)} <em>· ${rupee(l.unit)}/${esc(L('tablet', 'ഗുളിക'))} ${esc(l.src === 'bill' ? L('from your bill', 'നിങ്ങളുടെ ബില്ലിൽ നിന്ന്') : L('(typical price)', '(സാധാരണ വില)'))}</em></span>`
            : `<span class="rf-price"><em>${esc(L('Price confirmed by the pharmacy', 'വില ഫാർമസി പറയും'))}</em></span>`;
        const gen = l.generic != null && l.unit != null && l.generic < l.unit * 0.8
            ? `<div class="rf-gen">💡 ${esc(L(`Generic ≈ ${rupee(l.generic * l.qty)} (save about ${rupee((l.unit - l.generic) * l.qty)}). Ask your doctor or pharmacist first.`, `ജനറിക് ≈ ${rupee(l.generic * l.qty)}. ആദ്യം ഡോക്ടറോട് ചോദിക്കുക.`))}</div>` : '';
        return `<div class="rf-med${sel ? ' sel' : ''}${m.low ? ' low' : ''}">
            <button type="button" class="rf-chk" data-rf="pick" data-k="${esc(m.key)}" aria-pressed="${sel}" aria-label="${esc(L('Add to order', 'ഓർഡറിൽ ചേർക്കുക'))}">${sel ? '✓' : ''}</button>
            <div><div class="rf-top"><div class="rf-name" translate="no">${esc(clean(m.name))}<small>${esc(m.strength || '')}</small></div>${tag}</div>
                <div class="rf-gauge" aria-hidden="true"><b style="width:${pct}%"></b></div>
                <div class="rf-sub">${esc(sub)}</div>
                <div class="rf-row"><label class="rf-count">${esc(L('Tablets I have', 'കൈയിലുള്ളത്'))} <input type="number" min="0" inputmode="numeric" data-rf="count" data-k="${esc(m.key)}" value="${m.count == null ? '' : Math.round(m.left)}" placeholder="0"></label></div>
                ${sel ? `<div class="rf-row"><span class="rf-sub" style="font-weight:700">${esc(L('Order for', 'എത്ര ദിവസത്തേക്ക്'))}</span><div class="rf-days">${DAYS.map(d => `<button type="button" class="${(cart[m.key] || 30) === d ? 'on' : ''}" data-rf="days" data-k="${esc(m.key)}" data-d="${d}">${d} ${esc(L('days', 'ദിവസം'))}</button>`).join('')}</div></div>
                    <div class="rf-row"><span class="rf-sub">${esc(L(`${l.qty} tablets (${l.strips} strips)`, `${l.qty} ഗുളിക (${l.strips} സ്ട്രിപ്പ്)`))}</span>${price}</div>${gen}` : ''}
            </div></div>`;
    }
    function shopView() {
        const meds = C.refills();
        if (!meds.length) return hero() + `<div class="rf-note">📄 ${esc(L('No medicines yet. Upload your discharge summary and your medicines will appear here.', 'ഇതുവരെ മരുന്നുകളില്ല. ഡിസ്ചാർജ് സംഗ്രഹം അപ്‌ലോഡ് ചെയ്യുക.'))} <a href="summary.html">${esc(L('Upload', 'അപ്‌ലോഡ്'))} →</a></div>`;
        quote(meds);
        const low = meds.filter(m => m.low), counted = meds.filter(m => m.count != null);
        const soonest = counted.slice().sort((a, b) => a.daysLeft - b.daysLeft)[0];
        const picked = meds.filter(m => cart[m.key] != null);
        const tot = picked.reduce((s, m) => { const l = line(m); return l.total == null ? s : s + l.total; }, 0);
        const unknown = picked.some(m => line(m).total == null);
        const live = orders().filter(o => o.status !== 'delivered' && o.status !== 'cancelled');
        return hero() + `
            <div class="rf-stats">
                <div class="rf-stat"><b>${meds.length}</b><span>${esc(L('medicines in your plan', 'പ്ലാനിലെ മരുന്നുകൾ'))}</span></div>
                <div class="rf-stat${low.length ? ' low' : ''}"><b>${low.length}</b><span>${esc(L('running low (5 days or less)', 'തീരാറായവ (5 ദിവസം)'))}</span></div>
                <div class="rf-stat"><b>${soonest ? esc(fmtDay(soonest.runsOut)) : '—'}</b><span>${esc(soonest ? L(`next to run out: ${clean(soonest.name)}`, `ആദ്യം തീരുന്നത്: ${clean(soonest.name)}`) : L('count your tablets to see', 'കാണാൻ ഗുളിക എണ്ണുക'))}</span></div>
            </div>
            ${live.length ? ordersHtml(live, true) : ''}
            <div class="rf-h"><h2>💊 ${esc(L('Your medicines', 'നിങ്ങളുടെ മരുന്നുകൾ'))}</h2><small>${esc(L('Tick the ones to re-order', 'വീണ്ടും വേണ്ടവ ടിക്ക് ചെയ്യുക'))}</small></div>
            <div class="rf-meds">${meds.map(medCard).join('')}</div>
            <div class="rf-bar"><div class="t"><b>${picked.length ? esc(L(`${picked.length} ${picked.length === 1 ? 'medicine' : 'medicines'} · ${tot ? (unknown ? '≈ ' : '≈ ') + rupee(tot) + (unknown ? ' +' : '') : L('price at pharmacy', 'വില ഫാർമസിയിൽ')}`, `${picked.length} മരുന്ന് · ${tot ? '≈ ' + rupee(tot) : 'വില ഫാർമസിയിൽ'}`)) : esc(L('Nothing picked yet', 'ഒന്നും തിരഞ്ഞെടുത്തിട്ടില്ല'))}</b>
                <span>${esc(picked.length ? L('Pay the pharmacy when you get it', 'ലഭിക്കുമ്പോൾ ഫാർമസിക്ക് പണം നൽകുക') : L('Tick a medicine above to start an order', 'ഓർഡറിന് മുകളിൽ ഒരു മരുന്ന് ടിക്ക് ചെയ്യുക'))}</span></div>
                <button type="button" class="rf-go" data-rf="checkout"${picked.length ? '' : ' disabled'}>${esc(L('Checkout →', 'തുടരുക →'))}</button></div>
            ${ordersHtml(orders().filter(o => o.status === 'delivered' || o.status === 'cancelled').slice(0, 6), false)}`;
    }
    function checkoutView() {
        const meds = C.refills().filter(m => cart[m.key] != null);
        const d = delivery(), p = prof();
        const mode = d.mode || 'delivery', pay = d.pay || 'cod', to = STORES[get('neutrixRefill')] ? get('neutrixRefill') : 'local';
        let tot = 0, unknown = false;
        const rows = meds.map(m => { const l = line(m); if (l.total == null) unknown = true; else tot += l.total; return `<div><span translate="no">${esc(itemName(m))} × ${l.qty}</span><span>${l.total == null ? '—' : (l.src === 'bill' ? '' : '≈ ') + rupee(l.total)}</span></div>`; }).join('');
        const opt = (group, val, cur, label) => `<button type="button" class="rf-opt${cur === val ? ' on' : ''}" data-rf="opt" data-g="${group}" data-v="${val}" aria-pressed="${cur === val}">${label}</button>`;
        return `<button type="button" class="rf-go alt" data-rf="back" style="margin-bottom:14px">← ${esc(L('Back to medicines', 'മരുന്നുകളിലേക്ക്'))}</button>
            <div class="rf-h" style="margin-top:0"><h2>🧾 ${esc(L('Checkout', 'ഓർഡർ പൂർത്തിയാക്കുക'))}</h2><small>${esc(L('Step 2 of 2', 'ഘട്ടം 2/2'))}</small></div>
            <div class="rf-sec"><h3>📦 ${esc(L('How do you want it?', 'എങ്ങനെ വേണം?'))}</h3><div class="rf-opts">${opt('mode', 'delivery', mode, '🚚 ' + esc(L('Home delivery', 'ഹോം ഡെലിവറി')))}${opt('mode', 'pickup', mode, '🏪 ' + esc(L('I\'ll pick it up', 'ഞാൻ വാങ്ങിക്കാം')))}</div></div>
            <div class="rf-sec"><h3>🏥 ${esc(L('Which pharmacy?', 'ഏത് ഫാർമസി?'))}</h3><div class="rf-opts">${Object.keys(STORES).map(k => opt('to', k, to, STORES[k][0] + ' ' + esc(STORES[k][1]()))).join('')}</div>
                ${to === 'local' ? `<div class="rf-f" style="margin-top:12px"><label>${esc(L('Pharmacy WhatsApp number', 'ഫാർമസി വാട്സ്ആപ്പ് നമ്പർ'))}<input type="tel" inputmode="tel" data-rf="ph" value="${esc(get('neutrixRefillPhone') || '')}" placeholder="98XXXXXXXX"></label></div>`
                : `<p class="rf-sub" style="margin-top:10px">${esc(L(`We'll open each medicine on ${STORES[to][1]()} so you can add it to your cart there.`, `ഓരോ മരുന്നും ${STORES[to][1]()}-ൽ തുറക്കും.`))}</p>`}</div>
            ${to === 'local' ? `<div class="rf-sec"><h3>${mode === 'delivery' ? '🏠 ' + esc(L('Deliver to', 'എത്തിക്കേണ്ട വിലാസം')) : '🙋 ' + esc(L('Your details', 'നിങ്ങളുടെ വിവരങ്ങൾ'))}</h3><div class="rf-f">
                <label>${esc(L('Name', 'പേര്'))}<input data-rf="f" data-n="name" value="${esc(d.name || p.patientName || '')}" autocomplete="name"></label>
                <label>${esc(L('Phone', 'ഫോൺ'))}<input type="tel" inputmode="tel" data-rf="f" data-n="phone" value="${esc(d.phone || '')}" autocomplete="tel"></label>
                ${mode === 'delivery' ? `<label class="wide">${esc(L('Address', 'വിലാസം'))}<textarea rows="2" data-rf="f" data-n="address" autocomplete="street-address">${esc(d.address || '')}</textarea></label>
                <label>${esc(L('PIN code', 'പിൻ കോഡ്'))}<input inputmode="numeric" data-rf="f" data-n="pin" value="${esc(d.pin || '')}" autocomplete="postal-code" maxlength="6"></label>` : ''}</div></div>
            <div class="rf-sec"><h3>💳 ${esc(L('Payment', 'പണമടയ്ക്കൽ'))}</h3><div class="rf-opts">${mode === 'delivery'
                ? opt('pay', 'cod', pay, '💵 ' + esc(L('Cash on delivery', 'ക്യാഷ് ഓൺ ഡെലിവറി'))) + opt('pay', 'upi', pay, '📱 ' + esc(L('UPI on delivery', 'ഡെലിവറിയിൽ UPI')))
                : opt('pay', 'shop', 'shop', '🏪 ' + esc(L('Pay at the shop', 'കടയിൽ പണം നൽകുക')))}</div></div>` : ''}
            <div class="rf-sec"><h3>🧺 ${esc(L('Your order', 'നിങ്ങളുടെ ഓർഡർ'))}</h3><div class="rf-sum">${rows}
                <div class="tot"><span>${esc(L('Estimated total', 'ഏകദേശ തുക'))}</span><span>${tot ? (unknown ? '≈ ' + rupee(tot) + ' +' : '≈ ' + rupee(tot)) : '—'}</span></div></div></div>
            <div class="rf-note">📄 ${esc(L('Prescription medicines need a prescription: keep your discharge summary ready to show or send. The pharmacy confirms the final price and you pay them, not Neutrix.', 'കുറിപ്പടി മരുന്നുകൾക്ക് കുറിപ്പടി വേണം: ഡിസ്ചാർജ് സംഗ്രഹം തയ്യാറാക്കി വയ്ക്കുക. അന്തിമ വില ഫാർമസി പറയും, പണം അവർക്കാണ്.'))}</div>
            <div class="rf-bar"><div class="t"><b>${esc(L('Ready to order', 'ഓർഡറിന് തയ്യാർ'))}</b><span>${esc(to === 'local' ? L('Sends the order to your pharmacy on WhatsApp', 'വാട്സ്ആപ്പിൽ ഫാർമസിക്ക് അയയ്ക്കും') : L(`Opens ${STORES[to][1]()} for each medicine`, `${STORES[to][1]()} തുറക്കും`))}</span></div>
                <button type="button" class="rf-go" data-rf="place">✅ ${esc(L('Place order', 'ഓർഡർ ചെയ്യുക'))}</button></div>`;
    }
    const STAT = ['placed', 'confirmed', 'onway', 'delivered'];
    const statName = s => ({ placed: L('Sent', 'അയച്ചു'), confirmed: L('Confirmed', 'ഉറപ്പിച്ചു'), onway: L('On the way', 'വഴിയിൽ'), delivered: L('Received', 'ലഭിച്ചു'), cancelled: L('Cancelled', 'റദ്ദാക്കി') }[s] || s);
    function ordersHtml(list, live) {
        if (!list.length) return '';
        return `<div class="rf-h"><h2>${live ? '🚚 ' + esc(L('Orders on the way', 'വരുന്ന ഓർഡറുകൾ')) : '🗂️ ' + esc(L('Past orders', 'പഴയ ഓർഡറുകൾ'))}</h2></div>` + list.map(o => {
            const idx = STAT.indexOf(o.status);
            const store = STORES[o.to] ? STORES[o.to][1]() : '';
            return `<div class="rf-order"><div class="hd"><b>${esc(o.items.map(i => clean(i.name)).join(', '))}</b><span class="rf-sub">${esc(store)} · ${esc(ago(o.at))}${o.total ? ' · ≈ ' + rupee(o.total) : ''}</span></div>
                ${o.status === 'cancelled' ? `<p class="rf-sub" style="margin:8px 0 0">❌ ${esc(statName('cancelled'))}</p>` : `<div class="rf-track">${STAT.map((s, i) => `<span data-i="${i + 1}" class="${i < idx || (i === idx && s === 'delivered') ? 'done' : i === idx ? 'done now' : ''}">${esc(statName(s))}</span>`).join('')}</div>`}
                <div class="rf-acts">${live ? `${idx < 3 ? `<button type="button" class="pri" data-rf="adv" data-o="${o.id}">${esc(idx === 0 ? L('✓ Pharmacy confirmed', '✓ ഫാർമസി ഉറപ്പിച്ചു') : idx === 1 ? L('🚚 It\'s on the way', '🚚 വഴിയിലാണ്') : L('📦 I got it', '📦 കിട്ടി'))}</button>` : ''}
                    ${o.to === 'local' ? `<button type="button" data-rf="resend" data-o="${o.id}">💬 ${esc(L('Message pharmacy', 'ഫാർമസിക്ക് സന്ദേശം'))}</button>` : ''}
                    <button type="button" class="red" data-rf="cancel" data-o="${o.id}">${esc(L('Cancel', 'റദ്ദാക്കുക'))}</button>`
                    : `<button type="button" data-rf="again" data-o="${o.id}">🔁 ${esc(L('Order again', 'വീണ്ടും ഓർഡർ'))}</button>`}</div></div>`;
        }).join('');
    }
    function placedView() {
        const o = lastOrder;
        const online = o && o.to !== 'local';
        return `<div class="rf-done"><div class="big">${online ? '🛍️' : '✅'}</div><h2>${esc(online ? L('Add them to your cart', 'കാർട്ടിൽ ചേർക്കുക') : L('Order sent to your pharmacy', 'ഓർഡർ ഫാർമസിക്ക് അയച്ചു'))}</h2>
            <p class="rf-sub">${esc(online ? L(`Open each medicine on ${STORES[o.to][1]()}, add it to the cart and pay there. Your order is saved here so you can track it.`, 'ഓരോന്നും തുറന്ന് കാർട്ടിൽ ചേർക്കുക.') : L('WhatsApp opened with your order. Press send there. When the pharmacy replies, mark it confirmed below.', 'ഓർഡറോടെ വാട്സ്ആപ്പ് തുറന്നു. അവിടെ അയയ്ക്കുക.'))}</p>
            ${online ? `<div class="rf-acts" style="justify-content:center;margin-top:14px">${o.items.map(i => `<a href="${esc(STORES[o.to][2](i.q))}" target="_blank" rel="noopener" translate="no">🔎 ${esc(i.q)}</a>`).join('')}</div>`
                : `<div class="rf-acts" style="justify-content:center;margin-top:14px"><button type="button" class="pri" data-rf="resend" data-o="${o.id}">💬 ${esc(L('Open WhatsApp again', 'വാട്സ്ആപ്പ് വീണ്ടും തുറക്കുക'))}</button></div>`}
            <div class="rf-acts" style="justify-content:center;margin-top:10px"><button type="button" data-rf="back">${esc(L('Done', 'കഴിഞ്ഞു'))}</button></div></div>`;
    }
    function render() {
        app.innerHTML = !on() ? offView() : step === 'checkout' ? checkoutView() : step === 'placed' && lastOrder ? placedView() : shopView();
    }

    // ---------- order message ----------
    function message(o) {
        const lines = o.items.map((i, n) => `${n + 1}. ${i.q} × ${i.qty}`).join('\n');
        const who = o.name || prof().patientName || '';
        const head = L(`Hello, this is a medicine order from Neutrix${who ? ' for ' + who : ''}:`, `നമസ്കാരം, Neutrix-ൽ നിന്നുള്ള മരുന്ന് ഓർഡർ${who ? ' (' + who + ')' : ''}:`);
        const how = o.mode === 'delivery'
            ? L(`Please deliver to: ${o.address || ''}${o.pin ? ', ' + o.pin : ''}`, `എത്തിക്കേണ്ടത്: ${o.address || ''} ${o.pin || ''}`)
            : L('I will pick it up from the shop.', 'ഞാൻ കടയിൽ വന്ന് വാങ്ങാം.');
        const pay = { cod: L('Cash on delivery', 'ക്യാഷ് ഓൺ ഡെലിവറി'), upi: L('UPI on delivery', 'ഡെലിവറിയിൽ UPI'), shop: L('Pay at the shop', 'കടയിൽ') }[o.pay] || '';
        return `${head}\n${lines}\n\n${how}\n${L('Payment', 'പണം')}: ${pay}${o.phone ? '\n' + L('Phone', 'ഫോൺ') + ': ' + o.phone : ''}\n${L('I have the prescription. Please confirm the price and when it will be ready. Thank you!', 'കുറിപ്പടി കൈയിലുണ്ട്. വിലയും സമയവും അറിയിക്കുക. നന്ദി!')}`;
    }
    function waLink(o) {
        const ph = (get('neutrixRefillPhone') || '').replace(/[^\d+]/g, '').replace(/^\+/, '').replace(/^0/, '91').replace(/^(\d{10})$/, '91$1');
        return (ph ? 'https://wa.me/' + ph : 'https://wa.me/') + '?text=' + encodeURIComponent(message(o));
    }
    const say = (t, kind) => window.showToast ? showToast(t, kind) : (window.NxDialog ? NxDialog.alert({ text: t }) : null);

    // ---------- actions ----------
    app.addEventListener('click', async e => {
        const b = e.target.closest('[data-rf]');
        if (!b) return;
        const a = b.dataset.rf, k = b.dataset.k;
        if (a === 'toggle') {
            if (on()) {
                if (window.NxDialog && !await NxDialog.confirm({ icon: '🛒', title: L('Turn off Refills?', 'റീഫിൽ ഓഫാക്കണോ?'), text: L('Your counts and orders stay saved. You can turn it on again any time.', 'എണ്ണവും ഓർഡറുകളും സേവ് ആയി നിൽക്കും.'), ok: L('Turn off', 'ഓഫാക്കുക') })) return;
                set('neutrixRefill', '');
            } else set('neutrixRefill', get('neutrixRefillLast') || 'local');
            document.dispatchEvent(new CustomEvent('neutrix:safety'));
            render(); return;
        }
        if (a === 'pick') { if (cart[k] != null) delete cart[k]; else cart[k] = 30; render(); return; }
        if (a === 'days') { cart[k] = +b.dataset.d; render(); return; }
        if (a === 'checkout') { step = 'checkout'; render(); scrollTo({ top: 0, behavior: 'smooth' }); return; }
        if (a === 'back') { step = 'shop'; render(); return; }
        if (a === 'opt') {
            const d = delivery();
            if (b.dataset.g === 'to') { set('neutrixRefill', b.dataset.v); set('neutrixRefillLast', b.dataset.v); document.dispatchEvent(new CustomEvent('neutrix:safety')); }
            else { d[b.dataset.g] = b.dataset.v; if (b.dataset.g === 'mode') d.pay = b.dataset.v === 'pickup' ? 'shop' : (d.pay === 'shop' ? 'cod' : d.pay || 'cod'); set('neutrixDelivery', JSON.stringify(d)); }
            render(); return;
        }
        if (a === 'place') {
            const d = delivery(), to = STORES[get('neutrixRefill')] ? get('neutrixRefill') : 'local';
            const mode = d.mode || 'delivery';
            if (to === 'local') {
                if (!(get('neutrixRefillPhone') || '').replace(/\D/g, '')) { say(L('Add your pharmacy\'s WhatsApp number first.', 'ആദ്യം ഫാർമസിയുടെ വാട്സ്ആപ്പ് നമ്പർ നൽകുക.'), 'error'); app.querySelector('[data-rf="ph"]')?.focus(); return; }
                if (mode === 'delivery' && !(d.address || '').trim()) { say(L('Add the address to deliver to.', 'വിലാസം നൽകുക.'), 'error'); app.querySelector('[data-n="address"]')?.focus(); return; }
            }
            const meds = C.refills().filter(m => cart[m.key] != null);
            const items = meds.map(m => { const l = line(m); return { key: m.key, name: m.name, strength: m.strength, q: itemName(m), qty: l.qty, unit: l.unit, total: l.total }; });
            const total = items.reduce((s, i) => s + (i.total || 0), 0);
            const o = { id: 'o' + Date.now().toString(36), at: Date.now(), items, total: total || null, to, mode, pay: mode === 'pickup' ? 'shop' : (d.pay || 'cod'),
                name: d.name || prof().patientName || '', phone: d.phone || '', address: d.address || '', pin: d.pin || '', status: 'placed', log: [{ s: 'placed', at: Date.now() }] };
            saveOrders([o, ...orders()]);
            lastOrder = o; cart = {}; step = 'placed';
            if (to === 'local') window.open(waLink(o), '_blank', 'noopener');
            render(); scrollTo({ top: 0, behavior: 'smooth' }); return;
        }
        const list = orders(), o = list.find(x => x.id === b.dataset.o);
        if (!o) { if (a === 'resend' && lastOrder) window.open(waLink(lastOrder), '_blank', 'noopener'); return; }
        if (a === 'resend') { window.open(waLink(o), '_blank', 'noopener'); return; }
        if (a === 'cancel') {
            if (window.NxDialog && !await NxDialog.confirm({ danger: true, title: L('Cancel this order?', 'ഈ ഓർഡർ റദ്ദാക്കണോ?'), text: o.to === 'local' ? L('Also tell your pharmacy, so they don\'t prepare it.', 'ഫാർമസിയെയും അറിയിക്കുക.') : '', ok: L('Cancel order', 'റദ്ദാക്കുക'), cancel: L('Keep it', 'വേണ്ട') })) return;
            o.status = 'cancelled'; o.log.push({ s: 'cancelled', at: Date.now() }); saveOrders(list); render(); return;
        }
        if (a === 'adv') {
            const idx = STAT.indexOf(o.status);
            const nextS = STAT[Math.min(3, idx + 1)];
            if (nextS === 'delivered') {
                const add = await (window.NxDialog ? NxDialog.confirm({ icon: '📦', title: L('Got your medicines?', 'മരുന്നുകൾ കിട്ടിയോ?'), text: L(`Add the new tablets to your count? (${o.items.map(i => `${clean(i.name)} +${i.qty}`).join(', ')})`, 'പുതിയ ഗുളികകൾ എണ്ണത്തിൽ ചേർക്കണോ?'), ok: L('Yes, add them', 'അതെ, ചേർക്കുക'), cancel: L('No, just mark received', 'വേണ്ട') }) : Promise.resolve(true));
                if (add) { const now = new Map(C.refills().map(m => [m.key, m])); o.items.forEach(i => { const m = now.get(i.key); C.setRefill(i.key, Math.round((m && m.count != null ? m.left : 0) + i.qty)); }); }
            }
            o.status = nextS; o.log.push({ s: nextS, at: Date.now() }); saveOrders(list);
            if (nextS === 'delivered') say(L('🎉 Received. Your tablet count is up to date.', '🎉 ലഭിച്ചു. എണ്ണം പുതുക്കി.'), 'success');
            render(); return;
        }
        if (a === 'again') { o.items.forEach(i => { cart[i.key] = 30; }); step = 'shop'; render(); app.querySelector('.rf-meds')?.scrollIntoView({ behavior: 'smooth' }); }
    });
    app.addEventListener('change', e => {
        const t = e.target;
        if (t.dataset.rf === 'count') { C.setRefill(t.dataset.k, t.value); render(); }
        if (t.dataset.rf === 'ph') set('neutrixRefillPhone', t.value.trim());
        if (t.dataset.rf === 'f') { const d = delivery(); d[t.dataset.n] = t.value.trim(); set('neutrixDelivery', JSON.stringify(d)); }
    });
    // open with low medicines already ticked
    try { C.refills().forEach(m => { if (m.low) cart[m.key] = 30; }); } catch (e) {}
    if (location.hash === '#orders') setTimeout(() => app.querySelector('.rf-order')?.scrollIntoView({ behavior: 'smooth' }), 300);
    render();
    document.addEventListener('neutrix:langchange', render);
    document.addEventListener('neutrix:safety', () => { if (step !== 'checkout') render(); });
})();
