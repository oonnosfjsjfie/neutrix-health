// Neutrix Health for Windows and Mac.
// The full Neutrix (same account, same data as the website and phone apps) in its own window, plus what a desktop
// app can do that a browser tab can't:
//  - keeps running in the tray / menu bar when the window is closed, so a family member's Distress alarm (siren +
//    notification) still reaches you
//  - opens by itself when the computer starts (can be turned off in the tray menu)
//  - one window only; links to other sites open in your normal browser
//  - checks for a newer version and offers it
const { app, BrowserWindow, Tray, Menu, shell, nativeImage, session, Notification, dialog, net } = require('electron');
const path = require('path');

const SITE = 'https://neutrix-health.onrender.com';
const START = SITE + '/issues.html';
const RELEASE_API = 'https://api.github.com/repos/oonnosfjsjfie/neutrix-health/releases/tags/desktop-latest';
const RELEASE_PAGE = 'https://github.com/oonnosfjsjfie/neutrix-health/releases/tag/desktop-latest';
const ICON = path.join(__dirname, 'build', 'icon.png');

let win = null, tray = null, quitting = false;

if (!app.requestSingleInstanceLock()) { app.quit(); }
app.on('second-instance', () => show());
app.setAppUserModelId('com.neutrinos.neutrixhealth.desktop');   // Windows notifications show "Neutrix Health"

// Our own pages (and Google / Firebase sign-in) stay in the app; everything else opens in the normal browser
const ours = url => { try { const u = new URL(url); return u.origin === SITE; } catch (e) { return false; } };
const signIn = url => /^https:\/\/(accounts\.google\.com|[\w-]+\.firebaseapp\.com|[\w-]+\.web\.app|apis\.google\.com)\//.test(url);

function createWindow() {
    win = new BrowserWindow({
        width: 1320, height: 860, minWidth: 380, minHeight: 560,
        title: 'Neutrix Health', icon: ICON, show: false, backgroundColor: '#071417', autoHideMenuBar: true,
        webPreferences: { contextIsolation: true, sandbox: true, spellcheck: true, backgroundThrottling: false }
    });
    win.removeMenu();
    win.loadURL(START);
    win.once('ready-to-show', () => { if (!process.argv.includes('--hidden')) win.show(); });
    win.webContents.on('page-title-updated', (e, t) => { if (tray) tray.setToolTip(t || 'Neutrix Health'); });

    // links: ours stay inside, sign-in opens as a small window, the rest go to the browser
    win.webContents.setWindowOpenHandler(({ url }) => {
        if (signIn(url)) return { action: 'allow', overrideBrowserWindowOptions: { width: 500, height: 680, autoHideMenuBar: true, parent: win } };
        if (ours(url)) { win.loadURL(url); return { action: 'deny' }; }
        if (/^(https?|mailto|tel|sms):/.test(url)) shell.openExternal(url);
        return { action: 'deny' };
    });
    win.webContents.on('will-navigate', (e, url) => {
        if (ours(url) || signIn(url)) return;
        e.preventDefault();
        if (/^(https?|mailto|tel|sms):/.test(url)) shell.openExternal(url);
    });
    // a Distress alarm or reminder: bring the window forward when its notification is clicked (web notifications)
    win.webContents.on('did-fail-load', (e, code, desc, url, main) => {
        if (main && code !== -3) setTimeout(() => { if (win && !win.isDestroyed()) win.loadURL(START); }, 5000);   // no internet yet: try again
    });

    // closing the window keeps Neutrix running in the tray, so alarms still arrive
    win.on('close', e => {
        if (quitting) return;
        e.preventDefault();
        win.hide();
        if (!app._toldTray) {
            app._toldTray = true;
            new Notification({ title: 'Neutrix is still running', body: 'Distress alarms and reminders will still reach you. Quit from the tray icon.', icon: ICON }).show();
        }
    });
}

function show() {
    if (!win || win.isDestroyed()) createWindow();
    if (win.isMinimized()) win.restore();
    win.show(); win.focus();
}

function buildTray() {
    const img = nativeImage.createFromPath(ICON).resize({ width: process.platform === 'darwin' ? 18 : 16, height: process.platform === 'darwin' ? 18 : 16 });
    tray = new Tray(img);
    tray.setToolTip('Neutrix Health');
    const menu = () => Menu.buildFromTemplate([
        { label: 'Open Neutrix', click: show },
        { label: 'My medicines', click: () => { show(); win.loadURL(SITE + '/schedule.html'); } },
        { label: 'Distress (send my location)', click: () => { show(); win.loadURL(SITE + '/issues.html#distress'); } },
        { type: 'separator' },
        { label: 'Open when the computer starts', type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin,
          click: i => app.setLoginItemSettings({ openAtLogin: i.checked, args: ['--hidden'] }) },
        { label: 'Check for updates', click: () => checkUpdate(true) },
        { type: 'separator' },
        { label: 'Quit Neutrix', click: () => { quitting = true; app.quit(); } }
    ]);
    tray.setContextMenu(menu());
    tray.on('click', show);
}

// A newer version on GitHub? Offer it (the download page opens in the browser)
async function checkUpdate(manual) {
    try {
        const res = await net.fetch(RELEASE_API, { headers: { 'User-Agent': 'NeutrixDesktop' } });
        const j = await res.json();
        const m = /version:\s*([\d.]+)/i.exec(j.body || '');
        const latest = m ? m[1] : null;
        if (latest && latest !== app.getVersion() && newer(latest, app.getVersion())) {
            const r = await dialog.showMessageBox(win, { type: 'info', buttons: ['Download', 'Later'], defaultId: 0, title: 'Update',
                message: `A new version of Neutrix (${latest}) is ready.`, detail: 'Download it, close Neutrix, and install the new one.' });
            if (r.response === 0) shell.openExternal(RELEASE_PAGE);
        } else if (manual) {
            dialog.showMessageBox(win, { type: 'info', message: 'You have the latest version ✓', detail: 'Neutrix ' + app.getVersion() });
        }
    } catch (e) {
        if (manual) dialog.showMessageBox(win, { type: 'warning', message: 'Could not check for updates.', detail: 'Check the internet and try again.' });
    }
}
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };

app.whenReady().then(() => {
    // the site may use: notifications, microphone (Emma), camera (photographing reports), location (Distress, weather)
    session.defaultSession.setPermissionRequestHandler((wc, permission, cb, details) => {
        const allowed = ['notifications', 'media', 'geolocation', 'clipboard-sanitized-write', 'fullscreen'];
        cb(ours(details.requestingUrl || wc.getURL()) && allowed.includes(permission));
    });
    session.defaultSession.setPermissionCheckHandler((wc, permission, origin) => origin === SITE && ['notifications', 'media', 'geolocation'].includes(permission));
    // mark the website as running inside the desktop app (it can show desktop-only touches)
    session.defaultSession.setUserAgent(session.defaultSession.getUserAgent() + ' NeutrixDesktop/' + app.getVersion());

    createWindow();
    buildTray();
    // first run: open at login (in the tray), so alarms reach you after a restart; can be turned off in the tray menu
    if (!app.getLoginItemSettings().openAtLogin && !require('fs').existsSync(path.join(app.getPath('userData'), 'first-run-done'))) {
        app.setLoginItemSettings({ openAtLogin: true, args: ['--hidden'] });
        require('fs').writeFileSync(path.join(app.getPath('userData'), 'first-run-done'), '1');
    }
    setTimeout(() => checkUpdate(false), 15000);
    setInterval(() => checkUpdate(false), 12 * 3600 * 1000);
});

app.on('activate', show);                         // Mac: clicking the dock icon
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', e => { /* keep running in the tray */ });
