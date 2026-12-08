// =====================================================
// nx-perms.js: the first time someone opens Neutrix (website, phone website or Android app), one friendly
// screen asks for everything Neutrix uses, each with the reason: notifications, location, camera, microphone.
// "Allow all" asks for each in turn. Shown once (nxPermsShown); open again any time with NxPerms.open().
// Pages inside the Flutter app don't show it: the Flutter app asks for these itself.
// =====================================================
(function () {
    if (window.NxPerms) return;
    const T = {
        English: { title: 'Set up Neutrix', sub: 'Neutrix works best with these. Your browser or phone will ask you for each one. You can change them later in Settings.',
            notif: ['Notifications', 'Medicine reminders, and a loud alert if someone in your family presses Distress'],
            loc: ['Location', 'Weather and air alerts for your town, and your live map if you press Distress'],
            cam: ['Camera', 'Photograph reports and medicine strips'], mic: ['Microphone', 'Talk to Emma with your voice'],
            sms: ['SMS', 'No internet when you press Distress? Your location goes to your trusted person by SMS'],
            allow: 'Allow', all: 'Allow all', ok: 'Allowed', no: 'Blocked', done: 'Done', later: 'Not now',
            blocked: 'Blocked? Click the lock or settings icon next to the web address (or on a phone: Settings → Apps → Neutrix Health → Permissions) and turn it on.' },
        Malayalam: { title: 'Neutrix സജ്ജമാക്കുക', sub: 'ഇവ ഉണ്ടെങ്കിൽ Neutrix നന്നായി പ്രവർത്തിക്കും. ഓരോന്നിനും ബ്രൗസറോ ഫോണോ ചോദിക്കും. പിന്നീട് Settings-ൽ മാറ്റാം.',
            notif: ['അറിയിപ്പുകൾ', 'മരുന്ന് ഓർമ്മപ്പെടുത്തൽ, കുടുംബത്തിൽ ആരെങ്കിലും ഡിസ്ട്രസ് അമർത്തിയാൽ ഉച്ചത്തിലുള്ള അലേർട്ട്'],
            loc: ['ലൊക്കേഷൻ', 'നിങ്ങളുടെ പട്ടണത്തിലെ കാലാവസ്ഥ, വായു മുന്നറിയിപ്പുകൾ, ഡിസ്ട്രസ് അമർത്തിയാൽ ലൈവ് മാപ്പ്'],
            cam: ['ക്യാമറ', 'റിപ്പോർട്ടുകളുടെയും മരുന്നുകളുടെയും ഫോട്ടോ'], mic: ['മൈക്രോഫോൺ', 'എമ്മയോട് ശബ്ദത്തിൽ സംസാരിക്കാൻ'],
            sms: ['SMS', 'ഡിസ്ട്രസ് അമർത്തുമ്പോൾ ഇന്റർനെറ്റ് ഇല്ലെങ്കിൽ ലൊക്കേഷൻ SMS ആയി വിശ്വസ്ത വ്യക്തിക്ക് പോകും'],
            allow: 'അനുവദിക്കുക', all: 'എല്ലാം അനുവദിക്കുക', ok: 'അനുവദിച്ചു', no: 'തടഞ്ഞു', done: 'കഴിഞ്ഞു', later: 'പിന്നീട്',
            blocked: 'തടഞ്ഞോ? വെബ് വിലാസത്തിനടുത്തുള്ള ലോക്ക് ഐക്കൺ (ഫോണിൽ: Settings → Apps → Neutrix Health → Permissions) വഴി ഓൺ ചെയ്യുക.' }
    };
    const t = k => (T[window.neutrixLang] || T.English)[k];
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const smsKit = () => window.NxNative && NxNative.sms && NxNative.sms.available;
    const KEYS = ['notif', 'loc', 'cam', 'mic'];
    const ICON = { notif: '🔔', loc: '📍', cam: '📷', mic: '🎙️', sms: '✉️' };

    const mem = k => { try { return localStorage.getItem('nxPerm_' + k); } catch (e) { return null; } };
    const save = (k, v) => { try { localStorage.setItem('nxPerm_' + k, v); } catch (e) {} };
    const LN = () => window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.LocalNotifications;

    async function state(k) {
        try {
            if (k === 'sms') return (await NxNative.sms.allowed()) ? 'granted' : mem(k) === 'denied' ? 'denied' : 'prompt';
            if (k === 'notif') {
                if (LN()) return (await LN().checkPermissions()).display === 'granted' ? 'granted' : mem(k) === 'denied' ? 'denied' : 'prompt';
                return window.Notification ? (Notification.permission === 'default' ? 'prompt' : Notification.permission) : 'denied';
            }
            const name = { loc: 'geolocation', cam: 'camera', mic: 'microphone' }[k];
            if (navigator.permissions && navigator.permissions.query) {
                const st = (await navigator.permissions.query({ name })).state;
                if (st !== 'prompt') return st;
            }
        } catch (e) {}
        return mem(k) || 'prompt';
    }
    async function ask(k) {
        try {
            if (k === 'sms') return await NxNative.sms.ask();
            if (k === 'notif') {
                const ok = LN() ? (await LN().requestPermissions()).display === 'granted'
                    : window.Notification ? (await Notification.requestPermission()) === 'granted' : false;
                if (ok && window.NxNative && NxNative.reminders) NxNative.reminders.set(true);
                if (ok && window.NxWebPush) NxWebPush.setup(true);
                return ok;
            }
            if (k === 'loc') {
                if (window.NxEnv && NxEnv.useLocation) { await NxEnv.useLocation(); return true; }
                await new Promise((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, { timeout: 15000, maximumAge: 3600000 }));
                return true;
            }
            const stream = await navigator.mediaDevices.getUserMedia(k === 'cam' ? { video: true } : { audio: true });
            stream.getTracks().forEach(tr => tr.stop());
            return true;
        } catch (e) { return false; }
    }

    const css = `
    .nxp-wrap { position: fixed; inset: 0; z-index: 9000; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(2, 10, 12, 0); transition: background .25s; }
    .nxp-wrap.open { background: rgba(2, 10, 12, .6); }
    .nxp { width: min(460px, 100%); max-height: 92vh; overflow-y: auto; box-sizing: border-box; padding: 20px 18px 18px; border-radius: 26px;
        background: var(--card-bg, #fff); color: var(--text-primary, #0b2a2c); box-shadow: 0 24px 60px rgba(0, 0, 0, .35); transform: translateY(24px) scale(.98); opacity: 0; transition: transform .3s, opacity .3s; }
    .nxp-wrap.open .nxp { transform: none; opacity: 1; }
    .nxp h2 { margin: 0 4px 4px; font: 800 23px/1.15 'Bricolage Grotesque', Inter, system-ui, sans-serif; }
    .nxp > p { margin: 0 4px 14px; color: var(--text-muted, #5f7f7e); font-size: 14.5px; line-height: 1.45; }
    .nxp-row { display: grid; grid-template-columns: 44px minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 12px; border-radius: 18px; background: var(--pill-bg, #e7f2ef); margin-bottom: 10px; }
    .nxp-ic { width: 44px; height: 44px; border-radius: 14px; display: grid; place-items: center; font-size: 22px; background: var(--card-bg, #fff); }
    .nxp-row b { display: block; font-size: 15px; } .nxp-row small { display: block; color: var(--text-muted, #5f7f7e); font-size: 12.5px; line-height: 1.35; margin-top: 2px; }
    .nxp-btn { min-height: 40px; padding: 0 16px; border-radius: 999px; border: 1.5px solid #0c9b80; background: transparent; color: #0c9b80; font: 800 13.5px Inter, system-ui, sans-serif; white-space: nowrap; cursor: pointer; }
    .nxp-btn.ok { background: #0c9b80; color: #fff; } .nxp-btn.no { border-color: #e5484d; color: #e5484d; }
    .nxp-note { font-size: 12.5px; color: var(--text-muted, #5f7f7e); margin: 4px 4px 12px; min-height: 1em; }
    .nxp-all { width: 100%; height: 52px; border-radius: 999px; border: 0; background: #ffb547; color: #2a1800; font: 800 16px Inter, system-ui, sans-serif; cursor: pointer; }
    .nxp-later { width: 100%; height: 44px; margin-top: 8px; border-radius: 999px; border: 0; background: transparent; color: var(--text-muted, #5f7f7e); font: 700 14.5px Inter, system-ui, sans-serif; cursor: pointer; }
    @media (max-width: 600px) { .nxp-wrap { align-items: flex-end; padding: 0; } .nxp { border-radius: 26px 26px 0 0; padding-bottom: calc(18px + env(safe-area-inset-bottom, 0px)); } }`;

    async function open() {
        if (document.querySelector('.nxp-wrap')) return;
        if (smsKit() && !KEYS.includes('sms')) KEYS.push('sms');      // the Android app can also send the Distress SMS by itself
        if (!document.getElementById('nxpCss')) { const s = document.createElement('style'); s.id = 'nxpCss'; s.textContent = css; document.head.appendChild(s); }
        const wrap = document.createElement('div');
        wrap.className = 'nxp-wrap';
        wrap.innerHTML = `<div class="nxp" role="dialog" aria-modal="true" aria-labelledby="nxpT">
            <h2 id="nxpT">${esc(t('title'))}</h2><p>${esc(t('sub'))}</p>
            ${KEYS.map(k => `<div class="nxp-row" data-k="${k}"><span class="nxp-ic" aria-hidden="true">${ICON[k]}</span>
                <span><b>${esc(t(k)[0])}</b><small>${esc(t(k)[1])}</small></span><button type="button" class="nxp-btn">${esc(t('allow'))}</button></div>`).join('')}
            <p class="nxp-note" aria-live="polite"></p>
            <button type="button" class="nxp-all">${esc(t('all'))}</button>
            <button type="button" class="nxp-later">${esc(t('later'))}</button></div>`;
        document.body.appendChild(wrap);
        requestAnimationFrame(() => wrap.classList.add('open'));
        const row = k => wrap.querySelector(`[data-k="${k}"]`);
        const mark = (k, st) => {
            const b = row(k).querySelector('.nxp-btn');
            b.className = 'nxp-btn' + (st === 'granted' ? ' ok' : st === 'denied' ? ' no' : '');
            b.textContent = st === 'granted' ? '✓ ' + t('ok') : st === 'denied' ? t('no') : t('allow');
        };
        const states = {};
        const refresh = async () => {
            for (const k of KEYS) { states[k] = await state(k); mark(k, states[k]); }
            const all = KEYS.every(k => states[k] === 'granted');
            wrap.querySelector('.nxp-all').textContent = all ? t('done') : t('all');
            wrap.querySelector('.nxp-later').hidden = all;
        };
        refresh();
        const close = () => { try { localStorage.setItem('nxPermsShown', '1'); } catch (e) {} wrap.classList.remove('open'); setTimeout(() => wrap.remove(), 300); };
        const one = async k => {
            const ok = await ask(k);
            save(k, ok ? 'granted' : 'denied');
            states[k] = ok ? 'granted' : 'denied';
            mark(k, states[k]);
            if (!ok) wrap.querySelector('.nxp-note').textContent = t('blocked');
            if (ok && k === 'loc' && window.NxEnv) { const box = document.getElementById('dashEnv'); if (box) NxEnv.render(box, { compact: true }, true); }
            return ok;
        };
        let busy = false;
        wrap.addEventListener('click', async e => {
            if (busy) return;
            if (e.target === wrap || e.target.closest('.nxp-later')) { close(); return; }
            if (e.target.closest('.nxp-all')) {
                if (KEYS.every(k => states[k] === 'granted')) { close(); return; }
                busy = true;
                // notifications first (browsers want a fresh tap for that one), then the others one after another
                for (const k of KEYS) if (states[k] !== 'granted') await one(k);
                busy = false;
                await refresh();
                if (KEYS.every(k => states[k] === 'granted')) setTimeout(close, 700);
                return;
            }
            const r = e.target.closest('.nxp-row');
            if (r && e.target.closest('.nxp-btn') && states[r.dataset.k] !== 'granted') { busy = true; await one(r.dataset.k); busy = false; await refresh(); }
        });
    }

    // First time on an app page (signed in): ask once
    function maybe() {
        if (window.NX_EMBED || window.NX_DEMO) return;
        let shown = false; try { shown = !!localStorage.getItem('nxPermsShown'); } catch (e) {}
        if (shown) return;
        if (/(^\/$|home\.html$|signin\.html$|distress\.html$|emergency\.html$|get-app\.html$|privacy-policy\.html$|demo\.html$|offline\.html$)/.test(location.pathname)) return;
        const go = () => setTimeout(open, 900);
        if (window.NxAppUI && NxAppUI.introPlaying) document.addEventListener('nx:introdone', go, { once: true }); else go();
    }
    window.NxPerms = { open, state, ask };
    if (document.readyState === 'complete') maybe(); else addEventListener('load', maybe);
})();
