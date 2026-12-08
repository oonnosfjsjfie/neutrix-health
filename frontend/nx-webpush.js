// =====================================================
// nx-webpush.js: browser push for the website (Chrome, Edge, Firefox, Android Chrome), so Distress alarms,
// family messages, missed doses and weather alerts arrive even when no Neutrix tab is open.
// Same server and same list as the phone apps (pushTokens/{uid}); the service worker (sw.js) shows them.
// Only after the person allowed notifications (nx-perms.js asks the first time). Not in the phone apps:
// those have their own push.
// =====================================================
(function () {
    if (window.NxWebPush) return;
    const VAPID = 'BGbi6HZ4Y0pfzy-MV5yO5VRToyWQ8-GKE8l_pZS81X3AgB7o0Ltgam8j3Ak3lUR3kBoBGUHcvlXPoxvX4FifXb4';   // public key (not a secret)
    const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js';
    const native = () => !!(window.NxNative && NxNative.isApp) || !!window.NX_EMBED || !!window.NX_BUNDLED || !!window.NX_DEMO;
    const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && location.protocol === 'https:';
    const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const put = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };
    let busy = false;

    function loadScript(src) {
        return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
    }
    async function setup(force) {
        if (busy || native() || !supported() || Notification.permission !== 'granted' || !window.NeutrixCloud) return false;
        busy = true;
        try {
            const { db } = await NeutrixCloud.init();
            const user = await NeutrixCloud.currentUser();
            if (!user) return false;
            // done today for this person already
            if (!force && get('nxWebPushUid') === user.uid && get('nxPushToken') && get('nxWebPushDay') === new Date().toDateString()) return true;
            if (!firebase.messaging) await loadScript(SDK);
            const reg = await navigator.serviceWorker.register('/sw.js');
            await navigator.serviceWorker.ready;
            const token = await firebase.messaging().getToken({ vapidKey: VAPID, serviceWorkerRegistration: reg });
            if (!token) return false;
            const FV = firebase.firestore.FieldValue;
            const ref = db.collection('pushTokens').doc(user.uid);
            const old = get('nxPushToken');
            // keep the list small (the rules allow 10): drop this browser's old token, then add the new one
            const snap = await ref.get().catch(() => null);
            let list = (snap && snap.exists && Array.isArray(snap.data().tokens) ? snap.data().tokens : []).filter(x => x !== old && x !== token);
            list = [...list.slice(-9), token];
            await ref.set({ tokens: list, updatedAt: FV.serverTimestamp() });
            put('nxPushToken', token); put('nxWebPushUid', user.uid); put('nxWebPushDay', new Date().toDateString());
            put('nxPushOn', '1');                       // the server now sends; pages only add to the bell list
            return true;
        } catch (e) {
            console.warn('[webpush]', e);
            return false;
        } finally { busy = false; }
    }
    window.NxWebPush = { setup, supported: () => supported() && !native() };
    // on every page: once allowed, (re)connect; and right after the permission is given
    const start = () => setTimeout(() => setup(false), 2500);
    if (document.readyState === 'complete') start(); else addEventListener('load', start);
    try {
        if (navigator.permissions && navigator.permissions.query) navigator.permissions.query({ name: 'notifications' }).then(st => { st.onchange = () => { if (st.state === 'granted') setup(true); }; }).catch(() => {});
    } catch (e) {}
})();
