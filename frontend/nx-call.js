// =====================================================
// nx-call.js: "Call customer care" from the website or app, talking through the browser.
// The call goes through Twilio to the support phone number the admin set on the Admin page. The caller never sees
// that number; the support phone sees the Neutrix number and first hears "Neutrix customer care call from <name>".
// NxCall.open() shows the call screen: Ready → Connecting → Ringing → Connected (timer, live voice level, call quality),
// with Mute, Keypad, Speaker volume and End; it can be shrunk to a small pill while you keep using Neutrix.
// Buttons with [data-nx-call] open it (account menu, Settings, home page, phone app More).
// =====================================================
(function () {
    if (window.NxCall) return;
    const ml = () => { try { return (window.neutrixLang || localStorage.getItem('neutrixLang')) === 'Malayalam'; } catch (e) { return false; } };
    const L = (en, m) => (ml() ? m : en);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const base = () => window.API_BASE || (/onrender\.com$|neutrix/i.test(location.hostname) && location.protocol === 'https:' ? '' : 'https://neutrix-health.onrender.com');
    let device = null, call = null, state = 'idle', t0 = 0, timer = null, muted = false, quality = 3, wrap = null, mini = false, statusCache = null;

    const css = `
    .nxc2-wrap { position: fixed; inset: 0; z-index: 10900; display: grid; place-items: center; padding: 16px; background: rgba(5, 10, 20, .62); backdrop-filter: blur(6px); animation: nxc2F .2s ease both; }
    @keyframes nxc2F { from { opacity: 0; } }
    .nxc2 { position: relative; width: min(380px, 100%); border-radius: 30px; padding: 26px 22px 22px; text-align: center; color: #fff; overflow: hidden; font-family: Inter, system-ui, sans-serif;
        background: radial-gradient(120% 80% at 50% 0%, #134e4a 0%, #0b1220 60%), #0b1220; box-shadow: 0 40px 90px rgba(0, 0, 0, .55), inset 0 0 0 1px rgba(255, 255, 255, .06); animation: nxc2I .35s cubic-bezier(.2, .9, .3, 1.15) both; }
    @keyframes nxc2I { from { opacity: 0; transform: translateY(16px) scale(.96); } }
    .nxc2 .x { position: absolute; top: 12px; right: 12px; width: 38px; height: 38px; border-radius: 12px; border: 0; background: rgba(255, 255, 255, .08); color: #fff; cursor: pointer; font-size: 16px; }
    .nxc2 .min { right: 56px; }
    .nxc2 .av { position: relative; width: 112px; height: 112px; margin: 12px auto 14px; border-radius: 50%; display: grid; place-items: center; font-size: 46px;
        background: radial-gradient(circle at 35% 30%, #5eead4, #0d9488 55%, #134e4a); box-shadow: 0 12px 30px rgba(13, 148, 136, .45); }
    .nxc2 .av i { position: absolute; inset: 0; border-radius: 50%; border: 2px solid rgba(94, 234, 212, .55); opacity: 0; }
    .nxc2[data-s="connecting"] .av i, .nxc2[data-s="ringing"] .av i { animation: nxc2Ring 2s ease-out infinite; }
    .nxc2 .av i:nth-child(2) { animation-delay: .65s !important; } .nxc2 .av i:nth-child(3) { animation-delay: 1.3s !important; }
    @keyframes nxc2Ring { 0% { transform: scale(1); opacity: .9; } 100% { transform: scale(1.9); opacity: 0; } }
    .nxc2[data-s="live"] .av { box-shadow: 0 0 0 calc(var(--lvl, 0) * 26px) rgba(94, 234, 212, .18), 0 12px 30px rgba(13, 148, 136, .45); transition: box-shadow .08s linear; }
    .nxc2 h3 { margin: 0; font: 800 21px Inter, system-ui, sans-serif; color: #fff; }
    .nxc2 .st { margin: 6px 0 0; font-size: 14px; color: #99f6e4; min-height: 20px; font-variant-numeric: tabular-nums; }
    .nxc2 .st b { font-weight: 800; color: #fff; }
    .nxc2 .q { display: inline-flex; gap: 2px; align-items: flex-end; height: 14px; margin-left: 8px; vertical-align: middle; }
    .nxc2 .q span { width: 4px; border-radius: 2px; background: rgba(255, 255, 255, .25); }
    .nxc2 .q span:nth-child(1) { height: 5px; } .nxc2 .q span:nth-child(2) { height: 9px; } .nxc2 .q span:nth-child(3) { height: 14px; }
    .nxc2 .q.q1 span:nth-child(1), .nxc2 .q.q2 span:nth-child(-n+2), .nxc2 .q.q3 span { background: #5eead4; }
    .nxc2 .wave { display: flex; align-items: center; justify-content: center; gap: 4px; height: 36px; margin: 16px 0 6px; }
    .nxc2 .wave span { width: 5px; border-radius: 3px; background: linear-gradient(#5eead4, #6366f1); height: 6px; transition: height .08s linear; }
    .nxc2 .note { margin: 10px 0 0; font-size: 12.5px; color: rgba(255, 255, 255, .6); line-height: 1.5; }
    .nxc2 .row { display: flex; justify-content: center; gap: 16px; margin-top: 18px; flex-wrap: wrap; }
    .nxc2 .b { display: grid; justify-items: center; gap: 6px; font-size: 12px; color: rgba(255, 255, 255, .75); background: none; border: 0; cursor: pointer; font-family: inherit; }
    .nxc2 .b i { width: 58px; height: 58px; border-radius: 50%; display: grid; place-items: center; font-style: normal; font-size: 23px; background: rgba(255, 255, 255, .1); transition: transform .12s, background .2s; }
    .nxc2 .b:hover i { transform: scale(1.06); } .nxc2 .b.on i { background: #fff; color: #0b1220; }
    .nxc2 .b.go i { width: 70px; height: 70px; font-size: 28px; background: linear-gradient(135deg, #22c55e, #15803d); box-shadow: 0 10px 26px rgba(34, 197, 94, .45); animation: nxc2Pulse 1.8s ease-in-out infinite; }
    @keyframes nxc2Pulse { 50% { box-shadow: 0 10px 26px rgba(34, 197, 94, .45), 0 0 0 12px rgba(34, 197, 94, .12); } }
    .nxc2 .b.end i { width: 70px; height: 70px; font-size: 28px; background: linear-gradient(135deg, #ef4444, #b91c1c); box-shadow: 0 10px 26px rgba(239, 68, 68, .45); transform: rotate(135deg); }
    .nxc2 .pad { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin: 14px auto 0; max-width: 240px; }
    .nxc2 .pad[hidden] { display: none; }
    .nxc2 .pad button { height: 50px; border-radius: 16px; border: 0; background: rgba(255, 255, 255, .08); color: #fff; font: 700 20px Inter, sans-serif; cursor: pointer; }
    .nxc2 .err { margin-top: 14px; padding: 10px 12px; border-radius: 14px; background: rgba(239, 68, 68, .15); color: #fecaca; font-size: 13.5px; line-height: 1.45; }
    .nxc2-pill { position: fixed; z-index: 10900; left: 50%; top: calc(12px + env(safe-area-inset-top, 0px)); transform: translateX(-50%); display: flex; align-items: center; gap: 10px;
        padding: 8px 8px 8px 16px; border-radius: 99px; background: #0b1220; color: #fff; font: 700 14px Inter, system-ui, sans-serif; box-shadow: 0 14px 34px rgba(0, 0, 0, .4); cursor: pointer; }
    html.nx-app-ui .nxc2-pill { top: calc(64px + env(safe-area-inset-top, 0px)); }
    .nxc2-pill .dot { width: 10px; height: 10px; border-radius: 50%; background: #22c55e; box-shadow: 0 0 0 4px rgba(34, 197, 94, .25); }
    .nxc2-pill button { width: 36px; height: 36px; border-radius: 50%; border: 0; background: #ef4444; color: #fff; cursor: pointer; font-size: 16px; }
    .nx-call-btn { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 16px; border-radius: 14px; border: 0; cursor: pointer; color: #fff;
        font: 800 14px Inter, system-ui, sans-serif; background: linear-gradient(135deg, #22c55e, #0d9488); box-shadow: 0 8px 20px rgba(13, 148, 136, .3); }
    .nx-call-btn .ph { display: inline-block; animation: nxc2Wig 2.6s ease-in-out infinite; }
    @keyframes nxc2Wig { 0%, 70%, 100% { transform: rotate(0); } 75%, 85% { transform: rotate(-14deg); } 80%, 90% { transform: rotate(14deg); } }
    @media (prefers-reduced-motion: reduce) { .nxc2 *, .nx-call-btn .ph { animation: none !important; } }`;
    function addCss() { if (document.getElementById('nxc2Css')) return; const s = document.createElement('style'); s.id = 'nxc2Css'; s.textContent = css; document.head.appendChild(s); }

    async function status() {
        if (statusCache && Date.now() - statusCache.at < 60000) return statusCache;
        try { const r = await fetch(base() + '/api/call/status'); const j = await r.json(); statusCache = { ...j, at: Date.now() }; } catch (e) { statusCache = { enabled: false, offline: true, at: Date.now() }; }
        return statusCache;
    }
    function loadSdk() {
        if (window.Twilio && Twilio.Device) return Promise.resolve();
        return new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'vendor/twilio/twilio.min.js?v=2.19.1'; s.onload = res; s.onerror = () => rej(new Error('sdk')); document.head.appendChild(s); });
    }
    function me() {
        let name = '', email = '';
        try { const p = JSON.parse(localStorage.getItem('neutrix_hospital_profile') || '{}') || {}; name = p.patientName || ''; email = p.patientEmail || ''; } catch (e) {}
        try { email = email || localStorage.getItem('neutrix_user_email') || ''; } catch (e) {}
        return { name: name && name !== 'Not provided' ? name : '', email };
    }
    const fmt = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

    function render(err) {
        addCss();
        if (mini && call && state === 'live') return renderPill();
        document.querySelectorAll('.nxc2-pill').forEach(e => e.remove());
        if (!wrap) { wrap = document.createElement('div'); wrap.className = 'nxc2-wrap'; document.body.appendChild(wrap); wrap.addEventListener('click', onClick); }
        const s = state;
        const label = { idle: L('Talk to the Neutrix team', 'ന്യൂട്രിക്സ് ടീമുമായി സംസാരിക്കുക'), connecting: L('Connecting…', 'ബന്ധിപ്പിക്കുന്നു…'), ringing: L('Ringing…', 'റിംഗ് ചെയ്യുന്നു…'),
            live: `<b>${fmt(Math.floor((Date.now() - t0) / 1000))}</b><span class="q q${quality}" title="${esc(L('Call quality', 'കോൾ നിലവാരം'))}"><span></span><span></span><span></span></span>`, ended: L('Call ended', 'കോൾ അവസാനിച്ചു') }[s];
        wrap.innerHTML = `<div class="nxc2" data-s="${s}" role="dialog" aria-modal="true" aria-label="${esc(L('Customer care call', 'കസ്റ്റമർ കെയർ കോൾ'))}">
            ${s === 'live' ? `<button type="button" class="x min" data-a="min" aria-label="${esc(L('Shrink', 'ചെറുതാക്കുക'))}">▾</button>` : ''}
            ${s === 'connecting' || s === 'ringing' || s === 'live' ? '' : `<button type="button" class="x" data-a="close" aria-label="${esc(L('Close', 'അടയ്ക്കുക'))}">✕</button>`}
            <div class="av"><i></i><i></i><i></i>🎧</div>
            <h3>${esc(L('Neutrix customer care', 'ന്യൂട്രിക്സ് കസ്റ്റമർ കെയർ'))}</h3>
            <p class="st" aria-live="polite">${s === 'live' ? label : esc(label)}</p>
            ${s === 'live' ? `<div class="wave" aria-hidden="true">${'<span></span>'.repeat(15)}</div>` : ''}
            ${s === 'idle' ? `<p class="note">${esc(L('You talk through this device (allow the microphone). Free for you: no phone number or SIM needed.', 'ഈ ഉപകരണത്തിലൂടെ സംസാരിക്കാം (മൈക്രോഫോൺ അനുവദിക്കുക). ഫോൺ നമ്പറോ സിമ്മോ വേണ്ട.'))}${statusCache && statusCache.hours ? '<br>🕘 ' + esc(statusCache.hours) : ''}</p>` : ''}
            ${err ? `<div class="err">${esc(err)}</div>` : ''}
            <div class="row">${s === 'idle' || s === 'ended'
                ? `<button type="button" class="b go" data-a="call"><i>📞</i>${esc(s === 'ended' ? L('Call again', 'വീണ്ടും വിളിക്കുക') : L('Call now', 'ഇപ്പോൾ വിളിക്കുക'))}</button>`
                : `<button type="button" class="b${muted ? ' on' : ''}" data-a="mute" ${s === 'live' ? '' : 'disabled'}><i>${muted ? '🔇' : '🎙️'}</i>${esc(muted ? L('Unmute', 'അൺമ്യൂട്ട്') : L('Mute', 'മ്യൂട്ട്'))}</button>
                   <button type="button" class="b end" data-a="end"><i>📞</i>${esc(L('End', 'അവസാനിപ്പിക്കുക'))}</button>
                   <button type="button" class="b" data-a="pad" ${s === 'live' ? '' : 'disabled'}><i>⌨️</i>${esc(L('Keypad', 'കീപാഡ്'))}</button>`}</div>
            <div class="pad" hidden>${['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map(k => `<button type="button" data-k="${k}">${k}</button>`).join('')}</div></div>`;
    }
    function renderPill() {
        if (wrap) { wrap.remove(); wrap = null; }
        let p = document.querySelector('.nxc2-pill');
        if (!p) {
            p = document.createElement('div'); p.className = 'nxc2-pill'; p.setAttribute('role', 'status');
            p.innerHTML = `<span class="dot"></span><span>🎧 ${esc(L('Customer care', 'കസ്റ്റമർ കെയർ'))} · <b class="t"></b></span><button type="button" aria-label="${esc(L('End call', 'കോൾ അവസാനിപ്പിക്കുക'))}">✕</button>`;
            p.addEventListener('click', e => { if (e.target.closest('button')) { hang(); return; } mini = false; render(); });
            document.body.appendChild(p);
        }
        p.querySelector('.t').textContent = fmt(Math.floor((Date.now() - t0) / 1000));   // only the time changes (the End button stays put)
    }
    function tick() { if (state === 'live') { if (mini) renderPill(); else { const st = wrap && wrap.querySelector('.st b'); if (st) st.textContent = fmt(Math.floor((Date.now() - t0) / 1000)); } } }

    async function place() {
        state = 'connecting'; muted = false; render();
        try {
            const s = await status();
            if (!s.enabled) throw new Error(s.offline ? L('No internet connection.', 'ഇന്റർനെറ്റ് ഇല്ല.') : L('Calls aren\'t available right now. Please use "Report a problem" instead.', 'ഇപ്പോൾ കോൾ ലഭ്യമല്ല. "പ്രശ്നം അറിയിക്കുക" ഉപയോഗിക്കുക.'));
            try { const st = await navigator.mediaDevices.getUserMedia({ audio: true }); st.getTracks().forEach(t => t.stop()); }
            catch (e) { throw new Error(L('Please allow the microphone to talk to us.', 'സംസാരിക്കാൻ മൈക്രോഫോൺ അനുവദിക്കുക.')); }
            await loadSdk();
            const who = me();
            const headers = { 'Content-Type': 'application/json' };
            try { if (window.NeutrixCloud) { const { auth } = await NeutrixCloud.init(); if (auth.currentUser) headers.Authorization = 'Bearer ' + await auth.currentUser.getIdToken(); } } catch (e) {}
            const r = await fetch(base() + '/api/call/token', { method: 'POST', headers, body: JSON.stringify(who) });
            const j = await r.json();
            if (!j.ok) throw new Error(j.message || L('Could not start the call.', 'കോൾ തുടങ്ങാനായില്ല.'));
            if (device) try { device.destroy(); } catch (e) {}
            device = new Twilio.Device(j.token, { codecPreferences: ['opus', 'pcmu'], closeProtection: L('A call is in progress. Leave anyway?', 'കോൾ നടക്കുന്നു. പോകണോ?') });
            device.on('error', e => fail(e && e.message));
            call = await device.connect({ params: { name: who.name || 'a Neutrix user', email: who.email || '' } });
            call.on('ringing', () => { state = 'ringing'; render(); });
            call.on('accept', () => { state = 'live'; t0 = Date.now(); clearInterval(timer); timer = setInterval(tick, 1000); render(); });
            call.on('volume', (inp, out) => {
                if (state !== 'live' || mini || !wrap) return;
                const lvl = Math.min(1, Math.max(inp, out) * 3);
                const box = wrap.querySelector('.nxc2'); if (box) box.style.setProperty('--lvl', lvl.toFixed(2));
                wrap.querySelectorAll('.wave span').forEach((b, i) => { b.style.height = Math.max(6, Math.round((Math.sin(Date.now() / 120 + i) * .35 + .65) * lvl * 36)) + 'px'; });
            });
            call.on('sample', smp => { const mos = smp && smp.mos; if (mos) { const q = mos > 4 ? 3 : mos > 3.5 ? 2 : 1; if (q !== quality) { quality = q; const el = wrap && wrap.querySelector('.q'); if (el) el.className = 'q q' + q; } } });
            call.on('disconnect', () => ended());
            call.on('cancel', () => ended());
            call.on('reject', () => ended(L('Nobody could take the call. Please try again later.', 'ഇപ്പോൾ ആരും എടുത്തില്ല. പിന്നീട് ശ്രമിക്കുക.')));
            call.on('error', e => fail(e && e.message));
            if (state === 'connecting') { state = 'ringing'; render(); }
        } catch (e) { fail(e.message); }
    }
    function ended(msg) {
        clearInterval(timer); timer = null;
        const was = state;
        state = 'ended'; call = null; mini = false;
        document.querySelectorAll('.nxc2-pill').forEach(e => e.remove());
        render(msg || (was === 'live' ? '' : L('The call couldn\'t be connected.', 'കോൾ ബന്ധിപ്പിക്കാനായില്ല.')));
    }
    function fail(m) { clearInterval(timer); timer = null; try { call && call.disconnect(); } catch (e) {} call = null; state = 'ended'; mini = false; render(m || L('The call couldn\'t be connected.', 'കോൾ ബന്ധിപ്പിക്കാനായില്ല.')); }
    function hang() { try { call && call.disconnect(); } catch (e) {} if (!call) ended(); }
    function close() { if (call) return; if (wrap) { wrap.remove(); wrap = null; } state = 'idle'; }
    function onClick(e) {
        if (e.target === wrap && !call) return close();
        const b = e.target.closest('[data-a],[data-k]');
        if (!b) return;
        if (b.dataset.k) { try { call && call.sendDigits(b.dataset.k); } catch (x) {} return; }
        const a = b.dataset.a;
        if (a === 'close') close();
        if (a === 'call') place();
        if (a === 'end') hang();
        if (a === 'mute' && call) { muted = !muted; call.mute(muted); render(); }
        if (a === 'pad') { const p = wrap.querySelector('.pad'); p.hidden = !p.hidden; }
        if (a === 'min') { mini = true; renderPill(); }
    }
    async function open() {
        if (call) { mini = false; return render(); }
        state = 'idle'; render();
        await status(); if (state === 'idle') render();
    }
    document.addEventListener('click', e => { const b = e.target.closest('[data-nx-call]'); if (b) { e.preventDefault(); open(); } });
    if (document.head) addCss(); else document.addEventListener('DOMContentLoaded', addCss);
    window.NxCall = { open, status };
})();
