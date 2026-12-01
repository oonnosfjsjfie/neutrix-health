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

    function firstFix() {
        return new Promise((res, rej) => {
            if (!navigator.geolocation) return rej(new Error('nogeo'));
            navigator.geolocation.getCurrentPosition(p => res(p), e => rej(new Error(e && e.code === 1 ? 'denied' : 'nofix')),
                { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 });
        });
    }
    const pt = p => ({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), acc: Math.round(p.coords.accuracy || 0), t: Date.now() });

    async function send(force) {
        const s = load();
        if (!s || !s.active || !lastPos || sending) return;
        if (Date.now() > s.until) { stop(true); return; }
        sending = true;
        try {
            const trail = (s.trail || []);
            const last = trail[trail.length - 1];
            if (!last || dist({ lat: last.a, lng: last.o }, lastPos) > 15) trail.push({ a: lastPos.lat, o: lastPos.lng, t: lastPos.t });
            s.trail = trail.slice(-80);
            const { db } = await cloud();
            await db.collection('distress').doc(s.id).update({ lat: lastPos.lat, lng: lastPos.lng, acc: lastPos.acc, trail: s.trail, active: true, updatedAt: ts() });
            lastSent = Date.now();
            s.sentAt = lastSent;
            save(s);
            paint();
        } catch (e) { console.warn('[distress] send', e); }
        sending = false;
    }

    function track() {
        const s = load();
        if (!s || !s.active || watchId != null || !navigator.geolocation) return;
        watchId = navigator.geolocation.watchPosition(p => {
            const n = pt(p);
            const moved = !lastPos || dist(lastPos, n) > 20;
            lastPos = n;
            if (moved && Date.now() - lastSent > 8000) send();
        }, e => console.warn('[distress] gps', e && e.message), { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
        // even when they don't move: a fresh "updated" time every minute, so family know the phone is still on
        beat = setInterval(() => { if (Date.now() - lastSent > 55000) send(); paint(); }, 15000);
    }
    function untrack() {
        if (watchId != null) { try { navigator.geolocation.clearWatch(watchId); } catch (e) {} }
        watchId = null; clearInterval(beat); beat = null;
    }

    // ---------- Start / stop ----------
    async function start(opts) {
        const { db, user } = await cloud();
        const p = await firstFix();
        lastPos = pt(p);
        const id = newId(), now = Date.now();
        await db.collection('distress').doc(id).set({
            owner: user.uid, name: myName(), active: true, startedAt: ts(), updatedAt: ts(),
            until: firebase.firestore.Timestamp.fromMillis(now + HOURS * 3600000),
            lat: lastPos.lat, lng: lastPos.lng, acc: lastPos.acc, trail: [{ a: lastPos.lat, o: lastPos.lng, t: lastPos.t }],
            to: { contact: !!opts.contact, family: !!opts.family }
        });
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
        const sos = document.querySelector('.system-controls .nx-sos-btn');
        if (sos) {
            let b = sos.parentNode.querySelector('.nx-distress-btn');
            if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'nx-distress-btn'; b.addEventListener('click', open); sos.after(b); }
            b.classList.toggle('on', on);
            b.innerHTML = '<span class="nx-dz-dot" aria-hidden="true"></span><span class="nx-dz-lbl"></span>';
            b.querySelector('.nx-dz-lbl').textContent = label;
            b.title = label; b.setAttribute('aria-label', label);
        }
        const asos = document.querySelector('.nx-appbar .nx-ab-sos');
        if (asos) {
            let b = asos.parentNode.querySelector('.nx-ab-distress');
            if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'nx-ab-distress'; b.addEventListener('click', open); asos.before(b); }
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
        b.querySelector('.t').innerHTML = `${esc(L('Sharing live location', 'ലൈവ് ലൊക്കേഷൻ പങ്കിടുന്നു'))} <small>· ${esc(s.sentAt ? ago(s.sentAt) : '')}</small>`;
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
        return `${c.phone ? `<a class="red" href="sms:${esc(c.phone)}?body=${msg}">💬 ${esc(L(`SMS ${who}`, `${who}-ന് SMS`))}</a>
                <a href="https://wa.me/${esc(wa)}?text=${msg}" target="_blank" rel="noopener">🟢 WhatsApp</a>
                <a href="tel:${esc(c.phone)}">📞 ${esc(L(`Call ${who}`, `${who}-നെ വിളിക്കുക`))}</a>` : ''}
            <button type="button" class="copy${c.phone ? '' : ' wide'}">🔗 ${esc(L('Copy link', 'ലിങ്ക് കോപ്പി'))}</button>`;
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
                <button type="button" class="nx-dz-go">🔴 ${esc(L('Start sharing live location', 'ലൈവ് ലൊക്കേഷൻ പങ്കിടാൻ തുടങ്ങുക'))}</button>
                <div class="nx-dz-msg" aria-live="polite"></div>
                <div class="nx-dz-row"><a class="dark" href="tel:112">🆘 ${esc(L('Call 112', '112 വിളിക്കുക'))}</a><a href="tel:108">🚑 ${esc(L('Call 108', '108 വിളിക്കുക'))}</a></div>`;
            const go = box.querySelector('.nx-dz-go'), msg = box.querySelector('.nx-dz-msg');
            go.onclick = async () => {
                const toContact = box.querySelector('.o-contact').checked, toFamily = box.querySelector('.o-family').checked;
                if (!toContact && !toFamily) { msg.textContent = L('Choose at least one.', 'ഒന്നെങ്കിലും തിരഞ്ഞെടുക്കുക.'); return; }
                go.disabled = true; msg.textContent = L('Finding where you are…', 'നിങ്ങൾ എവിടെയാണെന്ന് കണ്ടെത്തുന്നു…');
                try {
                    await start({ contact: toContact, family: toFamily });
                    box._close();
                    openLive(true);
                } catch (e) {
                    go.disabled = false;
                    const m = String(e && e.message);
                    msg.textContent = m === 'signin' ? L('Please sign in first.', 'ആദ്യം സൈൻ ഇൻ ചെയ്യുക.')
                        : m === 'denied' ? L('Location is blocked. Allow location for this app/site in your phone or browser settings.', 'ലൊക്കേഷൻ തടഞ്ഞിരിക്കുന്നു. ഫോൺ/ബ്രൗസർ സെറ്റിങ്സിൽ അനുവദിക്കുക.')
                        : m === 'nofix' || m === 'nogeo' ? L('Could not find your location. Turn on GPS and try again.', 'ലൊക്കേഷൻ കിട്ടിയില്ല. GPS ഓണാക്കി വീണ്ടും ശ്രമിക്കുക.')
                        : L('Could not start. Check the internet and try again.', 'തുടങ്ങാനായില്ല. ഇന്റർനെറ്റ് നോക്കി വീണ്ടും ശ്രമിക്കുക.');
                }
            };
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
                <div class="nx-dz-row"><button type="button" class="map">🗺️ ${esc(L('View map', 'മാപ്പ് കാണുക'))}</button><a href="tel:112">🆘 ${esc(L('Call 112', '112 വിളിക്കുക'))}</a>
                <button type="button" class="dark wide stop">■ ${esc(L('Stop sharing', 'പങ്കിടൽ നിർത്തുക'))}</button></div>`;
            bindCopy(box, s);
            box.querySelector('.map').onclick = viewMap;
            box.querySelector('.stop').onclick = () => { box._close(); confirmStop(); };
            box._refresh = () => {
                const n = load();
                const who = [n && n.contact ? L('trusted person', 'വിശ്വസ്ത വ്യക്തി') : '', n && n.family ? L('family', 'കുടുംബം') : ''].filter(Boolean).join(' + ');
                box.querySelector('.lv').textContent = n && n.active ? `${L('Live to', 'ലൈവ്:')} ${who} · ${L('updated', 'പുതുക്കിയത്')} ${n.sentAt ? ago(n.sentAt) : '…'}` : L('Stopped', 'നിർത്തി');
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

    function boot() {
        addCss();
        paint();
        const s = load();
        if (s && s.active) {
            if (Date.now() > s.until) stop(true);
            else { lastSent = s.sentAt || 0; track(); }
        }
        hookSos();
        document.addEventListener('neutrix:langchange', () => setTimeout(paint, 0));
        // the top bar may be drawn after this runs
        let n = 0; const iv = setInterval(() => { buttons(); if (++n > 10) clearInterval(iv); }, 500);
        addEventListener('storage', e => { if (e.key === KEY) { const t = load(); if (!t || !t.active) untrack(); paint(); } });
    }

    window.NxDistress = { open, stop: () => stop(), state: load, link };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
