// =====================================================
// app-shell.js — the phone-app layout.
// On in the Android app (and in the installed phone app / ?appui=1 for a preview). The website is unchanged.
//
// Instead of the website's top menu, buttons and footer, the app gets:
// - an app bar on top: back arrow, page name, the medical issue, and your picture
// - a tab bar at the bottom: Home, Medicines, Ask AI, Tracker, More
// - a "More" sheet with every other tool and the settings (language, dark mode, report a problem, sign out)
// - phone-sized screens: compact headings, full-width cards and big buttons, full-screen chat
// =====================================================
(function () {
    const qs = new URLSearchParams(location.search);
    try {
        if (qs.get('appui') === '1') sessionStorage.setItem('nxAppUI', '1');
        if (qs.get('appui') === '0') sessionStorage.setItem('nxAppUI', '0');
    } catch (e) {}
    const pref = (() => { try { return sessionStorage.getItem('nxAppUI'); } catch (e) { return null; } })();
    const preview = pref === '1';
    const installed = window.matchMedia && matchMedia('(display-mode: standalone)').matches && window.innerWidth < 900;
    const native = !!(window.NxNative && NxNative.isApp);
    // The website on a phone gets the same layout: app bar on top, tab bar at the bottom
    // (screen size, because the page width isn't settled yet this early)
    const phoneWeb = pref !== '0' && !!window.matchMedia && Math.min(screen.width, screen.height) <= 600
        && (matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent));
    const page0 = location.pathname.split('/').pop() || '';
    const marketing = /^(home\.html)?$/.test(page0);
    const on = native || preview || installed || !!window.NX_EMBED || (phoneWeb && !marketing);
    window.NxAppUI = { on, web: !(native || installed) };
    if (!on) return;

    // The marketing website isn't part of the app
    if (marketing) { location.replace('issues.html'); return; }

    document.documentElement.classList.add('nx-app-ui');
    // Monsoon fonts (falls back to the phone's own font when offline)
    try {
        const f = document.createElement('link');
        f.rel = 'stylesheet';
        f.href = 'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600..800&family=Inter:wght@400;500;600;700;800&display=swap';
        document.head.appendChild(f);
    } catch (e) {}

    // ---------- Words ----------
    const T = {
        English: {
            home: 'Home', medicines: 'Medicines', ai: 'Ask AI', emma: 'Emma', chat: 'AI chat', tracker: 'Tracker', more: 'More',
            tools: 'Recovery tools', account: 'Account & settings',
            upload: 'AI Summary', report: 'Reports', medplan: 'Medicine plan', schedule: 'Daily medicines', checkups: 'Check-ups',
            improvements: 'Improvements', exercise: 'Exercise coach', tracking: 'Recovery tracker', briefing: 'Ask Doctor',
            progress: 'Progress report', body3d: '3D View', care: 'My Care', careflow: 'My Recovery Path', foodcheck: 'Food Checker', doctorcard: 'Doctor card', emergencycard: 'Emergency card', family: 'Family sharing', privacy: 'Privacy & data', issues: 'My issues', profile: 'My profile', settings: 'Settings', trusted: 'Trusted people', caregiver: 'Looking after', admin: 'Admin', refills: 'Refills', injury: 'Injury check', quest: 'Medicine Quest', parent: 'Parental controls', hospitals: 'Hospitals near me',
            dashboard: 'Home', language: 'മലയാളം', dark: 'Dark mode', light: 'Light mode', problem: 'Report a problem',
            signout: 'Sign out', signingOut: 'Signing out…', back: 'Back', close: 'Close', pickIssue: 'Pick a medical issue first.',
            reminders: 'Medicine reminders', speak: 'Speak reminders aloud', lock: 'Fingerprint lock', on: 'On', off: 'Off', policy: 'Privacy policy', perms: 'App permissions', familyHub: 'Family hub: whose health', readable: 'Easy reading', upd: 'Check for updates', updChecking: 'Checking…', updNone: 'You have the latest version ✓', updReady: 'Update ready, tap Update now at the top', updApk: 'New app version found', updOff: 'No internet. Try again later', updErr: 'Could not check. Try again'
        },
        Malayalam: {
            home: 'ഹോം', medicines: 'മരുന്നുകൾ', ai: 'AI-യോട്', emma: 'എമ്മ', chat: 'AI ചാറ്റ്', tracker: 'ട്രാക്കർ', more: 'കൂടുതൽ',
            tools: 'റിക്കവറി ടൂളുകൾ', account: 'അക്കൗണ്ട് & ക്രമീകരണങ്ങൾ',
            upload: 'AI സംഗ്രഹം', report: 'റിപ്പോർട്ടുകൾ', medplan: 'മരുന്ന് പ്ലാൻ', schedule: 'ദിവസേനയുള്ള മരുന്നുകൾ', checkups: 'പരിശോധനകൾ',
            improvements: 'പുരോഗതി', exercise: 'വ്യായാമ സഹായി', tracking: 'റിക്കവറി ട്രാക്കർ', briefing: 'ഡോക്ടറോട് ചോദിക്കുക',
            progress: 'പുരോഗതി റിപ്പോർട്ട്', body3d: '3D വ്യൂ', care: 'എന്റെ പരിചരണം', careflow: 'രോഗമുക്തി വഴി', foodcheck: 'ഭക്ഷണ പരിശോധന', doctorcard: 'ഡോക്ടർ കാർഡ്', emergencycard: 'എമർജൻസി കാർഡ്', family: 'കുടുംബം', privacy: 'സ്വകാര്യത', issues: 'എന്റെ പ്രശ്നങ്ങൾ', profile: 'എന്റെ പ്രൊഫൈൽ', settings: 'ക്രമീകരണങ്ങൾ', trusted: 'വിശ്വസ്തർ', caregiver: 'ശ്രദ്ധിക്കുന്നവർ', admin: 'അഡ്മിൻ', refills: 'റീഫിൽ', injury: 'പരിക്ക് പരിശോധന', quest: 'മരുന്ന് ക്വസ്റ്റ്', parent: 'രക്ഷാകർതൃ നിയന്ത്രണം', hospitals: 'അടുത്തുള്ള ആശുപത്രി',
            dashboard: 'ഹോം', language: 'English', dark: 'ഡാർക്ക് മോഡ്', light: 'ലൈറ്റ് മോഡ്', problem: 'പ്രശ്നം റിപ്പോർട്ട് ചെയ്യുക',
            signout: 'സൈൻ ഔട്ട്', signingOut: 'സൈൻ ഔട്ട് ചെയ്യുന്നു…', back: 'പിന്നോട്ട്', close: 'അടയ്ക്കുക', pickIssue: 'ആദ്യം ഒരു പ്രശ്നം തിരഞ്ഞെടുക്കുക.',
            reminders: 'മരുന്ന് ഓർമ്മപ്പെടുത്തൽ', speak: 'ഓർമ്മപ്പെടുത്തൽ ഉറക്കെ പറയുക', lock: 'ഫിംഗർപ്രിന്റ് ലോക്ക്', on: 'ഓൺ', off: 'ഓഫ്', policy: 'സ്വകാര്യതാ നയം', perms: 'ആപ്പ് അനുമതികൾ', familyHub: 'കുടുംബം: ആരുടെ ആരോഗ്യം', readable: 'എളുപ്പത്തിൽ വായിക്കാൻ', upd: 'അപ്ഡേറ്റ് പരിശോധിക്കുക', updChecking: 'പരിശോധിക്കുന്നു…', updNone: 'ഏറ്റവും പുതിയ പതിപ്പാണ് ✓', updReady: 'അപ്ഡേറ്റ് തയ്യാർ, മുകളിൽ Update now അമർത്തുക', updApk: 'പുതിയ ആപ്പ് പതിപ്പ് ലഭ്യമാണ്', updOff: 'ഇന്റർനെറ്റ് ഇല്ല', updErr: 'പരിശോധിക്കാനായില്ല, വീണ്ടും ശ്രമിക്കുക'
        }
    };
    const lang = () => { try { return localStorage.getItem('neutrixLang') === 'Malayalam' ? 'Malayalam' : 'English'; } catch (e) { return 'English'; } };
    const t = k => (T[lang()] || T.English)[k] || T.English[k] || k;
    const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

    // ---------- Where we are ----------
    const PAGE_BY_FILE = {
        'index.html': 'dashboard', 'summary.html': 'upload', 'report.html': 'report', 'medplan.html': 'medplan',
        'schedule.html': 'schedule', 'checkups.html': 'checkups', 'improvements.html': 'improvements', 'exercise.html': 'exercise',
        'tracking.html': 'tracking', 'briefing.html': 'briefing', 'progress.html': 'progress', 'issues.html': 'issues', 'body3d.html': 'body3d', 'care.html': 'care', 'doctor-card.html': 'doctorcard', 'emergency-card.html': 'emergencycard', 'family.html': 'family', 'privacy.html': 'privacy', 'careflow.html': 'careflow', 'foodcheck.html': 'foodcheck',
        'profile.html': 'profile', 'admin.html': 'admin', 'signin.html': 'signin', 'settings.html': 'settings', 'trusted.html': 'trusted', 'caregiver.html': 'caregiver', 'refills.html': 'refills', 'injury.html': 'injury', 'parent.html': 'parent'
    };
    const page = PAGE_BY_FILE[page0] || 'other';
    const ROOTS = ['dashboard', 'issues', 'signin'];
    function activeIssue() {
        try {
            const id = localStorage.getItem('neutrixActiveIssue');
            const list = JSON.parse(localStorage.getItem('neutrixIssues') || '[]');
            return list.find(i => i.id === id) || null;
        } catch (e) { return null; }
    }
    const issue = activeIssue();
    const hasReport = () => { try { return !!(window.storeGet && storeGet('neutrixReport')); } catch (e) { return false; } };
    const hasExercise = () => { try { const ex = window.exerciseInfo && exerciseInfo(); return !!(ex && ex.exercises && ex.exercises.length); } catch (e) { return false; } };

    const ICON = {
        home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
        medicines: '<rect x="3" y="8" width="18" height="8" rx="4"/><path d="M12 8v8"/>',
        ai: '<path d="M4 5h16v11H8l-4 4z"/><path d="M9 10h.01M12 10h.01M15 10h.01"/>',
        tracker: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
        emma: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
        more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
        back: '<path d="M15 5l-7 7 7 7"/>'
    };
    const svg = (name, fill) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="${fill ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[name]}</svg>`;

    // ---------- Build ----------
    function build() {
        if (document.querySelector('.nx-appbar')) return;

        // App bar
        const bar = document.createElement('header');
        bar.className = 'nx-appbar';
        bar.innerHTML = `
            <button type="button" class="nx-ab-back" aria-label="${esc(t('back'))}">${svg('back')}</button>
            <div class="nx-ab-titles"><div class="nx-ab-title"></div><div class="nx-ab-sub"></div></div>
            <button type="button" class="nx-ab-me" aria-label="${esc(t('more'))}"></button>`;
        document.body.prepend(bar);
        // Emergency Card: red button at the top of Home and My Issues
        if (['dashboard', 'issues'].includes(page)) {
            const sos = document.createElement('a');
            sos.className = 'nx-ab-sos'; sos.setAttribute('translate', 'no');
            sos.href = 'emergency-card.html';
            sos.setAttribute('aria-label', t('emergencycard'));
            sos.innerHTML = '<i aria-hidden="true"></i><span>SOS</span>';
            sos.addEventListener('click', e => { e.preventDefault(); openSOS(); });
            bar.insertBefore(sos, bar.querySelector('.nx-ab-me'));
        }
        bar.querySelector('.nx-ab-back').addEventListener('click', goBack);
        bar.querySelector('.nx-ab-me').addEventListener('click', openMore);

        // Tab bar (not on the sign-in page)
        if (page !== 'signin') {
            const tabs = document.createElement('nav');
            tabs.className = 'nx-tabbar';
            tabs.innerHTML = [
                ['home', 'home'], ['medicines', 'medicines'], ['emma', 'emma'], ['tracker', 'tracker'], ['more', 'more']
            ].map(([key, icon]) => `<button type="button" class="nx-tab" data-tab="${key}">${key === 'emma' ? `<i class="nx-tab-emma">${svg(icon, true)}</i>` : svg(icon, false)}<span></span></button>`).join('');
            document.body.appendChild(tabs);
            tabs.addEventListener('click', e => {
                const b = e.target.closest('.nx-tab');
                if (b) tab(b.dataset.tab);
            });
        }
        // thin loading bar for page changes
        const load = document.createElement('div');
        load.className = 'nx-load';
        document.body.appendChild(load);
        paint();
        if (page === 'dashboard') { if (document.readyState === 'complete') setTimeout(homeHero, 50); else addEventListener('load', () => setTimeout(homeHero, 50)); }
        // Opened from the Ask AI tab on a page without the chat
        if (qs.get('chat') === '1') setTimeout(() => openChat(true), 400);
        document.body.classList.add('nx-app-ready');
        maybeAskPermissions();
    }

    function paint() {
        const bar = document.querySelector('.nx-appbar');
        if (!bar) return;
        const titleKey = page === 'dashboard' ? 'dashboard' : page;
        let title = page === 'dashboard' && issue ? `${issue.icon || ''} ${issue.title}`.trim() : t(titleKey);
        if (page === 'other' || page === 'signin') title = 'Neutrix Health';
        bar.querySelector('.nx-ab-title').textContent = title;
        bar.querySelector('.nx-ab-sub').textContent = (issue && !['dashboard', 'issues', 'profile', 'signin', 'admin'].includes(page)) ? issue.title : '';
        bar.querySelector('.nx-ab-back').hidden = ROOTS.includes(page);
        // Picture or first letter
        const me = bar.querySelector('.nx-ab-me');
        let prof = null;
        try { prof = (window.NeutrixCloud && NeutrixCloud.cachedProfile && NeutrixCloud.cachedProfile()) || null; } catch (e) {}
        let photo = '';
        try { photo = (JSON.parse(localStorage.getItem('neutrix_hospital_profile') || '{}') || {}).profileImage || ''; } catch (e) {}
        photo = photo || (prof && prof.photo) || '';
        const name = (prof && (prof.name || prof.email)) || localStorage.getItem('neutrix_patient_name') || 'N';
        me.innerHTML = photo ? `<img src="${esc(photo)}" alt="">` : `<span>${esc(String(name).trim().charAt(0).toUpperCase() || 'N')}</span>`;
        me.hidden = page === 'signin';

        document.querySelectorAll('.nx-tab').forEach(b => {
            b.querySelector('span').textContent = t(b.dataset.tab);
            const current = { home: ['dashboard', 'issues'], medicines: ['schedule', 'medplan'], tracker: ['tracking'], emma: [], more: [] }[b.dataset.tab] || [];
            b.classList.toggle('active', current.includes(page));
        });
    }

    // ---------- Actions ----------
    function needIssue(href) {
        if (issue) { location.href = href; return; }
        if (window.NeutrixCloud && NeutrixCloud.notice) NeutrixCloud.notice(t('pickIssue'), null, null, 2500);
        if (page !== 'issues') location.href = 'issues.html';
    }
    function tab(key) {
        if (['home', 'medicines', 'tracker'].includes(key)) leaving();
        if (key === 'home') location.href = issue ? 'index.html' : 'issues.html';
        else if (key === 'medicines') needIssue('schedule.html');
        else if (key === 'tracker') needIssue('tracking.html');
        else if (key === 'emma') {
            // tap Emma again to close her
            if (window.NxAssistant) { if (NxAssistant.isOpen && NxAssistant.isOpen()) NxAssistant.close(); else if (NxAssistant.openFull) NxAssistant.openFull(); else NxAssistant.open(); }
            else openChat(false);
        }
        else if (key === 'ai') openChat(false);
        else if (key === 'more') openMore();
    }
    function openChat(fromLink) {
        const fab = document.querySelector('.chat-fab');
        const panel = document.querySelector('.chat-panel');
        if (fab && panel) {
            if (panel.classList.contains('hidden')) fab.click();
            return;
        }
        if (!fromLink) needIssue('index.html?chat=1');
    }
    function goBack() {
        if (history.length > 1 && document.referrer && new URL(document.referrer).origin === location.origin) history.back();
        else location.href = issue ? 'index.html' : 'issues.html';
    }
    function clickFirst(...sels) {
        for (const s of sels) { const el = document.querySelector(s); if (el) { el.click(); return true; } }
        return false;
    }


    // ---------- Home: today's doses ring and the next dose ----------
    const SLOT_AT = { morning: [8, '8 AM', 'രാവിലെ 8'], afternoon: [13, '1 PM', 'ഉച്ച 1'], evening: [18, '6 PM', 'വൈകിട്ട് 6'], night: [21, '9 PM', 'രാത്രി 9'] };
    const ml = () => lang() === 'Malayalam';
    function homeHero() {
        if (!issue || !window.storeGet || !window.dosesForDay || !window.dayKey) return;
        heroCore();
        try { homeExtras(); } catch (e) { console.warn('[app] home', e); }
    }
    function heroCore() {
        const sch = storeGet('neutrixSchedule');
        const old = document.getElementById('mxHero');
        if (!sch) { if (old) old.remove(); return; }
        const today = dayKey(new Date());
        const doses = (dosesForDay(sch, today) || []).filter(d => SLOT_AT[d.slot]);
        if (!doses.length) { if (old) old.remove(); return; }
        const ticks = (sch.ticks && sch.ticks[today]) || {};
        const done = doses.filter(d => ticks[d.id]).length;
        const h = new Date().getHours();
        const left = doses.filter(d => !ticks[d.id]).sort((a, b) => SLOT_AT[a.slot][0] - SLOT_AT[b.slot][0]);
        const missed = left.filter(d => h >= SLOT_AT[d.slot][0] + 3);
        const next = left.find(d => h < SLOT_AT[d.slot][0] + 3) || left[0];
        const C = 2 * Math.PI * 46;
        const box = old || document.createElement('section');
        box.id = 'mxHero';
        box.className = 'mx-hero';
        let k, name, sub, btn;
        if (!next) {
            k = `<div class="mx-next-k done">${ml() ? 'ഇന്നത്തെ എല്ലാം കഴിഞ്ഞു' : 'All done today'}</div>`;
            name = ml() ? 'നന്നായി! 🎉' : 'Well done! 🎉'; sub = ml() ? 'നാളെ വീണ്ടും കാണാം.' : 'Every dose is ticked.';
            btn = `<a class="mx-take ghost" href="schedule.html">${ml() ? 'ഷെഡ്യൂൾ കാണുക' : 'See schedule'}</a>`;
        } else {
            const same = left.filter(d => d.slot === next.slot);
            const late = h >= SLOT_AT[next.slot][0] + 3;
            k = `<div class="mx-next-k">${late ? (ml() ? 'വിട്ടുപോയി' : 'Missed') : (ml() ? 'അടുത്തത്' : 'Next')} · ${SLOT_AT[next.slot][ml() ? 2 : 1]}</div>`;
            name = `${next.medicine} ${next.strength || ''}`.trim() + (same.length > 1 ? ` +${same.length - 1}` : '');
            sub = [next.dose, missed.length && !late ? (ml() ? `${missed.length} വിട്ടുപോയി` : `${missed.length} missed earlier`) : ''].filter(Boolean).join(' · ');
            btn = `<a class="mx-take" href="schedule.html">${late ? (ml() ? 'എന്ത് ചെയ്യണം?' : 'What should I do?') : (ml() ? 'ഇപ്പോൾ കഴിക്കുക' : 'Take now')}</a>`;
        }
        box.innerHTML = `
            <div class="mx-ring" role="img" aria-label="${done} of ${doses.length} doses taken today">
                <svg viewBox="0 0 108 108" aria-hidden="true"><circle class="bg" cx="54" cy="54" r="46" fill="none" stroke-width="10"/>
                <circle class="fg" cx="54" cy="54" r="46" fill="none" stroke-width="10" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C}"/></svg>
                <div class="mx-ring-num"><b>${done}/${doses.length}</b><small>${ml() ? 'ഇന്നത്തെ ഡോസ്' : 'doses today'}</small></div>
            </div>
            <div class="mx-next">${k}<div class="mx-next-name"></div><div class="mx-next-sub"></div>${btn}</div>
            <svg class="mx-ecg" viewBox="0 0 356 34" preserveAspectRatio="none" aria-hidden="true"><path d="M0 22 H120 L132 22 L140 6 L150 32 L158 14 L166 22 H356" fill="none" stroke-width="2"/></svg>`;
        box.querySelector('.mx-next-name').textContent = name;
        box.querySelector('.mx-next-sub').textContent = sub;
        if (!old) {
            const at = document.getElementById('dashAlerts') || document.getElementById('toolTiles');
            if (!at) return;
            box.classList.add('mx-rise');
            at.parentNode.insertBefore(box, at);
        }
        requestAnimationFrame(() => requestAnimationFrame(() => {
            const fg = box.querySelector('.fg');
            if (fg) fg.style.strokeDashoffset = String(C * (1 - done / doses.length));
            // count up to the number of doses taken
            const num = box.querySelector('.mx-ring-num b');
            if (num && done && !old) {
                const t0 = performance.now();
                const step = now => { const k = Math.min(1, (now - t0) / 1100); num.textContent = `${Math.round(done * (1 - Math.pow(1 - k, 3)))}/${doses.length}`; if (k < 1) requestAnimationFrame(step); };
                requestAnimationFrame(step);
            }
        }));
    }

    // ---------- Home: "Evening, Ravi.", alert chips and the day at a glance ----------
    function firstName() {
        let n = '';
        try { n = (JSON.parse(localStorage.getItem('neutrix_hospital_profile') || '{}') || {}).patientName || ''; } catch (e) {}
        try { const p = window.NeutrixCloud && NeutrixCloud.cachedProfile && NeutrixCloud.cachedProfile(); n = n || (p && p.name) || ''; } catch (e) {}
        return String(n).trim().split(/\s+/)[0] || '';
    }
    function homeExtras() {
        const hero = document.getElementById('mxHero');
        const anchor = document.getElementById('dashAlerts') || document.getElementById('toolTiles');
        if (!anchor) return;
        const h = new Date().getHours();
        const part = ml() ? (h < 12 ? 'സുപ്രഭാതം' : h < 17 ? 'ശുഭ ഉച്ച' : 'ശുഭ സന്ധ്യ') : (h < 5 ? 'Good night' : h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening');
        const name = firstName();
        let greet = document.getElementById('mxGreet');
        if (!greet) { greet = document.createElement('div'); greet.id = 'mxGreet'; greet.className = 'mx-greet mx-rise'; anchor.parentNode.insertBefore(greet, hero || anchor); }
        const date = new Date().toLocaleDateString(ml() ? 'ml-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'short' });
        greet.innerHTML = `<div class="mx-greet-k"></div><div class="mx-greet-h"></div>`;
        greet.querySelector('.mx-greet-k').textContent = [date, issue && issue.title].filter(Boolean).join(' · ');
        greet.querySelector('.mx-greet-h').innerHTML = name ? `${esc(part)},<br><span>${esc(name)}</span>.` : `${esc(part)}.`;

        // chips: last reading + missed doses
        const chips = [];
        const tr = (storeGet('neutrixTracker') || []);
        const last = tr[tr.length - 1];
        if (last && Date.now() - new Date(last.at).getTime() < 2 * 86400000) {
            const bp = String(last.bp || '').match(/(\d{2,3})\s*\/\s*(\d{2,3})/);
            if (bp && (+bp[1] >= 180 || +bp[2] >= 120)) chips.push(['red', `BP ${bp[1]}/${bp[2]}`, ml() ? 'വളരെ കൂടുതൽ · വീണ്ടും നോക്കുക' : 'Very high · recheck', '#dashAlerts']);
            else if (bp && (+bp[1] >= 140 || +bp[2] >= 90)) chips.push(['amber', `BP ${bp[1]}/${bp[2]}`, ml() ? 'കൂടുതൽ' : 'High', 'tracking.html']);
            const sg = parseFloat(last.sugar);
            if (sg && (sg < 70 || sg > 300)) chips.push(['red', `${ml() ? 'ഷുഗർ' : 'Sugar'} ${sg}`, sg < 70 ? (ml() ? 'കുറവ്' : 'Low · act now') : (ml() ? 'വളരെ കൂടുതൽ' : 'Very high'), '#dashAlerts']);
        }
        const sch = storeGet('neutrixSchedule');
        const today = dayKey(new Date());
        const doses = sch ? (dosesForDay(sch, today) || []).filter(d => SLOT_AT[d.slot]) : [];
        const ticks = (sch && sch.ticks && sch.ticks[today]) || {};
        const missed = doses.filter(d => !ticks[d.id] && h >= SLOT_AT[d.slot][0] + 3);
        if (missed.length) chips.push(['amber', ml() ? `${missed.length} ഡോസ് വിട്ടുപോയി` : `${missed.length} missed dose${missed.length > 1 ? 's' : ''}`,
            `${missed[0].medicine.replace(/^(tab|cap|inj|syp|syr)\.?\s+/i, '')}${missed.length > 1 ? ` +${missed.length - 1}` : ''}`, 'schedule.html']);
        if (!chips.length && doses.length) chips.push(['ok', ml() ? 'എല്ലാം ശരി' : 'All good', ml() ? 'മുന്നറിയിപ്പുകളൊന്നുമില്ല' : 'No alerts right now', 'care.html']);
        let row = document.getElementById('mxChips');
        if (!row) { row = document.createElement('div'); row.id = 'mxChips'; row.className = 'mx-chips mx-rise'; }
        row.innerHTML = chips.slice(0, 2).map(([lv, a, b, href]) => `<a class="mx-chip ${lv}" href="${href}">${esc(a)}<small>${esc(b)}</small></a>`).join('');
        row.hidden = !chips.length;

        // "Your day": each time of day with its state
        let day = document.getElementById('mxDayWrap');
        if (!day) { day = document.createElement('div'); day.id = 'mxDayWrap'; day.className = 'mx-rise'; }
        const slots = Object.keys(SLOT_AT).filter(sl => doses.some(d => d.slot === sl));
        let nextSeen = false;
        day.innerHTML = slots.length ? `<div class="mx-day-h"><b>${ml() ? 'നിങ്ങളുടെ ദിവസം' : 'Your day'}</b><a href="schedule.html">${ml() ? 'എല്ലാം' : 'See all'}</a></div>
            <div class="mx-day">${slots.map(sl => {
                const ds = doses.filter(d => d.slot === sl), dn = ds.filter(d => ticks[d.id]).length;
                const st = dn === ds.length ? 'done' : h >= SLOT_AT[sl][0] + 3 ? 'missed' : !nextSeen ? (nextSeen = true, 'next') : 'later';
                const word = { done: ml() ? 'കഴിഞ്ഞു' : 'Done', missed: ml() ? 'വിട്ടുപോയി' : 'Missed', next: ml() ? 'അടുത്തത്' : 'Next', later: ml() ? 'പിന്നീട്' : 'Later' }[st];
                const label = { morning: ml() ? 'രാവിലെ' : 'Morning', afternoon: ml() ? 'ഉച്ച' : 'Afternoon', evening: ml() ? 'വൈകിട്ട്' : 'Evening', night: ml() ? 'രാത്രി' : 'Night' }[sl];
                return `<a class="mx-moment ${st}" href="schedule.html"><i>${esc(SLOT_AT[sl][ml() ? 2 : 1])}</i><b>${esc(label)}</b><small>${esc(word)} · ${dn}/${ds.length}</small></a>`;
            }).join('')}</div>` : '';
        // order: greeting, ring, chips, your day, then the page's own alerts and tools
        const after = hero || greet;
        after.parentNode.insertBefore(row, after.nextSibling);
        row.parentNode.insertBefore(day, row.nextSibling);
    }

    // ---------- Emergency screen: hold to call 108, call family, share location, the card ----------
    function loadOnce(src, test) { return test() ? Promise.resolve() : loadScript(src); }
    async function openSOS() {
        if (document.querySelector('.mx-sos')) return;
        const M = ml();
        let prof = {};
        try { prof = JSON.parse(localStorage.getItem('neutrix_hospital_profile') || '{}') || {}; } catch (e) {}
        const wrap = document.createElement('div');
        wrap.className = 'mx-sos';
        wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-label', M ? 'എമർജൻസി' : 'Emergency');
        // The trusted person typed in the profile comes first, then the caregiver. Nothing typed = no button.
        const trusted = String(prof.trustedPhone || '').trim();
        const carer = trusted || (prof.caregiverPhone && prof.caregiverPhone !== 'Not provided' ? prof.caregiverPhone : '');
        const carerName = String((trusted ? prof.trustedName : prof.caregiverName) || '').trim().split(/\s+/)[0] || (M ? 'കുടുംബം' : 'family');
        wrap.innerHTML = `
            <div class="mx-sos-top"><button type="button" class="mx-sos-x" aria-label="${esc(t('close'))}">${svg('back')}</button><h2>${M ? 'എമർജൻസി' : 'Emergency'}</h2></div>
            <p class="mx-sos-tip">${M ? '108 വിളിക്കാൻ ബട്ടൺ 2 സെക്കൻഡ് അമർത്തിപ്പിടിക്കുക.' : 'Hold the button for 2 seconds to call 108 (free ambulance).'}</p>
            <div class="mx-sos-stage"><i></i><i></i>
                <button type="button" class="mx-sos-btn" aria-label="${M ? '108 വിളിക്കാൻ അമർത്തിപ്പിടിക്കുക' : 'Hold to call 108'}"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="93"/></svg>
                    <b>108</b><small>${M ? 'അമർത്തിപ്പിടിക്കുക' : 'HOLD TO CALL'}</small></button></div>
            <div class="mx-sos-row">
                ${carer ? `<a href="tel:${esc(carer.replace(/[^+\d]/g, ''))}">📞 ${M ? `${esc(carerName)}-നെ വിളിക്കുക` : `Call ${esc(carerName)}`}</a>` : ''}
                <button type="button" class="mx-sos-loc${carer ? "" : " wide"}">📍 ${M ? 'ലൊക്കേഷൻ അയയ്ക്കുക' : 'Share location'}</button>
                <a class="wide" href="tel:112">🆘 ${M ? '112 വിളിക്കുക (എമർജൻസി)' : 'Call 112 (all emergencies)'}</a>
            </div>
            <p class="mx-sos-msg" aria-live="polite"></p>
            <a class="mx-sos-card" href="emergency-card.html"><div class="mx-sos-card-k"><span>${M ? 'എമർജൻസി കാർഡ് · ഡോക്ടറെ കാണിക്കുക' : 'EMERGENCY CARD · SHOW DOCTOR'}</span><span aria-hidden="true">▦ ›</span></div>
                <div class="mx-sos-card-n"></div><div class="mx-sos-tags"></div></a>`;
        document.body.appendChild(wrap);
        buzz('heavy');
        const close = () => { wrap.remove(); document.removeEventListener('keydown', onKey); window.NxAppUI.closeSOS = null; };
        const onKey = e => { if (e.key === 'Escape') close(); };
        document.addEventListener('keydown', onKey);
        window.NxAppUI.closeSOS = () => { close(); return true; };
        wrap.querySelector('.mx-sos-x').onclick = close;
        const msg = wrap.querySelector('.mx-sos-msg');

        // hold for 2 seconds; letting go early cancels (no pocket calls)
        const btn = wrap.querySelector('.mx-sos-btn');
        let timer = 0;
        const start = e => { e.preventDefault(); btn.classList.add('holding'); buzz('light'); msg.textContent = M ? 'പിടിച്ചുകൊള്ളൂ…' : 'Keep holding…';
            timer = setTimeout(() => { btn.classList.remove('holding'); buzz('heavy'); msg.textContent = M ? '108 വിളിക്കുന്നു…' : 'Calling 108…'; location.href = 'tel:108'; }, 2000); };
        const stop = () => { if (!timer) return; clearTimeout(timer); timer = 0; if (btn.classList.contains('holding')) { btn.classList.remove('holding'); msg.textContent = M ? '2 സെക്കൻഡ് അമർത്തിപ്പിടിക്കുക.' : 'Hold for the full 2 seconds.'; } };
        btn.addEventListener('pointerdown', start);
        ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => btn.addEventListener(ev, stop));
        btn.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !timer) start(e); });
        btn.addEventListener('keyup', stop);
        btn.addEventListener('contextmenu', e => e.preventDefault());

        // share location by the phone's share sheet (WhatsApp, SMS…)
        wrap.querySelector('.mx-sos-loc').onclick = () => {
            msg.textContent = M ? 'ലൊക്കേഷൻ കണ്ടെത്തുന്നു…' : 'Finding your location…';
            if (!navigator.geolocation) { msg.textContent = M ? 'ലൊക്കേഷൻ ലഭ്യമല്ല.' : 'Location is not available.'; return; }
            navigator.geolocation.getCurrentPosition(async pos => {
                const url = `https://maps.google.com/?q=${pos.coords.latitude.toFixed(5)},${pos.coords.longitude.toFixed(5)}`;
                const text = `${M ? 'എനിക്ക് സഹായം വേണം. എന്റെ സ്ഥലം' : 'I need help. My location'}: ${url}`;
                const Sh = window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.Share;
                try {
                    if (Sh) await Sh.share({ title: 'SOS', text, dialogTitle: M ? 'ലൊക്കേഷൻ അയയ്ക്കുക' : 'Send my location' });
                    else if (navigator.share) await navigator.share({ title: 'SOS', text });
                    else location.href = 'https://wa.me/?text=' + encodeURIComponent(text);
                    msg.textContent = '';
                } catch (e) { msg.textContent = ''; }
            }, () => { msg.textContent = M ? 'ലൊക്കേഷൻ ഓഫാണ്. ഫോൺ Settings-ൽ ഓൺ ചെയ്യുക.' : 'Location is off. Turn it on in phone Settings.'; }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
        };

        // the card: name, age, blood group and the alerts doctors need
        const card = wrap.querySelector('.mx-sos-card');
        card.querySelector('.mx-sos-card-n').textContent = [prof.patientName || firstName() || 'Neutrix', prof.age, prof.bloodGroup].filter(Boolean).join(' · ');
        try {
            await loadOnce('history.js?v=20261126a', () => window.NxHist);
            await loadOnce('nx-care.js?v=20261211b', () => window.NxCare);
            await loadOnce('doctor-card.js?v=20261128s', () => window.NxEmergency);
            const d = (await NxEmergency.build()).data || {};
            const W = { bleed: M ? 'രക്തം നേർപ്പിക്കുന്ന മരുന്ന്' : 'On blood thinners', sugar: M ? 'ഷുഗർ കുറയാം' : 'Low sugar risk', device: '' };
            const tags = (d.w || []).map(([k, v]) => k === 'device' ? `${M ? 'ഇംപ്ലാന്റ്' : 'Has'} ${v}` : W[k]).filter(Boolean);
            if (d.al && d.al !== 'Not recorded') tags.push(`y|${M ? 'അലർജി' : 'Allergy'}: ${d.al}`);
            card.querySelector('.mx-sos-tags').innerHTML = tags.map(x => x.startsWith('y|') ? `<span class="y">${esc(x.slice(2))}</span>` : `<span>${esc(x)}</span>`).join('');
            if (d.a || d.bg) card.querySelector('.mx-sos-card-n').textContent = [d.n || prof.patientName, d.a, d.bg].filter(Boolean).join(' · ');
        } catch (e) {}
    }
    window.NxAppUI.sos = openSOS;
    document.addEventListener('visibilitychange', () => { if (!document.hidden && page === 'dashboard') homeHero(); });

    // ---------- Feel: a small buzz on important taps ----------
    function buzz(kind) {
        try {
            const H = window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.Haptics;
            if (H) { kind === 'heavy' ? H.impact({ style: 'HEAVY' }) : kind === 'ok' ? H.notification({ type: 'SUCCESS' }) : H.impact({ style: 'LIGHT' }); return; }
            if (navigator.vibrate) navigator.vibrate(kind === 'heavy' ? 30 : 8);
        } catch (e) {}
    }
    window.NxAppUI.buzz = buzz;
    document.addEventListener('click', e => {
        const el = e.target.closest && e.target.closest('.nx-ab-sos, .nxc-call, [href^="tel:"], .nx-tab, .mx-take, .btn-primary, .btn-success, .dash-tile, .nx-tool, input[type=checkbox]');
        if (!el) return;
        buzz(el.matches('.nx-ab-sos, .nxc-call, [href^="tel:"]') ? 'heavy' : el.matches('input[type=checkbox]') && el.checked ? 'ok' : 'light');
    }, true);

    // ---------- Smooth page changes: fade + loading bar instead of a blank screen ----------
    document.addEventListener('click', e => {
        if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
        const a = e.target.closest && e.target.closest('a[href]');
        if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
        const href = a.getAttribute('href') || '';
        if (/^(#|javascript:|mailto:|tel:|blob:|data:)/i.test(href)) return;
        let u; try { u = new URL(a.href, location.href); } catch (err) { return; }
        if (u.origin !== location.origin || (u.pathname === location.pathname && u.hash)) return;
        leaving();
    });
    function leaving() {
        document.body.classList.add('nx-leaving');
        setTimeout(() => document.body.classList.remove('nx-leaving'), 4000);    // in case the page didn't change
    }
    addEventListener('pageshow', () => document.body && document.body.classList.remove('nx-leaving'));

    // ---------- More sheet ----------
    function openMore() {
        if (document.querySelector('.nx-sheet-wrap')) return;
        const tools = issue ? [
            ['📄', 'upload', 'summary.html'],
            hasReport() && ['📋', 'report', 'report.html'],
            hasReport() && ['🫀', 'body3d', 'body3d.html'],
            hasReport() && ['💊', 'medplan', 'medplan.html'],
            ['✅', 'schedule', 'schedule.html'],
            hasReport() && ['📅', 'checkups', 'checkups.html'],
            hasReport() && ['📈', 'improvements', 'improvements.html'],
            hasExercise() && ['🏃', 'exercise', 'exercise.html'],
            ['🩺', 'tracking', 'tracking.html'],
            ['✉️', 'briefing', 'briefing.html'],            ['📊', 'progress', 'progress.html'],
            hasReport() && ['🛡️', 'care', 'care.html'],
            hasReport() && ['🛒', 'refills', 'refills.html'],
            ['🩹', 'injury', 'injury.html'],
            ['🏥', 'hospitals', 'https://www.google.com/maps/search/hospitals+near+me'],
            hasReport() && ['🧭', 'careflow', 'careflow.html'],
            ['🍽️', 'foodcheck', 'foodcheck.html'],
            ['🆘', 'emergencycard', 'emergency-card.html'],
            hasReport() && ['🪪', 'doctorcard', 'doctor-card.html'],
            ['👨‍👩‍👧', 'family', 'family.html'],
            ['💬', 'chat', '#chat']
        ].filter(Boolean) : [];
        let isAdmin = false;
        try { const p = NeutrixCloud.cachedProfile(); isAdmin = !!(p && NeutrixCloud.isAdminEmail(p.email)); } catch (e) {}
        const dark = document.documentElement.getAttribute('data-theme') === 'dark';
        const rows = [
            ['👨‍👩‍👧‍👦', t('familyHub'), 'issues.html'],
            ['🗂', t('issues'), 'issues.html'],            ['👤', t('profile'), 'profile.html'],
            ['🔒', t('privacy'), 'privacy.html'],
            isAdmin && ['🛡', t('admin'), 'admin.html'],
            ['🌐', t('language'), '#lang'],
            [dark ? '☀️' : '🌙', dark ? t('light') : t('dark'), '#theme'],
            window.NxNative && NxNative.reminders && NxNative.reminders.available && ['⏰', `${t('reminders')}: ${NxNative.reminders.on() ? t('on') : t('off')}`, '#remind'],
            window.NxNative && NxNative.speak && NxNative.speak.available && ['🔊', `${t('speak')}: ${NxNative.speak.on() ? t('on') : t('off')}`, '#speak'],
            ['🔤', `${t('readable')}: ${window.NxExtras && NxExtras.readable.on() ? t('on') : t('off')}`, '#readable'],
            ['🛂', t('perms'), '#perms'],
            window.NxNative && NxNative.checkUpdates && ['🔄', t('upd'), '#update'],
            ['📜', t('policy'), 'privacy-policy.html'],
            ['🚩', t('problem'), '#problem'],
            ['🚪', t('signout'), '#signout']
        ].filter(Boolean);
        const wrap = document.createElement('div');
        wrap.className = 'nx-sheet-wrap';
        wrap.innerHTML = `
            <div class="nx-sheet" role="dialog" aria-modal="true">
                <div class="nx-sheet-grip"></div>
                ${tools.length ? `<div class="nx-sheet-title">${esc(t('tools'))}</div>
                <div class="nx-sheet-grid">${tools.map(([ic, k, href]) => `<a class="nx-tool${PAGE_BY_FILE[href] === page ? ' here' : ''}" href="${href}"${/^https?:/.test(href) ? ' target="_blank" rel="noopener"' : ''}><span class="nx-tool-ic">${ic}</span><span>${esc(t(k))}</span></a>`).join('')}</div>` : ''}
                <div class="nx-sheet-title">${esc(t('account'))}</div>
                <div class="nx-sheet-list">${rows.map(([ic, label, href]) => `<a class="nx-row" href="${href}"><span class="nx-row-ic">${ic}</span><span>${esc(label)}</span><span class="nx-row-go">›</span></a>`).join('')}</div>
            </div>`;
        document.body.appendChild(wrap);
        requestAnimationFrame(() => wrap.classList.add('open'));
        // Fingerprint lock: only when the phone has a fingerprint, face or PIN set up
        if (window.NxNative && NxNative.lock) NxNative.lock.available().then(ok => {
            if (!ok || !wrap.isConnected) return;
            const row = document.createElement('a');
            row.className = 'nx-row'; row.href = '#lock';
            row.innerHTML = `<span class="nx-row-ic">🔐</span><span>${esc(t('lock'))}: ${NxNative.lock.on() ? t('on') : t('off')}</span><span class="nx-row-go">›</span>`;
            const list = wrap.querySelector('.nx-sheet-list');
            list.insertBefore(row, list.querySelector('a[href="privacy-policy.html"]'));
        });
        // Show the app version under "Check for updates"
        if (window.NxNative && NxNative.version) NxNative.version().then(v => {
            const r = wrap.querySelector('a[href="#update"] span:nth-child(2)');
            if (v && r) r.innerHTML = `${esc(t('upd'))}<small style="display:block;font-weight:500;opacity:.7;font-size:12.5px">${esc(v)}</small>`;
        });
        const close = () => { wrap.classList.remove('open'); setTimeout(() => wrap.remove(), 220); document.removeEventListener('keydown', onKey); };
        const onKey = e => { if (e.key === 'Escape') close(); };
        document.addEventListener('keydown', onKey);
        wrap.addEventListener('click', async e => {
            if (e.target === wrap) { close(); return; }
            const a = e.target.closest('a');
            if (!a) return;
            const href = a.getAttribute('href');
            if (!href.startsWith('#')) return;                 // normal pages: just go
            e.preventDefault();
            if (href === '#chat') { close(); openChat(false); }
            else if (href === '#lang') { close(); clickFirst('#langToggle', '#langToggleBtn'); setTimeout(paint, 50); }
            else if (href === '#theme') { close(); clickFirst('#themeToggle', '#themeToggleBtn'); }
            else if (href === '#problem') { close(); clickFirst('#nxReportBtn'); }
            else if (href === '#perms') { close(); setTimeout(openPermissions, 250); }
            else if (href === '#readable') { if (window.NxExtras) NxExtras.readable.set(!NxExtras.readable.on()); close(); }
            else if (href === '#update') {
                const small = a.querySelector('small'), label = a.querySelector('span:nth-child(2)');
                const say = txt => { if (small) small.textContent = txt; else label.textContent = txt; };
                if (a.dataset.busy) return;
                a.dataset.busy = '1'; say(t('updChecking'));
                let r = 'error';
                try { r = await NxNative.checkUpdates(); } catch (err) {}
                delete a.dataset.busy;
                say(t({ none: 'updNone', ready: 'updReady', apk: 'updApk', offline: 'updOff' }[r] || 'updErr'));
                if (r === 'apk' || r === 'ready') close();
            }
            else if (href === '#speak') {
                const on = !NxNative.speak.on();
                await NxNative.speak.set(on);
                a.querySelector('span:nth-child(2)').textContent = `${t('speak')}: ${on ? t('on') : t('off')}`;
                if (on) NxNative.speak.test();
            }
            else if (href === '#remind') {
                const on = !NxNative.reminders.on();
                await NxNative.reminders.set(on);
                a.querySelector('span:nth-child(2)').textContent = `${t('reminders')}: ${on ? t('on') : t('off')}`;
            }
            else if (href === '#lock') {
                const on = !NxNative.lock.on();
                if (await NxNative.lock.set(on)) a.querySelector('span:nth-child(2)').textContent = `${t('lock')}: ${on ? t('on') : t('off')}`;
            }
            else if (href === '#signout') {
                a.querySelector('span:nth-child(2)').textContent = t('signingOut');
                try { if (window.NeutrixCloud) await NeutrixCloud.signOut(); } catch (err) {}
                location.href = 'signin.html';
            }
        });
    }


    // ---------- Tables on a phone: each row becomes a small card ("Medicine: …, What it is for: …") ----------
    function tableCards() {
        document.querySelectorAll('.ehr-workspace table:not(.mx-cards):not(.mx-skip)').forEach(tb => {
            if (tb.closest('.dc-paper, .nxb-page, .ec-preview')) { tb.classList.add('mx-skip'); return; }
            const rows = [...tb.rows];
            if (!rows.length) return;
            const head = tb.tHead ? tb.tHead.rows[0] : (rows[0].querySelector('th') ? rows[0] : null);
            const labels = head ? [...head.cells].map(c => c.textContent.trim()) : [];
            if (labels.length < 3) { tb.classList.add('mx-skip'); return; }
            if (head && !tb.tHead) head.classList.add('mx-head');
            rows.forEach(r => { if (r === head) return; [...r.cells].forEach((c, i) => { if (labels[i]) c.dataset.label = labels[i]; }); });
            tb.classList.add('mx-cards');
        });
    }
    let tcTimer = 0;
    new MutationObserver(() => { clearTimeout(tcTimer); tcTimer = setTimeout(tableCards, 250); })
        .observe(document.documentElement, { childList: true, subtree: true });
    addEventListener('load', tableCards);

    // ---------- Keyboard open: make room ----------
    if (window.visualViewport) {
        const kb = () => document.documentElement.classList.toggle('nx-kb', window.innerHeight - visualViewport.height > 150 || (screen.height - visualViewport.height > screen.height * 0.38 && document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName)));
        visualViewport.addEventListener('resize', kb);
        addEventListener('focusin', () => setTimeout(kb, 350));
        addEventListener('focusout', () => setTimeout(kb, 350));
    }

    // ---------- Tap ripple ----------
    document.addEventListener('pointerdown', e => {
        const el = e.target.closest && e.target.closest('.btn-primary, .btn-secondary, .btn-success, .dash-tile, .nx-tool, .nx-row, .mx-take');
        if (!el || el.disabled) return;
        const r = el.getBoundingClientRect(), size = Math.max(r.width, r.height) * 2.2;
        const dot = document.createElement('span');
        dot.className = 'mx-ripple';
        dot.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px`;
        el.appendChild(dot);
        setTimeout(() => dot.remove(), 600);
    }, { passive: true });

    // ---------- Phone permissions: ask Android for everything the app uses, with a reason for each ----------
    const PERM_T = {
        English: { title: 'Set up your phone', sub: 'Neutrix works best with these. Android will ask you for each one. You can change them later in phone Settings.',
            notif: ['Notifications', 'Medicine reminders, even when the app is closed'], loc: ['Location', 'Weather and air alerts for your town (never your exact address)'],
            cam: ['Camera', 'Photograph reports and medicine strips'], mic: ['Microphone', 'Talk to Emma with your voice'],
            allow: 'Allow', ok: 'Allowed', no: 'Blocked', later: 'Done', blocked: 'Blocked? Open phone Settings → Apps → Neutrix Health → Permissions and turn it on.' },
        Malayalam: { title: 'ഫോൺ സജ്ജമാക്കുക', sub: 'ഇവ ഉണ്ടെങ്കിൽ Neutrix നന്നായി പ്രവർത്തിക്കും. ഓരോന്നിനും Android ചോദിക്കും. പിന്നീട് ഫോൺ Settings-ൽ മാറ്റാം.',
            notif: ['അറിയിപ്പുകൾ', 'ആപ്പ് അടച്ചാലും മരുന്ന് ഓർമ്മപ്പെടുത്തൽ'], loc: ['ലൊക്കേഷൻ', 'നിങ്ങളുടെ പട്ടണത്തിലെ കാലാവസ്ഥ, വായു മുന്നറിയിപ്പുകൾ'],
            cam: ['ക്യാമറ', 'റിപ്പോർട്ടുകളുടെയും മരുന്നുകളുടെയും ഫോട്ടോ'], mic: ['മൈക്രോഫോൺ', 'എമ്മയോട് ശബ്ദത്തിൽ സംസാരിക്കാൻ'],
            allow: 'അനുവദിക്കുക', ok: 'അനുവദിച്ചു', no: 'തടഞ്ഞു', later: 'കഴിഞ്ഞു', blocked: 'തടഞ്ഞോ? ഫോൺ Settings → Apps → Neutrix Health → Permissions-ൽ ഓൺ ചെയ്യുക.' }
    };
    const pt = k => (PERM_T[lang()] || PERM_T.English)[k];
    const permMem = k => { try { return localStorage.getItem('nxPerm_' + k); } catch (e) { return null; } };
    const permSave = (k, v) => { try { localStorage.setItem('nxPerm_' + k, v); } catch (e) {} };
    async function permState(k) {
        try {
            const LN = window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.LocalNotifications;
            if (k === 'notif') {
                if (LN) return (await LN.checkPermissions()).display === 'granted' ? 'granted' : permMem(k) === 'denied' ? 'denied' : 'prompt';
                return window.Notification ? (Notification.permission === 'default' ? 'prompt' : Notification.permission) : 'denied';
            }
            const name = { loc: 'geolocation', cam: 'camera', mic: 'microphone' }[k];
            if (navigator.permissions && navigator.permissions.query) {
                const st = (await navigator.permissions.query({ name })).state;
                if (st !== 'prompt') return st;
            }
        } catch (e) {}
        return permMem(k) || 'prompt';
    }
    function loadScript(src) {
        return new Promise(res => { const sc = document.createElement('script'); sc.src = src; sc.onload = res; sc.onerror = res; document.head.appendChild(sc); });
    }
    async function permAsk(k) {
        try {
            if (k === 'notif') {
                const LN = window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.LocalNotifications;
                const ok = LN ? (await LN.requestPermissions()).display === 'granted' : (await Notification.requestPermission()) === 'granted';
                if (ok && window.NxNative && NxNative.reminders) NxNative.reminders.set(true);
                return ok;
            }
            if (k === 'loc') {
                if (!window.NxEnv) await loadScript('nx-env.js?v=20261128p');
                if (window.NxEnv && NxEnv.useLocation) { await NxEnv.useLocation(); return true; }
                await new Promise((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, { timeout: 15000 }));
                return true;
            }
            const stream = await navigator.mediaDevices.getUserMedia(k === 'cam' ? { video: true } : { audio: true });
            stream.getTracks().forEach(tr => tr.stop());
            return true;
        } catch (e) {
            return false;
        }
    }
    async function openPermissions() {
        if (window.NxPerms) return NxPerms.open();
        if (document.querySelector('.mx-perm-wrap')) return;
        const keys = ['notif', 'loc', 'cam', 'mic'];
        const icons = { notif: '🔔', loc: '📍', cam: '📷', mic: '🎙️' };
        const wrap = document.createElement('div');
        wrap.className = 'mx-perm-wrap';
        wrap.innerHTML = `<div class="mx-perm" role="dialog" aria-modal="true" aria-labelledby="mxPermT"><div class="nx-sheet-grip"></div>
            <h2 id="mxPermT">${esc(pt('title'))}</h2><p>${esc(pt('sub'))}</p>
            ${keys.map(k => `<div class="mx-perm-row" data-k="${k}"><span class="mx-perm-ic" aria-hidden="true">${icons[k]}</span>
                <span><b>${esc(pt(k)[0])}</b><small>${esc(pt(k)[1])}</small></span><button type="button" class="mx-perm-btn">${esc(pt('allow'))}</button></div>`).join('')}
            <p class="mx-perm-note" aria-live="polite"></p>
            <button type="button" class="mx-perm-go">${esc(pt('later'))}</button></div>`;
        document.body.appendChild(wrap);
        requestAnimationFrame(() => wrap.classList.add('open'));
        const mark = (row, st) => {
            const b = row.querySelector('.mx-perm-btn');
            b.className = 'mx-perm-btn' + (st === 'granted' ? ' ok' : st === 'denied' ? ' no' : '');
            b.textContent = st === 'granted' ? '✓ ' + pt('ok') : st === 'denied' ? pt('no') : pt('allow');
        };
        keys.forEach(async k => mark(wrap.querySelector(`[data-k="${k}"]`), await permState(k)));
        const close = () => { try { localStorage.setItem('nxPermsShown', '1'); } catch (e) {} wrap.classList.remove('open'); setTimeout(() => wrap.remove(), 300); };
        wrap.addEventListener('click', async e => {
            if (e.target === wrap || e.target.closest('.mx-perm-go')) { close(); return; }
            const row = e.target.closest('.mx-perm-row');
            if (!row || !e.target.closest('.mx-perm-btn')) return;
            const k = row.dataset.k;
            const ok = await permAsk(k);
            permSave(k, ok ? 'granted' : 'denied');
            mark(row, ok ? 'granted' : 'denied');
            if (ok) buzz('ok');
            wrap.querySelector('.mx-perm-note').textContent = ok ? '' : pt('blocked');
            if (ok && k === 'loc' && page === 'dashboard' && window.NxEnv) { const box = document.getElementById('dashEnv'); if (box) NxEnv.render(box, { compact: true }, true); }
        });
    }
    window.NxAppUI.permissions = openPermissions;
    // First time the Android app opens (after sign-in): ask for everything once
    function maybeAskPermissions() {
        if (window.NxPerms || document.querySelector('script[data-nx-perms]')) return;   // nx-perms.js asks the first time, everywhere
        const native = window.NxNative && NxNative.isApp;
        let shown = false; try { shown = !!localStorage.getItem('nxPermsShown'); } catch (e) {}
        if (!native || shown || page === 'signin' || !document.querySelector('.nx-tabbar')) return;
        const go = () => setTimeout(openPermissions, 500);
        if (window.NxAppUI.introPlaying) document.addEventListener('nx:introdone', go, { once: true }); else go();
    }
    window.NxAppUI.openMore = openMore;
    window.NxAppUI.closeSheet = () => { const w = document.querySelector('.nx-sheet-wrap'); if (w) { w.remove(); return true; } return false; };

    // ---------- Look: "Monsoon" ----------
    // Deep teal-black (dark) or soft mint-white (light), mint = good/done, saffron = do this now, coral = danger.
    // Big rounded headings (Bricolage Grotesque), Inter for text, a floating dock with Emma's glowing orb in the middle.
    const css = `
    html.nx-app-ui { --nx-top: env(safe-area-inset-top, 0px); --nx-bottom: env(safe-area-inset-bottom, 0px);
        --mx-mint: #0c9b80; --mx-saffron: #ffb547; --mx-saffron-ink: #a35f00; --mx-on-saffron: #2a1800; --mx-coral: #e5484d; --mx-sky: #2b7fd4;
        --mx-glass: rgba(255, 255, 255, .88); --mx-shadow: 0 14px 36px rgba(11, 42, 44, .16); --mx-glow: rgba(15, 170, 140, .12);
        --mx-font: 'Bricolage Grotesque', Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
        --bg-page: #f2f7f5; --bg-workspace: #f2f7f5; --card-bg: #ffffff; --bg-card: #ffffff; --input-bg: #ffffff;
        --text-primary: #0b2a2c; --text-secondary: #3c5e5f; --text-muted: #5f7f7e;
        --border-color: #d3e4e0; --border-light: #e3efec; --pill-bg: #e7f2ef; --pill-hover: #d8ebe6; --on-primary: #2a1800; }
    html.nx-app-ui[data-theme="dark"] { color-scheme: dark;
        --mx-mint: #4fe0c1; --mx-saffron-ink: #ffb547; --mx-coral: #ff5d5d; --mx-sky: #7cc4ff;
        --mx-glass: rgba(13, 32, 38, .9); --mx-shadow: 0 16px 40px rgba(0, 0, 0, .5); --mx-glow: rgba(79, 224, 193, .13);
        --bg-page: #071417; --bg-workspace: #071417; --card-bg: #0d2026; --bg-card: #0d2026; --input-bg: #0a1a1f;
        --text-primary: #eaf6f4; --text-secondary: #b4cfcc; --text-muted: #8fb3b0;
        --border-color: #1d3d47; --border-light: #163039; --pill-bg: #12303a; --pill-hover: #1a3f4a; }

    html.nx-app-ui body { padding-top: calc(62px + var(--nx-top)) !important; padding-bottom: calc(100px + var(--nx-bottom)) !important;
        -webkit-tap-highlight-color: transparent; overscroll-behavior-y: none; font-family: Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
        background: radial-gradient(520px 380px at 105% -6%, var(--mx-glow), transparent 70%) fixed, var(--bg-workspace) !important; color: var(--text-primary); }
    html.nx-app-ui.nxa-open body.nx-app-ready { padding-bottom: calc(196px + var(--nx-bottom)) !important; }
    html.nx-app-ui.nxa-open.nxa-exp body.nx-app-ready { padding-bottom: calc(40vh + 130px) !important; }
    html.nx-app-ui #nxa-dock .nxa-mic { background: radial-gradient(circle at 35% 30%, #c9fff2, #4fe0c1 45%, #138a76) !important; color: #052a23 !important; }

    /* screens open with their cards rising in one after another */
    @keyframes mxRise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
    @keyframes mxBreathe { 0%, 100% { box-shadow: 0 0 0 0 rgba(79, 224, 193, .45), 0 8px 24px rgba(79, 224, 193, .35); } 50% { box-shadow: 0 0 0 9px rgba(79, 224, 193, 0), 0 8px 32px rgba(79, 224, 193, .55); } }
    @keyframes mxBlink { 0%, 100% { opacity: 1; } 50% { opacity: .3; } }
    @keyframes mxLoad { from { transform: translateX(-100%); } to { transform: translateX(250%); } }
    html.nx-app-ui body.nx-app-ready .ehr-workspace > *, html.nx-app-ui body.nx-app-ready .mx-rise { animation: mxRise .5s cubic-bezier(.2, .8, .2, 1) both; }
    html.nx-app-ui body.nx-app-ready .ehr-workspace > *:nth-child(2) { animation-delay: .06s; }
    html.nx-app-ui body.nx-app-ready .ehr-workspace > *:nth-child(3) { animation-delay: .12s; }
    html.nx-app-ui body.nx-app-ready .ehr-workspace > *:nth-child(4) { animation-delay: .18s; }
    html.nx-app-ui body.nx-app-ready .ehr-workspace > *:nth-child(n+5) { animation-delay: .24s; }
    /* leaving a page: fade, with a thin mint bar on top, so there's never a blank white flash */
    html.nx-app-ui body.nx-leaving .ehr-workspace, html.nx-app-ui body.nx-leaving main { opacity: .35; transition: opacity .15s; }
    .nx-load { position: fixed; top: calc(60px + var(--nx-top)); left: 0; right: 0; height: 3px; z-index: 4100; overflow: hidden; pointer-events: none; display: none; }
    .nx-load::after { content: ''; position: absolute; inset: 0; width: 40%; background: linear-gradient(90deg, transparent, var(--mx-mint), var(--mx-saffron), transparent); animation: mxLoad .9s ease-in-out infinite; }
    body.nx-leaving .nx-load { display: block; }

    /* website pieces the app replaces */
    html.nx-app-ui .ehr-navbar, html.nx-app-ui .nx-footer, html.nx-app-ui .px-footer, html.nx-app-ui .nx-scroll-progress,
    html.nx-app-ui .nx-top-btn, html.nx-app-ui #nxIssueBar, html.nx-app-ui #nxReportBtn, html.nx-app-ui .chat-fab,
    html.nx-app-ui .nx-eyebrow, html.nx-app-ui .nx-hero-sub, html.nx-app-ui .nx-get-app, html.nx-app-ui .nx-sos-btn { display: none !important; }

    /* app bar: glass, page name in the big rounded font */
    .nx-appbar { position: fixed; top: 0; left: 0; right: 0; z-index: 4000; height: calc(60px + var(--nx-top)); padding: var(--nx-top) 10px 0 6px;
        display: flex; align-items: center; gap: 8px; box-sizing: border-box; background: var(--mx-glass); border-bottom: 1px solid var(--border-light);
        -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); }
    .nx-appbar button { border: none; background: none; color: var(--text-primary); cursor: pointer; }
    .nx-ab-back { width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; flex: none; }
    .nx-ab-back:active { background: var(--pill-bg); }
    .nx-ab-back svg { width: 24px; height: 24px; }
    .nx-ab-back[hidden] { display: grid !important; visibility: hidden; width: 6px; }
    .nx-ab-titles { flex: 1; min-width: 0; }
    .nx-ab-title { font: 800 20px/1.15 var(--mx-font); letter-spacing: -.01em; color: var(--text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .nx-ab-sub { font: 500 12.5px/1.3 Inter, system-ui, sans-serif; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .nx-ab-sub:empty { display: none; }
    .nx-ab-me { width: 40px; height: 40px; border-radius: 50%; padding: 0 !important; overflow: hidden; display: grid; place-items: center; flex: none;
        background: radial-gradient(circle at 30% 25%, #a6fbe9, #2bb89c 55%, #1d6fb0) !important; color: #052a23 !important; font: 800 16px var(--mx-font); }
    .nx-ab-me img { width: 100%; height: 100%; object-fit: cover; }
    .nx-ab-me[hidden] { display: none; }
    .nx-appbar .nxn-bell { width: 42px; height: 42px; border-radius: 50%; border: 1px solid var(--border-color) !important; background: var(--card-bg) !important; flex: none; }
    .nx-appbar .nxn-bell { margin-right: 0 !important; } .nx-appbar .nxn-count { background: var(--mx-saffron) !important; color: var(--mx-on-saffron) !important; }
    .nx-ab-sos { display: flex; align-items: center; gap: 6px; height: 40px; min-width: 44px; padding: 0 14px; border-radius: 999px; background: var(--mx-coral); color: #1a0606 !important;
        text-decoration: none; font: 800 13.5px Inter, system-ui, sans-serif; letter-spacing: .04em; white-space: nowrap; flex: none; box-sizing: border-box; }
    .nx-ab-sos i { width: 8px; height: 8px; border-radius: 50%; background: #1a0606; animation: mxBlink 1.6s ease-in-out infinite; }
    html.nx-app-ui:not([data-theme="dark"]) .nx-ab-sos { color: #fff !important; } html.nx-app-ui:not([data-theme="dark"]) .nx-ab-sos i { background: #fff; }

    /* floating dock with Emma's orb in the middle */
    .nx-tabbar { position: fixed; left: 12px; right: 12px; bottom: calc(12px + var(--nx-bottom)); z-index: 4000; height: 68px; padding: 0 4px;
        display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); align-items: center; box-sizing: border-box; border-radius: 26px;
        background: var(--mx-glass); border: 1px solid var(--border-color); box-shadow: var(--mx-shadow); -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); }
    .nx-tab { border: none; background: none; height: 60px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; position: relative;
        color: var(--text-muted); font: 600 11px Inter, system-ui, sans-serif; cursor: pointer; min-width: 0; border-radius: 18px; }
    .nx-tab svg { width: 23px; height: 23px; transition: transform .15s; }
    .nx-tab:active svg { transform: scale(.86); }
    .nx-tab span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
    /* Distress in the app bar keeps its red ring and red dot (the generic app-bar button reset was removing them) */
    .nx-appbar .nx-ab-distress { border: 2px solid var(--mx-coral, #ff5d5d) !important; color: var(--mx-coral, #ff5d5d) !important; margin-right: 0; }
    .nx-appbar .nx-ab-distress.on { background: #dc2626 !important; border-color: #dc2626 !important; color: #fff !important; }
    /* small phones: tighter buttons so the page name always has room */
    @media (max-width: 430px) {
        .nx-appbar { gap: 5px; padding-right: 8px; }
        .nx-ab-titles { min-width: 92px; }
        .nx-appbar .nxf-ab { width: 34px; height: 34px; font-size: 16px; margin-right: 0; }
        .nx-appbar .nx-ab-distress { min-width: 34px; height: 34px; padding: 0 9px; }
        .nx-ab-sos { height: 34px; padding: 0 10px; gap: 5px; font-size: 12.5px; letter-spacing: .02em; }
        .nx-appbar .nxn-bell { width: 36px; height: 36px; }
        .nx-ab-me { width: 36px; height: 36px; }
    }
    @media (max-width: 370px) { .nx-ab-sos i { display: none; } }
    .nx-tab.active { color: var(--text-primary); font-weight: 800; }
    .nx-tab.active::after { content: ''; position: absolute; bottom: 3px; width: 5px; height: 5px; border-radius: 50%; background: var(--mx-mint); }
    .nx-tab[data-tab="emma"] { justify-content: flex-end; padding-bottom: 6px; color: var(--text-primary); }
    .nx-tab-emma { display: grid; place-items: center; width: 58px; height: 58px; margin-top: -30px; border-radius: 50%; color: #052a23;
        background: radial-gradient(circle at 35% 30%, #c9fff2, #4fe0c1 45%, #138a76); border: 4px solid var(--bg-workspace); box-sizing: border-box;
        animation: mxBreathe 3s ease-in-out infinite; transition: transform .15s; }
    .nx-tab[data-tab="emma"]:active .nx-tab-emma { transform: scale(.92); }
    html.nxa-open .nx-tab-emma { background: radial-gradient(circle at 35% 30%, #ffe2b3, #ffb547 45%, #c77700); animation: none; color: #2a1800; }
    html.nxa-open .nx-tab-emma svg { display: none; }
    html.nxa-open .nx-tab-emma::after { content: '✕'; font: 800 20px/1 Inter, system-ui, sans-serif; }
    .nx-tab-emma svg { width: 24px !important; height: 24px !important; }
    html.nx-app-ui #nxaButton.nxa-ab { display: none !important; }

    /* Emma's type / mic bar sits just above the dock, never on top of page buttons */
    html.nx-app-ui.nx-app-ui #nxa-dock { left: 12px; right: 12px; width: auto; bottom: calc(116px + var(--nx-bottom)); border-radius: 22px; max-height: 40vh;
        background: var(--card-bg); border: 1px solid var(--border-color); box-shadow: var(--mx-shadow); }

    /* notifications: one slim card under the app bar instead of a stack */
    html.nx-app-ui .nxn-toasts { top: calc(68px + var(--nx-top)) !important; bottom: auto !important; left: 12px !important; right: 12px !important; width: auto !important; }
    html.nx-app-ui .nxn-toast { background: var(--card-bg) !important; border-radius: 18px; padding: 10px 12px; box-shadow: var(--mx-shadow); }
    html.nx-app-ui .nxn-toast p { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    html.nx-app-ui .nxn-toast b { font-size: 13.5px; display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; }
    html.nx-app-ui .nxn-toast button { width: 36px; height: 36px; flex: none; margin: -6px -6px 0 0; }
    html.nx-app-ui .nxn-more { display: block; margin-top: 4px; font-size: 12px; font-weight: 700; color: var(--mx-mint); }
    html.nx-app-ui .nxn-toast.red { border-color: var(--mx-coral) !important; } html.nx-app-ui .nxn-toast.amber { border-color: var(--mx-saffron) !important; }

    /* phone-sized content */
    html.nx-app-ui .nx-hero { padding: 14px 16px 2px !important; margin: 0 !important; text-align: left !important; min-height: 0 !important; }
    html.nx-app-ui .nx-hero-title { font-size: 24px !important; line-height: 1.2 !important; margin: 0 !important; font-family: var(--mx-font) !important; }
    html.nx-app-ui .dash-hero { padding: 8px 0 0 !important; text-align: left !important; border: 0 !important; margin-bottom: 6px !important; }
    html.nx-app-ui .dash-hero h1, html.nx-app-ui .dash-title { font: 800 30px/1.08 var(--mx-font) !important; letter-spacing: -.015em; margin: 4px 4px 0 !important; }
    html.nx-app-ui .dash-title em, html.nx-app-ui .dash-title i { font-style: normal; color: var(--mx-mint); }
    html.nx-app-ui .ehr-workspace, html.nx-app-ui .nx-site .ehr-workspace { margin: 12px 12px 20px !important; padding: 0 !important; gap: 14px !important; max-width: none !important; }
    html.nx-app-ui .ehr-card { border-radius: 24px !important; padding: 18px 16px !important; box-shadow: none !important; background: var(--card-bg) !important; border: 1px solid var(--border-color) !important; }
    html.nx-app-ui .ehr-card h2, html.nx-app-ui .ehr-card h3, html.nx-app-ui .card-header h2 { font-family: var(--mx-font); letter-spacing: -.01em; }
    html.nx-app-ui .card-header { flex-wrap: wrap; gap: 8px; }
    html.nx-app-ui .btn-primary, html.nx-app-ui .btn-success { background: var(--mx-saffron) !important; border-color: var(--mx-saffron) !important; color: var(--mx-on-saffron) !important; font-weight: 800 !important; }
    html.nx-app-ui .ec-actions .btn-primary { background: var(--mx-coral) !important; border-color: var(--mx-coral) !important; color: #fff !important; }
    html.nx-app-ui .btn-primary, html.nx-app-ui .btn-secondary, html.nx-app-ui .btn-outline, html.nx-app-ui .btn-success { min-height: 48px; border-radius: 999px !important; font-size: 15.5px !important; transition: transform .12s; }
    html.nx-app-ui .btn-primary:active, html.nx-app-ui .btn-secondary:active, html.nx-app-ui .btn-success:active { transform: scale(.97); }
    html.nx-app-ui input:not([type=checkbox]):not([type=radio]), html.nx-app-ui select, html.nx-app-ui textarea { font-size: 16px !important; min-height: 44px; border-radius: 14px !important; }
    html.nx-app-ui input:focus, html.nx-app-ui select:focus, html.nx-app-ui textarea:focus { outline: none; border-color: var(--mx-mint) !important; box-shadow: 0 0 0 3px var(--mx-glow) !important; }
    html.nx-app-ui input[type=checkbox] { accent-color: var(--mx-mint); }
    /* fingers need room: small buttons get a 44px touch area */
    html.nx-app-ui .ehr-workspace button:not(.nx-tab), html.nx-app-ui .ehr-workspace .ctrl-btn, html.nx-app-ui .ehr-workspace a.chip, html.nx-app-ui .ehr-workspace a[class*="btn"] { min-height: 44px; }

    /* the app bar names the page, so no website slogan above each screen */
    html.nx-app-ui .nx-hero:not(:has(.dash-hero)) { display: none !important; }
    html.nx-app-ui .dash-eyebrow, html.nx-app-ui .dash-sub { display: none !important; }
    /* dashboard: a grid of app icons instead of big website tiles */
    html.nx-app-ui .dash-grid { display: grid !important; grid-template-columns: repeat(3, minmax(0, 1fr)) !important; gap: 10px !important; }
    html.nx-app-ui .dash-tile { padding: 14px 6px 12px !important; border-radius: 20px !important; min-height: 0 !important; height: auto !important; background: var(--card-bg) !important;
        border: 1px solid var(--border-color) !important; display: flex !important; flex-direction: column; align-items: center; gap: 8px; text-align: center; transition: transform .12s; }
    html.nx-app-ui .dash-tile:active { transform: scale(.95); }
    html.nx-app-ui .tile-num, html.nx-app-ui .tile-owner, html.nx-app-ui .tile-arrow, html.nx-app-ui .tile-desc { display: none !important; }
    html.nx-app-ui .tile-visual { justify-content: center !important; margin: 0 !important; }
    html.nx-app-ui .tile-title { font-size: 12.5px !important; line-height: 1.25 !important; margin: 0 !important; }

    /* Home: today's doses ring + next dose */
    .mx-hero { position: relative; overflow: hidden; display: grid; grid-template-columns: 108px minmax(0, 1fr); gap: 16px; align-items: center;
        padding: 18px 16px 22px; border-radius: 28px; background: var(--card-bg); border: 1px solid var(--border-color); margin-bottom: 12px; }
    .mx-ring { position: relative; width: 108px; height: 108px; }
    .mx-ring svg { width: 108px; height: 108px; transform: rotate(-90deg); }
    .mx-ring .bg { stroke: var(--pill-bg); } .mx-ring .fg { stroke: var(--mx-mint); transition: stroke-dashoffset 1.2s cubic-bezier(.3, .9, .2, 1) .2s; }
    .mx-ring-num { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; }
    .mx-ring-num b { font: 800 28px/1 var(--mx-font); } .mx-ring-num small { font-size: 11px; color: var(--text-muted); margin-top: 3px; }
    .mx-next { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
    .mx-next-k { font-size: 11px; font-weight: 800; letter-spacing: .12em; color: var(--mx-saffron-ink); text-transform: uppercase; }
    .mx-next-k.done { color: var(--mx-mint); }
    .mx-next-name { font: 700 20px/1.2 var(--mx-font); overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
    .mx-next-sub { font-size: 13px; color: var(--text-muted); }
    .mx-take { margin-top: 8px; height: 46px; border-radius: 999px; background: var(--mx-saffron); color: var(--mx-on-saffron) !important; font: 800 15px Inter, system-ui, sans-serif;
        text-decoration: none; display: flex; align-items: center; justify-content: center; transition: transform .12s; }
    .mx-take:active { transform: scale(.96); }
    .mx-take.ghost { background: transparent; border: 1.5px solid var(--mx-mint); color: var(--mx-mint) !important; }
    .mx-ecg { position: absolute; left: 0; right: 0; bottom: -4px; width: 100%; height: 34px; opacity: .5; pointer-events: none; }
    .mx-ecg path { stroke: var(--mx-mint); stroke-dasharray: 520; animation: mxBeat 2.8s 1s ease-in-out infinite; }
    @keyframes mxBeat { 0% { stroke-dashoffset: 520; } 60% { stroke-dashoffset: 0; } 100% { stroke-dashoffset: 0; opacity: 0; } }

    /* 3D View on a phone: message in the middle, buttons in one sliding row at the bottom */
    html.nx-app-ui .nxb-nogl > .nxb-found { position: absolute; left: 16px; right: 16px; top: 42%; z-index: 7; margin: 0; text-align: center; font: 700 15px/1.4 Inter, system-ui, sans-serif;
        padding: 14px; border-radius: 16px; background: rgba(4, 20, 30, .9); border: 1px solid rgba(80, 200, 255, .35); }
    html.nx-app-ui .nxb-tools { top: auto !important; bottom: 10px !important; left: 10px !important; right: 10px !important; max-width: none !important; flex-direction: row !important;
        flex-wrap: nowrap !important; justify-content: flex-start !important; overflow-x: auto; scrollbar-width: none; padding: 2px; -webkit-mask-image: linear-gradient(90deg, #000 88%, transparent); mask-image: linear-gradient(90deg, #000 88%, transparent); }
    html.nx-app-ui .nxb-tools::-webkit-scrollbar { display: none; }
    html.nx-app-ui .nxb-chip { flex: none; min-height: 40px; padding: 0 14px; display: inline-flex; align-items: center; white-space: nowrap; font-size: 13px; border-radius: 999px; }
    html.nx-app-ui .nxb-box.full .nxb-credit, html.nx-app-ui .nxb-credit { bottom: 62px !important; left: 10px !important; right: 10px; max-width: none !important; }
    html.nx-app-ui .nxb-acc-btn { min-height: 36px; }
    html.nx-app-ui .nxb-hud { top: 12px; left: 14px; right: 14px; font-size: 10px; }
    html.nx-app-ui .nxb-page .nxb-box.full { height: calc(100vh - 210px - var(--nx-top) - var(--nx-bottom)); min-height: 440px; }

    /* chat fills the screen between the bars */
    html.nx-app-ui .chat-panel { position: fixed !important; top: calc(60px + var(--nx-top)) !important; bottom: calc(92px + var(--nx-bottom)) !important;
        left: 0 !important; right: 0 !important; width: auto !important; max-width: none !important; height: auto !important; max-height: none !important;
        border-radius: 0 !important; z-index: 3900 !important; }
    html.nx-app-ui .nx-net-bar { bottom: calc(96px + var(--nx-bottom)) !important; }

    /* More sheet */
    .nx-sheet-wrap { position: fixed; inset: 0; z-index: 5600; background: rgba(0,0,0,0); transition: background .2s; display: flex; align-items: flex-end; }
    .nx-sheet-wrap.open { background: rgba(2, 10, 12, .55); }
    .nx-sheet { width: 100%; max-height: 86vh; overflow-y: auto; background: var(--card-bg); color: var(--text-primary); border-radius: 28px 28px 0 0;
        padding: 8px 16px calc(20px + var(--nx-bottom)); transform: translateY(100%); transition: transform .28s cubic-bezier(.2, .8, .2, 1); box-sizing: border-box; border-top: 1px solid var(--border-color); }
    .nx-sheet-wrap.open .nx-sheet { transform: none; }
    .nx-sheet-grip { width: 40px; height: 5px; border-radius: 3px; background: var(--border-color); margin: 4px auto 10px; }
    .nx-sheet-title { font: 800 11.5px Inter, system-ui, sans-serif; letter-spacing: 1.2px; text-transform: uppercase; color: var(--text-muted); margin: 12px 4px 10px; }
    .nx-sheet-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
    .nx-tool { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 14px 6px; border-radius: 20px; background: var(--pill-bg);
        color: var(--text-primary); text-decoration: none; font: 600 12.5px/1.25 Inter, system-ui, sans-serif; text-align: center; transition: transform .12s; }
    .nx-tool:active { transform: scale(.95); }
    .nx-tool.here { outline: 2px solid var(--mx-mint); }
    .nx-tool-ic { font-size: 24px; line-height: 1; }
    .nx-sheet-list { border-radius: 20px; overflow: hidden; background: var(--pill-bg); }
    .nx-row { display: flex; align-items: center; gap: 12px; padding: 14px 14px; min-height: 52px; box-sizing: border-box; color: var(--text-primary); text-decoration: none; font: 600 15px Inter, system-ui, sans-serif;
        border-bottom: 1px solid var(--border-color); }
    .nx-row:last-child { border-bottom: none; }
    .nx-row-ic { width: 24px; text-align: center; font-size: 18px; }
    .nx-row-go { margin-left: auto; color: var(--text-muted); font-size: 20px; }


    /* ---------- opening animation ---------- */
    .mx-intro { position: fixed; inset: 0; z-index: 2147483500; display: grid; place-items: center; background: radial-gradient(120% 60% at 50% 42%, #0f3a3a, #071417 62%);
        color: #eaf6f4; font-family: Inter, system-ui, sans-serif; transition: opacity .45s ease, transform .55s cubic-bezier(.2, .8, .2, 1); }
    .mx-intro.out { opacity: 0; transform: scale(1.08); pointer-events: none; }
    .mx-intro-c { position: relative; display: grid; justify-items: center; }
    .mx-intro-orb { width: 96px; height: 96px; border-radius: 50%; background: radial-gradient(circle at 34% 28%, #d4fff5, #4fe0c1 40%, #138a76 72%, #0a4b44);
        box-shadow: 0 0 70px rgba(79, 224, 193, .5); display: grid; place-items: center; animation: mxOrbIn .7s cubic-bezier(.3, 1.5, .4, 1) both; }
    .mx-intro-orb svg { width: 40px; height: 40px; fill: #052a23; animation: mxSpin 1.2s .2s cubic-bezier(.3, .9, .2, 1) both; }
    .mx-intro-ring { position: absolute; top: 0; left: 50%; width: 96px; height: 96px; margin-left: -48px; border-radius: 50%; border: 2px solid rgba(79, 224, 193, .7); animation: mxHalo 1.4s .25s ease-out both; }
    .mx-intro-ring.b { border-color: rgba(255, 181, 71, .6); animation-delay: .55s; }
    .mx-intro-name { margin-top: 22px; font: 800 34px/1 'Bricolage Grotesque', Inter, sans-serif; letter-spacing: -.01em; display: flex; }
    .mx-intro-name span { display: inline-block; animation: mxRise .5s cubic-bezier(.2, .8, .2, 1) both; }
    .mx-intro-tag { margin-top: 10px; font-size: 14px; color: #8fb3b0; animation: mxRise .5s .75s both; }
    .mx-intro-tag b { color: #ffb547; font-weight: 700; }
    @keyframes mxOrbIn { from { transform: scale(.2); opacity: 0; } to { transform: none; opacity: 1; } }
    @keyframes mxSpin { from { transform: rotate(-120deg) scale(.4); opacity: 0; } to { transform: none; opacity: 1; } }
    @keyframes mxHalo { from { transform: scale(.9); opacity: .9; } to { transform: scale(2.4); opacity: 0; } }

    /* ---------- little animations inside the app ---------- */
    html.nx-app-ui :is(.btn-primary, .btn-secondary, .btn-success, .dash-tile, .nx-tool, .nx-row, .mx-take) { position: relative; overflow: hidden; }
    .mx-ripple { position: absolute; border-radius: 50%; pointer-events: none; background: currentColor; opacity: .22; transform: scale(0); animation: mxRipple .55s ease-out forwards; }
    @keyframes mxRipple { to { transform: scale(1); opacity: 0; } }
    html.nx-app-ui input[type=checkbox]:checked { animation: mxPop .35s cubic-bezier(.3, 1.6, .4, 1); }
    @keyframes mxPop { 0% { transform: scale(.7); } 60% { transform: scale(1.2); } 100% { transform: scale(1); } }
    html.nx-app-ui .nxn-toast { animation: mxDrop .4s cubic-bezier(.2, .9, .3, 1.2) both !important; }
    @keyframes mxDrop { from { opacity: 0; transform: translateY(-18px) scale(.97); } to { opacity: 1; transform: none; } }
    html.nx-app-ui .nxn-bell.has svg { animation: mxBell 1s .8s ease-in-out 1; transform-origin: 50% 10%; }
    @keyframes mxBell { 0%, 100% { transform: none; } 20% { transform: rotate(16deg); } 40% { transform: rotate(-13deg); } 60% { transform: rotate(8deg); } 80% { transform: rotate(-4deg); } }
    html.nx-app-ui body.nx-leaving .ehr-workspace { transform: translateY(6px); transition: opacity .15s, transform .15s; }
    .nx-tab svg { transition: transform .2s cubic-bezier(.3, 1.5, .4, 1); }
    .nx-tab.active svg { transform: translateY(-2px); }
    html.nx-app-ui .nx-tab.active::after { animation: mxPop .35s both; }

    /* ---------- phone permissions setup ---------- */
    .mx-perm-wrap { position: fixed; inset: 0; z-index: 5700; display: flex; align-items: flex-end; background: rgba(2, 10, 12, 0); transition: background .25s; }
    .mx-perm-wrap.open { background: rgba(2, 10, 12, .6); }
    .mx-perm { width: 100%; max-height: 92vh; overflow-y: auto; box-sizing: border-box; padding: 10px 16px calc(18px + var(--nx-bottom)); border-radius: 28px 28px 0 0;
        background: var(--card-bg); color: var(--text-primary); border-top: 1px solid var(--border-color); transform: translateY(100%); transition: transform .32s cubic-bezier(.2, .8, .2, 1); }
    .mx-perm-wrap.open .mx-perm { transform: none; }
    .mx-perm h2 { margin: 10px 4px 4px; font: 800 24px/1.15 var(--mx-font); }
    .mx-perm > p { margin: 0 4px 14px; color: var(--text-muted); font-size: 14.5px; line-height: 1.45; }
    .mx-perm-row { display: grid; grid-template-columns: 44px minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 12px; border-radius: 20px; background: var(--pill-bg); margin-bottom: 10px; }
    .mx-perm-ic { width: 44px; height: 44px; border-radius: 14px; display: grid; place-items: center; font-size: 22px; background: var(--card-bg); }
    .mx-perm-row b { display: block; font-size: 15px; } .mx-perm-row small { display: block; color: var(--text-muted); font-size: 12.5px; line-height: 1.35; margin-top: 2px; }
    .mx-perm-btn { min-height: 40px; padding: 0 16px; border-radius: 999px; border: 1.5px solid var(--mx-mint); background: transparent; color: var(--mx-mint); font: 800 13.5px Inter, system-ui, sans-serif; white-space: nowrap; }
    .mx-perm-btn.ok { background: var(--mx-mint); color: #052a23; border-color: var(--mx-mint); animation: mxPop .35s; }
    .mx-perm-btn.no { border-color: var(--mx-coral); color: var(--mx-coral); }
    .mx-perm-note { font-size: 12.5px; color: var(--text-muted); margin: 6px 4px 12px; min-height: 1em; }
    .mx-perm-go { width: 100%; height: 52px; border-radius: 999px; border: 0; background: var(--mx-saffron); color: var(--mx-on-saffron); font: 800 16px Inter, system-ui, sans-serif; }



    /* ---------- Phone-first pages: no website box around everything, real section titles, room to breathe ---------- */
    html.nx-app-ui .ehr-workspace, html.nx-app-ui .nx-site .ehr-workspace { margin: 8px 14px 24px !important; gap: 26px !important; }
    html.nx-app-ui .ehr-card { background: transparent !important; border: 0 !important; border-radius: 0 !important; padding: 2px 2px 4px !important; }
    html.nx-app-ui .ehr-card + .ehr-card, html.nx-app-ui .ehr-sidebar .ehr-card { border-top: 1px solid var(--border-color) !important; padding-top: 22px !important; }
    html.nx-app-ui .card-header { margin-bottom: 14px !important; padding-bottom: 0 !important; border: 0 !important; }
    html.nx-app-ui .card-header h2, html.nx-app-ui .ehr-card > h2, html.nx-app-ui .ehr-card h2 { font: 800 23px/1.15 var(--mx-font) !important; letter-spacing: -.01em; margin: 0 0 4px !important; }
    html.nx-app-ui .ehr-card h3 { font: 700 18.5px/1.25 var(--mx-font) !important; margin: 22px 0 8px !important; }
    html.nx-app-ui .card-header .subtitle, html.nx-app-ui .ehr-card .subtitle { font-size: 14.5px !important; line-height: 1.45 !important; color: var(--text-muted) !important; }
    html.nx-app-ui p, html.nx-app-ui li { line-height: 1.55; }
    /* tiny capital labels -> readable section labels */
    html.nx-app-ui .section-title, html.nx-app-ui .field-label, html.nx-app-ui .chart-header h3, html.nx-app-ui .output-block h3.block-title,
    html.nx-app-ui .bb-field label, html.nx-app-ui .bb-field .choice-label, html.nx-app-ui .ec-cap, html.nx-app-ui .tb-progress {
        text-transform: none !important; letter-spacing: 0 !important; font: 700 15px/1.3 Inter, system-ui, sans-serif !important; color: var(--text-secondary) !important; }
    html.nx-app-ui .section-title { font: 800 19px/1.25 var(--mx-font) !important; color: var(--text-primary) !important; margin: 4px 0 14px !important; }
    html.nx-app-ui .bb-field + .bb-field, html.nx-app-ui .bb-grid + .bb-field { margin-top: 18px !important; }
    /* blocks inside pages become the cards (one level only) */
    html.nx-app-ui .output-block, html.nx-app-ui .chart-card, html.nx-app-ui .nxh-item, html.nx-app-ui .nxc-issue, html.nx-app-ui .ck-item, html.nx-app-ui .hist-item {
        border-radius: 20px !important; }
    html.nx-app-ui .output-block { padding: 18px 16px !important; background: var(--card-bg) !important; border: 1px solid var(--border-color) !important; border-left-width: 1px !important; }
    /* empty-state screens: centred, calm */
    html.nx-app-ui .empty-state { padding: 36px 8px !important; }
    /* 3D preview on Reports: a short preview, not a whole screen */
    html.nx-app-ui .nx-body-card .nxb-box:not(.full) { height: 300px !important; min-height: 0 !important; }
    /* Doctor card paper: edge to edge, readable tables */
    html.nx-app-ui .dc-paper { margin: 0 -8px !important; padding: 18px 14px !important; border-radius: 18px !important; }
    html.nx-app-ui .dc-paper table { font-size: 13.5px; }
    html.nx-app-ui .dc-paper td, html.nx-app-ui .dc-paper th { padding: 7px 6px !important; }
    /* side columns stack under the main content with clear spacing */
    html.nx-app-ui .ehr-sidebar { display: flex; flex-direction: column; gap: 22px; }
    /* headings written in capitals in the page text: show them as normal words */
    html.nx-app-ui .chart-header h3 { text-transform: lowercase !important; font: 800 19px/1.25 var(--mx-font) !important; color: var(--text-primary) !important; }
    html.nx-app-ui .chart-header h3::first-letter { text-transform: uppercase; }
    /* choice pills (Yes / No / Partially, Mild / Moderate / Severe): clear selected state */
    html.nx-app-ui .bb-radio { min-height: 44px; display: inline-flex !important; align-items: center; border-radius: 999px !important; }
    html.nx-app-ui .bb-radio input { position: absolute !important; opacity: 0 !important; width: 1px !important; height: 1px !important; pointer-events: none; }
    html.nx-app-ui .bb-radio:has(input:checked) { background: var(--mx-mint) !important; border-color: var(--mx-mint) !important; color: #052a23 !important; }
    html.nx-app-ui .bb-radio:has(input:checked) * { color: #052a23 !important; opacity: 1 !important; }
    /* small print at the end */
    html.nx-app-ui .ehr-disclaimer { font-size: 12.5px !important; margin-top: 18px !important; padding-top: 16px !important; }

    /* ---------- Breathing room fixes from phone screenshots ---------- */
    /* report summaries and AI pages: no small scrolling box inside the page */
    html.nx-app-ui .output-text { max-height: none !important; overflow: visible !important; padding-right: 0 !important; font-size: 15.5px !important; }
    /* medicine rows: name and instructions get the full width; the "Taken" time goes on its own line */
    html.nx-app-ui .dose-row { display: flex !important; flex-wrap: wrap !important; align-items: flex-start !important; gap: 6px 12px !important; padding: 14px 14px !important; }
    html.nx-app-ui .dose-row .dose-check { margin-top: 2px; flex: none; }
    html.nx-app-ui .dose-info { flex: 1 1 0 !important; min-width: 0 !important; }
    html.nx-app-ui .dose-time { flex: 1 0 100% !important; order: 3; padding-left: 38px; white-space: normal !important; font-size: 13px !important; }
    html.nx-app-ui .dose-name { font-size: 16px; line-height: 1.35; }
    html.nx-app-ui .dose-instr, html.nx-app-ui .dose-purpose { font-size: 14px; line-height: 1.45; margin-top: 3px; }
    html.nx-app-ui .dose-tools { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    html.nx-app-ui .slot-title { text-transform: none !important; letter-spacing: 0 !important; font-size: 18px !important; font-weight: 800 !important; color: var(--text-primary) !important; }
    /* test result cards: title, trend and "Where it says this" wrap instead of running off the screen */
    html.nx-app-ui .lt-head { display: flex !important; flex-wrap: wrap !important; align-items: center !important; gap: 8px 10px !important; }
    html.nx-app-ui .lt-head b { font-size: 18px; }
    html.nx-app-ui .lt-trend { white-space: nowrap; }
    html.nx-app-ui .lt-head .nxc-src-btn { flex-basis: 100%; justify-content: center; margin: 2px 0 0 !important; }
    html.nx-app-ui .lt-grid { display: flex !important; flex-direction: column; gap: 14px !important; }
    /* Exercise coach: LIVE badge and the camera buttons never overlap */
    html.nx-app-ui .stage-tools { top: 58px !important; left: 12px !important; right: auto !important; flex-wrap: wrap; }
    /* tables turned into cards on the phone (see tableCards below) */
    html.nx-app-ui table.mx-cards, html.nx-app-ui table.mx-cards tbody, html.nx-app-ui table.mx-cards tr, html.nx-app-ui table.mx-cards td { display: block !important; width: auto !important; }
    html.nx-app-ui table.mx-cards { border: 0 !important; background: none !important; margin: 10px 0 !important; }
    html.nx-app-ui table.mx-cards thead, html.nx-app-ui table.mx-cards tr.mx-head { display: none !important; }
    html.nx-app-ui table.mx-cards tr { border: 1px solid var(--border-color) !important; border-radius: 18px; padding: 12px 14px !important; margin: 0 0 10px !important; background: var(--card-bg) !important; }
    html.nx-app-ui table.mx-cards td { border: 0 !important; padding: 5px 0 !important; background: none !important; font-size: 15px; line-height: 1.45; word-break: normal; overflow-wrap: anywhere; }
    html.nx-app-ui table.mx-cards td[data-label]::before { content: attr(data-label); display: block; font: 700 12.5px/1.3 Inter, system-ui, sans-serif; color: var(--text-muted); margin-bottom: 1px; }
    html.nx-app-ui table.mx-cards td:first-child { font: 800 17px/1.3 var(--mx-font); padding-bottom: 6px !important; }
    html.nx-app-ui table.mx-cards td:first-child::before { display: none; }
    html.nx-app-ui table.mx-cards td:empty { display: none !important; }
    /* doctor card keeps real tables (it is printed): they slide sideways instead of squeezing */
    html.nx-app-ui .dc-paper table { display: block !important; overflow-x: auto; max-width: 100%; -webkit-overflow-scrolling: touch; }
    html.nx-app-ui .dc-paper td, html.nx-app-ui .dc-paper th { white-space: normal; min-width: 72px; }
    /* keyboard open: hide the bottom bar so typing has room */
    html.nx-kb .nx-tabbar, html.nx-kb .nx-net-bar { display: none !important; }
    html.nx-app-ui.nx-kb .chat-panel { bottom: 0 !important; }
    html.nx-app-ui.nx-kb.nx-app-ui #nxa-dock { bottom: 8px !important; }
    /* ---------- Home: greeting, alert chips, "Your day" ---------- */
    html.nx-app-ui .dash-hero { display: none !important; }
    html.nx-app-ui .ehr-card:has(> #dashAlerts) { background: transparent !important; border: 0 !important; padding: 4px 0 0 !important; }
    .mx-greet { margin: 4px 4px 14px; }
    .mx-greet-k { font-size: 13px; color: var(--text-muted); letter-spacing: .02em; }
    .mx-greet-h { font: 800 34px/1.02 var(--mx-font); letter-spacing: -.02em; margin-top: 6px; }
    .mx-greet-h span { color: var(--mx-mint); }
    .mx-chips { display: flex; gap: 8px; margin: 0 0 16px; }
    .mx-chip { flex: 1; min-width: 0; padding: 10px 12px; border-radius: 16px; text-decoration: none; font-size: 13px; font-weight: 700; line-height: 1.3; min-height: 44px; box-sizing: border-box; }
    .mx-chip small { display: block; font-weight: 500; opacity: .85; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .mx-chip.red { background: color-mix(in srgb, var(--mx-coral) 13%, transparent); border: 1px solid color-mix(in srgb, var(--mx-coral) 50%, transparent); color: var(--mx-coral) !important; }
    .mx-chip.amber { background: color-mix(in srgb, var(--mx-saffron) 13%, transparent); border: 1px solid color-mix(in srgb, var(--mx-saffron) 55%, transparent); color: var(--mx-saffron-ink) !important; }
    .mx-chip.ok { background: color-mix(in srgb, var(--mx-mint) 12%, transparent); border: 1px solid color-mix(in srgb, var(--mx-mint) 45%, transparent); color: var(--mx-mint) !important; }
    .mx-day-h { display: flex; justify-content: space-between; align-items: baseline; margin: 2px 4px 10px; }
    .mx-day-h b { font: 700 19px var(--mx-font); } .mx-day-h a { font-size: 13px; color: var(--mx-mint); text-decoration: none; min-height: 44px; display: inline-flex; align-items: center; }
    .mx-day { display: flex; gap: 10px; overflow-x: auto; scrollbar-width: none; margin: -6px -12px 16px; padding: 0 12px 2px; scroll-snap-type: x mandatory; }
    .mx-day::-webkit-scrollbar { display: none; }
    .mx-moment { flex: none; width: 104px; scroll-snap-align: start; padding: 12px; border-radius: 18px; background: var(--card-bg); border: 1px solid var(--border-color); text-decoration: none; color: var(--text-primary) !important; }
    .mx-moment i { font-style: normal; font-size: 12px; color: var(--text-muted); } .mx-moment b { display: block; font-size: 14px; margin-top: 4px; }
    .mx-moment small { display: block; font-size: 12px; margin-top: 4px; color: var(--text-muted); }
    .mx-moment.done small { color: var(--mx-mint); } .mx-moment.missed small { color: var(--mx-coral); }
    .mx-moment.next { border-color: var(--mx-saffron); background: color-mix(in srgb, var(--mx-saffron) 9%, var(--card-bg)); } .mx-moment.next small, .mx-moment.next i { color: var(--mx-saffron-ink); }

    /* ---------- Medicines: a timeline for the day ---------- */
    html.nx-app-ui .progress-bar-fill { background: linear-gradient(90deg, var(--mx-mint), var(--mx-saffron)) !important; border-radius: 6px; }
    html.nx-app-ui #slotList { position: relative; }
    html.nx-app-ui .slot-block { position: relative; margin: 14px 0 0 !important; padding: 0 0 4px 60px; }
    html.nx-app-ui .slot-block::after { content: ''; position: absolute; left: 23px; top: 50px; bottom: -14px; width: 2px; background: var(--border-color); }
    html.nx-app-ui .slot-block.st-done::after { background: var(--mx-mint); }
    html.nx-app-ui .slot-block:last-of-type::after { display: none; }
    html.nx-app-ui .slot-block::before { content: attr(data-time); position: absolute; left: 0; top: 0; width: 48px; height: 48px; border-radius: 50%; box-sizing: border-box;
        display: grid; place-items: center; font: 800 11.5px Inter, system-ui, sans-serif; background: var(--card-bg); border: 2px solid var(--border-color); color: var(--text-muted); z-index: 1; }
    html.nx-app-ui .slot-block.st-done::before { content: '✓'; font-size: 20px; background: var(--mx-mint); border-color: var(--mx-mint); color: #052a23; animation: mxPop .45s cubic-bezier(.3, 1.6, .4, 1) both; }
    html.nx-app-ui .slot-block.st-missed::before { content: '!'; font-size: 20px; border-color: var(--mx-saffron); color: var(--mx-saffron-ink); background: color-mix(in srgb, var(--mx-saffron) 14%, var(--card-bg)); }
    html.nx-app-ui .slot-block.st-next::before { border-color: var(--mx-saffron); color: var(--mx-saffron-ink); animation: mxGlow 2s ease-in-out infinite; }
    @keyframes mxGlow { 0%, 100% { box-shadow: 0 0 0 0 rgba(255, 181, 71, .5); } 50% { box-shadow: 0 0 0 9px rgba(255, 181, 71, 0); } }
    html.nx-app-ui .slot-title { min-height: 48px; display: flex; align-items: center; justify-content: space-between; margin: 0 0 6px !important; font-family: var(--mx-font); }
    html.nx-app-ui .slot-block.st-next .slot-title > span:first-child::after { content: ' · NEXT'; color: var(--mx-saffron-ink); font: 800 11px Inter, sans-serif; letter-spacing: .1em; }
    html.nx-app-ui .slot-block.st-done .slot-count { color: var(--mx-mint); }
    html.nx-app-ui .slot-block.st-missed .slot-count { color: var(--mx-saffron-ink); }
    html.nx-app-ui .dose-row { border-radius: 18px !important; border: 1px solid var(--border-color) !important; border-left-width: 1px !important; background: var(--card-bg) !important; margin-bottom: 8px; }
    html.nx-app-ui .slot-block.st-next .dose-row { border-color: color-mix(in srgb, var(--mx-saffron) 60%, transparent) !important; }
    html.nx-app-ui .dose-row.taken { background: color-mix(in srgb, var(--mx-mint) 8%, var(--card-bg)) !important; }
    html.nx-app-ui .slot-take { display: flex; align-items: center; justify-content: center; width: 100%; min-height: 48px; margin: 2px 0 6px; border-radius: 999px;
        border: 1.5px solid var(--mx-mint); background: transparent; color: var(--mx-mint); font: 800 14.5px Inter, system-ui, sans-serif; cursor: pointer; }
    html.nx-app-ui .slot-take.next { background: var(--mx-saffron); border-color: var(--mx-saffron); color: var(--mx-on-saffron); min-height: 52px; font-size: 15.5px; }
    html.nx-app-ui .slot-block.st-missed .slot-take { border-color: var(--mx-saffron); color: var(--mx-saffron-ink); }

    /* ---------- Emma: full screen with a big breathing orb ---------- */
    html.nx-app-ui.nx-app-ui #nxa-dock:not(.collapsed) { inset: 0 !important; width: auto !important; max-height: none !important; height: 100% !important; box-sizing: border-box !important; overflow: hidden !important; border-radius: 0 !important; border: 0 !important;
        padding: var(--nx-top) 0 calc(10px + var(--nx-bottom)) !important; box-shadow: none !important; z-index: 2147483200 !important;
        background: radial-gradient(120% 55% at 50% 22%, color-mix(in srgb, var(--mx-mint) 20%, var(--bg-workspace)), var(--bg-workspace) 62%) !important; animation: mxRise .35s cubic-bezier(.2, .8, .2, 1); }
    html.nx-app-ui #nxa-dock:not(.collapsed) .nxa-handle { top: calc(14px + var(--nx-top)); left: 16px; transform: none; min-width: 44px; height: 44px; border-radius: 50%; padding: 0; box-shadow: none; background: var(--card-bg); border-color: var(--border-color); }
    html.nx-app-ui #nxa-dock:not(.collapsed) .nxa-head { flex-direction: column; justify-content: center; gap: 0; padding: 74px 16px 6px; border: 0; text-align: center; position: relative; }
    html.nx-app-ui #nxa-dock:not(.collapsed) .nxa-close { position: absolute; top: 14px; right: 16px; width: 44px; height: 44px; background: var(--card-bg); border: 1px solid var(--border-color); }
    html.nx-app-ui #nxa-dock:not(.collapsed) .nxa-orb { width: min(150px, 34vw); height: min(150px, 34vw); margin-bottom: 18px; border-radius: 50% !important;
        background: radial-gradient(circle at 34% 28%, #d4fff5, #4fe0c1 38%, #138a76 70%, #0a4b44) !important; box-shadow: 0 0 80px rgba(79, 224, 193, .45), inset -16px -24px 50px rgba(4, 40, 36, .55) !important;
        animation: mxOrbBreathe 3.2s ease-in-out infinite !important; }
    html.nx-app-ui #nxa-dock:not(.collapsed) .nxa-orb::after { display: none; }
    html.nx-app-ui #nxa-dock:not(.collapsed) .nxa-orb::before { content: ''; position: absolute; inset: -14px; border-radius: 50%; border: 2px solid rgba(79, 224, 193, .45); animation: mxHalo 2.4s ease-out infinite; }
    html.nx-app-ui #nxa-dock:not(.collapsed)[data-mode="listening"] .nxa-orb { animation: mxOrbBreathe 1s ease-in-out infinite !important; }
    html.nx-app-ui #nxa-dock:not(.collapsed)[data-mode="listening"] .nxa-orb::before { border-color: rgba(255, 181, 71, .7); animation-duration: 1.1s; }
    html.nx-app-ui #nxa-dock:not(.collapsed)[data-mode="thinking"] .nxa-orb, html.nx-app-ui #nxa-dock:not(.collapsed)[data-mode="working"] .nxa-orb { animation: mxOrbThink 1.4s ease-in-out infinite !important; }
    html.nx-app-ui #nxa-dock:not(.collapsed)[data-mode="speaking"] .nxa-orb { animation: mxOrbBreathe .6s ease-in-out infinite !important; }
    @keyframes mxOrbBreathe { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.06); } }
    @keyframes mxOrbThink { 0%, 100% { transform: scale(.96) rotate(0); filter: hue-rotate(0); } 50% { transform: scale(1.03) rotate(8deg); filter: hue-rotate(25deg); } }
    html.nx-app-ui #nxa-dock:not(.collapsed) .nxa-title { font: 800 20px var(--mx-font); }
    html.nx-app-ui #nxa-dock:not(.collapsed) .nxa-status { margin-top: 4px; font: 800 11.5px Inter, sans-serif; letter-spacing: .14em; text-transform: uppercase; color: var(--mx-mint); }
    html.nx-app-ui #nxa-dock:not(.collapsed) .nxa-log { padding: 10px 16px; gap: 10px; }
    html.nx-app-ui #nxa-dock:not(.collapsed) .nxa-msg { font-size: 15.5px; padding: 11px 14px; border-radius: 20px; max-width: 86%; }
    html.nx-app-ui #nxa-dock .nxa-msg.me { background: var(--pill-bg) !important; color: var(--text-primary) !important; border-bottom-right-radius: 6px; }
    html.nx-app-ui #nxa-dock .nxa-msg.ai { background: color-mix(in srgb, var(--mx-mint) 12%, transparent) !important; border: 1px solid color-mix(in srgb, var(--mx-mint) 35%, transparent); border-bottom-left-radius: 6px; }
    html.nx-app-ui #nxa-dock:not(.collapsed) .nxa-chips { padding: 4px 16px 8px; gap: 8px; }
    html.nx-app-ui #nxa-dock .nxa-chip { min-height: 36px; padding: 0 14px; border-radius: 18px; background: var(--card-bg); }
    html.nx-app-ui #nxa-dock:not(.collapsed) .nxa-opts { padding: 0 16px 8px; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; flex-shrink: 0; }
    html.nx-app-ui #nxa-dock:not(.collapsed) .nxa-opts::-webkit-scrollbar { display: none; }
    html.nx-app-ui #nxa-dock:not(.collapsed) .nxa-opts > * { flex-shrink: 0; white-space: nowrap; }
    html.nx-app-ui #nxa-dock:not(.collapsed) .nxa-head, html.nx-app-ui #nxa-dock:not(.collapsed) .nxa-bar, html.nx-app-ui #nxa-dock:not(.collapsed) .nxa-chips { flex-shrink: 0; }
    html.nx-app-ui #nxa-dock:not(.collapsed) .nxa-log { min-height: 0; }
    @media (max-height: 700px) { html.nx-app-ui #nxa-dock:not(.collapsed) .nxa-orb { width: 96px; height: 96px; margin-bottom: 10px; } html.nx-app-ui #nxa-dock:not(.collapsed) .nxa-head { padding-top: 60px; } }
    html.nx-app-ui #nxa-dock:not(.collapsed) .nxa-bar { border: 0; padding: 6px 16px; gap: 10px; }
    html.nx-app-ui #nxa-dock:not(.collapsed) .nxa-input { min-height: 54px; border-radius: 28px !important; padding: 0 18px; background: var(--card-bg); }
    html.nx-app-ui #nxa-dock:not(.collapsed) .nxa-mic { width: 62px; height: 62px; background: radial-gradient(circle at 35% 30%, #ffe2b3, #ffb547 50%, #c77700) !important; color: #2a1800 !important; box-shadow: 0 10px 30px rgba(255, 181, 71, .4); }
    html.nx-app-ui #nxa-dock:not(.collapsed) .nxa-mic svg { width: 24px; height: 24px; }

    /* ---------- Emergency: hold to call 108 ---------- */
    .mx-sos { position: fixed; inset: 0; z-index: 2147483300; overflow-y: auto; box-sizing: border-box; padding: calc(12px + var(--nx-top)) 16px calc(20px + var(--nx-bottom));
        background: radial-gradient(120% 55% at 50% 34%, #3a0f12, #12080a 55%, #071417); color: #fff2f0; font-family: Inter, system-ui, sans-serif; animation: mxRise .3s cubic-bezier(.2, .8, .2, 1); }
    .mx-sos-top { display: flex; align-items: center; gap: 10px; }
    .mx-sos-x { width: 44px; height: 44px; border-radius: 50%; border: 1px solid #4a1f24; background: #1e0d10; color: #fff2f0; display: grid; place-items: center; cursor: pointer; }
    .mx-sos-x svg { width: 22px; height: 22px; }
    .mx-sos h2 { margin: 0; font: 800 24px var(--mx-font); }
    .mx-sos-tip { text-align: center; margin: 14px 18px 0; color: #ffb3ac; font-size: 14.5px; line-height: 1.45; }
    .mx-sos-stage { position: relative; height: 290px; display: grid; place-items: center; }
    .mx-sos-stage i { position: absolute; width: 196px; height: 196px; border-radius: 50%; background: rgba(255, 93, 93, .3); animation: mxSosPulse 2s ease-out infinite; }
    .mx-sos-stage i + i { animation-delay: 1s; }
    @keyframes mxSosPulse { from { transform: scale(.85); opacity: .7; } to { transform: scale(1.5); opacity: 0; } }
    .mx-sos-btn { position: relative; width: 196px; height: 196px; border-radius: 50%; border: 0; padding: 0; color: #fff; cursor: pointer; touch-action: none; user-select: none; -webkit-user-select: none;
        background: radial-gradient(circle at 35% 30%, #ff9a8f, #ff5d5d 45%, #c1272d); box-shadow: 0 20px 60px rgba(255, 93, 93, .55); transition: transform .15s; }
    .mx-sos-btn.holding { transform: scale(.95); }
    .mx-sos-btn svg { position: absolute; inset: 0; width: 100%; height: 100%; transform: rotate(-90deg); pointer-events: none; }
    .mx-sos-btn circle { stroke: #fff; stroke-width: 6; fill: none; stroke-linecap: round; stroke-dasharray: 584; stroke-dashoffset: 584; opacity: 0; }
    .mx-sos-btn.holding circle { stroke-dashoffset: 0; opacity: 1; transition: stroke-dashoffset 2s linear; }
    .mx-sos-btn b { display: block; font: 800 46px/1 var(--mx-font); } .mx-sos-btn small { display: block; margin-top: 6px; font: 800 12.5px Inter, sans-serif; letter-spacing: .12em; }
    .mx-sos-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .mx-sos-row a, .mx-sos-row button { min-height: 56px; border-radius: 20px; background: #1e0d10; border: 1px solid #4a1f24; color: #fff2f0; text-decoration: none; display: flex; align-items: center; justify-content: center; gap: 8px;
        font: 700 14.5px Inter, sans-serif; padding: 0 10px; cursor: pointer; text-align: center; }
    .mx-sos-row .wide { grid-column: 1 / -1; min-height: 48px; color: #ffb3ac; font-weight: 600; }
    .mx-sos-card { margin-top: 14px; border-radius: 24px; padding: 16px; background: #fff2f0; color: #2a0b0d; text-decoration: none; display: block; }
    .mx-sos-card-k { display: flex; justify-content: space-between; align-items: center; font-size: 11px; font-weight: 800; letter-spacing: .12em; color: #c1272d; }
    .mx-sos-card-n { margin-top: 4px; font: 800 20px var(--mx-font); }
    .mx-sos-tags { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 10px; }
    .mx-sos-tags span { padding: 6px 10px; border-radius: 12px; background: #ffd9d4; font-size: 12.5px; font-weight: 700; } .mx-sos-tags span.y { background: #ffe7c2; }
    .mx-sos-msg { text-align: center; color: #ffb3ac; font-size: 13px; min-height: 1.2em; margin: 8px 0 0; }
    @media (prefers-reduced-motion: reduce) {
        .mx-intro { display: none !important; }
        .mx-ripple, html.nx-app-ui input[type=checkbox]:checked, html.nx-app-ui .nxn-toast, html.nx-app-ui .nxn-bell.has svg, .mx-perm-btn.ok,
        .mx-sos-stage i, .mx-sos, html.nx-app-ui .slot-block::before, html.nx-app-ui #nxa-dock .nxa-orb, html.nx-app-ui #nxa-dock .nxa-orb::before, html.nx-app-ui #nxa-dock { animation: none !important; }
    }
    @media (prefers-reduced-motion: reduce) {
        html.nx-app-ui body.nx-app-ready .ehr-workspace > *, html.nx-app-ui body.nx-app-ready .mx-rise, .nx-tab-emma, .nx-ab-sos i, .mx-ecg path, .nx-load::after { animation: none !important; }
        .mx-ring .fg, .nx-sheet { transition: none; }
    }
    `;
    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
    // The Flutter app's Emma window: only this look, none of the app bar, tabs or sheets
    if (window.NX_EMMA_ONLY) return;


    // ---------- Opening animation (once each time the app is opened) ----------
    (function intro() {
        let seen = false;
        try { seen = !!window.NX_EMBED || !!sessionStorage.getItem('nxIntro'); sessionStorage.setItem('nxIntro', '1'); } catch (e) { seen = true; }
        if (seen || page === 'signin' || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
        const el = document.createElement('div');
        el.className = 'mx-intro';
        el.setAttribute('aria-hidden', 'true');
        el.innerHTML = `<div class="mx-intro-c"><span class="mx-intro-ring"></span><span class="mx-intro-ring b"></span>
            <div class="mx-intro-orb"><svg viewBox="0 0 24 24"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/></svg></div>
            <div class="mx-intro-name">${'Neutrix'.split('').map((c, i) => `<span style="animation-delay:${.3 + i * .05}s">${c}</span>`).join('')}</div>
            <div class="mx-intro-tag">${lang() === 'Malayalam' ? 'നിങ്ങളുടെ വീണ്ടെടുപ്പ്, <b>എല്ലാ ദിവസവും</b>' : 'Your recovery, <b>every day</b>'}</div></div>`;
        document.documentElement.appendChild(el);
        setTimeout(() => { el.classList.add('out'); setTimeout(() => { el.remove(); document.dispatchEvent(new Event('nx:introdone')); }, 560); }, 1500);
        window.NxAppUI.introPlaying = true;
        document.addEventListener('nx:introdone', () => { window.NxAppUI.introPlaying = false; }, { once: true });
    })();
    if (document.body) build(); else document.addEventListener('DOMContentLoaded', build);
    document.addEventListener('neutrix:langchange', () => setTimeout(paint, 0));
})();
