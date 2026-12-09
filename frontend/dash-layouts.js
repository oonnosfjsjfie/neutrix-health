// =====================================================
// dash-layouts.js: "Dashboard designs". The person picks how their dashboard looks; Standard always stays.
//   standard : the original dashboard (untouched)
//   today    : A · Today first   — greeting + Healing pill, a Today strip (next dose, check-in, weather), tools grid
//   split    : B · Today + tools — today's things on the left, every tool in a list on the right
//   grouped  : C · Grouped       — next dose + 4 live numbers, tools grouped by what they are for
// Works in light and dark (uses the page's own colour variables), English and Malayalam.
// Live: doses tick from here (with Undo), check-in saves here, water +250 ml, tool search ("/"), pinned tools.
// The existing pieces (alerts, weather, check-in) are MOVED into the new design, so they keep working as before.
// Choice is kept on this device: localStorage nxDashLayout.
// =====================================================
(function () {
    'use strict';
    if (document.body.dataset.page !== 'dashboard') return;
    const KEY = 'nxDashLayout', PINS = 'nxToolPins';
    const ML = () => window.neutrixLang === 'Malayalam';
    const L = (en, ml) => (ML() ? ml : en);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
    const dk = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const SLOT = { morning: [8, '8 AM', 'രാവിലെ 8'], afternoon: [13, '1 PM', 'ഉച്ച 1'], evening: [18, '6 PM', 'വൈകിട്ട് 6'], night: [21, '9 PM', 'രാത്രി 9'] };
    const LAYOUTS = [
        { id: 'standard', en: ['Standard', 'The classic dashboard'], ml: ['സാധാരണ', 'പഴയ ഡാഷ്ബോർഡ്'] },
        { id: 'today', en: ['Today first', 'Today’s three things on top, tools below'], ml: ['ഇന്ന് ആദ്യം', 'ഇന്നത്തെ കാര്യങ്ങൾ മുകളിൽ'] },
        { id: 'split', en: ['Today + tools', 'Your day on the left, every tool on the right'], ml: ['ഇന്ന് + ടൂളുകൾ', 'ഇടത് ഇന്ന്, വലത് ടൂളുകൾ'] },
        { id: 'grouped', en: ['Grouped', 'Live numbers and tools sorted by purpose'], ml: ['ഗ്രൂപ്പുകളായി', 'ടൂളുകൾ ആവശ്യമനുസരിച്ച്'] }
    ];
    const layout = () => { const v = ls.get(KEY, 'standard'); return LAYOUTS.some(x => x.id === v) ? v : 'standard'; };

    // ---------- Data ----------
    const profile = () => { try { return JSON.parse(localStorage.getItem('neutrix_hospital_profile') || '{}') || {}; } catch (e) { return {}; } };
    function firstName() { const n = String(profile().patientName || localStorage.getItem('neutrix_patient_name') || '').trim().split(/\s+/)[0]; return n || L('there', 'സുഹൃത്തേ'); }
    function greeting() { const h = new Date().getHours(); return h < 12 ? L('Good morning', 'സുപ്രഭാതം') : h < 17 ? L('Good afternoon', 'ശുഭ ഉച്ച') : L('Good evening', 'ശുഭ സന്ധ്യ'); }
    function eyebrow() {
        const is = window.neutrixActiveIssue || {};
        const parts = [is.title || ''];
        const start = is.startDate ? new Date(is.startDate) : null;
        if (start && !isNaN(start)) { const d = Math.floor((Date.now() - start) / 86400000) + 1; if (d > 0 && d < 1000) parts.push(L(`Day ${d}`, `ദിവസം ${d}`)); }
        return parts.filter(Boolean).join(' · ');
    }
    function doses() {
        const sch = window.storeGet && storeGet('neutrixSchedule');
        if (!sch || !window.dosesForDay) return null;
        const tk = dk(), all = (dosesForDay(sch, tk) || []).filter(d => SLOT[d.slot]);
        const ticks = (sch.ticks && sch.ticks[tk]) || {};
        const left = all.filter(d => !ticks[d.id]).sort((a, b) => SLOT[a.slot][0] - SLOT[b.slot][0]);
        const next = left[0] ? left.filter(d => d.slot === left[0].slot) : [];
        return { all, done: all.length - left.length, left, next, slot: left[0] && left[0].slot };
    }
    function when(slot) {
        const h = new Date(), at = new Date(); at.setHours(SLOT[slot][0], 0, 0, 0);
        const m = Math.round((at - h) / 60000);
        if (m > 60) return { cls: '', t: L(`in ${Math.floor(m / 60)} h ${m % 60} min`, `${Math.floor(m / 60)} മണി. ${m % 60} മിനി. കഴിഞ്ഞ്`) };
        if (m > 0) return { cls: 'soon', t: L(`in ${m} min`, `${m} മിനിറ്റിൽ`) };
        if (m > -60) return { cls: 'now', t: L('due now', 'ഇപ്പോൾ') };
        return { cls: 'late', t: L(`late by ${Math.round(-m / 60)} h`, `${Math.round(-m / 60)} മണിക്കൂർ വൈകി`) };
    }
    let undo = null;
    function tick(ids) {
        const sch = storeGet('neutrixSchedule'); if (!sch) return;
        const tk = dk(); sch.ticks = sch.ticks || {}; sch.ticks[tk] = sch.ticks[tk] || {};
        ids.forEach(id => { if (!sch.ticks[tk][id]) sch.ticks[tk][id] = new Date().toISOString(); });
        storeSet('neutrixSchedule', sch);
        if (window.NxFamily) { try { NxFamily.update(); } catch (e) {} }
        try { navigator.vibrate && navigator.vibrate([20, 40, 20]); } catch (e) {}
        undo = ids;
        toast(L('Marked as taken ✓', 'കഴിച്ചതായി രേഖപ്പെടുത്തി ✓'), L('Undo', 'തിരുത്തുക'), () => {
            const s2 = storeGet('neutrixSchedule'); if (!s2 || !undo) return;
            undo.forEach(id => { if (s2.ticks && s2.ticks[tk]) delete s2.ticks[tk][id]; });
            storeSet('neutrixSchedule', s2); undo = null; if (window.NxFamily) { try { NxFamily.update(); } catch (e) {} } render();
        });
    }
    const heal = () => (window.NxHeal ? NxHeal.today() : null);
    function water() { const v = window.storeGet && storeGet('neutrixFluid'); return ((v && v.days && v.days[dk()]) || []).reduce((s, e) => s + (e.ml || 0), 0); }
    function addWater() {
        const v = (window.storeGet && storeGet('neutrixFluid')) || { days: {} }; v.days = v.days || {};
        (v.days[dk()] = v.days[dk()] || []).push({ k: 'water', ml: 250, t: new Date().toISOString() });
        storeSet('neutrixFluid', v); if (window.NxFamily) { try { NxFamily.update(); } catch (e) {} }
        toast(L('💧 +250 ml water', '💧 +250 മില്ലി വെള്ളം'));
    }
    // next check-up date from the report ("### 07-12-2026 — Cardiology review")
    function checkup() {
        const r = window.storeGet && storeGet('neutrixReport'); if (!r) return null;
        const text = JSON.stringify(r).replace(/\\n/g, '\n');
        const re = /###\s*(?:📅\s*)?\**(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})\**\s*[—–-]\s*([^\n"\\]{2,60})/g;
        let m, best = null; const today = new Date(); today.setHours(0, 0, 0, 0);
        while ((m = re.exec(text))) {
            const d = new Date(+m[3], +m[2] - 1, +m[1]);
            if (d >= today && (!best || d < best.d)) best = { d, what: m[4].replace(/\*\*/g, '').trim() };
        }
        if (!best) return null;
        return { days: Math.round((best.d - today) / 86400000), what: best.what, date: best.d.toLocaleDateString(ML() ? 'ml-IN' : 'en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) };
    }
    let env = null;
    async function loadEnv() {
        try { if (window.NxEnv && NxEnv.hasPlace()) { const d = await NxEnv.load(false); env = { d, list: d ? NxEnv.alerts(d) : [] }; } } catch (e) {}
        if (layout() !== 'standard') paintEnvBits();
    }

    // ---------- Tools ----------
    const GROUPS = [
        { en: 'Understand', ml: 'മനസ്സിലാക്കുക', hue: ['#a855f7', '#22d3ee'], hrefs: ['summary.html', 'report.html', 'body3d.html', 'improvements.html', 'progress.html'] },
        { en: 'Medicines & care', ml: 'മരുന്നും പരിചരണവും', hue: ['#f472b6', '#fb923c'], hrefs: ['medplan.html', 'care.html', 'careflow.html', 'checkups.html'] },
        { en: 'Every day', ml: 'ദിവസവും', hue: ['#34d399', '#22d3ee'], hrefs: ['tracking.html', 'foodcheck.html', 'exercise.html'] },
        { en: 'Doctor & family', ml: 'ഡോക്ടറും കുടുംബവും', hue: ['#60a5fa', '#a78bfa'], hrefs: ['briefing.html', 'doctor-card.html', 'family.html'] }
    ];
    const pins = () => { try { return JSON.parse(ls.get(PINS, '[]')) || []; } catch (e) { return []; } };
    function tools() {
        const un = window.NX_UNLOCKED ? NX_UNLOCKED() : {};
        const p = pins();
        return (window.NX_TILES || []).filter(t => !t.needs || un[t.needs]).map(t => ({ href: t.href, icon: t.icon, ai: !!t.ai, title: (ML() ? t.ml : t.en)[0], desc: (ML() ? t.ml : t.en)[1], pin: p.includes(t.href) }))
            .sort((a, b) => (b.pin - a.pin));
    }
    const hueOf = href => (GROUPS.find(g => g.hrefs.includes(href)) || GROUPS[0]).hue;
    const frame = (t, size) => `<span class="nxdl-ic" style="--a:${hueOf(t.href)[0]};--b:${hueOf(t.href)[1]};${size ? `width:${size}px;height:${size}px` : ''}" aria-hidden="true">${t.icon}</span>`;
    const pinBtn = t => `<button type="button" class="nxdl-pin${t.pin ? ' on' : ''}" data-pin="${esc(t.href)}" aria-pressed="${t.pin}" aria-label="${esc(t.pin ? L(`Unpin ${t.title}`, `${t.title} പിൻ മാറ്റുക`) : L(`Pin ${t.title} to the top`, `${t.title} മുകളിൽ പിൻ ചെയ്യുക`))}">★</button>`;
    const search = () => `<label class="nxdl-search"><span class="sr">${esc(L('Find a tool', 'ടൂൾ തിരയുക'))}</span><input type="search" data-q placeholder="${esc(L('Find a tool…  ( / )', 'ടൂൾ തിരയുക…'))}" autocomplete="off"></label>`;

    // ---------- Pieces ----------
    const eyebrowH = () => eyebrow() ? `<p class="nxdl-eyebrow">${esc(eyebrow())}</p>` : '';
    const hello = (big) => `<h1 class="nxdl-hello${big ? ' big' : ''}">${esc(greeting())}, <i>${esc(firstName())}</i>.</h1>`;
    function healPill() {
        const t = heal(), tr = window.NxHeal ? NxHeal.trend() : null;
        if (!t) return `<button type="button" class="nxdl-pill" data-act="checkin"><span class="nxdl-pill-n">–</span><span>${esc(L('Check in for your Healing Score', 'ഹീലിങ് സ്കോറിന് ചെക്ക്-ഇൻ'))}</span></button>`;
        const b = NxHeal.band(t.s);
        return `<button type="button" class="nxdl-pill" data-act="checkin"><span class="nxdl-pill-n ${b.c}">${t.s}</span><span>${esc(L('Healing Score', 'ഹീലിങ് സ്കോർ'))}${tr != null && Math.abs(tr) >= 1 ? ` · ${tr > 0 ? L('up', 'കൂടി') : L('down', 'കുറഞ്ഞു')} ${Math.abs(tr)}` : ''}</span></button>`;
    }
    function doseCard(mode) {
        const d = doses();
        if (!d) return `<section class="nxdl-card nxdl-dose empty"><div class="nxdl-k">${esc(L('Medicines', 'മരുന്നുകൾ'))}</div><b>${esc(L('No medicine schedule yet', 'മരുന്ന് ഷെഡ്യൂൾ ഇല്ല'))}</b><p class="nxdl-muted">${esc(L('Upload your discharge report and it is made for you.', 'ഡിസ്ചാർജ് റിപ്പോർട്ട് അപ്‌ലോഡ് ചെയ്യുക.'))}</p><a class="nxdl-btn" href="summary.html">${esc(L('Upload report', 'റിപ്പോർട്ട് അപ്‌ലോഡ്'))}</a></section>`;
        if (!d.all.length) return `<section class="nxdl-card nxdl-dose empty"><div class="nxdl-k">${esc(L('Medicines', 'മരുന്നുകൾ'))}</div><b>${esc(L('No medicines today', 'ഇന്ന് മരുന്നില്ല'))}</b><p class="nxdl-muted">${esc(L('Your plan has nothing for today.', 'ഇന്നത്തേക്ക് പ്ലാനിൽ ഒന്നുമില്ല.'))}</p><a class="nxdl-btn ghost" href="medplan.html">${esc(L('Medicine plan', 'മരുന്ന് പ്ലാൻ'))}</a></section>`;
        if (!d.next.length) return `<section class="nxdl-card nxdl-dose done"><div class="nxdl-k">${esc(L('Medicines', 'മരുന്നുകൾ'))}</div><b>${esc(L('All done for today', 'ഇന്നത്തേത് കഴിഞ്ഞു'))} 🎉</b><p class="nxdl-muted">${esc(L(`${d.done} of ${d.all.length} doses taken`, `${d.all.length}-ൽ ${d.done} ഡോസ് കഴിച്ചു`))}</p>${segs(d)}</section>`;
        const w = when(d.slot), names = d.next.map(x => `${x.medicine}${x.strength ? ' ' + x.strength : ''}`).join(' · ');
        const how = [...new Set(d.next.map(x => x.dose).filter(Boolean))].join(' · ');
        const ids = esc(d.next.map(x => x.id).join(','));
        if (mode === 'wide') return `<section class="nxdl-card nxdl-dose wide ${w.cls}">
            <div class="nxdl-row"><span class="nxdl-k">${esc(L('Next medicine', 'അടുത്ത മരുന്ന്'))}</span><span class="nxdl-muted">${esc(L(`${d.done} of ${d.all.length} done today`, `ഇന്ന് ${d.all.length}-ൽ ${d.done}`))}</span></div>
            <div class="nxdl-dose-main"><div class="nxdl-time">${esc(SLOT[d.slot][ML() ? 2 : 1])}</div><div class="nxdl-grow"><b>${esc(names)}</b><span class="nxdl-muted">${esc(how || '')}${how ? ' · ' : ''}<em class="nxdl-when ${w.cls}">${esc(w.t)}</em></span></div>
            <button type="button" class="nxdl-btn go" data-tick="${ids}">${esc(L('I took them', 'കഴിച്ചു'))}</button></div>${segs(d)}</section>`;
        if (mode === 'mini') return `<section class="nxdl-card nxdl-dose mini ${w.cls}"><div class="nxdl-grow"><div class="nxdl-k green">${esc(L('Next', 'അടുത്തത്'))} · ${esc(SLOT[d.slot][ML() ? 2 : 1])} · <em class="nxdl-when ${w.cls}">${esc(w.t)}</em></div><b>${esc(names)}</b><span class="nxdl-muted">${esc(how)}${how ? ' · ' : ''}${esc(L(`${d.done} of ${d.all.length} done`, `${d.all.length}-ൽ ${d.done}`))}</span></div><button type="button" class="nxdl-btn go" data-tick="${ids}">${esc(L('Taken', 'കഴിച്ചു'))}</button></section>`;
        return `<section class="nxdl-card nxdl-dose ${w.cls}"><div class="nxdl-k green">${esc(L('Next', 'അടുത്തത്'))} · ${esc(SLOT[d.slot][ML() ? 2 : 1])} · <em class="nxdl-when ${w.cls}">${esc(w.t)}</em></div><b>${esc(names)}</b><span class="nxdl-muted">${esc(how || L(`${d.done} of ${d.all.length} done today`, `ഇന്ന് ${d.all.length}-ൽ ${d.done}`))}</span><button type="button" class="nxdl-btn go" data-tick="${ids}">${esc(L('I took them', 'കഴിച്ചു'))}</button>${segs(d)}</section>`;
    }
    const segs = d => `<div class="nxdl-segs" aria-label="${esc(L(`${d.done} of ${d.all.length} doses done`, `${d.all.length}-ൽ ${d.done} ഡോസ്`))}">${d.all.map((x, i) => `<i class="${i < d.done ? 'on' : ''}"></i>`).join('')}</div>`;
    function checkCard() {
        const t = heal();
        if (t) { const b = NxHeal.band(t.s); return `<section class="nxdl-card nxdl-check"><div class="nxdl-k purple">${esc(L('Check-in', 'ചെക്ക്-ഇൻ'))}</div><div class="nxdl-row"><b>${esc(b.t)}</b><span class="nxdl-score ${b.c}">${t.s}</span></div>
            <div class="nxdl-bars" aria-hidden="true">${NxHeal.week().map(x => `<i class="${x.v ? NxHeal.band(x.v.s).c : ''}" style="height:${x.v ? Math.max(12, x.v.s) : 8}%"></i>`).join('')}</div>
            <button type="button" class="nxdl-btn ghost" data-act="checkin">${esc(L('Change today', 'മാറ്റുക'))}</button></section>`; }
        return `<section class="nxdl-card nxdl-check"><div class="nxdl-k purple">${esc(L('Check-in', 'ചെക്ക്-ഇൻ'))}</div><b>${esc(L('How are you today?', 'ഇന്ന് എങ്ങനെയുണ്ട്?'))}</b><span class="nxdl-muted">${esc(L('Pain, energy, appetite · 1 minute', 'വേദന, ഊർജം, വിശപ്പ് · 1 മിനിറ്റ്'))}</span><button type="button" class="nxdl-btn ghost" data-act="checkin">${esc(L('Start', 'തുടങ്ങുക'))}</button></section>`;
    }
    function envCard() {
        const e = env && env.list && env.list[0], d = env && env.d;
        if (e) return `<section class="nxdl-card nxdl-env ${e.level}" data-env><div class="nxdl-k amber">${d && d.temp != null ? Math.round(d.temp) + '°C · ' : ''}${esc(L('Today', 'ഇന്ന്'))}</div><b>${esc(e.title)}</b><span class="nxdl-muted">${esc(e.text)}</span><a class="nxdl-btn ghost" href="care.html#careEnv">${esc(L('More', 'കൂടുതൽ'))}</a></section>`;
        if (d && d.temp != null) return `<section class="nxdl-card nxdl-env" data-env><div class="nxdl-k amber">${Math.round(d.temp)}°C · ${esc(L('Today', 'ഇന്ന്'))}</div><b>${esc(L('Weather looks fine', 'കാലാവസ്ഥ കുഴപ്പമില്ല'))}</b><span class="nxdl-muted">${esc(L('Nothing extra to take care of.', 'പ്രത്യേക ശ്രദ്ധ വേണ്ട.'))}</span><a class="nxdl-btn ghost" href="care.html">${esc(L('Warning signs', 'അപായ സൂചനകൾ'))}</a></section>`;
        return `<section class="nxdl-card nxdl-env" data-env><div class="nxdl-k amber">${esc(L('Stay safe', 'സുരക്ഷിതരായിരിക്കുക'))}</div><b>${esc(L('Warning signs', 'അപായ സൂചനകൾ'))}</b><span class="nxdl-muted">${esc(L('Know when to call 108. Set your town for weather tips.', '108 എപ്പോൾ വിളിക്കണം. കാലാവസ്ഥ നിർദ്ദേശങ്ങൾക്ക് പട്ടണം ചേർക്കുക.'))}</span><a class="nxdl-btn ghost" href="care.html">${esc(L('Open', 'തുറക്കുക'))}</a></section>`;
    }
    function stats() {
        const t = heal(), w = water(), c = checkup(), d = env && env.d;
        const stat = (k, v, sub, cls, extra) => `<div class="nxdl-stat ${cls || ''}"><div class="nxdl-k">${esc(k)}</div><div class="nxdl-stat-v">${v}</div><div class="nxdl-muted">${esc(sub || '')}</div>${extra || ''}</div>`;
        return `<div class="nxdl-stats">
            ${stat(L('Healing', 'ഹീലിങ്'), t ? `<span class="${NxHeal.band(t.s).c}-t">${t.s}</span>` : '–', t ? NxHeal.band(t.s).t : L('Not checked in', 'ചെക്ക്-ഇൻ ചെയ്തിട്ടില്ല'), 'click', `<button type="button" class="nxdl-cover" data-act="checkin" aria-label="${esc(L('Open check-in', 'ചെക്ക്-ഇൻ തുറക്കുക'))}"></button>`)}
            ${stat(L('Water', 'വെള്ളം'), (w ? String(+(w / 1000).toFixed(2)) : '0') + ' L', L('drinks today', 'ഇന്നത്തെ പാനീയം'), '', `<button type="button" class="nxdl-mini-add" data-act="water" aria-label="${esc(L('Add a glass of water', 'ഒരു ഗ്ലാസ് വെള്ളം ചേർക്കുക'))}">+</button>`)}
            ${stat(L('Weather', 'കാലാവസ്ഥ'), d && d.temp != null ? `<span class="amber-t">${Math.round(d.temp)}°C</span>` : '–', env && env.list && env.list[0] ? env.list[0].title : (d ? L('Nothing to worry', 'കുഴപ്പമില്ല') : L('Set your town in My Care', 'My Care-ൽ പട്ടണം ചേർക്കുക')), '', '')}
            ${stat(L('Check-up', 'പരിശോധന'), c ? (c.days === 0 ? L('Today', 'ഇന്ന്') : c.days === 1 ? L('Tomorrow', 'നാളെ') : L(`${c.days} days`, `${c.days} ദിവസം`)) : '–', c ? `${c.what} · ${c.date}` : L('None coming up', 'ഒന്നുമില്ല'), '', `<a class="nxdl-cover" href="checkups.html" aria-label="${esc(L('Open check-ups', 'പരിശോധനകൾ തുറക്കുക'))}"></a>`)}
        </div>`;
    }
    const slot = id => `<div class="nxdl-slot" data-slot="${id}"></div>`;

    // ---------- Layouts ----------
    function htmlToday() {
        const T = tools();
        return `<div class="nxdl nxdl-a">
            <div class="nxdl-head"><div>${eyebrowH()}${hello()}</div>${healPill()}</div>
            <p class="nxdl-sec">${esc(L('Today', 'ഇന്ന്'))}</p>
            <div class="nxdl-today">${doseCard()}${checkCard()}${envCard()}</div>
            ${slot('heal')}${slot('alerts')}
            <div class="nxdl-sec-row"><p class="nxdl-sec">${esc(L('Your recovery tools', 'നിങ്ങളുടെ ടൂളുകൾ'))}</p>${search()}</div>
            <div class="nxdl-grid4" data-tools>${T.map(t => `<div class="nxdl-tool" data-title="${esc((t.title + ' ' + t.desc).toLowerCase())}"><a href="${esc(t.href)}" class="nxdl-tool-a">${frame(t)}<b>${esc(t.title)}</b>${t.ai ? '<span class="nxdl-ai">AI</span>' : ''}</a>${pinBtn(t)}</div>`).join('')}</div>
            <p class="nxdl-none" hidden>${esc(L('No tool matches that.', 'അങ്ങനെ ഒരു ടൂൾ ഇല്ല.'))}</p>
        </div>`;
    }
    function htmlSplit() {
        const T = tools();
        return `<div class="nxdl nxdl-b">
            <div class="nxdl-center">${eyebrowH()}${hello(true)}</div>
            <div class="nxdl-cols">
                <div class="nxdl-main">${doseCard('wide')}${slot('heal')}${slot('alerts')}</div>
                <aside class="nxdl-side nxdl-card">
                    <div class="nxdl-row"><p class="nxdl-sec" style="margin:0">${esc(L('Your recovery tools', 'നിങ്ങളുടെ ടൂളുകൾ'))}</p><span class="nxdl-muted">${T.length}</span></div>
                    ${search()}
                    <div class="nxdl-list" data-tools>${T.map(t => `<div class="nxdl-li" data-title="${esc((t.title + ' ' + t.desc).toLowerCase())}"><a href="${esc(t.href)}">${frame(t, 36)}<span class="nxdl-grow"><b>${esc(t.title)}</b><small>${esc(t.desc)}</small></span>${t.ai ? '<span class="nxdl-ai">AI</span>' : ''}</a>${pinBtn(t)}</div>`).join('')}</div>
                    <p class="nxdl-none" hidden>${esc(L('No tool matches that.', 'അങ്ങനെ ഒരു ടൂൾ ഇല്ല.'))}</p>
                </aside>
            </div>
        </div>`;
    }
    function htmlGrouped() {
        const T = tools(), by = h => T.find(t => t.href === h);
        const pinned = T.filter(t => t.pin);
        const card = t => `<div class="nxdl-tool wide" data-title="${esc((t.title + ' ' + t.desc).toLowerCase())}"><a href="${esc(t.href)}" class="nxdl-tool-a">${frame(t)}<span class="nxdl-grow"><b>${esc(t.title)}${t.ai ? ' <span class="nxdl-ai">AI</span>' : ''}</b><small>${esc(t.desc)}</small></span></a>${pinBtn(t)}</div>`;
        return `<div class="nxdl nxdl-c">
            <div class="nxdl-head"><div>${eyebrowH()}${hello()}<p class="nxdl-muted" style="margin:6px 0 0">${esc(L('Small signals. Clear recovery.', 'ചെറിയ സൂചനകൾ. വ്യക്തമായ സുഖപ്രാപ്തി.'))}</p></div>${doseCard('mini')}</div>
            ${stats()}
            ${slot('heal')}${slot('alerts')}
            <div class="nxdl-sec-row"><span></span>${search()}</div>
            <div data-tools>
            ${pinned.length ? `<p class="nxdl-sec">★ ${esc(L('Pinned', 'പിൻ ചെയ്തവ'))}</p><div class="nxdl-grid3">${pinned.map(card).join('')}</div>` : ''}
            ${GROUPS.map(g => { const list = g.hrefs.map(by).filter(t => t && !t.pin); return list.length ? `<p class="nxdl-sec">${esc(ML() ? g.ml : g.en)}</p><div class="nxdl-grid3">${list.map(card).join('')}</div>` : ''; }).join('')}
            </div>
            <p class="nxdl-none" hidden>${esc(L('No tool matches that.', 'അങ്ങനെ ഒരു ടൂൾ ഇല്ല.'))}</p>
        </div>`;
    }

    // ---------- Mount / unmount ----------
    let home = null, healOpen = false;
    function heroCard() { const t = document.getElementById('toolTiles'); return t && t.closest('.ehr-card'); }
    function remember() {
        if (home) return;
        const card = heroCard();
        home = { card, anchor: card && card.querySelector('.section-title') };
    }
    const show = (el, on) => { if (el) el.style.display = on ? '' : 'none'; };
    function putBack() {
        // the moved pieces go back to where the standard dashboard has them: alerts, check-in, weather (before the tools title)
        const h = home && home.anchor; if (!h) return;
        ['dashAlerts', 'dashHeal', 'dashEnv'].forEach(id => { const el = document.getElementById(id); if (el) { h.before(el); show(el, true); } });
    }
    function moveIn(root) {
        const id = layout();
        const he = document.getElementById('dashHeal'), a = document.getElementById('dashAlerts'), en = document.getElementById('dashEnv');
        const sh = root.querySelector('[data-slot="heal"]'), sa = root.querySelector('[data-slot="alerts"]');
        if (sh && he) sh.appendChild(he);
        if (sa && a) sa.appendChild(a);
        if (sa && en) sa.appendChild(en);
        // today: the check-in and weather have their own cards (the full check-in opens from them)
        // grouped: the full check-in shows until today's is done, then opens from the Healing number
        if (id === 'today') { show(he, healOpen); show(en, false); }
        else if (id === 'grouped') show(he, healOpen || !heal());
        else show(he, true);
    }
    function render() {
        const card = heroCard(); if (!card) return;
        remember();
        const id = layout();
        let root = document.getElementById('nxDL');
        document.documentElement.dataset.dash = id;
        if (id === 'standard') {
            putBack();
            if (root) root.remove();
            card.style.display = '';
            document.querySelectorAll('.nx-hero, .dash-hero').forEach(x => x.style.display = '');
            pickInline();
            return;
        }
        if (!root) { root = document.createElement('div'); root.id = 'nxDL'; card.before(root); }
        card.style.display = 'none';
        document.querySelectorAll('.nx-hero, .dash-hero').forEach(x => x.style.display = 'none');
        const std = document.getElementById('nxdlStdPick'); if (std) std.innerHTML = '';
        const pos = window.scrollY, q = (root.querySelector('[data-q]') || {}).value || '';
        // pieces out first, so re-rendering never deletes them
        putBack();
        root.innerHTML = (id === 'today' ? htmlToday() : id === 'split' ? htmlSplit() : htmlGrouped()) + pickInlineHtml();
        moveIn(root);
        const inp = root.querySelector('[data-q]'); if (inp && q) { inp.value = q; filter(inp); }
        window.scrollTo(0, pos);
    }
    function switchTo(id) {
        ls.set(KEY, id);
        const go = () => { render(); };
        if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(go); else go();
        toast(L(`Dashboard design: ${LAYOUTS.find(x => x.id === id).en[0]}`, `ഡാഷ്ബോർഡ് ഡിസൈൻ: ${LAYOUTS.find(x => x.id === id).ml[0]}`));
    }

    // ---------- Picker ("Dashboard designs") ----------
    const preview = id => ({
        standard: '<i class="p-hero"></i><i class="p-row"></i><i class="p-g3"><b></b><b></b><b></b><b></b><b></b><b></b></i>',
        today: '<i class="p-head"></i><i class="p-g3 t"><b class="g"></b><b></b><b class="v"></b></i><i class="p-g4"><b></b><b></b><b></b><b></b><b></b><b></b><b></b><b></b></i>',
        split: '<i class="p-hero c"></i><i class="p-split"><b><u class="g"></u><u></u><u></u></b><b class="list"><u></u><u></u><u></u><u></u><u></u></b></i>',
        grouped: '<i class="p-head g"></i><i class="p-g4 s"><b></b><b></b><b></b><b></b></i><i class="p-g3 w"><b></b><b></b><b></b><b></b><b></b><b></b></i>'
    }[id]);
    function openPicker() {
        document.querySelectorAll('.nxdl-pick').forEach(x => x.remove());
        const cur = layout();
        const w = document.createElement('div'); w.className = 'nxdl-pick'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true'); w.setAttribute('aria-label', L('Dashboard designs', 'ഡാഷ്ബോർഡ് ഡിസൈനുകൾ'));
        w.innerHTML = `<div class="nxdl-pick-box"><div class="nxdl-row"><h2>${esc(L('Dashboard designs', 'ഡാഷ്ബോർഡ് ഡിസൈനുകൾ'))}</h2><button type="button" class="nxdl-x" aria-label="${esc(L('Close', 'അടയ്ക്കുക'))}">✕</button></div>
            <p class="nxdl-muted">${esc(L('Pick how your dashboard looks. Everything works the same in every design, and Standard is always here.', 'ഡാഷ്ബോർഡ് എങ്ങനെ കാണണമെന്ന് തിരഞ്ഞെടുക്കുക. എല്ലാ ഡിസൈനിലും എല്ലാം ഒരുപോലെ പ്രവർത്തിക്കും.'))}</p>
            <div class="nxdl-opts" role="radiogroup">${LAYOUTS.map(x => `<button type="button" role="radio" aria-checked="${x.id === cur}" class="nxdl-opt${x.id === cur ? ' on' : ''}" data-layout="${x.id}"><span class="nxdl-prev" aria-hidden="true">${preview(x.id)}</span><b>${esc((ML() ? x.ml : x.en)[0])}${x.id === cur ? ' ✓' : ''}</b><small>${esc((ML() ? x.ml : x.en)[1])}</small></button>`).join('')}</div></div>`;
        const close = () => { w.remove(); document.removeEventListener('keydown', key); };
        const key = e => { if (e.key === 'Escape') close(); };
        w.addEventListener('click', e => { if (e.target === w || e.target.closest('.nxdl-x')) return close(); const o = e.target.closest('[data-layout]'); if (o) { close(); switchTo(o.dataset.layout); } });
        document.addEventListener('keydown', key);
        document.body.appendChild(w);
        setTimeout(() => { const f = w.querySelector('.nxdl-opt.on'); f && f.focus(); }, 30);
    }
    function barButton() {
        const links = document.querySelector('#nxIssueBar .nx-ib-links'); if (!links) return;
        let b = links.querySelector('.nxdl-bar-btn');
        if (!b) { b = document.createElement('a'); b.href = '#'; b.className = 'nxdl-bar-btn'; b.addEventListener('click', e => { e.preventDefault(); openPicker(); }); links.prepend(b); }
        b.textContent = '🎨 ' + L('Dashboard designs', 'ഡാഷ്ബോർഡ് ഡിസൈൻ');
    }
    // the phone app hides the issue bar: a small chip at the top of the dashboard instead
    const pickInlineHtml = () => `<div class="nxdl-pick-inline"><button type="button" data-act="picker">🎨 ${esc(L('Dashboard designs', 'ഡാഷ്ബോർഡ് ഡിസൈൻ'))}</button></div>`;
    function pickInline() {
        const card = heroCard(); if (!card) return;
        let c = document.getElementById('nxdlStdPick');
        if (!c) { c = document.createElement('div'); c.id = 'nxdlStdPick'; card.before(c); }
        c.innerHTML = pickInlineHtml();
    }

    // ---------- Clicks, search, keys ----------
    document.addEventListener('click', e => {
        const t = e.target.closest('[data-tick],[data-act],[data-pin]'); if (!t || !t.closest('#nxDL, #nxdlStdPick')) return;
        if (t.dataset.tick) { const card = t.closest('.nxdl-dose'); if (card) card.classList.add('nxdl-done-anim'); t.disabled = true; tick(t.dataset.tick.split(',')); setTimeout(render, 450); return; }
        if (t.dataset.pin) { e.preventDefault(); const p = pins(), h = t.dataset.pin; const n = p.includes(h) ? p.filter(x => x !== h) : [h, ...p].slice(0, 6); ls.set(PINS, JSON.stringify(n)); render(); return; }
        const a = t.dataset.act;
        if (a === 'picker') return openPicker();
        if (a === 'water') { addWater(); render(); return; }
        if (a === 'checkin') {
            const he = document.getElementById('dashHeal'); if (!he) return;
            healOpen = true;
            if (heal() && window.NxHeal) NxHeal.edit();
            show(he, true);
            he.scrollIntoView({ behavior: 'smooth', block: 'center' });
            he.classList.add('nxdl-flash'); setTimeout(() => he.classList.remove('nxdl-flash'), 1200);
        }
    });
    function filter(inp) {
        const root = inp.closest('.nxdl'); if (!root) return;
        const q = inp.value.trim().toLowerCase(); let n = 0;
        root.querySelectorAll('[data-tools] [data-title]').forEach(el => { const ok = !q || el.dataset.title.includes(q); el.hidden = !ok; if (ok) n++; });
        root.querySelectorAll('[data-tools] .nxdl-sec').forEach(s => { const g = s.nextElementSibling; s.hidden = !!q && g && ![...g.children].some(c => !c.hidden); if (g) g.hidden = s.hidden; });
        const none = root.querySelector('.nxdl-none'); if (none) none.hidden = n > 0;
    }
    document.addEventListener('input', e => { if (e.target.matches && e.target.matches('#nxDL [data-q]')) filter(e.target); });
    document.addEventListener('keydown', e => {
        if (e.target.matches && e.target.matches('#nxDL [data-q]')) { if (e.key === 'Enter') { const a = e.target.closest('.nxdl').querySelector('[data-tools] [data-title]:not([hidden]) a'); if (a) location.href = a.href; } if (e.key === 'Escape') { e.target.value = ''; filter(e.target); } return; }
        if (e.key === '/' && !/input|textarea|select/i.test((e.target.tagName || '')) && !e.target.isContentEditable) { const i = document.querySelector('#nxDL [data-q]'); if (i) { e.preventDefault(); i.focus(); } }
    });

    // ---------- Toast ----------
    function toast(text, act, fn) {
        document.querySelectorAll('.nxdl-toast').forEach(x => x.remove());
        const d = document.createElement('div'); d.className = 'nxdl-toast'; d.setAttribute('role', 'status');
        d.innerHTML = `<span></span>${act ? '<button type="button"></button>' : ''}`;
        d.querySelector('span').textContent = text;
        if (act) { const b = d.querySelector('button'); b.textContent = act; b.onclick = () => { d.remove(); fn && fn(); }; }
        document.body.appendChild(d); setTimeout(() => d.remove(), act ? 6000 : 2600);
    }

    function paintEnvBits() {
        const root = document.getElementById('nxDL'); if (!root) return;
        const old = root.querySelector('[data-env]'); if (old) old.outerHTML = envCard();
        if (layout() === 'grouped') { const s = root.querySelector('.nxdl-stats'); if (s) s.outerHTML = stats(); }
    }

    // ---------- Look (light and dark use the page's own colour variables) ----------
    const css = `
    #nxDL { --c-card: var(--bg-card, #fff); --c-line: var(--border-color, #e5e3df); --c-text: var(--text-primary, #191919); --c-sub: var(--text-secondary, #5c5a55); --c-mute: var(--text-muted, #999690); --c-pill: var(--pill-bg, #f1efea);
        --g: #059669; --g-bg: rgba(16,185,129,.10); --g-line: rgba(16,185,129,.35); --p: #7c3aed; --p-bg: rgba(124,58,237,.07); --p-line: rgba(124,58,237,.28); --a: #b45309; --a-bg: rgba(245,158,11,.10); --a-line: rgba(245,158,11,.35);
        max-width: 1120px; margin: 0 auto 26px; color: var(--c-text); }
    [data-theme="dark"] #nxDL { --g: #34d399; --g-bg: #0f2a20; --g-line: #14532d; --p: #a78bfa; --p-bg: #15132a; --p-line: #312e81; --a: #fbbf24; --a-bg: #1d1708; --a-line: #4a3a10; }
    #nxDL *, .nxdl-pick * { box-sizing: border-box; }
    .nxdl { animation: nxdlIn .35s ease both; }
    @keyframes nxdlIn { from { opacity: 0; transform: translateY(8px); } }
    .nxdl-eyebrow { margin: 0; font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: var(--c-mute); font-weight: 800; }
    .nxdl-hello { margin: 6px 0 0; font-family: Georgia, 'Times New Roman', serif; font-weight: 400; font-size: clamp(32px, 4.4vw, 46px); line-height: 1.08; color: var(--c-text); }
    .nxdl-hello.big { font-size: clamp(34px, 5vw, 50px); }
    .nxdl-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 14px; }
    .nxdl-c .nxdl-head { align-items: stretch; }
    .nxdl-center { text-align: center; margin-bottom: 26px; }
    .nxdl-sec { margin: 26px 0 10px; font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: var(--c-mute); font-weight: 800; }
    .nxdl-sec-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
    .nxdl-sec-row .nxdl-sec { margin-bottom: 0; } .nxdl-sec-row { margin: 26px 0 10px; } .nxdl-sec-row .nxdl-sec { margin-top: 0; }
    .nxdl-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
    .nxdl-grow { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .nxdl-muted { color: var(--c-sub); font-size: 13.5px; }
    .nxdl-k { font-size: 11.5px; font-weight: 800; letter-spacing: .6px; text-transform: uppercase; color: var(--c-mute); }
    .nxdl-k.green { color: var(--g); } .nxdl-k.purple { color: var(--p); } .nxdl-k.amber { color: var(--a); }
    .nxdl-card { background: var(--c-card); border: 1px solid var(--c-line); border-radius: 20px; padding: 18px; display: flex; flex-direction: column; gap: 6px; transition: transform .2s ease, box-shadow .2s ease, border-color .2s; }
    .nxdl-card b { font-size: 16.5px; }
    .nxdl-btn { align-self: flex-start; margin-top: 8px; border: 1px solid var(--c-line); background: transparent; color: var(--c-text); border-radius: 999px; padding: 9px 18px; font-size: 14px; font-weight: 700; line-height: 1.1; font-family: inherit; cursor: pointer; text-decoration: none; transition: transform .15s; }
    .nxdl-btn:hover { transform: translateY(-1px); } .nxdl-btn:active { transform: scale(.97); }
    .nxdl-btn.go { background: #10b981; border-color: #10b981; color: #052e1f; box-shadow: 0 6px 18px rgba(16,185,129,.28); }
    .nxdl-dose { background: var(--g-bg); border-color: var(--g-line); }
    .nxdl-dose.late { background: var(--a-bg); border-color: var(--a-line); } .nxdl-dose.late .nxdl-btn.go { background: #f59e0b; border-color: #f59e0b; color: #2a1700; }
    .nxdl-dose.empty, .nxdl-dose.done { background: var(--c-card); border-color: var(--c-line); }
    .nxdl-when { font-style: normal; font-weight: 800; } .nxdl-when.now { color: var(--g); } .nxdl-when.soon { color: var(--g); } .nxdl-when.late { color: var(--a); }
    .nxdl-dose.now { animation: nxdlGlow 2.4s ease-in-out infinite; }
    @keyframes nxdlGlow { 50% { box-shadow: 0 0 0 6px rgba(16,185,129,.12); } }
    .nxdl-done-anim { animation: nxdlDone .45s ease forwards !important; }
    @keyframes nxdlDone { 40% { transform: scale(1.02); } 100% { transform: scale(.98); opacity: .4; } }
    .nxdl-segs { display: flex; gap: 4px; margin-top: 10px; } .nxdl-segs i { flex: 1; height: 6px; border-radius: 4px; background: var(--c-line); } .nxdl-segs i.on { background: #10b981; }
    .nxdl-check { background: var(--c-card); } .nxdl-env { background: var(--p-bg); border-color: var(--p-line); }
    .nxdl-env.amber, .nxdl-env.red { background: var(--a-bg); border-color: var(--a-line); }
    .nxdl-score { min-width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; font-weight: 800; background: var(--g-bg); color: var(--g); }
    .nxdl-bars { display: flex; gap: 4px; align-items: flex-end; height: 34px; } .nxdl-bars i { flex: 1; border-radius: 4px; background: var(--c-line); }
    .nxdl-bars .good { background: #10b981; } .nxdl-bars .ok { background: #3b82f6; } .nxdl-bars .low { background: #f59e0b; } .nxdl-bars .bad { background: #ef4444; }
    .nxdl-score.ok, .nxdl-pill-n.ok { color: #3b82f6; background: rgba(59,130,246,.14); } .nxdl-score.low, .nxdl-pill-n.low { color: #d97706; background: rgba(245,158,11,.15); } .nxdl-score.bad, .nxdl-pill-n.bad { color: #ef4444; background: rgba(239,68,68,.14); }
    .nxdl-pill { display: flex; align-items: center; gap: 10px; background: var(--c-card); border: 1px solid var(--c-line); border-radius: 999px; padding: 6px 16px 6px 6px; color: var(--c-sub); font-size: 13.5px; font-weight: 600; font-family: inherit; cursor: pointer; }
    .nxdl-pill-n { width: 42px; height: 42px; border-radius: 50%; display: grid; place-items: center; font-weight: 800; font-size: 16px; background: var(--g-bg); color: var(--g); }
    .nxdl-today { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
    .nxdl-today .nxdl-card:hover, .nxdl-tool:hover, .nxdl-stat:hover { transform: translateY(-2px); box-shadow: 0 10px 30px rgba(0,0,0,.08); }
    .nxdl-slot:empty { display: none; } .nxdl-slot { margin-top: 14px; } .nxdl-slot #dashHeal { margin: 0; }
    .nxdl-slot #dashAlerts > * { margin-top: 0; } .nxdl-slot .db-head { display: none; } .nxdl-card p { margin: 0; }
    .nxdl-li b { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 14.5px; }
    .nxdl-li small { display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; }
    .nxdl-flash { animation: nxdlFlash 1.2s ease; } @keyframes nxdlFlash { 30% { box-shadow: 0 0 0 4px rgba(124,58,237,.35); border-radius: 22px; } }
    .nxdl-search { position: relative; } .nxdl-search input { width: min(280px, 100%); padding: 10px 14px; border-radius: 999px; border: 1px solid var(--c-line); background: var(--c-card); color: var(--c-text); font-size: 14px; font-weight: 500; font-family: inherit; }
    .nxdl-search input:focus { outline: 2px solid #8b5cf6; outline-offset: 1px; }
    .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
    .nxdl-grid4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
    .nxdl-grid3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
    .nxdl-tool { position: relative; background: var(--c-card); border: 1px solid var(--c-line); border-radius: 18px; transition: transform .2s, box-shadow .2s, border-color .2s; }
    .nxdl-tool:hover { border-color: #8b5cf6; }
    .nxdl-tool-a { display: flex; flex-direction: column; gap: 12px; padding: 16px; color: var(--c-text) !important; text-decoration: none; height: 100%; }
    .nxdl-tool.wide .nxdl-tool-a { flex-direction: row; align-items: center; }
    .nxdl-tool b { font-size: 15px; } .nxdl-tool small, .nxdl-li small { color: var(--c-sub); font-size: 12.5px; }
    .nxdl-ic { width: 42px; height: 42px; border-radius: 12px; flex: none; display: grid; place-items: center; font-size: 20px; border: 2px solid transparent; background: linear-gradient(var(--c-card), var(--c-card)) padding-box, linear-gradient(135deg, var(--a), var(--b)) border-box; }
    .nxdl-ai { display: inline-block; padding: 2px 7px; border-radius: 8px; font-size: 10px; font-weight: 800; color: #fff; background: linear-gradient(90deg, #a855f7, #3b82f6); vertical-align: middle; }
    .nxdl-tool .nxdl-ai { position: absolute; left: 66px; top: 28px; } .nxdl-tool.wide .nxdl-ai { position: static; }
    .nxdl-pin { position: absolute; top: 10px; right: 10px; width: 32px; height: 32px; border-radius: 50%; border: 0; background: transparent; color: var(--c-mute); font-size: 16px; cursor: pointer; opacity: 0; transition: opacity .2s, color .2s; }
    .nxdl-tool:hover .nxdl-pin, .nxdl-li:hover .nxdl-pin, .nxdl-pin:focus-visible, .nxdl-pin.on { opacity: 1; } .nxdl-pin.on { color: #f59e0b; }
    @media (hover: none) { .nxdl-pin { opacity: .6; } }
    .nxdl-none { color: var(--c-sub); padding: 10px 2px; }
    .nxdl-cols { display: flex; flex-wrap: wrap; gap: 20px; align-items: flex-start; }
    .nxdl-main { flex: 999 1 520px; min-width: 0; display: flex; flex-direction: column; gap: 14px; } .nxdl-main .nxdl-slot { margin-top: 0; }
    .nxdl-side { flex: 1 1 300px; max-width: 400px; gap: 10px; position: sticky; top: 16px; }
    .nxdl-side .nxdl-search input { width: 100%; }
    .nxdl-list { display: flex; flex-direction: column; max-height: 640px; overflow: auto; }
    .nxdl-li { position: relative; border-bottom: 1px solid var(--c-line); } .nxdl-li:last-child { border-bottom: 0; }
    .nxdl-li a { display: flex; align-items: center; gap: 12px; padding: 10px 40px 10px 4px; color: var(--c-text) !important; text-decoration: none; border-radius: 12px; transition: background .15s; }
    .nxdl-li a:hover { background: var(--c-pill); } .nxdl-li .nxdl-pin { top: 50%; transform: translateY(-50%); }
    .nxdl-dose.wide b { font-size: 17px; }
    .nxdl-dose-main { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; margin-top: 6px; } .nxdl-dose-main .nxdl-btn { margin-top: 0; padding: 13px 24px; font-size: 15px; }
    .nxdl-time { font-family: Georgia, serif; font-size: 42px; line-height: 1; }
    .nxdl-dose.mini { flex-direction: row; align-items: center; gap: 14px; flex: 0 1 460px; } .nxdl-dose.mini .nxdl-btn { margin: 0; align-self: center; }
    .nxdl-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-top: 18px; }
    .nxdl-stat { position: relative; background: var(--c-card); border: 1px solid var(--c-line); border-radius: 16px; padding: 14px 16px; transition: transform .2s, box-shadow .2s; }
    .nxdl-stat-v { font-size: 26px; font-weight: 800; margin: 2px 0; } .nxdl-stat .nxdl-muted { font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .good-t { color: var(--g); } .ok-t { color: #3b82f6; } .low-t { color: #d97706; } .bad-t { color: #ef4444; } .amber-t { color: var(--a); }
    .nxdl-cover { position: absolute; inset: 0; border: 0; background: transparent; border-radius: 16px; cursor: pointer; }
    .nxdl-mini-add { position: absolute; right: 10px; top: 10px; width: 34px; height: 34px; border-radius: 50%; border: 1px solid var(--c-line); background: var(--c-pill); color: var(--c-text); font-size: 18px; font-weight: 700; cursor: pointer; z-index: 1; }
    .nxdl-mini-add:active { transform: scale(.9); }
    .nxdl-pick-inline { display: flex; justify-content: flex-end; margin: -6px 0 8px; } #nxDL .nxdl-pick-inline { margin: 16px 0 0; justify-content: center; }
    .nxdl-pick-inline button { border: 1px dashed var(--border-color, #ccc); background: transparent; color: var(--text-secondary, #666); border-radius: 999px; padding: 7px 14px; font-size: 12.5px; font-weight: 600; font-family: inherit; cursor: pointer; }
    html:not(.nx-app-ui) #nxdlStdPick { display: none; }
    .nxdl-bar-btn { cursor: pointer; }
    .nxdl-pick { position: fixed; inset: 0; z-index: 10060; background: rgba(0,0,0,.5); display: flex; align-items: center; justify-content: center; padding: 14px; animation: nxdlFade .2s ease; }
    @keyframes nxdlFade { from { opacity: 0; } }
    .nxdl-pick-box { width: 100%; max-width: 760px; max-height: calc(100vh - 28px); overflow: auto; background: var(--bg-card, #fff); color: var(--text-primary, #111); border: 1px solid var(--border-color, #e5e3df); border-radius: 26px; padding: 22px; animation: nxdlIn .3s ease; }
    .nxdl-pick h2 { margin: 0; font-family: Georgia, serif; font-weight: 400; font-size: 28px; }
    .nxdl-pick .nxdl-muted { color: var(--text-secondary, #666); margin: 6px 0 14px; display: block; }
    .nxdl-x { width: 38px; height: 38px; border-radius: 50%; border: 0; background: var(--pill-bg, #eee); color: inherit; font-size: 16px; cursor: pointer; }
    .nxdl-opts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
    .nxdl-opt { text-align: left; border: 2px solid var(--border-color, #e5e3df); background: transparent; color: inherit; border-radius: 18px; padding: 12px; cursor: pointer; font-family: inherit; display: flex; flex-direction: column; gap: 4px; transition: border-color .2s, transform .2s; }
    .nxdl-opt:hover { transform: translateY(-2px); border-color: #8b5cf6; } .nxdl-opt.on { border-color: #10b981; }
    .nxdl-opt b { font-size: 15.5px; } .nxdl-opt small { color: var(--text-secondary, #666); font-size: 12.5px; }
    .nxdl-prev { display: flex; flex-direction: column; gap: 5px; height: 118px; padding: 10px; border-radius: 12px; background: var(--bg-page, #f6f5f1); margin-bottom: 6px; overflow: hidden; }
    .nxdl-prev i { display: flex; gap: 5px; } .nxdl-prev b, .nxdl-prev u { flex: 1; border-radius: 4px; background: var(--border-color, #ddd); display: block; }
    .nxdl-prev .p-hero { height: 16px; width: 60%; margin: 0 auto; border-radius: 4px; background: var(--border-color, #ddd); } .nxdl-prev .p-hero.c { margin: 0 auto; }
    .nxdl-prev .p-row { height: 12px; border-radius: 4px; background: rgba(16,185,129,.35); }
    .nxdl-prev .p-g3 { flex-wrap: wrap; flex: 1; } .nxdl-prev .p-g3 b { flex: 0 0 calc(33.3% - 4px); height: 22px; }
    .nxdl-prev .p-g3.t b { height: 30px; } .nxdl-prev .p-g3.w b { height: 16px; }
    .nxdl-prev .p-g4 { flex-wrap: wrap; flex: 1; } .nxdl-prev .p-g4 b { flex: 0 0 calc(25% - 4px); height: 14px; } .nxdl-prev .p-g4.s b { height: 16px; flex: 1; }
    .nxdl-prev .p-head { height: 14px; width: 70%; border-radius: 4px; background: var(--border-color, #ddd); } .nxdl-prev .p-head.g { width: 100%; background: linear-gradient(90deg, var(--border-color, #ddd) 55%, rgba(16,185,129,.4) 55%); }
    .nxdl-prev .p-split { flex: 1; } .nxdl-prev .p-split > b { background: transparent; display: flex; flex-direction: column; gap: 5px; } .nxdl-prev .p-split > b:first-child { flex: 2; } .nxdl-prev .p-split u { flex: 1; } .nxdl-prev .p-split .list { border: 1px solid var(--border-color, #ddd); border-radius: 6px; padding: 4px; } .nxdl-prev .p-split .list u { height: 6px; flex: none; }
    .nxdl-prev .g { background: rgba(16,185,129,.45) !important; } .nxdl-prev .v { background: rgba(124,58,237,.35) !important; }
    .nxdl-toast { position: fixed; left: 50%; bottom: calc(24px + env(safe-area-inset-bottom, 0px)); transform: translateX(-50%); z-index: 10070; display: flex; align-items: center; gap: 14px; background: #111827; color: #fff; padding: 12px 14px 12px 18px; border-radius: 16px; font: 600 14px/1.3 -apple-system, 'Segoe UI', Roboto, sans-serif; box-shadow: 0 14px 40px rgba(0,0,0,.35); animation: nxdlIn .25s ease; }
    html.nx-app-ui .nxdl-toast { bottom: calc(96px + env(safe-area-inset-bottom, 0px)); }
    .nxdl-toast button { border: 0; background: #fff; color: #111827; border-radius: 10px; padding: 7px 12px; font-weight: 800; cursor: pointer; }
    @media (max-width: 900px) { .nxdl-grid4 { grid-template-columns: repeat(3, minmax(0, 1fr)); } .nxdl-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @media (max-width: 720px) { .nxdl-today { grid-template-columns: 1fr; } .nxdl-grid3 { grid-template-columns: 1fr; } .nxdl-grid4 { grid-template-columns: repeat(2, minmax(0, 1fr)); } .nxdl-side { position: static; max-width: none; } .nxdl-opts { grid-template-columns: 1fr; } .nxdl-dose.mini { flex-basis: 100%; } }
    @media (prefers-reduced-motion: reduce) { .nxdl, .nxdl-dose.now, .nxdl-pick, .nxdl-pick-box { animation: none !important; } }
    ::view-transition-old(root), ::view-transition-new(root) { animation-duration: .3s; }`;

    function boot() {
        const st = document.createElement('style'); st.id = 'nxdl-css'; st.textContent = css; document.head.appendChild(st);
        render();
        barButton();
        let n = 0; const iv = setInterval(() => { barButton(); if (layout() !== 'standard' && !document.getElementById('nxDL')) render(); if (++n > 12) clearInterval(iv); }, 500);
        loadEnv();
        setInterval(() => { if (layout() !== 'standard' && !document.querySelector('#nxDL [data-q]:focus')) render(); }, 60000);   // countdowns
        document.addEventListener('neutrix:langchange', () => setTimeout(() => { render(); barButton(); }, 0));
        document.addEventListener('neutrix:healing', () => { if (layout() !== 'standard') { healOpen = false; render(); } });
        addEventListener('storage', e => { if (e.key && /neutrixSchedule|neutrixHealing|neutrixFluid|nxDashLayout|nxToolPins/.test(e.key)) render(); });
    }
    if (location.hash === '#designs') setTimeout(openPicker, 900);      // from Settings
    window.NxDashLayouts = { open: openPicker, set: switchTo, get: layout, list: () => LAYOUTS.map(x => x.id) };
    // after the page's own dashboard script has drawn the tools
    if (document.readyState === 'complete') setTimeout(boot, 50); else addEventListener('load', () => setTimeout(boot, 50));
})();
