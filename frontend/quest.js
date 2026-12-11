// =====================================================
// quest.js: Medicine Quest, a game for taking medicines on time (made for your age).
//  • Every dose ticked = XP (+10), a whole day done = +25 bonus. Levels, a streak of perfect days, badges, a weekly challenge.
//  • A buddy that grows with you, chosen by age: children raise a pet (egg → chick → bird → owl → eagle → phoenix),
//    teens collect XP and power-ups, adults grow a garden (seed → tree), Elder mode keeps it calm (stars and a big streak).
//  • "Today's quest": the doses due now with one-tap "Taken" (the same ticks as My Medicine Schedule), a little
//    celebration for each one, and the buddy's mood (happy when today's doses are done, sleepy if yesterday was missed).
// Reads/writes the real schedule ('neutrixSchedule' ticks), so it always matches the medicine checklist.
// =====================================================
(function () {
    const app = document.getElementById('qsApp');
    const ml = () => window.neutrixLang === 'Malayalam';
    const L = (en, m) => (ml() && m ? m : en);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const sch = () => (window.storeGet && storeGet('neutrixSchedule')) || null;
    const today = () => dayKey(new Date());

    // ---------- the numbers (from the real ticks) ----------
    function days() {
        const s = sch();
        if (!s || !window.dosesForDay) return [];
        const start = s.startDate || today(), out = [];
        for (let k = start, n = 0; k <= today() && n < 400; k = dayKeyShift(k, 1), n++) {
            const doses = dosesForDay(s, k), ticks = (s.ticks && s.ticks[k]) || {};
            const taken = doses.filter(d => ticks[d.id]);
            out.push({ k, due: doses.length, taken: taken.length, doses, ticks });
        }
        return out;
    }
    function stats() {
        const d = days();
        let xp = 0, perfect = 0, best = 0, run = 0, comeback = false, missedBefore = false, morning = 0;
        d.forEach(x => {
            xp += x.taken * 10;
            const full = x.due && x.taken === x.due;
            if (full) { xp += 25; perfect++; run++; best = Math.max(best, run); if (missedBefore) comeback = true; }
            else if (x.k !== today()) { run = 0; if (x.due) missedBefore = true; }
            const am = x.doses.filter(z => (z.slot || '') === 'morning');
            if (am.length && am.every(z => x.ticks[z.id])) morning++;
        });
        // the streak: perfect days up to yesterday, plus today if it's done
        let streak = 0;
        for (let i = d.length - 1; i >= 0; i--) {
            const x = d[i], full = x.due && x.taken === x.due;
            if (x.k === today() && !full) continue;
            if (full) streak++; else break;
        }
        const level = Math.floor(Math.sqrt(xp / 60)) + 1;
        const lvlXp = l => (l - 1) * (l - 1) * 60;
        const doses = d.reduce((a, x) => a + x.taken, 0);
        const t = d.find(x => x.k === today()) || { due: 0, taken: 0, doses: [], ticks: {} };
        const y = d.find(x => x.k === dayKeyShift(today(), -1));
        const week = d.filter(x => x.k > dayKeyShift(today(), -7));
        const weekPerfect = week.filter(x => x.due && x.taken === x.due).length;
        const tracked = ((window.storeGet && storeGet('neutrixTracker')) || []).length;
        return { xp, level, from: lvlXp(level), to: lvlXp(level + 1), streak, best: Math.max(best, streak), perfect, doses, today: t, yesterdayMissed: !!(y && y.due && y.taken < y.due), weekPerfect, comeback, morning, tracked };
    }
    const BADGES = [
        ['first', '💊', 'First dose', 'ആദ്യ ഡോസ്', s => s.doses >= 1],
        ['perfect', '🌟', 'Perfect day', 'പൂർണ ദിവസം', s => s.perfect >= 1],
        ['s3', '🔥', '3-day streak', '3 ദിവസം', s => s.best >= 3],
        ['s7', '⚡', '7-day streak', '7 ദിവസം', s => s.best >= 7],
        ['s14', '🏆', '14-day streak', '14 ദിവസം', s => s.best >= 14],
        ['s30', '👑', '30-day streak', '30 ദിവസം', s => s.best >= 30],
        ['d50', '🎯', '50 doses', '50 ഡോസ്', s => s.doses >= 50],
        ['d100', '💯', '100 doses', '100 ഡോസ്', s => s.doses >= 100],
        ['early', '🌅', 'Early bird (5 mornings)', 'അതിരാവിലെ', s => s.morning >= 5],
        ['back', '💪', 'Comeback', 'തിരിച്ചുവരവ്', s => s.comeback],
        ['track', '📊', 'Health tracker (3 logs)', 'ട്രാക്കർ', s => s.tracked >= 3],
        ['week', '🗓️', 'Perfect week', 'പൂർണ ആഴ്ച', s => s.weekPerfect >= 7]
    ];

    // ---------- who is playing ----------
    function mode() {
        try { if (localStorage.getItem('neutrixElder') === '1') return 'elder'; } catch (e) {}
        let age = null;
        try { const p = JSON.parse(localStorage.getItem('neutrix_hospital_profile') || '{}') || {}; if (p.dob) age = Math.floor((Date.now() - new Date(p.dob)) / 31557600000); } catch (e) {}
        if (age != null && age < 13) return 'kid';
        if (age != null && age < 18) return 'teen';
        if (age != null && age >= 70) return 'elder';
        return 'adult';
    }
    const BUDDY = {
        kid: [['🥚', 'Egg', 'മുട്ട'], ['🐣', 'Hatchling', 'കുഞ്ഞ്'], ['🐥', 'Chick', 'കോഴിക്കുഞ്ഞ്'], ['🐦', 'Bird', 'പക്ഷി'], ['🦉', 'Wise owl', 'മൂങ്ങ'], ['🦅', 'Eagle', 'പരുന്ത്'], ['🐉', 'Dragon', 'ഡ്രാഗൺ']],
        teen: [['🛸', 'Rookie', 'തുടക്കക്കാരൻ'], ['🚀', 'Launcher', 'ലോഞ്ചർ'], ['🛰️', 'Orbiter', 'ഓർബിറ്റർ'], ['🌙', 'Moonwalker', 'ചന്ദ്രയാത്രി'], ['🪐', 'Explorer', 'പര്യവേക്ഷകൻ'], ['🌌', 'Galaxy hero', 'ഗാലക്സി ഹീറോ']],
        adult: [['🌱', 'Seed', 'വിത്ത്'], ['🌿', 'Sprout', 'മുള'], ['🪴', 'Young plant', 'ചെടി'], ['🌸', 'In bloom', 'പൂവിട്ടു'], ['🌳', 'Strong tree', 'വൃക്ഷം'], ['🌴', 'Mighty palm', 'തെങ്ങ്']],
        elder: [['⭐', 'Star', 'നക്ഷത്രം'], ['🌟', 'Bright star', 'തിളങ്ങും നക്ഷത്രം'], ['✨', 'Shining', 'തിളക്കം'], ['🌞', 'Sunshine', 'സൂര്യപ്രകാശം'], ['🌈', 'Rainbow', 'മഴവില്ല്']]
    };
    const buddy = (m, level) => { const b = BUDDY[m]; return b[Math.min(b.length - 1, Math.floor((level - 1) / 2))]; };

    // ---------- look ----------
    const css = `
    .qs-main { grid-template-columns: 1fr !important; max-width: 1000px; margin: 0 auto; }
    #qsApp { padding: clamp(14px, 3vw, 28px) !important; overflow: hidden; }
    .qs-hero { position: relative; display: grid; grid-template-columns: auto 1fr; gap: 18px; align-items: center; padding: 22px; border-radius: 28px; color: #fff; overflow: hidden;
        background: radial-gradient(130% 140% at 0% 0%, #f59e0b 0%, #ec4899 45%, #7c3aed 100%); box-shadow: 0 20px 44px rgba(236, 72, 153, .3); }
    .qs-hero.adult { background: radial-gradient(130% 140% at 0% 0%, #22c55e 0%, #14b8a6 45%, #0f766e 100%); box-shadow: 0 20px 44px rgba(20, 184, 166, .3); }
    .qs-hero.teen { background: radial-gradient(130% 140% at 0% 0%, #06b6d4 0%, #6366f1 50%, #1e1b4b 100%); }
    .qs-hero.elder { background: radial-gradient(130% 140% at 0% 0%, #f59e0b 0%, #d97706 50%, #92400e 100%); }
    .qs-buddy { position: relative; width: 130px; height: 130px; border-radius: 36px; display: grid; place-items: center; font-size: 76px; background: rgba(255, 255, 255, .18); backdrop-filter: blur(6px); }
    .qs-buddy .e { animation: qsBob 2.6s ease-in-out infinite; display: inline-block; }
    .qs-buddy.sleepy .e { animation: qsSleep 4s ease-in-out infinite; filter: grayscale(.4); }
    .qs-buddy .mood { position: absolute; right: -6px; top: -6px; font-size: 30px; }
    @keyframes qsBob { 50% { transform: translateY(-8px) rotate(-4deg); } }
    @keyframes qsSleep { 50% { transform: rotate(6deg) scale(.96); } }
    .qs-hero h2 { margin: 0; font: 800 clamp(20px, 3vw, 26px)/1.2 Inter, system-ui, sans-serif; color: #fff; }
    .qs-hero p { margin: 4px 0 10px; opacity: .92; font-size: 14px; }
    .qs-xp { height: 14px; border-radius: 99px; background: rgba(255, 255, 255, .25); overflow: hidden; }
    .qs-xp b { display: block; height: 100%; border-radius: 99px; background: linear-gradient(90deg, #fff, #fde68a); transition: width .8s cubic-bezier(.2, .9, .3, 1); }
    .qs-xpt { display: flex; justify-content: space-between; margin-top: 6px; font: 800 12.5px Inter, sans-serif; opacity: .95; }
    .qs-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 16px 0; }
    @media (max-width: 640px) { .qs-stats { grid-template-columns: repeat(2, 1fr); } .qs-hero { grid-template-columns: 1fr; text-align: center; justify-items: center; } }
    .qs-stat { padding: 14px; border-radius: 20px; text-align: center; background: var(--card-bg, rgba(127,127,127,.05)); border: 1.5px solid var(--border-color, rgba(127,127,127,.2)); }
    .qs-stat b { display: block; font: 800 26px Inter, sans-serif; color: var(--text-primary); } .qs-stat span { font-size: 12.5px; color: var(--text-secondary); font-weight: 700; }
    .qs-sec { padding: 18px; border-radius: 24px; border: 1.5px solid var(--border-color, rgba(127,127,127,.22)); margin-bottom: 14px; }
    .qs-sec h3 { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 0 0 12px; font: 800 17px Inter, system-ui, sans-serif; color: var(--text-primary); }
    .qs-sec h3 small { font-size: 13px; color: var(--text-secondary); }
    .qs-dose { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 16px; margin-bottom: 8px; background: rgba(127, 127, 127, .06); transition: all .3s; }
    .qs-dose.done { background: rgba(34, 197, 94, .1); }
    .qs-dose .ic { width: 42px; height: 42px; border-radius: 14px; display: grid; place-items: center; font-size: 22px; background: var(--card-bg, #fff); flex-shrink: 0; }
    .qs-dose .n { flex: 1; min-width: 0; } .qs-dose .n b { display: block; color: var(--text-primary); font-size: 15px; } .qs-dose .n small { color: var(--text-secondary); font-size: 12.5px; }
    .qs-take { min-height: 44px; padding: 0 16px; border-radius: 14px; border: 0; cursor: pointer; font: 800 14px Inter, sans-serif; color: #fff; background: linear-gradient(135deg, #ec4899, #7c3aed); box-shadow: 0 6px 0 rgba(91, 33, 182, .3); }
    .qs-take:active { transform: translateY(3px); box-shadow: 0 3px 0 rgba(91, 33, 182, .3); }
    .qs-dose.done .qs-take { background: #22c55e; box-shadow: none; cursor: default; }
    .qs-week { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; }
    .qs-week div { text-align: center; padding: 8px 2px; border-radius: 14px; background: rgba(127, 127, 127, .07); font: 700 11.5px Inter, sans-serif; color: var(--text-secondary); }
    .qs-week div b { display: block; font-size: 22px; margin-top: 2px; }
    .qs-week div.now { outline: 2px solid #ec4899; }
    .qs-bar { height: 12px; border-radius: 99px; background: rgba(127, 127, 127, .15); overflow: hidden; margin-top: 10px; }
    .qs-bar b { display: block; height: 100%; background: linear-gradient(90deg, #f59e0b, #ec4899); border-radius: 99px; }
    .qs-badges { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 10px; }
    .qs-badge { text-align: center; padding: 14px 8px; border-radius: 20px; background: rgba(127, 127, 127, .06); border: 1.5px solid transparent; font: 700 12.5px/1.3 Inter, sans-serif; color: var(--text-secondary); }
    .qs-badge b { display: block; font-size: 34px; margin-bottom: 4px; filter: grayscale(1); opacity: .35; }
    .qs-badge.got { border-color: rgba(245, 158, 11, .5); background: linear-gradient(180deg, rgba(245, 158, 11, .14), transparent); color: var(--text-primary); }
    .qs-badge.got b { filter: none; opacity: 1; animation: qsPop .5s cubic-bezier(.2, .9, .3, 1.6) both; }
    @keyframes qsPop { from { transform: scale(.3); } }
    .qs-fly { position: fixed; z-index: 10800; pointer-events: none; font: 900 22px Inter, sans-serif; color: #f59e0b; text-shadow: 0 2px 8px rgba(0, 0, 0, .25); animation: qsFly 1.1s ease-out forwards; }
    @keyframes qsFly { to { transform: translateY(-80px); opacity: 0; } }
    .qs-conf { position: fixed; z-index: 10790; width: 10px; height: 14px; pointer-events: none; border-radius: 3px; animation: qsConf 1.4s ease-out forwards; }
    @keyframes qsConf { to { transform: translate(var(--dx), var(--dy)) rotate(540deg); opacity: 0; } }
    .qs-empty { text-align: center; padding: 30px 10px; } .qs-empty b { font-size: 60px; display: block; }
    html.nx-elder .qs-take { min-height: 56px; font-size: 17px; }
    @media (prefers-reduced-motion: reduce) { .qs-buddy .e, .qs-conf, .qs-fly { animation: none !important; } }`;
    if (app) { const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st); }

    const SLOT = { morning: ['🌅', 'Morning', 'രാവിലെ'], afternoon: ['☀️', 'Afternoon', 'ഉച്ച'], evening: ['🌇', 'Evening', 'വൈകുന്നേരം'], night: ['🌙', 'Night', 'രാത്രി'], unclear: ['💊', 'Any time', 'ഏത് സമയവും'] };
    function render() {
        if (!app) return;
        const s = sch();
        if (!s) { app.innerHTML = `<div class="qs-empty"><b>🎮</b><h2>${esc(L('Your quest starts with your medicines', 'നിങ്ങളുടെ ക്വസ്റ്റ് മരുന്നുകളിൽ തുടങ്ങുന്നു'))}</h2><p>${esc(L('Upload your discharge summary to get your medicine schedule, then come back to play.', 'ഡിസ്ചാർജ് സംഗ്രഹം അപ്‌ലോഡ് ചെയ്യുക.'))}</p><a class="btn-primary" href="summary.html">📄 ${esc(L('Upload', 'അപ്‌ലോഡ്'))}</a></div>`; return; }
        const st = stats(), m = mode(), b = buddy(m, st.level);
        const happy = st.today.due && st.today.taken === st.today.due, sleepy = st.yesterdayMissed && !happy;
        const pct = st.to > st.from ? Math.min(100, (st.xp - st.from) / (st.to - st.from) * 100) : 0;
        const greet = happy ? L(`${b[1]} is so happy! All of today's medicines are done. 🎉`, `${b[2]} വളരെ സന്തോഷത്തിലാണ്! ഇന്നത്തെ എല്ലാ മരുന്നും കഴിഞ്ഞു. 🎉`)
            : sleepy ? L(`${b[1]} missed you yesterday. Let's do every dose today!`, `ഇന്നലെ ചിലത് വിട്ടുപോയി. ഇന്ന് എല്ലാം കഴിക്കാം!`)
            : st.today.taken ? L(`Nice! ${st.today.due - st.today.taken} more to go today.`, `നന്നായി! ഇന്ന് ${st.today.due - st.today.taken} കൂടി.`)
            : L(`${b[1]} is waiting for today's first dose.`, `ഇന്നത്തെ ആദ്യ ഡോസിനായി കാത്തിരിക്കുന്നു.`);
        const bySlot = {};
        st.today.doses.forEach(d => (bySlot[d.slot || 'unclear'] = bySlot[d.slot || 'unclear'] || []).push(d));
        const wk = []; for (let i = 6; i >= 0; i--) wk.push(dayKeyShift(today(), -i));
        const dmap = new Map(days().map(x => [x.k, x]));
        app.innerHTML = `
            <div class="qs-hero ${m}"><div class="qs-buddy${sleepy ? ' sleepy' : ''}"><span class="e" aria-hidden="true">${b[0]}</span><span class="mood" aria-hidden="true">${happy ? '💖' : sleepy ? '💤' : '✨'}</span></div>
                <div><h2>${esc(L(`Level ${st.level} · ${b[1]}`, `ലെവൽ ${st.level} · ${b[2]}`))}</h2><p>${esc(greet)}</p>
                <div class="qs-xp" role="progressbar" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100"><b style="width:${pct}%"></b></div>
                <div class="qs-xpt"><span>${st.xp} XP</span><span>${esc(L(`${st.to - st.xp} XP to level ${st.level + 1}`, `ലെവൽ ${st.level + 1}-ലേക്ക് ${st.to - st.xp} XP`))}</span></div></div></div>
            <div class="qs-stats">
                <div class="qs-stat"><b>🔥 ${st.streak}</b><span>${esc(L('day streak', 'ദിവസ സ്ട്രീക്ക്'))}</span></div>
                <div class="qs-stat"><b>🏅 ${st.best}</b><span>${esc(L('best streak', 'മികച്ച സ്ട്രീക്ക്'))}</span></div>
                <div class="qs-stat"><b>💊 ${st.doses}</b><span>${esc(L('doses taken', 'കഴിച്ച ഡോസുകൾ'))}</span></div>
                <div class="qs-stat"><b>🌟 ${st.perfect}</b><span>${esc(L('perfect days', 'പൂർണ ദിവസങ്ങൾ'))}</span></div></div>
            <div class="qs-sec"><h3>🗺️ ${esc(L('Today\'s quest', 'ഇന്നത്തെ ക്വസ്റ്റ്'))}<small>${st.today.taken}/${st.today.due} · +10 XP ${esc(L('each', 'വീതം'))}, +25 ${esc(L('for all', 'എല്ലാത്തിനും'))}</small></h3>
                ${st.today.due ? Object.keys(SLOT).filter(k => bySlot[k]).map(k => bySlot[k].map(d => {
                    const done = !!st.today.ticks[d.id];
                    return `<div class="qs-dose${done ? ' done' : ''}"><span class="ic">${SLOT[k][0]}</span><div class="n"><b translate="no">${esc(String(d.medicine).replace(/^\s*(tab|tablet|cap|capsule)\.?\s*/i, ''))} ${esc(d.strength || '')}</b><small>${esc(L(SLOT[k][1], SLOT[k][2]))}${d.timing ? ' · ' + esc(d.timing) : ''}</small></div>
                        <button type="button" class="qs-take" data-take="${esc(d.id)}"${done ? ' disabled' : ''}>${done ? '✓ ' + esc(L('Done', 'കഴിഞ്ഞു')) : esc(L('Taken!', 'കഴിച്ചു!'))}</button></div>`;
                }).join('')).join('') : `<p style="margin:0;color:var(--text-secondary)">${esc(L('No medicines due today. Enjoy your day!', 'ഇന്ന് മരുന്നില്ല.'))}</p>`}</div>
            <div class="qs-sec"><h3>📅 ${esc(L('This week', 'ഈ ആഴ്ച'))}<small>${esc(L(`Challenge: 5 perfect days`, 'ചലഞ്ച്: 5 പൂർണ ദിവസങ്ങൾ'))} · ${st.weekPerfect}/5</small></h3>
                <div class="qs-week">${wk.map(k => { const x = dmap.get(k); const full = x && x.due && x.taken === x.due; const part = x && x.taken && !full;
                    return `<div class="${k === today() ? 'now' : ''}">${esc(new Date(k + 'T12:00').toLocaleDateString(window.neutrixLang === 'Malayalam' ? 'ml-IN' : undefined, { weekday: 'short' }))}<b>${!x || !x.due ? '·' : full ? (m === 'adult' ? '🌸' : '⭐') : part ? '🌗' : k === today() ? '⏳' : '☁️'}</b></div>`; }).join('')}</div>
                <div class="qs-bar"><b style="width:${Math.min(100, st.weekPerfect / 5 * 100)}%"></b></div></div>
            <div class="qs-sec"><h3>🏆 ${esc(L('Badges', 'ബാഡ്ജുകൾ'))}<small>${BADGES.filter(x => x[4](st)).length}/${BADGES.length}</small></h3>
                <div class="qs-badges">${BADGES.map(x => `<div class="qs-badge${x[4](st) ? ' got' : ''}"><b>${x[1]}</b>${esc(L(x[2], x[3]))}</div>`).join('')}</div></div>`;
    }
    function celebrate(el, big) {
        const r = el.getBoundingClientRect();
        const f = document.createElement('div'); f.className = 'qs-fly'; f.textContent = big ? '+35 XP 🎉' : '+10 XP';
        f.style.left = (r.left + r.width / 2 - 30) + 'px'; f.style.top = (r.top - 10) + 'px';
        document.body.appendChild(f); setTimeout(() => f.remove(), 1200);
        if (!big || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const colors = ['#f59e0b', '#ec4899', '#7c3aed', '#22c55e', '#06b6d4'];
        for (let i = 0; i < 40; i++) {
            const c = document.createElement('div'); c.className = 'qs-conf';
            c.style.left = innerWidth / 2 + 'px'; c.style.top = innerHeight / 3 + 'px'; c.style.background = colors[i % 5];
            c.style.setProperty('--dx', (Math.random() * 600 - 300) + 'px'); c.style.setProperty('--dy', (Math.random() * 500 - 150) + 'px');
            document.body.appendChild(c); setTimeout(() => c.remove(), 1500);
        }
        try { if (navigator.vibrate) navigator.vibrate([30, 40, 60]); } catch (e) {}
    }
    if (app) app.addEventListener('click', e => {
        const b = e.target.closest('[data-take]');
        if (!b || b.disabled) return;
        const s = sch(); if (!s) return;
        const k = today();
        s.ticks = s.ticks || {}; s.ticks[k] = s.ticks[k] || {};
        if (!s.ticks[k][b.dataset.take]) s.ticks[k][b.dataset.take] = new Date().toISOString();
        storeSet('neutrixSchedule', s);
        if (window.NxFamily) try { NxFamily.update(); } catch (x) {}
        const st = stats();
        celebrate(b, st.today.taken === st.today.due);
        setTimeout(render, 450);
    });
    window.NxQuest = { stats, streak: () => stats().streak, mode };
    render();
    document.addEventListener('neutrix:langchange', render);
})();
