// Offline mode + "install as an app" for the website and the Android app. See sw.js.
// Not in the Android app with bundled pages: those are already on the phone, and live updates replace them.
if (window.NX_BUNDLED && 'serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => {});
} else if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(e => console.warn('[pwa]', e)));
}
