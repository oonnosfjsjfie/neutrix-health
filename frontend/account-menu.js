// =====================================================
// account-menu.js — the account button in the top right of every page
//
// Signed out: "Sign In" button (comes back to this page afterwards).
// Signed in:  small oval profile picture (Google photo, or the first letter)
//             → menu: name + email, My Dashboard, My Patient Profile, Sign Out.
//
// Where it goes:
// - an element with id="accountSlot" if the page has one (the website), or
// - the end of the app top bar (.ehr-navbar .system-controls).
// Needs neutrix-cloud.js on the page.
// =====================================================
(function () {
    const cloud = window.NeutrixCloud;
    const isWebsite = /(^\/$|home\.html$)/.test(location.pathname);
    const herePage = (location.pathname.split('/').pop() || 'home.html') + location.search;

    const TEXT = {
        English: { signIn: 'Sign In', dashboard: '🗂 My Dashboard', profile: '🩺 My Patient Profile', trusted: '🤝 Trusted people', parental: '👨‍👩‍👧 Parental controls', settings: '⚙️ Settings', report: '🚩 Report a problem', call: '📞 Call customer care', elder: '👵 Elder mode', elOn: 'Big, simple screen is on', elOff: 'Big buttons, read aloud, simple day', admin: '🛡 Admin Access', monsoon: '🌧️ Monsoon mode', mzOn: 'On', mzOff: 'Off', mzHint: 'Standard design is on', mzHintOn: 'Tap to go back to Standard', switch: '🔄 Switch account', swTitle: 'Switch account', swNow: 'Signed in now', swAdd: '➕ Add another account', swForget: 'Remove from this device', swGo: 'Switching to', swNote: 'Your data is saved to your account first. You may need to sign in to the other account again.', signOut: '🚪 Sign Out', signingOut: 'Signing out…', account: 'Your account', signedIn: 'Signed in' },
        Malayalam: { signIn: 'സൈൻ ഇൻ', dashboard: '🗂 എന്റെ ഡാഷ്ബോർഡ്', profile: '🩺 എന്റെ രോഗി പ്രൊഫൈൽ', trusted: '🤝 വിശ്വസ്തരായ ആളുകൾ', parental: '👨‍👩‍👧 രക്ഷാകർതൃ നിയന്ത്രണം', settings: '⚙️ ക്രമീകരണങ്ങൾ', report: '🚩 പ്രശ്നം അറിയിക്കുക', call: '📞 കസ്റ്റമർ കെയർ', elder: '👵 മുതിർന്നവർക്കുള്ള മോഡ്', elOn: 'വലിയ ലളിതമായ സ്ക്രീൻ ഓണാണ്', elOff: 'വലിയ ബട്ടണുകൾ, ഉറക്കെ വായന', admin: '🛡 അഡ്മിൻ ആക്സസ്', monsoon: '🌧️ മൺസൂൺ മോഡ്', mzOn: 'ഓൺ', mzOff: 'ഓഫ്', mzHint: 'ഇപ്പോൾ സ്റ്റാൻഡേർഡ് ഡിസൈൻ', mzHintOn: 'സ്റ്റാൻഡേർഡിലേക്ക് മാറാൻ ടാപ്പ് ചെയ്യുക', switch: '🔄 അക്കൗണ്ട് മാറുക', swTitle: 'അക്കൗണ്ട് മാറുക', swNow: 'ഇപ്പോൾ സൈൻ ഇൻ', swAdd: '➕ മറ്റൊരു അക്കൗണ്ട് ചേർക്കുക', swForget: 'ഈ ഉപകരണത്തിൽ നിന്ന് മാറ്റുക', swGo: 'മാറുന്നു:', swNote: 'നിങ്ങളുടെ ഡാറ്റ ആദ്യം അക്കൗണ്ടിൽ സേവ് ചെയ്യും. മറ്റേ അക്കൗണ്ടിൽ വീണ്ടും സൈൻ ഇൻ ചെയ്യേണ്ടി വരാം.', signOut: '🚪 സൈൻ ഔട്ട്', signingOut: 'സൈൻ ഔട്ട് ചെയ്യുന്നു…', account: 'നിങ്ങളുടെ അക്കൗണ്ട്', signedIn: 'സൈൻ ഇൻ ചെയ്തു' }
    };
    function tx(key) {
        const lang = window.neutrixLang || (localStorage.getItem('neutrixLang') === 'Malayalam' ? 'Malayalam' : 'English');
        return (TEXT[lang] || TEXT.English)[key];
    }

    // ---------- Styles (work with both the website and app colours) ----------
    const style = document.createElement('style');
    style.textContent = `
        .nx-acct { position: relative; display: inline-flex; align-items: center; margin-left: 4px; }
        .nx-acct [hidden] { display: none !important; }
        .nx-acct-signin {
            display: inline-flex; align-items: center; padding: 9px 20px; border-radius: 30px; white-space: nowrap;
            border: 1px solid var(--border-color, #e5e3df); color: var(--text-primary, #191919); background: transparent;
            font-size: 13.5px; font-weight: 600; text-decoration: none; transition: all 0.2s ease;
        }
        .nx-acct-signin:hover { border-color: var(--text-primary, #191919); transform: translateY(-1px); }
        .nx-acct-avatar {
            width: 40px; height: 40px; padding: 0; border-radius: 50%; border: 2px solid transparent; cursor: pointer;
            background:
                linear-gradient(var(--bg-card, var(--card-bg, #fff)), var(--bg-card, var(--card-bg, #fff))) padding-box,
                linear-gradient(135deg, #ff007a, #a855f7, #3b82f6, #00f2fe) border-box;
            display: flex; align-items: center; justify-content: center; overflow: hidden;
            transition: transform 0.2s ease, box-shadow 0.2s ease; flex-shrink: 0;
        }
        .nx-acct-avatar:hover { transform: translateY(-1px); box-shadow: 0 6px 18px rgba(168, 85, 247, 0.35); }
        .nx-acct-avatar img { width: 100%; height: 100%; object-fit: cover; border-radius: 50%; display: block; }
        .nx-acct-avatar span { font-weight: 800; font-size: 15px; color: var(--text-primary, #191919); text-transform: uppercase; }
        .nx-acct-menu {
            position: absolute; top: calc(100% + 10px); right: 0; min-width: 240px; z-index: 3000; padding: 8px;
            background: var(--bg-card, var(--card-bg, #fff)); border: 1px solid var(--border-color, #e5e3df);
            border-radius: 16px; box-shadow: 0 16px 40px rgba(0, 0, 0, 0.18); text-align: left;
            animation: nxAcctIn 0.18s ease both;
        }
        @keyframes nxAcctIn { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
        .nx-acct-head { padding: 10px 12px 12px; border-bottom: 1px solid var(--border-color, #e5e3df); margin-bottom: 6px; }
        .nx-acct-name { font-weight: 700; font-size: 14px; color: var(--text-primary, #191919); }
        .nx-acct-email { font-size: 12px; color: var(--text-secondary, #666); word-break: break-all; margin-top: 2px; }
        .nx-acct-item {
            display: block; width: 100%; text-align: left; padding: 10px 12px; border-radius: 10px; border: none;
            background: none; font: inherit; font-size: 13.5px; font-weight: 600; color: var(--text-primary, #191919);
            text-decoration: none; cursor: pointer; box-sizing: border-box;
        }
        .nx-acct-item:hover { background: rgba(127, 127, 127, 0.12); }
        .nx-acct-item.danger { color: #dc2626; }
        .nx-acct-mz { display: flex !important; align-items: center; gap: 10px; }
        .nx-acct-mz .mz-l { flex: 1; min-width: 0; }
        .nx-acct-mz small { display: block; font-size: 11.5px; font-weight: 500; color: var(--text-secondary, #666); margin-top: 2px; }
        .nx-acct-mz .mz-sw { position: relative; width: 38px; height: 22px; border-radius: 999px; background: rgba(127,127,127,.35); flex: none; transition: background .2s; }
        .nx-acct-mz .mz-sw::after { content: ""; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.3); transition: transform .2s; }
        .nx-acct-mz[aria-checked="true"] .mz-sw { background: linear-gradient(135deg, #14b8a6, #0ea5e9); }
        .nx-acct-mz[aria-checked="true"] .mz-sw::after { transform: translateX(16px); }
        .nx-acct-mz-sep { height: 1px; background: var(--border-color, #e5e3df); margin: 6px 4px; }
        .nx-acct-item.admin { color: #7c3aed; }
        [data-theme="dark"] .nx-acct-item.admin { color: #c4b5fd; }
        [data-theme="dark"] .nx-acct-item.danger { color: #f87171; }
        .nx-acct-item:disabled { opacity: 0.7; cursor: wait; }
        @media (max-width: 640px) { .nx-acct-menu.nx-phone { position: fixed; left: 12px; right: 12px; min-width: 0; max-height: calc(100vh - 90px); overflow-y: auto; } }
    `;
    document.head.appendChild(style);

    // ---------- Build ----------
    function build() {
        let slot = document.getElementById('accountSlot');
        if (!slot) {
            const controls = document.querySelector('.ehr-navbar .system-controls');
            if (!controls) return null;
            slot = document.createElement('div');
            slot.id = 'accountSlot';
            controls.appendChild(slot);
        }
        slot.classList.add('nx-acct');
        slot.innerHTML = `
            <a class="nx-acct-signin" data-a="signin"></a>
            <div data-a="profile" hidden style="position:relative">
                <button type="button" class="nx-acct-avatar" data-a="avatar" aria-haspopup="true" aria-expanded="false">
                    <img data-a="img" alt="" referrerpolicy="no-referrer" hidden>
                    <span data-a="initial"></span>
                </button>
                <div class="nx-acct-menu" data-a="menu" hidden>
                    <div class="nx-acct-head">
                        <div class="nx-acct-name" data-a="name"></div>
                        <div class="nx-acct-email" data-a="email"></div>
                    </div>
                    <a class="nx-acct-item" data-a="dash" href="issues.html"></a>
                    <a class="nx-acct-item" data-a="prof"></a>
                    <a class="nx-acct-item" data-a="trust"></a>
                    <a class="nx-acct-item" data-a="par" href="parent.html"></a>
                    <a class="nx-acct-item" data-a="sett" href="settings.html"></a>
                    <button type="button" class="nx-acct-item" data-a="rep"></button>
                    <a class="nx-acct-item admin" data-a="admin" href="admin.html" hidden></a>
                    <div class="nx-acct-mz-sep"></div>
                    <button type="button" class="nx-acct-item nx-acct-mz" data-a="mz" role="switch" aria-checked="false"><span class="mz-l"><span data-a="mzT"></span><small data-a="mzS"></small></span><span class="mz-sw" aria-hidden="true"></span></button>
                    <button type="button" class="nx-acct-item nx-acct-mz" data-a="eld" role="switch" aria-checked="false"><span class="mz-l"><span data-a="eldT"></span><small data-a="eldS"></small></span><span class="mz-sw" aria-hidden="true"></span></button>
                    <div class="nx-acct-mz-sep"></div>
                    <button type="button" class="nx-acct-item" data-a="sw"></button>
                    <button type="button" class="nx-acct-item danger" data-a="out"></button>
                </div>
            </div>`;
        const el = {};
        slot.querySelectorAll('[data-a]').forEach(n => { el[n.dataset.a] = n; });
        el.slot = slot;
        el.signin.href = 'signin.html?next=' + encodeURIComponent(herePage);
        el.prof.href = 'profile.html?back=' + encodeURIComponent(herePage);
        el.trust.href = 'trusted.html?back=' + encodeURIComponent(herePage);
        if (isWebsite) { el.dash.target = '_blank'; el.dash.rel = 'noopener'; }
        return el;
    }

    const el = build();
    if (!el) return;
    el.rep.addEventListener('click', () => { if (window.NxFeedback) NxFeedback.openReport(); });
    el.mz.addEventListener('click', () => { if (window.NxLook) { NxLook.toggle(); texts(); } });
    // Elder mode (same switch as in Profile / Settings): big, simple "My day" screen, read aloud
    function elderOn() { try { return localStorage.getItem('neutrixElder') === '1'; } catch (e) { return false; } }
    el.eld.addEventListener('click', () => {
        const on = !elderOn();
        try { if (on) localStorage.setItem('neutrixElder', '1'); else localStorage.removeItem('neutrixElder'); } catch (e) {}
        texts();
        if (window.NxSafety) NxSafety.apply();
        else document.documentElement.classList.toggle('nx-elder', on);
        // the website's home page has no "My day": take them to the dashboard where it is
        if (on && /(^|\/)(home\.html)?$/.test(location.pathname)) location.href = 'index.html';
    });
    document.addEventListener('neutrix:look', () => texts());
    let profile = null;

    function texts() {
        el.signin.textContent = tx('signIn');
        el.dash.textContent = tx('dashboard');
        el.prof.textContent = tx('profile');
        el.trust.textContent = tx('trusted');
        el.par.textContent = tx('parental');
        el.admin.textContent = tx('admin');
        const mz = !!(window.NxLook && NxLook.get() === 'monsoon');
        el.eldT.textContent = tx('elder'); el.eldS.textContent = elderOn() ? tx('elOn') : tx('elOff'); el.eld.setAttribute('aria-checked', elderOn());
        el.sett.textContent = tx('settings');
        el.rep.textContent = tx('report');
        el.mzT.textContent = tx('monsoon');
        el.mzS.textContent = mz ? tx('mzHintOn') : tx('mzHint');
        el.mz.setAttribute('aria-checked', mz);
        el.mz.title = tx('monsoon') + ': ' + (mz ? tx('mzOn') : tx('mzOff'));
        el.admin.hidden = !(profile && profile.admin);
        if (!el.out.disabled) el.out.textContent = tx('signOut');
        el.sw.textContent = tx('switch');
        el.avatar.title = (profile && (profile.name || profile.email)) || tx('account');
        el.name.textContent = (profile && profile.name) || tx('signedIn');
    }

    function showSignedOut() {
        profile = null;
        el.profile.hidden = true;
        el.menu.hidden = true;
        el.signin.hidden = false;
        texts();
    }

    function showSignedIn(p, user) {
        profile = Object.assign({}, p || {});
        profile.admin = cloud && cloud.isAdmin
            ? (user ? cloud.isAdmin(user) : cloud.isAdminEmail(profile.email))
            : false;
        const label = profile.name || profile.email || '';
        el.email.textContent = profile.email || '';
        el.initial.textContent = label.trim().charAt(0) || '🙂';
        if (profile.photo) {
            el.img.src = profile.photo;
            el.img.hidden = false;
            el.initial.hidden = true;
        } else {
            el.img.hidden = true;
            el.initial.hidden = false;
        }
        el.signin.hidden = true;
        el.profile.hidden = false;
        texts();
    }

    el.img.addEventListener('error', () => { el.img.hidden = true; el.initial.hidden = false; });

    // 1. Quick guess from this device (no flicker)
    const signedInHere = localStorage.getItem('neutrix_authenticated') === 'true';
    const cached = cloud && cloud.cachedProfile ? cloud.cachedProfile() : null;
    if (signedInHere) showSignedIn(cached || { name: localStorage.getItem('neutrix_patient_name') || '' });
    else showSignedOut();

    // 2. Confirm with Firebase
    if (cloud && cloud.configured) {
        cloud.currentUser().then(user => {
            if (user && localStorage.getItem('neutrix_authenticated') === 'true') {
                cloud.saveProfile(user);
                if (cloud.accounts && !cloud.accounts().some(a => a.uid === user.uid)) cloud.rememberAccount(user);
                showSignedIn(cloud.cachedProfile(), user);
                if (cloud.syncContact) cloud.syncContact(user).catch(() => {});
            } else if (isWebsite) {
                localStorage.removeItem('neutrix_authenticated');
                showSignedOut();
            }
        }).catch(() => {});
    }

    // ---------- Menu ----------
    function closeMenu() {
        el.menu.hidden = true;
        el.avatar.setAttribute('aria-expanded', 'false');
    }
    el.avatar.addEventListener('click', e => {
        e.stopPropagation();
        el.menu.hidden = !el.menu.hidden;
        // Phones: show the menu across the screen, just under the picture, so it never goes off the edge
        const phone = window.innerWidth <= 640;
        el.menu.classList.toggle('nx-phone', phone);
        el.menu.style.top = phone ? Math.round(el.avatar.getBoundingClientRect().bottom + 8) + 'px' : '';
        el.avatar.setAttribute('aria-expanded', String(!el.menu.hidden));
    });
    document.addEventListener('click', e => { if (!el.menu.hidden && !el.profile.contains(e.target)) closeMenu(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });

    // ---------- Sign out ----------
    const outBtn = el.out;   // keep a reference: e.currentTarget is empty after an "await"
    outBtn.addEventListener('click', async () => {
        outBtn.disabled = true;
        outBtn.textContent = tx('signingOut');
        try {
            if (cloud && cloud.configured) await cloud.signOut();
            else {
                localStorage.removeItem('neutrix_authenticated');
                localStorage.removeItem('neutrixActiveIssue');
            }
        } catch (err) {
            console.warn('[account] sign out problem', err);
            localStorage.removeItem('neutrix_authenticated');
        }
        outBtn.disabled = false;
        if (isWebsite) {
            showSignedOut();
        } else {
            window.location.href = 'home.html';   // back to the website, signed out
        }
    });

    // ---------- Switch account ----------
    const swCss = `
    .nx-sw { position: fixed; inset: 0; z-index: 2147483350; background: rgba(8, 14, 24, .5); display: grid; place-items: center; padding: 16px; backdrop-filter: blur(4px); }
    .nx-sw .box { width: min(420px, 100%); max-height: 86vh; overflow: auto; border-radius: 24px; background: var(--card-bg, #fff); color: var(--text-primary, #10222a); padding: 20px; box-shadow: 0 24px 60px rgba(0,0,0,.28); font-family: Inter, system-ui, sans-serif; }
    [data-theme="dark"] .nx-sw .box { background: #141a26; }
    .nx-sw h3 { margin: 0 0 4px; font: 800 19px/1.3 Inter, system-ui, sans-serif; display: flex; justify-content: space-between; align-items: center; }
    .nx-sw h3 button { border: 0; background: transparent; font-size: 20px; cursor: pointer; color: inherit; padding: 4px 8px; }
    .nx-sw .note { margin: 0 0 14px; font-size: 13px; opacity: .7; line-height: 1.45; }
    .nx-sw .acc { display: flex; align-items: center; gap: 12px; padding: 12px; border-radius: 16px; border: 1.5px solid var(--border-color, rgba(127,127,127,.2)); margin-bottom: 8px; }
    .nx-sw .acc.go { cursor: pointer; } .nx-sw .acc.go:hover, .nx-sw .acc.go:focus-visible { border-color: #14b8a6; background: rgba(20,184,166,.06); outline: none; }
    .nx-sw .acc.now { border-color: rgba(20,184,166,.55); background: rgba(20,184,166,.08); }
    .nx-sw .av { width: 42px; height: 42px; border-radius: 50%; flex-shrink: 0; display: grid; place-items: center; font-weight: 800; color: #fff; background: linear-gradient(135deg, #14b8a6, #6366f1); overflow: hidden; }
    .nx-sw .av img { width: 100%; height: 100%; object-fit: cover; }
    .nx-sw .who { flex: 1; min-width: 0; } .nx-sw .who b { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .nx-sw .who small { display: block; font-size: 12.5px; opacity: .7; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .nx-sw .tag { font-size: 11.5px; font-weight: 800; color: #0f766e; background: rgba(20,184,166,.14); padding: 4px 8px; border-radius: 999px; white-space: nowrap; }
    .nx-sw .x { border: 0; background: transparent; cursor: pointer; font-size: 16px; opacity: .55; padding: 6px; color: inherit; } .nx-sw .x:hover { opacity: 1; }
    .nx-sw .add { width: 100%; margin-top: 6px; min-height: 48px; border-radius: 14px; border: 1.5px dashed var(--border-color, rgba(127,127,127,.35)); background: transparent; font: 800 14.5px Inter, system-ui, sans-serif; color: inherit; cursor: pointer; }
    .nx-sw .add:hover { border-color: #14b8a6; }
    .nx-sw .busy { text-align: center; padding: 26px 6px; font-weight: 700; }
    .nx-sw .spin { width: 30px; height: 30px; margin: 0 auto 12px; border-radius: 50%; border: 3px solid rgba(20,184,166,.25); border-top-color: #14b8a6; animation: nxSwSpin .8s linear infinite; }
    @keyframes nxSwSpin { to { transform: rotate(360deg); } }`;
    const escH = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    async function openSwitcher() {
        closeMenu();
        if (!document.getElementById('nxSwCss')) { const st = document.createElement('style'); st.id = 'nxSwCss'; st.textContent = swCss; document.head.appendChild(st); }
        let me = null;
        try { me = await cloud.currentUser(); } catch (e) {}
        const w = document.createElement('div'); w.className = 'nx-sw'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true');
        const close = () => { w.remove(); document.removeEventListener('keydown', key); };
        const key = e => { if (e.key === 'Escape') close(); };
        document.addEventListener('keydown', key);
        w.addEventListener('click', e => { if (e.target === w) close(); });
        const av = a => `<span class="av">${a.photo ? `<img src="${escH(a.photo)}" alt="" referrerpolicy="no-referrer">` : escH(((a.name || a.email || '?').trim()[0] || '?').toUpperCase())}</span>`;
        function paint() {
            const list = cloud.accounts();
            if (me && !list.some(a => a.uid === me.uid)) list.unshift({ uid: me.uid, email: me.email, name: me.displayName, photo: me.photoURL });
            list.sort((a, b) => (me && b.uid === me.uid) - (me && a.uid === me.uid));
            w.innerHTML = `<div class="box"><h3>${escH(tx('swTitle'))}<button type="button" data-x aria-label="Close">✕</button></h3><p class="note">${escH(tx('swNote'))}</p>
                ${list.map(a => {
                    const now = me && a.uid === me.uid;
                    return `<div class="acc ${now ? 'now' : 'go'}" ${now ? '' : `role="button" tabindex="0" data-go="${escH(a.uid)}"`}>${av(a)}
                        <span class="who"><b>${escH(a.name || a.email)}</b><small>${escH(a.email)}${a.via === 'google' ? ' · Google' : ''}</small></span>
                        ${now ? `<span class="tag">✓ ${escH(tx('swNow'))}</span>` : `<button type="button" class="x" data-forget="${escH(a.uid)}" title="${escH(tx('swForget'))}" aria-label="${escH(tx('swForget'))}">✕</button>`}</div>`;
                }).join('')}
                <button type="button" class="add" data-add>${escH(tx('swAdd'))}</button></div>`;
            w.querySelector('[data-x]').onclick = close;
        }
        async function go(acc) {
            w.querySelector('.box').innerHTML = `<div class="busy"><div class="spin"></div>${escH(acc ? tx('swGo') + ' ' + (acc.name || acc.email) : tx('signingOut'))}</div>`;
            try { await cloud.switchTo(acc); } catch (e) { console.warn('[account] switch', e); location.href = 'signin.html'; }
        }
        w.addEventListener('click', e => {
            const f = e.target.closest('[data-forget]');
            if (f) { e.stopPropagation(); cloud.forgetAccount(f.dataset.forget); return paint(); }
            if (e.target.closest('[data-add]')) return go(null);
            const g = e.target.closest('[data-go]');
            if (g) go(cloud.accounts().find(a => a.uid === g.dataset.go));
        });
        w.addEventListener('keydown', e => { const g = e.target.closest && e.target.closest('[data-go]'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); go(cloud.accounts().find(a => a.uid === g.dataset.go)); } });
        paint();
        document.body.appendChild(w);
        const first = w.querySelector('[data-go], [data-add]'); if (first) first.focus();
    }
    el.sw.addEventListener('click', () => { if (cloud && cloud.configured && cloud.switchTo) openSwitcher(); });
    // for the Settings page
    window.NxAccountMenu = { switchAccount: () => { if (cloud && cloud.configured && cloud.switchTo) openSwitcher(); }, signOut: () => el.out.click() };

    document.addEventListener('neutrix:langchange', texts);
})();
