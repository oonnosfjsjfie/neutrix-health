// =====================================================
// nx-trusted.js: Trusted people. Like adding a friend: type someone's email (their Neutrix account), they accept,
// and each sees the other by the name in their patient profile. Friends or family, anyone you trust.
// Used by the Distress button: "Send to trusted people" picks one, some or all of them and sends the same in-app
// alarm (siren) as typing their email. Page: trusted.html (from Profile). Server: /api/trusted.
// =====================================================
(function () {
    if (window.NxTrusted) return;
    const ML = () => window.neutrixLang === 'Malayalam';
    const L = (en, ml) => (ML() ? ml : en);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const CACHE = 'nxTrustedCache';
    const myName = () => { try { return String((JSON.parse(localStorage.getItem('neutrix_hospital_profile') || '{}').patientName) || '').trim().slice(0, 60); } catch (e) { return ''; } };

    async function api(body) {
        if (!window.NeutrixCloud) throw new Error(L('Please sign in first.', 'ആദ്യം സൈൻ ഇൻ ചെയ്യുക.'));
        const { auth } = await NeutrixCloud.init();
        const u = auth.currentUser || (await NeutrixCloud.currentUser());
        if (!u) throw new Error(L('Please sign in first.', 'ആദ്യം സൈൻ ഇൻ ചെയ്യുക.'));
        const r = await fetch((window.API_BASE || '') + '/api/trusted', { method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await u.getIdToken() }, body: JSON.stringify({ name: myName(), ...body }) });
        const j = await r.json();
        if (!j.ok) throw new Error(j.message || L('Could not load.', 'ലോഡ് ചെയ്യാനായില്ല.'));
        try { localStorage.setItem(CACHE, JSON.stringify(j.people || [])); } catch (e) {}
        return j.people || [];
    }
    const cached = () => { try { return JSON.parse(localStorage.getItem(CACHE) || '[]') || []; } catch (e) { return []; } };
    // health a trusted person shared WITH me: their uid -> the shares I joined (so I can stop seeing it myself)
    const WK = 'nxTrustWatch';
    const wmap = () => { try { return JSON.parse(localStorage.getItem(WK) || '{}') || {}; } catch (e) { return {}; } };
    const setWmap = m => { try { localStorage.setItem(WK, JSON.stringify(m)); } catch (e) {} };
    async function stopSeeing(uid) {
        const m = wmap(), ids = m[uid] || [];
        if (window.NxFamily) for (const id of ids) await NxFamily.leave(id).catch(() => {});
        delete m[uid]; setWmap(m);
        // and their chip in "Whose health"
        if (window.NxPeople) NxPeople.people().filter(x => x.link === 'receive' && ids.includes(x.share)).forEach(x => NxPeople.remove(x.id));
    }
    // Someone shared their health with me → they also appear in "Whose health" (My Issues) as a family member I receive
    function addPerson(name, shareId) {
        if (!window.NxPeople || !shareId) return;
        if (NxPeople.people().some(x => x.share === shareId)) return;
        const id = NxPeople.add({ name: String(name || 'Trusted person').slice(0, 40), relation: 'Other', icon: '🤝' });
        NxPeople.update(id, { link: 'receive', code: '', share: shareId, trusted: 1 });
    }
    // for shares joined before this existed, or on another page
    function syncPeople(list) {
        const m = wmap(), names = {};
        (list || cached()).forEach(p => { names[p.uid] = p.name || p.email; });
        Object.entries(m).forEach(([uid, ids]) => (ids || []).forEach(id => addPerson(names[uid], id)));
        // a share they stopped (I left, or they removed me) → drop the chip I made for it
        if (window.NxPeople) {
            const live = new Set(Object.values(m).flat());
            NxPeople.people().filter(x => x.trusted && x.link === 'receive' && !live.has(x.share) && !NxPeople.issuesOf(x.id).length).forEach(x => NxPeople.remove(x.id));
        }
    }
    const accepted = list => (list || []).filter(p => p.status === 'accepted' && p.email);

    const css = `
    .nxtp { font-family: Inter, system-ui, sans-serif; }
    .nxtp-add { display: flex; gap: 8px; margin: 0 0 14px; }
    .nxtp-add input { flex: 1; min-width: 0; min-height: 48px; padding: 0 14px; border-radius: 14px; border: 1.5px solid var(--card-border, rgba(127,127,127,.35)); background: transparent; color: inherit; font: 500 16px Inter, system-ui, sans-serif; }
    .nxtp button { min-height: 44px; padding: 0 14px; border-radius: 12px; border: 0; font: 700 14px Inter, system-ui, sans-serif; cursor: pointer; }
    .nxtp .pri { background: #0c9b80; color: #fff; } .nxtp .ghost { background: transparent; color: inherit; border: 1.5px solid var(--card-border, rgba(127,127,127,.35)); }
    .nxtp h4 { margin: 16px 0 8px; font-size: 13px; letter-spacing: .06em; text-transform: uppercase; opacity: .7; }
    .nxtp ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
    .nxtp li { display: grid; grid-template-columns: 42px minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 10px 12px; border-radius: 16px; background: var(--pill-bg, rgba(12,155,128,.08)); }
    .nxtp .av { width: 42px; height: 42px; border-radius: 50%; display: grid; place-items: center; font-weight: 800; background: #0c9b80; color: #fff; }
    .nxtp li b { display: block; font-size: 15.5px; overflow-wrap: anywhere; } .nxtp li small { display: block; opacity: .7; font-size: 12.5px; overflow-wrap: anywhere; }
    .nxtp .acts { display: flex; gap: 6px; } .nxtp .acts button { min-height: 38px; padding: 0 12px; font-size: 13px; }
    .nxtp .msg { min-height: 1.2em; font-size: 13.5px; margin: 8px 0 0; }
    .nxtp li.acc { grid-template-columns: 42px minmax(0, 1fr) auto; }
    .nxtp .share { grid-column: 2 / -1; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 0 2px; border-top: 1px dashed rgba(127,127,127,.3); }
    .nxtp .share span { font-size: 13.5px; line-height: 1.35; } .nxtp .share small { display: block; opacity: .7; font-size: 12px; }
    .nxtp .sw { position: relative; width: 50px; height: 30px; flex: none; }
    .nxtp .sw input { position: absolute; inset: 0; opacity: 0; margin: 0; cursor: pointer; }
    .nxtp .sw i { position: absolute; inset: 0; border-radius: 99px; background: rgba(127,127,127,.4); transition: background .2s; pointer-events: none; }
    .nxtp .sw i::after { content: ''; position: absolute; top: 3px; left: 3px; width: 24px; height: 24px; border-radius: 50%; background: #fff; transition: transform .2s; box-shadow: 0 1px 3px rgba(0,0,0,.3); }
    .nxtp .sw input:checked + i { background: #0c9b80; } .nxtp .sw input:checked + i::after { transform: translateX(20px); }
    .nxtp .sw input:disabled + i { opacity: .45; } .nxtp .sw input:focus-visible + i { outline: 3px solid #f59e0b; outline-offset: 2px; }
    .nxtp .issue-pick { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 4px 0 10px; font-size: 13.5px; }
    .nxtp .issue-pick select { min-height: 40px; border-radius: 10px; padding: 0 10px; border: 1.5px solid var(--card-border, rgba(127,127,127,.35)); background: transparent; color: inherit; font: 600 14px Inter, system-ui, sans-serif; max-width: 100%; }
    .nxtp .issue-pick select option { color: #111; }
    .nxtp-pick { position: fixed; inset: 0; z-index: 10100; background: rgba(10,6,8,.55); display: flex; align-items: flex-end; justify-content: center; padding: 12px; }
    @media (min-width: 700px) { .nxtp-pick { align-items: center; } }
    .nxtp-pick > div { font-family: Inter, system-ui, sans-serif; width: 100%; max-width: 420px; max-height: calc(100vh - 24px); overflow: auto; border-radius: 22px; padding: 18px; background: var(--nx-card, #fff); color: var(--nx-text, #1a1a1a); box-shadow: 0 30px 60px rgba(0,0,0,.35); }
    [data-theme="dark"] .nxtp-pick > div { background: #17181c; color: #f3f4f6; }
    .nxtp-pick h3 { margin: 0 0 4px; font-size: 19px; } .nxtp-pick p { margin: 0 0 12px; opacity: .75; font-size: 13.5px; line-height: 1.4; }
    .nxtp-pick label { display: flex; gap: 12px; align-items: center; padding: 10px 12px; border-radius: 14px; border: 1.5px solid rgba(127,127,127,.3); margin-bottom: 8px; cursor: pointer; }
    .nxtp-pick label input { width: 22px; height: 22px; accent-color: #dc2626; flex: none; }
    .nxtp-pick label b { display: block; } .nxtp-pick label small { opacity: .7; font-size: 12.5px; }
    .nxtp-pick .go { width: 100%; min-height: 52px; border: 0; border-radius: 16px; background: #dc2626; color: #fff; font: 800 16px Inter, system-ui, sans-serif; cursor: pointer; margin-top: 6px; }
    .nxtp-pick .go:disabled { opacity: .5; }
    .nxtp-pick .x { width: 100%; min-height: 44px; border: 0; background: transparent; color: inherit; opacity: .75; font: 700 14.5px Inter, system-ui, sans-serif; cursor: pointer; }
    .nxtp-pick .all { background: none; border: 0; color: #dc2626; font: 700 13.5px Inter, system-ui, sans-serif; cursor: pointer; padding: 4px 0 10px; }`;
    function addCss() { if (document.getElementById('nxtpCss')) return; const s = document.createElement('style'); s.id = 'nxtpCss'; s.textContent = css; document.head.appendChild(s); }
    const initial = n => (String(n || '?').trim()[0] || '?').toUpperCase();

    // ---------- the "Trusted people" page: "Your circle" ----------
    // You in the middle, your people around you. A glowing, flowing link = they can see your health (only if you
    // switched it on). Dashed = waiting for them. Everything else (Distress in one tap) works without sharing.
    const PCSS = `
    .nxc, .nxc-steps { --c-acc: #14b8a6; --c-acc2: #6366f1; --c-warm: #f59e0b; --c-red: #ef4444; --c-card: var(--card-bg, #fff); --c-line: rgba(127,127,127,.22);
        font-family: Inter, system-ui, sans-serif; color: var(--text-primary, #111); }
    .nxc * { box-sizing: border-box; }
    .nxc-hero { position: relative; display: grid; grid-template-columns: minmax(240px, 330px) 1fr; gap: 28px; align-items: center; padding: 26px; border-radius: 28px; overflow: hidden;
        background: radial-gradient(120% 140% at 0% 0%, rgba(20,184,166,.16), transparent 55%), radial-gradient(120% 140% at 100% 100%, rgba(99,102,241,.16), transparent 55%), var(--c-card);
        border: 1px solid var(--c-line); }
    .nxc-hero > * { min-width: 0; }
    @media (max-width: 760px) { .nxc-hero { grid-template-columns: minmax(0, 1fr); padding: 18px; gap: 14px; } .nxc-orbit { width: min(100%, 280px); } }
    .nxc-hero h2 { margin: 0 0 6px; font: 800 clamp(24px, 3vw, 32px)/1.1 var(--mx-font, Inter, system-ui, sans-serif); letter-spacing: -.02em; }
    .nxc-hero h2 em { font-style: normal; background: linear-gradient(90deg, var(--c-acc), var(--c-acc2)); -webkit-background-clip: text; background-clip: text; color: transparent; }
    .nxc-hero p.lead { margin: 0 0 16px; opacity: .78; line-height: 1.5; font-size: 15px; }
    /* the orbit */
    .nxc-orbit { position: relative; width: min(100%, 320px); aspect-ratio: 1; margin: 0 auto; }
    .nxc-ring { position: absolute; inset: 12%; border-radius: 50%; border: 1.5px dashed var(--c-line); }
    .nxc-ring.r2 { inset: 27%; border-style: solid; opacity: .6; }
    .nxc-spin { position: absolute; inset: 0; animation: nxcSpin 60s linear infinite; }
    .nxc-orbit:hover .nxc-spin, .nxc-orbit:focus-within .nxc-spin { animation-play-state: paused; }
    @keyframes nxcSpin { to { transform: rotate(360deg); } }
    .nxc-spin svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
    .nxc-spin line { stroke: var(--c-line); stroke-width: 1.5; stroke-dasharray: 3 6; }
    .nxc-spin line.on { stroke: url(#nxcGrad); stroke-width: 3; stroke-dasharray: 8 8; animation: nxcFlow 1.2s linear infinite; filter: drop-shadow(0 0 6px rgba(20,184,166,.7)); }
    @keyframes nxcFlow { to { stroke-dashoffset: -32; } }
    .nxc-sat { position: absolute; width: 52px; height: 52px; margin: -26px 0 0 -26px; border-radius: 50%; display: grid; place-items: center; cursor: pointer; border: 0; padding: 0;
        font: 800 18px Inter, system-ui, sans-serif; color: #fff; animation: nxcSpin 60s linear infinite reverse; box-shadow: 0 6px 18px rgba(0,0,0,.25); transition: transform .2s; }
    .nxc-orbit:hover .nxc-sat { animation-play-state: paused; }
    .nxc-sat:hover, .nxc-sat:focus-visible { transform: scale(1.15); outline: none; }
    .nxc-sat.on { box-shadow: 0 0 0 3px var(--c-card), 0 0 0 6px var(--c-acc), 0 0 22px 6px rgba(20,184,166,.55); }
    .nxc-sat.wait { opacity: .7; box-shadow: 0 0 0 3px var(--c-card), 0 0 0 5px var(--c-warm); }
    .nxc-sat .tag { position: absolute; right: -4px; bottom: -4px; width: 22px; height: 22px; border-radius: 50%; background: var(--c-card); display: grid; place-items: center; font-size: 12px; box-shadow: 0 2px 6px rgba(0,0,0,.25); }
    .nxc-me { position: absolute; left: 50%; top: 50%; width: 86px; height: 86px; margin: -43px 0 0 -43px; border-radius: 50%; display: grid; place-items: center; text-align: center;
        background: conic-gradient(from 0deg, var(--c-acc), var(--c-acc2), var(--c-acc)); padding: 3px; }
    .nxc-me > div { width: 100%; height: 100%; border-radius: 50%; background: var(--c-card); display: grid; place-items: center; font: 800 13px Inter, system-ui, sans-serif; line-height: 1.1; }
    .nxc-me > div b { display: block; font-size: 26px; }
    .nxc-pulse { position: absolute; left: 50%; top: 50%; width: 86px; height: 86px; margin: -43px 0 0 -43px; border-radius: 50%; border: 2px solid var(--c-acc); animation: nxcPulse 2.8s ease-out infinite; }
    @keyframes nxcPulse { from { transform: scale(1); opacity: .7; } to { transform: scale(3.4); opacity: 0; } }
    .nxc-empty { position: absolute; left: 50%; top: 9%; transform: translate(-50%, -50%); font-size: 12px; opacity: .65; white-space: nowrap; background: var(--c-card); padding: 2px 8px; border-radius: 99px; }
    /* stats */
    .nxc-stats { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 16px; }
    .nxc-stat { display: inline-flex; align-items: center; gap: 8px; padding: 8px 12px; border-radius: 14px; background: rgba(127,127,127,.09); font-size: 13px; }
    .nxc-stat b { font-size: 18px; font-weight: 800; }
    .nxc-stat.g b { color: var(--c-acc); } .nxc-stat.o b { color: var(--c-warm); }
    /* invite */
    .nxc-add { display: flex; gap: 8px; padding: 6px; border-radius: 18px; background: rgba(127,127,127,.1); border: 1.5px solid transparent; transition: border-color .2s, box-shadow .2s; }
    .nxc-add:focus-within { border-color: var(--c-acc); box-shadow: 0 0 0 5px rgba(20,184,166,.15); }
    .nxc-add input { flex: 1; min-width: 0; min-height: 46px; border: 0; background: transparent; color: inherit; font: 500 16px Inter, system-ui, sans-serif; padding: 0 10px; outline: none; }
    .nxc-add button { min-height: 46px; padding: 0 18px; border-radius: 13px; border: 0; color: #fff; font: 800 14.5px Inter, system-ui, sans-serif; cursor: pointer; white-space: nowrap;
        background: linear-gradient(135deg, var(--c-acc), var(--c-acc2)); box-shadow: 0 8px 20px rgba(99,102,241,.35); transition: transform .15s; }
    .nxc-add button:hover { transform: translateY(-1px); } .nxc-add button:active { transform: scale(.97); }
    .nxc-add.fly button span { display: inline-block; animation: nxcFly .9s ease-in forwards; }
    @keyframes nxcFly { 40% { transform: translate(-4px, 2px) rotate(-10deg); } to { transform: translate(60px, -40px) rotate(20deg); opacity: 0; } }
    .nxc-msg { min-height: 1.3em; margin: 10px 2px 0; font-size: 13.5px; font-weight: 600; }
    .nxc-msg.ok { color: var(--c-acc); } .nxc-msg.bad { color: var(--c-red); }
    /* sections + cards */
    .nxc-sec { margin: 26px 0 10px; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
    .nxc-sec h3 { margin: 0; font: 800 13px Inter, system-ui, sans-serif; letter-spacing: .1em; text-transform: uppercase; opacity: .65; }
    .nxc-issue { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; font-size: 13px; opacity: .9; max-width: 100%; }
    .nxc-issue select { min-height: 38px; border-radius: 12px; padding: 0 10px; border: 1.5px solid var(--c-line); background: var(--c-card); color: inherit; font: 700 13.5px Inter, system-ui, sans-serif; max-width: 100%; }
    .nxc-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; }
    .nxc-card { position: relative; padding: 16px; border-radius: 22px; background: var(--c-card); border: 1px solid var(--c-line); transition: transform .2s, box-shadow .2s, border-color .3s;
        animation: nxcIn .4s cubic-bezier(.2, .9, .3, 1.2) both; }
    .nxc-card:hover { transform: translateY(-2px); box-shadow: 0 14px 30px rgba(0,0,0,.12); }
    .nxc-card.on { border-color: rgba(20,184,166,.6); box-shadow: 0 0 0 1px rgba(20,184,166,.35), 0 12px 30px rgba(20,184,166,.15); }
    .nxc-card.req { border-color: rgba(245,158,11,.6); background: linear-gradient(135deg, rgba(245,158,11,.12), transparent 60%), var(--c-card); }
    .nxc-card.flash { animation: nxcFlash 1s ease; }
    @keyframes nxcIn { from { opacity: 0; transform: translateY(10px) scale(.98); } }
    @keyframes nxcFlash { 30% { box-shadow: 0 0 0 4px rgba(20,184,166,.6), 0 0 40px rgba(20,184,166,.5); } }
    .nxc-top { display: grid; grid-template-columns: 50px minmax(0, 1fr) auto; gap: 12px; align-items: center; }
    .nxc-av { width: 50px; height: 50px; border-radius: 50%; display: grid; place-items: center; font: 800 19px Inter, system-ui, sans-serif; color: #fff; }
    .nxc-top b { display: block; font-size: 16px; overflow-wrap: anywhere; color: var(--text-primary, inherit); } .nxc-top small { display: block; opacity: .65; font-size: 12.5px; overflow-wrap: anywhere; color: var(--text-primary, inherit); }
    .nxc-chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 12px 0 0; }
    .nxc-chip { font-size: 11.5px; font-weight: 700; padding: 4px 9px; border-radius: 99px; background: rgba(127,127,127,.12); }
    .nxc-chip.g { background: rgba(20,184,166,.15); color: var(--c-acc); } .nxc-chip.o { background: rgba(245,158,11,.15); color: #b45309; } [data-theme="dark"] .nxc-chip.o { color: #fbbf24; }
    .nxc-btn { min-height: 38px; padding: 0 14px; border-radius: 12px; border: 1.5px solid var(--c-line); background: transparent; color: inherit; font: 700 13px Inter, system-ui, sans-serif; cursor: pointer; }
    .nxc-btn.pri { border: 0; color: #fff; background: linear-gradient(135deg, var(--c-acc), var(--c-acc2)); }
    .nxc-btn.sure { border-color: var(--c-red); color: var(--c-red); }
    .nxc-acts { display: flex; gap: 6px; }
    /* the big share switch */
    .nxc-share { margin-top: 14px; width: 100%; display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 16px; cursor: pointer;
        border: 1.5px solid var(--c-line); background: rgba(127,127,127,.06); color: inherit; text-align: left; font: inherit; transition: background .3s, border-color .3s; }
    .nxc-share .ic { font-size: 22px; transition: transform .4s cubic-bezier(.2, .9, .3, 1.4); }
    .nxc-share b { display: block; font-size: 14px; } .nxc-share small { display: block; opacity: .7; font-size: 12px; line-height: 1.35; margin-top: 2px; }
    .nxc-share .tg { width: 52px; height: 30px; border-radius: 99px; background: rgba(127,127,127,.4); position: relative; transition: background .3s; flex: none; }
    .nxc-share .tg::after { content: ''; position: absolute; top: 3px; left: 3px; width: 24px; height: 24px; border-radius: 50%; background: #fff; box-shadow: 0 2px 5px rgba(0,0,0,.3); transition: transform .3s cubic-bezier(.2, .9, .3, 1.4); }
    .nxc-share[aria-checked="true"] { border-color: rgba(20,184,166,.6); background: linear-gradient(135deg, rgba(20,184,166,.14), rgba(99,102,241,.1)); }
    .nxc-share[aria-checked="true"] .tg { background: linear-gradient(135deg, var(--c-acc), var(--c-acc2)); } .nxc-share[aria-checked="true"] .tg::after { transform: translateX(22px); }
    .nxc-share[aria-checked="true"] .ic { transform: rotate(-12deg) scale(1.15); }
    .nxc-share:disabled { opacity: .55; cursor: progress; } .nxc-share:focus-visible { outline: 3px solid var(--c-warm); outline-offset: 2px; }
    .nxc-drop { margin-top: 8px; padding: 12px; border-radius: 16px; border: 1.5px solid rgba(20,184,166,.35); background: rgba(20,184,166,.06); animation: nxcDrop .35s cubic-bezier(.2, .9, .3, 1.2) both; transform-origin: top; }
    @keyframes nxcDrop { from { opacity: 0; transform: translateY(-8px) scaleY(.9); } }
    .nxc-drop-h { font: 800 12.5px Inter, system-ui, sans-serif; margin-bottom: 8px; }
    .nxc-lv { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    @media (max-width: 420px) { .nxc-lv { grid-template-columns: 1fr; } }
    .nxc-lvb { text-align: left; padding: 10px; border-radius: 12px; border: 1.5px solid var(--c-line); background: var(--c-card); color: inherit; cursor: pointer; font: inherit; transition: border-color .2s, background .2s; }
    .nxc-lvb b { display: block; font-size: 13px; } .nxc-lvb small { display: block; font-size: 11.5px; opacity: .7; margin-top: 2px; line-height: 1.3; }
    .nxc-lvb.on { border-color: var(--c-acc); background: rgba(20,184,166,.12); } .nxc-lvb:disabled { opacity: .55; cursor: default; }
    .nxc-drop-n { display: block; margin-top: 6px; font-size: 11.5px; opacity: .7; }
    .nxc-drop-go { display: flex; align-items: center; justify-content: center; gap: 6px; margin-top: 10px; min-height: 40px; border-radius: 12px; text-decoration: none; color: #fff !important; font: 800 13.5px Inter, system-ui, sans-serif;
        background: linear-gradient(135deg, var(--c-acc), var(--c-acc2)); }
    .nxc-see { grid-template-columns: auto 1fr auto; border-color: rgba(34,197,94,.45); background: rgba(34,197,94,.08); }
    .nxc-see a { color: inherit; font-weight: 700; }
    .nxc-empty-card { padding: 22px; border-radius: 22px; border: 1.5px dashed var(--c-line); text-align: center; opacity: .85; line-height: 1.5; font-size: 14px; }
    .nxc-empty-card .big { font-size: 34px; display: block; margin-bottom: 6px; }
    .nxc-note { font-size: 13px; opacity: .8; line-height: 1.45; margin: 0 0 10px; }
    /* how it works */
    .nxc-steps { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; counter-reset: s; }
    .nxc-steps li { position: relative; padding: 16px; border-radius: 20px; background: var(--c-card); border: 1px solid var(--c-line); font-size: 13.5px; line-height: 1.45; }
    .nxc-steps li .e { width: 44px; height: 44px; border-radius: 14px; display: grid; place-items: center; font-size: 22px; margin-bottom: 10px; background: linear-gradient(135deg, rgba(20,184,166,.18), rgba(99,102,241,.18)); }
    .nxc-steps li b { display: block; font-size: 14.5px; margin-bottom: 3px; }
    .nxc-steps li::before { counter-increment: s; content: counter(s); position: absolute; top: 14px; right: 16px; font: 800 28px Inter, system-ui, sans-serif; opacity: .12; }
    .nxc-burst { position: fixed; pointer-events: none; z-index: 10000; font-size: 20px; animation: nxcBurst 1s ease-out forwards; }
    @keyframes nxcBurst { to { transform: translate(var(--dx), var(--dy)) scale(.6); opacity: 0; } }
    @media (prefers-reduced-motion: reduce) { .nxc *, .nxc-burst { animation: none !important; transition: none !important; } }`;
    const HUES = [[20, 184, 166], [99, 102, 241], [236, 72, 153], [245, 158, 11], [14, 165, 233], [139, 92, 246], [34, 197, 94], [239, 68, 68]];
    const hue = s => { let h = 0; for (const c of String(s || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; const [r, g, b] = HUES[h % HUES.length]; return `linear-gradient(135deg, rgb(${r},${g},${b}), rgb(${Math.max(0, r - 40)},${Math.max(0, g - 50)},${Math.min(255, b + 30)}))`; };
    function burst(el, emojis) {
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const r = el.getBoundingClientRect();
        for (let i = 0; i < 14; i++) {
            const s = document.createElement('span'); s.className = 'nxc-burst'; s.textContent = emojis[i % emojis.length];
            const a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 90;
            s.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px;--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d - 30}px`;
            document.body.appendChild(s); setTimeout(() => s.remove(), 1100);
        }
    }

    async function manage(box) {
        addCss();
        if (!document.getElementById('nxcCss')) { const s = document.createElement('style'); s.id = 'nxcCss'; s.textContent = PCSS; document.head.appendChild(s); }
        box.classList.add('nxc');
        let people = cached(), msg = '', msgKind = '', flash = '';
        // ---- sharing my health (one medical issue at a time) with a trusted person: off unless I turn it on ----
        const issue = window.neutrixActiveIssue || null;
        let issues = []; try { issues = JSON.parse(localStorage.getItem('neutrixIssues') || '[]') || []; } catch (e) {}
        const PK = issue ? 'nxTrustOffers::' + issue.id : '';
        const pend = () => { if (!PK) return {}; try { const o = JSON.parse(localStorage.getItem(PK) || '{}') || {}; Object.keys(o).forEach(k => { if (!o[k] || o[k].exp < Date.now()) delete o[k]; }); return o; } catch (e) { return {}; } };
        const setPend = o => { try { if (PK) localStorage.setItem(PK, JSON.stringify(o)); } catch (e) {} };
        // every code I ever sent each person for this issue (so stopping really ends all of them)
        const SK2 = issue ? 'nxTrustSent::' + issue.id : '';
        const sent = () => { try { return JSON.parse(localStorage.getItem(SK2) || '{}') || {}; } catch (e) { return {}; } };
        const setSent = o => { try { if (SK2) localStorage.setItem(SK2, JSON.stringify(o)); } catch (e) {} };
        let viewers = new Set(), levels = {}, busy = '';
        const meName = myName() || L('You', 'നിങ്ങൾ');
        const shareState = uid => viewers.has(uid) ? 'on' : (pend()[uid] ? 'wait' : 'off');

        const orbit = (acc, inc, sent) => {
            const all = [...acc, ...sent, ...inc].slice(0, 12), n = all.length;
            const pos = all.map((p, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / Math.max(n, 1); return { p, x: 50 + 38 * Math.cos(a), y: 50 + 38 * Math.sin(a) }; });
            return `<div class="nxc-orbit" aria-label="${esc(L('Your circle', 'നിങ്ങളുടെ വലയം'))}">
                <div class="nxc-ring"></div><div class="nxc-ring r2"></div><div class="nxc-pulse" aria-hidden="true"></div>
                <div class="nxc-spin"><svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="nxcGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#14b8a6"/><stop offset="1" stop-color="#6366f1"/></linearGradient></defs>
                    ${pos.map(({ p, x, y }) => `<line x1="50" y1="50" x2="${x.toFixed(2)}" y2="${y.toFixed(2)}" class="${p.status === 'accepted' && shareState(p.uid) === 'on' ? 'on' : ''}" vector-effect="non-scaling-stroke"/>`).join('')}</svg>
                    ${pos.map(({ p, x, y }) => { const st = p.status !== 'accepted' ? 'wait' : shareState(p.uid);
                        const tag = p.status === 'incoming' ? '✉️' : p.status === 'sent' ? '⏳' : st === 'on' ? '🩺' : st === 'wait' ? '⏳' : '🛡️';
                        return `<button type="button" class="nxc-sat ${st}" data-jump="${esc(p.uid)}" style="left:${x}%;top:${y}%;background:${hue(p.email || p.name)}" title="${esc(p.name || p.email)}" aria-label="${esc(p.name || p.email)}">${esc(initial(p.name || p.email))}<span class="tag" aria-hidden="true">${tag}</span></button>`; }).join('')}
                </div>
                <div class="nxc-me"><div><span><b>${esc(initial(meName))}</b>${esc(L('You', 'നിങ്ങൾ'))}</span></div></div>
                ${n ? '' : `<span class="nxc-empty">${esc(L('Your circle is empty', 'വലയം ശൂന്യമാണ്'))}</span>`}
            </div>`;
        };
        const card = (p, kind) => {
            const st = kind === 'acc' ? shareState(p.uid) : '';
            const chips = kind === 'inc' ? `<span class="nxc-chip o">✉️ ${esc(L('Wants to add you', 'നിങ്ങളെ ചേർക്കാൻ ആഗ്രഹിക്കുന്നു'))}</span>`
                : kind === 'sent' ? `<span class="nxc-chip o">⏳ ${esc(L('Waiting for them to accept', 'അവർ സ്വീകരിക്കാൻ കാത്തിരിക്കുന്നു'))}</span>`
                : `<span class="nxc-chip">🛡️ ${esc(L('Trusted', 'വിശ്വസ്തൻ'))}</span><span class="nxc-chip">🆘 ${esc(L('Gets your Distress alerts', 'ഡിസ്ട്രസ് അലേർട്ടുകൾ ലഭിക്കും'))}</span>${st === 'on' ? `<span class="nxc-chip g">🩺 ${esc(L('Sees your health', 'ആരോഗ്യം കാണുന്നു'))}</span>` : st === 'wait' ? `<span class="nxc-chip o">⏳ ${esc(L('Sharing starts when they open Neutrix', 'അവർ Neutrix തുറക്കുമ്പോൾ തുടങ്ങും'))}</span>` : ''}`;
            const acts = kind === 'inc' ? `<button type="button" class="nxc-btn pri" data-a="accept">${esc(L('Accept', 'സ്വീകരിക്കുക'))}</button><button type="button" class="nxc-btn" data-a="decline">${esc(L('Decline', 'നിരസിക്കുക'))}</button>`
                : kind === 'sent' ? `<button type="button" class="nxc-btn" data-a="cancel">${esc(L('Cancel', 'റദ്ദാക്കുക'))}</button>`
                : `<button type="button" class="nxc-btn" data-a="remove" aria-label="${esc(L('Remove', 'നീക്കുക'))} ${esc(p.name || '')}">${esc(L('Remove', 'നീക്കുക'))}</button>`;
            const on = st === 'on' || st === 'wait';
            const theirs = kind === 'acc' && (wmap()[p.uid] || []).length;
            const seeRow = !theirs ? '' : `<div class="nxc-share nxc-see" style="cursor:default"><span class="ic" aria-hidden="true">💚</span>
                <span><b>${esc(L('They share their health with you', 'അവർ ആരോഗ്യം നിങ്ങളുമായി പങ്കിടുന്നു'))}</b><small>${esc(L('See it in Looking after.', '"ശ്രദ്ധിക്കുന്നവർ" എന്നതിൽ കാണാം.'))} <a href="caregiver.html">${esc(L('Open', 'തുറക്കുക'))} →</a></small></span>
                <button type="button" class="nxc-btn" data-a="unsee">${esc(L('Stop seeing', 'കാണുന്നത് നിർത്തുക'))}</button></div>`;
            const share = kind !== 'acc' ? '' : !issue ? '' : `<button type="button" class="nxc-share" role="switch" aria-checked="${on}" data-share ${busy === p.uid ? 'disabled' : ''}>
                <span class="ic" aria-hidden="true">${on ? '🩺' : '🔒'}</span>
                <span><b>${esc(on ? L('Sharing my health', 'ആരോഗ്യം പങ്കിടുന്നു') : L('My health is private', 'എന്റെ ആരോഗ്യം സ്വകാര്യം'))}</b><small>${esc(on
                    ? L(`They can see “${issue.title}” in Looking after. Tap to stop.`, `അവർക്ക് “${issue.title}” കാണാം. നിർത്താൻ തൊടുക.`)
                    : L(`Tap to let them see “${issue.title}”.`, `“${issue.title}” കാണാൻ അനുവദിക്കാൻ തൊടുക.`))}</small></span>
                <span class="tg" aria-hidden="true"></span></button>${!on ? '' : `<div class="nxc-drop" role="group" aria-label="${esc(L('Medical sharing', 'മെഡിക്കൽ പങ്കിടൽ'))}">
                    <div class="nxc-drop-h">🩺 ${esc(L('Medical sharing: what can they see?', 'മെഡിക്കൽ പങ്കിടൽ: അവർക്ക് എന്ത് കാണാം?'))}</div>
                    <div class="nxc-lv">${[['full', '🗂️', L('Everything', 'എല്ലാം'), L('Doses, reports, progress, exercise, 3D view, doctor notes', 'ഡോസുകൾ, റിപ്പോർട്ടുകൾ, പുരോഗതി, വ്യായാമം, 3D')], ['basic', '💊', L('Doses & alerts only', 'ഡോസുകളും അലേർട്ടുകളും മാത്രം'), L('Today\'s medicines and warning signs', 'ഇന്നത്തെ മരുന്നുകളും മുന്നറിയിപ്പുകളും')]]
                        .map(([v, ic, t, sub]) => `<button type="button" class="nxc-lvb${(levels[p.uid] || 'full') === v ? ' on' : ''}" data-level="${v}" ${st === 'on' ? '' : 'disabled'} aria-pressed="${(levels[p.uid] || 'full') === v}"><b>${ic} ${esc(t)}</b><small>${esc(sub)}</small></button>`).join('')}</div>
                    ${st === 'on' ? '' : `<small class="nxc-drop-n">${esc(L('You can change this once they open it.', 'അവർ തുറന്നശേഷം മാറ്റാം.'))}</small>`}
                    <a class="nxc-drop-go" href="family.html?issue=${encodeURIComponent(issue.id)}">⚙️ ${esc(L('Open Family Sharing', 'കുടുംബ പങ്കിടൽ തുറക്കുക'))} →</a></div>`}`;
            return `<article class="nxc-card ${kind === 'inc' ? 'req' : ''} ${st === 'on' ? 'on' : ''} ${flash === p.uid ? 'flash' : ''}" data-uid="${esc(p.uid)}" id="nxc-${esc(p.uid)}">
                <div class="nxc-top"><span class="nxc-av" style="background:${hue(p.email || p.name)}" aria-hidden="true">${esc(initial(p.name || p.email))}</span>
                    <div><b>${esc(p.name || p.email)}</b><small>${esc(p.email || '')}</small></div><div class="nxc-acts">${acts}</div></div>
                <div class="nxc-chips">${chips}${theirs ? `<span class="nxc-chip g">💚 ${esc(L('Shares their health with you', 'ആരോഗ്യം നിങ്ങളുമായി പങ്കിടുന്നു'))}</span>` : ''}</div>${share}${seeRow}</article>`;
        };
        const issueLine = () => !issues.length
            ? `<p class="nxc-note">🔒 ${esc(L('Being trusted never shows them your health. To share it with someone, first add a medical issue in', 'വിശ്വസ്തരായാലും ആരോഗ്യം അവർ കാണില്ല. പങ്കിടാൻ ആദ്യം ഒരു പ്രശ്നം ചേർക്കുക:'))} <a href="issues.html">${esc(L('My Issues', 'എന്റെ പ്രശ്നങ്ങൾ'))}</a>.</p>`
            : `<label class="nxc-issue">${esc(L('Sharing switches are for', 'പങ്കിടൽ ഇതിന്'))} <select aria-label="${esc(L('Medical issue', 'ആരോഗ്യ പ്രശ്നം'))}">${issue ? '' : `<option value="">${esc(L('Choose a medical issue…', 'ഒരു പ്രശ്നം തിരഞ്ഞെടുക്കുക…'))}</option>`}${issues.map(i => `<option value="${esc(i.id)}" ${issue && i.id === issue.id ? 'selected' : ''}>${esc((i.icon || '🩺') + ' ' + (i.title || ''))}</option>`).join('')}</select></label>`;
        const draw = () => {
            const inc = people.filter(p => p.status === 'incoming'), acc = people.filter(p => p.status === 'accepted'), sent = people.filter(p => p.status === 'sent');
            const sharing = acc.filter(p => shareState(p.uid) !== 'off').length;
            const focus = document.activeElement && box.contains(document.activeElement) && document.activeElement.name === 'e' ? document.activeElement.value : null;
            box.innerHTML = `<section class="nxc-hero">${orbit(acc, inc, sent)}
                <div><h2>${esc(L('Your', 'നിങ്ങളുടെ'))} <em>${esc(L('circle', 'വലയം'))}</em> 🤝</h2>
                    <p class="lead">${esc(L('The people who have your back. One tap on Distress alerts all of them with your live location. Your health stays private unless you choose to share it.', 'നിങ്ങൾക്കൊപ്പം നിൽക്കുന്നവർ. ഡിസ്ട്രസിൽ ഒറ്റ ടാപ്പിൽ എല്ലാവർക്കും ലൈവ് ലൊക്കേഷനോടെ അലേർട്ട്. നിങ്ങൾ തീരുമാനിക്കാതെ ആരോഗ്യ വിവരങ്ങൾ ആരും കാണില്ല.'))}</p>
                    <div class="nxc-stats"><span class="nxc-stat"><b>${acc.length}</b>${esc(L('trusted', 'വിശ്വസ്തർ'))}</span><span class="nxc-stat g"><b>${sharing}</b>${esc(L('see your health', 'ആരോഗ്യം കാണുന്നു'))}</span>${inc.length + sent.length ? `<span class="nxc-stat o"><b>${inc.length + sent.length}</b>${esc(L('pending', 'തീർപ്പാകാത്തവ'))}</span>` : ''}</div>
                    <form class="nxc-add"><input type="email" name="e" required autocomplete="email" inputmode="email" placeholder="${esc(L('Their email (their Neutrix account)', 'അവരുടെ ഇമെയിൽ (Neutrix അക്കൗണ്ട്)'))}" aria-label="${esc(L('Email', 'ഇമെയിൽ'))}">
                        <button type="submit"><span>✈️</span> ${esc(L('Invite', 'ക്ഷണിക്കുക'))}</button></form>
                    <p class="nxc-msg ${msgKind}" aria-live="polite">${esc(msg)}</p></div></section>
                ${inc.length ? `<div class="nxc-sec"><h3>✉️ ${esc(L('Requests for you', 'നിങ്ങൾക്കുള്ള അഭ്യർത്ഥനകൾ'))}</h3></div><div class="nxc-grid">${inc.map(p => card(p, 'inc')).join('')}</div>` : ''}
                <div class="nxc-sec"><h3>🛡️ ${esc(L('Your trusted people', 'നിങ്ങളുടെ വിശ്വസ്തർ'))}</h3>${acc.length ? issueLine() : ''}</div>
                ${acc.length ? `<div class="nxc-grid">${acc.map(p => card(p, 'acc')).join('')}</div>`
                    : `<div class="nxc-empty-card"><span class="big">🌱</span>${esc(L('Nobody yet. Invite family or friends by their email above. Once they accept, they are one tap away in an emergency.', 'ഇതുവരെ ആരുമില്ല. മുകളിൽ ഇമെയിൽ നൽകി കുടുംബത്തെയോ സുഹൃത്തുക്കളെയോ ക്ഷണിക്കുക.'))}</div>`}
                ${sent.length ? `<div class="nxc-sec"><h3>⏳ ${esc(L('Invites you sent', 'നിങ്ങൾ അയച്ച ക്ഷണങ്ങൾ'))}</h3></div><div class="nxc-grid">${sent.map(p => card(p, 'sent')).join('')}</div>` : ''}`;
            if (focus != null) { const i = box.querySelector('input[name=e]'); i.value = focus; i.focus(); }
            flash = '';
        };
        draw();
        const say = (t, kind) => { msg = t; msgKind = kind || ''; };
        const run = async body => {
            say(L('Saving…', 'സേവ് ചെയ്യുന്നു…')); draw();
            try {
                people = await api(body);
                if (body.action === 'request') {
                    const done = people.find(p => p.email === body.email && p.status === 'accepted');
                    say(done ? L('✓ You are now each other\'s trusted people!', '✓ ഇപ്പോൾ പരസ്പരം വിശ്വസ്തർ!') : L('✈️ Invite sent! They will see it in their Neutrix.', '✈️ ക്ഷണം അയച്ചു! അവരുടെ Neutrix-ൽ കാണും.'), 'ok');
                    const f = box.querySelector('.nxc-add'); if (f) { f.classList.add('fly'); }
                } else if (body.action === 'accept') { say(L('🎉 Welcome to your circle!', '🎉 നിങ്ങളുടെ വലയത്തിലേക്ക് സ്വാഗതം!'), 'ok'); flash = body.uid; }
                else say('');
            } catch (e) { say(e.message, 'bad'); }
            draw();
            if (body.action === 'accept') { const c = document.getElementById('nxc-' + body.uid); if (c) burst(c, ['🎉', '🤝', '💚', '✨']); }
            if (body.action === 'request' && msgKind === 'ok') { const f = box.querySelector('.nxc-add'); if (f) burst(f, ['✈️', '✨', '💌']); }
        };
        box.addEventListener('submit', e => { e.preventDefault(); const v = e.target.e && e.target.e.value.trim().toLowerCase(); if (v) run({ action: 'request', email: v }); });
        box.addEventListener('click', async e => {
            const j = e.target.closest('[data-jump]');
            if (j) { const c = document.getElementById('nxc-' + j.dataset.jump); if (c) { c.scrollIntoView({ behavior: 'smooth', block: 'center' }); c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash'); } return; }
            const sw = e.target.closest('[data-share]');
            if (sw) { toggleShare(sw); return; }
            const lv = e.target.closest('[data-level]');
            if (lv && !lv.disabled) {
                const uid = lv.closest('[data-uid]').dataset.uid;
                try { await NxFamily.setLevel(uid, lv.dataset.level); levels[uid] = lv.dataset.level; say(lv.dataset.level === 'basic' ? L('✓ They now see only doses and alerts.', '✓ ഇനി ഡോസുകളും അലേർട്ടുകളും മാത്രം.') : L('✓ They can now see everything.', '✓ ഇനി എല്ലാം കാണാം.'), 'ok'); }
                catch (err) { say(L('Could not change it. Try again.', 'മാറ്റാനായില്ല. വീണ്ടും ശ്രമിക്കുക.'), 'bad'); }
                draw(); return;
            }
            const b = e.target.closest('[data-a]'), cardEl = e.target.closest('[data-uid]');
            if (!b || !cardEl) return;
            if (b.dataset.a === 'remove' && b.dataset.sure !== '1') { b.dataset.sure = '1'; b.classList.add('sure'); b.textContent = L('Tap again to remove', 'നീക്കാൻ വീണ്ടും തൊടുക'); return; }
            if (b.dataset.a === 'unsee') {
                if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.classList.add('sure'); b.textContent = L('Tap again', 'വീണ്ടും തൊടുക'); return; }
                const who = (people.find(x => x.uid === cardEl.dataset.uid) || {}).name || '';
                await stopSeeing(cardEl.dataset.uid); say(L(`✓ You no longer see ${who}'s health. They can share again anytime.`, `✓ ഇനി ${who}-ന്റെ ആരോഗ്യം കാണില്ല.`), 'ok'); draw(); return;
            }
            // removing someone ends sharing both ways
            if (b.dataset.a === 'remove') { stopSharing(cardEl.dataset.uid).catch(() => {}); stopSeeing(cardEl.dataset.uid).catch(() => {}); }
            run({ action: b.dataset.a, uid: cardEl.dataset.uid });
        });
        box.addEventListener('change', e => { if (e.target.matches('.nxc-issue select') && e.target.value) location.href = 'trusted.html?issue=' + encodeURIComponent(e.target.value); });
        async function toggleShare(sw) {
            const cardEl = sw.closest('[data-uid]'), uid = cardEl && cardEl.dataset.uid, p = people.find(x => x.uid === uid);
            if (!p || !issue || !window.NxFamily || busy) return;
            const turnOn = sw.getAttribute('aria-checked') !== 'true';
            busy = uid; say(turnOn ? L('Sharing…', 'പങ്കിടുന്നു…') : L('Stopping…', 'നിർത്തുന്നു…')); draw();
            let inv = null;
            try {
                if (turnOn) {
                    inv = await NxFamily.invite({ level: 'full', label: (p.name || p.email || '').slice(0, 40) });
                    await api({ action: 'offer', uid, code: inv.code, issue: String(issue.title || '').slice(0, 80) });
                    const o = pend(); o[uid] = { code: inv.code, exp: inv.exp }; setPend(o);
                    const sc = sent(); sc[uid] = [...new Set([...(sc[uid] || []), inv.code])].slice(-10); setSent(sc);
                    say(L(`🩺 ${p.name || p.email} can now see “${issue.title}”.`, `🩺 ${p.name || p.email}-ന് ഇപ്പോൾ “${issue.title}” കാണാം.`), 'ok'); flash = uid;
                } else {
                    await stopSharing(uid);
                    say(L(`🔒 Private again. ${p.name || p.email} can't see your health.`, `🔒 വീണ്ടും സ്വകാര്യം. ${p.name || p.email}-ന് കാണാനാവില്ല.`), 'ok');
                }
            } catch (err) {
                console.warn('[trusted] share', err);
                if (inv) NxFamily.cancelInvite(inv.code).catch(() => {});      // don't leave an unused code behind
                const m = String(err && err.message || '');
                say(m === 'not-signed-in' || /sign in/i.test(m) ? L('Please sign in again, then try.', 'വീണ്ടും സൈൻ ഇൻ ചെയ്ത് ശ്രമിക്കുക.')
                    : /offline|network|fetch/i.test(m) ? L('No internet. Check your connection and try again.', 'ഇന്റർനെറ്റ് ഇല്ല. വീണ്ടും ശ്രമിക്കുക.')
                    : (m && m.length < 120 ? m : L('Could not change sharing. Try again.', 'പങ്കിടൽ മാറ്റാനായില്ല. വീണ്ടും ശ്രമിക്കുക.')), 'bad');
            }
            busy = ''; draw();
            if (turnOn && msgKind === 'ok') { const c = document.getElementById('nxc-' + uid); if (c) burst(c.querySelector('.nxc-share') || c, ['🩺', '💚', '✨']); }
        }
        async function stopSharing(uid) {
            if (!issue || !window.NxFamily) return;
            const o = pend(), sc = sent();
            if (viewers.has(uid)) await NxFamily.removeViewer(uid);
            const codes = [...new Set([...(sc[uid] || []), ...(o[uid] ? [o[uid].code] : [])])];
            for (const c of codes) {
                await (NxFamily.revokeCode ? NxFamily.revokeCode(c) : NxFamily.cancelInvite(c)).catch(() => {});
                await api({ action: 'unoffer', uid, code: c }).catch(() => {});
            }
            delete o[uid]; setPend(o); delete sc[uid]; setSent(sc);
            viewers.delete(uid);
        }
        try { people = await api({ action: 'list' }); } catch (e) { say(e.message, 'bad'); }
        draw();
        // who can see this issue right now (live)
        if (issue && window.NxFamily) {
            NxFamily.viewers(list => {
                viewers = new Set((list || []).map(v => v.uid)); levels = {}; (list || []).forEach(v => { levels[v.uid] = v.level === 'basic' ? 'basic' : 'full'; });
                const o = pend(); let ch = false; viewers.forEach(u => { if (o[u]) { delete o[u]; ch = true; } }); if (ch) setPend(o);
                if (!busy) draw();
            }, () => {}).catch(() => {});
        }
        // health someone in my circle shared with me
        takeOffers(people).then(n => { if (n) { say(L('💚 Someone in your circle shared their health with you. See Looking after.', '💚 ഒരാൾ ആരോഗ്യം പങ്കിട്ടു: "ശ്രദ്ധിക്കുന്നവർ" കാണുക.'), 'ok'); draw(); } });
    }

    // ---------- the other side: a trusted person shared their health with me → join it (as if I typed their code) ----------
    async function takeOffers(list) {
        if (!window.NxFamily) return 0;
        let taken = 0;
        try { list = list || await api({ action: 'list' }); } catch (e) { try { syncPeople(cached()); } catch (x) {} return 0; }   // offline: still show who I already see
        for (const p of list || []) for (const o of p.offers || []) {
            let done = false;
            try {
                const en = await NxFamily.redeem(o.code); done = true;
                let can = true; try { await NxFamily.read(en.id); } catch (x) { can = false; }     // an old code they already stopped
                if (can) { taken++; const m = wmap(); m[p.uid] = [...new Set([...(m[p.uid] || []), en.id])]; setWmap(m); addPerson(p.name || p.email, en.id); }
            }
            catch (e) { done = ['nocode', 'used', 'expired', 'code', 'own'].includes(e && e.message); }
            if (done) await api({ action: 'took', uid: p.uid, code: o.code }).catch(() => {});
        }
        try { syncPeople(list); } catch (e) {}
        return taken;
    }

    // ---------- the picker the Distress button opens ----------
    // onSend(emails) runs with the chosen emails; label: the button text
    function pick(onSend, label) {
        addCss();
        const w = document.createElement('div');
        w.className = 'nxtp-pick'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true');
        let people = accepted(cached());
        const draw = (note) => {
            w.innerHTML = `<div><h3>🤝 ${esc(L('Send to trusted people', 'വിശ്വസ്തർക്ക് അയയ്ക്കുക'))}</h3>
                <p>${esc(L('Family or friends you added in Profile. They get a loud alarm in Neutrix with your live map.', 'പ്രൊഫൈലിൽ ചേർത്ത കുടുംബം / സുഹൃത്തുക്കൾ. അവർക്ക് Neutrix-ൽ ഉച്ചത്തിലുള്ള അലാറവും ലൈവ് മാപ്പും ലഭിക്കും.'))}</p>
                ${people.length ? `${people.length > 1 ? `<button type="button" class="all">${esc(L('Select everyone', 'എല്ലാവരെയും തിരഞ്ഞെടുക്കുക'))}</button>` : ''}
                    ${people.map(p => `<label><input type="checkbox" value="${esc(p.email)}" ${people.length === 1 ? 'checked' : ''}><div><b>${esc(p.name || p.email)}</b><small>${esc(p.email)}</small></div></label>`).join('')}
                    <button type="button" class="go">${esc(label || L('Send alarm', 'അലാറം അയയ്ക്കുക'))}</button>`
                    : `<p><b>${esc(note || L('No trusted people yet.', 'ഇതുവരെ വിശ്വസ്തർ ഇല്ല.'))}</b> <a href="trusted.html">${esc(L('Add them in Profile → Trusted people', 'പ്രൊഫൈൽ → വിശ്വസ്തർ എന്നതിൽ ചേർക്കുക'))}</a></p>`}
                <button type="button" class="x">${esc(L('Close', 'അടയ്ക്കുക'))}</button></div>`;
            const go = w.querySelector('.go');
            const upd = () => { if (go) go.disabled = !w.querySelector('input:checked'); };
            w.querySelectorAll('input').forEach(i => i.addEventListener('change', upd)); upd();
            const all = w.querySelector('.all'); if (all) all.onclick = () => { w.querySelectorAll('input').forEach(i => { i.checked = true; }); upd(); };
            if (go) go.onclick = () => { const emails = [...w.querySelectorAll('input:checked')].map(i => i.value); w.remove(); onSend(emails); };
            w.querySelector('.x').onclick = () => w.remove();
        };
        draw(people.length ? '' : L('Loading…', 'ലോഡ് ചെയ്യുന്നു…'));
        w.addEventListener('click', e => { if (e.target === w) w.remove(); });
        document.body.appendChild(w);
        // fresh list (the cached one shows at once, even offline)
        api({ action: 'list' }).then(l => { const n = accepted(l); if (document.body.contains(w) && JSON.stringify(n) !== JSON.stringify(people)) { people = n; draw(); } })
            .catch(e => { if (!people.length && document.body.contains(w)) draw(e.message); });
    }

    window.NxTrusted = { manage, pick, takeOffers, list: () => api({ action: 'list' }), cached: () => accepted(cached()) };
})();
