// =====================================================
// Firebase settings for Neutrix (accounts + online saving).
// Copy these values from: Firebase console → Project settings → Your apps → Web app → "SDK setup and configuration" → Config.
//
// These values are NOT secret: Firebase web config is meant to be public.
// The data is protected by the Firestore security rules (each user can only read and write their own data).
// =====================================================
window.NEUTRIX_FIREBASE_CONFIG = {
    apiKey: "PASTE_API_KEY",
    authDomain: "PASTE_PROJECT_ID.firebaseapp.com",
    projectId: "PASTE_PROJECT_ID",
    storageBucket: "PASTE_PROJECT_ID.appspot.com",
    messagingSenderId: "PASTE_SENDER_ID",
    appId: "PASTE_APP_ID"
};

// Android app with the pages inside the APK: this file only has the blanks above, so take the real settings
// from the live server (the same file the website gets), and keep a copy on the phone for offline starts.
(function () {
    const C = window.NEUTRIX_FIREBASE_CONFIG;
    // (the Android app's pages run on this phone: https://localhost or http://127.0.0.1:port)
    const onPhone = window.NX_BUNDLED || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    if (!onPhone || !C || !/PASTE/.test(C.apiKey || '')) return;
    const URL = 'https://neutrix-health.onrender.com/firebase-config.js';
    const good = c => c && c.apiKey && !/PASTE/.test(c.apiKey);
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem('nxFbConfig') || 'null'); } catch (e) {}
    if (good(saved)) {
        window.NEUTRIX_FIREBASE_CONFIG = saved;
        // refresh the copy quietly
        fetch(URL, { cache: 'no-store' }).then(r => r.text()).then(t => {
            const m = t.match(/NEUTRIX_FIREBASE_CONFIG\s*=\s*(\{[\s\S]*\})\s*;?/);
            const c = m && JSON.parse(m[1]);
            if (good(c)) localStorage.setItem('nxFbConfig', JSON.stringify(c));
        }).catch(() => {});
        return;
    }
    // first start: load it now, before the sign-in code runs
    document.write('<script src="' + URL + '"><\/script><script>try{var c=window.NEUTRIX_FIREBASE_CONFIG;if(c&&c.apiKey&&!/PASTE/.test(c.apiKey))localStorage.setItem("nxFbConfig",JSON.stringify(c))}catch(e){}<\/script>');
})();
