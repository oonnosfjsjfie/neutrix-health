// =====================================================
// nx-demotour.js: the guided tour for the live demo (only in a demo tab; loaded by demo-mode.js).
// Small pop-ups point at the real buttons, one at a time, saying what it is and what to try, with a spotlight
// on the thing. Each page has its own short tour; the last step of one leads to the next page, so the whole
// demo is a walk: Dashboard → Medicine schedule → My Care → Safety & easy mode → Trusted people.
// Shown once per page (replay any time with the 🧭 Guide button). Works on phone and PC, light and dark, and
// in every language (the pop-ups are translated like the rest of the page).
// =====================================================
(function () {
    if (!window.NX_DEMO || window.NxTour) return;
    const ml = () => { try { return (window.neutrixLang || localStorage.getItem('neutrixLang')) === 'Malayalam'; } catch (e) { return false; } };
    const L = (en, m) => (ml() && m ? m : en);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const page = location.pathname.split('/').pop() || 'index.html';
    const phone = () => document.documentElement.classList.contains('nx-app-ui') || innerWidth < 760;
    const vis = el => { if (!el) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 2 && r.height > 2 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
    const pick = sels => { for (const s of [].concat(sels)) { for (const el of document.querySelectorAll(s)) if (vis(el)) return el; } return null; };

    // ---------- the tour, page by page (target: one or more selectors; first visible one wins) ----------
    const TOURS = {
        'index.html': [
            { title: L('Welcome to the Neutrix demo 👋', 'Neutrix ഡെമോയിലേക്ക് സ്വാഗതം 👋'), text: L('Meet Asha, a sample patient back home after heart bypass surgery. We\'ll show you around in a minute. Everything here is pretend: nothing is sent to anyone.', 'ഹൃദയ ശസ്ത്രക്രിയ കഴിഞ്ഞ് വീട്ടിലെത്തിയ ആശ എന്ന സാമ്പിൾ രോഗിയെ പരിചയപ്പെടൂ. ഇവിടെ ഒന്നും ആർക്കും അയയ്ക്കില്ല.') },
            { target: ['.nx-distress-btn', '.nx-ab-distress'], title: L('🔴 Distress button', '🔴 ഡിസ്ട്രസ് ബട്ടൺ'), text: L('One tap rings a loud alarm on family and trusted people\'s phones with Asha\'s live location, even with the app closed. No internet? It sends an SMS.', 'ഒറ്റ ടാപ്പിൽ കുടുംബത്തിന്റെ ഫോണിൽ ലൈവ് ലൊക്കേഷനോടെ ഉച്ചത്തിലുള്ള അലാറം.') },
            { target: ['.nx-sos-btn', '.nx-ab-sos'], title: L('🆘 Emergency card', '🆘 അടിയന്തര കാർഡ്'), text: L('Allergies, medicines, blood group and who to call, ready for a doctor or paramedic. Works offline.', 'അലർജി, മരുന്നുകൾ, രക്തഗ്രൂപ്പ്: ഡോക്ടർക്കായി തയ്യാർ.') },
            { target: ['.nxa-btn', '.nx-tab[data-tab="emma"]'], title: L('✨ Emma, the voice assistant', '✨ എമ്മ, ശബ്ദ സഹായി'), text: L('Ask anything by voice in English, Malayalam, Hindi or Tamil: "What do I take tonight?" She can also open pages for you.', 'ഇംഗ്ലീഷ്, മലയാളം, ഹിന്ദി, തമിഴ്: എന്തും ചോദിക്കാം.') },
            { target: ['#langToggle', '#langToggleBtn'], title: L('🌐 Four languages', '🌐 നാല് ഭാഷകൾ'), text: L('Switch the whole app to हिन्दी, தமிழ் or മലയാളം. Even the AI summaries change language.', 'മുഴുവൻ ആപ്പും ഭാഷ മാറും.') },
            { target: ['.nxn-bell'], title: L('🔔 Reminders & alerts', '🔔 ഓർമ്മപ്പെടുത്തലുകൾ'), text: L('Medicine times, missed doses, family alerts, weather and air warnings all land here.', 'മരുന്ന് സമയം, വിട്ടുപോയ ഡോസ്, കുടുംബ അലേർട്ടുകൾ.') },
            { target: ['#nxsDay .nxs-slots', 'a.dash-tile[href^="schedule.html"]', '.nxdl-tool a[href^="schedule.html"]', '.nxdl-li a[href^="schedule.html"]', '.nx-side-item[href^="schedule.html"]', '.nx-tab[data-tab="medicines"]'], title: L('💊 Today\'s medicines', '💊 ഇന്നത്തെ മരുന്നുകൾ'), text: L('Neutrix read Asha\'s discharge papers and turned them into a daily plan. Let\'s open it.', 'ഡിസ്ചാർജ് പേപ്പറുകളിൽ നിന്ന് ദിവസേനയുള്ള പ്ലാൻ.'), next: 'schedule.html', nextLabel: L('Open the medicine schedule →', 'മരുന്ന് ഷെഡ്യൂൾ തുറക്കുക →') },
        ],
        'schedule.html': [
            { target: ['#dayLabel', '#todayBadge'], title: L('📅 Today\'s plan', '📅 ഇന്നത്തെ പ്ലാൻ'), text: L('Every medicine for the day, by morning, afternoon, evening and night. Use the arrows to look at other days.', 'ദിവസത്തെ എല്ലാ മരുന്നുകളും സമയം തിരിച്ച്.') },
            { target: ['.dose-row input[type="checkbox"]', '.dose-row'], title: L('✅ Try it: tick a dose', '✅ പരീക്ഷിക്കൂ: ഒരു ഡോസ് ടിക്ക് ചെയ്യൂ'), text: L('Tap the box when a medicine is taken. Family watching Asha see it straight away, and get an alert if a dose is missed.', 'മരുന്ന് കഴിച്ചാൽ ബോക്സിൽ തൊടുക. കുടുംബത്തിന് ഉടൻ കാണാം.'), tryIt: true },
            { target: ['.slot-take'], title: L('👆 All at once', '👆 എല്ലാം ഒരുമിച്ച്'), text: L('Took everything for this time of day? One button marks them all.', 'ഒരു ബട്ടണിൽ എല്ലാം അടയാളപ്പെടുത്താം.') },
            { target: ['.pc-btn'], title: L('📷 Is this the right pill?', '📷 ഇത് ശരിയായ മരുന്നാണോ?'), text: L('Take a photo of a medicine strip: Neutrix checks it is on the plan and warns about mix-ups.', 'മരുന്നിന്റെ ഫോട്ടോ എടുത്താൽ പ്ലാനിലുണ്ടോ എന്ന് നോക്കും.') },
            { target: ['.cal-cta'], title: L('📲 Phone reminders', '📲 ഫോൺ ഓർമ്മപ്പെടുത്തൽ'), text: L('Add every medicine time to Google or iPhone Calendar in one tap.', 'ഒറ്റ ടാപ്പിൽ കലണ്ടറിൽ ചേർക്കാം.'), next: 'care.html', nextLabel: L('Next: My Care →', 'അടുത്തത്: എന്റെ പരിചരണം →') },
        ],
        'care.html': [
            { target: ['#careUrgent'], title: L('🚨 When to get help now', '🚨 എപ്പോൾ സഹായം തേടണം'), text: L('The warning signs for Asha\'s exact conditions, in plain words, with call buttons for 108 and 112.', 'ആശയുടെ രോഗങ്ങൾക്കുള്ള മുന്നറിയിപ്പ് ലക്ഷണങ്ങൾ, 108/112 ബട്ടണുകൾ.') },
            { target: ['#careSafety'], title: L('🛡️ Medicine safety check', '🛡️ മരുന്ന് സുരക്ഷ'), text: L('Checks her medicines against each other and her allergies, and explains any clash simply.', 'മരുന്നുകൾ തമ്മിലും അലർജിയുമായും പരിശോധിക്കും.') },
            { target: ['#careRefill'], title: L('🛒 Running low?', '🛒 തീരാറായോ?'), text: L('Neutrix counts the pills left. Turn on one-tap refills in Settings and an Order button appears here.', 'ബാക്കി ഗുളികകൾ കണക്കാക്കും; ഓർഡർ ബട്ടൺ.') },
            { target: ['#careEnv'], title: L('🌦️ Weather & air', '🌦️ കാലാവസ്ഥയും വായുവും'), text: L('Heat, rain and bad air for her town, with advice for her heart and diabetes.', 'അവരുടെ നഗരത്തിലെ ചൂട്, മഴ, വായു.'), next: 'settings.html#stSafe', nextLabel: L('Next: Safety & easy mode →', 'അടുത്തത്: സുരക്ഷ →') },
        ],
        'settings.html': [
            { target: ['#stSafe .nxs-row[data-nxs-sw="elder"]'], title: L('👵 Elder mode', '👵 മുതിർന്നവർക്കുള്ള മോഡ്'), text: L('Try it: turn it on. Neutrix becomes big, calm and simple: today\'s medicines, one big help button, and it reads everything aloud.', 'ഓണാക്കി നോക്കൂ: വലിയ ലളിതമായ സ്ക്രീൻ, ഉറക്കെ വായന.'), tryIt: true },
            { target: ['#stSafe .nxs-row[data-nxs-sw="fall"]'], title: L('🤸 Fall detection', '🤸 വീഴ്ച കണ്ടെത്തൽ'), text: L('If the phone feels a fall and nobody answers in 30 seconds, Distress starts by itself. Turn it on, then tap "Try it" to see it safely.', 'വീഴ്ചയ്ക്ക് ശേഷം മറുപടി ഇല്ലെങ്കിൽ ഡിസ്ട്രസ് തനിയെ.'), tryIt: true },
            { target: ['#stSafe .nxs-row[data-nxs-sw="refill"]'], title: L('🛒 One-tap refills', '🛒 ഒറ്റ ടാപ്പ് റീഫിൽ'), text: L('Order from 1mg, PharmEasy, Netmeds, Apollo, or WhatsApp your own pharmacy.', '1mg, PharmEasy, അല്ലെങ്കിൽ നിങ്ങളുടെ ഫാർമസി.') },
            { target: ['#stLook'], title: L('🎨 Make it yours', '🎨 നിങ്ങളുടേതാക്കുക'), text: L('Language, light or dark, Monsoon mode, easy reading and dashboard designs, all in one place.', 'ഭാഷ, തീം, മൺസൂൺ മോഡ്: എല്ലാം ഒരിടത്ത്.'), next: 'trusted.html', nextLabel: L('Last stop: Trusted people →', 'അവസാനം: വിശ്വസ്തർ →') },
        ],
        'trusted.html': [
            { target: ['.nxc-orbit'], title: L('🤝 Asha\'s circle', '🤝 ആശയുടെ വലയം'), text: L('The people who have her back. A glowing line means they can see her health; everyone here gets her Distress alerts.', 'തിളങ്ങുന്ന വര: അവർക്ക് ആരോഗ്യം കാണാം.') },
            { target: ['.nxc-add'], title: L('✈️ Invite someone', '✈️ ക്ഷണിക്കുക'), text: L('Type the email of their Neutrix account. Once they accept, they\'re one tap away in an emergency.', 'അവരുടെ ഇമെയിൽ നൽകുക.') },
            { target: ['.nxc-share', '.nxc-empty-card'], title: L('🔒 Private by default', '🔒 സ്വതവേ സ്വകാര്യം'), text: L('Being trusted never shows them her health. She flips "Share my health" per person, and chooses everything or just doses & alerts.', 'ഓരോരുത്തർക്കും "ആരോഗ്യം പങ്കിടുക" സ്വിച്ച്.') },
            { title: L('🎉 That\'s the tour!', '🎉 ടൂർ കഴിഞ്ഞു!'), text: L('Explore freely: ask Emma something, try the 3D body view, or press Distress to see the live map. Tap 🧭 Guide on any page to see its tips again.', 'ഇനി സ്വതന്ത്രമായി നോക്കൂ. ഏത് പേജിലും 🧭 ഗൈഡ് തൊട്ടാൽ വീണ്ടും കാണാം.'), next: 'index.html', nextLabel: L('Back to the dashboard', 'ഡാഷ്ബോർഡിലേക്ക്'), finish: true },
        ],
    };

    // ---------- look ----------
    const css = `
    .nxt-shade { position: fixed; inset: 0; z-index: 10400; pointer-events: none; }
    .nxt-spot { position: fixed; z-index: 10401; border-radius: 18px; pointer-events: none; box-shadow: 0 0 0 9999px rgba(8, 12, 24, .62); transition: all .38s cubic-bezier(.2, .9, .3, 1); }
    .nxt-spot::after { content: ''; position: absolute; inset: -6px; border-radius: 22px; border: 3px solid #2dd4bf; animation: nxtPulse 1.6s ease-in-out infinite; }
    @keyframes nxtPulse { 50% { inset: -11px; border-color: rgba(45, 212, 191, .35); } }
    .nxt-spot.none { box-shadow: 0 0 0 9999px rgba(8, 12, 24, .62); width: 0 !important; height: 0 !important; left: 50% !important; top: 40% !important; }
    .nxt-spot.none::after { display: none; }
    .nxt-tip { position: fixed; z-index: 10402; width: min(360px, calc(100vw - 24px)); padding: 18px 18px 14px; border-radius: 20px; font-family: Inter, system-ui, sans-serif;
        background: #ffffff; color: #10222a; box-shadow: 0 24px 60px rgba(0, 0, 0, .4); animation: nxtIn .35s cubic-bezier(.2, .9, .3, 1.2) both; }
    [data-theme="dark"] .nxt-tip { background: #161d2b; color: #f3f4f6; box-shadow: 0 24px 60px rgba(0, 0, 0, .7), 0 0 0 1px rgba(255, 255, 255, .08); }
    @keyframes nxtIn { from { opacity: 0; transform: translateY(8px) scale(.97); } }
    .nxt-tip .ar { position: absolute; width: 16px; height: 16px; background: inherit; transform: rotate(45deg); }
    .nxt-tip .k { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; font-size: 11.5px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: #0d9488; }
    [data-theme="dark"] .nxt-tip .k { color: #2dd4bf; }
    .nxt-tip .k i { flex: 1; height: 4px; border-radius: 99px; background: rgba(127, 127, 127, .22); overflow: hidden; position: relative; }
    .nxt-tip .k i b { position: absolute; inset: 0 auto 0 0; background: linear-gradient(90deg, #14b8a6, #6366f1); border-radius: 99px; }
    .nxt-tip h3 { margin: 0 0 6px; font: 800 18px/1.25 Inter, system-ui, sans-serif; color: inherit; }
    .nxt-tip p { margin: 0; font-size: 14.5px; line-height: 1.5; opacity: .85; }
    .nxt-tip .try { display: inline-flex; margin-top: 10px; padding: 5px 10px; border-radius: 99px; background: rgba(245, 158, 11, .16); color: #b45309; font: 800 12px Inter, system-ui, sans-serif; }
    [data-theme="dark"] .nxt-tip .try { color: #fbbf24; }
    .nxt-tip .row { display: flex; align-items: center; gap: 8px; margin-top: 14px; }
    .nxt-tip .row .sp { flex: 1; }
    .nxt-tip button { min-height: 40px; padding: 0 14px; border-radius: 12px; font: 800 13.5px Inter, system-ui, sans-serif; cursor: pointer; border: 1.5px solid rgba(127, 127, 127, .3); background: transparent; color: inherit; }
    .nxt-tip button.go { border: 0; color: #fff; background: linear-gradient(135deg, #14b8a6, #6366f1); box-shadow: 0 8px 18px rgba(99, 102, 241, .35); }
    .nxt-tip button.skip { border: 0; padding: 0 6px; opacity: .65; text-decoration: underline; }
    .nxt-guide { position: fixed; right: 14px; bottom: calc(18px + env(safe-area-inset-bottom, 0px)); z-index: 8500; display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 14px; border-radius: 99px; border: 0; cursor: pointer;
        background: linear-gradient(135deg, #14b8a6, #6366f1); color: #fff; font: 800 13.5px Inter, system-ui, sans-serif; box-shadow: 0 10px 24px rgba(99, 102, 241, .4); }
    html.nx-app-ui .nxt-guide { bottom: calc(96px + env(safe-area-inset-bottom, 0px)); }
    @media (prefers-reduced-motion: reduce) { .nxt-spot, .nxt-tip, .nxt-spot::after { animation: none !important; transition: none !important; } }`;

    let steps = [], i = 0, spot = null, tip = null, target = null, onKey = null;
    const seenKey = 'nxTourSeen:' + page;

    function addCss() { if (document.getElementById('nxtCss')) return; const s = document.createElement('style'); s.id = 'nxtCss'; s.textContent = css; document.head.appendChild(s); }
    function close(done) {
        try { sessionStorage.setItem(seenKey, '1'); } catch (e) {}
        if (spot) spot.remove(); if (tip) tip.remove(); spot = tip = target = null;
        if (onKey) removeEventListener('keydown', onKey); onKey = null;
        removeEventListener('resize', place); removeEventListener('scroll', place, true);
        if (done === 'all') try { sessionStorage.setItem('nxTourOff', '1'); } catch (e) {}
    }
    function place() {
        if (!tip) return;
        const pad = 8, vw = innerWidth, vh = innerHeight;
        if (!target || !vis(target)) {
            spot.className = 'nxt-spot none';
            tip.style.left = Math.max(12, (vw - tip.offsetWidth) / 2) + 'px'; tip.style.top = Math.max(12, (vh - tip.offsetHeight) / 2) + 'px';
            tip.querySelector('.ar').style.display = 'none';
            return;
        }
        const r = target.getBoundingClientRect();
        spot.className = 'nxt-spot';
        Object.assign(spot.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
        const tw = tip.offsetWidth, th = tip.offsetHeight, ar = tip.querySelector('.ar');
        let top, left = Math.min(Math.max(12, r.left + r.width / 2 - tw / 2), vw - tw - 12), above = false;
        if (r.bottom + pad + 14 + th < vh - 8) top = r.bottom + pad + 14;
        else if (r.top - pad - 14 - th > 8) { top = r.top - pad - 14 - th; above = true; }
        else { top = Math.max(12, vh - th - 12); }
        tip.style.left = left + 'px'; tip.style.top = top + 'px';
        ar.style.display = '';
        const ax = Math.min(Math.max(18, r.left + r.width / 2 - left - 8), tw - 34);
        Object.assign(ar.style, above ? { left: ax + 'px', bottom: '-7px', top: 'auto' } : { left: ax + 'px', top: '-7px', bottom: 'auto' });
    }
    function show(n) {
        i = n;
        const s = steps[i];
        target = s.target ? pick(s.target) : null;
        if (target) target.scrollIntoView({ block: 'center', behavior: 'smooth' });
        if (!spot) { spot = document.createElement('div'); document.body.appendChild(spot); }
        if (tip) tip.remove();
        tip = document.createElement('div');
        tip.className = 'nxt-tip'; tip.setAttribute('role', 'dialog'); tip.setAttribute('aria-live', 'polite');
        const last = i === steps.length - 1;
        tip.innerHTML = `<span class="ar" aria-hidden="true"></span>
            <div class="k">🧭 ${esc(L('Demo tour', 'ഡെമോ ടൂർ'))} · ${i + 1}/${steps.length}<i><b style="width:${Math.round((i + 1) / steps.length * 100)}%"></b></i></div>
            <h3>${esc(s.title)}</h3><p>${esc(s.text)}</p>${s.tryIt ? `<span class="try">👆 ${esc(L('Go ahead, try it', 'ഇപ്പോൾ പരീക്ഷിക്കൂ'))}</span>` : ''}
            <div class="row">${s.finish ? '' : `<button type="button" class="skip" data-t="skip">${esc(L('Skip tour', 'ടൂർ ഒഴിവാക്കുക'))}</button>`}<span class="sp"></span>
                ${i ? `<button type="button" data-t="back">←</button>` : ''}
                ${last && s.next ? `<button type="button" class="go" data-t="next">${esc(s.nextLabel || L('Next page →', 'അടുത്ത പേജ് →'))}</button>` : `<button type="button" class="go" data-t="next">${esc(last ? L('Done', 'കഴിഞ്ഞു') : L('Next', 'അടുത്തത്'))}</button>`}</div>`;
        document.body.appendChild(tip);
        tip.querySelector('[data-t="next"]').focus({ preventScroll: true });
        place(); setTimeout(place, 420);
    }
    function next() {
        const s = steps[i];
        if (i < steps.length - 1) return show(i + 1);
        close(s.finish ? 'all' : 'page');
        if (s.next && s.next.split('#')[0] !== page) location.href = s.next;
        else if (s.next) { const h = s.next.split('#')[1]; if (h) { const t = document.getElementById(h); if (t) t.scrollIntoView({ behavior: 'smooth' }); } }
    }
    function start(force) {
        const list = (TOURS[page] || []).filter(s => !s.target || pick(s.target));
        if (!list.length) return;
        try { if (!force && (sessionStorage.getItem(seenKey) === '1' || sessionStorage.getItem('nxTourOff') === '1')) return; } catch (e) {}
        if (document.querySelector('.nxt-tip')) return;
        addCss(); steps = list;
        onKey = e => { if (!tip) return; if (e.key === 'Escape') close('all'); else if (e.key === 'ArrowRight') next(); else if (e.key === 'ArrowLeft' && i) show(i - 1); };
        addEventListener('keydown', onKey); addEventListener('resize', place); addEventListener('scroll', place, true);
        show(0);
    }
    function clicks(e) {
        const b = e.target.closest && e.target.closest('.nxt-tip [data-t]');
        if (!b) return;
        e.preventDefault(); e.stopPropagation();
        if (b.dataset.t === 'next') next();
        else if (b.dataset.t === 'back') show(Math.max(0, i - 1));
        else if (b.dataset.t === 'skip') close('all');
    }
    // 🧭 Guide: replay this page's tips
    function guideButton() {
        if (document.querySelector('.nxt-guide') || !TOURS[page]) return;
        addCss();
        const g = document.createElement('button');
        g.type = 'button'; g.className = 'nxt-guide'; g.innerHTML = `🧭 <span>${esc(L('Guide', 'ഗൈഡ്'))}</span>`;
        g.setAttribute('aria-label', L('Show the tips for this page', 'ഈ പേജിന്റെ നിർദ്ദേശങ്ങൾ കാണിക്കുക'));
        g.onclick = () => { try { sessionStorage.removeItem('nxTourOff'); } catch (e) {} start(true); };
        document.body.appendChild(g);
    }
    function boot() {
        guideButton();
        // wait until the page (and its translation) has settled, and nothing else is asking something first
        let tries = 0;
        const go = () => {
            tries++;
            const busy = document.querySelector('.nxp-wrap, .nx-consent, [role="dialog"][aria-modal="true"]:not(.nxt-tip), html.nx-tr-wait');
            if ((busy || document.documentElement.classList.contains('nx-tr-wait')) && tries < 20) return setTimeout(go, 700);
            start(false);
        };
        setTimeout(go, 1600);
    }
    document.addEventListener('click', clicks, true);
    if (document.readyState === 'complete') boot(); else addEventListener('load', boot);
    window.NxTour = { start: () => start(true), stop: () => close('all') };
})();
