// =====================================================
// Distress button: shares the person's LIVE location with their trusted person (emergency contact) and,
// if they choose, with the family who can see their medicines. Our own locator and map (distress.html):
// no Google Maps or other apps needed to see it. The person can view the map and stop any time.
//
// - Firestore distress/{id} (a long random id = the secret in the link): name, where they are now, a short trail.
//   Anyone with the link can see it (the trusted person may not have an account). Only the owner can write.
// - The phone sends a new point when they move (or every minute), while the app/website is open.
// - Stops by itself after 4 hours. Stopping clears the trail and keeps only the last point.
// =====================================================
(function () {
    'use strict';
    if (window.NxDistress) return;
    // pages inside the Flutter app: the app has its own native Distress button
    if (window.NX_EMBED) { window.NxDistress = { open() {}, state: () => null }; return; }

    const KEY = 'nxDistress';
    const HOURS = 4;
    const ML = () => window.neutrixLang === 'Malayalam';
    const L = (en, ml) => (ML() ? ml : en);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
    const save = s => { try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch (e) {} };
    const profile = () => { try { return JSON.parse(localStorage.getItem('neutrix_hospital_profile') || '{}') || {}; } catch (e) { return {}; } };
    const base = () => window.NX_PUBLIC_BASE || location.origin + location.pathname.replace(/[^/]*$/, '');
    const link = id => base() + 'distress.html?id=' + id;
    const newId = () => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789', b = new Uint32Array(24); crypto.getRandomValues(b); return Array.from(b, x => a[x % a.length]).join(''); };
    const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };

    function contact() {
        const p = profile();
        const phone = String(p.trustedPhone || '').trim() || (p.caregiverPhone && p.caregiverPhone !== 'Not provided' ? String(p.caregiverPhone) : '');
        const name = String((p.trustedPhone ? p.trustedName : p.caregiverName) || '').trim();
        return { phone: phone.replace(/[^+\d]/g, ''), name: name && name !== 'Not provided' ? name : '' };
    }
    // ---------- No internet: SMS with the location ----------
    // The phone app sends it by itself (after asking once for SMS permission); elsewhere the SMS app opens with it ready.
    function smsNumbers() {
        const p = profile(), out = [];
        [p.trustedPhone, p.caregiverPhone].forEach(n => { n = String(n || '').replace(/[^+\d]/g, ''); if (n.length >= 6 && !out.includes(n)) out.push(n); });
        return out;
    }
    async function smsFallback() {
        const nums = smsNumbers();
        if (!nums.length) return 'nonumber';
        let p = lastPos;
        if (!p) { try { p = pt(await firstFix()); } catch (e) {} }
        const where = p ? `https://maps.google.com/?q=${p.lat},${p.lng}${p.acc ? ` (±${p.acc} m)` : ''}` : L('location not found', 'ലൊക്കേഷൻ കിട്ടിയില്ല');
        const text = L(`🆘 ${myName()} pressed the Distress button and needs help. No internet, so this came by SMS. Location: ${where}`,
            `🆘 ${myName()} ഡിസ്ട്രസ് ബട്ടൺ അമർത്തി, സഹായം വേണം. ഇന്റർനെറ്റ് ഇല്ലാത്തതിനാൽ SMS ആയി അയച്ചു. ലൊക്കേഷൻ: ${where}`);
        const sms = window.NxNative && NxNative.sms;
        if (sms && sms.available) {
            if (!(await sms.allowed())) await sms.ask();
            if ((await sms.send(nums, text)) === 'sent') return 'sent';
        }
        try { location.href = `sms:${nums.join(',')}?body=${encodeURIComponent(text)}`; } catch (e) {}
        return 'opened';
    }
    function myName() { const p = profile(); return String(p.patientName || '').trim().split(/\s+/)[0].slice(0, 40) || 'Someone'; }
    function sharing() { try { const s = JSON.parse(localStorage.getItem('neutrixShare') || 'null'); return s && s.id ? s : null; } catch (e) { return null; } }
    function message(id) {
        return L(`🆘 ${myName()} pressed the Distress button and may need help. See where they are right now (live map): ${link(id)}`,
            `🆘 ${myName()} ഡിസ്ട്രസ് ബട്ടൺ അമർത്തി, സഹായം വേണ്ടിവന്നേക്കാം. ഇപ്പോൾ എവിടെയാണെന്ന് കാണുക (ലൈവ് മാപ്പ്): ${link(id)}`);
    }

    // ---------- Cloud ----------
    async function cloud() {
        if (!window.NeutrixCloud) throw new Error('cloud');
        const { db } = await NeutrixCloud.init();
        const user = await NeutrixCloud.currentUser();
        if (!user) throw new Error('signin');
        return { db, user };
    }
    const ts = () => firebase.firestore.FieldValue.serverTimestamp();

    // ---------- Location ----------
    let watchId = null, beat = null, lastPos = null, lastSent = 0, sending = false;
    const dist = (a, b) => { const R = 6371000, r = Math.PI / 180, dl = (b.lat - a.lat) * r, dn = (b.lng - a.lng) * r;
        const x = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };

    // First fix: watch for up to 8 s and keep the most accurate reading (stop early once within 20 m)
    function firstFix() {
        return new Promise((res, rej) => {
            if (!navigator.geolocation) return rej(new Error('nogeo'));
            let best = null, done = false, w = null;
            const finish = () => { if (done) return; done = true; try { navigator.geolocation.clearWatch(w); } catch (e) {} best ? res(best) : rej(new Error('nofix')); };
            w = navigator.geolocation.watchPosition(p => { if (!best || p.coords.accuracy < best.coords.accuracy) best = p; if (p.coords.accuracy <= 20) finish(); },
                e => { if (e && e.code === 1) { done = true; rej(new Error('denied')); } }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
            setTimeout(() => { if (best) finish(); }, 8000);
            setTimeout(finish, 25000);
        });
    }
    const pt = p => ({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), acc: Math.round(p.coords.accuracy || 0), t: Date.now(),
        spd: p.coords.speed != null && isFinite(p.coords.speed) ? Math.max(0, +p.coords.speed.toFixed(1)) : null,
        hdg: p.coords.heading != null && isFinite(p.coords.heading) ? Math.round(p.coords.heading) : null });
    // the phone's battery (so family know if it may die soon)
    let battery = null;
    try { navigator.getBattery && navigator.getBattery().then(b => { battery = b; }).catch(() => {}); } catch (e) {}
    const bat = () => (battery ? Math.round(battery.level * 100) : -1);
    // blood group and allergies, for whoever comes to help (only if they chose to show it)
    function medLine() {
        const p = profile(), out = [];
        if (p.bloodGroup && p.bloodGroup !== 'Not provided') out.push('Blood ' + p.bloodGroup);
        if (p.age) out.push(p.age + ' yrs');
        if (p.allergies && !/^(none|no|nil|not provided)$/i.test(String(p.allergies).trim())) out.push('Allergies: ' + p.allergies);
        if (p.conditions) out.push(String(p.conditions));
        return out.join(' · ').slice(0, 300);
    }

    async function send(force) {
        const s = load();
        if (!s || !s.active || !lastPos || sending) return;
        if (Date.now() > s.until) { stop(true); return; }
        sending = true;
        try {
            const trail = (s.trail || []);
            const last = trail[trail.length - 1];
            const step = Math.min(15, Math.max(5, (lastPos.acc || 10) / 2));
            if (!last || dist({ lat: last.a, lng: last.o }, lastPos) > step) trail.push({ a: lastPos.lat, o: lastPos.lng, t: lastPos.t });
            s.trail = trail.slice(-150);
            const { db } = await cloud();
            const upd = { lat: lastPos.lat, lng: lastPos.lng, acc: lastPos.acc, trail: s.trail, active: true, updatedAt: ts(), bat: bat() };
            if (lastPos.spd != null) upd.spd = lastPos.spd;
            if (lastPos.hdg != null) upd.hdg = lastPos.hdg;
            await db.collection('distress').doc(s.id).update(upd);
            lastSent = Date.now();
            s.sentAt = lastSent;
            save(s);
            paint();
        } catch (e) { console.warn('[distress] send', e); }
        sending = false;
    }

    // keep a fix only if it is good, or no better one came in the last 20 s (ignores bad indoor jumps)
    const better = n => !lastPos || n.acc <= 30 || n.acc <= lastPos.acc * 1.5 || Date.now() - lastPos.t > 20000;
    function track() {
        const s = load();
        if (!s || !s.active || watchId != null || !navigator.geolocation) return;
        watchId = navigator.geolocation.watchPosition(p => {
            const n = pt(p);
            if (!better(n)) return;
            const moved = !lastPos ? 999 : dist(lastPos, n), sharper = lastPos && n.acc < lastPos.acc * 0.7;
            lastPos = n;
            const since = Date.now() - lastSent;
            // moving: every ~4 s; a sharper fix: at once; standing still: the 1-minute beat below
            if ((moved > Math.min(25, Math.max(5, n.acc / 2)) && since > 3500) || (sharper && since > 2000)) send();
        }, e => console.warn('[distress] gps', e && e.message), { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
        // even when they don't move: a fresh "updated" time every minute, so family know the phone is still on
        beat = setInterval(() => { if (Date.now() - lastSent > 55000) send(); paint(); }, 15000);
        watchHelpers();
    }
    // People who opened the link and are sharing their place back ("on the way")
    let helpUnsub = null, helpers = [];
    async function watchHelpers() {
        const s = load(); if (!s || helpUnsub) return;
        try {
            const { db } = await cloud();
            helpUnsub = db.collection('distress').doc(s.id).collection('helpers').onSnapshot(q => {
                const now = Date.now(), list = [];
                q.forEach(d => { const h = d.data(); const up = h.updatedAt && h.updatedAt.toMillis ? h.updatedAt.toMillis() : now;
                    if (h.lat != null && now - up < 15 * 60000) list.push({ name: h.name, km: lastPos ? dist(lastPos, { lat: h.lat, lng: h.lng }) / 1000 : null }); });
                const fresh = list.filter(x => !helpers.some(y => y.name === x.name));
                helpers = list;
                if (fresh.length) { buzz([60, 40, 60]); toast(L(`👋 ${fresh.map(x => x.name).join(', ')} is coming to you`, `👋 ${fresh.map(x => x.name).join(', ')} നിങ്ങളുടെ അടുത്തേക്ക് വരുന്നു`)); }
                paint();
            }, () => {});
        } catch (e) {}
    }
    const helpText = () => helpers.length ? '👥 ' + helpers.map(h => h.name + (h.km != null ? ` (${h.km < 1 ? Math.round(h.km * 1000) + ' m' : h.km.toFixed(1) + ' km'})` : '')).join(', ') + ' ' + L(helpers.length > 1 ? 'are coming' : 'is coming', 'വരുന്നു') : '';
    function untrack() {
        if (watchId != null) { try { navigator.geolocation.clearWatch(watchId); } catch (e) {} }
        watchId = null; clearInterval(beat); beat = null;
        if (helpUnsub) { try { helpUnsub(); } catch (e) {} } helpUnsub = null; helpers = [];
    }

    // ---------- Start / stop ----------
    async function start(opts, presetId) {
        const { db, user } = await cloud();
        const p = await firstFix();
        lastPos = pt(p);
        const id = presetId || newId(), now = Date.now();
        // no internet: the save waits in the phone; don't wait for it here (the SMS goes instead, see smsFallback)
        let queued = false;
        try { await Promise.race([db.collection('distress').doc(id).set({
            owner: user.uid, name: myName(), active: true, startedAt: ts(), updatedAt: ts(),
            until: firebase.firestore.Timestamp.fromMillis(now + HOURS * 3600000),
            lat: lastPos.lat, lng: lastPos.lng, acc: lastPos.acc, trail: [{ a: lastPos.lat, o: lastPos.lng, t: lastPos.t }],
            to: { contact: !!opts.contact, family: !!opts.family }, bat: bat(),
            ...(opts.med && medLine() ? { med: medLine() } : {})
        }), new Promise((_, rej) => setTimeout(() => rej(new Error('offline')), navigator.onLine ? 12000 : 2500))]); }
        catch (e) { if (String(e && e.message) !== 'offline') throw e; queued = true; }   // saved on the phone; goes online by itself later
        lastSent = Date.now();
        const s = { id, active: true, startedAt: now, until: now + HOURS * 3600000, contact: !!opts.contact, family: !!opts.family,
            trail: [{ a: lastPos.lat, o: lastPos.lng, t: lastPos.t }], sentAt: lastSent };
        save(s);
        buzz([80, 60, 80]);
        if (s.family && window.NxFamily) {
            try { await NxFamily.update(); const sh = sharing(); if (sh && NxFamily.pushAsk) NxFamily.pushAsk('distress', sh.id); } catch (e) {}
        }
        track();
        paint();
        s.queued = queued;
        return s;
    }

    async function stop(auto) {
        const s = load();
        untrack();
        if (!s) return;
        save({ ...s, active: false });
        paint();
        try {
            const { db } = await cloud();
            await db.collection('distress').doc(s.id).update({ active: false, trail: [], endedAt: ts(), updatedAt: ts() });
        } catch (e) { console.warn('[distress] stop', e); }
        save(null);
        if (s.family && window.NxFamily) { try { NxFamily.update(); } catch (e) {} }
        paint();
        if (!auto) toast(L('Stopped. Nobody can see your location now.', 'നിർത്തി. ഇനി ആർക്കും നിങ്ങളുടെ ലൊക്കേഷൻ കാണാനാവില്ല.'));
    }

    // ---------- Look ----------
    const css = `
    .nx-distress-btn { display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border-radius: 999px; border: 2px solid #dc2626; background: transparent;
        color: #dc2626 !important; font: 700 14px/1 Inter, system-ui, sans-serif; cursor: pointer; text-decoration: none; white-space: nowrap; }
    .nx-distress-btn:hover { background: rgba(220,38,38,.08); }
    .nx-distress-btn.on { background: #dc2626; color: #fff !important; }
    .nx-distress-btn.on .nx-dz-dot { animation: nxDzBlink 1.2s ease-in-out infinite; }
    .nx-dz-dot { width: 9px; height: 9px; border-radius: 50%; background: currentColor; flex: none; }
    @media (max-width: 1100px) { .nx-dz-lbl { display: none; } .nx-distress-btn { padding: 8px 11px; } }
    .nx-ab-distress { display: flex; align-items: center; justify-content: center; gap: 6px; height: 40px; min-width: 44px; padding: 0 12px; border-radius: 999px;
        border: 2px solid var(--mx-coral, #ff5d5d); background: transparent; color: var(--mx-coral, #ff5d5d); font: 800 13px/1 Inter, system-ui, sans-serif; margin-right: 6px; cursor: pointer; }
    .nx-ab-distress.on { background: #dc2626; border-color: #dc2626; color: #fff; }
    .nx-ab-distress.on .nx-dz-dot { animation: nxDzBlink 1.2s ease-in-out infinite; }
    @keyframes nxDzBlink { 50% { opacity: .25; } }

    .nx-dz-bar { position: fixed; left: 50%; transform: translateX(-50%); bottom: calc(16px + env(safe-area-inset-bottom, 0px)); z-index: 9000;
        display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: center; max-width: calc(100vw - 24px);
        padding: 8px 8px 8px 14px; border-radius: 18px; background: #b91c1c; color: #fff; box-shadow: 0 12px 30px rgba(127,29,29,.35); font: 600 14px/1.2 Inter, system-ui, sans-serif; }
    html.nx-app-ui .nx-dz-bar { bottom: calc(92px + env(safe-area-inset-bottom, 0px)); }
    .nx-dz-bar .nx-dz-dot { background: #fff; animation: nxDzBlink 1.2s ease-in-out infinite; }
    .nx-dz-bar small { opacity: .8; font-weight: 500; }
    .nx-dz-bar button { border: 0; border-radius: 12px; padding: 9px 12px; font: 700 13.5px/1 Inter, system-ui, sans-serif; cursor: pointer; }
    .nx-dz-bar .v { background: #fff; color: #991b1b; } .nx-dz-bar .s { background: #7f1d1d; color: #fff; }

    .nx-dz-wrap { position: fixed; inset: 0; z-index: 10050; background: rgba(15,6,8,.55); display: flex; align-items: flex-end; justify-content: center; padding: 12px; }
    @media (min-width: 700px) { .nx-dz-wrap { align-items: center; } }
    .nx-dz { width: 100%; max-width: 460px; max-height: calc(100vh - 24px); overflow: auto; background: var(--nx-card, #fff); color: var(--nx-text, #1a1a1a); border-radius: 24px; padding: 20px;
        box-shadow: 0 30px 60px rgba(0,0,0,.3); font-family: Inter, system-ui, sans-serif; }
    [data-theme="dark"] .nx-dz { background: #17181c; color: #f3f4f6; }
    .nx-dz h2 { margin: 0 0 6px; font-size: 22px; display: flex; align-items: center; gap: 10px; }
    .nx-dz p { margin: 0 0 12px; color: inherit; opacity: .8; font-size: 14.5px; line-height: 1.45; }
    .nx-dz-opt { display: flex; gap: 12px; align-items: flex-start; padding: 12px 14px; border: 1.5px solid rgba(127,127,127,.3); border-radius: 16px; margin-bottom: 10px; cursor: pointer; }
    .nx-dz-opt input { width: 22px; height: 22px; margin: 1px 0 0; accent-color: #dc2626; flex: none; }
    .nx-dz-opt b { display: block; font-size: 15px; } .nx-dz-opt span { font-size: 13px; opacity: .75; }
    .nx-dz-opt.off { opacity: .6; cursor: default; }
    .nx-dz-opt a { color: #dc2626; font-weight: 700; }
    .nx-dz-go { width: 100%; border: 0; border-radius: 16px; padding: 16px; background: #dc2626; color: #fff; font: 800 16px/1 Inter, system-ui, sans-serif; cursor: pointer; margin-top: 4px; }
    .nx-dz-go:disabled { opacity: .6; cursor: wait; }
    .nx-dz-tp { width: 100%; display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 50px; border-radius: 16px; border: 2px solid #dc2626; background: transparent;
        color: #dc2626; font: 800 15px/1.1 Inter, system-ui, sans-serif; cursor: pointer; margin: 0 0 10px; }
    [data-theme="dark"] .nx-dz-tp { color: #fca5a5; border-color: #f87171; }
    .nx-dz-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 10px; }
    .nx-dz-row > * { display: flex; align-items: center; justify-content: center; gap: 6px; padding: 13px 10px; border-radius: 14px; border: 1.5px solid rgba(127,127,127,.3);
        background: transparent; color: inherit !important; font: 700 14px/1.1 Inter, system-ui, sans-serif; text-decoration: none; cursor: pointer; text-align: center; }
    .nx-dz-row .wide { grid-column: 1 / -1; }
    .nx-dz-row .red { background: #dc2626; border-color: #dc2626; color: #fff !important; }
    .nx-dz-row .dark { background: #7f1d1d; border-color: #7f1d1d; color: #fff !important; }
    .nx-dz-x { float: right; border: 0; background: rgba(127,127,127,.15); color: inherit; width: 36px; height: 36px; border-radius: 50%; font-size: 18px; cursor: pointer; }
    .nx-dz-msg { min-height: 18px; margin-top: 10px; font-size: 14px; color: #dc2626; font-weight: 600; }
    .nx-dz-live { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-radius: 12px; background: rgba(220,38,38,.1); color: #dc2626; font-weight: 700; font-size: 14px; margin-bottom: 10px; }
    .nx-dz-live .nx-dz-dot { animation: nxDzBlink 1.2s ease-in-out infinite; }
    .nx-dz-toast { position: fixed; left: 50%; transform: translateX(-50%); top: calc(18px + env(safe-area-inset-top, 0px)); z-index: 10100; background: #111827; color: #fff;
        padding: 12px 16px; border-radius: 14px; font: 600 14px/1.3 Inter, system-ui, sans-serif; max-width: calc(100vw - 32px); box-shadow: 0 10px 30px rgba(0,0,0,.3); }
    .nx-dz-people { margin-top: 12px; padding: 12px; border-radius: 14px; border: 1.5px dashed rgba(127,127,127,.35); }
    .nx-dz-people b { display: block; font-size: 14.5px; } .nx-dz-people small { display: block; opacity: .75; font-size: 12.5px; margin: 2px 0 8px; }
    .nx-dz-in { display: flex; gap: 6px; } .nx-dz-in input { flex: 1; min-width: 0; padding: 11px 12px; border-radius: 12px; border: 1.5px solid rgba(127,127,127,.35); font: 500 15px Inter, system-ui, sans-serif; background: transparent; color: inherit; }
    .nx-dz-in button { border: 0; border-radius: 12px; padding: 0 16px; background: #dc2626; color: #fff; font: 700 14px Inter, system-ui, sans-serif; cursor: pointer; }
    .nx-dz-people .pr { font-size: 13px; margin-top: 8px; font-weight: 600; }
    .nx-dz-alert { position: fixed; inset: 0; z-index: 10200; background: rgba(127,29,29,.92); display: grid; place-items: center; padding: 20px; color: #fff; font-family: Inter, system-ui, sans-serif; text-align: center; }
    .nx-dz-alert > div { max-width: 420px; } .nx-dz-alert .ic { font-size: 64px; animation: nxDzBlink 1s ease-in-out infinite; }
    .nx-dz-alert h2 { font-size: 26px; margin: 10px 0 6px; } .nx-dz-alert p { opacity: .9; margin: 0 0 18px; }
    .nx-dz-alert > div { width: 100%; box-sizing: border-box; } .nx-dz-alert a, .nx-dz-alert button { display: block; box-sizing: border-box; width: 100%; margin-top: 10px; padding: 16px; border-radius: 16px; border: 0; font: 800 17px/1 Inter, system-ui, sans-serif; text-decoration: none; cursor: pointer; }
    .nx-dz-alert a { background: #fff; color: #991b1b; } .nx-dz-alert button { background: rgba(255,255,255,.16); color: #fff; }
    .mx-sos-row .nx-dz-sos { grid-column: 1 / -1; background: #dc2626 !important; color: #fff !important; border-color: #dc2626 !important; }`;
    function addCss() {
        if (document.getElementById('nx-distress-css')) return;
        const st = document.createElement('style'); st.id = 'nx-distress-css'; st.textContent = css; document.head.appendChild(st);
    }
    function toast(t) {
        const d = document.createElement('div'); d.className = 'nx-dz-toast'; d.setAttribute('role', 'status'); d.textContent = t;
        document.body.appendChild(d); setTimeout(() => d.remove(), 4000);
    }
    const ago = ms => { const s = Math.max(0, Math.round((Date.now() - ms) / 1000)); return s < 60 ? L(`${s}s ago`, `${s} സെ. മുമ്പ്`) : L(`${Math.round(s / 60)} min ago`, `${Math.round(s / 60)} മിനിറ്റ് മുമ്പ്`); };

    // The button next to Emergency Card (website top bar) and in the app's top bar
    function buttons() {
        const s = load(), on = !!(s && s.active);
        const label = on ? L('Distress: live', 'ഡിസ്ട്രസ്: ലൈവ്') : L('Distress button', 'ഡിസ്ട്രസ് ബട്ടൺ');
        // on every page's top bar: next to Emergency Card, else before the മലയാളം / English button
        const bar = document.querySelector('.system-controls');
        if (bar) {
            const sos = bar.querySelector('.nx-sos-btn'), lang = bar.querySelector('#langToggle');
            let b = bar.querySelector('.nx-distress-btn');
            if (!b) {
                b = document.createElement('button'); b.type = 'button'; b.className = 'nx-distress-btn'; b.addEventListener('click', open);
                if (sos) sos.after(b); else if (lang) lang.before(b); else bar.prepend(b);
            } else if (sos && b.previousElementSibling !== sos) sos.after(b);
            b.classList.toggle('on', on);
            b.innerHTML = '<span class="nx-dz-dot" aria-hidden="true"></span><span class="nx-dz-lbl"></span>';
            b.querySelector('.nx-dz-lbl').textContent = label;
            b.title = label; b.setAttribute('aria-label', label);
        }
        const ab = document.querySelector('.nx-appbar');
        if (ab) {
            const asos = ab.querySelector('.nx-ab-sos');
            let b = ab.querySelector('.nx-ab-distress');
            if (!b) {
                b = document.createElement('button'); b.type = 'button'; b.className = 'nx-ab-distress'; b.addEventListener('click', open);
                const at = asos || ab.querySelector('.nx-ab-me, .nx-ab-avatar') || null;
                if (at) at.before(b); else ab.appendChild(b);
            }
            b.classList.toggle('on', on);
            b.innerHTML = '<span class="nx-dz-dot" aria-hidden="true"></span>';
            b.title = label; b.setAttribute('aria-label', label);
        }
    }

    // Red bar on every page while it is on
    function bar() {
        const s = load();
        let b = document.querySelector('.nx-dz-bar');
        if (!s || !s.active || document.querySelector('.nx-dz-wrap') || /distress\.html/.test(location.pathname)) { if (b) b.remove(); return; }
        if (!b) {
            b = document.createElement('div'); b.className = 'nx-dz-bar'; b.setAttribute('role', 'status');
            b.innerHTML = `<span class="nx-dz-dot" aria-hidden="true"></span><span class="t"></span>
                <button type="button" class="v"></button><button type="button" class="s"></button>`;
            b.querySelector('.v').addEventListener('click', () => viewMap());
            b.querySelector('.s').addEventListener('click', () => confirmStop());
            b.querySelector('.t').addEventListener('click', open);
            document.body.appendChild(b);
        }
        b.querySelector('.t').innerHTML = `${esc(L('Sharing live location', 'ലൈവ് ലൊക്കേഷൻ പങ്കിടുന്നു'))} <small>· ${esc(s.sentAt ? ago(s.sentAt) : '')}${lastPos ? ' · ±' + lastPos.acc + ' m' : ''}</small>${helpers.length ? `<br><small>${esc(helpText())}</small>` : ''}`;
        b.querySelector('.v').textContent = '🗺️ ' + L('View map', 'മാപ്പ് കാണുക');
        b.querySelector('.s').textContent = '■ ' + L('Stop', 'നിർത്തുക');
    }
    function paint() { buttons(); bar(); const w = document.querySelector('.nx-dz-wrap'); if (w && w._refresh) w._refresh(); }

    function viewMap() {
        const s = load(); if (!s) return;
        location.href = 'distress.html?id=' + s.id + '&me=1';
    }
    function confirmStop() {
        sheet(w => {
            w.innerHTML = `<button type="button" class="nx-dz-x" aria-label="${esc(L('Close', 'അടയ്ക്കുക'))}">✕</button>
                <h2>■ ${esc(L('Stop sharing?', 'പങ്കിടൽ നിർത്തണോ?'))}</h2>
                <p>${esc(L('Your trusted person and family will stop seeing where you are. The map will show your last place as "stopped".', 'നിങ്ങൾ എവിടെയാണെന്ന് ഇനി അവർക്ക് കാണാനാവില്ല. മാപ്പിൽ അവസാന സ്ഥലം "നിർത്തി" എന്ന് കാണിക്കും.'))}</p>
                <div class="nx-dz-row"><button type="button" class="dark wide yes">■ ${esc(L('Yes, stop sharing', 'അതെ, നിർത്തുക'))}</button>
                <button type="button" class="wide no">${esc(L('Keep sharing', 'തുടരുക'))}</button></div>`;
            w.querySelector('.yes').onclick = () => { w._close(); stop(); };
            w.querySelector('.no').onclick = () => w._close();
        });
    }

    function sheet(fill) {
        document.querySelectorAll('.nx-dz-wrap').forEach(x => x.remove());
        addCss();
        const wrap = document.createElement('div'); wrap.className = 'nx-dz-wrap';
        const box = document.createElement('div'); box.className = 'nx-dz'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
        wrap.appendChild(box); document.body.appendChild(wrap);
        const onKey = e => { if (e.key === 'Escape') close(); };
        const close = () => { wrap.remove(); document.removeEventListener('keydown', onKey); bar(); };
        box._close = close;
        wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
        document.addEventListener('keydown', onKey);
        fill(box);
        const x = box.querySelector('.nx-dz-x'); if (x) x.onclick = close;
        bar();
        return box;
    }

    // Links to send the map to the trusted person (only to deliver the link: the map itself is ours)
    function sendRow(s) {
        const c = contact(), msg = encodeURIComponent(message(s.id));
        const who = c.name ? c.name.split(/\s+/)[0] : L('trusted person', 'വിശ്വസ്ത വ്യക്തി');
        const wa = c.phone ? c.phone.replace(/^\+/, '').replace(/^(\d{10})$/, '91$1') : '';
        const subj = encodeURIComponent(L(`🆘 ${myName()} needs help: live location`, `🆘 ${myName()}-ന് സഹായം വേണം: ലൈവ് ലൊക്കേഷൻ`));
        return `${c.phone ? `<a class="red" href="sms:${esc(c.phone)}?body=${msg}">💬 ${esc(L(`SMS ${who}`, `${who}-ന് SMS`))}</a>
                <a href="tel:${esc(c.phone)}">📞 ${esc(L(`Call ${who}`, `${who}-നെ വിളിക്കുക`))}</a>` : ''}
            <a href="https://wa.me/${esc(wa)}?text=${msg}" target="_blank" rel="noopener">🟢 WhatsApp</a>
            <a href="mailto:?subject=${subj}&body=${msg}">📧 ${esc(L('Gmail / email', 'ജിമെയിൽ'))}</a>
            <button type="button" class="copy wide">🔗 ${esc(L('Copy link / share', 'ലിങ്ക് കോപ്പി / ഷെയർ'))}</button>`;
    }
    // Send to more people by email: Neutrix users get the alarm and an in-app alert; others get a Gmail with the link
    // Trusted people (nx-trusted.js): pick one, some or all; they get the same alarm as typing their email
    function trustedPick(onSend, label) {
        const go = () => NxTrusted.pick(onSend, label);
        if (window.NxTrusted) return go();
        const sc = document.createElement('script'); sc.src = 'nx-trusted.js?v=20261209a'; sc.onload = go; document.head.appendChild(sc);
    }
    const tpBtn = () => `<button type="button" class="nx-dz-tp">🤝 ${esc(L('Send to trusted people', 'വിശ്വസ്തർക്ക് അയയ്ക്കുക'))}</button>`;
    function peopleBox() {
        return `<div class="nx-dz-people"><b>${esc(L('Send to more people', 'കൂടുതൽ പേർക്ക് അയയ്ക്കുക'))}</b>
            <small>${esc(L('Type their Gmail. Neutrix users get a loud alarm in the app; others get an email with the link.', 'അവരുടെ ജിമെയിൽ ടൈപ്പ് ചെയ്യുക. Neutrix ഉപയോഗിക്കുന്നവർക്ക് ആപ്പിൽ അലാറം; മറ്റുള്ളവർക്ക് ലിങ്കുള്ള ഇമെയിൽ.'))}</small>
            <div class="nx-dz-in"><input type="email" class="pe" placeholder="name@gmail.com, …" autocomplete="email" inputmode="email"><button type="button" class="ps">${esc(L('Send', 'അയയ്ക്കുക'))}</button></div>
            <div class="pr" aria-live="polite"></div></div>`;
    }
    async function sendToEmails(raw, s, out) {
        const emails = [...new Set(String(raw || '').toLowerCase().split(/[\s,;]+/).map(x => x.trim()).filter(x => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)))].slice(0, 10);
        if (!emails.length) { out.textContent = L('Type at least one email.', 'ഒരു ഇമെയിലെങ്കിലും ടൈപ്പ് ചെയ്യുക.'); return; }
        out.textContent = L('Sending…', 'അയയ്ക്കുന്നു…');
        const found = [], other = [], uids = [];
        try {
            const { db, user } = await cloud();
            for (const e of emails) {
                try {
                    const u = await db.collection('userByEmail').doc(e).get();
                    const to = u.exists && u.data().uid;
                    if (!to || to === user.uid) { other.push(e); continue; }
                    await db.collection('inbox').doc(to).collection('items').add({ from: user.uid, name: myName(), kind: 'distress', dz: s.id, seen: false, at: ts() });
                    found.push((u.data().name || e)); uids.push(to);
                } catch (x) { console.warn('[distress] to', e, x); other.push(e); }
            }
            if (uids.length) {
                try {
                    const token = await user.getIdToken();
                    fetch((window.API_BASE || 'https://neutrix-health.onrender.com') + '/api/push/distress-to', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ dz: s.id, to: uids }) }).catch(() => {});
                } catch (x) {}
            }
        } catch (x) { emails.forEach(e => other.includes(e) || other.push(e)); }
        const parts = [];
        if (found.length) parts.push('✓ ' + L(`Sent in Neutrix to ${found.join(', ')}`, `Neutrix-ൽ അയച്ചു: ${found.join(', ')}`));
        if (other.length) {
            parts.push('📧 ' + L(`Not on Neutrix (or not updated yet): opening Gmail for ${other.join(', ')}`, `Neutrix-ൽ ഇല്ല: ${other.join(', ')}-ന് ജിമെയിൽ തുറക്കുന്നു`));
            const subj = encodeURIComponent(L(`🆘 ${myName()} needs help: live location`, `🆘 ${myName()}-ന് സഹായം വേണം: ലൈവ് ലൊക്കേഷൻ`));
            setTimeout(() => { location.href = `mailto:${other.map(encodeURIComponent).join(',')}?subject=${subj}&body=${encodeURIComponent(message(s.id))}`; }, 600);
        }
        out.textContent = parts.join(' · ');
    }
    function bindCopy(box, s) {
        const b = box.querySelector('.copy'); if (!b) return;
        b.onclick = async () => {
            const text = message(s.id);
            try {
                if (navigator.share && /Android|iPhone|iPad/i.test(navigator.userAgent)) await navigator.share({ text });
                else { await navigator.clipboard.writeText(text); b.textContent = '✓ ' + L('Copied', 'കോപ്പി ചെയ്തു'); }
            } catch (e) { try { await navigator.clipboard.writeText(text); b.textContent = '✓ ' + L('Copied', 'കോപ്പി ചെയ്തു'); } catch (e2) {} }
        };
    }

    // ---------- The Distress sheet ----------
    function open() {
        const s = load();
        if (s && s.active) return openLive();
        const pid = newId();   // the live map link exists before starting, so it can be sent at once
        const c = contact(), sh = sharing();
        sheet(box => {
            box.innerHTML = `<button type="button" class="nx-dz-x" aria-label="${esc(L('Close', 'അടയ്ക്കുക'))}">✕</button>
                <h2><span aria-hidden="true">📍</span>${esc(L('Distress button', 'ഡിസ്ട്രസ് ബട്ടൺ'))}</h2>
                <p>${esc(L('Sends your live location to the people you choose. They see you on a map that moves with you, until you stop it (or after 4 hours).', 'നിങ്ങൾ തിരഞ്ഞെടുക്കുന്നവർക്ക് നിങ്ങളുടെ ലൈവ് ലൊക്കേഷൻ അയയ്ക്കുന്നു. നിങ്ങൾ നിർത്തുന്നത് വരെ (അല്ലെങ്കിൽ 4 മണിക്കൂർ) നിങ്ങൾ നീങ്ങുന്നത് അവർ മാപ്പിൽ കാണും.'))}</p>
                <label class="nx-dz-opt${c.phone ? '' : ' off'}"><input type="checkbox" class="o-contact" ${c.phone ? 'checked' : 'disabled'}>
                    <div><b>${esc(L('Trusted person (emergency contact)', 'വിശ്വസ്ത വ്യക്തി (എമർജൻസി കോൺടാക്റ്റ്)'))}</b>
                    <span>${c.phone ? esc(`${c.name || L('Your contact', 'നിങ്ങളുടെ കോൺടാക്റ്റ്')} · ${c.phone}`) : `${esc(L('None added yet.', 'ഇതുവരെ ചേർത്തിട്ടില്ല.'))} <a href="profile.html">${esc(L('Add in Profile', 'പ്രൊഫൈലിൽ ചേർക്കുക'))}</a>`}</span></div></label>
                <label class="nx-dz-opt${sh ? '' : ' off'}"><input type="checkbox" class="o-family" ${sh ? 'checked' : 'disabled'}>
                    <div><b>${esc(L('People you share your info with', 'നിങ്ങളുടെ വിവരങ്ങൾ പങ്കിടുന്നവർ'))}</b>
                    <span>${sh ? esc(L('Everyone in Family Sharing sees it at once, with a phone alert.', 'ഫാമിലി ഷെയറിങ്ങിലെ എല്ലാവർക്കും ഉടനെ കാണാം, ഫോൺ അലേർട്ടോടെ.')) : `${esc(L('You are not sharing with anyone.', 'ആരുമായും പങ്കിടുന്നില്ല.'))} <a href="family.html">${esc(L('Family Sharing', 'ഫാമിലി ഷെയറിങ്'))}</a>`}</span></div></label>
                ${medLine() ? `<label class="nx-dz-opt"><input type="checkbox" class="o-med" checked><div><b>${esc(L('Show my blood group & allergies on the map', 'രക്തഗ്രൂപ്പും അലർജിയും മാപ്പിൽ കാണിക്കുക'))}</b><span>${esc(medLine())}</span></div></label>` : ''}
                <div class="nx-dz-people" style="margin:0 0 10px"><b>${esc(L('Also send to (optional)', 'ഇവർക്കും അയയ്ക്കുക (ഐച്ഛികം)'))}</b>
                    <small>${esc(L('Type their Gmail. Neutrix users get a loud alarm in the app; others get an email with the link.', 'അവരുടെ ജിമെയിൽ ടൈപ്പ് ചെയ്യുക. Neutrix ഉപയോഗിക്കുന്നവർക്ക് ആപ്പിൽ അലാറം; മറ്റുള്ളവർക്ക് ലിങ്കുള്ള ഇമെയിൽ.'))}</small>
                    <div class="nx-dz-in"><input type="email" class="pe0" placeholder="name@gmail.com, …" autocomplete="email" inputmode="email"></div></div>
                ${tpBtn()}
                <button type="button" class="nx-dz-go">🔴 ${esc(L('Start sharing live location', 'ലൈവ് ലൊക്കേഷൻ പങ്കിടാൻ തുടങ്ങുക'))}</button>
                <p style="margin:12px 0 0;font-size:13px">${esc(L('Or start and send the live map link straight away:', 'അല്ലെങ്കിൽ തുടങ്ങി ലൈവ് മാപ്പ് ലിങ്ക് ഉടനെ അയയ്ക്കുക:'))}</p>
                <div class="nx-dz-row" style="margin-top:6px">
                    <a class="sw" href="https://wa.me/?text=${encodeURIComponent(message(pid))}" target="_blank" rel="noopener">🟢 ${esc(L('Start + WhatsApp', 'തുടങ്ങി + WhatsApp'))}</a>
                    <a class="sm" href="mailto:?subject=${encodeURIComponent(L(`🆘 ${myName()} needs help: live location`, `🆘 ${myName()}-ന് സഹായം വേണം`))}&body=${encodeURIComponent(message(pid))}">📧 ${esc(L('Start + Gmail', 'തുടങ്ങി + ജിമെയിൽ'))}</a>
                    <button type="button" class="sc wide">🔗 ${esc(L('Start + copy link', 'തുടങ്ങി + ലിങ്ക് കോപ്പി'))}</button>
                </div>
                <div class="nx-dz-msg" aria-live="polite"></div>
                <div class="nx-dz-row"><a class="dark" href="tel:112">🆘 ${esc(L('Call 112', '112 വിളിക്കുക'))}</a><a href="tel:108">🚑 ${esc(L('Call 108', '108 വിളിക്കുക'))}</a></div>`;
            const go = box.querySelector('.nx-dz-go'), msg = box.querySelector('.nx-dz-msg');
            let starting = false;
            const begin = async (viaLink) => {
                if (starting) return;
                const toContact = box.querySelector('.o-contact').checked, toFamily = box.querySelector('.o-family').checked;
                const emails = box.querySelector('.pe0').value.trim();
                if (!viaLink && !toContact && !toFamily && !emails) { msg.textContent = L('Choose at least one, or type a Gmail.', 'ഒന്നെങ്കിലും തിരഞ്ഞെടുക്കുക, അല്ലെങ്കിൽ ജിമെയിൽ ടൈപ്പ് ചെയ്യുക.'); return; }
                starting = true; go.disabled = true; msg.textContent = L('Finding where you are…', 'നിങ്ങൾ എവിടെയാണെന്ന് കണ്ടെത്തുന്നു…');
                try {
                    const om = box.querySelector('.o-med');
                    const st = await start({ contact: toContact, family: toFamily, med: !!(om && om.checked) }, pid);
                    if (st && st.queued) {
                        // no internet: an SMS with the location now; the live map starts by itself when the internet is back
                        msg.textContent = L('No internet. Sending an SMS with your location…', 'ഇന്റർനെറ്റ് ഇല്ല. ലൊക്കേഷനോടെ SMS അയക്കുന്നു…');
                        const r = await smsFallback();
                        toast(r === 'sent' ? L(`✓ SMS with your location sent to ${smsNumbers().join(', ')}. The live map starts when the internet is back.`, `✓ ലൊക്കേഷനോടെ ${smsNumbers().join(', ')}-ലേക്ക് SMS അയച്ചു. ഇന്റർനെറ്റ് വന്നാൽ ലൈവ് മാപ്പ് തുടങ്ങും.`)
                            : r === 'opened' ? L('Your SMS app is open with the message ready: press Send.', 'സന്ദേശം തയ്യാറാക്കി SMS ആപ്പ് തുറന്നു: Send അമർത്തുക.')
                            : L('No internet, and no trusted person phone number in your profile. Call 112.', 'ഇന്റർനെറ്റ് ഇല്ല, പ്രൊഫൈലിൽ ഫോൺ നമ്പറും ഇല്ല. 112 വിളിക്കുക.'));
                    }
                    box._close();
                    openLive(true);
                    if (emails) {
                        const lb = document.querySelector('.nx-dz .pr'), inp = document.querySelector('.nx-dz .pe');
                        if (inp) inp.value = emails;
                        if (lb) sendToEmails(emails, load(), lb);
                    }
                } catch (e) {
                    go.disabled = false; starting = false;
                    if (viaLink) msg.textContent = '';
                    const m = String(e && e.message);
                    if (m === 'offline' || !navigator.onLine) {
                        msg.textContent = L('No internet. Sending an SMS with your location…', 'ഇന്റർനെറ്റ് ഇല്ല. ലൊക്കേഷനോടെ SMS അയക്കുന്നു…');
                        const r = await smsFallback();
                        msg.textContent = r === 'sent' ? L(`✓ SMS sent to ${smsNumbers().join(', ')} with your location. The live map starts by itself when the internet is back.`, `✓ ലൊക്കേഷനോടെ ${smsNumbers().join(', ')}-ലേക്ക് SMS അയച്ചു. ഇന്റർനെറ്റ് തിരിച്ചു വന്നാൽ ലൈവ് മാപ്പ് തനിയെ തുടങ്ങും.`)
                            : r === 'opened' ? L('Your SMS app is open with the message ready: press Send.', 'സന്ദേശം തയ്യാറാക്കി SMS ആപ്പ് തുറന്നു: Send അമർത്തുക.')
                            : L('No internet, and no trusted person phone number in your profile. Call 112.', 'ഇന്റർനെറ്റ് ഇല്ല, പ്രൊഫൈലിൽ ഫോൺ നമ്പറും ഇല്ല. 112 വിളിക്കുക.');
                        buzz([80, 60, 80]);
                        return;
                    }
                    msg.textContent = m === 'signin' ? L('Please sign in first.', 'ആദ്യം സൈൻ ഇൻ ചെയ്യുക.')
                        : m === 'denied' ? L('Location is blocked. Allow location for this app/site in your phone or browser settings.', 'ലൊക്കേഷൻ തടഞ്ഞിരിക്കുന്നു. ഫോൺ/ബ്രൗസർ സെറ്റിങ്സിൽ അനുവദിക്കുക.')
                        : m === 'nofix' || m === 'nogeo' ? L('Could not find your location. Turn on GPS and try again.', 'ലൊക്കേഷൻ കിട്ടിയില്ല. GPS ഓണാക്കി വീണ്ടും ശ്രമിക്കുക.')
                        : L('Could not start. Check the internet and try again.', 'തുടങ്ങാനായില്ല. ഇന്റർനെറ്റ് നോക്കി വീണ്ടും ശ്രമിക്കുക.');
                    if (viaLink) msg.textContent += ' ' + L('The link you sent will work once it starts.', 'തുടങ്ങിയാൽ അയച്ച ലിങ്ക് പ്രവർത്തിക്കും.');
                }
            };
            go.onclick = () => begin(false);
            // trusted people: chosen ones go in with the emails, and it starts straight away
            box.querySelector('.nx-dz-tp').onclick = () => trustedPick(emails => {
                const inp = box.querySelector('.pe0');
                inp.value = [...new Set(inp.value.split(/[\s,;]+/).filter(Boolean).concat(emails))].join(', ');
                begin(false);
            }, '🔴 ' + L('Start + send the alarm', 'തുടങ്ങി അലാറം അയയ്ക്കുക'));
            // the link is ready before starting (same id), so it can go out at once while location is found
            box.querySelector('.sw').addEventListener('click', () => begin(true));
            box.querySelector('.sm').addEventListener('click', () => begin(true));
            box.querySelector('.sc').addEventListener('click', async e => {
                const text = message(pid), b = e.currentTarget;
                try {
                    if (navigator.share && /Android|iPhone|iPad/i.test(navigator.userAgent)) navigator.share({ text }).catch(() => {});
                    else { await navigator.clipboard.writeText(text); b.textContent = '✓ ' + L('Link copied', 'ലിങ്ക് കോപ്പി ചെയ്തു'); }
                } catch (x) {}
                begin(true);
            });
        });
    }

    function openLive(justStarted) {
        const s = load(); if (!s) return;
        sheet(box => {
            const c = contact();
            box.innerHTML = `<button type="button" class="nx-dz-x" aria-label="${esc(L('Close', 'അടയ്ക്കുക'))}">✕</button>
                <h2><span aria-hidden="true">📍</span>${esc(L('Distress is on', 'ഡിസ്ട്രസ് ഓണാണ്'))}</h2>
                <div class="nx-dz-live"><span class="nx-dz-dot" aria-hidden="true"></span><span class="lv"></span></div>
                <p>${esc(justStarted
                    ? (s.contact && c.phone ? L('Now send the map link to your trusted person:', 'ഇനി മാപ്പ് ലിങ്ക് വിശ്വസ്ത വ്യക്തിക്ക് അയയ്ക്കുക:') : L('Your family can see you on the map now.', 'നിങ്ങളുടെ കുടുംബത്തിന് ഇപ്പോൾ മാപ്പിൽ കാണാം.'))
                    : L('Keep this app open so your place keeps updating.', 'സ്ഥലം പുതുക്കിക്കൊണ്ടിരിക്കാൻ ഈ ആപ്പ് തുറന്നുവെക്കുക.'))}</p>
                <div class="nx-dz-row">${sendRow(s)}</div>
                ${tpBtn()}
                ${peopleBox()}
                <div class="nx-dz-row"><button type="button" class="map">🗺️ ${esc(L('View map', 'മാപ്പ് കാണുക'))}</button><a href="tel:112">🆘 ${esc(L('Call 112', '112 വിളിക്കുക'))}</a>
                <button type="button" class="dark wide stop">■ ${esc(L('Stop sharing', 'പങ്കിടൽ നിർത്തുക'))}</button></div>`;
            bindCopy(box, s);
            const pe = box.querySelector('.pe'), pr = box.querySelector('.pr');
            box.querySelector('.ps').onclick = () => sendToEmails(pe.value, s, pr);
            box.querySelector('.nx-dz-tp').onclick = () => trustedPick(emails => sendToEmails(emails.join(', '), load() || s, pr), '🚨 ' + L('Send the alarm', 'അലാറം അയയ്ക്കുക'));
            pe.addEventListener('keydown', e => { if (e.key === 'Enter') sendToEmails(pe.value, s, pr); });
            box.querySelector('.map').onclick = viewMap;
            box.querySelector('.stop').onclick = () => { box._close(); confirmStop(); };
            box._refresh = () => {
                const n = load();
                const who = [n && n.contact ? L('trusted person', 'വിശ്വസ്ത വ്യക്തി') : '', n && n.family ? L('family', 'കുടുംബം') : ''].filter(Boolean).join(' + ');
                box.querySelector('.lv').textContent = n && n.active ? `${L('Live to', 'ലൈവ്:')} ${who || L('people with the link', 'ലിങ്കുള്ളവർ')} · ${L('updated', 'പുതുക്കിയത്')} ${n.sentAt ? ago(n.sentAt) : '…'}${lastPos ? ' · ±' + lastPos.acc + ' m' : ''}${helpers.length ? ' · ' + helpText() : ''}` : L('Stopped', 'നിർത്തി');
            };
            box._refresh();
            const tick = setInterval(() => { if (!document.body.contains(box)) clearInterval(tick); else box._refresh(); }, 5000);
        });
        // the wrap's refresh hook (paint() looks on the wrap)
        const w = document.querySelector('.nx-dz-wrap'); if (w) w._refresh = () => { const b = w.querySelector('.nx-dz'); b && b._refresh && b._refresh(); };
    }

    // The app's emergency (SOS) screen gets a big Distress button too
    function hookSos() {
        new MutationObserver(() => {
            const row = document.querySelector('.mx-sos .mx-sos-row');
            if (!row || row.querySelector('.nx-dz-sos')) return;
            const s = load();
            const b = document.createElement('button'); b.type = 'button'; b.className = 'nx-dz-sos wide';
            b.textContent = s && s.active ? '🔴 ' + L('Distress is on: view or stop', 'ഡിസ്ട്രസ് ഓണാണ്: കാണുക / നിർത്തുക') : '📍 ' + L('Distress: send my live location', 'ഡിസ്ട്രസ്: ലൈവ് ലൊക്കേഷൻ അയയ്ക്കുക');
            b.onclick = () => { try { window.NxAppUI && NxAppUI.closeSOS && NxAppUI.closeSOS(); } catch (e) {} open(); };
            row.prepend(b);
        }).observe(document.body, { childList: true });
    }


    // ---------- Distress sent to ME by email (I'm a Neutrix user) ----------
    // Also: put my email in the lookup, so others can send me theirs.
    // ---------- Someone else pressed Distress: loud alarm on any Neutrix page ----------
    // A siren that keeps sounding until it is closed (up to 2 minutes), a big screen, and a browser / phone
    // notification (shown even when this tab is in the background or minimised; it stays until tapped).
    let sirenA = null, sirenStop = 0, actx = null;
    addEventListener('pointerdown', () => { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) {} }, { once: true });
    function beepSiren() {   // fallback when the browser blocks the sound file: a rising and falling tone made here
        try {
            actx = actx || new (window.AudioContext || window.webkitAudioContext)();
            const o = actx.createOscillator(), g = actx.createGain(), t0 = actx.currentTime;
            o.type = 'sawtooth'; o.connect(g); g.connect(actx.destination); g.gain.value = 0.18;
            for (let i = 0; i < 6; i++) { o.frequency.setValueAtTime(650, t0 + i * 0.8); o.frequency.linearRampToValueAtTime(1250, t0 + i * 0.8 + 0.4); o.frequency.linearRampToValueAtTime(650, t0 + i * 0.8 + 0.8); }
            o.start(t0); o.stop(t0 + 4.8);
        } catch (e) {}
    }
    function siren() {
        try {
            if (sirenA) return;
            sirenStop = Date.now() + 120000;
            const a = new Audio('assets/distress.wav');
            a.onended = () => { if (sirenA === a && Date.now() < sirenStop) a.play().catch(beepSiren); else if (sirenA === a) sirenA = null; };
            sirenA = a;
            a.play().catch(() => { beepSiren(); const iv = setInterval(() => { if (sirenA !== a || Date.now() > sirenStop) { clearInterval(iv); return; } beepSiren(); }, 5000); });
        } catch (e) { beepSiren(); }
        buzz([600, 200, 600, 200, 600, 200, 600]);
    }
    function sirenOff() { if (sirenA) { try { sirenA.pause(); } catch (e) {} } sirenA = null; sirenStop = 0; }
    async function sysNotify(tag, title, body, url) {
        try {
            if (!('Notification' in window) || Notification.permission !== 'granted') return;
            const opts = { body, tag, renotify: true, requireInteraction: true, icon: 'assets/neutrix-icon.png', badge: 'assets/neutrix-icon.png',
                vibrate: [600, 200, 600, 200, 600], data: { url } };
            const reg = navigator.serviceWorker && await Promise.race([navigator.serviceWorker.getRegistration(), new Promise(r => setTimeout(() => r(null), 1500))]);
            if (reg && reg.showNotification) { await reg.showNotification(title, opts); return; }
            const n = new Notification(title, opts);
            n.onclick = () => { window.focus(); location.href = url; n.close(); };
        } catch (e) {}
    }
    // name: who pressed it; dz: the live map id; key: shown once per key; onSeen: when they open the map or close it
    function alarm(name, dz, key, onSeen) {
        let done = {}; try { done = JSON.parse(localStorage.getItem('nxDzSeen') || '{}') || {}; } catch (e) {}
        if (done[key]) return;
        done[key] = Date.now();
        try { localStorage.setItem('nxDzSeen', JSON.stringify(Object.fromEntries(Object.entries(done).sort((x, y) => y[1] - x[1]).slice(0, 50)))); } catch (e) {}
        const url = 'distress.html?id=' + encodeURIComponent(dz || '');
        const title = L(`🆘 ${name || 'Someone'} needs help`, `🆘 ${name || 'ഒരാൾ'}-ന് സഹായം വേണം`);
        const body = L('They pressed the Distress button. Tap to see where they are right now (live map).', 'അവർ ഡിസ്ട്രസ് ബട്ടൺ അമർത്തി. ഇപ്പോൾ എവിടെയാണെന്ന് കാണാൻ തൊടുക (ലൈവ് മാപ്പ്).');
        sysNotify('dz-' + (dz || key), title, body, url);   // same tag as the server's browser push (sw.js)
        siren();
        if (window.NxNotify) NxNotify.add({ id: 'dzin|' + key, icon: '🆘', level: 'red', alarm: true, title, text: body, href: url, issue: '', silent: true,
            noPhone: (() => { try { return localStorage.getItem('nxPushOn') === '1'; } catch (e) { return false; } })() });
        if (document.querySelector('.nx-dz-alert')) return;
        const w = document.createElement('div'); w.className = 'nx-dz-alert'; w.setAttribute('role', 'alertdialog');
        w.innerHTML = `<div><div class="ic">🆘</div><h2></h2><p>${esc(L('They pressed the Distress button. See where they are right now.', 'അവർ ഡിസ്ട്രസ് ബട്ടൺ അമർത്തി. ഇപ്പോൾ എവിടെയാണെന്ന് കാണുക.'))}</p>
            <a href="${url}">🗺️ ${esc(L('View live location', 'ലൈവ് ലൊക്കേഷൻ കാണുക'))}</a><a href="tel:112" style="background:#dc2626;color:#fff">🆘 ${esc(L('Call 112', '112 വിളിക്കുക'))}</a>
            <button type="button">${esc(L('Close', 'അടയ്ക്കുക'))}</button></div>`;
        w.querySelector('h2').textContent = title.replace(/^🆘\s*/, '');
        const seen = () => { try { onSeen && onSeen(); } catch (e) {} sirenOff(); };
        w.querySelector('a').addEventListener('click', seen);
        w.querySelector('button').onclick = () => { seen(); w.remove(); };
        document.body.appendChild(w);
    }
    function alertMe(doc) {
        const d = doc.data() || {};
        alarm(d.name, d.dz, 'in|' + doc.id, () => doc.ref.update({ seen: true }));
    }
    // Family I look after (codes kept on this device): their Distress reaches me on every page, not only "Looking after"
    const famSubs = {};
    async function watchFamily() {
        if (/caregiver\.html$/.test(location.pathname)) return;      // that page has its own alarm for this
        let list = [];
        try { list = JSON.parse(localStorage.getItem('neutrixWatching') || '[]') || []; } catch (e) {}
        const ids = list.map(x => typeof x === 'string' ? null : x && x.id).filter(Boolean).slice(0, 10);
        if (!ids.length) return;
        try {
            const { db } = await cloud();
            ids.forEach(id => {
                if (famSubs[id]) return;
                const who = (list.find(x => x && x.id === id) || {}).name || '';
                famSubs[id] = db.collection('shares').doc(id).onSnapshot(snap => {
                    const d = snap.exists ? snap.data() : null;
                    const z = d && d.distress;
                    if (z && z.id && (!z.at || Date.now() - z.at < 4 * 3600000)) alarm(d.name || who, z.id, 'fam|' + z.id);
                }, e => console.warn('[distress] family', e));
            });
        } catch (e) {}
    }
    async function inbox() {
        try {
            const { db, user } = await cloud();
            const email = String(user.email || '').toLowerCase();
            const today = new Date().toDateString();
            if (email && localStorage.getItem('nxEmailReg') !== email + today) {
                db.collection('userByEmail').doc(email).set({ uid: user.uid, name: myName(), at: ts() })
                    .then(() => { try { localStorage.setItem('nxEmailReg', email + today); } catch (e) {} }).catch(e => console.warn('[distress] reg', e));
            }
            db.collection('inbox').doc(user.uid).collection('items').where('seen', '==', false).onSnapshot(q => {
                q.docChanges().forEach(ch => { if (ch.type === 'added') alertMe(ch.doc); });
            }, e => console.warn('[distress] inbox', e));
        } catch (e) {}
    }

    function boot() {
        if (window.NX_DZ_WATCH_ONLY) { addCss(); setTimeout(inbox, 1500); setTimeout(watchFamily, 1800); return; }
        addCss();
        paint();
        const s = load();
        if (s && s.active) {
            if (Date.now() > s.until) stop(true);
            else { lastSent = s.sentAt || 0; track(); }
        }
        hookSos();
        setTimeout(inbox, 1200);
        // opened as …#distress (the desktop app's tray menu): straight to the Distress window
        if (location.hash === '#distress') setTimeout(() => { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} open(); }, 900);
        setTimeout(watchFamily, 1500);
        document.addEventListener('neutrix:langchange', () => setTimeout(paint, 0));
        // the top bar may be drawn after this runs
        let n = 0; const iv = setInterval(() => { buttons(); if (++n > 10) clearInterval(iv); }, 500);
        addEventListener('storage', e => { if (e.key === KEY) { const t = load(); if (!t || !t.active) untrack(); paint(); } });
    }

    // Started without a tap (fall detection): family + emergency contact + medical details, the live map, and an
    // alarm to every trusted person. No internet: an SMS with the location instead.
    async function auto(reason) {
        const cur = load();
        if (cur && cur.active) { openLive(true); return cur; }
        try {
            const s = await start({ contact: true, family: true, med: true });
            openLive(true);
            if (s && s.queued) { await smsFallback(); return s; }
            const go = async () => {
                let people = [];
                try { people = NxTrusted.cached().map(p => p.email).filter(Boolean); } catch (e) {}
                if (!people.length) { try { people = (await NxTrusted.list()).filter(p => p.status === 'accepted').map(p => p.email); } catch (e) {} }
                if (!people.length) return;
                const out = document.querySelector('.nx-dz .pr') || document.createElement('div');
                sendToEmails(people.join(', '), load() || s, out);
            };
            if (window.NxTrusted) go(); else { const sc = document.createElement('script'); sc.src = 'nx-trusted.js?v=20261209s'; sc.onload = go; document.head.appendChild(sc); }
            toast(reason === 'fall' ? L('🆘 A fall was detected and you didn\'t answer. Your family and trusted people have been alerted with your live location.', '🆘 വീഴ്ച കണ്ടെത്തി. കുടുംബത്തെയും വിശ്വസ്തരെയും ലൈവ് ലൊക്കേഷനോടെ അറിയിച്ചു.') : L('🆘 Distress started.', '🆘 ഡിസ്ട്രസ് തുടങ്ങി.'));
            return s;
        } catch (e) {
            const r = await smsFallback().catch(() => '');
            if (r !== 'sent' && r !== 'opened') open();          // could not do it alone: show the sheet
            return null;
        }
    }
    window.NxDistress = { open, auto, stop: () => stop(), state: load, link, alarm };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
