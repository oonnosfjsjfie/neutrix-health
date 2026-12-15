// =====================================================
// Sign In / Sign Up with Firebase (email + password, or Google).
// After signing in, the user's saved data is downloaded to this device
// (neutrix-cloud.js), so it works the same on any phone or computer.
// =====================================================
const $ = id => document.getElementById(id);
const feedback = $('loginFeedback');
let mode = 'signin';

function show(kind, text) {
    feedback.innerHTML = '';
    if (!text) return;
    const div = document.createElement('div');
    div.className = kind === 'ok' ? 'alert-success' : kind === 'info' ? 'alert-info' : 'alert-danger';
    div.textContent = text;
    feedback.appendChild(div);
}

function busy(on) {
    ['signInBtn', 'signUpBtn', 'googleBtn'].forEach(id => { $(id).disabled = on; });
}

function setMode(next) {
    mode = next;
    const up = mode === 'signup';
    $('tabSignIn').classList.toggle('active', !up);
    $('tabSignUp').classList.toggle('active', up);
    $('signInForm').classList.toggle('hidden', up);
    $('signUpForm').classList.toggle('hidden', !up);
    $('authTitle').textContent = up ? 'Create your account' : 'Welcome back';
    $('authSub').textContent = up
        ? 'Sign up once and use Neutrix on any phone or computer.'
        : 'Sign in to see your recovery dashboard on any device.';
    $('googleText').textContent = up ? 'Sign up with Google' : 'Continue with Google';
    show();
}
$('tabSignIn').addEventListener('click', () => setMode('signin'));
$('tabSignUp').addEventListener('click', () => setMode('signup'));

const OFFLINE_SIGNIN = 'You\'re offline. Connect to the internet to sign in. After that, Neutrix also works without internet.';

// Firebase error codes → plain words
function friendly(err) {
    const code = (err && err.code) || '';
    const map = {
        'auth/email-already-in-use': 'An account with this email already exists. Use Sign In instead.',
        'auth/invalid-email': 'That email address does not look right.',
        'auth/weak-password': 'Please use a password with at least 6 characters.',
        'auth/invalid-credential': 'Wrong email or password. Try again, or use "Forgot password?".',
        'auth/wrong-password': 'Wrong email or password. Try again, or use "Forgot password?".',
        'auth/user-not-found': 'No account with this email. Use Sign Up to create one.',
        'auth/too-many-requests': 'Too many tries. Please wait a few minutes and try again.',
        'auth/popup-closed-by-user': 'The Google window was closed before finishing.',
        'auth/cancelled-popup-request': 'The Google window was closed before finishing.',
        'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site and try again.',
        'auth/unauthorized-domain': 'This website address is not allowed in Firebase yet (Authentication → Settings → Authorized domains).',
        'auth/operation-not-allowed': 'This sign-in method is not turned on in Firebase yet.',
        'auth/network-request-failed': 'No internet connection. Check your connection and try again.',
        'neutrix/google-not-ready': 'Google sign-in in the app is still being set up. For now, use email and password (on the website you can set one with "Forgot password?").',
        'neutrix/cancelled': 'Google sign-in was cancelled.',
        'auth/too-many-requests-verify': 'Too many emails sent. Please wait a few minutes.',
        'auth/account-exists-with-different-credential': 'This email is already registered with another sign-in method. Try email and password.'
    };
    return map[code] || (err && err.message) || 'Something went wrong. Please try again.';
}

// After signing in, go back to the page that sent them here (default: the website)
function goNext() {
    const next = new URLSearchParams(location.search).get('next') || '';
    // Only pages of this site, e.g. "issues.html" or "index.html?issue=..."
    const safe = /^[a-z0-9_-]+\.html(\?[^#]*)?$/i.test(next) && !/^signin\.html/i.test(next);
    window.location.replace(safe ? next : 'home.html');
}

// ---------- Confirm your email ----------
let verifyUser = null, verifyTimer = 0, verifyName = '', verifyNew = false, lastSent = 0;
const FORM_PARTS = () => [document.querySelector('.auth-tabs'), $('googleBtn'), $('orText'), $('signInForm'), $('signUpForm')];
function showVerify(user, name, isNew) {
    verifyUser = user; verifyName = name || ''; verifyNew = !!isNew;
    FORM_PARTS().forEach(el => el && el.classList.add('hidden'));
    $('verifyBox').classList.remove('hidden');
    $('vEmail').textContent = user.email || '';
    $('authTitle').textContent = 'Confirm your email';
    $('authSub').textContent = 'One quick step to keep your medical records safe.';
    busy(false);
    clearInterval(verifyTimer);
    verifyTimer = setInterval(() => checkVerified(false), 5000);
}
function hideVerify() {
    clearInterval(verifyTimer); verifyUser = null;
    $('verifyBox').classList.add('hidden');
    ['.auth-tabs', '#googleBtn', '#orText'].forEach(q => document.querySelector(q).classList.remove('hidden'));
    setMode(mode);
}
async function checkVerified(loud) {
    if (!verifyUser) return;
    try {
        await verifyUser.reload();
        const { auth } = await NeutrixCloud.init();
        const u = auth.currentUser;
        if (u && u.emailVerified) {
            clearInterval(verifyTimer);
            await u.getIdToken(true);               // the new token says "verified"
            $('verifyBox').classList.add('hidden');
            await finish(u, verifyName, verifyNew);
        } else if (loud) {
            show('error', 'Not confirmed yet. Open the link in the email we sent, then try again.');
        }
    } catch (err) { if (loud) show('error', friendly(err)); }
}
$('vDone').addEventListener('click', () => checkVerified(true));
$('vResend').addEventListener('click', async () => {
    if (!verifyUser) return;
    const wait = Math.ceil((lastSent + 30000 - Date.now()) / 1000);
    if (wait > 0) { show('info', `Please wait ${wait} seconds before sending it again.`); return; }
    try {
        await NeutrixCloud.sendVerify(verifyUser);
        lastSent = Date.now();
        show('ok', `Sent again to ${verifyUser.email}. Check your inbox and spam folder.`);
    } catch (err) { show('error', friendly(err)); }
});
$('vOther').addEventListener('click', async () => {
    try { const { auth } = await NeutrixCloud.init(); await auth.signOut(); } catch (e) {}
    hideVerify();
    show();
});

async function finish(user, name, isNew) {
    if (NeutrixCloud.needsVerify && NeutrixCloud.needsVerify(user)) {
        if (isNew) {
            try { await NeutrixCloud.sendVerify(user); lastSent = Date.now(); } catch (e) { console.warn('[signin] verify email', e); }
        }
        showVerify(user, name, isNew);
        show(isNew ? 'ok' : 'info', isNew ? 'Account created. Check your email to confirm it.' : 'Please confirm your email first. Use “Send the email again” if you can’t find it.');
        return;
    }
    show('info', 'Signed in. Loading your saved data…');
    await NeutrixCloud.afterSignIn(user, name);
    show('ok', '✓ Welcome! Opening your workspace…');
    // New account (or no patient profile yet): fill in the patient profile first, then the dashboard
    const needsProfile = isNew || !localStorage.getItem('neutrix_hospital_profile');
    setTimeout(() => {
        if (needsProfile) window.location.replace('profile.html?back=issues.html');
        else goNext();
    }, 400);
}

// ---------- Not set up yet ----------
if (!NeutrixCloud.configured) {
    busy(true);
    show('error', 'Accounts are not set up yet: add the Firebase settings to frontend/firebase-config.js.');
} else {
    // Already signed in on this device? Skip the form.
    if (new URLSearchParams(location.search).get('verified')) show('ok', '✓ Email confirmed. Sign in to continue.');
    NeutrixCloud.currentUser().then(user => {
        if (user && NeutrixCloud.needsVerify && NeutrixCloud.needsVerify(user)) { showVerify(user, user.displayName); return; }
        if (user && localStorage.getItem('neutrix_authenticated') === 'true') {
            if (!localStorage.getItem('neutrix_hospital_profile')) window.location.replace('profile.html?back=issues.html');
            else goNext();
        }
    }).catch(err => show('error', 'Could not reach the sign-in service: ' + err.message));
}

// ---------- Email + password ----------
$('signInForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (navigator.onLine === false) { show('error', OFFLINE_SIGNIN); return; }
    busy(true);
    show();
    try {
        const { auth } = await NeutrixCloud.init();
        const cred = await auth.signInWithEmailAndPassword($('siEmail').value.trim(), $('siPassword').value);
        await finish(cred.user);
    } catch (err) {
        show('error', friendly(err));
        busy(false);
    }
});

$('signUpForm').addEventListener('submit', async e => {
    e.preventDefault();
    const name = $('suName').value.trim();
    const password = $('suPassword').value;
    if (password !== $('suConfirm').value) {
        show('error', 'The two passwords do not match.');
        return;
    }
    if (navigator.onLine === false) { show('error', OFFLINE_SIGNIN); return; }
    busy(true);
    show();
    try {
        const { auth } = await NeutrixCloud.init();
        const cred = await auth.createUserWithEmailAndPassword($('suEmail').value.trim(), password);
        if (name) await cred.user.updateProfile({ displayName: name });
        await finish(cred.user, name, true);
    } catch (err) {
        show('error', friendly(err));
        busy(false);
    }
});

$('forgotBtn').addEventListener('click', async () => {
    const email = $('siEmail').value.trim();
    if (!email) {
        show('error', 'Type your email address above first, then click "Forgot password?".');
        $('siEmail').focus();
        return;
    }
    try {
        const { auth } = await NeutrixCloud.init();
        await auth.sendPasswordResetEmail(email);
        show('ok', `If an account exists for ${email}, a password reset link has been sent. Check your inbox and spam folder.`);
    } catch (err) {
        show('error', friendly(err));
    }
});

// ---------- Google ----------
let googleHint = '';
$('googleBtn').addEventListener('click', async () => {
    busy(true);
    show();
    try {
        if (navigator.onLine === false) { show('error', OFFLINE_SIGNIN); busy(false); return; }
        const { auth } = await NeutrixCloud.init();
        let cred;
        if (window.NxNative && NxNative.isApp) {
            // Inside the Android app Google blocks its web sign-in window, so the phone's own Google sign-in is used
            const idToken = await NxNative.googleIdToken();
            cred = await auth.signInWithCredential(firebase.auth.GoogleAuthProvider.credential(idToken));
        } else {
            const provider = new firebase.auth.GoogleAuthProvider();
            provider.setCustomParameters(googleHint ? { login_hint: googleHint, prompt: 'select_account' } : { prompt: 'select_account' });
            cred = await auth.signInWithPopup(provider);
        }
        const isNew = !!(cred.additionalUserInfo && cred.additionalUserInfo.isNewUser);
        await finish(cred.user, cred.user.displayName, isNew);
    } catch (err) {
        show('error', friendly(err));
        busy(false);
    }
});


// ---------- Accounts used on this device: tap one to sign in to it (Switch account) ----------
(function () {
    if (!window.NeutrixCloud || !NeutrixCloud.accounts) return;
    const q = new URLSearchParams(location.search);
    const list = NeutrixCloud.accounts();
    const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    function pick(a) {
        try { setMode('signin'); } catch (e) {}
        if (a.via === 'google') { googleHint = a.email; $('googleBtn').click(); return; }
        $('siEmail').value = a.email; $('siPassword').value = ''; $('siPassword').focus();
        show('ok', 'Type the password for ' + a.email + '.');
    }
    if (list.length) {
        const st = document.createElement('style');
        st.textContent = `.si-accs { display: grid; gap: 8px; margin: 0 0 18px; } .si-accs .h { font-size: 12px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; opacity: .6; }
        .si-acc { display: flex; align-items: center; gap: 12px; width: 100%; text-align: left; padding: 10px 12px; border-radius: 14px; border: 1.5px solid var(--border-color, rgba(127,127,127,.22)); background: var(--card-bg, #fff); color: var(--text-primary); cursor: pointer; font: inherit; }
        .si-acc:hover, .si-acc:focus-visible, .si-acc.want { border-color: #14b8a6; background: rgba(20,184,166,.07); outline: none; }
        .si-acc .av { width: 36px; height: 36px; border-radius: 50%; flex-shrink: 0; display: grid; place-items: center; font-weight: 800; color: #fff; background: linear-gradient(135deg, #14b8a6, #6366f1); overflow: hidden; }
        .si-acc .av img { width: 100%; height: 100%; object-fit: cover; } .si-acc .w { flex: 1; min-width: 0; } .si-acc b { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .si-acc small { display: block; font-size: 12.5px; opacity: .7; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .si-acc .go { font-weight: 800; color: #0f766e; font-size: 13px; }`;
        document.head.appendChild(st);
        const box = document.createElement('div'); box.className = 'si-accs';
        box.innerHTML = `<span class="h">Accounts on this device</span>` + list.map((a, i) => `<button type="button" class="si-acc${q.get('switch') && q.get('switch').toLowerCase() === (a.email || '').toLowerCase() ? ' want' : ''}" data-i="${i}">
            <span class="av">${a.photo ? `<img src="${esc(a.photo)}" alt="" referrerpolicy="no-referrer">` : esc(((a.name || a.email || '?').trim()[0] || '?').toUpperCase())}</span>
            <span class="w"><b>${esc(a.name || a.email)}</b><small>${esc(a.email)}${a.via === 'google' ? ' · Google' : ''}</small></span><span class="go">Sign in →</span></button>`).join('');
        box.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) pick(list[+b.dataset.i]); });
        const tabs = document.querySelector('.auth-tabs'); tabs.parentNode.insertBefore(box, tabs.nextSibling);
    }
    // came here from "Switch account"
    const want = q.get('switch');
    if (want) {
        const a = list.find(x => (x.email || '').toLowerCase() === want.toLowerCase()) || { email: want, via: q.get('via') || 'password' };
        const h = document.getElementById('authTitle'); if (h) h.textContent = 'Switch account';
        const sub = document.getElementById('authSub'); if (sub) sub.textContent = 'Sign in as ' + a.email + (a.via === 'google' ? ' with Google.' : '.');
        if (a.via === 'google') { googleHint = a.email; const t = document.getElementById('googleText'); if (t) t.textContent = 'Continue as ' + a.email; }
        else { $('siEmail').value = a.email; setTimeout(() => $('siPassword').focus(), 300); }
    } else if (q.get('add')) {
        const h = document.getElementById('authTitle'); if (h) h.textContent = 'Add another account';
        const sub = document.getElementById('authSub'); if (sub) sub.textContent = 'Sign in or create an account. You can switch back any time from your profile picture.';
    }
})();
