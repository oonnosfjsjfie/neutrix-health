// =====================================================
// tracker-plus.js: the Tracker, redesigned.
//  • "Today at a glance": a tile per reading (BP, sugar, pulse, oxygen, temperature, weight) with the latest value,
//    a colour for normal / watch / high, the change against your own 7-day average and a 14-reading sparkline.
//    Tap a tile to see the full chart.
//  • Big, friendly entry cards with − / + buttons, normal ranges, BP as two boxes (top / bottom number), and no fake
//    default numbers: an empty box means "not measured".
//  • After saving: a clear check of every reading (what it means, what to do), danger signs with call buttons,
//    your logging streak, and the weight-gain warning heart patients need (2 kg in 3 days).
// Saved data stays the same ('neutrixTracker'), plus pulse and spo2.
// =====================================================
(function () {
    const form = document.getElementById('recoveryForm');
    if (!form || window.NxTrackerPlus) return;
    const ml = () => window.neutrixLang === 'Malayalam';
    const L = (en, m) => (ml() && m ? m : en);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const list = () => (window.storeGet && storeGet('neutrixTracker')) || [];
    const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : null; };
    const bpOf = v => { const m = String(v || '').match(/(\d{2,3})\s*[\/\\-]\s*(\d{2,3})/); return m ? [+m[1], +m[2]] : null; };

    // ---------- what each reading means ----------
    const V = {
        bp: { ic: '❤️', en: 'Blood pressure', ml: 'രക്തസമ്മർദ്ദം', unit: 'mmHg', range: L('Normal: below 130/80', 'സാധാരണ: 130/80-ൽ താഴെ'),
            val: r => bpOf(r.bp), show: v => v ? `${v[0]}/${v[1]}` : '–', key: v => v && v[0],
            judge: v => !v ? null : v[0] >= 180 || v[1] >= 120 ? ['danger', L('Very high. Sit, rest 5 minutes, check again. If still this high, or with chest pain, headache or weakness: call 108.', 'വളരെ കൂടുതൽ. 5 മിനിറ്റ് വിശ്രമിച്ച് വീണ്ടും നോക്കുക. ഇപ്പോഴും കൂടുതലെങ്കിൽ 108 വിളിക്കുക.')]
                : v[0] < 90 || v[1] < 60 ? ['warn', L('Low. Sit or lie down and drink water. Tell your doctor if you feel dizzy or faint.', 'കുറവ്. ഇരിക്കുക, വെള്ളം കുടിക്കുക. തലകറക്കമുണ്ടെങ്കിൽ ഡോക്ടറെ അറിയിക്കുക.')]
                : v[0] >= 140 || v[1] >= 90 ? ['warn', L('High. Check again after resting. If it stays high for a few days, tell your doctor.', 'കൂടുതൽ. വിശ്രമിച്ച് വീണ്ടും നോക്കുക. ദിവസങ്ങളോളം കൂടുതലെങ്കിൽ ഡോക്ടറെ അറിയിക്കുക.')]
                : v[0] >= 130 || v[1] >= 80 ? ['ok2', L('A little high. Keep taking your medicines and cut down on salt.', 'അൽപം കൂടുതൽ. മരുന്ന് തുടരുക, ഉപ്പ് കുറയ്ക്കുക.')]
                : ['ok', L('In a good range.', 'നല്ല നിലയിൽ.')] },
        sugar: { ic: '🩸', en: 'Blood sugar', ml: 'ഷുഗർ', unit: 'mg/dL', range: L('Normal: 70–140', 'സാധാരണ: 70–140'), id: 'sugar', step: 5, min: 20, max: 600,
            val: r => num(r.sugar), show: v => v ?? '–', key: v => v,
            judge: v => v == null ? null : v < 54 ? ['danger', L('Very low. Take sugar or juice now, then recheck in 15 minutes. Call 108 if confused or drowsy.', 'വളരെ കുറവ്. ഇപ്പോൾ പഞ്ചസാരയോ ജ്യൂസോ കഴിക്കുക. ആശയക്കുഴപ്പമുണ്ടെങ്കിൽ 108.')]
                : v < 70 ? ['warn', L('Low. Have something sweet now and recheck in 15 minutes.', 'കുറവ്. മധുരമുള്ളത് കഴിച്ച് 15 മിനിറ്റിൽ വീണ്ടും നോക്കുക.')]
                : v >= 300 ? ['danger', L('Very high. Drink water and call your doctor today. Call 108 if vomiting, very thirsty or drowsy.', 'വളരെ കൂടുതൽ. ഇന്ന് ഡോക്ടറെ വിളിക്കുക.')]
                : v >= 200 ? ['warn', L('High. Check your diet and medicines; tell your doctor if it stays high.', 'കൂടുതൽ. ഭക്ഷണവും മരുന്നും നോക്കുക.')]
                : v > 140 ? ['ok2', L('A little high (fine after a meal).', 'അൽപം കൂടുതൽ (ഭക്ഷണശേഷം സാധാരണം).')] : ['ok', L('In a good range.', 'നല്ല നിലയിൽ.')] },
        pulse: { ic: '💓', en: 'Pulse', ml: 'നാഡിമിടിപ്പ്', unit: '/min', range: L('Normal: 60–100', 'സാധാരണ: 60–100'), id: 'pulse', step: 1, min: 20, max: 250,
            val: r => num(r.pulse), show: v => v ?? '–', key: v => v,
            judge: v => v == null ? null : v > 130 || v < 40 ? ['danger', L('Far from normal. If you feel faint, breathless or have chest pain, call 108.', 'സാധാരണയിൽ നിന്ന് വളരെ വ്യത്യസ്തം. ബോധക്ഷയം, ശ്വാസംമുട്ടൽ ഉണ്ടെങ്കിൽ 108.')]
                : v > 100 ? ['warn', L('Fast. Rest 5 minutes and check again.', 'വേഗത്തിൽ. 5 മിനിറ്റ് വിശ്രമിച്ച് വീണ്ടും നോക്കുക.')] : v < 50 ? ['warn', L('Slow. Tell your doctor, especially if you feel dizzy (some heart medicines do this).', 'പതുക്കെ. ഡോക്ടറെ അറിയിക്കുക.')] : ['ok', L('Normal.', 'സാധാരണം.')] },
        spo2: { ic: '🫁', en: 'Oxygen', ml: 'ഓക്സിജൻ', unit: '%', range: L('Normal: 95–100', 'സാധാരണ: 95–100'), id: 'spo2', step: 1, min: 50, max: 100,
            val: r => num(r.spo2), show: v => v ?? '–', key: v => v,
            judge: v => v == null ? null : v < 90 ? ['danger', L('Low oxygen. Sit up and call 108 if breathless.', 'ഓക്സിജൻ കുറവ്. ശ്വാസംമുട്ടലുണ്ടെങ്കിൽ 108.')] : v < 95 ? ['warn', L('A little low. Rest, breathe slowly, and check again.', 'അൽപം കുറവ്. വിശ്രമിച്ച് വീണ്ടും നോക്കുക.')] : ['ok', L('Normal.', 'സാധാരണം.')] },
        temp: { ic: '🌡️', en: 'Temperature', ml: 'താപനില', unit: '°F', range: L('Normal: 97–99.5', 'സാധാരണ: 97–99.5'), id: 'temp', step: 0.1, min: 90, max: 110,
            val: r => num(r.temp), show: v => v ?? '–', key: v => v,
            judge: v => v == null ? null : v >= 103 ? ['danger', L('High fever. Call your doctor now, or 108 if very unwell.', 'കടുത്ത പനി. ഇപ്പോൾ ഡോക്ടറെ വിളിക്കുക.')]
                : v >= 100.4 ? ['warn', L('Fever. After surgery, a fever needs a call to your doctor today.', 'പനി. ശസ്ത്രക്രിയയ്ക്ക് ശേഷം ഇന്ന് ഡോക്ടറെ വിളിക്കുക.')]
                : v < 95 ? ['warn', L('Low. Check the thermometer and keep warm.', 'കുറവ്. ചൂട് നിലനിർത്തുക.')] : ['ok', L('Normal.', 'സാധാരണം.')] },
        weight: { ic: '⚖️', en: 'Weight', ml: 'ഭാരം', unit: 'kg', range: L('Watch for sudden gain', 'പെട്ടെന്നുള്ള വർധന ശ്രദ്ധിക്കുക'), id: 'weight', step: 0.1, min: 2, max: 300,
            val: r => num(r.weight), show: v => v ?? '–', key: v => v, judge: () => null }
    };
    const ORDER = ['bp', 'sugar', 'pulse', 'spo2', 'temp', 'weight'];
    const series = k => list().map(r => ({ at: r.at, v: V[k].val(r) })).filter(x => x.v != null && V[k].key(x.v) != null);
    function weightGain() {
        const s = series('weight');
        if (s.length < 2) return null;
        const last = s[s.length - 1], cutoff = new Date(last.at).getTime() - 3 * 86400000;
        const old = s.filter(x => new Date(x.at).getTime() >= cutoff)[0];
        return old && last.v - old.v >= 2 ? Math.round((last.v - old.v) * 10) / 10 : null;
    }
    function streak() {
        const days = new Set(list().map(r => dayKey(new Date(r.at))));
        let n = 0, k = dayKey(new Date());
        if (!days.has(k)) k = dayKeyShift(k, -1);
        while (days.has(k)) { n++; k = dayKeyShift(k, -1); }
        return n;
    }

    // ---------- look ----------
    const css = `
    .tp-glance { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin: 0 0 18px; }
    @media (max-width: 640px) { .tp-glance { grid-template-columns: repeat(2, 1fr); gap: 10px; } .tp-tile .v { font-size: 22px; } }
    .tp-tile { position: relative; text-align: left; padding: 14px 14px 10px; border-radius: 20px; cursor: pointer; border: 1.5px solid var(--border-color, rgba(127,127,127,.22));
        background: var(--card-bg, transparent); color: var(--text-primary); font: inherit; transition: transform .2s, box-shadow .2s; overflow: hidden; }
    .tp-tile:hover { transform: translateY(-2px); box-shadow: 0 10px 24px rgba(0, 0, 0, .1); }
    .tp-tile::before { content: ''; position: absolute; inset: 0 auto 0 0; width: 5px; background: rgba(127, 127, 127, .3); }
    .tp-tile.ok::before { background: #22c55e; } .tp-tile.ok2::before { background: #eab308; } .tp-tile.warn::before { background: #f97316; } .tp-tile.danger::before { background: #ef4444; }
    .tp-tile .t { display: flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 700; color: var(--text-secondary); }
    .tp-tile .v { margin: 6px 0 2px; font: 800 26px/1.1 Inter, system-ui, sans-serif; letter-spacing: -.01em; }
    .tp-tile .v small { font-size: 12px; font-weight: 700; color: var(--text-secondary); margin-left: 3px; }
    .tp-tile .d { font-size: 12px; font-weight: 700; color: var(--text-secondary); min-height: 16px; }
    .tp-tile .d.up { color: #ea580c; } .tp-tile .d.down { color: #0d9488; }
    .tp-tile svg { display: block; width: 100%; height: 34px; margin-top: 6px; }
    .tp-tile svg polyline { fill: none; stroke: #14b8a6; stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
    .tp-tile svg .area { fill: rgba(20, 184, 166, .12); stroke: none; }
    .tp-tile.warn svg polyline, .tp-tile.danger svg polyline { stroke: #f97316; } .tp-tile.warn svg .area, .tp-tile.danger svg .area { fill: rgba(249, 115, 22, .12); }
    .tp-top { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between; margin-bottom: 12px; }
    .tp-top h2 { margin: 0; font: 800 20px Inter, system-ui, sans-serif; color: var(--text-primary); }
    .tp-badges { display: flex; gap: 8px; flex-wrap: wrap; }
    .tp-badge { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 99px; font: 800 12.5px Inter, sans-serif; background: rgba(127, 127, 127, .1); color: var(--text-primary); }
    .tp-badge.fire { background: linear-gradient(135deg, rgba(249, 115, 22, .18), rgba(234, 179, 8, .18)); }
    .tp-alert { display: flex; gap: 12px; align-items: flex-start; padding: 14px 16px; border-radius: 18px; margin-bottom: 14px; background: rgba(239, 68, 68, .1); border: 1.5px solid rgba(239, 68, 68, .35); color: var(--text-primary); }
    .tp-alert.amber { background: rgba(249, 115, 22, .08); border-color: rgba(249, 115, 22, .3); }
    .tp-alert b { display: block; margin-bottom: 2px; } .tp-alert p { margin: 0; font-size: 13.5px; line-height: 1.45; }
    .tp-alert .calls { display: flex; gap: 8px; margin-top: 8px; flex-wrap: wrap; }
    .tp-alert .calls a { display: inline-flex; align-items: center; gap: 6px; min-height: 38px; padding: 0 14px; border-radius: 12px; background: #dc2626; color: #fff; font-weight: 800; text-decoration: none; font-size: 13.5px; }
    #recoveryForm .bb-grid.tp-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
    @media (max-width: 1100px) { #recoveryForm .bb-grid.tp-grid { grid-template-columns: repeat(2, 1fr); } }
    @media (max-width: 560px) { #recoveryForm .bb-grid.tp-grid { grid-template-columns: 1fr; } }
    .tp-in { padding: 14px; border-radius: 18px; border: 1.5px solid var(--border-color, rgba(127,127,127,.22)); background: rgba(127, 127, 127, .04); }
    .tp-in:focus-within { border-color: #14b8a6; box-shadow: 0 0 0 4px rgba(20, 184, 166, .12); }
    .tp-in .lab { display: flex; align-items: center; gap: 8px; font: 800 14px Inter, sans-serif; color: var(--text-primary); margin-bottom: 8px; }
    .tp-in .lab span { font-size: 20px; }
    .tp-in .row { display: flex; align-items: center; gap: 6px; }
    .tp-in [data-slot] { min-width: 0; }
    .tp-in input { width: 100%; }
    .tp-in input { flex: 1; min-width: 0; height: 52px; text-align: center; border-radius: 14px; border: 1.5px solid var(--border-color, rgba(127,127,127,.3)); background: var(--card-bg, transparent); color: var(--text-primary); font: 800 22px Inter, system-ui, sans-serif; padding: 0 6px; }
    .tp-in input::placeholder { color: rgba(127, 127, 127, .55); font-weight: 600; }
    .tp-in .pm { flex-shrink: 0; width: 44px; height: 52px; border-radius: 14px; border: 1.5px solid var(--border-color, rgba(127,127,127,.3)); background: transparent; color: var(--text-primary); font: 800 22px Inter, sans-serif; cursor: pointer; }
    .tp-in .slash { font: 800 24px Inter, sans-serif; color: var(--text-secondary); }
    .tp-in .hint2 { display: flex; justify-content: space-between; gap: 8px; margin-top: 7px; font-size: 12px; color: var(--text-secondary); font-weight: 600; }
    .tp-in .hint2 b { font-weight: 800; }
    .tp-in .hint2 b.ok { color: #16a34a; } .tp-in .hint2 b.ok2 { color: #ca8a04; } .tp-in .hint2 b.warn { color: #ea580c; } .tp-in .hint2 b.danger { color: #dc2626; }
    .tp-result { padding: 18px; border-radius: 22px; margin-bottom: 18px; border: 1.5px solid rgba(20, 184, 166, .35); background: linear-gradient(180deg, rgba(20, 184, 166, .08), transparent); animation: tpIn .4s cubic-bezier(.2, .9, .3, 1.1) both; }
    @keyframes tpIn { from { opacity: 0; transform: translateY(10px); } }
    .tp-result h3 { margin: 0 0 4px; font: 800 18px Inter, sans-serif; color: var(--text-primary); }
    .tp-result .rows { display: grid; gap: 8px; margin-top: 12px; }
    .tp-result .r { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 14px; background: var(--card-bg, rgba(127,127,127,.06)); font-size: 13.5px; line-height: 1.45; color: var(--text-primary); }
    .tp-result .r .dot { flex-shrink: 0; width: 12px; height: 12px; border-radius: 50%; margin-top: 4px; }
    .tp-result .r .dot.ok { background: #22c55e; } .tp-result .r .dot.ok2 { background: #eab308; } .tp-result .r .dot.warn { background: #f97316; } .tp-result .r .dot.danger { background: #ef4444; }
    .tp-modal { position: fixed; inset: 0; z-index: 10500; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(8, 12, 24, .6); }
    .tp-modal .box { width: min(640px, 100%); border-radius: 22px; padding: 18px; background: var(--card-bg, #fff); color: var(--text-primary); box-shadow: 0 30px 70px rgba(0, 0, 0, .45); }
    [data-theme="dark"] .tp-modal .box { background: #161d2b; }
    .tp-modal svg { width: 100%; height: 220px; }
    .tp-modal .x { float: right; min-height: 38px; padding: 0 12px; border-radius: 10px; border: 1.5px solid rgba(127,127,127,.3); background: transparent; color: inherit; cursor: pointer; font-weight: 800; }
    html.nx-elder .tp-in input { height: 60px; font-size: 26px; } html.nx-elder .tp-in .pm { height: 60px; width: 52px; }`;
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

    // ---------- the entry cards (the original inputs are moved into them, so everything else keeps working) ----------
    const grid = form.querySelector('.bb-grid');
    grid.classList.add('tp-grid');
    const lastOf = k => { const s = series(k); return s.length ? s[s.length - 1].v : null; };
    function card(k) {
        const d = V[k];
        const box = document.createElement('div');
        box.className = 'tp-in'; box.dataset.k = k;
        if (k === 'bp') {
            const last = lastOf('bp');
            box.innerHTML = `<label class="lab" for="tpSys"><span aria-hidden="true">${d.ic}</span>${esc(L(d.en, d.ml))}</label>
                <div class="row"><input id="tpSys" type="number" inputmode="numeric" min="50" max="260" placeholder="${last ? last[0] : 120}" aria-label="${esc(L('Top number', 'മുകളിലെ സംഖ്യ'))}">
                <span class="slash">/</span><input id="tpDia" type="number" inputmode="numeric" min="30" max="160" placeholder="${last ? last[1] : 80}" aria-label="${esc(L('Bottom number', 'താഴത്തെ സംഖ്യ'))}"></div>
                <div class="hint2"><span>${esc(d.range)}</span><b data-j></b></div>`;
            const bp = document.getElementById('bp');
            bp.type = 'hidden'; bp.value = '';
            box.appendChild(bp);
            const sync = () => { const a = box.querySelector('#tpSys').value, b = box.querySelector('#tpDia').value; bp.value = a && b ? `${a}/${b}` : ''; judge(box, k, a && b ? [+a, +b] : null); };
            box.querySelectorAll('input[type="number"]').forEach(i => i.addEventListener('input', sync));
            return box;
        }
        let inp = document.getElementById(d.id);
        if (!inp) { inp = document.createElement('input'); inp.id = d.id; inp.type = 'number'; }
        inp.className = '';
        inp.value = '';                                 // no fake defaults: empty = not measured
        inp.step = 'any'; inp.min = d.min; inp.max = d.max; inp.inputMode = 'decimal';
        const last = lastOf(k);
        inp.placeholder = last != null ? String(last) : { temp: '98.6', sugar: '110', weight: '60', pulse: '72', spo2: '98' }[k];
        box.innerHTML = `<label class="lab" for="${d.id}"><span aria-hidden="true">${d.ic}</span>${esc(L(d.en, d.ml))} <small style="font-weight:700;opacity:.6">${esc(d.unit)}</small></label>
            <div class="row"><button type="button" class="pm" data-pm="-1" aria-label="−">−</button><span data-slot style="flex:1;display:flex"></span><button type="button" class="pm" data-pm="1" aria-label="+">+</button></div>
            <div class="hint2"><span>${esc(d.range)}</span><b data-j></b></div>`;
        box.querySelector('[data-slot]').appendChild(inp);
        inp.addEventListener('input', () => judge(box, k, num(inp.value)));
        box.querySelectorAll('[data-pm]').forEach(b => b.addEventListener('click', () => {
            const base = num(inp.value) ?? num(inp.placeholder) ?? 0;
            const v = Math.round((base + d.step * +b.dataset.pm) * 10) / 10;
            inp.value = Math.min(d.max, Math.max(d.min, v)); inp.dispatchEvent(new Event('input'));
        }));
        return box;
    }
    function judge(box, k, v) {
        const j = V[k].judge(v), b = box.querySelector('[data-j]');
        if (!b) return;
        b.className = j ? j[0] : '';
        b.textContent = !j ? '' : { ok: L('Normal', 'സാധാരണം'), ok2: L('Slightly high', 'അൽപം കൂടുതൽ'), warn: L('Check', 'ശ്രദ്ധിക്കുക'), danger: L('Urgent', 'അടിയന്തരം') }[j[0]];
    }
    function buildCards() {
        // keep the original inputs (they are moved into the new cards)
        const keep = ['bp', 'temp', 'sugar', 'weight', 'pulse', 'spo2'].map(id => document.getElementById(id)).filter(Boolean);
        keep.forEach(i => document.body.appendChild(i));
        keep.forEach(i => { i.style.display = i.id === 'bp' ? '' : ''; });
        grid.innerHTML = '';
        ORDER.forEach(k => grid.appendChild(card(k)));
    }

    // ---------- today at a glance ----------
    function spark(vals, w = 160, h = 34) {
        if (vals.length < 2) return `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true"></svg>`;
        const lo = Math.min(...vals), hi = Math.max(...vals), r = hi - lo || 1;
        const pts = vals.map((v, i) => [i / (vals.length - 1) * (w - 4) + 2, h - 3 - (v - lo) / r * (h - 8)]);
        const p = pts.map(x => x.map(n => n.toFixed(1)).join(',')).join(' ');
        return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><polygon class="area" points="2,${h} ${p} ${w - 2},${h}"/><polyline points="${p}"/></svg>`;
    }
    let glance = null, topBox = null;
    function renderGlance() {
        if (!glance) {
            topBox = document.createElement('div');
            glance = document.createElement('div'); glance.className = 'tp-glance';
            form.parentNode.insertBefore(topBox, form);
            form.parentNode.insertBefore(glance, form);
        }
        const s = streak(), all = list();
        const wg = weightGain();
        const todays = all.filter(r => dayKey(new Date(r.at)) === dayKey(new Date())).length;
        topBox.innerHTML = `<div class="tp-top"><h2>📊 ${esc(L('Today at a glance', 'ഇന്ന് ഒറ്റനോട്ടത്തിൽ'))}</h2><div class="tp-badges">
            ${s ? `<span class="tp-badge fire">🔥 ${esc(L(`${s}-day streak`, `${s} ദിവസം തുടർച്ചയായി`))}</span>` : ''}
            <span class="tp-badge">${todays ? '✅ ' + esc(L(`${todays} saved today`, `ഇന്ന് ${todays} സേവ്`)) : '📝 ' + esc(L('Not logged today yet', 'ഇന്ന് ഇതുവരെ ഇല്ല'))}</span></div></div>
            ${wg ? `<div class="tp-alert amber"><span style="font-size:22px">⚖️</span><div><b>${esc(L(`Weight up ${wg} kg in 3 days`, `3 ദിവസത്തിൽ ${wg} കിലോ കൂടി`))}</b><p>${esc(L('Sudden weight gain can mean the body is holding fluid (important after heart surgery or with heart failure). Check your ankles for swelling and tell your doctor today.', 'പെട്ടെന്നുള്ള ഭാരവർധന ശരീരത്തിൽ വെള്ളം കെട്ടുന്നതാകാം. കണങ്കാലിലെ നീര് നോക്കി ഇന്ന് ഡോക്ടറെ അറിയിക്കുക.'))}</p></div></div>` : ''}`;
        glance.innerHTML = ORDER.map(k => {
            const s2 = series(k), d = V[k];
            const last = s2.length ? s2[s2.length - 1] : null;
            const j = last ? d.judge(last.v) : null;
            const keys = s2.map(x => d.key(x.v));
            const wk = s2.filter(x => Date.now() - new Date(x.at).getTime() < 7 * 86400000).map(x => d.key(x.v));
            const avg = wk.length > 1 ? wk.slice(0, -1).reduce((a, b) => a + b, 0) / (wk.length - 1) : null;
            const diff = last && avg != null ? d.key(last.v) - avg : null;
            const dtxt = diff == null || Math.abs(diff) < (k === 'temp' || k === 'weight' ? 0.2 : 2) ? (last ? L('steady vs your week', 'ആഴ്ചയോട് സമം') : L('no reading yet', 'ഇതുവരെ ഇല്ല'))
                : (diff > 0 ? '▲ ' : '▼ ') + (Math.round(Math.abs(diff) * 10) / 10) + ' ' + L('vs your week', 'ആഴ്ചയേക്കാൾ');
            return `<button type="button" class="tp-tile ${j ? j[0] : ''}" data-k="${k}" aria-label="${esc(L(d.en, d.ml))}">
                <div class="t"><span aria-hidden="true">${d.ic}</span>${esc(L(d.en, d.ml))}</div>
                <div class="v">${esc(last ? d.show(last.v) : '–')}<small>${last ? esc(d.unit) : ''}</small></div>
                <div class="d ${diff == null || Math.abs(diff) < 2 ? '' : diff > 0 ? 'up' : 'down'}">${esc(dtxt)}</div>${spark(keys.slice(-14))}</button>`;
        }).join('');
    }
    function chart(k) {
        const d = V[k], s2 = series(k).slice(-30);
        const w = 600, h = 220, pad = 30;
        const vals = s2.map(x => d.key(x.v)), lo = Math.min(...vals), hi = Math.max(...vals), r = hi - lo || 1;
        const X = i => pad + i / Math.max(1, s2.length - 1) * (w - pad * 2), Y = v => h - pad - (v - lo) / r * (h - pad * 2);
        const pts = vals.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
        const dia = k === 'bp' ? s2.map(x => x.v[1]) : null;
        const lo2 = dia ? Math.min(lo, ...dia) : lo, r2 = (hi - lo2) || 1, Y2 = v => h - pad - (v - lo2) / r2 * (h - pad * 2);
        const sys = dia ? vals.map((v, i) => `${X(i).toFixed(1)},${Y2(v).toFixed(1)}`).join(' ') : pts;
        const diaPts = dia ? dia.map((v, i) => `${X(i).toFixed(1)},${Y2(v).toFixed(1)}`).join(' ') : '';
        const m = document.createElement('div');
        m.className = 'tp-modal';
        m.innerHTML = `<div class="box" role="dialog" aria-modal="true"><button type="button" class="x">✕</button><h3 style="margin:0 0 4px">${d.ic} ${esc(L(d.en, d.ml))}</h3>
            <p style="margin:0 0 8px;opacity:.7;font-size:13px">${esc(L(`Your last ${s2.length} readings`, `അവസാന ${s2.length} റീഡിംഗുകൾ`))} · ${esc(d.range)}</p>
            ${s2.length > 1 ? `<svg viewBox="0 0 ${w} ${h}"><line x1="${pad}" y1="${h - pad}" x2="${w - pad}" y2="${h - pad}" stroke="rgba(127,127,127,.3)"/>
                <polyline points="${sys}" fill="none" stroke="#14b8a6" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
                ${dia ? `<polyline points="${diaPts}" fill="none" stroke="#6366f1" stroke-width="3" stroke-linecap="round" stroke-dasharray="6 5"/>` : ''}
                ${s2.map((x, i) => `<circle cx="${X(i)}" cy="${dia ? Y2(vals[i]) : Y(vals[i])}" r="4" fill="#14b8a6"><title>${esc(d.show(x.v))} · ${esc(new Date(x.at).toLocaleString())}</title></circle>`).join('')}
                <text x="${pad}" y="16" font-size="12" fill="currentColor" opacity=".6">${esc(String(Math.round(dia ? hi : hi)))}</text><text x="${pad}" y="${h - 8}" font-size="12" fill="currentColor" opacity=".6">${esc(String(Math.round(dia ? lo2 : lo)))}</text></svg>`
                : `<p>${esc(L('Save two or more readings to see a chart.', 'ചാർട്ട് കാണാൻ രണ്ടോ അതിലധികമോ റീഡിംഗുകൾ സേവ് ചെയ്യുക.'))}</p>`}
            ${dia ? `<p style="font-size:12.5px;opacity:.75;margin:6px 0 0">— ${esc(L('top number', 'മുകളിലെ സംഖ്യ'))} · - - ${esc(L('bottom number', 'താഴത്തെ സംഖ്യ'))}</p>` : ''}</div>`;
        const close = () => m.remove();
        m.addEventListener('click', e => { if (e.target === m || e.target.closest('.x')) close(); });
        document.body.appendChild(m);
        m.querySelector('.x').focus();
    }
    document.addEventListener('click', e => { const t = e.target.closest('.tp-tile'); if (t) chart(t.dataset.k); });

    // ---------- after saving: a clear check ----------
    form.addEventListener('submit', () => {
        setTimeout(() => {
            const r = list()[list().length - 1];
            if (!r) return;
            const box = document.getElementById('trackerSummary');
            const checks = ORDER.map(k => { const v = V[k].val(r); const j = v != null ? V[k].judge(v) : null; return j ? { k, v, j } : null; }).filter(Boolean);
            const sym = String(r.symptoms || '');
            const dangerSym = /chest pain|difficulty breathing|breathless|severe bleeding|faint|unconscious|severe stomach|blood in stool|high fever|weakness|slurred/i.test(sym);
            const danger = dangerSym || checks.some(c => c.j[0] === 'danger');
            const s = streak();
            box.className = 'tp-result';
            box.innerHTML = `${danger ? `<div class="tp-alert"><span style="font-size:24px">🚨</span><div><b>${esc(L('This may need help now', 'ഇതിന് ഉടൻ സഹായം വേണ്ടിവരാം'))}</b>
                <p>${esc(L('If it is happening now or getting worse, do not wait for a message: call for help.', 'ഇപ്പോൾ സംഭവിക്കുന്നതോ വഷളാകുന്നതോ ആണെങ്കിൽ കാത്തിരിക്കരുത്: സഹായം വിളിക്കുക.'))}</p>
                <div class="calls"><a href="tel:108">📞 108</a><a href="tel:112" style="background:#334155">📞 112</a><a href="distress.html" style="background:#7f1d1d">🔴 ${esc(L('Distress', 'ഡിസ്ട്രസ്'))}</a></div></div></div>` : ''}
                <h3>✅ ${esc(L('Saved. Here\'s your check', 'സേവ് ചെയ്തു. നിങ്ങളുടെ പരിശോധന'))}</h3>
                <p class="hint" style="margin:0">${esc(s > 1 ? L(`🔥 ${s} days in a row. Keep it going!`, `🔥 തുടർച്ചയായി ${s} ദിവസം!`) : L('Log at the same time each day to see your trends.', 'ട്രെൻഡ് കാണാൻ എല്ലാ ദിവസവും ഒരേ സമയം രേഖപ്പെടുത്തുക.'))}</p>
                <div class="rows">${checks.map(c => `<div class="r"><span class="dot ${c.j[0]}"></span><div><b>${V[c.k].ic} ${esc(L(V[c.k].en, V[c.k].ml))}: ${esc(V[c.k].show(c.v))} ${esc(V[c.k].unit)}</b><br>${esc(c.j[1])}</div></div>`).join('')
                    || `<div class="r"><span class="dot ok"></span><div>${esc(L('Saved. Add readings next time to get a check of each one.', 'സേവ് ചെയ്തു. അടുത്ത തവണ റീഡിംഗുകൾ ചേർക്കുക.'))}</div></div>`}
                ${sym && !/^none$/i.test(sym) ? `<div class="r"><span class="dot ${dangerSym ? 'danger' : 'warn'}"></span><div><b>📝 ${esc(L('Symptoms', 'ലക്ഷണങ്ങൾ'))}:</b> ${esc(sym)}<br>${esc(dangerSym ? L('This symptom can be serious.', 'ഈ ലക്ഷണം ഗുരുതരമാകാം.') : L('Keep an eye on it; tell your doctor if it gets worse.', 'ശ്രദ്ധിക്കുക; വഷളായാൽ ഡോക്ടറെ അറിയിക്കുക.'))}</div></div>` : ''}</div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><a class="btn-secondary" href="briefing.html">🧑‍⚕️ ${esc(L('Tell my doctor', 'ഡോക്ടറോട് പറയുക'))}</a></div>`;
            renderGlance();
            // clear for next time, keep last values as hints
            buildCards();
            const ts = document.getElementById('trackerSymptoms'); if (ts) ts.value = '';
            box.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 0);
    });

    // pulse / oxygen into the saved reading (the page's own saver keeps the rest)
    form.addEventListener('submit', () => {
        setTimeout(() => {
            const all = list(); const r = all[all.length - 1];
            if (!r || r.pulse !== undefined) return;
            const p = document.getElementById('pulse'), o = document.getElementById('spo2');
            r.pulse = p ? p.value.trim() : ''; r.spo2 = o ? o.value.trim() : '';
            storeSet('neutrixTracker', all);
        }, 0);
    }, true);

    buildCards();
    renderGlance();
    document.addEventListener('neutrix:langchange', () => { buildCards(); renderGlance(); });
    window.NxTrackerPlus = { renderGlance };
})();
