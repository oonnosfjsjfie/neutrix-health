// Identity verification is required (nx-gate.js): load it on every app page; hide the page before it draws when this device already knows the account isn't verified yet
(function () { try { if (window.NX_DEMO || window.NX_EMBED || window.NX_EMMA_ONLY || sessionStorage.getItem('nxDemo') === '1') return; const f = location.pathname.split('/').pop() || 'index.html';
    if (',profile.html,signin.html,distress.html,emergency.html,emergency-card.html,privacy.html,privacy-policy.html,settings.html,home.html,demo.html,parent.html,admin.html,get-app.html,offline.html,404.html,emma-app.html,'.includes(',' + f + ',')) return;
    if (!document.querySelector('script[data-nx-gate]')) { const g = document.createElement('script'); g.src = 'nx-gate.js?v=20261216e'; g.dataset.nxGate = '1'; document.head.appendChild(g); }
    if (localStorage.getItem('nxVerified') !== '0') return;
    document.documentElement.classList.add('nxg-locked'); const s = document.createElement('style'); s.textContent = 'html.nxg-locked body > *:not(.nxg):not(.nxk-block){visibility:hidden!important}'; document.head.appendChild(s); } catch (e) {} })();
// =====================================================
// nx-i18n.js: Hindi and Tamil for every page.
// Neutrix is written in English and Malayalam. When someone picks हिन्दी or தமிழ், the page runs in English underneath
// and this file swaps the text on screen for the translation (buttons, labels, headings, AI summaries, popups;
// anything added later too). Translations come from the server (/api/i18n) and are kept on this device, so after the
// first time a page appears straight away in that language.
// The 🌐 language button on every page opens a menu with all four languages.
// =====================================================
// Elder mode's design, before the page draws (no flash of the normal design). The rest is in nx-safety.js.
(function () { try { const st = JSON.parse(localStorage.getItem('neutrixKidStatus') || 'null'); const dev = localStorage.getItem('neutrixDeviceKid'); const young = (st && st.minor && !st.linked) || (dev && !(st && st.linked)); const c = st && st.linked && st.controls; if (!young && (!c || c.full)) return;
    const f = (location.pathname.split('/').pop() || 'index.html'); const KID = ',index.html,schedule.html,medplan.html,checkups.html,tracking.html,emergency-card.html,distress.html,injury.html,issues.html,profile.html,settings.html,parent.html,signin.html,care.html,exercise.html,report.html,careflow.html,privacy.html,privacy-policy.html,home.html,demo.html,';
    const FEAT = { 'briefing.html': 'doctor', 'summary.html': 'upload', 'foodcheck.html': 'food', 'refills.html': 'refills', 'trusted.html': 'sharing', 'family.html': 'sharing', 'caregiver.html': 'sharing', 'body3d.html': 'body3d', 'doctor-card.html': 'doctor', 'improvements.html': 'upload', 'progress.html': 'doctor' };
    const ok = young ? ',parent.html,distress.html,emergency-card.html,signin.html,settings.html,profile.html,privacy.html,privacy-policy.html,home.html,demo.html,'.includes(',' + f + ',') : (KID.includes(',' + f + ',') || (FEAT[f] && c.features && c.features[FEAT[f]]));
    if (!ok) { document.documentElement.classList.add('nxk-locked'); const s = document.createElement('style'); s.id = 'nxkLockCss'; s.textContent = 'html.nxk-locked body > *:not(.nxk-block){display:none!important}html.nxk-locked body{overflow:hidden!important}'; document.head.appendChild(s); } } catch (e) {} })();
(function () { try { let k = localStorage.getItem('neutrixAgeGroup') === 'kid'; try { k = k || !!(JSON.parse(localStorage.getItem('neutrixKidStatus') || 'null') || {}).linked; } catch (e) {} if (k) { document.documentElement.classList.add('nx-kid'); if (!document.getElementById('nxKidsCss')) { const l = document.createElement('link'); l.id = 'nxKidsCss'; l.rel = 'stylesheet'; l.href = 'kids.css?v=20261211b'; document.head.appendChild(l); } } } catch (e) {} })();
(function () { try { if (localStorage.getItem('neutrixElder') === '1') { document.documentElement.classList.add('nx-elder');
    if (!document.getElementById('nxElderCss')) { const l = document.createElement('link'); l.id = 'nxElderCss'; l.rel = 'stylesheet'; l.href = 'elder.css?v=20261211b'; document.head.appendChild(l); } } } catch (e) {} })();
(function () { try { if (!window.NxDialog && !document.getElementById('nxDialogJs')) { const s = document.createElement('script'); s.id = 'nxDialogJs'; s.src = 'nx-dialog.js?v=20261211a'; (document.head || document.documentElement).appendChild(s); } } catch (e) {} })();
(function () {
    if (window.NxLang) return;
    const LANGS = [
        { id: 'English', name: 'English', code: 'en', speech: 'en-IN' },
        { id: 'Malayalam', name: 'മലയാളം', code: 'ml', speech: 'ml-IN' },
        { id: 'Hindi', name: 'हिन्दी', code: 'hi', speech: 'hi-IN' },
        { id: 'Tamil', name: 'தமிழ்', code: 'ta', speech: 'ta-IN' }
    ];
    const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const put = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };
    const ui = () => { const u = get('neutrixUiLang'); return u === 'Hindi' || u === 'Tamil' ? u : null; };
    // the language the person sees (and Emma speaks): Hindi / Tamil, else the website's English / Malayalam
    const current = () => ui() || (get('neutrixLang') === 'Malayalam' ? 'Malayalam' : 'English');
    const info = id => LANGS.find(l => l.id === id) || LANGS[0];

    function set(id) {
        if (id === current()) return;
        if (id === 'Hindi' || id === 'Tamil') { put('neutrixUiLang', id); put('neutrixLang', 'English'); }
        else { put('neutrixUiLang', null); put('neutrixLang', id); }
        try { const p = JSON.parse(get('nxAssistantPrefs') || '{}'); delete p.lang; put('nxAssistantPrefs', JSON.stringify(p)); } catch (e) {}
        document.dispatchEvent(new CustomEvent('nx:uilang', { detail: id }));
        if (window.NxFlutterCall) { try { NxFlutterCall('uiLang', id); } catch (e) {} }
        location.reload();
    }

    // ---------- the 🌐 menu ----------
    const css = `.nxl-menu { position: fixed; z-index: 9500; min-width: 200px; padding: 6px; border-radius: 16px; background: #ffffff; color: #0b2a2c;
        box-shadow: 0 18px 44px rgba(0,0,0,.28); border: 1px solid rgba(0,0,0,.08); color-scheme: light; }
    .nxl-menu button { display: flex; width: 100%; align-items: center; gap: 10px; min-height: 44px; padding: 0 14px; border: 0; border-radius: 11px;
        background: transparent; color: #0b2a2c; font: 700 15px Inter, system-ui, sans-serif; cursor: pointer; text-align: left; }
    .nxl-menu button small { margin-left: auto; }
    .nxl-menu button:hover, .nxl-menu button:focus-visible { background: #e7f2ef; outline: none; }
    .nxl-menu button[aria-checked="true"] { background: rgba(12,155,128,.1); }
    .nxl-menu button[aria-checked="true"]::after { content: '✓'; color: #0c9b80; }
    .nxl-menu small { color: #5f7f7e; font-weight: 600; }
    /* dark mode (dashboard, website and Monsoon all mark it on <html> or <body>) */
    :is([data-theme="dark"], .dark, .dark-mode, .nx-dark) .nxl-menu, .nxl-menu.dark { background: #17191d; color: #f3f4f6; border-color: rgba(255,255,255,.12); box-shadow: 0 18px 44px rgba(0,0,0,.6); color-scheme: dark; }
    :is([data-theme="dark"], .dark, .dark-mode, .nx-dark) .nxl-menu button, .nxl-menu.dark button { color: #f3f4f6; }
    :is([data-theme="dark"], .dark, .dark-mode, .nx-dark) .nxl-menu button:hover, :is([data-theme="dark"], .dark, .dark-mode, .nx-dark) .nxl-menu button:focus-visible,
        .nxl-menu.dark button:hover, .nxl-menu.dark button:focus-visible { background: rgba(255,255,255,.08); }
    :is([data-theme="dark"], .dark, .dark-mode, .nx-dark) .nxl-menu button[aria-checked="true"], .nxl-menu.dark button[aria-checked="true"] { background: rgba(20,184,166,.16); }
    :is([data-theme="dark"], .dark, .dark-mode, .nx-dark) .nxl-menu small, .nxl-menu.dark small { color: #9ca3af; }
    html.nx-tr-wait body { visibility: hidden; }
    /* Translated text is often longer (Tamil especially): long words may break inside their box instead of spilling out,
       and boxes may shrink, so buttons, tiles and cards keep their shape in every language */
    /* only boxes holding translated words (marked data-nxtr), so numbers, icons and charts are never touched */
    html.nx-tr [data-nxtr] { overflow-wrap: break-word; min-width: 0; }
    html.nx-tr :is(button, a, label)[data-nxtr], html.nx-tr :is(button, a, label):has(> [data-nxtr]) { white-space: normal; }
    html.nx-tr :has(> [data-nxtr]) { min-width: 0; }
    /* buttons and links never get narrower than their longest word (a row of buttons wraps instead of splitting words) */
    html.nx-tr :is(button, a, label, [class*="btn"]):is([data-nxtr], :has(> [data-nxtr])) { min-width: auto; }
    html.nx-tr :is(.nav-links a, .nav-item, .nx-nav-item, .nx-nav-item .nx-lbl, [role="tab"], .fx-new, [class*="badge"]) { white-space: nowrap; }
    /* small floating labels (3D body, map pins): one tidy box, words never split letter by letter */
    html.nx-tr :is(.nxb-label .txt, .nx-pin-lbl) { width: max-content; max-width: 170px; white-space: normal; overflow-wrap: normal; word-break: keep-all; line-height: 1.25; }
    /* Top bar (every language): always one row. When the names don't fit, the least-used buttons show only their
       icon (full name on hover / long-press), most-used last: Distress, Emergency card, Emma keep their names longest. */
    .nx-fit { flex-wrap: nowrap !important; min-width: 0; max-width: 100%; }
    .nx-fit.nx-fit-tight { flex-shrink: 1 !important; }
    /* page-link rows: links keep their size and the row scrolls (never squashed on top of each other) */
    .nx-nav-links > *, html.nx-tr .nav-links > * { flex-shrink: 0; }
    html.nx-tr .nav-links { min-width: 0; overflow-x: auto; scrollbar-width: none; }
    html.nx-tr .nav-links::-webkit-scrollbar { display: none; }
    .nx-scrollfade { -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 32px), transparent); mask-image: linear-gradient(to right, #000 calc(100% - 32px), transparent); }
    html.nx-tr .nav-wrapper { max-width: 1520px; }
    /* phone app bar: a long page name may use two lines instead of being cut */
    html.nx-indic .nx-ab-title { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; font-size: 17px; line-height: 1.18; overflow-wrap: break-word; }
    html.nx-indic .nx-ab-sub { font-size: 11.5px; }
    /* Indic scripts are taller and wider: big display text steps down so a heading stays a heading, not a wall */
    html.nx-indic .hero-title { font-size: clamp(32px, 4.6vw, 52px) !important; line-height: 1.25 !important; letter-spacing: 0 !important; }
    html.nx-indic .serif-heading { font-size: clamp(24px, 2.8vw, 32px) !important; line-height: 1.3 !important; letter-spacing: 0 !important; }
    html.nx-indic .nx-hero-title { font-size: clamp(24px, 3.2vw, 36px) !important; line-height: 1.25 !important; letter-spacing: 0 !important; }
    html.nx-indic .metric-number, html.nx-indic .qs-hero h2, html.nx-indic .rf-hero h1 { letter-spacing: 0 !important; }
    html.nx-indic .footer-watermark { display: none; }
    /* Easy reading's extra letter spacing breaks Hindi, Tamil and Malayalam letters apart: none for them */
    html.nx-indic.nx-readable body, html.nx-indic.nx-readable body * { letter-spacing: 0 !important; word-spacing: normal !important; }
    /* phone bottom tabs: a long name uses two short lines instead of "…" (icon a touch smaller to make room) */
    html.nx-indic .nx-tab { gap: 2px; padding: 0 2px; }
    html.nx-indic .nx-tab svg { width: 20px; height: 20px; }
    html.nx-indic .nx-tab span { letter-spacing: 0; white-space: normal; text-overflow: clip; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
        font-size: 10px; line-height: 1.1; text-align: center; overflow-wrap: break-word; }
    html.nx-tr .nav-links a.nav-item { padding-left: 10px; padding-right: 10px; }
    .nx-fit > :is(button, a), .nx-fit > :is(button, a) * { white-space: nowrap !important; }
    .nx-fit > * { flex-shrink: 0; }
    .nx-fit > .nx-ico { padding-left: 10px !important; padding-right: 10px !important; gap: 0 !important; letter-spacing: 0; min-width: 38px; justify-content: center; }
    .nx-fit > .nx-ico :is(.nx-bl, .nx-sos-lbl, .nx-dz-lbl, .lbl, .nx-lbl, .nxa-lbl) { display: none !important; }
    .nx-fit > .nx-ico .nx-dz-dot { margin: 0 !important; }
    /* last resort on very narrow screens: names without an icon shorten with … */
    .nx-fit.nx-fit-tight > :not(.nx-ico):not(.nxn-bell):not(.nx-acct) { flex-shrink: 1; min-width: 44px; overflow: hidden; text-overflow: ellipsis; }
`;
    function addCss() { if (current() !== 'English') document.documentElement.classList.add('nx-indic'); if (document.getElementById('nxlCss')) return; const s = document.createElement('style'); s.id = 'nxlCss'; s.textContent = css; (document.head || document.documentElement).appendChild(s); }
    function menu(btn) {
        document.querySelectorAll('.nxl-menu').forEach(m => m.remove());
        const m = document.createElement('div');
        m.className = 'nxl-menu'; m.setAttribute('role', 'menu'); m.setAttribute('translate', 'no');
        try {   // follow the page: if its background is dark, so is the menu
            for (const el of [document.body, document.documentElement]) {
                const [r, g, b, a] = (getComputedStyle(el).backgroundColor.match(/\d+(\.\d+)?/g) || []).map(Number);
                if (a === 0 || r === undefined) continue;                  // transparent: look at the next one
                if (r + g + b < 3 * 110) m.classList.add('dark');
                break;
            }
        } catch (e) {}
        const cur = current();
        m.innerHTML = LANGS.map(l => `<button type="button" role="menuitemradio" aria-checked="${l.id === cur}" data-l="${l.id}">${l.name}${l.id !== 'English' ? ` <small>${l.id}</small>` : ''}</button>`).join('');
        document.body.appendChild(m);
        let r = btn.getBoundingClientRect();
        if (!r.width) r = { right: innerWidth / 2 + m.offsetWidth / 2, top: innerHeight / 2 - m.offsetHeight / 2 - 6, bottom: innerHeight / 2 - m.offsetHeight / 2 - 6 };   // button hidden (phone app menu): centre it
        const left = Math.min(Math.max(8, r.right - m.offsetWidth), innerWidth - m.offsetWidth - 8);
        const top = r.bottom + 6 + m.offsetHeight > innerHeight ? Math.max(8, r.top - m.offsetHeight - 6) : r.bottom + 6;
        m.style.left = left + 'px'; m.style.top = top + 'px';
        m.querySelector('[aria-checked="true"]')?.focus();
        const off = e => { if (!m.contains(e.target)) { m.remove(); removeEventListener('pointerdown', off, true); } };
        setTimeout(() => addEventListener('pointerdown', off, true), 0);
        m.addEventListener('keydown', e => { if (e.key === 'Escape') { m.remove(); btn.focus(); } });
        m.addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (!b) return; m.remove(); set(b.dataset.l); });
    }
    const isLangBtn = el => el && el.closest && el.closest('#langToggle, #langToggleBtn');
    addEventListener('click', e => {
        const b = isLangBtn(e.target);
        if (!b || e.nxLangOk) return;
        e.preventDefault(); e.stopImmediatePropagation();
        menu(b);
    }, true);
    function paintButtons() {
        document.querySelectorAll('#langToggle, #langToggleBtn').forEach(b => {
            // only when different: setting the same value still counts as a change and would wake the watcher below again
            const setA = (a, v) => { if (b.getAttribute(a) !== v) b.setAttribute(a, v); };
            setA('translate', 'no');
            const t = '🌐 ' + info(current()).name + ' ▾';
            if (b.textContent !== t) b.textContent = t;
            setA('aria-label', 'Language: ' + current());
            setA('aria-haspopup', 'menu');
            // pages set their own label when the language changes: put ours back
            if (!b._nxlObs) { b._nxlObs = new MutationObserver(() => { if (b.textContent !== '🌐 ' + info(current()).name + ' ▾') paintButtons(); }); b._nxlObs.observe(b, { childList: true, characterData: true, subtree: true }); }
        });
    }

    // ---------- top bar fitting (all languages) ----------
    const ORDER = ['.nx-readable-btn', '.nxf-btn', '#themeToggle', '#themeToggleBtn', 'a.nav-link', '.nav-link', '#nxReportBtn', '#langToggle', '.nxa-btn', '.nx-sos-btn', '.nx-distress-btn'];
    const rank = el => { const i = ORDER.findIndex(q => el.matches(q)); return i < 0 ? 4.5 : i; };
    const PICT = /^[\s\p{Extended_Pictographic}\p{S}\p{P}‍️⃣]+/u;
    function splitLabel(b) {   // puts the words of a button (not its icon) in <span class="nx-bl">, so they can be hidden
        if (b.querySelector(':scope :is(.nx-sos-lbl, .nx-dz-lbl, .lbl, .nx-lbl, .nxa-lbl)')) return;
        [...b.childNodes].forEach(n => {
            if (n.nodeType !== 3 || !/\p{L}/u.test(n.nodeValue)) return;
            const v = n.nodeValue, m = v.match(PICT), cut = m ? m[0].length : 0;
            const sp = document.createElement('span'); sp.className = 'nx-bl'; sp.textContent = v.slice(cut);
            if (cut) { n.nodeValue = v.slice(0, cut); n.after(sp); } else n.replaceWith(sp);
        });
    }
    function hasIcon(b) {
        for (const n of b.childNodes) {
            if (n.nodeType === 3 && n.nodeValue.trim()) return true;
            if (n.nodeType === 1 && !n.matches('.nx-bl, .nx-sos-lbl, .nx-dz-lbl, .lbl, .nx-lbl, .nxa-lbl') && (n.textContent.trim() || n.matches('svg, img, .nx-dz-dot, .ic, [class*="dot"]'))) return true;
        }
        return false;
    }
    let fitting = false;
    function fitBar(bar) {
        if (fitting || !bar.isConnected || !bar.offsetWidth || getComputedStyle(bar).display !== 'flex') return;
        fitting = true;
        try {
            bar.classList.add('nx-fit'); bar.classList.remove('nx-fit-tight');
            const kids = [...bar.children].filter(c => c.offsetWidth || c.getClientRects().length);
            kids.forEach(c => { c.classList.remove('nx-ico'); if (c.matches('button, a')) splitLabel(c); });
            const vw = document.documentElement.clientWidth, par = bar.parentElement || bar;
            // hard: the bar itself doesn't fit on the screen / in its row
            const hard = () => bar.scrollWidth > bar.clientWidth + 1 || bar.getBoundingClientRect().right > Math.min(vw, par.getBoundingClientRect().right) + 1
                || [...bar.children].some(c => c.getBoundingClientRect().right > vw + 1);
            // soft: it fits, but only by squeezing the page links next to it (they would scroll / hide)
            const squeezed = () => [...(par.parentElement || par).querySelectorAll('.nav-links, .nx-nav-links')].some(l => l.offsetWidth && l.scrollWidth > l.clientWidth + 1 && getComputedStyle(l).flexBasis !== '100%');
            const over = () => hard() || squeezed();
            if (over()) {
                const cand = kids.filter(c => c.matches('button, a') && !c.matches('.nxn-bell') && hasIcon(c) && c.querySelector('.nx-bl, .nx-sos-lbl, .nx-dz-lbl, .lbl, .nx-lbl, .nxa-lbl'))
                    .sort((a, b) => rank(a) - rank(b));
                for (const c of cand) {
                    if (!over()) break;
                    const name = c.textContent.replace(/\s+/g, ' ').trim();
                    if (name && c.title !== name) c.title = name;
                    if (name && !c.getAttribute('aria-label')) c.setAttribute('aria-label', name);
                    c.classList.add('nx-ico');
                }
                if (hard()) bar.classList.add('nx-fit-tight');   // only when it truly can't fit (small phones)
            }
        } finally {
            const p = bar.parentElement || bar;
            (p.parentElement || p).querySelectorAll('.nav-links, .nx-nav-links').forEach(l => l.classList.toggle('nx-scrollfade', l.scrollWidth > l.clientWidth + 1 && l.scrollLeft + l.clientWidth < l.scrollWidth - 2));
            [p, ...p.children, ...bar.children].forEach(e => { e._nxW = e.offsetWidth; if (bar._nxRo && e.parentElement === bar && !e._nxObs) { e._nxObs = 1; bar._nxRo.observe(e); } });
            fitting = false;
        }
    }
    const seenBars = new WeakSet();
    function fitAll() {
        document.querySelectorAll('.system-controls, .nav-right').forEach(bar => {
            if (!seenBars.has(bar)) {   // refit when its buttons change (theme, language, a new button) or the space changes
                seenBars.add(bar);
                // the whole header row: a neighbour (page links, title) growing takes space from the bar too
                const row = (bar.parentElement && bar.parentElement.parentElement) || bar.parentElement || bar;
                new MutationObserver(() => { if (!fitting) fitSoon(); }).observe(row, { childList: true, subtree: true, characterData: true });
                if (window.ResizeObserver) {
                    // anything in the row changing size (a font loading, a button's state) → fit again; sizes we set
                    // ourselves while fitting are remembered and ignored, so this never loops
                    const ro = new ResizeObserver(es => { if (!fitting && es.some(e => Math.abs(e.target.offsetWidth - (e.target._nxW ?? -9)) > 0.5)) fitSoon(); });
                    const p = bar.parentElement || bar;
                    ro.observe(p); [...p.children].forEach(c => ro.observe(c)); [...bar.children].forEach(c => ro.observe(c));
                    bar._nxRo = ro;
                }
                row.querySelectorAll('.nav-links, .nx-nav-links').forEach(l => l.addEventListener('scroll', () =>
                    l.classList.toggle('nx-scrollfade', l.scrollWidth > l.clientWidth + 1 && l.scrollLeft + l.clientWidth < l.scrollWidth - 2), { passive: true }));
            }
            fitBar(bar);
        });
    }
    let fitT = 0;
    let fitQ = false;
    // runs right after the change, before the browser draws, so a bar is never seen in the wrong state; plus one
    // more pass on the next frame for anything that settles late (fonts, images)
    const fitSoon = () => {
        if (!fitQ) { fitQ = true; queueMicrotask(() => { fitQ = false; try { fitAll(); } catch (e) {} }); }
        cancelAnimationFrame(fitT); fitT = requestAnimationFrame(() => { try { fitAll(); } catch (e) {} });
    };
    function watchBars() {
        fitSoon();
        addEventListener('resize', fitSoon, { passive: true });
        addEventListener('load', fitSoon);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitSoon);
        setTimeout(fitSoon, 800); setTimeout(fitSoon, 2000); setTimeout(fitSoon, 4500);
    }
    if (document.body) watchBars(); else document.addEventListener('DOMContentLoaded', watchBars);

    // ---------- long words (Hindi / Tamil / Malayalam) ----------
    // A word is never split letter by letter: if one word is wider than its button, tile or heading, that text is made a
    // little smaller (down to 70%) so the word fits whole. Single-line titles shrink a little before they would be cut with …
    const WORDY = 'h1, h2, h3, h4, h5, button, a, label, th, strong, b, small, .tile-title, [class*="title"], [class*="lbl"], [class*="label"], [class*="name"], [data-nxtr]';
    const canvas = document.createElement('canvas').getContext('2d');
    function availWidth(el) {
        let e = el;
        while (e.parentElement && getComputedStyle(e).display.startsWith('inline') && !/^inline-(block|flex|grid)$/.test(getComputedStyle(e).display)) e = e.parentElement;
        const cs = getComputedStyle(e);
        return e.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    }
    function fitWords() {
        if (current() === 'English') return;
        const els = document.body.querySelectorAll(WORDY);
        for (const el of els) {
            if (el.closest('.system-controls, .nxl-menu, script, style, svg, [translate="no"]')) continue;
            const t = el.textContent; if (!t || t.length > 260 || !/[ऀ-ൿ]/.test(t)) continue;
            const k = t + '|' + innerWidth; if (el._nxK === k) continue;        // already checked at this width
            if (!el.offsetWidth && !el.getClientRects().length) continue;
            el._nxK = k;
            const cs = getComputedStyle(el);
            if (cs.whiteSpace === 'nowrap' || cs.whiteSpace === 'pre') {      // one-line titles: shrink a little before …
                if (cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1) {
                    const base = el._nxFs || (el._nxFs = parseFloat(cs.fontSize));
                    const want = Math.max(base * 0.75, base * el.clientWidth / el.scrollWidth * 0.98);
                    if (Math.abs(want - parseFloat(cs.fontSize)) > 0.4) el.style.fontSize = want.toFixed(1) + 'px';
                }
                continue;
            }
            const avail = availWidth(el); if (avail < 24) continue;
            const base = el._nxFs || parseFloat(cs.fontSize);
            canvas.font = `${cs.fontStyle} ${cs.fontWeight} ${base}px ${cs.fontFamily}`;
            const ls = parseFloat(cs.letterSpacing) || 0;
            let widest = 0;
            // only this element's own words (children are checked on their own)
            for (const n of el.childNodes) if (n.nodeType === 3) for (const w of n.nodeValue.split(/[\s​]+/)) {
                if (w.length < 4) continue;
                const ww = canvas.measureText(w).width + ls * w.length; if (ww > widest) widest = ww;
            }
            if (!widest) continue;
            if (widest > avail + 0.5) {
                el._nxFs = base;
                const floor = base * (/^H[12]$/.test(el.tagName) ? 0.6 : 0.68);
                let size = Math.max(floor, base * avail * 0.96 / widest);
                // text shaping isn't exactly proportional: re-measure at the new size and step down until the word fits
                for (let i = 0; i < 5 && size > floor; i++) {
                    canvas.font = `${cs.fontStyle} ${cs.fontWeight} ${size}px ${cs.fontFamily}`;
                    let w2 = 0;
                    for (const n of el.childNodes) if (n.nodeType === 3) for (const w of n.nodeValue.split(/[\s\u200b]+/)) if (w.length >= 4) w2 = Math.max(w2, canvas.measureText(w).width + ls * w.length);
                    if (w2 <= avail * 0.97) break;
                    size = Math.max(floor, size * avail * 0.96 / w2);
                }
                if (Math.abs(size - parseFloat(cs.fontSize)) > 0.4) el.style.fontSize = size.toFixed(1) + 'px';
            } else if (el._nxFs && parseFloat(cs.fontSize) < base - 0.4 && widest * 1.02 <= avail) {
                el.style.fontSize = '';                                    // room again (wider window)
            }
        }
    }
    let fwT = 0;
    const fitWordsSoon = () => { clearTimeout(fwT); fwT = setTimeout(() => { try { fitWords(); } catch (e) {} }, 250); };
    if (current() !== 'English') {
        const go = () => {
            fitWordsSoon(); setTimeout(fitWordsSoon, 1500); setTimeout(fitWordsSoon, 4000);
            addEventListener('resize', fitWordsSoon, { passive: true });
            if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitWordsSoon);
            let n = 0;   // new screens (dialogs, lists) drawn later; at most a few runs a second
            new MutationObserver(() => { if (++n < 4000) fitWordsSoon(); }).observe(document.body, { childList: true, subtree: true, characterData: true });
        };
        if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
    }

    // ---------- translating the page (Hindi / Tamil only) ----------
    // Hindi / Tamil everywhere; Malayalam too on pages written only in English (the home page sets NX_TR_ALL)
    const LANG = ui() || (window.NX_TR_ALL && current() === 'Malayalam' ? 'Malayalam' : null);
    const CK = 'nxTr6_' + LANG; put('nxTr_' + LANG, null); put('nxTr2_' + LANG, null); put('nxTr3_' + LANG, null); put('nxTr4_' + LANG, null); put('nxTr5_' + LANG, null);   // v2: older saved translations could be paired with the wrong text
    let dict = {};
    if (LANG) { try { dict = JSON.parse(get(CK) || '{}') || {}; } catch (e) { dict = {}; } }
    // Hand-made Hindi / Tamil for the menus, titles and buttons (like the Malayalam): always wins over the AI
    const FIXV = '20261215a', FIX_FILE = { Hindi: 'hi', Tamil: 'ta' }[LANG], FK = 'nxTrFix_' + LANG;
    let fixed = null;
    if (FIX_FILE) { try { const f = JSON.parse(get(FK) || 'null'); if (f && f.v === FIXV) fixed = f.d; } catch (e) {} }
    if (fixed) Object.assign(dict, fixed);
    async function loadFixed() {
        if (!FIX_FILE || fixed) return;
        try {
            const r = await fetch('i18n/' + FIX_FILE + '.json?v=' + FIXV);
            const d = r.ok ? await r.json() : null;
            if (d && typeof d === 'object') { fixed = d; Object.assign(dict, d); put(FK, JSON.stringify({ v: FIXV, d })); }
        } catch (e) {}
    }
    const done = new WeakMap();             // text node -> the translation we put there
    const orig = new WeakMap();             // text node -> its English
    const waiting = new Map();              // English -> [nodes / [el, attr]]
    const SKIP = /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|CODE|PRE|SVG|svg|path|INPUT|SELECT|OPTION|CANVAS|IFRAME|KBD|SAMP|VAR)$/;
    const ATTRS = ['placeholder', 'title', 'aria-label'];

    // worth translating: has English words, and is not already mostly Hindi / Tamil / Malayalam
    function wants(s) {
        const t = s.trim();
        if (t.length < 2 || !/[A-Za-z]{2}/.test(t)) return false;
        if (/^(https?:|www\.|[\w.+-]+@[\w-]+\.)/.test(t)) return false;
        const latin = (t.match(/[A-Za-z]/g) || []).length, other = (t.match(/[ऀ-ॿ஀-௿ഀ-ൿ]/g) || []).length;
        return other < latin;
    }
    function skipEl(el) {
        for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
            if (SKIP.test(e.tagName) || e.isContentEditable || e.getAttribute('translate') === 'no' || e.classList.contains('notranslate')) return true;
        }
        return false;
    }
    function mark(n) {
        const p = n.parentElement; if (!p) return;
        if (!p.hasAttribute('data-nxtr')) p.setAttribute('data-nxtr', '');
        const b = p.closest('.system-controls > button, .system-controls > a');
        if (b) { const t = b.textContent.trim(); if (b.title !== t) b.title = t; }
    }
    function fix(src, tr) {   // keep the spaces around the text as they were
        const a = src.match(/^\s*/)[0], b = src.match(/\s*$/)[0];
        return a + tr + b;
    }
    function queue(key, target) {
        if (!waiting.has(key)) waiting.set(key, []);
        waiting.get(key).push(target);
        schedule();
    }
    function doText(n) {
        const s = n.data;
        if (done.get(n) === s) return;                    // our own translation
        if (!wants(s) || skipEl(n.parentElement)) return;
        orig.set(n, s);
        const key = s.trim();
        if (dict[key] != null) { const v = fix(s, dict[key]); done.set(n, v); if (v !== s) n.data = v; mark(n); }
        else queue(key, n);
    }
    function doAttrs(el) {
        if (el.nodeType !== 1 || skipEl(el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' ? el.parentElement : el)) return;
        for (const a of ATTRS) {
            const v = el.getAttribute(a);
            if (!v || el['_nxTr_' + a] === v || !wants(v)) continue;
            const key = v.trim();
            if (dict[key] != null) { el['_nxTr_' + a] = dict[key]; if (v !== dict[key]) el.setAttribute(a, dict[key]); }
            else queue(key, [el, a]);
        }
        if (el.tagName === 'INPUT' && /^(button|submit)$/i.test(el.type) && el.value && wants(el.value) && el._nxTrV !== el.value) {
            const key = el.value.trim();
            if (dict[key] != null) { el._nxTrV = dict[key]; el.value = dict[key]; } else queue(key, [el, 'value']);
        }
    }
    function walk(root) {
        if (!root) return;
        if (root.nodeType === 3) { doText(root); return; }
        if (root.nodeType !== 1 || SKIP.test(root.tagName) && root.tagName !== 'INPUT') { if (root.tagName === 'INPUT') doAttrs(root); return; }
        doAttrs(root);
        const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
            acceptNode: n => n.nodeType === 1 ? (SKIP.test(n.tagName) && n.tagName !== 'INPUT' ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) : NodeFilter.FILTER_ACCEPT
        });
        let n;
        while ((n = w.nextNode())) { if (n.nodeType === 3) doText(n); else doAttrs(n); }
    }

    let timer = null, inflight = 0, firstDone = false;
    function schedule() { if (!timer) timer = setTimeout(flush, 180); }
    async function flush() {
        timer = null;
        if (!waiting.size) { reveal(); return; }
        const keys = [...waiting.keys()].filter(k => !waiting.get(k).sent).slice(0, 90);
        if (!keys.length) return;
        if (inflight >= 3) { timer = setTimeout(flush, 300); return; }      // up to 3 requests at once
        keys.forEach(k => { waiting.get(k).sent = true; });
        inflight++;
        if ([...waiting.values()].some(v => !v.sent)) schedule();
        let got = {};
        try {
            // inside the phone apps the page is not on our server: always ask the real one
            const base = window.API_BASE || (/onrender\.com$|neutrix/i.test(location.hostname) && location.protocol === 'https:' && location.hostname !== 'localhost' ? '' : 'https://neutrix-health.onrender.com');
            const r = await fetch(base + '/api/i18n', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lang: LANG, texts: keys }) });
            const j = await r.json();
            got = (j && j.t) || {};
        } catch (e) { console.warn('[i18n]', e); }
        inflight--;
        Object.entries(got).forEach(([k, v]) => { if (typeof v === 'string' && v.trim()) dict[k] = v; });
        save();
        keys.forEach(k => {
            const list = waiting.get(k) || [];
            waiting.delete(k);
            if (dict[k] == null) return;            // not translated this time: stays English (tried again next visit)
            list.forEach(t => {
                if (Array.isArray(t)) {
                    const [el, a] = t;
                    if (a === 'value') { if (el.value.trim() === k) { el._nxTrV = dict[k]; el.value = dict[k]; } }
                    else if ((el.getAttribute(a) || '').trim() === k) { el['_nxTr_' + a] = dict[k]; el.setAttribute(a, dict[k]); }
                } else if (t.isConnected && t.data.trim() === k) { const v = fix(t.data, dict[k]); done.set(t, v); t.data = v; if (t.parentElement) mark(t); }
            });
        });
        if (waiting.size) schedule(); else reveal();
        if (!firstDone && inflight === 0) reveal();      // the first answers are in: show the page
    }
    let saveT = null;
    function save() {
        clearTimeout(saveT);
        saveT = setTimeout(() => {
            let s = JSON.stringify(dict);
            if (s.length > 2500000) { dict = {}; s = '{}'; }     // too big for the phone's storage: start again
            put(CK, s);
        }, 400);
    }
    function reveal() {
        if (firstDone) return;
        firstDone = true;
        document.documentElement.classList.remove('nx-tr-wait');
    }
    function titleFix() {
        const t = document.title;
        if (Object.values(dict).includes(t)) return;      // already ours
        if (!wants(t)) return;
        if (dict[t.trim()] != null) document.title = dict[t.trim()];
        else queue(t.trim(), { get data() { return document.title; }, set data(v) { document.title = v; }, isConnected: true });
    }

    async function start() {
        addCss();
        paintButtons();
        if (!LANG) return;
        await loadFixed();          // first visit in this language: the fixed words first (from this device's copy, quick)
        document.documentElement.lang = info(LANG).code;
        document.documentElement.classList.add('nx-tr');
        walk(document.body);
        titleFix();
        // changes are handled a moment later (not straight away), so the page and this file can never wake each other in a
        // tight loop; and if something keeps changing very fast, translating pauses for a second
        let pend = [], tick = null, burst = 0, burstAt = 0;
        const run = () => {
            tick = null;
            const list = pend; pend = [];
            const now = Date.now();
            if (now - burstAt > 1000) { burst = 0; burstAt = now; }
            burst += list.length;
            if (burst > 4000) { tick = setTimeout(run, 1000); pend = list.concat(pend); burst = 0; burstAt = Date.now() + 1000; return; }
            for (const m of list) {
                if (m.type === 'characterData') doText(m.target);
                else if (m.type === 'attributes') doAttrs(m.target);
                else m.addedNodes.forEach(walk);
            }
            paintButtons();
        };
        new MutationObserver(ms => {
            for (const m of ms) pend.push(m);
            if (!tick) tick = setTimeout(run, 30);
        }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
        schedule();
        // shown once the first translations are in (no English → Hindi flash), but never hidden for long, even offline
        setTimeout(reveal, Object.keys(dict).length > 50 ? 1200 : 3000);
    }
    if (LANG) { addCss(); document.documentElement.classList.add('nx-tr-wait'); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
    document.addEventListener('neutrix:langchange', () => setTimeout(paintButtons, 0));

    window.NxLang = { LANGS, current, set, menu, ui, info, speech: () => info(current()).speech, translate: s => (LANG && dict[String(s).trim()]) || s };
})();
