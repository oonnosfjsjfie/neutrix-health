// =====================================================
// nx-safety.js: "Safety & easy mode" (all switches live in Profile)
//  1. Elder mode: a big, calm "My day" screen on the dashboard (today's medicines with one big "I took them"
//     button per time of day, I need help, call family, talk to Emma, read it aloud), larger text and buttons
//     everywhere, and a read-aloud button on every page. It never changes the language: text is translated the
//     same way as everywhere else, and reading aloud uses the voice of the language you picked.
//  2. Fall detection: if the phone feels a fall (a drop, a hard hit, then stillness) a full-screen "Are you OK?"
//     counts down 30 seconds with a beep; no answer = Distress starts by itself and alerts trusted people + family.
//  3. One-tap refills (optional): an "Order" button on medicines that are running low: 1mg, PharmEasy, Netmeds,
//     Apollo 24|7 or a WhatsApp/call to your own pharmacy.
// Settings (whole account, synced): neutrixElder '1', neutrixFall '1', neutrixRefill '' | '1mg' | 'pharmeasy' | 'netmeds' | 'apollo' | 'local',
// neutrixRefillPhone (your pharmacy's number). Load on app pages (common.js).
// =====================================================
(function () {
    if (window.NxSafety) return;
    const raw = Storage.prototype.getItem, rawSet = Storage.prototype.setItem, rawDel = Storage.prototype.removeItem;
    const get = k => { try { return raw.call(localStorage, k); } catch (e) { return null; } };
    const set = (k, v) => { try { if (v == null || v === '') rawDel.call(localStorage, k); else rawSet.call(localStorage, k, String(v)); } catch (e) {} };
    const ml = () => (window.neutrixLang || get('neutrixLang')) === 'Malayalam';
    const L = (en, m) => (ml() && m ? m : en);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const page = (location.pathname.split('/').pop() || 'index.html');
    const elderOn = () => get('neutrixElder') === '1';
    const fallOn = () => get('neutrixFall') === '1';
    const store = () => get('neutrixRefill') || '';
    const prof = () => { try { return JSON.parse(localStorage.getItem('neutrix_hospital_profile') || '{}') || {}; } catch (e) { return {}; } };
    const first = () => String(prof().patientName || '').trim().split(/\s+/)[0] || '';
    const phoneOk = v => v && v !== 'Not provided' && /[0-9]{6,}/.test(v.replace(/\D/g, ''));

    // ---------- language for reading aloud (follows the language you picked; never changes it) ----------
    function langCode() {
        const ui = get('neutrixUiLang');
        if (ui === 'Hindi') return 'hi-IN';
        if (ui === 'Tamil') return 'ta-IN';
        if ((window.neutrixLang || get('neutrixLang')) === 'Malayalam') return 'ml-IN';
        return 'en-IN';
    }
    let speaking = false;
    function speak(text, onEnd) {
        text = String(text || '').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}️‍]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 1800);
        if (!text) return;
        stopSpeak();
        const code = langCode();
        speaking = true;
        try {
            if (!window.speechSynthesis) throw new Error('none');
            const u = new SpeechSynthesisUtterance(text);
            u.lang = code; u.rate = 0.9;
            const v = speechSynthesis.getVoices().find(x => x.lang && x.lang.toLowerCase().startsWith(code.slice(0, 2)));
            if (v) u.voice = v;
            u.onend = u.onerror = () => { speaking = false; if (onEnd) onEnd(); };
            speechSynthesis.speak(u);
        } catch (e) {
            if (window.NxAssistant && NxAssistant.speak) { NxAssistant.speak(text, code); setTimeout(() => { speaking = false; if (onEnd) onEnd(); }, 1500); }
            else speaking = false;
        }
    }
    function stopSpeak() { speaking = false; try { speechSynthesis.cancel(); } catch (e) {} try { window.NxAssistant && NxAssistant.stopSpeak && NxAssistant.stopSpeak(); } catch (e) {} }

    // ---------- 3. one-tap refills ----------
    const STORES = {
        '1mg': ['Tata 1mg', n => `https://www.1mg.com/search/all?name=${encodeURIComponent(n)}`],
        pharmeasy: ['PharmEasy', n => `https://pharmeasy.in/search/all?name=${encodeURIComponent(n)}`],
        netmeds: ['Netmeds', n => `https://www.netmeds.com/catalogsearch/result/${encodeURIComponent(n)}/all`],
        apollo: ['Apollo 24|7', n => `https://www.apollo247.com/search-medicines/${encodeURIComponent(n)}`],
        local: [null, null]
    };
    const refill = {
        on: () => !!STORES[store()],
        label() {
            const s = store();
            if (s === 'local') return L('Ask my pharmacy', 'എന്റെ ഫാർമസിയോട് ചോദിക്കുക');
            return STORES[s] ? L(`Order on ${STORES[s][0]}`, `${STORES[s][0]}-ൽ ഓർഡർ`) : '';
        },
        // name: the medicine; extra: strength etc.
        order(name, extra) {
            const s = store();
            const base = String(name || '').replace(/^\s*(tablets?|tab|capsules?|cap|syrup|syp|syr|inj)\b\.?\s*/i, '').trim();
            const num = String(extra || '').match(/\d+(\.\d+)?/);
            const q = base + (extra && !(num && base.includes(num[0])) ? ' ' + extra : '');
            if (s === 'local') {
                const ph = (get('neutrixRefillPhone') || '').replace(/[^\d+]/g, '');
                const msg = L(`Hello, I need a refill of ${q}${first() ? ' for ' + first() : ''}. Please keep it ready. Thank you.`, `നമസ്കാരം, ${q} വീണ്ടും വേണം. തയ്യാറാക്കി വയ്ക്കാമോ? നന്ദി.`);
                if (!ph) { location.href = 'profile.html#nxSafety'; return; }
                const wa = 'https://wa.me/' + ph.replace(/^\+/, '').replace(/^0/, '91').replace(/^(\d{10})$/, '91$1') + '?text=' + encodeURIComponent(msg);
                window.open(wa, '_blank', 'noopener');
                return;
            }
            if (!STORES[s]) return;
            window.open(STORES[s][1](q), '_blank', 'noopener');
        },
        button(name, extra) {
            if (!refill.on()) return '';
            return `<button type="button" class="nxs-order" data-nxs-order="${esc(name)}" data-nxs-extra="${esc(extra || '')}">🛒 ${esc(refill.label())}</button>`;
        }
    };
    document.addEventListener('click', e => { const b = e.target.closest('[data-nxs-order]'); if (b) { e.preventDefault(); refill.order(b.dataset.nxsOrder, b.dataset.nxsExtra); } });

    // ---------- look ----------
    const css = `
    .nxs-order { display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 14px; margin-top: 8px; border-radius: 12px; border: 0; cursor: pointer;
        background: linear-gradient(135deg, #f97316, #ec4899); color: #fff; font: 800 13.5px Inter, system-ui, sans-serif; box-shadow: 0 8px 18px rgba(236,72,153,.3); }
    .nxs-order:active { transform: scale(.97); }
    /* Elder mode: bigger, calmer, never letter-spaced (that breaks Indian scripts) */
    html.nx-elder { font-size: 112%; }
    html.nx-elder body :is(button, .btn-primary, .btn-secondary, .btn-success, a.btn-primary, a.btn-secondary) { min-height: 50px; }
    html.nx-elder body :is(input, select, textarea) { min-height: 50px; font-size: max(1em, 17px); }
    html.nx-elder :is(.nxf-btn, .nx-readable-btn, #nxReportBtn) { display: none !important; }
    #nxsRead { position: fixed; left: 14px; bottom: calc(16px + env(safe-area-inset-bottom, 0px)); z-index: 8000; width: 58px; height: 58px; border-radius: 50%; border: 0; cursor: pointer;
        background: linear-gradient(135deg, #14b8a6, #6366f1); color: #fff; font-size: 26px; box-shadow: 0 12px 28px rgba(99,102,241,.45); display: grid; place-items: center; }
    html.nx-app-ui #nxsRead { bottom: calc(96px + env(safe-area-inset-bottom, 0px)); }
    #nxsRead.on { animation: nxsPulse 1.2s ease-in-out infinite; }
    @keyframes nxsPulse { 50% { box-shadow: 0 0 0 12px rgba(20,184,166,.25), 0 12px 28px rgba(99,102,241,.45); } }
    /* My day (elder home) */
    .nxs-day { --a: #14b8a6; --b: #6366f1; font-family: Inter, system-ui, sans-serif; color: var(--text-primary, #10222a); margin: 0 0 22px; }
    .nxs-hello { position: relative; overflow: hidden; border-radius: 30px; padding: 26px 24px; color: #fff;
        background: radial-gradient(120% 140% at 100% 0%, rgba(255,255,255,.18), transparent 55%), linear-gradient(135deg, #0f766e, #4338ca); box-shadow: 0 20px 40px rgba(67,56,202,.28); }
    .nxs-hello h2 { margin: 0; font: 800 clamp(28px, 5vw, 40px)/1.1 var(--mx-font, Inter, system-ui, sans-serif); letter-spacing: -.01em; color: #fff; }
    .nxs-hello p { margin: 8px 0 0; font-size: 18px; opacity: .9; color: #fff; }
    .nxs-hello .sun { position: absolute; right: -10px; top: -14px; font-size: 110px; opacity: .25; transform: rotate(-12deg); pointer-events: none; }
    .nxs-prog { margin-top: 16px; height: 12px; border-radius: 99px; background: rgba(255,255,255,.25); overflow: hidden; }
    .nxs-prog i { display: block; height: 100%; border-radius: 99px; background: #fde68a; transition: width .6s cubic-bezier(.2, .9, .3, 1); }
    .nxs-big { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin: 18px 0; }
    .nxs-big button, .nxs-big a { min-height: 112px; border-radius: 26px; border: 0; cursor: pointer; text-decoration: none; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
        font: 800 19px/1.2 Inter, system-ui, sans-serif; color: #fff; text-align: center; padding: 14px; transition: transform .15s; box-shadow: 0 12px 26px rgba(0,0,0,.15); }
    .nxs-big :is(button, a):active { transform: scale(.97); }
    .nxs-big .e { font-size: 38px; line-height: 1; }
    .nxs-big .help { background: linear-gradient(135deg, #ef4444, #b91c1c); grid-column: 1 / -1; min-height: 96px; flex-direction: row; gap: 14px; font-size: 24px; animation: nxsGlow 2.6s ease-in-out infinite; }
    @keyframes nxsGlow { 50% { box-shadow: 0 0 0 10px rgba(239,68,68,.15), 0 12px 26px rgba(0,0,0,.15); } }
    .nxs-big .call { background: linear-gradient(135deg, #16a34a, #15803d); }
    .nxs-big .emma { background: linear-gradient(135deg, #6366f1, #7c3aed); }
    .nxs-big .read { background: linear-gradient(135deg, #0ea5e9, #0369a1); grid-column: 1 / -1; min-height: 76px; flex-direction: row; gap: 12px; }
    html.nx-elder-day #nxsRead { display: none; }
    @media (min-width: 900px) { .nxs-big { grid-template-columns: repeat(3, minmax(0, 1fr)); } .nxs-big .read { grid-column: auto; min-height: 112px; flex-direction: column; } }
    .nxs-big .read.on { animation: nxsPulse 1.2s ease-in-out infinite; }
    .nxs-slots { display: grid; gap: 14px; }
    .nxs-slot { border-radius: 26px; padding: 18px; background: var(--card-bg, #fff); border: 2px solid var(--border-color, rgba(127,127,127,.2)); transition: border-color .3s, background .3s; }
    .nxs-slot.now { border-color: var(--a); box-shadow: 0 0 0 4px rgba(20,184,166,.15); }
    .nxs-slot.done { background: linear-gradient(135deg, rgba(34,197,94,.12), transparent); border-color: rgba(34,197,94,.55); }
    .nxs-slot.late { border-color: #f59e0b; }
    .nxs-slot h3 { margin: 0 0 10px; display: flex; align-items: center; gap: 10px; font: 800 22px/1.2 Inter, system-ui, sans-serif; color: inherit; }
    .nxs-slot h3 small { margin-left: auto; font-size: 14px; font-weight: 700; opacity: .7; }
    .nxs-med { display: flex; align-items: baseline; gap: 10px; padding: 8px 0; border-top: 1px dashed rgba(127,127,127,.25); font-size: 19px; }
    .nxs-med b { font-weight: 800; } .nxs-med span { opacity: .75; font-size: 16px; }
    .nxs-med.ok b { text-decoration: line-through; opacity: .6; }
    .nxs-take { width: 100%; min-height: 64px; margin-top: 12px; border-radius: 20px; border: 0; cursor: pointer; font: 800 20px Inter, system-ui, sans-serif; color: #fff;
        background: linear-gradient(135deg, var(--a), var(--b)); box-shadow: 0 12px 24px rgba(20,184,166,.3); }
    .nxs-take:active { transform: scale(.98); }
    .nxs-done { margin-top: 10px; font-size: 18px; font-weight: 800; color: #16a34a; }
    .nxs-none { padding: 24px; border-radius: 26px; text-align: center; font-size: 18px; border: 2px dashed rgba(127,127,127,.3); }
    .nxs-full { display: block; margin: 18px auto 0; background: none; border: 0; color: inherit; opacity: .75; font: 700 16px Inter, system-ui, sans-serif; text-decoration: underline; cursor: pointer; min-height: 44px; }
    html.nx-elder-day main.ehr-workspace > :not(#nxsDayWrap):not([data-nx-ring-slot]), html.nx-elder-day .nx-dash-skin > :not(#nxsDayWrap), html.nx-elder-day body > .nx-hero { display: none !important; }
    html.nx-elder-day main.ehr-workspace { display: block !important; max-width: 920px; margin-left: auto; margin-right: auto; }
    .nxs-burst { position: fixed; pointer-events: none; z-index: 10050; font-size: 26px; animation: nxsBurst 1.1s ease-out forwards; }
    @keyframes nxsBurst { to { transform: translate(var(--dx), var(--dy)) scale(.6); opacity: 0; } }
    /* Elder mode on My Issues: bigger cards, one big Open button, nothing that can delete by mistake */
    html.nx-elder-iss :is(.how-strip, .add-card, .del-btn, .issue-notes) { display: none !important; }
    html.nx-elder-iss .issue-card { padding: 22px !important; border-radius: 26px !important; }
    html.nx-elder-iss .issue-icon { width: 64px !important; height: 64px !important; font-size: 34px !important; }
    html.nx-elder-iss .issue-card .issue-title { font-size: 24px; line-height: 1.2; }
    html.nx-elder-iss .issue-meta { font-size: 15px !important; }
    html.nx-elder-iss .issue-actions { display: grid !important; grid-template-columns: 1fr; gap: 10px; }
    html.nx-elder-iss .issue-actions .open-btn { min-height: 64px !important; font-size: 20px !important; border-radius: 20px !important; }
    html.nx-elder-iss .issue-actions .edit-btn { min-height: 44px !important; background: none !important; border: 0 !important; text-decoration: underline; opacity: .75; }
    .nxs-iss { margin: 0 0 20px; }
    .nxs-iss .nxs-hello h2 { font-size: clamp(26px, 5vw, 34px); }
    .nxs-iss .nxs-big { margin: 14px 0 0; }
    .nxs-iss .nxs-big .meds { background: linear-gradient(135deg, #0f766e, #14b8a6); }
    .nxs-iss .nxs-big .read { grid-column: auto !important; flex-direction: column !important; min-height: 112px !important; }
    .nxs-iss .nxs-big .help { grid-column: 1 / -1; }
    .nxs-iss .nxs-big { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
    html.nx-elder-iss #nxsRead { display: none; }
    /* fall: are you OK? */
    .nxs-fall { position: fixed; inset: 0; z-index: 10200; display: grid; place-items: center; padding: 20px; color: #fff; font-family: Inter, system-ui, sans-serif; text-align: center;
        background: radial-gradient(circle at 50% 30%, #dc2626, #7f1d1d 70%); animation: nxsFlash 1s ease-in-out infinite; }
    @keyframes nxsFlash { 50% { background: radial-gradient(circle at 50% 30%, #ef4444, #991b1b 70%); } }
    .nxs-fall h2 { margin: 0 0 6px; font: 900 clamp(30px, 7vw, 44px)/1.1 Inter, system-ui, sans-serif; color: #fff; }
    .nxs-fall p { margin: 0 auto 18px; max-width: 420px; font-size: 18px; line-height: 1.45; opacity: .95; }
    .nxs-ring { position: relative; width: 190px; height: 190px; margin: 10px auto 22px; }
    .nxs-ring svg { width: 100%; height: 100%; transform: rotate(-90deg); }
    .nxs-ring circle { fill: none; stroke-width: 12; } .nxs-ring .bg { stroke: rgba(255,255,255,.25); } .nxs-ring .fg { stroke: #fff; stroke-linecap: round; transition: stroke-dashoffset 1s linear; }
    .nxs-ring b { position: absolute; inset: 0; display: grid; place-items: center; font: 900 64px Inter, system-ui, sans-serif; }
    .nxs-fall .ok { width: min(100%, 420px); min-height: 76px; border-radius: 24px; border: 0; background: #fff; color: #14532d; font: 900 24px Inter, system-ui, sans-serif; cursor: pointer; box-shadow: 0 16px 30px rgba(0,0,0,.3); }
    .nxs-fall .now { width: min(100%, 420px); min-height: 60px; margin-top: 12px; border-radius: 20px; border: 3px solid #fff; background: transparent; color: #fff; font: 800 19px Inter, system-ui, sans-serif; cursor: pointer; }
    /* Profile card */
    .nxs-card { font-family: Inter, system-ui, sans-serif; margin: 8px 0 18px; padding: 20px; border-radius: 24px; color: var(--text-primary, #10222a);
        background: radial-gradient(120% 140% at 0% 0%, rgba(20,184,166,.12), transparent 55%), radial-gradient(120% 140% at 100% 100%, rgba(99,102,241,.12), transparent 55%), var(--card-bg, #fff);
        border: 1px solid var(--border-color, rgba(127,127,127,.2)); }
    .nxs-card h3 { margin: 0 0 4px; font: 800 20px/1.2 Inter, system-ui, sans-serif; color: inherit; }
    .nxs-card > p { margin: 0 0 14px; opacity: .75; font-size: 13.5px; line-height: 1.45; }
    .nxs-row { display: grid; grid-template-columns: 52px minmax(0, 1fr) auto; gap: 14px; align-items: center; padding: 14px; border-radius: 18px; margin-bottom: 10px; cursor: pointer;
        background: var(--card-bg, #fff); border: 1.5px solid var(--border-color, rgba(127,127,127,.22)); transition: border-color .25s, background .25s; text-align: left; width: 100%; color: inherit; font: inherit; }
    .nxs-row[aria-checked="true"] { border-color: #14b8a6; background: linear-gradient(135deg, rgba(20,184,166,.12), rgba(99,102,241,.08)); }
    .nxs-row .ic { width: 52px; height: 52px; border-radius: 16px; display: grid; place-items: center; font-size: 28px; background: linear-gradient(135deg, rgba(20,184,166,.18), rgba(99,102,241,.18)); transition: transform .35s cubic-bezier(.2, .9, .3, 1.4); }
    .nxs-row[aria-checked="true"] .ic { transform: rotate(-8deg) scale(1.08); }
    .nxs-row b { display: block; font-size: 15.5px; } .nxs-row small { display: block; opacity: .72; font-size: 12.5px; line-height: 1.4; margin-top: 2px; }
    .nxs-tg { width: 54px; height: 32px; border-radius: 99px; background: rgba(127,127,127,.4); position: relative; transition: background .3s; flex: none; }
    .nxs-tg::after { content: ''; position: absolute; top: 3px; left: 3px; width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: 0 2px 5px rgba(0,0,0,.3); transition: transform .3s cubic-bezier(.2, .9, .3, 1.4); }
    .nxs-row[aria-checked="true"] .nxs-tg { background: linear-gradient(135deg, #14b8a6, #6366f1); } .nxs-row[aria-checked="true"] .nxs-tg::after { transform: translateX(22px); }
    .nxs-sub { margin: -4px 0 12px 66px; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    @media (max-width: 520px) { .nxs-sub { margin-left: 0; } }
    .nxs-chip { min-height: 40px; padding: 0 14px; border-radius: 99px; border: 1.5px solid var(--border-color, rgba(127,127,127,.3)); background: transparent; color: inherit; font: 700 13.5px Inter, system-ui, sans-serif; cursor: pointer; }
    .nxs-chip.on { border-color: #f97316; background: rgba(249,115,22,.12); }
    .nxs-sub input { min-height: 40px; border-radius: 12px; border: 1.5px solid var(--border-color, rgba(127,127,127,.3)); background: transparent; color: inherit; padding: 0 12px; font: 600 14px Inter, system-ui, sans-serif; min-width: 0; flex: 1 1 180px; }
    .nxs-test { min-height: 40px; padding: 0 14px; border-radius: 12px; border: 1.5px solid #ef4444; color: #ef4444; background: transparent; font: 800 13px Inter, system-ui, sans-serif; cursor: pointer; }
    .nxs-note { font-size: 12.5px; opacity: .75; line-height: 1.4; }
    @media (prefers-reduced-motion: reduce) { .nxs-day *, .nxs-fall, .nxs-card *, #nxsRead { animation: none !important; transition: none !important; } }`;
    function addCss() { if (document.getElementById('nxsCss')) return; const s = document.createElement('style'); s.id = 'nxsCss'; s.textContent = css; (document.head || document.documentElement).appendChild(s); }
    function burst(el, emojis) {
        if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const r = el.getBoundingClientRect();
        for (let i = 0; i < 16; i++) {
            const s = document.createElement('span'); s.className = 'nxs-burst'; s.textContent = emojis[i % emojis.length];
            const a = Math.random() * Math.PI * 2, d = 70 + Math.random() * 110;
            s.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px;--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d - 40}px`;
            document.body.appendChild(s); setTimeout(() => s.remove(), 1200);
        }
    }

    // ---------- 1. elder mode ----------
    const SLOTS = [['morning', '🌅', 'Morning', 'രാവിലെ', 8], ['afternoon', '☀️', 'Afternoon', 'ഉച്ചയ്ക്ക്', 13], ['evening', '🌇', 'Evening', 'വൈകുന്നേരം', 18], ['night', '🌙', 'Night', 'രാത്രി', 21], ['unclear', '💊', 'Any time', 'എപ്പോഴെങ്കിലും', 12]];
    function familyPhone() {
        const p = prof();
        for (const k of ['caregiverPhone', 'trustedPhone']) if (phoneOk(String(p[k] || ''))) return String(p[k]).replace(/[^\d+]/g, '');
        return '';
    }
    function dayData() {
        let sch = null; try { sch = window.storeGet ? storeGet('neutrixSchedule') : null; } catch (e) {}
        const today = window.dayKey ? dayKey(new Date()) : '';
        const doses = sch && window.dosesForDay ? dosesForDay(sch, today) : [];
        const ticks = (sch && sch.ticks && sch.ticks[today]) || {};
        return { sch, today, doses, ticks };
    }
    function takeSlot(slot) {
        const d = dayData();
        if (!d.sch) return;
        d.sch.ticks = d.sch.ticks || {}; d.sch.ticks[d.today] = d.sch.ticks[d.today] || {};
        const now = new Date().toISOString();
        d.doses.filter(x => (x.slot || 'unclear') === slot).forEach(x => { if (!d.sch.ticks[d.today][x.id]) d.sch.ticks[d.today][x.id] = now; });
        storeSet('neutrixSchedule', d.sch);
        try { window.NxFamily && NxFamily.update && NxFamily.update(); } catch (e) {}
        try { document.dispatchEvent(new CustomEvent('neutrix:dosechange')); } catch (e) {}
    }
    function renderDay(wrap) {
        const d = dayData(), h = new Date().getHours();
        const part = h < 5 ? L('Good night', 'ശുഭരാത്രി') : h < 12 ? L('Good morning', 'സുപ്രഭാതം') : h < 17 ? L('Good afternoon', 'ശുഭ ഉച്ച') : L('Good evening', 'ശുഭ സന്ധ്യ');
        const date = new Date().toLocaleDateString(ml() ? 'ml-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
        const bySlot = SLOTS.map(([id, ic, en, m, hr]) => ({ id, ic, name: L(en, m), hr, doses: d.doses.filter(x => (x.slot || 'unclear') === id) })).filter(s => s.doses.length);
        const total = d.doses.length, done = d.doses.filter(x => d.ticks[x.id]).length;
        const nextSlot = bySlot.find(s => s.doses.some(x => !d.ticks[x.id]));
        const fam = familyPhone();
        wrap.innerHTML = `<div class="nxs-day" id="nxsDay">
            <section class="nxs-hello"><span class="sun" aria-hidden="true">${h < 5 || h >= 19 ? '🌙' : h < 17 ? '☀️' : '🌇'}</span>
                <h2>${esc(part)}${first() ? `, <span translate="no">${esc(first())}</span>` : ''} 👋</h2>
                <p>${esc(date)} · ${total ? esc(done === total ? L('All medicines taken today. Well done!', 'ഇന്നത്തെ മരുന്നുകളെല്ലാം കഴിച്ചു. നന്നായി!') : L(`${done} of ${total} medicines taken`, `${total}-ൽ ${done} മരുന്ന് കഴിച്ചു`)) : esc(L('No medicines planned for today', 'ഇന്ന് മരുന്നുകളില്ല'))}</p>
                ${total ? `<div class="nxs-prog" aria-hidden="true"><i style="width:${Math.round(done / total * 100)}%"></i></div>` : ''}</section>
            <div class="nxs-big">
                <button type="button" class="help" data-nxs="help"><span class="e">🆘</span>${esc(L('I need help', 'എനിക്ക് സഹായം വേണം'))}</button>
                ${fam ? `<a class="call" href="tel:${esc(fam)}"><span class="e">📞</span>${esc(L('Call my family', 'കുടുംബത്തെ വിളിക്കുക'))}</a>`
                    : `<a class="call" href="profile.html"><span class="e">📞</span>${esc(L('Add a family phone', 'കുടുംബ ഫോൺ ചേർക്കുക'))}</a>`}
                <button type="button" class="emma" data-nxs="emma"><span class="e">🎙️</span>${esc(L('Talk to Emma', 'എമ്മയോട് സംസാരിക്കുക'))}</button>
                <button type="button" class="read" data-nxs="read"><span class="e">🔊</span>${esc(L('Read it to me', 'വായിച്ചു കേൾപ്പിക്കുക'))}</button>
            </div>
            <div class="nxs-slots">${bySlot.length ? bySlot.map(s => {
                const left = s.doses.filter(x => !d.ticks[x.id]).length;
                const st = !left ? 'done' : s === nextSlot ? (h >= s.hr + 3 ? 'late now' : 'now') : (h >= s.hr + 3 ? 'late' : '');
                return `<section class="nxs-slot ${st}"><h3><span aria-hidden="true">${s.ic}</span>${esc(s.name)}<small>${esc(!left ? L('Done', 'കഴിച്ചു') : h >= s.hr + 3 ? L('Missed? Take it if your doctor says so', 'വിട്ടുപോയോ?') : '')}</small></h3>
                    ${s.doses.map(x => `<div class="nxs-med${d.ticks[x.id] ? ' ok' : ''}"><b translate="no">${esc(x.medicine || '')}</b><span>${esc([x.dose, x.timing].filter(Boolean).join(' · '))}</span></div>`).join('')}
                    ${left ? `<button type="button" class="nxs-take" data-nxs-take="${esc(s.id)}">✓ ${esc(left > 1 ? L(`I took all ${left}`, `${left}-ഉം കഴിച്ചു`) : L('I took it', 'ഞാൻ കഴിച്ചു'))}</button>` : `<div class="nxs-done">✅ ${esc(L('Taken', 'കഴിച്ചു'))}</div>`}</section>`;
            }).join('') : `<div class="nxs-none">💊 ${esc(L('No medicines for today. Add your discharge papers in Reports to get your plan.', 'ഇന്ന് മരുന്നുകളില്ല.'))}</div>`}</div>
            <button type="button" class="nxs-full" data-nxs="full">${esc(L('Show the full dashboard', 'മുഴുവൻ ഡാഷ്ബോർഡ് കാണുക'))}</button>
        </div>`;
    }
    function readDay() {
        const el = document.getElementById('nxsDay');
        if (!el) return;
        const parts = [];
        el.querySelectorAll('.nxs-hello h2, .nxs-hello p, .nxs-slot').forEach(x => {
            if (x.classList.contains('nxs-slot')) {
                const name = x.querySelector('h3') ? x.querySelector('h3').childNodes[1].textContent : '';
                const meds = [...x.querySelectorAll('.nxs-med')].map(m => m.querySelector('b').innerText + (m.classList.contains('ok') ? ' ✓' : ''));
                const tail = x.querySelector('.nxs-done') ? x.querySelector('.nxs-done').innerText : '';
                parts.push(`${name}: ${meds.join(', ')}. ${tail}`);
            } else parts.push(x.innerText);
        });
        return parts.join('. ');
    }
    function mountDay() {
        if (!elderOn() || page !== 'index.html') return;
        const main = document.querySelector('main.ehr-workspace') || document.querySelector('main');
        if (!main) return;
        let wrap = document.getElementById('nxsDayWrap');
        if (!wrap) { wrap = document.createElement('div'); wrap.id = 'nxsDayWrap'; main.prepend(wrap); }
        if (sessionStorage.getItem('nxsFull') !== '1') document.documentElement.classList.add('nx-elder-day');
        renderDay(wrap);
        if (sessionStorage.getItem('nxsFull') === '1') {
            const f = wrap.querySelector('[data-nxs=full]'); if (f) f.textContent = L('Back to My day', 'എന്റെ ദിവസം');
        }
    }
    document.addEventListener('click', e => {
        const t = e.target.closest('[data-nxs-take]');
        if (t) {
            takeSlot(t.dataset.nxsTake); burst(t, ['✅', '💚', '✨', '🎉']);
            const wrap = document.getElementById('nxsDayWrap'); if (wrap) setTimeout(() => renderDay(wrap), 250);
            return;
        }
        const b = e.target.closest('[data-nxs]');
        if (!b) return;
        const a = b.dataset.nxs;
        if (a === 'help') { if (window.NxDistress) NxDistress.open(); else location.hash = 'distress'; }
        else if (a === 'emma') { if (window.NxAssistant) NxAssistant.open(); }
        else if (a === 'read') {
            if (speaking) { stopSpeak(); b.classList.remove('on'); return; }
            b.classList.add('on'); speak(readDay(), () => b.classList.remove('on'));
        } else if (a === 'full') {
            const full = sessionStorage.getItem('nxsFull') === '1';
            sessionStorage.setItem('nxsFull', full ? '0' : '1');
            document.documentElement.classList.toggle('nx-elder-day', full);
            b.textContent = full ? L('Show the full dashboard', 'മുഴുവൻ ഡാഷ്ബോർഡ് കാണുക') : L('Back to My day', 'എന്റെ ദിവസം');
            if (!full) scrollTo({ top: 0 }); else b.closest('.nxs-day').scrollIntoView({ block: 'start' });
        }
    });
    // read-aloud button on every page (elder mode): reads the page's main text in your language
    function mountReader() {
        if (!elderOn() || document.getElementById('nxsRead')) return;
        const btn = document.createElement('button');
        btn.id = 'nxsRead'; btn.type = 'button'; btn.textContent = '🔊';
        btn.setAttribute('aria-label', L('Read this page aloud', 'ഈ പേജ് വായിച്ചു കേൾപ്പിക്കുക')); btn.title = btn.getAttribute('aria-label');
        btn.addEventListener('click', () => {
            if (speaking) { stopSpeak(); btn.classList.remove('on'); return; }
            let text = '';
            if (document.getElementById('nxsDay') && document.documentElement.classList.contains('nx-elder-day')) text = readDay();
            else {
                const main = document.querySelector('main') || document.body;
                text = [...main.querySelectorAll('h1, h2, h3, p, li, .dose-row, .nxs-med')].filter(x => x.offsetParent !== null).map(x => x.innerText.trim()).filter(Boolean).join('. ');
            }
            btn.classList.add('on'); speak(text, () => btn.classList.remove('on'));
        });
        document.body.appendChild(btn);
    }
    // My Issues in elder mode: a big hello with "I need help" and "Today's medicines", and simpler issue cards
    function issuesList() { try { return JSON.parse(localStorage.getItem('neutrixIssues') || '[]') || []; } catch (e) { return []; } }
    function mountIssues() {
        const on = elderOn() && page === 'issues.html';
        document.documentElement.classList.toggle('nx-elder-iss', on);
        let w = document.getElementById('nxsIss');
        if (!on) { if (w) w.remove(); return; }
        const main = document.querySelector('main') || document.querySelector('.ehr-workspace');
        if (!main) return;
        if (!w) { w = document.createElement('div'); w.id = 'nxsIss'; w.className = 'nxs-day nxs-iss'; main.prepend(w); }
        const person = window.NxPeople ? NxPeople.activeId() : 'me';
        const mine = issuesList().filter(i => (i.person || 'me') === person);
        const recent = mine.find(i => i.id === get('neutrixActiveIssue')) || mine.slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))[0];
        const h = new Date().getHours();
        const part = h < 5 ? L('Good night', 'ശുഭരാത്രി') : h < 12 ? L('Good morning', 'സുപ്രഭാതം') : h < 17 ? L('Good afternoon', 'ശുഭ ഉച്ച') : L('Good evening', 'ശുഭ സന്ധ്യ');
        w.innerHTML = `<section class="nxs-hello"><span class="sun" aria-hidden="true">🩺</span>
                <h2>${esc(part)}${first() ? `, <span translate="no">${esc(first())}</span>` : ''} 👋</h2>
                <p>${esc(mine.length ? (mine.length === 1 ? L('Tap your health problem below to open it.', 'താഴെയുള്ള ആരോഗ്യ പ്രശ്നം തൊട്ട് തുറക്കുക.') : L(`You have ${mine.length} health problems. Tap one to open it.`, `നിങ്ങൾക്ക് ${mine.length} ആരോഗ്യ പ്രശ്നങ്ങൾ. ഒന്ന് തൊട്ട് തുറക്കുക.`)) : L('Add your health problem with the big button below.', 'താഴെയുള്ള ബട്ടൺ ഉപയോഗിച്ച് ആരോഗ്യ പ്രശ്നം ചേർക്കുക.'))}</p></section>
            <div class="nxs-big">
                <button type="button" class="help" data-nxs="help"><span class="e">🆘</span>${esc(L('I need help', 'എനിക്ക് സഹായം വേണം'))}</button>
                ${recent ? `<a class="meds" href="index.html?issue=${encodeURIComponent(recent.id)}"><span class="e">💊</span>${esc(L("Today's medicines", 'ഇന്നത്തെ മരുന്നുകൾ'))}</a>` : ''}
                <button type="button" class="read" data-nxs="readiss"><span class="e">🔊</span>${esc(L('Read it to me', 'വായിച്ചു കേൾപ്പിക്കുക'))}</button>
            </div>`;
    }
    document.addEventListener('click', e => {
        const b = e.target.closest('[data-nxs="readiss"]');
        if (!b) return;
        if (speaking) { stopSpeak(); b.classList.remove('on'); return; }
        const titles = [...document.querySelectorAll('.issue-card .issue-title')].map(x => x.innerText.trim()).filter(Boolean);
        const hello = document.querySelector('#nxsIss .nxs-hello');
        b.classList.add('on');
        speak((hello ? hello.innerText + '. ' : '') + titles.join('. '), () => b.classList.remove('on'));
    });
    document.addEventListener('neutrix:personchange', () => setTimeout(mountIssues, 50));
    function elderSheet() {             // elder.css: Elder mode's own design, only loaded while it's on
        let l = document.getElementById('nxElderCss');
        if (elderOn() && !l) { l = document.createElement('link'); l.id = 'nxElderCss'; l.rel = 'stylesheet'; l.href = 'elder.css?v=20261211b'; document.head.appendChild(l); }
    }
    // plain words: "AI Discharge Summary" → "Discharge Summary" (the original comes back when Elder mode is off)
    function plainTitles() {
        document.querySelectorAll('.tile-title, .nxdl-tool b, .nxdl-li b, .nx-side-lbl').forEach(el => {
            for (const n of el.childNodes) {
                if (n.nodeType !== 3) continue;
                if (elderOn() && /^\s*AI\s+/.test(n.nodeValue)) { n._nxAi = n.nodeValue; n.nodeValue = n.nodeValue.replace(/^\s*AI\s+/, ''); }
                else if (!elderOn() && n._nxAi) { n.nodeValue = n._nxAi; n._nxAi = null; }
            }
        });
    }
    let ptT = 0;
    new MutationObserver(() => { if (elderOn()) { clearTimeout(ptT); ptT = setTimeout(plainTitles, 120); } }).observe(document.documentElement, { childList: true, subtree: true });
    function applyElder() {
        document.documentElement.classList.toggle('nx-elder', elderOn());
        elderSheet();
        plainTitles();
        mountIssues();
        if (!elderOn()) { document.documentElement.classList.remove('nx-elder-day'); const w = document.getElementById('nxsDayWrap'); if (w) w.remove(); const r = document.getElementById('nxsRead'); if (r) r.remove(); return; }
        mountDay(); mountReader();
    }
    document.addEventListener('neutrix:dosechange', () => { const w = document.getElementById('nxsDayWrap'); if (w && !w.contains(document.activeElement)) renderDay(w); });

    // ---------- 2. fall detection ----------
    let motionOn = false, ffStart = 0, impactAt = 0, calmSince = 0, lastAlert = 0, overlay = null;
    function onMotion(e) {
        const a = e.accelerationIncludingGravity; if (!a || a.x == null) return;
        const g = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z), t = performance.now();
        if (g < 3.2) { if (!ffStart) ffStart = t; }                                  // falling (almost weightless)
        else {
            if (ffStart && t - ffStart > 70 && g > 20 && !impactAt) { impactAt = t; calmSince = 0; }   // ... then a hard hit
            if (g >= 3.2) ffStart = (g > 20 ? ffStart : 0);
        }
        if (impactAt) {
            if (t - impactAt > 300) {
                if (Math.abs(g - 9.8) < 2.6) { if (!calmSince) calmSince = t; } else calmSince = 0;
                if (calmSince && t - calmSince > 1200) { impactAt = 0; ffStart = 0; calmSince = 0; fallen(); }   // ... then lying still
            }
            if (impactAt && t - impactAt > 4000) { impactAt = 0; ffStart = 0; calmSince = 0; }               // got up / just a drop
        }
    }
    function watchFalls() {
        const want = fallOn() && 'DeviceMotionEvent' in window;
        if (want && !motionOn) { addEventListener('devicemotion', onMotion, { passive: true }); motionOn = true; }
        if (!want && motionOn) { removeEventListener('devicemotion', onMotion); motionOn = false; }
    }
    async function askMotion() {                    // iPhone/iPad: needs a tap to allow motion
        try { if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') return (await DeviceMotionEvent.requestPermission()) === 'granted'; } catch (e) { return false; }
        return true;
    }
    let ac = null;
    function beep(hi) {
        try {
            ac = ac || new (window.AudioContext || window.webkitAudioContext)();
            const o = ac.createOscillator(), gn = ac.createGain(), t = ac.currentTime;
            o.type = 'square'; o.frequency.value = hi ? 1180 : 880; gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(0.35, t + 0.02); gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
            o.connect(gn).connect(ac.destination); o.start(t); o.stop(t + 0.4);
        } catch (e) {}
    }
    function fallen(test) {
        if (overlay || (!test && Date.now() - lastAlert < 60000)) return;
        if (!test) lastAlert = Date.now();
        addCss();
        const SECS = test ? 10 : 30, C = 2 * Math.PI * 82;
        let left = SECS;
        overlay = document.createElement('div');
        overlay.className = 'nxs-fall'; overlay.setAttribute('role', 'alertdialog'); overlay.setAttribute('aria-modal', 'true');
        overlay.innerHTML = `<div><h2>${esc(test ? L('Test: did you fall?', 'പരിശോധന: വീണോ?') : L('Did you fall?', 'നിങ്ങൾ വീണോ?'))}</h2>
            <p>${esc(test ? L('This is only a test. When it reaches 0, nothing is sent.', 'ഇതൊരു പരിശോധന മാത്രം. ഒന്നും അയയ്ക്കില്ല.') : L('If you don\'t answer, we will alert your trusted people and family with your live location.', 'മറുപടി ഇല്ലെങ്കിൽ നിങ്ങളുടെ വിശ്വസ്തരെയും കുടുംബത്തെയും ലൈവ് ലൊക്കേഷനോടെ അറിയിക്കും.'))}</p>
            <div class="nxs-ring"><svg viewBox="0 0 190 190" aria-hidden="true"><circle class="bg" cx="95" cy="95" r="82"/><circle class="fg" cx="95" cy="95" r="82" stroke-dasharray="${C}" stroke-dashoffset="0"/></svg><b>${SECS}</b></div>
            <button type="button" class="ok">👍 ${esc(L('I\'m OK', 'എനിക്ക് കുഴപ്പമില്ല'))}</button><br>
            <button type="button" class="now">🆘 ${esc(L('Get help now', 'ഇപ്പോൾ സഹായം വേണം'))}</button></div>`;
        document.body.appendChild(overlay);
        try { navigator.vibrate && navigator.vibrate([400, 200, 400, 200, 400]); } catch (e) {}
        speak(L('Did you fall? Tap I am OK if you are fine.', 'നിങ്ങൾ വീണോ? കുഴപ്പമില്ലെങ്കിൽ തൊടുക.'));
        const fg = overlay.querySelector('.fg'), num = overlay.querySelector('.nxs-ring b');
        const close = () => { clearInterval(tm); if (overlay) overlay.remove(); overlay = null; stopSpeak(); };
        const help = async () => {
            close();
            if (test) { toast(L('Test finished. In a real fall, Distress would start now and alert your people.', 'പരിശോധന കഴിഞ്ഞു.')); return; }
            if (window.NxDistress && NxDistress.auto) NxDistress.auto('fall');
            else if (window.NxDistress) NxDistress.open();
        };
        const tm = setInterval(() => {
            left--; num.textContent = Math.max(0, left);
            fg.style.strokeDashoffset = String(C * (1 - left / SECS));
            beep(left <= 5);
            try { navigator.vibrate && navigator.vibrate(left <= 5 ? 300 : 120); } catch (e) {}
            if (left <= 0) help();
        }, 1000);
        overlay.querySelector('.ok').onclick = () => { close(); toast(L('Glad you\'re OK 💚', 'കുഴപ്പമില്ലല്ലോ 💚')); };
        overlay.querySelector('.now').onclick = () => { left = 0; help(); };
    }
    function toast(t) {
        const d = document.createElement('div');
        d.style.cssText = 'position:fixed;left:50%;bottom:calc(110px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:10300;background:#111827;color:#fff;padding:12px 18px;border-radius:14px;font:700 15px Inter,system-ui,sans-serif;max-width:calc(100vw - 32px);box-shadow:0 12px 30px rgba(0,0,0,.35)';
        d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 4200);
    }

    // ---------- Profile: the "Safety & easy mode" card ----------
    function card(box) {
        addCss();
        box.id = box.id || 'nxSafety';
        const draw = () => {
            const s = store();
            const row = (key, on, ic, title, sub) => `<button type="button" class="nxs-row" role="switch" aria-checked="${on}" data-nxs-sw="${key}"><span class="ic" aria-hidden="true">${ic}</span>
                <span><b>${esc(title)}</b><small>${esc(sub)}</small></span><span class="nxs-tg" aria-hidden="true"></span></button>`;
            box.innerHTML = `<div class="nxs-card"><h3>🛟 ${esc(L('Safety & easy mode', 'സുരക്ഷയും എളുപ്പ മോഡും'))}</h3>
                <p>${esc(L('Made for parents and grandparents, or anyone who wants Neutrix simpler and safer. Each one is on this account, on every device.', 'മാതാപിതാക്കൾക്കും മുത്തശ്ശീമുത്തച്ഛന്മാർക്കും വേണ്ടി. ഓരോന്നും ഈ അക്കൗണ്ടിന്റെ എല്ലാ ഉപകരണത്തിലും.'))}</p>
                ${row('elder', elderOn(), '👵', L('Elder mode', 'മുതിർന്നവർക്കുള്ള മോഡ്'), L('A big, simple "My day" screen: today\'s medicines with one big "I took it" button, I need help, call family, talk to Emma, and everything read aloud in your language.', 'വലിയ ലളിതമായ "എന്റെ ദിവസം" സ്ക്രീൻ: ഇന്നത്തെ മരുന്നുകൾ, സഹായം, കുടുംബത്തെ വിളിക്കുക, എമ്മ, ഉറക്കെ വായിക്കൽ.'))}
                ${row('fall', fallOn(), '🤸', L('Fall detection', 'വീഴ്ച കണ്ടെത്തൽ'), L('If your phone feels a fall and you don\'t answer in 30 seconds, Distress starts by itself and alerts your trusted people and family. Works while Neutrix is open.', 'ഫോൺ ഒരു വീഴ്ച അറിഞ്ഞാൽ 30 സെക്കൻഡിൽ മറുപടി ഇല്ലെങ്കിൽ ഡിസ്ട്രസ് തനിയെ തുടങ്ങും.'))}
                ${fallOn() ? `<div class="nxs-sub"><button type="button" class="nxs-test" data-nxs-test>🧪 ${esc(L('Try it (nothing is sent)', 'പരീക്ഷിക്കുക (ഒന്നും അയയ്ക്കില്ല)'))}</button>${'DeviceMotionEvent' in window ? '' : `<span class="nxs-note">${esc(L('This device has no motion sensor: use it on your phone.', 'ഈ ഉപകരണത്തിൽ സെൻസർ ഇല്ല: ഫോണിൽ ഉപയോഗിക്കുക.'))}</span>`}</div>` : ''}
                ${row('refill', !!STORES[s], '🛒', L('One-tap refills', 'ഒറ്റ ടാപ്പ് റീഫിൽ'), L('The Refills page: see when each medicine runs out, pick what to re-order and send the order to your pharmacy (delivery or pick-up).', 'റീഫിൽ പേജ്: ഓരോ മരുന്നും എപ്പോൾ തീരും, എന്ത് ഓർഡർ ചെയ്യണം, ഫാർമസിക്ക് അയയ്ക്കുക.'))}
                ${STORES[s] ? `<div class="nxs-sub">${Object.keys(STORES).map(k => `<button type="button" class="nxs-chip${s === k ? ' on' : ''}" data-nxs-store="${k}" aria-pressed="${s === k}">${esc(k === 'local' ? L('🏪 My pharmacy', '🏪 എന്റെ ഫാർമസി') : STORES[k][0])}</button>`).join('')}
                    ${s === 'local' ? `<input type="tel" inputmode="tel" data-nxs-phone placeholder="${esc(L('Pharmacy WhatsApp number', 'ഫാർമസി വാട്സ്ആപ്പ് നമ്പർ'))}" value="${esc(get('neutrixRefillPhone') || '')}">` : ''}<a class="nxs-chip" href="refills.html" style="text-decoration:none">🛒 ${esc(L('Open Refills →', 'റീഫിൽ തുറക്കുക →'))}</a></div>` : ''}
            </div>`;
        };
        draw();
        box.addEventListener('click', async e => {
            const sw = e.target.closest('[data-nxs-sw]');
            if (sw) {
                const k = sw.dataset.nxsSw, on = sw.getAttribute('aria-checked') !== 'true';
                if (k === 'elder') { set('neutrixElder', on ? '1' : ''); if (on && get('nxSpeakReminders') == null) set('nxSpeakReminders', '1'); applyElder(); }
                if (k === 'fall') { if (on && !(await askMotion())) { toast(L('Motion access was not allowed.', 'ചലന അനുമതി കിട്ടിയില്ല.')); return; } set('neutrixFall', on ? '1' : ''); watchFalls(); }
                if (k === 'refill') { set('neutrixRefill', on ? '1mg' : ''); try { document.dispatchEvent(new CustomEvent('neutrix:safety')); } catch (x) {} }
                draw();
                const r = box.querySelector(`[data-nxs-sw="${k}"]`); if (r && on) burst(r, k === 'elder' ? ['👵', '💚', '✨'] : k === 'fall' ? ['🛟', '💚', '✨'] : ['🛒', '💊', '✨']);
                syncSoon();
                return;
            }
            const st = e.target.closest('[data-nxs-store]');
            if (st) { set('neutrixRefill', st.dataset.nxsStore); draw(); syncSoon(); try { document.dispatchEvent(new CustomEvent('neutrix:safety')); } catch (x) {} return; }
            if (e.target.closest('[data-nxs-test]')) fallen(true);
        });
        box.addEventListener('change', e => { if (e.target.matches('[data-nxs-phone]')) { set('neutrixRefillPhone', e.target.value.trim().slice(0, 20)); syncSoon(); } });
    }
    function syncSoon() { try { window.NeutrixCloud && NeutrixCloud.markDirty && NeutrixCloud.markDirty(); } catch (e) {} }

    // ---------- start ----------
    function boot() {
        addCss();
        applyElder();
        watchFalls();
        const slot = document.getElementById('nxSafetyCard');
        if (slot) card(slot);
        try { document.dispatchEvent(new CustomEvent('neutrix:safety')); } catch (e) {}
        if (location.hash === '#nxSafety' && slot) setTimeout(() => slot.scrollIntoView({ behavior: 'smooth', block: 'center' }), 400);
    }
    document.documentElement.classList.toggle('nx-elder', elderOn());     // early, so text is big from the first paint
    if (elderOn()) elderSheet();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
    addEventListener('storage', e => { if (['neutrixElder', 'neutrixFall', 'neutrixRefill'].includes(e.key)) { applyElder(); watchFalls(); } });
    window.NxSafety = { elder: elderOn, fall: fallOn, refill, speak, stopSpeak, testFall: () => fallen(true), card, apply: applyElder };
})();
