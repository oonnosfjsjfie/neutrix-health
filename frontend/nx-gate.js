// =====================================================
// nx-gate.js: identity verification is required before using Neutrix.
// The account holder must (1) sign in, (2) verify their identity with Aadhaar and (3) verify their email OR phone
// with a one-time code (all on the Patient profile). Until then app pages show "Verify to continue" with the steps
// ticked off. Always open: emergency help (Distress, Emergency Card), the profile, sign-in, settings, privacy, the
// website, the parent-link page and the demo. The server keeps the result (verified/{uid}); this page only reads it.
// =====================================================
(function () {
    if (window.NxGate || window.NX_DEMO || window.NX_EMBED || window.NX_EMMA_ONLY) return;
    const raw = Storage.prototype.getItem, rawSet = Storage.prototype.setItem;
    const get = k => { try { return raw.call(localStorage, k); } catch (e) { return null; } };
    const set = (k, v) => { try { rawSet.call(localStorage, k, v); } catch (e) {} };
    const ml = () => window.neutrixLang === 'Malayalam';
    const L = (en, m) => (ml() && m ? m : en);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const page = location.pathname.split('/').pop() || 'index.html';
    const OPEN = new Set(['profile.html', 'signin.html', 'distress.html', 'emergency-card.html', 'emergency.html', 'privacy.html', 'privacy-policy.html', 'settings.html',
        'home.html', 'demo.html', 'parent.html', 'admin.html', 'get-app.html', 'offline.html', '404.html', 'emma-app.html']);
    if (OPEN.has(page)) return;

    let state = null;    // { signedIn, aadhaar, contact }
    const css = `
    .nxg { position: fixed; inset: 0; z-index: 2147483200; display: grid; place-items: center; padding: 20px; background: var(--bg-primary, #fbfaf7); overflow: auto; }
    [data-theme="dark"] .nxg { background: #0b0f17; }
    .nxg, .nxg * { box-sizing: border-box; }
    html.nxg-locked, html.nxg-locked body { overflow: hidden !important; }
    .nxg .box { width: min(460px, calc(100vw - 40px)); text-align: center; font-family: Inter, system-ui, sans-serif; color: var(--text-primary, #10222a); }
    .nxg .shield { width: 96px; height: 96px; margin: 0 auto 14px; border-radius: 30px; display: grid; place-items: center; font-size: 48px;
        background: linear-gradient(135deg, rgba(20, 184, 166, .16), rgba(99, 102, 241, .16)); box-shadow: 0 14px 34px rgba(13, 148, 136, .18); }
    .nxg h2 { margin: 0 0 6px; font: 800 clamp(20px, 5.4vw, 24px)/1.25 Inter, system-ui, sans-serif; color: inherit; }
    .nxg p { margin: 0 0 18px; font-size: 14.5px; line-height: 1.55; opacity: .8; }
    .nxg ol { list-style: none; margin: 0 0 20px; padding: 0; display: grid; gap: 10px; text-align: left; }
    .nxg li { display: flex; align-items: center; gap: 12px; padding: 14px 16px; border-radius: 18px; border: 1.5px solid var(--border-color, rgba(127,127,127,.22)); background: var(--card-bg, #fff); font-size: 14.5px; }
    [data-theme="dark"] .nxg li { background: #141a26; }
    .nxg li .n { flex-shrink: 0; width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; font: 800 14px Inter, sans-serif; color: #fff; background: #94a3b8; }
    .nxg li.ok .n { background: #16a34a; } .nxg li.now .n { background: linear-gradient(135deg, #14b8a6, #6366f1); box-shadow: 0 0 0 5px rgba(20, 184, 166, .18); }
    .nxg li b { display: block; } .nxg li small { opacity: .7; }
    .nxg a.go { display: inline-flex; align-items: center; justify-content: center; gap: 8px; width: 100%; min-height: 54px; border-radius: 16px; text-decoration: none; color: #fff;
        font: 800 16px Inter, system-ui, sans-serif; background: linear-gradient(135deg, #14b8a6, #0f766e); box-shadow: 0 10px 24px rgba(13, 148, 136, .3); }
    .nxg .sos { display: flex; gap: 10px; justify-content: center; margin-top: 14px; flex-wrap: wrap; }
    .nxg .sos a { font-size: 13.5px; font-weight: 700; color: #dc2626; text-decoration: none; padding: 8px 12px; border-radius: 12px; background: rgba(220, 38, 38, .08); }
    .nxg .why { margin-top: 16px; font-size: 12.5px; opacity: .6; }`;

    function verified() { return !!(state && state.signedIn && state.aadhaar && state.contact); }
    function render() {
        if (!state) return;
        let g = document.querySelector('.nxg');
        if (verified()) { if (g) g.remove(); document.documentElement.classList.remove('nxg-locked'); return; }
        if (!document.getElementById('nxgCss')) { const s = document.createElement('style'); s.id = 'nxgCss'; s.textContent = css; document.head.appendChild(s); }
        if (!g) { g = document.createElement('div'); g.className = 'nxg'; g.setAttribute('role', 'alertdialog'); g.setAttribute('aria-modal', 'true'); document.body.appendChild(g); }
        document.documentElement.classList.add('nxg-locked');
        const steps = [
            [state.signedIn, L('Sign in', 'സൈൻ ഇൻ ചെയ്യുക'), L('With Google or your email', 'Google അല്ലെങ്കിൽ ഇമെയിൽ ഉപയോഗിച്ച്')],
            [state.aadhaar, L('Verify with Aadhaar', 'ആധാർ ഉപയോഗിച്ച് സ്ഥിരീകരിക്കുക'), L('A photo of your Aadhaar card or your e-Aadhaar PDF', 'ആധാർ കാർഡ് ഫോട്ടോ അല്ലെങ്കിൽ e-Aadhaar PDF')],
            [state.contact, L('Verify your email', 'ഇമെയിൽ സ്ഥിരീകരിക്കുക'), L('A 6-digit code from Neutrix, sent to your email (works for 2 minutes)', 'ഇമെയിലിൽ വരുന്ന 6 അക്ക കോഡ് (2 മിനിറ്റ്)')]
        ];
        const first = steps.findIndex(s => !s[0]);
        g.innerHTML = `<div class="box"><div class="shield">🛡️</div><h2>${esc(L('Verify your identity to continue', 'തുടരാൻ നിങ്ങളെ സ്ഥിരീകരിക്കുക'))}</h2>
            <p>${esc(L('Your health information is private, so Neutrix makes sure it\'s really you first. It takes about 2 minutes.', 'നിങ്ങളുടെ ആരോഗ്യ വിവരങ്ങൾ സ്വകാര്യമാണ്. ഇത് നിങ്ങൾ തന്നെയാണെന്ന് ഉറപ്പാക്കുന്നു. ഏകദേശം 2 മിനിറ്റ്.'))}</p>
            <ol>${steps.map((s, i) => `<li class="${s[0] ? 'ok' : i === first ? 'now' : ''}"><span class="n">${s[0] ? '✓' : i + 1}</span><span><b>${esc(s[1])}</b><small>${esc(s[2])}</small></span></li>`).join('')}</ol>
            <a class="go" href="${state.signedIn ? 'profile.html#verify' : 'signin.html?next=' + encodeURIComponent(page)}">${state.signedIn ? '🪪 ' + esc(L('Verify now', 'ഇപ്പോൾ സ്ഥിരീകരിക്കുക')) : '🔑 ' + esc(L('Sign in', 'സൈൻ ഇൻ'))}</a>
            <div class="sos"><a href="distress.html">🆘 ${esc(L('Emergency', 'അടിയന്തരം'))}</a><a href="emergency-card.html">🪪 ${esc(L('Emergency card', 'എമർജൻസി കാർഡ്'))}</a><a href="tel:108">📞 108</a></div>
            <p class="why">${esc(L('Emergency help always works, even before you verify.', 'സ്ഥിരീകരിക്കുന്നതിന് മുമ്പും അടിയന്തര സഹായം പ്രവർത്തിക്കും.'))}</p></div>`;
    }
    async function check() {
        let user = null;
        try { if (window.NeutrixCloud) { const { auth } = await NeutrixCloud.init(); user = auth.currentUser || (await NeutrixCloud.currentUser()); } } catch (e) {}
        if (!user) { state = { signedIn: false, aadhaar: false, contact: false }; set('nxVerified', '0'); return render(); }
        // admins don't need to verify
        try { if (NeutrixCloud.isAdmin && NeutrixCloud.isAdmin(user)) { state = { signedIn: true, aadhaar: true, contact: true }; set('nxVerified', '1'); return render(); } } catch (e) {}
        // a recent "yes" on this device for this account: no need to ask the server again
        try { const c = JSON.parse(get('nxVerifiedOk') || 'null'); if (c && c.uid === user.uid && Date.now() - c.at < 6 * 3600000) { state = { signedIn: true, aadhaar: true, contact: true }; return render(); } } catch (e) {}
        try {
            const r = await fetch((window.API_BASE || '') + '/api/verify/status', { method: 'POST', headers: { Authorization: 'Bearer ' + await user.getIdToken() } });
            const j = await r.json();
            if (!j.ok) throw new Error(j.message);
            const a = j.people && j.people.me && j.people.me.aadhaar;
            state = { signedIn: true, aadhaar: !!(a && a.verified), contact: !!(j.email || j.phone) };
        } catch (e) {
            // offline: trust the last answer from this device (so the app still works without internet)
            const last = get('nxVerified');
            state = last === '1' ? { signedIn: true, aadhaar: true, contact: true } : { signedIn: true, aadhaar: false, contact: false };
        }
        set('nxVerified', verified() ? '1' : '0');
        if (verified()) set('nxVerifiedOk', JSON.stringify({ uid: user.uid, at: Date.now() }));
        render();
    }
    function start() { check(); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
    document.addEventListener('neutrix:langchange', render);
    window.NxGate = { check, verified: () => verified() };
})();
