// =====================================================
// nx-recovery.js: two things on the dashboard.
// 1. Daily healing check-in: three sliders (pain 0-10, energy 1-5, appetite 1-5) -> a Healing Score out of 100,
//    with the last 7 days as a small chart. Very strong pain shows call buttons. Family see the score.
//    Saved per issue in "neutrixHealing": { days: { 'YYYY-MM-DD': { p, e, a, s, at } } }.
// 2. Focus mode: a "Focus" button blurs the whole page except ONE thing to do now
//    (the next dose -> today's check-in -> rest). For tired, foggy days after surgery.
// =====================================================
(function () {
    'use strict';
    const ML = () => window.neutrixLang === 'Malayalam';
    const L = (en, ml) => (ML() ? ml : en);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const dk = d => { const x = d || new Date(); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
    const get = () => (window.storeGet && storeGet('neutrixHealing')) || { days: {} };
    const put = v => { window.storeSet && storeSet('neutrixHealing', v); document.dispatchEvent(new CustomEvent('neutrix:healing')); if (window.NxFamily) { try { NxFamily.update(); } catch (e) {} } };

    // ---------- Healing Score ----------
    // pain counts most (40), energy and appetite 30 each. 100 = no pain, full energy, eating well.
    function score(p, e, a) { return Math.round((10 - p) / 10 * 40 + (e - 1) / 4 * 30 + (a - 1) / 4 * 30); }
    function band(s) {
        if (s >= 75) return { c: 'good', t: L('Healing well', 'നന്നായി ഭേദമാകുന്നു') };
        if (s >= 50) return { c: 'ok', t: L('Getting there', 'മെച്ചപ്പെടുന്നു') };
        if (s >= 30) return { c: 'low', t: L('A hard day', 'ബുദ്ധിമുട്ടുള്ള ദിവസം') };
        return { c: 'bad', t: L('Not a good day', 'നല്ല ദിവസമല്ല') };
    }
    function week() {
        const d = get().days || {}, out = [];
        for (let i = 6; i >= 0; i--) { const t = new Date(); t.setDate(t.getDate() - i); const k = dk(t); out.push({ k, day: t, v: d[k] || null }); }
        return out;
    }
    // how the last 3 days compare with the 3 before
    function trend() {
        const w = week().map(x => x.v && x.v.s).filter(x => x != null);
        if (w.length < 4) return null;
        const avg = a => a.reduce((s, x) => s + x, 0) / a.length;
        const half = Math.floor(w.length / 2);
        const diff = Math.round(avg(w.slice(half)) - avg(w.slice(0, half)));
        return diff;
    }
    function today() { return (get().days || {})[dk()] || null; }

    function chart() {
        const w = week();
        const days = ML() ? ['ഞാ', 'തി', 'ചൊ', 'ബു', 'വ്യാ', 'വെ', 'ശ'] : ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
        return `<div class="nxh-chart" role="img" aria-label="${esc(L('Healing score, last 7 days', 'ഹീലിങ് സ്കോർ, കഴിഞ്ഞ 7 ദിവസം'))}">${w.map(x => {
            const s = x.v ? x.v.s : null;
            return `<div class="nxh-bar ${s == null ? 'none' : band(s).c}" title="${esc(x.k)}${s == null ? '' : ': ' + s}"><span style="height:${s == null ? 4 : Math.max(8, s)}%"></span><b>${s == null ? '·' : s}</b><small>${days[x.day.getDay()]}</small></div>`;
        }).join('')}</div>`;
    }

    function sliders(v) {
        v = v || { p: 3, e: 3, a: 3 };
        const face = (n, max, inv) => { const r = inv ? 1 - n / max : (n - 1) / (max - 1); return r >= .75 ? '😀' : r >= .5 ? '🙂' : r >= .25 ? '😐' : '😣'; };
        return `<label class="nxh-sl"><span>${esc(L('Pain', 'വേദന'))} <em data-o="p">${v.p}/10 ${face(v.p, 10, true)}</em></span>
                <input type="range" min="0" max="10" step="1" value="${v.p}" data-k="p" aria-label="${esc(L('Pain, 0 none to 10 worst', 'വേദന, 0 മുതൽ 10 വരെ'))}"><small><i>${esc(L('None', 'ഇല്ല'))}</i><i>${esc(L('Worst', 'ഏറ്റവും കൂടുതൽ'))}</i></small></label>
            <label class="nxh-sl"><span>${esc(L('Energy', 'ഊർജം'))} <em data-o="e">${v.e}/5 ${face(v.e, 5)}</em></span>
                <input type="range" min="1" max="5" step="1" value="${v.e}" data-k="e" aria-label="${esc(L('Energy, 1 very low to 5 full', 'ഊർജം, 1 മുതൽ 5 വരെ'))}"><small><i>${esc(L('Very tired', 'വളരെ ക്ഷീണം'))}</i><i>${esc(L('Full', 'നിറയെ'))}</i></small></label>
            <label class="nxh-sl"><span>${esc(L('Appetite', 'വിശപ്പ്'))} <em data-o="a">${v.a}/5 ${face(v.a, 5)}</em></span>
                <input type="range" min="1" max="5" step="1" value="${v.a}" data-k="a" aria-label="${esc(L('Appetite, 1 none to 5 normal', 'വിശപ്പ്, 1 മുതൽ 5 വരെ'))}"><small><i>${esc(L('Not eating', 'കഴിക്കുന്നില്ല'))}</i><i>${esc(L('Normal', 'സാധാരണ'))}</i></small></label>`;
    }
    function bindSliders(box, onChange) {
        box.querySelectorAll('input[type=range]').forEach(r => r.addEventListener('input', () => {
            const v = {}; box.querySelectorAll('input[type=range]').forEach(x => v[x.dataset.k] = +x.value);
            const face = (n, max, inv) => { const q = inv ? 1 - n / max : (n - 1) / (max - 1); return q >= .75 ? '😀' : q >= .5 ? '🙂' : q >= .25 ? '😐' : '😣'; };
            box.querySelector('[data-o=p]').textContent = `${v.p}/10 ${face(v.p, 10, true)}`;
            box.querySelector('[data-o=e]').textContent = `${v.e}/5 ${face(v.e, 5)}`;
            box.querySelector('[data-o=a]').textContent = `${v.a}/5 ${face(v.a, 5)}`;
            onChange && onChange(v);
        }));
    }
    function read(box) { const v = {}; box.querySelectorAll('input[type=range]').forEach(x => v[x.dataset.k] = +x.value); return v; }
    function save(v) {
        const h = get(); h.days = h.days || {};
        h.days[dk()] = { p: v.p, e: v.e, a: v.a, s: score(v.p, v.e, v.a), at: new Date().toISOString() };
        // keep 60 days
        Object.keys(h.days).sort().slice(0, -60).forEach(k => delete h.days[k]);
        put(h);
    }

    // The dashboard card
    let editing = false;
    function renderCard() {
        const box = document.getElementById('dashHeal');
        if (!box) return;
        const t = today();
        const callBtns = window.NxCare && NxCare.callButtons ? NxCare.callButtons() : '<div class="nxh-calls"><a href="tel:108">📞 108</a></div>';
        if (!t || editing) {
            box.innerHTML = `<div class="nxh-card">
                <div class="nxh-head"><div><b>${esc(L('How are you today?', 'ഇന്ന് എങ്ങനെയുണ്ട്?'))}</b><small>${esc(L('1-minute check-in · your Healing Score', '1 മിനിറ്റ് · നിങ്ങളുടെ ഹീലിങ് സ്കോർ'))}</small></div><span class="nxh-live">–</span></div>
                <div class="nxh-sls">${sliders(t)}</div>
                <div class="nxh-act"><button type="button" class="nxh-save">${esc(L('Save today', 'സേവ് ചെയ്യുക'))}</button>${t ? `<button type="button" class="nxh-cancel">${esc(L('Cancel', 'റദ്ദാക്കുക'))}</button>` : ''}</div></div>`;
            const live = () => { const v = read(box); box.querySelector('.nxh-live').textContent = score(v.p, v.e, v.a); };
            bindSliders(box, live); live();
            box.querySelector('.nxh-save').onclick = () => { save(read(box)); editing = false; renderCard(); };
            const c = box.querySelector('.nxh-cancel'); if (c) c.onclick = () => { editing = false; renderCard(); };
            return;
        }
        const b = band(t.s), tr = trend();
        const trTxt = tr == null ? L('Check in every day to see your trend.', 'ട്രെൻഡ് കാണാൻ ദിവസവും ചെക്ക്-ഇൻ ചെയ്യുക.')
            : tr >= 5 ? L(`Up ${tr} points this week. Keep going!`, `ഈ ആഴ്ച ${tr} പോയിന്റ് കൂടി. തുടരൂ!`)
            : tr <= -5 ? L(`Down ${-tr} points. Tell your doctor if it keeps falling.`, `${-tr} പോയിന്റ് കുറഞ്ഞു. തുടർന്നാൽ ഡോക്ടറോട് പറയുക.`)
            : L('Steady this week.', 'ഈ ആഴ്ച സ്ഥിരം.');
        box.innerHTML = `<div class="nxh-card done">
            <div class="nxh-head"><div><b>${esc(L('Healing Score', 'ഹീലിങ് സ്കോർ'))}</b><small>${esc(L(`Pain ${t.p}/10 · Energy ${t.e}/5 · Appetite ${t.a}/5`, `വേദന ${t.p}/10 · ഊർജം ${t.e}/5 · വിശപ്പ് ${t.a}/5`))}</small></div>
                <div class="nxh-score ${b.c}"><b>${t.s}</b><small>${esc(b.t)}</small></div></div>
            ${t.p >= 8 ? `<div class="nxh-warn"><b>⚠️ ${esc(L('Very strong pain', 'വളരെ കഠിനമായ വേദന'))}</b><p>${esc(L('Pain this bad after surgery is not normal. Call your doctor now. If you also have fever, bleeding, chest pain or trouble breathing, call 108.', 'ശസ്ത്രക്രിയയ്ക്ക് ശേഷം ഇത്ര വേദന സാധാരണമല്ല. ഇപ്പോൾ ഡോക്ടറെ വിളിക്കുക. പനി, രക്തസ്രാവം, നെഞ്ചുവേദന, ശ്വാസതടസ്സം ഉണ്ടെങ്കിൽ 108 വിളിക്കുക.'))}</p>${callBtns}</div>` : ''}
            ${chart()}
            <div class="nxh-foot"><span>${esc(trTxt)}</span><button type="button" class="nxh-edit">${esc(L('Change today', 'ഇന്നത്തേത് മാറ്റുക'))}</button></div></div>`;
        box.querySelector('.nxh-edit').onclick = () => { editing = true; renderCard(); };
    }

    // For family (family.js summary) and Emma
    window.NxHeal = {
        today, week, trend, score, band, sliders, bindSliders, read,
        save(v) { save(v); renderCard(); },
        edit() { editing = true; renderCard(); },
        summary() { const t = today(); return { heal: t ? t.s : -1, healWeek: week().map(x => (x.v ? x.v.s : -1)), healPain: t ? t.p : -1 }; }
    };

    // ---------- Focus mode ----------
    const SLOT = { morning: [8, '8 AM', 'രാവിലെ 8'], afternoon: [13, '1 PM', 'ഉച്ച 1'], evening: [18, '6 PM', 'വൈകിട്ട് 6'], night: [21, '9 PM', 'രാത്രി 9'] };
    const focusOn = () => { try { return localStorage.getItem('nxFocus') === '1'; } catch (e) { return false; } };
    function setFocus(on) { try { localStorage.setItem('nxFocus', on ? '1' : '0'); } catch (e) {} renderFocus(); focusBtn(); }

    // The one thing to do now
    function oneTask() {
        const sch = window.storeGet && storeGet('neutrixSchedule');
        const tk = dk(), h = new Date().getHours();
        if (sch && window.dosesForDay) {
            const doses = (dosesForDay(sch, tk) || []).filter(d => SLOT[d.slot]);
            const ticks = (sch.ticks && sch.ticks[tk]) || {};
            const left = doses.filter(d => !ticks[d.id]).sort((a, b) => SLOT[a.slot][0] - SLOT[b.slot][0]);
            const due = left.filter(d => h >= SLOT[d.slot][0] - 1);   // due now (from an hour before)
            if (due.length) { const slot = due[0].slot; return { kind: 'dose', slot, doses: due.filter(d => d.slot === slot), late: h >= SLOT[slot][0] + 3 }; }
            if (!today()) return { kind: 'checkin' };
            return { kind: 'rest', next: left[0] || null };
        }
        if (!today()) return { kind: 'checkin' };
        return { kind: 'rest', next: null };
    }
    function tickDoses(ids) {
        const sch = storeGet('neutrixSchedule'); if (!sch) return;
        const tk = dk(); sch.ticks = sch.ticks || {}; sch.ticks[tk] = sch.ticks[tk] || {};
        ids.forEach(id => { if (!sch.ticks[tk][id]) sch.ticks[tk][id] = new Date().toISOString(); });
        storeSet('neutrixSchedule', sch);
        if (window.NxFamily) { try { NxFamily.update(); } catch (e) {} }
        try { navigator.vibrate && navigator.vibrate(30); } catch (e) {}
    }

    function renderFocus() {
        let ov = document.querySelector('.nxf-wrap');
        document.documentElement.classList.toggle('nx-focus', focusOn());
        if (!focusOn()) { if (ov) ov.remove(); return; }
        if (!ov) { ov = document.createElement('div'); ov.className = 'nxf-wrap'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', L('Focus mode', 'ഫോക്കസ് മോഡ്')); document.body.appendChild(ov); }
        const t = oneTask();
        let body = '';
        if (t.kind === 'dose') {
            const names = t.doses.map(d => `<li><b>${esc(`${d.medicine} ${d.strength || ''}`.trim())}</b>${d.dose ? `<small>${esc(d.dose)}</small>` : ''}</li>`).join('');
            body = `<div class="nxf-k ${t.late ? 'late' : ''}">${esc(t.late ? L('Missed · ', 'വിട്ടുപോയി · ') : L('Now · ', 'ഇപ്പോൾ · '))}${esc(SLOT[t.slot][ML() ? 2 : 1])}</div>
                <div class="nxf-ic">💊</div><h2>${esc(L('Take your medicine', 'മരുന്ന് കഴിക്കുക'))}</h2><ul class="nxf-meds">${names}</ul>
                ${t.late ? `<p class="nxf-note">${esc(L('It is late. If you are not sure whether to take it now, open the schedule: it says what to do.', 'സമയം കഴിഞ്ഞു. ഇപ്പോൾ കഴിക്കണോ എന്ന് ഉറപ്പില്ലെങ്കിൽ ഷെഡ്യൂൾ തുറക്കുക.'))}</p>` : ''}
                <button type="button" class="nxf-go" data-tick="${esc(t.doses.map(d => d.id).join(','))}">✓ ${esc(L('I took it', 'കഴിച്ചു'))}</button>
                <a class="nxf-sub" href="schedule.html">${esc(L('Open schedule', 'ഷെഡ്യൂൾ തുറക്കുക'))}</a>`;
        } else if (t.kind === 'checkin') {
            body = `<div class="nxf-k">${esc(L('Today', 'ഇന്ന്'))}</div><div class="nxf-ic">💗</div><h2>${esc(L('How are you today?', 'ഇന്ന് എങ്ങനെയുണ്ട്?'))}</h2>
                <div class="nxh-sls nxf-sls">${sliders()}</div><button type="button" class="nxf-go nxf-save">${esc(L('Save', 'സേവ് ചെയ്യുക'))}</button>`;
        } else {
            const n = t.next;
            body = `<div class="nxf-k">${esc(L('Rest period', 'വിശ്രമ സമയം'))}</div><div class="nxf-ic">🌙</div><h2>${esc(L('Nothing to do right now', 'ഇപ്പോൾ ഒന്നും ചെയ്യാനില്ല'))}</h2>
                <p class="nxf-note">${esc(n ? L(`Rest and drink some water. Next: ${n.medicine} at ${SLOT[n.slot][1]}.`, `വിശ്രമിക്കുക, കുറച്ച് വെള്ളം കുടിക്കുക. അടുത്തത്: ${n.medicine}, ${SLOT[n.slot][2]}.`) : L('Rest and drink some water. You are done for today.', 'വിശ്രമിക്കുക, കുറച്ച് വെള്ളം കുടിക്കുക. ഇന്നത്തേത് കഴിഞ്ഞു.'))}</p>`;
        }
        ov.innerHTML = `<div class="nxf-card">${body}<button type="button" class="nxf-exit">${esc(L('Show everything', 'എല്ലാം കാണിക്കുക'))}</button></div>`;
        ov.querySelector('.nxf-exit').onclick = () => setFocus(false);
        const tick = ov.querySelector('[data-tick]');
        if (tick) tick.onclick = () => { tickDoses(tick.dataset.tick.split(',')); tick.textContent = '✓ ' + L('Done', 'കഴിഞ്ഞു'); setTimeout(renderFocus, 700); };
        const sv = ov.querySelector('.nxf-save');
        if (sv) { bindSliders(ov); sv.onclick = () => { save(read(ov)); renderFocus(); }; }
        setTimeout(() => { const f = ov.querySelector('.nxf-go, .nxf-exit'); f && f.focus(); }, 50);
    }

    function focusBtn() {
        const label = focusOn() ? L('Focus: on', 'ഫോക്കസ്: ഓൺ') : L('Focus', 'ഫോക്കസ്');
        const c = document.querySelector('.ehr-navbar .system-controls, .system-controls');
        if (c) {
            let b = c.querySelector('.nxf-btn');
            if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'ctrl-btn nxf-btn'; b.onclick = () => setFocus(!focusOn()); const easy = c.querySelector('.nx-readable-btn'); easy ? easy.after(b) : c.prepend(b); }
            b.textContent = '🎯 ' + label; b.setAttribute('aria-pressed', focusOn() ? 'true' : 'false');
        }
        const ab = document.querySelector('.nx-appbar');
        if (ab && !ab.querySelector('.nxf-ab')) {
            const b = document.createElement('button'); b.type = 'button'; b.className = 'nxf-ab'; b.textContent = '🎯';
            b.setAttribute('aria-label', L('Focus mode', 'ഫോക്കസ് മോഡ്')); b.onclick = () => setFocus(!focusOn());
            const me = ab.querySelector('.nx-ab-distress, .nx-ab-sos, .nx-ab-me'); ab.insertBefore(b, me);
        }
    }

    const css = `
    #dashHeal { margin: 0 0 18px; }
    .nxh-card { border: 1px solid var(--border-color, #e5e5e5); border-radius: 22px; padding: 16px 18px; background: var(--card-bg, #fff); }
    .nxh-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 10px; }
    .nxh-head b { display: block; font-size: 17px; } .nxh-head small { color: var(--text-muted, #6b7280); font-size: 13px; }
    .nxh-live { min-width: 56px; height: 56px; border-radius: 50%; display: grid; place-items: center; font: 800 20px/1 Inter, system-ui, sans-serif; background: rgba(16,185,129,.12); color: #059669; }
    .nxh-sls { display: grid; gap: 12px; } @media (min-width: 900px) { #dashHeal .nxh-sls { grid-template-columns: repeat(3, 1fr); gap: 20px; } }
    .nxh-sl { display: block; } .nxh-sl > span { display: flex; justify-content: space-between; font-weight: 700; font-size: 14.5px; }
    .nxh-sl em { font-style: normal; color: var(--text-muted, #6b7280); font-weight: 600; }
    .nxh-sl input { width: 100%; accent-color: #10b981; height: 28px; margin: 4px 0 0; }
    .nxh-sl small { display: flex; justify-content: space-between; font-size: 11.5px; color: var(--text-muted, #6b7280); } .nxh-sl small i { font-style: normal; }
    .nxh-act { display: flex; gap: 8px; margin-top: 12px; }
    .nxh-act button, .nxh-edit { border: 0; border-radius: 12px; padding: 11px 16px; font: 700 14px/1 Inter, system-ui, sans-serif; cursor: pointer; background: #10b981; color: #fff; }
    .nxh-act .nxh-cancel, .nxh-edit { background: transparent; color: inherit; border: 1.5px solid var(--border-color, #e5e5e5); }
    .nxh-score { text-align: center; min-width: 86px; padding: 8px 10px; border-radius: 16px; } .nxh-score b { display: block; font-size: 30px; line-height: 1; } .nxh-score small { font-size: 11.5px; font-weight: 700; }
    .nxh-score.good { background: rgba(16,185,129,.14); color: #047857; } .nxh-score.ok { background: rgba(59,130,246,.12); color: #1d4ed8; }
    .nxh-score.low { background: rgba(245,158,11,.15); color: #b45309; } .nxh-score.bad { background: rgba(220,38,38,.12); color: #b91c1c; }
    .nxh-chart { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; height: 120px; align-items: end; margin: 6px 0 10px; }
    .nxh-bar { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; height: 100%; gap: 3px; }
    .nxh-bar span { width: 70%; max-width: 34px; border-radius: 8px 8px 4px 4px; background: #d1d5db; }
    .nxh-bar.good span { background: #10b981; } .nxh-bar.ok span { background: #3b82f6; } .nxh-bar.low span { background: #f59e0b; } .nxh-bar.bad span { background: #ef4444; }
    .nxh-bar b { font-size: 11.5px; } .nxh-bar small { font-size: 11px; color: var(--text-muted, #6b7280); }
    .nxh-foot { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 13.5px; color: var(--text-muted, #6b7280); }
    .nxh-warn { border: 2px solid #dc2626; background: rgba(220,38,38,.07); border-radius: 14px; padding: 10px 12px; margin-bottom: 10px; } .nxh-warn p { margin: 4px 0 8px; font-size: 13.5px; }
    .nxh-calls a { display: inline-block; margin-right: 8px; padding: 8px 12px; border-radius: 10px; background: #dc2626; color: #fff; text-decoration: none; font-weight: 700; }
    [data-theme="dark"] .nxh-card { background: #17181c; border-color: #2a2d33; }

    html.nx-focus body > *:not(.nxf-wrap):not(.nx-dz-bar):not(.nx-dz-wrap):not(script):not(style) { filter: blur(7px) saturate(.6); opacity: .55; pointer-events: none; user-select: none; transition: filter .3s, opacity .3s; }
    .nxf-wrap { position: fixed; inset: 0; z-index: 9500; display: grid; place-items: center; padding: 16px; background: rgba(10,12,16,.18); }
    .nxf-card { width: 100%; max-width: 420px; text-align: center; background: var(--card-bg, #fff); color: var(--text-color, #111); border-radius: 28px; padding: 26px 22px 18px; box-shadow: 0 30px 80px rgba(0,0,0,.25); font-family: Inter, system-ui, sans-serif; animation: nxfIn .35s ease; }
    [data-theme="dark"] .nxf-card { background: #17181c; color: #f3f4f6; }
    @keyframes nxfIn { from { transform: scale(.94); opacity: 0; } }
    .nxf-k { display: inline-block; padding: 6px 12px; border-radius: 999px; background: rgba(16,185,129,.14); color: #047857; font-weight: 800; font-size: 12.5px; letter-spacing: .4px; text-transform: uppercase; }
    .nxf-k.late { background: rgba(245,158,11,.16); color: #b45309; }
    .nxf-ic { font-size: 54px; margin: 12px 0 4px; } .nxf-card h2 { margin: 0 0 10px; font-size: 26px; line-height: 1.2; }
    .nxf-meds { list-style: none; padding: 0; margin: 0 0 12px; } .nxf-meds li { padding: 8px 0; border-bottom: 1px solid rgba(127,127,127,.18); } .nxf-meds b { display: block; font-size: 18px; } .nxf-meds small { color: var(--text-muted, #6b7280); }
    .nxf-note { color: var(--text-muted, #6b7280); font-size: 15px; line-height: 1.45; margin: 0 0 12px; }
    .nxf-sls { text-align: left; margin: 6px 0 14px; }
    .nxf-go { width: 100%; border: 0; border-radius: 18px; padding: 18px; font: 800 18px/1 Inter, system-ui, sans-serif; background: #10b981; color: #fff; cursor: pointer; }
    .nxf-sub { display: block; margin-top: 10px; color: inherit; font-weight: 700; font-size: 14px; }
    .nxf-exit { margin-top: 14px; border: 0; background: transparent; color: var(--text-muted, #6b7280); font: 600 14px/1 Inter, system-ui, sans-serif; text-decoration: underline; cursor: pointer; padding: 8px; }
    .nxf-btn[aria-pressed="true"] { background: #10b981 !important; color: #fff !important; }
    .nxf-ab { display: flex; align-items: center; justify-content: center; width: 40px; height: 40px; border-radius: 50%; border: 0; background: rgba(127,127,127,.14); font-size: 18px; margin-right: 6px; cursor: pointer; }
    html.nx-focus .nxf-ab { background: #10b981; }`;

    function boot() {
        if (!document.getElementById('nx-recovery-css')) { const st = document.createElement('style'); st.id = 'nx-recovery-css'; st.textContent = css; document.head.appendChild(st); }
        const dash = document.body.dataset.page === 'dashboard';
        if (dash && !document.getElementById('dashHeal')) {
            const at = document.getElementById('dashAlerts');
            if (at) { const d = document.createElement('div'); d.id = 'dashHeal'; at.after(d); }
        }
        renderCard();
        if (dash) {
            focusBtn(); renderFocus();
            let n = 0; const iv = setInterval(() => { focusBtn(); if (++n > 8) clearInterval(iv); }, 500);
            setInterval(() => { if (focusOn()) renderFocus(); }, 60000);
        }
        document.addEventListener('neutrix:langchange', () => { renderCard(); if (dash) { focusBtn(); renderFocus(); } });
        addEventListener('storage', e => { if (e.key && /neutrixHealing|neutrixSchedule/.test(e.key)) { renderCard(); if (focusOn()) renderFocus(); } });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
