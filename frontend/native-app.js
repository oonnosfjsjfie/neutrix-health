// =====================================================
// native-app.js — makes the website behave like a real app inside the Neutrix Android app.
// Does nothing in a normal browser.
//
// Inside the app (Capacitor):
// - Downloads (PDF reports, calendar files) are saved on the phone and opened with the right app.
// - Links to other sites (Google Calendar, Gmail...) open in an in-app browser window.
// - The phone's Back button closes pop-ups, goes back a page, or leaves the app on the first page.
// - Google sign-in uses the phone's own Google account picker (Google blocks its web window in apps).
// =====================================================
(function () {
    const C = window.Capacitor;
    const isApp = !!(C && typeof C.isNativePlatform === 'function' && C.isNativePlatform());
    const P = (C && C.Plugins) || {};

    // ---------- Google sign-in (used by signin.js) ----------
    async function googleIdToken() {
        const FA = P.FirebaseAuthentication;
        if (!FA) throw { code: 'neutrix/google-not-ready' };
        let result;
        try {
            // forget the last Google account so the phone always asks which account to use
            try { await FA.signOut(); } catch (e) {}
            result = await FA.signInWithGoogle({ skipNativeAuth: true });
        } catch (e) {
            const msg = String((e && (e.message || e.code)) || e);
            if (/cancel/i.test(msg)) throw { code: 'neutrix/cancelled' };
            console.warn('[app] Google sign-in', msg);
            throw { code: 'neutrix/google-not-ready', message: msg };
        }
        const token = result && result.credential && result.credential.idToken;
        if (!token) throw { code: 'neutrix/google-not-ready' };
        return token;
    }

    // Bundled app: the pages come from inside the APK (https://localhost), not from the website.
    // Server calls and links people share must still point to the real website.
    const PUBLIC = 'https://neutrix-health.onrender.com';
    const bundled = isApp && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !location.port;
    window.NX_BUNDLED = bundled;
    if (bundled) window.NX_PUBLIC_BASE = PUBLIC + '/';

    // ---------- Inside the Neutrix Flutter app (a page shown in its WebView, e.g. 3D View, exercise coach) ----------
    // The Flutter app puts the person's data in this page's storage first, so no sign-in or cloud sync happens here.
    // Every change the page saves is sent back to the app (which keeps and syncs it), and the coach's voice is
    // spoken by the phone (a WebView has no speech of its own).
    let embed = false;
    try {
        if (/[?&]embed=flutter\b/.test(location.search)) sessionStorage.setItem('nxEmbed', '1');
        embed = sessionStorage.getItem('nxEmbed') === '1' && !!window.NxFlutter;
    } catch (e) {}
    window.NX_EMBED = embed;
    // The Flutter app serves these pages from inside the APK (http://127.0.0.1): works offline, with the 3D
    // library and the coach's body-tracking model bundled too. Server calls still go to the live website.
    const local = embed && location.hostname === '127.0.0.1';
    window.NX_LOCAL = local;
    if (local) window.NX_PUBLIC_BASE = PUBLIC + '/';
    // The whole Flutter app is these pages ("shell"): the app bar, tabs and Emma stay, exactly like the main app,
    // and phone features (notifications, reminders, lock, updates, files, Emma's mic and voice) go through Flutter.
    let shell = false;
    try {
        if (/[?&]shell=1\b/.test(location.search)) sessionStorage.setItem('nxShell', '1');
        shell = embed && sessionStorage.getItem('nxShell') === '1';
    } catch (e) {}
    window.NX_SHELL = shell;
    if (embed) {
        document.documentElement.classList.add('nx-embed');
        if (shell) document.documentElement.classList.add('nx-shell');
        const send = o => { try { NxFlutter.postMessage(JSON.stringify(o)); } catch (e) {} };
        const proto = Storage.prototype, set = proto.setItem, rm = proto.removeItem;
        proto.setItem = function (k, v) { set.apply(this, arguments); if (this === localStorage && /^neutrix/i.test(k)) send({ set: String(k), v: String(v) }); };
        proto.removeItem = function (k) { rm.apply(this, arguments); if (this === localStorage && /^neutrix/i.test(k)) send({ remove: String(k) }); };
        // A change that came from another device (synced by the Flutter app): put it in without sending it back
        window.NxFlutterSet = (k, v) => {
            try {
                const old = localStorage.getItem(k);
                if (v === null) rm.call(localStorage, k); else set.call(localStorage, k, v);
                dispatchEvent(new StorageEvent('storage', { key: k, oldValue: old, newValue: v }));
            } catch (e) {}
        };
        window.NxFlutterSay = (text, lang) => send({ say: String(text || ''), lang: lang || 'en-IN' });
        // Calls that need an answer from the phone: NxFlutterCall('name', {...}) -> Promise
        const calls = {}; let seq = 0;
        window.NxFlutterCall = (call, args) => new Promise((res, rej) => { const id = ++seq; calls[id] = { res, rej }; send({ call, id, args: args || {} }); });
        window.NxFlutterReply = (id, ok, val) => { const c = calls[id]; if (!c) return; delete calls[id]; if (ok) c.res(val); else c.rej(new Error(String(val || 'failed'))); };
        // Emma's mic and voice, and links to other apps, go through the Flutter app (every page inside it)
        const F = window.NxFlutterCall;
        window.NxFlutterPlugins = {
            SpeechRecognition: {
                requestPermissions: async () => ({ speechRecognition: (await F('micPermission')) ? 'granted' : 'denied' }),
                start: async o => ({ matches: [String((await F('listen', { language: (o && o.language) || 'en-IN' })) || '')] }),
                stop: () => F('stopListen').catch(() => {})
            },
            TextToSpeech: {
                speak: o => F('speak', { text: (o && o.text) || '', lang: (o && o.lang) || 'en-IN' }),
                stop: () => F('stopSpeak').catch(() => {}),
                getSupportedVoices: async () => ({ voices: [] })
            }
        };
        window.open = url => { if (url) F('open', { url: String(new URL(url, location.href)) }).catch(() => {}); return null; };
        // PDFs and other files the pages make: open them on the phone (a WebView can't download)
        const toB64f = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(blob); });
        const saveFile = async a => {
            try {
                const blob = await fetch(a.href).then(r => r.blob());
                await F('openFile', { name: a.download || 'neutrix-file', b64: await toB64f(blob) });
            } catch (e) { console.warn('[app] file', e); }
        };
        const isFileLink = a => a && a.download && /^(blob:|data:)/.test(a.href || '');
        const origClick = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = function () { if (isFileLink(this)) { saveFile(this); return; } return origClick.apply(this, arguments); };
        document.addEventListener('click', e => { const a = e.target && e.target.closest && e.target.closest('a[download]'); if (isFileLink(a)) { e.preventDefault(); saveFile(a); } }, true);
        const css = document.createElement('style');
        css.textContent = shell ? '.nx-shell .site-footer{display:none!important}'
            : '.nx-embed .nx-appbar,.nx-embed .nx-tabbar,.nx-embed #nxAssistantOrb,.nx-embed .nxa-orb,.nx-embed .nxa-btn,.nx-embed #nxa-dock,.nx-embed .site-footer,.nx-embed .chat-fab{display:none!important}.nx-embed body{padding-top:0!important;padding-bottom:24px!important}';
        (document.head || document.documentElement).appendChild(css);
    }

    window.NxNative = { isApp, bundled, googleIdToken, embed, shell, savePushToken: t => savePushToken(t) };
    if (shell) flutterShell();
    if (!isApp) return;

    document.documentElement.classList.add('nx-app');

    // ---------- Downloads: save the file on the phone, then open or share it ----------
    const TYPES = { pdf: 'application/pdf', ics: 'text/calendar', csv: 'text/csv', png: 'image/png', jpg: 'image/jpeg', txt: 'text/plain' };
    function toBase64(blob) {
        return new Promise((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result).split(',')[1] || '');
            r.onerror = reject;
            r.readAsDataURL(blob);
        });
    }
    async function saveAndOpen(href, name) {
        try {
            const blob = await (await fetch(href)).blob();
            const fileName = (name || 'Neutrix_file').replace(/[\\/:*?"<>|]+/g, '_');
            const ext = (fileName.split('.').pop() || '').toLowerCase();
            const type = TYPES[ext] || blob.type || 'application/octet-stream';
            const saved = await P.Filesystem.writeFile({ path: fileName, data: await toBase64(blob), directory: 'CACHE' });
            try {
                if (!P.FileOpener) throw new Error('no opener');
                await P.FileOpener.open({ filePath: saved.uri, contentType: type, openWithDefault: true });
            } catch (e) {
                await P.Share.share({ title: fileName, url: saved.uri, dialogTitle: fileName });
            }
        } catch (e) {
            console.warn('[app] download', e);
            alertBar('Could not save the file. Please try again.');
        }
    }
    NxNative.shareFile = async (blob, name, text) => {
        try {
            const saved = await P.Filesystem.writeFile({ path: name, data: await toBase64(blob), directory: 'CACHE' });
            await P.Share.share({ title: name, text: text || '', url: saved.uri, dialogTitle: name });
        } catch (e) {
            if (!/cancel/i.test(String(e && e.message))) { console.warn('[app] share', e); alertBar('Could not share the file. Please try again.'); }
        }
    };
    const isFileLink = a => a && a.download && /^(blob:|data:)/.test(a.href || '');
    const origClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
        if (isFileLink(this)) { saveAndOpen(this.href, this.download); return; }
        return origClick.call(this);
    };
    const origDispatch = HTMLAnchorElement.prototype.dispatchEvent;
    HTMLAnchorElement.prototype.dispatchEvent = function (ev) {
        if (ev && ev.type === 'click' && isFileLink(this)) { saveAndOpen(this.href, this.download); return false; }
        return origDispatch.call(this, ev);
    };

    // ---------- Links to other sites open in an in-app browser window ----------
    const sameSite = url => { try { return new URL(url, location.href).origin === location.origin; } catch (e) { return true; } };
    function openOutside(url) {
        const u = new URL(url, location.href).href;
        if (/^https?:/i.test(u) && P.Browser) { P.Browser.open({ url: u }); return; }
        location.href = u;                                     // mailto:, tel: ... handled by the phone
    }
    const origOpen = window.open;
    window.open = function (url, target, features) {
        if (!url) return origOpen.call(window, url, target, features);
        if (sameSite(url)) { location.href = new URL(url, location.href).href; return null; }
        openOutside(url);
        return null;
    };
    document.addEventListener('click', e => {
        const a = e.target.closest && e.target.closest('a[href]');
        if (!a || e.defaultPrevented) return;
        if (isFileLink(a)) { e.preventDefault(); saveAndOpen(a.href, a.download); return; }
        const href = a.getAttribute('href') || '';
        if (/^(#|javascript:)/i.test(href)) return;
        if (!sameSite(a.href) || /^(mailto:|tel:)/i.test(href)) { e.preventDefault(); openOutside(a.href); return; }
        if (a.target === '_blank') { e.preventDefault(); location.href = a.href; }   // same site: stay in the app
    }, true);

    // ---------- Back button ----------
    function closeTopPopup() {
        if (window.NxCloseUpdate && NxCloseUpdate()) return true;
        if (window.NxAppUI && NxAppUI.closeSheet && NxAppUI.closeSheet()) return true;
        if (window.NxAppUI && NxAppUI.closeSOS && NxAppUI.closeSOS()) return true;
        if (window.NxAssistant && NxAssistant.isOpen && NxAssistant.isOpen()) { NxAssistant.close(); return true; }
        const np = document.querySelector('.nxn-panel.open');
        if (np) { const x = np.querySelector('[data-close], .nxn-x, button[aria-label]'); if (x) x.click(); else np.classList.remove('open'); return true; }
        const sel = '.vis-modal, .cal-modal, .nx-cam-modal, .nx-fb-modal';
        if (document.querySelector(sel)) {
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
            const still = document.querySelector(sel);
            if (still) { const x = still.querySelector('.vis-x, .cal-x, [data-close], .nx-cam-close, button[aria-label="Close"]'); if (x) x.click(); else still.remove(); }
            return true;
        }
        const menu = document.querySelector('.nx-acct-menu:not([hidden])');
        if (menu) { menu.hidden = true; return true; }
        const chat = document.querySelector('.chat-panel:not(.hidden)');
        const fab = document.querySelector('.chat-fab');
        if (chat && fab && getComputedStyle(chat).display !== 'none') { fab.click(); return true; }
        return false;
    }
    if (P.App && P.App.addListener) {
        P.App.addListener('backButton', ({ canGoBack }) => {
            if (closeTopPopup()) return;
            const first = /(issues\.html|^\/$)/.test(location.pathname) || !canGoBack;
            if (first) P.App.exitApp(); else history.back();
        });
    }

    // ---------- "Update available" message ----------
    // Each app build publishes "versionCode: N" in the GitHub release notes. When that number is higher than
    // this app's own build number, the user is asked to update: the button opens the download page
    // (get-app.html) in the phone's browser, which tells them to delete the old app and install the new one.
    const RELEASE_API = 'https://api.github.com/repos/oonnosfjsjfie/neutrix-health/releases/tags/android-latest';
    const GET_APP_URL = PUBLIC + '/get-app.html';
    const SNOOZE_KEY = 'nxUpdateSnooze';
    let checking = false;
    const lastCheckAt = () => +sessionStorage.getItem('nxApkCheck') || 0;
    // Returns 'new' | 'none' | 'offline' | 'error'. force = the user tapped "Check for updates".
    async function checkForUpdate(force) {
        if (!P.App || !P.App.getInfo) return 'error';
        if (!navigator.onLine) return 'offline';
        if (checking && !force) return 'busy';
        if (!force && Date.now() - lastCheckAt() < 30 * 60 * 1000) return 'skip';   // at most every 30 minutes
        checking = true;
        try { sessionStorage.setItem('nxApkCheck', String(Date.now())); } catch (e) {}
        try {
            const info = await P.App.getInfo();
            const mine = parseInt(info && info.build, 10);
            const rel = await fetch(RELEASE_API, { cache: 'no-store' }).then(r => r.ok ? r.json() : null);
            const m = rel && /versionCode:\s*(\d+)/.exec(rel.body || '');
            const latest = m ? parseInt(m[1], 10) : 0;
            const nameMatch = rel && /versionName:\s*([\w.]+)/.exec(rel.body || '');
            if (!rel || !latest) return 'error';
            if (!mine || latest <= mine) return 'none';
            let snooze = {};
            try { snooze = JSON.parse(sessionStorage.getItem(SNOOZE_KEY) || '{}'); } catch (e) {}
            if (!force && snooze.v === latest) return 'new';           // "Later" pressed for this version
            const apk = (rel.assets || []).find(a => /\.apk$/i.test(a.name));
            showUpdate(latest, nameMatch ? nameMatch[1] : '', apk && apk.browser_download_url);
            if (NxNative.notify) NxNative.notify({ id: 'apk|' + latest, icon: '⬆️', title: 'Update available' + (nameMatch ? ' · v' + nameMatch[1] : ''), text: 'A new version of Neutrix is ready. Tap Update in the app.' });
            return 'new';
        } catch (e) {
            console.warn('[app] update check', e);
            return 'error';
        } finally {
            checking = false;
        }
    }
    function showUpdate(latest, name, apkUrl) {
        if (document.getElementById('nx-update')) return;
        const style = document.createElement('style');
        style.textContent = `
            #nx-update { position: fixed; inset: 0; z-index: 2147483000; background: rgba(2,10,12,.6); display: flex; align-items: flex-end; justify-content: center; }
            #nx-update .box { background: #0d2026; color: #eaf6f4; width: 100%; max-width: 480px; border-radius: 26px 26px 0 0; padding: 22px 20px calc(20px + env(safe-area-inset-bottom));
                              font-family: Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; box-shadow: 0 -10px 40px rgba(0,0,0,.5); border-top: 1px solid #1d3d47; animation: nxUp .3s cubic-bezier(.2,.8,.2,1); }
            @keyframes nxUp { from { transform: translateY(100%); } to { transform: none; } }
            #nx-update h3 { margin: 0 0 6px; font: 800 21px 'Bricolage Grotesque', Inter, sans-serif; }
            #nx-update p { margin: 0 0 16px; color: #8fb3b0; font-size: 14.5px; line-height: 1.45; }
            #nx-update .bar { height: 8px; border-radius: 4px; background: #12303a; overflow: hidden; margin: 0 0 16px; display: none; }
            #nx-update .bar i { display: block; height: 100%; width: 0; background: linear-gradient(90deg, #4fe0c1, #ffb547); transition: width .2s; }
            #nx-update.busy .bar { display: block; }
            #nx-update .row { display: flex; gap: 10px; }
            #nx-update button { flex: 1; min-height: 50px; border-radius: 26px; font-size: 15.5px; font-weight: 800; border: 1px solid #1d3d47; background: transparent; color: #eaf6f4; }
            #nx-update button.go { background: #ffb547; color: #2a1800; border-color: #ffb547; }
            #nx-update button:disabled { opacity: .6; }`;
        const wrap = document.createElement('div');
        wrap.id = 'nx-update';
        wrap.innerHTML = `<div class="box" role="dialog" aria-labelledby="nx-up-t">
            <h3 id="nx-up-t">Update available${name ? ' · v' + name : ''}</h3>
            <p class="msg">A new version of the Neutrix app is ready. Tap Update, then Install. Your data stays.<br>പുതിയ അപ്ഡേറ്റ് ലഭ്യമാണ്.</p>
            <div class="bar"><i></i></div>
            <div class="row"><button type="button" data-later>Later</button><button type="button" class="go" data-go>Update</button></div>
        </div>`;
        document.head.appendChild(style);
        document.body.appendChild(wrap);
        const close = () => { wrap.remove(); style.remove(); };
        const msg = wrap.querySelector('.msg'), fill = wrap.querySelector('.bar i'), go = wrap.querySelector('[data-go]');
        wrap.querySelector('[data-later]').onclick = () => {
            try { sessionStorage.setItem(SNOOZE_KEY, JSON.stringify({ v: latest })); } catch (e) {}
            close();
        };
        const openPage = () => { if (P.Browser) P.Browser.open({ url: GET_APP_URL }); else location.href = GET_APP_URL; };
        go.onclick = async () => {
            // One tap: the app downloads the new version itself and opens Android's Install screen
            if (!apkUrl || !P.Filesystem || !P.Filesystem.downloadFile || !P.FileOpener) { openPage(); return; }
            go.disabled = true; wrap.classList.add('busy');
            msg.textContent = 'Downloading the update…';
            let sub = null;
            try {
                if (P.Filesystem.addListener) sub = await P.Filesystem.addListener('progress', e => { if (e && e.contentLength) fill.style.width = Math.round(100 * e.bytes / e.contentLength) + '%'; });
                const r = await P.Filesystem.downloadFile({ url: apkUrl, path: 'NeutrixHealth-update.apk', directory: 'CACHE', progress: true });
                fill.style.width = '100%';
                const uri = r.path && !/^file:|^content:/.test(r.path) ? 'file://' + r.path : r.path;
                msg.textContent = 'Tap Install on the next screen. If Android asks, allow Neutrix to install updates.';
                await P.FileOpener.open({ filePath: uri, contentType: 'application/vnd.android.package-archive', openWithDefault: true });
                go.disabled = false; go.textContent = 'Open installer again';
            } catch (e) {
                console.warn('[app] apk update', e);
                msg.textContent = 'Could not download here. Opening the download page instead…';
                setTimeout(openPage, 800);
                go.disabled = false;
            } finally {
                if (sub && sub.remove) sub.remove();
            }
        };
        window.NxCloseUpdate = () => { if (document.getElementById('nx-update')) { wrap.querySelector('[data-later]').click(); return true; } return false; };
    }

    // ---------- Live updates for the bundled app ----------
    // Pages are inside the APK, so they open instantly and work offline. When the website changes, GitHub publishes
    // a "web-latest" zip; the app downloads it quietly and switches to it the next time it opens (or now, if you tap Restart).
    const UP = P.CapacitorUpdater;
    const WEB_API = 'https://api.github.com/repos/oonnosfjsjfie/neutrix-health/releases/tags/web-latest';
    if (bundled && UP) {
        try { UP.notifyAppReady(); } catch (e) {}                       // this version started fine (else it rolls back)
        const readyId = () => { try { return localStorage.getItem('nxWebReadyId'); } catch (e) { return null; } };
        let webBusy = false;
        // Returns 'ready' | 'none' | 'offline' | 'error'. force = the user tapped "Check for updates".
        const webCheck = async force => {
            if (!navigator.onLine) return 'offline';
            if (webBusy) return 'busy';
            if (!force && Date.now() - (+sessionStorage.getItem('nxWebCheck') || 0) < 2 * 60 * 1000) return 'skip';
            try { sessionStorage.setItem('nxWebCheck', String(Date.now())); } catch (e) {}
            webBusy = true;
            try {
                const mine = await fetch('nx-build.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
                let status = 0;
                const rel = await fetch(WEB_API, { cache: 'no-store' }).then(r => { status = r.status; return r.ok ? r.json() : null; });
                const m = rel && /webBuild:\s*(\w+)/.exec(rel.body || '');
                const zip = rel && (rel.assets || []).find(a => a.name === 'web.zip');
                if (!m || !zip) throw new Error('GitHub check failed (' + status + ')');
                if (mine && m[1] === mine.sha) return 'none';
                if (localStorage.getItem('nxWebReady') === m[1] && readyId()) { readyBar(readyId()); return 'ready'; }   // already downloaded
                // Already downloaded earlier (e.g. the bar was closed, or the app was killed before Update now)?
                // Downloading the same version twice fails, so reuse it instead of getting stuck.
                let bundle = null;
                try {
                    const list = await UP.list();
                    bundle = ((list && list.bundles) || []).find(b => b.version === m[1] && !/error|delete/i.test(b.status || ''));
                    // Clear out old downloads so the phone doesn't fill up
                    let cur = null; try { cur = await UP.current(); } catch (e) {}
                    const keep = new Set([cur && cur.bundle && cur.bundle.id, bundle && bundle.id].filter(Boolean));
                    for (const b of ((list && list.bundles) || [])) if (!keep.has(b.id) && b.id !== 'builtin') { try { await UP.delete({ id: b.id }); } catch (e) {} }
                } catch (e) {}
                if (!bundle) {
                    try { bundle = await UP.download({ url: zip.browser_download_url, version: m[1] }); }
                    catch (e) {   // a half-finished download with this version: try once more under a new name
                        console.warn('[app] web download', e);
                        bundle = await UP.download({ url: zip.browser_download_url, version: m[1] + '.' + Date.now().toString(36) });
                    }
                }
                await UP.next({ id: bundle.id });
                localStorage.setItem('nxWebReady', m[1]);
                localStorage.setItem('nxWebReadyId', bundle.id);
                readyBar(bundle.id);
                if (NxNative.notify) NxNative.notify({ id: 'web|' + m[1], icon: '✨', title: 'Neutrix update ready', text: 'Open the app and tap Update now.' });
                return 'ready';
            } catch (e) { console.warn('[app] web update', e); try { localStorage.setItem('nxWebErr', new Date().toISOString().slice(0, 16) + ' ' + String((e && (e.message || e.code)) || e).slice(0, 160)); } catch (x) {} return 'error'; }
            finally { webBusy = false; }
        };
        const readyBar = id => {
            if (!document.body) { addEventListener('DOMContentLoaded', () => readyBar(id)); return; }
            if (document.getElementById('nx-webready')) return;
            const bar = document.createElement('div');
            bar.id = 'nx-webready';
            bar.setAttribute('role', 'status');
            bar.style.cssText = 'position:fixed;left:12px;right:12px;top:calc(70px + env(safe-area-inset-top));z-index:5600;display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:18px;background:#0d2026;color:#eaf6f4;border:1px solid #4fe0c1;font:600 14px Inter,system-ui,sans-serif;box-shadow:0 14px 36px rgba(0,0,0,.4)';
            bar.innerHTML = '<span style="flex:1">✨ Update ready</span><button type="button" style="min-height:40px;padding:0 16px;border-radius:20px;border:0;background:#4fe0c1;color:#052a23;font:800 13.5px Inter,sans-serif">Update now</button><button type="button" aria-label="Later" style="width:40px;height:40px;border:0;background:none;color:#8fb3b0;font-size:16px">✕</button>';
            const [now, later] = bar.querySelectorAll('button');
            now.onclick = () => { now.textContent = 'Updating…'; now.disabled = true; applyNow(id); };
            later.onclick = () => bar.remove();
            document.body.appendChild(bar);
        };
        const applyNow = id => { (id ? UP.set({ id }) : UP.reload()).catch(() => { localStorage.removeItem('nxWebReady'); localStorage.removeItem('nxWebReadyId'); location.reload(); }); };
        NxNative.webCheck = webCheck;
        // An update was downloaded earlier: show the bar on every page until it's used
        fetch('nx-build.json', { cache: 'no-store' }).then(r => r.json()).then(b => {
            const ready = localStorage.getItem('nxWebReady');
            if (!ready) return;
            if (b && ready === b.sha) { localStorage.removeItem('nxWebReady'); localStorage.removeItem('nxWebReadyId'); }   // it's running now
            else if (readyId()) readyBar(readyId());
        }).catch(() => {});
        // Coming back after a while with an update waiting: switch to it straight away
        let hiddenAt = 0;
        if (P.App && P.App.addListener) P.App.addListener('pause', () => { hiddenAt = Date.now(); });
        if (P.App && P.App.addListener) P.App.addListener('resume', () => {
            if (hiddenAt && Date.now() - hiddenAt > 3 * 60 * 1000 && readyId() && localStorage.getItem('nxWebReady')) { applyNow(readyId()); return; }
            setTimeout(webCheck, 1500);
        });
        addEventListener('load', () => setTimeout(webCheck, 2500));
    }

    // "Check for updates" in More: checks both the app and the pages right now, and says what it found
    NxNative.checkUpdates = async () => {
        if (!navigator.onLine) return 'offline';
        const apk = await checkForUpdate(true);
        if (apk === 'new') return 'apk';
        const web = NxNative.webCheck ? await NxNative.webCheck(true) : 'none';
        if (web === 'ready') return 'ready';
        return web === 'error' || apk === 'error' ? 'error' : 'none';   // never say "up to date" when the page check failed
    };
    NxNative.version = async () => {
        let v = '';
        try { const i = await P.App.getInfo(); v = 'v' + i.version + ' (' + i.build + ')'; } catch (e) {}
        try { const b = await fetch('nx-build.json', { cache: 'no-store' }).then(r => r.json()); if (b && b.sha) v += ' · ' + String(b.sha).slice(0, 7); } catch (e) {}
        try { const er = localStorage.getItem('nxWebErr'); if (er) v += ' · last update error: ' + er; } catch (e) {}
        return v;
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(checkForUpdate, 1500));
    else setTimeout(checkForUpdate, 1500);
    window.addEventListener('online', () => setTimeout(checkForUpdate, 1500));
    if (P.App && P.App.addListener) P.App.addListener('resume', () => { try { sessionStorage.removeItem('nxApkCheck'); } catch (e) {} checkForUpdate(); });


    // ---------- Medicine reminders: real phone notifications, even when the app is closed ----------
    // The next 2 days of doses (every medical issue) are scheduled on the phone itself, grouped by time.
    // Ticked doses are skipped; the list is redone each time a page opens or the app goes to the background.
    const LN = P.LocalNotifications;
    // Distress alerts only: a loud siren (also used when phone push isn't set up)
    if (LN && LN.createChannel) LN.createChannel({ id: 'distress', name: 'Distress alerts', description: 'Loud alarm when someone you look after presses the Distress button', importance: 5, visibility: 1, vibration: true, sound: 'distress.wav' }).catch(() => {});
    const SLOT_AT = { morning: [8, '8 AM'], afternoon: [13, '1 PM'], evening: [18, '6 PM'], night: [21, '9 PM'] };
    const rawGet = k => { try { return Storage.prototype.getItem.call(localStorage, k); } catch (e) { return null; } };
    const jget = k => { try { return JSON.parse(rawGet(k) || 'null'); } catch (e) { return null; } };
    const remindersOn = () => rawGet('nxReminders') !== '0';
    function issues() { return (jget('neutrixIssues') || []).filter(i => i && i.id); }
    function dayKeyOf(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
    function slotsFor(issue, date) {
        const sch = jget('neutrixSchedule::' + issue.id) || (issue.id === rawGet('neutrixActiveIssue') ? jget('neutrixSchedule') : null);
        if (!sch || !window.dosesForDay) return [];
        const key = dayKeyOf(date), ticks = (sch.ticks && sch.ticks[key]) || {};
        const by = {};
        (dosesForDay(sch, key) || []).forEach(d => { if (SLOT_AT[d.slot] && !ticks[d.id]) (by[d.slot] = by[d.slot] || []).push(d); });
        return Object.keys(by).map(slot => ({ slot, doses: by[slot], at: new Date(date.getFullYear(), date.getMonth(), date.getDate(), SLOT_AT[slot][0], 0, 0) }));
    }
    let syncing = false;
    async function syncReminders() {
        if (!LN || syncing) return;
        syncing = true;
        try {
            const pending = await LN.getPending().catch(() => ({ notifications: [] }));
            const mine = (pending.notifications || []).filter(n => n.id >= 70000 && n.id < 80000).map(n => ({ id: n.id }));
            if (mine.length) await LN.cancel({ notifications: mine });
            if (!remindersOn()) return;
            const now = new Date(), list = [];
            let n = 0;
            for (const issue of issues()) for (const off of [0, 1]) {
                const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + off);
                for (const s of slotsFor(issue, day)) {
                    if (s.at <= now) continue;
                    const names = s.doses.map(d => `${d.medicine} ${d.strength || ''}`.trim());
                    list.push({ id: 70000 + (n++), title: `💊 ${SLOT_AT[s.slot][1]} medicines`,
                        body: `${names.slice(0, 3).join(', ')}${names.length > 3 ? ` +${names.length - 3}` : ''} · ${issue.title || ''}`.trim(),
                        schedule: { at: s.at, allowWhileIdle: true }, actionTypeId: 'nxMed',
                        extra: { url: 'schedule.html', issue: issue.id, day: dayKeyOf(day), ids: s.doses.map(d => d.id), slot: s.slot } });
                }
            }
            if (!list.length) return;
            let perm = await LN.checkPermissions().catch(() => ({ display: 'denied' }));
            if (perm.display !== 'granted' && !rawGet('nxNotifAsked')) {
                try { localStorage.setItem('nxNotifAsked', '1'); } catch (e) {}
                perm = await LN.requestPermissions().catch(() => perm);
            }
            if (perm.display === 'granted') await LN.schedule({ notifications: list.slice(0, 60) });
            // the phone also says it out loud a few seconds later (works with the app closed; not in silent mode)
            speakSync(list.slice(0, 60));
        } catch (e) {
            console.warn('[app] reminders', e);
        } finally {
            syncing = false;
        }
    }
    // ---------- Spoken reminders: "Ravi, it's time for your morning medicines: Metformin 500, Amlodipine 5" ----------
    // In English, Malayalam, Hindi or Tamil (the app's language); the phone's own voice, at the reminder time.
    const speakOn = () => rawGet('nxSpeakReminders') !== '0';
    const SLOT_WORD = {
        English: { morning: 'morning', afternoon: 'afternoon', evening: 'evening', night: 'night' },
        Malayalam: { morning: 'രാവിലത്തെ', afternoon: 'ഉച്ചയ്ക്കത്തെ', evening: 'വൈകുന്നേരത്തെ', night: 'രാത്രിയിലെ' },
        Hindi: { morning: 'सुबह', afternoon: 'दोपहर', evening: 'शाम', night: 'रात' },
        Tamil: { morning: 'காலை', afternoon: 'மதிய', evening: 'மாலை', night: 'இரவு' }
    };
    const SPEECH = { English: 'en-IN', Malayalam: 'ml-IN', Hindi: 'hi-IN', Tamil: 'ta-IN' };
    function spokenLang() {
        const u = rawGet('neutrixUiLang');
        return u === 'Hindi' || u === 'Tamil' ? u : rawGet('neutrixLang') === 'Malayalam' ? 'Malayalam' : 'English';
    }
    function spokenText(lang, slot, names) {
        let first = '';
        try { first = String((jget('neutrix_hospital_profile') || {}).patientName || '').trim().split(/\s+/)[0] || ''; } catch (e) {}
        const list = names.slice(0, 4).join(', ') + (names.length > 4 ? (lang === 'English' ? ' and more' : ' …') : '');
        const w = (SLOT_WORD[lang] || SLOT_WORD.English)[slot] || slot;
        const hi = first ? first + ', ' : '';
        if (lang === 'Malayalam') return `${hi}${w} മരുന്നുകൾ കഴിക്കാൻ സമയമായി. ${list}.`;
        if (lang === 'Hindi') return `${hi}${w} की दवाइयाँ लेने का समय हो गया है। ${list}।`;
        if (lang === 'Tamil') return `${hi}${w} மருந்துகளை எடுத்துக்கொள்ளும் நேரம் இது. ${list}.`;
        return `${hi}it's time for your ${w} medicines. ${list}.`;
    }
    async function speakSync(list) {
        const kit = P.NxKit;
        if (!kit || !kit.speakAt) return;
        try {
            if (!speakOn() || !remindersOn()) { await kit.speakAt({ items: [] }); return; }
            const lang = spokenLang();
            const items = list.filter(n => n.extra && n.extra.slot && n.schedule && n.schedule.at).map(n => {
                const names = String(n.body || '').split(' · ')[0].split(', ').filter(Boolean).map(x => x.replace(/\s*\+\d+$/, ''));
                return { at: new Date(n.schedule.at).getTime() + 4000, lang: SPEECH[lang],
                    text: spokenText(lang, n.extra.slot, names), fallback: spokenText('English', n.extra.slot, names) };
            });
            await kit.speakAt({ items });
        } catch (e) { console.warn('[app] spoken reminders', e); }
    }
    // Buttons on the medicine notification: "Taken" ticks those doses, "Snooze 15 min" reminds again
    const ML = () => rawGet('neutrixLang') === 'Malayalam';
    if (LN && LN.registerActionTypes) LN.registerActionTypes({ types: [{ id: 'nxMed', actions: [
        { id: 'taken', title: ML() ? '✓ കഴിച്ചു' : '✓ Taken' }, { id: 'snooze', title: ML() ? '15 മിനിറ്റ് കഴിഞ്ഞ്' : 'Snooze 15 min' }] }] }).catch(() => {});
    function tickFromNotification(x) {
        if (!x.issue || !Array.isArray(x.ids) || !x.ids.length || !x.day) return false;
        try {
            // that issue's own saved schedule ("neutrixSchedule::<issue>"), through the normal storage so it is saved online
            const key = 'neutrixSchedule::' + x.issue;
            const sch = JSON.parse(localStorage.getItem(key) || 'null');
            if (!sch) return false;
            sch.ticks = sch.ticks || {};
            sch.ticks[x.day] = sch.ticks[x.day] || {};
            const at = new Date().toISOString();
            x.ids.forEach(id => { if (!sch.ticks[x.day][id]) sch.ticks[x.day][id] = at; });
            localStorage.setItem(key, JSON.stringify(sch));
            try { if (window.NxFamily) NxFamily.update(); } catch (e) {}
            setTimeout(syncReminders, 500);
            return true;
        } catch (e) { return false; }
    }
    if (LN && LN.addListener) {
        LN.addListener('localNotificationActionPerformed', async a => {
            const n = (a && a.notification) || {}, x = n.extra || {};
            if (a.actionId === 'taken') {
                const ok = tickFromNotification(x);
                try { await LN.schedule({ notifications: [{ id: 79900, title: ok ? (ML() ? '✓ ടിക്ക് ചെയ്തു' : '✓ Marked as taken') : (ML() ? 'ടിക്ക് ചെയ്യാനായില്ല' : 'Could not mark it'),
                    body: ok ? n.body || '' : (ML() ? 'ആപ്പ് തുറന്ന് ടിക്ക് ചെയ്യുക.' : 'Open the app to tick it.'), extra: { url: 'schedule.html' } }] }); } catch (e) {}
                if (ok) setTimeout(() => { try { P.App && P.App.minimizeApp && P.App.minimizeApp(); } catch (e) {} }, 300);
                if (!ok) location.href = 'schedule.html';
                return;
            }
            if (a.actionId === 'snooze') {
                try { await LN.schedule({ notifications: [{ id: 79800 + Math.floor(Math.random() * 99), title: n.title || '💊', body: n.body || '',
                    schedule: { at: new Date(Date.now() + 15 * 60000), allowWhileIdle: true }, actionTypeId: 'nxMed', extra: x }] }); } catch (e) {}
                setTimeout(() => { try { P.App && P.App.minimizeApp && P.App.minimizeApp(); } catch (e) {} }, 300);
                return;
            }
            try { if (x.issue) localStorage.setItem('neutrixActiveIssue', x.issue); } catch (e) {}
            location.href = x.url || 'schedule.html';
        });
    }

    // ---------- Every in-app alert also pops up in the phone's notification bar ----------
    // (medicine checks, readings, refills, weather, family, updates). Tapping it opens the right page.
    const shown = new Set();
    NxNative.notify = async (item, page) => {
        if (!LN || !item || !item.title || shown.has(item.id)) return;
        shown.add(item.id);
        try {
            let perm = await LN.checkPermissions().catch(() => ({ display: 'denied' }));
            if (perm.display !== 'granted' && !rawGet('nxNotifAsked')) {
                try { localStorage.setItem('nxNotifAsked', '1'); } catch (e) {}
                perm = await LN.requestPermissions().catch(() => perm);
            }
            if (perm.display !== 'granted') return;
            let h = 0; for (const c of String(item.id)) h = (h * 31 + c.charCodeAt(0)) | 0;
            await LN.schedule({ notifications: [{ id: 60000 + Math.abs(h) % 9000, title: `${item.icon ? item.icon + ' ' : ''}${item.title}`,
                body: String(item.text || '').slice(0, 300), extra: { url: page || item.href || 'index.html' },
                ...(item.alarm ? { channelId: 'distress', sound: 'distress.wav' } : {}) }] });
        } catch (e) { console.warn('[app] notify', e); }
    };

    // ---------- Phone push (Firebase Cloud Messaging): family alerts and reminders even when the app is closed ----------
    // The phone's push token is saved at pushTokens/{uid}; the server sends to it. While the app is open, a push is
    // shown like any other alert (Android doesn't show pushes for an open app by itself).
    const PN = P.PushNotifications;
    async function savePushToken(token) {
        try {
            if (!window.NeutrixCloud || !NeutrixCloud.configured) return;
            const { db } = await NeutrixCloud.init();
            const user = await NeutrixCloud.currentUser();
            if (!user || !token) return;
            await db.collection('pushTokens').doc(user.uid).set({ tokens: firebase.firestore.FieldValue.arrayUnion(token), updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
            localStorage.setItem('nxPushOn', '1');
            localStorage.setItem('nxPushToken', token);
        } catch (e) { console.warn('[app] push token', e); }
    }
    async function startPush() {
        if (!PN) return;
        try {
            PN.addListener('registration', t => savePushToken(t && t.value));
            PN.addListener('registrationError', e => console.warn('[app] push', e));
            PN.addListener('pushNotificationReceived', n => {
                const d = (n && n.data) || {};
                const item = { id: d.key || ('push|' + Date.now()), icon: '', level: d.kind === 'distress' ? 'red' : 'amber', alarm: d.kind === 'distress', title: n.title || d.title || 'Neutrix', text: n.body || d.body || '', href: d.page || 'family.html' };
                if (item.alarm) { try { const a = new Audio('assets/distress.wav'); let k = 0; a.onended = () => { if (++k < 3) a.play().catch(() => {}); }; a.play().catch(() => {}); } catch (e) {} }
                if (window.NxNotify) NxNotify.add(item); else if (NxNative.notify) NxNative.notify(item);
            });
            PN.addListener('pushNotificationActionPerformed', a => {
                const d = (a && a.notification && a.notification.data) || {};
                location.href = d.page || 'family.html';
            });
            if (PN.createChannel) await PN.createChannel({ id: 'family', name: 'Family', description: 'Reminders and alerts from family sharing', importance: 5, visibility: 1, vibration: true }).catch(() => {});
            // Distress alerts only: a loud siren
            if (PN.createChannel) await PN.createChannel({ id: 'distress', name: 'Distress alerts', description: 'Loud alarm when someone you look after presses the Distress button', importance: 5, visibility: 1, vibration: true, sound: 'distress.wav' }).catch(() => {});
            let perm = await PN.checkPermissions();
            if (perm.receive !== 'granted') perm = await PN.requestPermissions();
            if (perm.receive === 'granted') await PN.register();
        } catch (e) { console.warn('[app] push', e); }
    }
    // after sign-in (the token belongs to the signed-in person)
    setTimeout(() => { if (rawGet('neutrix_authenticated') === 'true') startPush(); }, 5000);

    // ---------- Home-screen widget: next dose ----------
    const KIT = P.NxKit;
    function updateWidget() {
        if (!KIT || !KIT.setWidget) return;
        const id = rawGet('neutrixActiveIssue');
        const issue = issues().find(i => i.id === id);
        const sch = issue && jget('neutrixSchedule::' + issue.id);
        let title = 'Neutrix Health', line = 'Open the app to see your medicines', sub = '';
        if (issue && sch && window.dosesForDay) {
            const today = dayKeyOf(new Date()), ticks = (sch.ticks && sch.ticks[today]) || {};
            const all = (dosesForDay(sch, today) || []).filter(d => SLOT_AT[d.slot]);
            const done = all.filter(d => ticks[d.id]).length;
            const left = slotsFor(issue, new Date()).sort((a, b) => a.at - b.at);
            const h = new Date().getHours();
            const next = left.find(s => h < SLOT_AT[s.slot][0] + 3) || left[0];
            sub = `${done} of ${all.length} taken today · ${issue.title || ''}`;
            if (next) {
                title = `${h >= SLOT_AT[next.slot][0] + 3 ? 'Missed' : 'Next dose'} · ${SLOT_AT[next.slot][1]}`;
                line = next.doses.map(d => `${d.medicine} ${d.strength || ''}`.trim()).join(', ');
            } else if (all.length) { title = 'All done today 🎉'; line = 'Every dose is ticked.'; }
        }
        KIT.setWidget({ title, line, sub }).catch(() => {});
    }

    let syncTimer = 0;
    const resync = () => { clearTimeout(syncTimer); syncTimer = setTimeout(() => { syncReminders(); updateWidget(); }, 800); };
    addEventListener('load', resync);
    document.addEventListener('visibilitychange', () => { if (document.hidden) { syncReminders(); updateWidget(); } });
    addEventListener('pagehide', () => { syncReminders(); updateWidget(); });

    // ---------- App lock: fingerprint / face / phone PIN ----------
    // Off by default. When on, the app asks to unlock when it opens and after 1 minute in the background.
    const lockOn = () => rawGet('nxLock') === '1';
    const lockStyle = document.createElement('style');
    lockStyle.textContent = `html.nx-locked body > *:not(#nx-lock) { visibility: hidden !important; }
        #nx-lock { position: fixed; inset: 0; z-index: 2147483600; display: grid; place-items: center; text-align: center; padding: 24px;
            background: radial-gradient(120% 60% at 50% 30%, #0f3a3a, #071417 65%); color: #eaf6f4; font-family: Inter, system-ui, sans-serif; }
        #nx-lock .orb { width: 96px; height: 96px; margin: 0 auto 20px; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #c9fff2, #4fe0c1 45%, #138a76);
            box-shadow: 0 0 60px rgba(79,224,193,.45); display: grid; place-items: center; font-size: 38px; }
        #nx-lock h2 { margin: 0 0 6px; font: 800 24px/1.2 'Bricolage Grotesque', Inter, sans-serif; }
        #nx-lock p { margin: 0 0 22px; color: #8fb3b0; }
        #nx-lock button { min-width: 200px; height: 52px; border-radius: 26px; border: 0; background: #ffb547; color: #2a1800; font: 800 16px Inter, sans-serif; }`;
    document.head.appendChild(lockStyle);
    let unlocking = false;
    async function lockNow() {
        if (!KIT || !KIT.unlock || !lockOn() || unlocking) return;
        document.documentElement.classList.add('nx-locked');
        const show = () => {
            if (document.getElementById('nx-lock') || !document.body) return;
            const box = document.createElement('div');
            box.id = 'nx-lock';
            box.innerHTML = '<div><div class="orb" aria-hidden="true">🔒</div><h2>Neutrix is locked</h2><p>Use your fingerprint, face or phone PIN.</p><button type="button">Unlock</button></div>';
            box.querySelector('button').onclick = ask;
            document.body.appendChild(box);
        };
        if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
        ask();
    }
    async function ask() {
        if (unlocking) return;
        unlocking = true;
        try {
            const r = await KIT.unlock({ title: 'Unlock Neutrix', subtitle: 'Your health data is protected' });
            if (r && r.ok) {
                try { sessionStorage.setItem('nxUnlocked', String(Date.now())); } catch (e) {}
                document.documentElement.classList.remove('nx-locked');
                const box = document.getElementById('nx-lock'); if (box) box.remove();
            }
        } catch (e) { console.warn('[app] unlock', e); }
        unlocking = false;
    }
    if (lockOn() && !sessionStorage.getItem('nxUnlocked')) lockNow();
    if (P.App && P.App.addListener) {
        P.App.addListener('pause', () => { try { sessionStorage.setItem('nxPausedAt', String(Date.now())); } catch (e) {} });
        P.App.addListener('resume', () => {
            const at = +sessionStorage.getItem('nxPausedAt') || 0;
            if (lockOn() && at && Date.now() - at > 60 * 1000) { try { sessionStorage.removeItem('nxUnlocked'); } catch (e) {} lockNow(); }
        });
    }

    // Settings used by the More sheet
    window.NxNative.reminders = {
        available: !!LN, on: remindersOn,
        set(on) { try { localStorage.setItem('nxReminders', on ? '1' : '0'); localStorage.removeItem('nxNotifAsked'); } catch (e) {} return syncReminders(); }
    };
    // Spoken reminders on / off (on by default; quiet when the phone is on silent)
    window.NxNative.speak = {
        available: !!(P.NxKit && P.NxKit.speakAt), on: speakOn,
        set(on) { try { localStorage.setItem('nxSpeakReminders', on ? '1' : '0'); } catch (e) {} return syncReminders(); },
        test() { const l = spokenLang(); return P.NxKit && P.NxKit.speakAt ? P.NxKit.speakAt({ items: [{ at: Date.now() + 1500, lang: SPEECH[l], text: spokenText(l, 'morning', ['Paracetamol 500']), fallback: spokenText('English', 'morning', ['Paracetamol 500']) }], keep: true }) : null; }
    };
    // ---------- Health Connect: readings from watches, BP machines and glucometer apps into the Recovery Tracker ----------
    // Read only; each reading added once (its Health Connect id is remembered); same rules as the Flutter app.
    const HK = P.NxKit;
    const hOn = () => rawGet('nxHealthOn') === '1';
    const fmt1 = v => (Math.round(v * 10) / 10).toString().replace(/\.0$/, '');
    let hBusy = false;
    async function healthSync(force) {
        if (!HK || !HK.healthRead || !hOn() || hBusy || !window.storeGet) return 0;
        const last = +rawGet('nxHealthAt') || 0;
        if (!force && Date.now() - last < 10 * 60000) return 0;
        hBusy = true;
        try {
            const r = await HK.healthRead({ days: 7 });
            const rows = (r && r.rows) || [];
            let seen = []; try { seen = JSON.parse(rawGet('nxHealthSeen') || '[]') || []; } catch (e) {}
            const seenSet = new Set(seen), added = [];
            const entry = at => ({ at: new Date(at).toISOString(), symptoms: 'None', meds: '', source: 'Health Connect' });
            const pulses = rows.filter(x => x.kind === 'pulse');
            rows.forEach(x => {
                if (x.kind === 'pulse') return;
                const key = x.kind + '|' + x.id;
                if (seenSet.has(key)) return;
                const e = entry(x.at);
                if (x.kind === 'bp') {
                    e.bp = `${Math.round(x.sys)}/${Math.round(x.dia)}`;
                    const near = pulses.find(p => Math.abs(p.at - x.at) <= 10 * 60000);
                    if (near) e.pulse = String(Math.round(near.v));
                } else if (x.kind === 'sugar') e.sugar = String(Math.round(x.v < 35 ? x.v * 18 : x.v));
                else if (x.kind === 'weight') e.weight = fmt1(x.v);
                else if (x.kind === 'temp') e.temp = fmt1(x.v * 9 / 5 + 32);      // the tracker uses °F
                else return;
                added.push(e); seenSet.add(key);
            });
            if (r && r.steps != null) {
                const m = (storeGet('neutrixSteps') || {});
                m[dayKeyOf(new Date())] = r.steps;
                const keys = Object.keys(m).sort(); keys.slice(0, Math.max(0, keys.length - 60)).forEach(k => delete m[k]);
                storeSet('neutrixSteps', m);
            }
            if (added.length) {
                const list = (storeGet('neutrixTracker') || []).concat(added).sort((a, b) => String(a.at).localeCompare(String(b.at)));
                storeSet('neutrixTracker', list);
            }
            try { localStorage.setItem('nxHealthSeen', JSON.stringify([...seenSet].slice(-800))); localStorage.setItem('nxHealthAt', String(Date.now())); } catch (e) {}
            return added.length;
        } catch (e) { console.warn('[app] health', e); return 0; }
        finally { hBusy = false; }
    }
    window.NxNative.health = {
        available: !!(HK && HK.healthStatus),
        on: hOn,
        status: async () => { try { return await HK.healthStatus(); } catch (e) { return { status: 'unsupported' }; } },
        async connect() {
            try {
                const r = await HK.healthConnect();
                if (r && r.granted) { localStorage.setItem('nxHealthOn', '1'); await healthSync(true); return true; }
            } catch (e) {}
            return false;
        },
        off() { try { localStorage.setItem('nxHealthOn', '0'); } catch (e) {} },
        sync: healthSync,
        steps() { const m = window.storeGet && storeGet('neutrixSteps'); return m && m[dayKeyOf(new Date())] != null ? m[dayKeyOf(new Date())] : null; }
    };
    if (HK && HK.healthRead) { setTimeout(() => healthSync(false), 4000); document.addEventListener('visibilitychange', () => { if (!document.hidden) healthSync(false); }); }

    // Distress without internet: an SMS with the location to the trusted person / caregiver (distress.js)
    window.NxNative.sms = {
        available: !!(P.NxKit && P.NxKit.sendSms),
        async allowed() { try { return (await P.NxKit.checkPermissions()).sms === 'granted'; } catch (e) { return false; } },
        async ask() { try { return (await P.NxKit.requestPermissions({ permissions: ['sms'] })).sms === 'granted'; } catch (e) { return false; } },
        async send(numbers, text) { try { return (await P.NxKit.sendSms({ numbers, text })).result || 'error'; } catch (e) { return 'error'; } }
    };
    window.NxNative.lock = {
        on: lockOn,
        async available() { try { return !!(KIT && KIT.canLock && (await KIT.canLock()).available); } catch (e) { return false; } },
        async set(on) {
            if (on) {
                const r = await KIT.unlock({ title: 'Turn on app lock', subtitle: 'Confirm it is you' }).catch(() => null);
                if (!r || !r.ok) return false;
                try { sessionStorage.setItem('nxUnlocked', String(Date.now())); } catch (e) {}
            }
            try { localStorage.setItem('nxLock', on ? '1' : '0'); } catch (e) {}
            return true;
        }
    };

    // Small message at the bottom (uses the sync bar when available)
    function alertBar(text) {
        if (window.NeutrixCloud && NeutrixCloud.notice) NeutrixCloud.notice(text, null, null, 4000);
    }
    // ---------- The Flutter app's phone features, for the pages (same NxNative as the main app) ----------
    function flutterShell() {
        const F = window.NxFlutterCall;
        let st = {};
        try { st = JSON.parse(sessionStorage.getItem('nxShellState') || '{}') || {}; } catch (e) {}
        const keep = () => { try { sessionStorage.setItem('nxShellState', JSON.stringify(st)); } catch (e) {} };
        const toB64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(blob); });
        NxNative.notify = (item, page) => {
            if (!item || !item.title) return;
            F('notify', { id: String(item.id || item.title), title: item.title, icon: item.icon || '', level: item.level || 'info', issue: item.issue || '', text: String(item.text || '').slice(0, 400), url: page || item.href || '' }).catch(() => {});
        };
        NxNative.reminders = {
            available: true,
            on: () => st.reminders !== false,
            set: async on => { st.reminders = !!on; keep(); try { await F('reminders', { on: !!on }); } catch (e) {} }
        };
        NxNative.lock = {
            available: async () => !!st.lockAvailable,
            on: () => !!st.lock,
            set: async on => { let ok = false; try { ok = !!(await F('lock', { on: !!on })); } catch (e) {} if (ok) { st.lock = !!on; keep(); } return ok; }
        };
        NxNative.checkUpdates = async () => { try { return await F('checkUpdates'); } catch (e) { return 'error'; } };
        NxNative.version = async () => { try { return String(await F('version')); } catch (e) { return ''; } };
        NxNative.shareFile = async (blob, name, text) => { try { await F('shareFile', { name, text: text || '', b64: await toB64(blob) }); } catch (e) { console.warn('[app] share', e); } };
    }
})();
