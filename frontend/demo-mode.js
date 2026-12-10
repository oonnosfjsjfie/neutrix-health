// =====================================================
// demo-mode.js: "Try it now" with a sample patient, no sign-in.
// Load FIRST in <head> on every page.
//
// Safe by design:
// - Only active in a tab that opened demo.html (sessionStorage nxDemo = '1').
// - While active, every page's localStorage IS this tab's sessionStorage, so the demo never
//   reads or changes a real user's saved data on this device, and it all disappears when the tab closes.
// - Firebase is switched off (no account, nothing uploaded), and anything that would email, push
//   or alert a real person answers "sent (demo)" without leaving the browser.
// =====================================================
(function () {
    let on = false;
    try { on = sessionStorage.getItem('nxDemo') === '1'; } catch (e) {}
    if (!on) return;
    window.NX_DEMO = true;

    // 1. This tab's storage only
    try { Object.defineProperty(window, 'localStorage', { configurable: true, get: () => window.sessionStorage }); } catch (e) {}

    // 2. No Firebase in the demo (the real settings are ignored)
    const OFF = Object.freeze({ apiKey: 'PASTE_DEMO', authDomain: '', projectId: 'PASTE_DEMO', storageBucket: '', messagingSenderId: '', appId: '' });
    try { Object.defineProperty(window, 'NEUTRIX_FIREBASE_CONFIG', { configurable: false, get: () => OFF, set: () => {} }); } catch (e) {}

    // 3. Nothing reaches a real person
    const BLOCK = /\/api\/(send-email|push\/|admin\/|calendar-file)/;
    const rawFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
        const url = typeof input === 'string' ? input : (input && input.url) || '';
        if (BLOCK.test(url)) {
            return Promise.resolve(new Response(JSON.stringify({ ok: true, demo: true, message: 'Demo: not really sent.' }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
        }
        return rawFetch(input, init);
    };

    // 3b. The guided tour (small pop-ups pointing at what to try, page by page)
    try { const t = document.createElement('script'); t.src = 'nx-demotour.js?v=20261210a'; t.defer = true; (document.head || document.documentElement).appendChild(t); } catch (e) {}

    // 4. Banner with "Exit demo"
    const ml = () => { try { return sessionStorage.getItem('neutrixLang') === 'Malayalam'; } catch (e) { return false; } };
    function banner() {
        if (document.getElementById('nxDemoBar') || /home\.html$|\/$/.test(location.pathname)) return;
        const s = document.createElement('style');
        s.textContent = `#nxDemoBar{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:100001;display:flex;align-items:center;gap:10px;
            padding:7px 8px 7px 14px;border-radius:999px;background:#f59e0b;color:#2a1700;font:700 12.5px/1.2 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;
            box-shadow:0 8px 24px rgba(0,0,0,.18);max-width:calc(100vw - 24px)}
            #nxDemoBar span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
            #nxDemoBar a{flex:none;background:#2a1700;color:#fff;text-decoration:none;border-radius:999px;padding:6px 11px;font-size:12px}
            @media (max-width:520px){#nxDemoBar .nxd-long{display:none}}`;
        document.head.appendChild(s);
        const b = document.createElement('div');
        b.id = 'nxDemoBar';
        b.setAttribute('role', 'status');
        b.innerHTML = ml()
            ? '<span>🧪 ഡെമോ: സാമ്പിൾ രോഗി<span class="nxd-long"> · ഒന്നും സേവ് ആകില്ല</span></span><a href="demo.html?exit=1">ഡെമോ അവസാനിപ്പിക്കുക</a>'
            : '<span>🧪 Demo: sample patient<span class="nxd-long"> · nothing is saved or sent</span></span><a href="demo.html?exit=1">Exit demo</a>';
        document.body.appendChild(b);
    }
    if (document.body) banner(); else document.addEventListener('DOMContentLoaded', banner);
})();
