// =====================================================
// nx-kids.js: under-18 accounts (loaded on app pages by common.js).
//  • Age comes from the account owner's own patient profile (date of birth). Under 18 → kids' design (kids.css) and
//    a friendly ribbon; "Ask a parent to link" until a parent is linked (Parental controls page).
//  • When a parent is linked and "Whole Neutrix" is off, only the kids' pages open; the rest shows "Your parent turned
//    this off". Each feature switch (Emma, Ask Doctor, uploads, food checker, refills, sharing, 3D) is respected.
//  • With "Monitoring" on, the app tells the parent (through the server) today's doses, latest reading, symptoms
//    and the page in use, at most every 10 minutes.
// Saved: neutrixAgeGroup 'kid' | 'adult' (synced), nxKidStatus (this device: the parent's choices, refreshed often).
// =====================================================
(function () {
    if (window.NxKids) return;
    const raw = Storage.prototype.getItem, rawSet = Storage.prototype.setItem;
    const get = k => { try { return raw.call(localStorage, k); } catch (e) { return null; } };
    const set = (k, v) => { try { rawSet.call(localStorage, k, v); } catch (e) {} };
    const ml = () => window.neutrixLang === 'Malayalam';
    const L = (en, m) => (ml() && m ? m : en);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const page = (location.pathname.split('/').pop() || 'index.html');

    // ---------- age (account owner's own profile only) ----------
    function ownerAge() {
        try {
            const issues = JSON.parse(get('neutrixIssues') || '[]');
            const open = issues.find(i => i.id === get('neutrixActiveIssue'));
            const person = open ? (open.person || 'me') : (get('neutrixActivePerson') || 'me');
            if (person !== 'me') return undefined;          // looking at someone else's profile: keep the saved answer
            const p = JSON.parse(localStorage.getItem('neutrix_hospital_profile') || '{}') || {};
            if (!p.dob) return null;
            const d = new Date(p.dob), n = new Date();
            if (isNaN(d)) return null;
            let a = n.getFullYear() - d.getFullYear();
            if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--;
            return a;
        } catch (e) { return null; }
    }
    function refreshAge() {
        const a = ownerAge();
        if (a === undefined) return;
        const g = a != null && a < 18 && a >= 0 ? 'kid' : 'adult';
        if (get('neutrixAgeGroup') !== g) set('neutrixAgeGroup', g);
    }
    refreshAge();
    const status = () => { try { return JSON.parse(get('nxKidStatus') || 'null'); } catch (e) { return null; } };
    // a linked child stays a child until the parent removes the link (changing the birth date doesn't escape it)
    const isKid = () => get('neutrixAgeGroup') === 'kid' || !!(status() && status().linked);

    // ---------- talk to the server ----------
    async function api(body) {
        if (!window.NeutrixCloud) throw new Error(L('Please sign in first.', 'ആദ്യം സൈൻ ഇൻ ചെയ്യുക.'));
        const { auth } = await NeutrixCloud.init();
        const u = auth.currentUser || (await NeutrixCloud.currentUser());
        if (!u) throw new Error(L('Please sign in first.', 'ആദ്യം സൈൻ ഇൻ ചെയ്യുക.'));
        let name = '';
        try { name = String((JSON.parse(localStorage.getItem('neutrix_hospital_profile') || '{}').patientName) || u.displayName || '').trim().slice(0, 60); } catch (e) {}
        const r = await fetch((window.API_BASE || '') + '/api/parental', { method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await u.getIdToken() }, body: JSON.stringify({ name, ...body }) });
        const j = await r.json();
        if (!j.ok) throw new Error(j.message || L('Could not load.', 'ലോഡ് ചെയ്യാനായില്ല.'));
        return j;
    }
    async function pull(force) {
        if (!isKid()) return status();
        const last = +(get('nxKidStatusAt') || 0);
        if (!force && Date.now() - last < 5 * 60000) return status();
        try {
            const s = await api({ action: 'status' });
            set('nxKidStatus', JSON.stringify({ linked: s.linked, parentName: s.parentName || '', controls: s.controls || null }));
            set('nxKidStatusAt', String(Date.now()));
            apply();
        } catch (e) {}
        return status();
    }

    // ---------- which page needs which switch ----------
    const KID_PAGES = new Set(['index.html', 'schedule.html', 'medplan.html', 'checkups.html', 'quest.html', 'tracking.html', 'emergency-card.html', 'distress.html',
        'injury.html', 'issues.html', 'profile.html', 'settings.html', 'parent.html', 'signin.html', 'care.html', 'exercise.html', 'report.html', 'careflow.html', 'privacy.html', 'privacy-policy.html', 'home.html', 'demo.html']);
    const FEATURE_OF = { 'briefing.html': 'doctor', 'summary.html': 'upload', 'foodcheck.html': 'food', 'refills.html': 'refills', 'trusted.html': 'sharing', 'family.html': 'sharing',
        'caregiver.html': 'sharing', 'body3d.html': 'body3d', 'doctor-card.html': 'doctor', 'improvements.html': 'upload', 'progress.html': 'doctor' };
    function allowed(file) {
        const s = status();
        if (!isKid() || !s || !s.linked || !s.controls || s.controls.full) return true;
        if (KID_PAGES.has(file)) return true;
        const f = FEATURE_OF[file];
        return !!(f && s.controls.features && s.controls.features[f]);
    }

    // ---------- look ----------
    function apply() {
        const h = document.documentElement;
        const kid = isKid();
        h.classList.toggle('nx-kid', kid);
        if (kid && !document.getElementById('nxKidsCss')) { const l = document.createElement('link'); l.id = 'nxKidsCss'; l.rel = 'stylesheet'; l.href = 'kids.css?v=20261211b'; document.head.appendChild(l); }
        const s = status();
        const limited = kid && s && s.linked && s.controls && !s.controls.full;
        h.classList.toggle('nxk-no-emma', !!(limited && s.controls.features && !s.controls.features.emma));
        if (!kid) { document.querySelectorAll('.nxk-ribbon,.nxk-block').forEach(e => e.remove()); return; }
        // hide menu links to pages the parent turned off
        document.querySelectorAll('a.nx-side-item, a.nx-tool, a.nx-more-item, a.dash-tile').forEach(a => {
            const f = (a.getAttribute('href') || '').split(/[?#]/)[0];
            if (f && /\.html$/.test(f)) a.classList.toggle('nx-kid-hide', !allowed(f));
        });
        // this page
        if (!allowed(page)) {
            if (!document.querySelector('.nxk-block')) {
                const b = document.createElement('div');
                b.className = 'nxk-block';
                b.innerHTML = `<div class="box" role="alertdialog" aria-modal="true"><div class="big">🔒</div><h2>${esc(L('Your parent turned this off', 'ഇത് നിങ്ങളുടെ രക്ഷിതാവ് ഓഫാക്കി'))}</h2>
                    <p>${esc(L(`${s.parentName || 'Your parent'} chose what you can use in Neutrix. Ask them if you need this.`, `${s.parentName || 'രക്ഷിതാവ്'} ആണ് തീരുമാനിച്ചത്. ആവശ്യമെങ്കിൽ അവരോട് ചോദിക്കുക.`))}</p>
                    <a href="index.html">🏠 ${esc(L('Back to my home', 'ഹോമിലേക്ക്'))}</a></div>`;
                document.body.appendChild(b);
            }
        } else document.querySelectorAll('.nxk-block').forEach(e => e.remove());
        // the ribbon (dashboard and the parent page don't need the "link" nudge twice)
        const hero = document.querySelector('.nx-hero');
        if (hero && !document.querySelector('.nxk-ribbon') && page !== 'parent.html') {
            const r = document.createElement('div');
            r.className = 'nxk-ribbon';
            r.innerHTML = s && s.linked
                ? `<span class="m">🦊</span><span class="sp">${esc(L(`Hi! Neutrix is in kids mode. ${s.parentName || 'Your parent'} helps look after your health.`, `ഹായ്! കിഡ്സ് മോഡ്. ${s.parentName || 'രക്ഷിതാവ്'} കൂടെയുണ്ട്.`))}</span><a href="quest.html">🎮 ${esc(L('Medicine Quest', 'മരുന്ന് ക്വസ്റ്റ്'))}</a>`
                : `<span class="m">🦊</span><span class="sp">${esc(L('Hi! You\'re under 18, so a parent should link to your account to keep you safe.', 'ഹായ്! 18 വയസ്സിൽ താഴെയായതിനാൽ ഒരു രക്ഷിതാവിനെ ബന്ധിപ്പിക്കുക.'))}</span><a href="parent.html">👨‍👩‍👧 ${esc(L('Link a parent', 'രക്ഷിതാവിനെ ബന്ധിപ്പിക്കുക'))}</a>`;
            hero.insertAdjacentElement('afterend', r);
        }
    }

    // ---------- monitoring ----------
    async function ping() {
        const s = status();
        if (!isKid() || !s || !s.linked || !s.controls || !s.controls.monitor) return;
        const last = +(get('nxKidPingAt') || 0);
        if (Date.now() - last < 10 * 60000) return;
        set('nxKidPingAt', String(Date.now()));
        const a = { page: page.replace('.html', '') };
        try {
            const sch = window.storeGet && storeGet('neutrixSchedule');
            if (sch && window.dosesForDay && window.dayKey) {
                const k = dayKey(new Date()), doses = dosesForDay(sch, k), ticks = (sch.ticks && sch.ticks[k]) || {};
                a.doses = { due: doses.length, taken: doses.filter(d => ticks[d.id]).length };
            }
            const tr = (window.storeGet && storeGet('neutrixTracker')) || [];
            const r = tr[tr.length - 1];
            if (r) a.reading = { bp: r.bp || '', sugar: r.sugar || '', pulse: r.pulse || '', spo2: r.spo2 || '', temp: r.temp || '', weight: r.weight || '', at: r.at };
            const sy = ((window.storeGet && storeGet('neutrixSymptoms')) || []).filter(x => Date.now() - new Date(x.at).getTime() < 2 * 86400000);
            a.symptoms = [...new Set(sy.flatMap(x => x.symptoms))].slice(0, 6);
            a.issue = (window.neutrixActiveIssue || {}).title || '';
            a.streak = window.NxQuest ? NxQuest.streak() : 0;
        } catch (e) {}
        try { await api({ action: 'ping', activity: a }); } catch (e) {}
    }

    function start() {
        apply();
        pull(false).then(() => { apply(); ping(); });
        setTimeout(apply, 1200);       // menus drawn later
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
    document.addEventListener('neutrix:langchange', () => { document.querySelectorAll('.nxk-ribbon').forEach(e => e.remove()); apply(); });
    addEventListener('storage', e => { if (e.key === 'neutrixAgeGroup') apply(); });
    window.NxKids = { isKid, status, pull, api, apply, allowed, refreshAge, ownerAge };
})();
