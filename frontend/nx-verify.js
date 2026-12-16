// =====================================================
// nx-verify.js: identity checks on the Patient profile.
//  • Phone: "Verify" → a 6-digit code by SMS (or a voice call) → type it → ✅ Verified.
//  • Email: "Verify" → a 6-digit code by email (your Google email is verified already) → ✅ Verified.
//    Changing a verified number or email asks to verify it again.
//  • Aadhaar: the number is read from a photo of the Aadhaar card or the e-Aadhaar PDF; the name and age on it are matched with the profile
//    or your e-Aadhaar PDF. Locked PDFs: we try the usual password (first 4 letters of the name in CAPITALS + year of
//    birth); if that isn't it, we ask. Each detail shows ✓ or ✗ side by side. The document is not kept: only
//    "verified", the name and date on the card, and the last 4 digits.
// Results are stored by the server (verified/{uid}); this page only shows them.
// =====================================================
(function () {
    if (window.NxVerify) return;
    const ml = () => window.neutrixLang === 'Malayalam';
    const L = (en, m) => (ml() && m ? m : en);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const $ = id => document.getElementById(id);
    const base = () => window.API_BASE || '';
    let st = null, signedIn = null, aFile = null, needPw = false, aBusy = false, aResult = null, aErr = '', aTip = '', aCode = '', aQr = null, admin = false;
    const person = () => { try { return Storage.prototype.getItem.call(localStorage, 'neutrixActivePerson') || 'me'; } catch (e) { return 'me'; } };
    const normPhone = p => { const d = String(p || '').replace(/[^\d+]/g, ''); if (d.startsWith('+')) return d; const x = d.replace(/^0+/, ''); return x.length === 10 ? '+91' + x : x.length === 12 && x.startsWith('91') ? '+' + x : d; };

    // Verhoeff check digit (a real Aadhaar number passes it)
    const VD = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
    const VP = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
    function aadhaarOk(n) { const d = String(n || '').replace(/\D/g, ''); if (d.length !== 12 || /^[01]/.test(d)) return false; let c = 0; [...d].reverse().forEach((ch, i) => { c = VD[c][VP[i % 8][+ch]]; }); return c === 0; }

    async function token() {
        if (!window.NeutrixCloud) return null;
        try { const { auth } = await NeutrixCloud.init(); const u = auth.currentUser || (await NeutrixCloud.currentUser()); return u ? await u.getIdToken() : null; } catch (e) { return null; }
    }
    async function api(path, body, form) {
        const t = await token();
        if (!t) throw new Error(L('Please sign in first.', 'ആദ്യം സൈൻ ഇൻ ചെയ്യുക.'));
        const r = await fetch(base() + path, form ? { method: 'POST', headers: { Authorization: 'Bearer ' + t }, body: form }
            : { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: JSON.stringify(body || {}) });
        return r.json();
    }

    const css = `
    .nxv-pill { display: inline-flex; align-items: center; gap: 5px; margin-left: 8px; padding: 2px 9px; border-radius: 99px; font: 800 11.5px Inter, sans-serif; vertical-align: middle; }
    .nxv-pill.ok { background: rgba(34, 197, 94, .14); color: #15803d; } [data-theme="dark"] .nxv-pill.ok { color: #86efac; }
    .nxv-pill.no { background: rgba(245, 158, 11, .14); color: #b45309; } [data-theme="dark"] .nxv-pill.no { color: #fcd34d; }
    .nxv-act { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-top: 8px; }
    .nxv-btn { display: inline-flex; align-items: center; gap: 6px; min-height: 38px; padding: 0 14px; border-radius: 12px; cursor: pointer; border: 1.5px solid #0d9488; background: rgba(13, 148, 136, .08); color: #0f766e; font: 800 13px Inter, sans-serif; }
    [data-theme="dark"] .nxv-btn { color: #5eead4; border-color: #2dd4bf; }
    .nxv-btn.solid { background: linear-gradient(135deg, #14b8a6, #0f766e); color: #fff; border: 0; }
    .nxv-btn:disabled { opacity: .55; cursor: wait; }
    .nxv-code { width: 150px; min-height: 40px; text-align: center; letter-spacing: .4em; font: 800 18px Inter, monospace; border-radius: 12px; border: 1.5px solid var(--border-color, rgba(127,127,127,.35)); background: transparent; color: var(--text-primary); }
    .nxv-msg { font-size: 12.5px; font-weight: 600; } .nxv-msg.err { color: #dc2626; } .nxv-msg.ok { color: #15803d; }
    [data-theme="dark"] .nxv-msg.err { color: #fca5a5; } [data-theme="dark"] .nxv-msg.ok { color: #86efac; }
    .nxv-card { margin: 18px 0; padding: 18px; border-radius: 22px; border: 1.5px solid rgba(99, 102, 241, .3); background: linear-gradient(180deg, rgba(99, 102, 241, .06), transparent); }
    .nxv-card h3 { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin: 0 0 4px; font: 800 17px Inter, system-ui, sans-serif; color: var(--text-primary); }
    .nxv-card p.s { margin: 0 0 14px; font-size: 13.5px; color: var(--text-secondary); line-height: 1.5; }
    .nxv-grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); }
    .nxv-grid label { display: grid; gap: 6px; font-size: 13px; font-weight: 700; color: var(--text-secondary); }
    .nxv-drop { display: flex; align-items: center; gap: 12px; padding: 14px; border-radius: 16px; border: 2px dashed rgba(99, 102, 241, .35); cursor: pointer; color: var(--text-primary); font-size: 14px; }
    .nxv-drop b { display: block; } .nxv-drop small { color: var(--text-secondary); }
    .nxv-drop .ic { font-size: 30px; }
    .nxv-pw { margin-top: 12px; padding: 14px; border-radius: 16px; background: rgba(245, 158, 11, .08); border: 1px solid rgba(245, 158, 11, .3); }
    .nxv-pw b { display: block; margin-bottom: 4px; color: var(--text-primary); } .nxv-pw small { display: block; color: var(--text-secondary); margin-bottom: 8px; line-height: 1.45; }
    .nxv-pw .r { display: flex; gap: 8px; flex-wrap: wrap; } .nxv-pw input { flex: 1 1 180px; min-height: 42px; padding: 0 12px; border-radius: 12px; border: 1.5px solid var(--border-color, rgba(127,127,127,.35)); background: transparent; color: var(--text-primary); font: 700 15px Inter, monospace; letter-spacing: .06em; }
    .nxv-res { margin-top: 14px; border-radius: 16px; overflow: hidden; border: 1px solid var(--border-color, rgba(127,127,127,.22)); }
    .nxv-res .hd { padding: 12px 14px; font-weight: 800; color: #fff; } .nxv-res .hd.ok { background: #16a34a; } .nxv-res .hd.no { background: #dc2626; }
    .nxv-res tr.bad td { background: rgba(220, 38, 38, .05); }
    .nxv-res tr.tip td { font-size: 13px; padding-top: 0; background: rgba(220, 38, 38, .05); color: var(--text-secondary, #475569); }
    .nxv-res tr.tip .nxv-btn { margin-left: 6px; padding: 4px 10px; font-size: 12.5px; }
    .nxv-fail { margin-top: 12px; padding: 12px 14px; border-radius: 14px; background: rgba(245, 158, 11, .1); border: 1.5px solid rgba(245, 158, 11, .45); display: grid; gap: 6px; font-size: 14px; }
    .nxv-fail.fake { background: rgba(220, 38, 38, .08); border-color: rgba(220, 38, 38, .45); }
    .nxv-fail small { font-size: 13px; line-height: 1.5; opacity: .85; }
    .nxv-qrrow { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin: 4px 0 12px; font-size: 13.5px; color: var(--text-secondary, #64748b); }
    .nxq-card { margin-top: 12px; border-radius: 16px; border: 1.5px solid rgba(20, 184, 166, .4); background: rgba(20, 184, 166, .06); padding: 12px 14px; }
    .nxq-card .t { font-weight: 800; margin-bottom: 8px; color: var(--text-primary); }
    .nxq-card dl { margin: 0; display: grid; grid-template-columns: max-content 1fr; gap: 6px 14px; font-size: 14px; }
    .nxq-card dt { font-weight: 700; color: var(--text-secondary, #64748b); } .nxq-card dd { margin: 0; color: var(--text-primary); overflow-wrap: anywhere; }
    .nxv-res table { width: 100%; border-collapse: collapse; font-size: 13.5px; color: var(--text-primary); }
    .nxv-res td, .nxv-res th { padding: 9px 12px; border-top: 1px solid var(--border-color, rgba(127,127,127,.18)); text-align: left; }
    .nxv-res th { font-size: 12px; color: var(--text-secondary); font-weight: 700; }
    .nxv-done { display: flex; align-items: center; gap: 12px; padding: 14px; border-radius: 16px; background: rgba(34, 197, 94, .1); border: 1px solid rgba(34, 197, 94, .3); color: var(--text-primary); font-size: 14px; }
    .nxv-done .ic { font-size: 30px; }
    .nxv-spin { width: 16px; height: 16px; border-radius: 50%; border: 3px solid rgba(255, 255, 255, .4); border-top-color: #fff; animation: nxvS .8s linear infinite; display: inline-block; }
    @keyframes nxvS { to { transform: rotate(360deg); } }`;
    const s0 = document.createElement('style'); s0.textContent = css; document.head.appendChild(s0);

    // ---------- phone / email ----------
    function slot(inputId, kind) {
        const inp = $(inputId);
        if (!inp) return null;
        const grp = inp.closest('.form-group') || inp.parentElement;
        let box = grp.querySelector('.nxv-act[data-k="' + kind + '"]');
        if (!box) { box = document.createElement('div'); box.className = 'nxv-act'; box.dataset.k = kind; grp.appendChild(box); }
        let pill = grp.querySelector('label .nxv-pill');
        if (!pill) { pill = document.createElement('span'); pill.className = 'nxv-pill'; const lab = grp.querySelector('label'); if (lab) lab.appendChild(pill); }
        return { inp, box, pill };
    }
    const flow = { phone: { step: 'idle', msg: '', cls: '' }, email: { step: 'idle', msg: '', cls: '' } };
    function verifiedValue(kind) {
        if (!st) return '';
        return kind === 'phone' ? (st.phone && st.phone.number) || '' : (st.email && st.email.address) || '';
    }
    function isVerified(kind, val) {
        const v = verifiedValue(kind);
        if (!v || !val) return false;
        return kind === 'phone' ? normPhone(val) === v : String(val).trim().toLowerCase() === v;
    }
    function paint(kind) {
        if (kind === 'phone') return;   // phone codes are off (needs a paid SMS service); email codes only
        const s = slot(kind === 'phone' ? 'patientPhone' : 'patientEmail', kind);
        if (!s) return;
        const val = s.inp.value.trim(), f = flow[kind];
        const ok = isVerified(kind, val);
        s.pill.className = 'nxv-pill ' + (ok ? 'ok' : 'no');
        s.pill.textContent = ok ? '✓ ' + L('Verified', 'സ്ഥിരീകരിച്ചു') : val ? L('Not verified', 'സ്ഥിരീകരിച്ചിട്ടില്ല') : '';
        s.pill.hidden = !val || signedIn === false;
        if (ok || !val || signedIn === false) { s.box.innerHTML = signedIn === false && val ? `<span class="nxv-msg">${esc(L('Sign in to verify.', 'സ്ഥിരീകരിക്കാൻ സൈൻ ഇൻ ചെയ്യുക.'))}</span>` : ''; return; }
        if (kind === 'phone' && st && !st.phoneReady) { s.box.innerHTML = `<span class="nxv-msg">${esc(L('Phone verification is coming soon.', 'ഫോൺ സ്ഥിരീകരണം ഉടൻ വരുന്നു.'))}</span>`; return; }
        s.box.innerHTML = f.step === 'code'
            ? `<input class="nxv-code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="••••••" data-v="code" data-k="${kind}" aria-label="${esc(L('Code', 'കോഡ്'))}">
               <button type="button" class="nxv-btn solid" data-v="check" data-k="${kind}">${esc(L('Confirm', 'ഉറപ്പിക്കുക'))}</button>
               <button type="button" class="nxv-btn" data-v="send" data-k="${kind}">${esc(L('Send again', 'വീണ്ടും അയയ്ക്കുക'))}</button>
               ${kind === 'phone' ? `<button type="button" class="nxv-btn" data-v="call" data-k="phone">📞 ${esc(L('Call me instead', 'പകരം വിളിക്കുക'))}</button>` : ''}
               <span class="nxv-msg ${f.cls}">${esc(f.msg)}</span>${f.expires ? `<span class="nxv-msg" data-timer="${kind}"></span>` : ''}`
            : `<button type="button" class="nxv-btn" data-v="send" data-k="${kind}">${kind === 'phone' ? '📱 ' + esc(L('Verify with SMS code', 'SMS കോഡ് വഴി സ്ഥിരീകരിക്കുക')) : '✉️ ' + esc(L('Verify with email code', 'ഇമെയിൽ കോഡ് വഴി സ്ഥിരീകരിക്കുക'))}</button><span class="nxv-msg ${f.cls}">${esc(f.msg)}</span>`;
    }
    async function act(kind, what, btn) {
        const s = slot(kind === 'phone' ? 'patientPhone' : 'patientEmail', kind);
        const f = flow[kind];
        if (btn) btn.disabled = true;
        try {
            if (what === 'send' || what === 'call') {
                const j = kind === 'phone' ? await api('/api/verify/phone/start', { phone: s.inp.value, channel: what === 'call' ? 'call' : 'sms' }) : await api('/api/verify/email/start', { email: s.inp.value });
                if (j.verified) { await load(); f.step = 'idle'; f.msg = ''; }
                else if (j.ok) { f.step = 'code'; f.cls = 'ok'; f.expires = j.expires_in ? Date.now() + j.expires_in * 1000 : 0; f.msg = kind === 'phone' ? L(what === 'call' ? `Calling ${j.to} with the code…` : `Code sent to ${j.to}.`, `${j.to}-ലേക്ക് കോഡ് അയച്ചു.`) : (j.message || ''); }
                else { f.cls = 'err'; f.msg = j.message || L('Could not send.', 'അയയ്ക്കാനായില്ല.'); }
            } else {
                const code = (s.box.querySelector('[data-v="code"]') || {}).value || '';
                const j = kind === 'phone' ? await api('/api/verify/phone/check', { phone: s.inp.value, code }) : await api('/api/verify/email/check', { code });
                if (j.ok) { f.step = 'idle'; f.msg = ''; f.expires = 0; await load(); if (window.showToast) showToast('✅ ' + j.message, 'success'); }
                else { f.cls = 'err'; f.msg = j.message || ''; }
            }
        } catch (e) { f.cls = 'err'; f.msg = e.message; }
        paint(kind);
        const c = s.box.querySelector('[data-v="code"]'); if (c) c.focus();
    }

    // the email code works for 2 minutes: show the time left, then say it has expired
    setInterval(() => {
        document.querySelectorAll('[data-timer]').forEach(el => {
            const f = flow[el.dataset.timer];
            if (!f || !f.expires) return;
            const left = Math.max(0, Math.round((f.expires - Date.now()) / 1000));
            if (left > 0) { el.className = 'nxv-msg'; el.textContent = '⏱ ' + L('Code works for', 'കോഡ് സാധുത') + ' ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'); }
            else { el.className = 'nxv-msg err'; el.textContent = L('The code has expired. Tap Send again.', 'കോഡ് കാലഹരണപ്പെട്ടു. വീണ്ടും അയയ്ക്കുക.'); }
        });
    }, 1000);
    // typing all 6 digits confirms by itself
    document.addEventListener('input', e => {
        const c = e.target.closest && e.target.closest('.nxv-code');
        if (c && c.value.replace(/\D/g, '').length === 6) { const b = c.parentElement.querySelector('[data-v="check"]'); if (b && !b.disabled) b.click(); }
    });

    // ---------- Aadhaar ----------
    function qrLib() {
        if (window.NxAadhaarQR) return Promise.resolve(window.NxAadhaarQR);
        return new Promise((res, rej) => {
            let s = document.querySelector('script[data-nx-aqr]');
            if (!s) { s = document.createElement('script'); s.src = 'nx-aadhaar-qr.js?v=20261215a'; s.dataset.nxAqr = '1'; document.head.appendChild(s); }
            s.addEventListener('load', () => res(window.NxAadhaarQR)); s.addEventListener('error', () => rej(new Error(L('Could not load the QR reader.', 'QR റീഡർ ലോഡ് ആയില്ല.'))));
        });
    }
    function aadhaarCard() {
        const anchor = $('abha') && ($('abha').closest('.form-grid-2') || $('abha').closest('.form-group'));
        if (!anchor) return null;
        let card = $('nxvAadhaar');
        if (!card) { card = document.createElement('div'); card.id = 'nxvAadhaar'; card.className = 'nxv-card'; card.style.gridColumn = '1 / -1'; anchor.insertAdjacentElement('afterend', card); }
        return card;
    }
    function paintAadhaar() {
        const card = aadhaarCard();
        if (!card) return;
        const v = st && st.people && st.people[person()] && st.people[person()].aadhaar;
        const head = `<h3>🪪 ${esc(L('Verify your identity with Aadhaar', 'ആധാർ ഉപയോഗിച്ച് സ്ഥിരീകരിക്കുക'))}${v && v.verified ? `<span class="nxv-pill ok">✓ ${esc(L('Verified', 'സ്ഥിരീകരിച്ചു'))}</span>` : ''}</h3>`;
        if (signedIn === false) { card.innerHTML = head + `<p class="s">${esc(L('Sign in to verify your identity.', 'സ്ഥിരീകരിക്കാൻ സൈൻ ഇൻ ചെയ്യുക.'))}</p>`; return; }
        if (v && v.verified && !card.dataset.redo) {
            card.innerHTML = head + `<div class="nxv-done"><span class="ic">✅</span><div><b>${esc(v.name || '')}</b><br>${esc(L('Date of birth', 'ജനനത്തീയതി'))}: ${esc(v.dob || '–')}${v.last4 ? ` · Aadhaar XXXX XXXX ${esc(v.last4)}` : ''}<br><small>${esc(L('Matched with your', 'ഒത്തുനോക്കിയത്'))} ${esc(v.source || 'Aadhaar')} · ${esc(new Date(v.at).toLocaleDateString())}</small></div></div>
                <div class="nxv-act"><button type="button" class="nxv-btn" data-a="redo">🔄 ${esc(L('Check again', 'വീണ്ടും പരിശോധിക്കുക'))}</button></div>`;
            return;
        }
        const r = aResult;
        const name = ($('patientName') || {}).value || '', dob = ($('dob') || {}).value || '';
        card.innerHTML = head + `<p class="s">${esc(L('Scan or take a photo of the side of your Aadhaar that has the QR code (the big square barcode). The QR code holds UIDAI’s own copy of your details, so we can read them and check that the name and age match your profile above. You can also upload your e-Aadhaar PDF. Your document is not kept; only the last 4 digits are saved.', 'ആധാറിൽ QR കോഡ് (വലിയ ചതുര ബാർകോഡ്) ഉള്ള ഭാഗം സ്കാൻ ചെയ്യുക അല്ലെങ്കിൽ ഫോട്ടോ എടുക്കുക. പേരും വയസ്സും പ്രൊഫൈലുമായി ഒത്തുനോക്കും. e-Aadhaar PDF-ഉം ഉപയോഗിക്കാം. രേഖ സൂക്ഷിക്കില്ല; അവസാന 4 അക്കങ്ങൾ മാത്രം.'))}</p>
            <div class="nxv-qrrow"><button type="button" class="nxv-btn solid" data-a="scan">📷 ${esc(L('Scan QR code', 'QR കോഡ് സ്കാൻ ചെയ്യുക'))}</button><span>${esc(L('or choose a photo of the QR side, or the e-Aadhaar PDF', 'അല്ലെങ്കിൽ QR ഭാഗത്തിന്റെ ഫോട്ടോ / e-Aadhaar PDF'))}</span></div>
            <div class="nxv-grid">
                <label>${esc(L('Aadhaar card photo or e-Aadhaar PDF', 'ആധാർ ഫോട്ടോ അല്ലെങ്കിൽ e-Aadhaar PDF'))}
                    <span class="nxv-drop" role="button" tabindex="0" data-a="pick"><span class="ic">${aFile ? (/pdf$/i.test(aFile.name) ? '📄' : '🖼️') : '📎'}</span><span><b>${esc(aFile ? aFile.name : L('Choose a photo or PDF', 'ഫോട്ടോ അല്ലെങ്കിൽ PDF തിരഞ്ഞെടുക്കുക'))}</b><small>${esc(aFile ? L('Tap to change', 'മാറ്റാൻ തൊടുക') : L('JPG, PNG or PDF · up to 10 MB', 'JPG, PNG, PDF · 10 MB വരെ'))}</small></span></span>
                    <input type="file" id="nxvFile" accept="image/*,application/pdf" hidden></label>
                <label>${esc(L('Aadhaar number (12 digits)', 'ആധാർ നമ്പർ (12 അക്കം)'))}<input id="nxvNum" class="modern-input" readonly tabindex="-1" style="background:var(--pill-bg, rgba(127,127,127,.08));cursor:default;letter-spacing:1px" placeholder="${esc(L('Filled in from your card', 'കാർഡിൽ നിന്ന് സ്വയം വരും'))}" value="${esc(card.dataset.num || '')}"><span class="nxv-msg ${card.dataset.num ? 'ok' : ''}" id="nxvNumMsg">${card.dataset.num ? '✓ ' + esc(L('Read from your card', 'കാർഡിൽ നിന്ന് എടുത്തു')) : ''}</span></label>
            </div>
            ${qrShow(r)}
            ${needPw ? `<div class="nxv-pw"><b>🔒 ${esc(L('This e-Aadhaar PDF is locked', 'ഈ e-Aadhaar PDF ലോക്ക് ആണ്'))}</b>
                <small>${esc(L('The password is the first 4 letters of your name in CAPITALS and your year of birth.', 'പാസ്‌വേഡ്: പേരിന്റെ ആദ്യ 4 അക്ഷരം (CAPITAL) + ജനന വർഷം.'))} ${esc(L('Example:', 'ഉദാഹരണം:'))} <b style="display:inline">${esc((name.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4) || 'ASHA') + ((dob.match(/\d{4}/) || ['1962'])[0]))}</b></small>
                <div class="r"><input id="nxvPw" type="password" autocomplete="off" placeholder="${esc(L('PDF password', 'PDF പാസ്‌വേഡ്'))}"><button type="button" class="nxv-btn" data-a="showpw">👁</button><button type="button" class="nxv-btn solid" data-a="check">${esc(L('Unlock and check', 'തുറന്ന് പരിശോധിക്കുക'))}</button></div></div>` : ''}
            ${aErr ? `<div class="nxv-fail ${/edited|qr_mismatch|pdf_/.test(aCode) ? 'fake' : ''}"><b>${/edited|qr_mismatch|pdf_/.test(aCode) ? '🚫' : '⚠️'} ${esc(aErr)}</b>${aTip ? `<small>💡 ${esc(aTip)}</small>` : ''}</div>` : ''}
            ${r && r.checks ? `<div class="nxv-res"><div class="hd ${r.verified ? 'ok' : 'no'}">${r.verified ? '✅' : '❌'} ${esc(r.message || '')}</div>
                <table><tr><th></th><th>${esc(L('Your profile', 'നിങ്ങളുടെ പ്രൊഫൈൽ'))}</th><th>${esc(L('On the card', 'കാർഡിൽ'))}</th><th></th></tr>
                ${r.checks.map(c => `<tr class="${c.ok ? '' : 'bad'}"><td><b>${esc({ name: L('Name', 'പേര്'), dob: L('Date of birth', 'ജനനത്തീയതി'), age: L('Age', 'വയസ്സ്'), gender: L('Gender', 'ലിംഗം'), number: 'Aadhaar' }[c.field] || c.field)}</b></td><td>${esc(c.typed || '–')}</td><td>${esc(c.card || '–')}</td><td>${c.ok ? '✅' : c.close ? '🟡' : '❌'}</td></tr>${!c.ok && c.tip ? `<tr class="tip"><td colspan="4">💡 ${esc(c.tip)} <button type="button" class="nxv-btn" data-a="fix" data-f="${c.field === 'name' ? 'patientName' : 'dob'}">✏️ ${esc(L('Fix', 'തിരുത്തുക'))}</button></td></tr>` : ''}`).join('')}</table>${r.verified && (r.qr || r.signed) ? `<p class="nxv-msg ok" style="margin:8px 12px">🔐 ${esc(r.signed ? L('Original UIDAI-signed e-Aadhaar', 'UIDAI ഒപ്പിട്ട യഥാർത്ഥ e-Aadhaar') : L('Card details match its QR code', 'കാർഡ് വിവരങ്ങൾ QR കോഡുമായി ഒത്തു'))}</p>` : ''}</div>` : ''}
            ${needPw ? '' : `<div class="nxv-act"><button type="button" class="nxv-btn solid" data-a="check"${aBusy ? ' disabled' : ''}>${aBusy ? '<span class="nxv-spin"></span> ' + esc(L('Checking…', 'പരിശോധിക്കുന്നു…')) : (aQr && !aFile ? '✅ ' + esc(L('Verify with these details', 'ഈ വിവരങ്ങൾ വെച്ച് സ്ഥിരീകരിക്കുക')) : '🔍 ' + esc(L('Check with Aadhaar', 'ആധാറുമായി പരിശോധിക്കുക')))}</button></div>`}`;
        const f = $('nxvFile'); if (f) f.addEventListener('change', e => { aFile = e.target.files[0] || null; needPw = false; delete card.dataset.num; aResult = null; aErr = ''; aTip = ''; aCode = ''; aQr = null; paintAadhaar();
            if (aFile && /^image\//.test(aFile.type)) { const mine = aFile; qrLib().then(Q => Q.fromFile(mine)).then(got => { if (got && aFile === mine) { aQr = got; if (got.details.last4) card.dataset.num = 'XXXX XXXX ' + got.details.last4; paintAadhaar(); } }).catch(() => {}); } });
    }
    function qrShow(r) {
        const d = (aQr && aQr.details) || (r && r.qr_details);
        if (!d) return '';
        if (window.NxAadhaarQR) return NxAadhaarQR.card(d);
        return `<div class="nxq-card"><div class="t">🔳 ${esc(L('Details in your Aadhaar QR code', 'ആധാർ QR കോഡിലെ വിവരങ്ങൾ'))}</div><dl><dt>${esc(L('Name', 'പേര്'))}</dt><dd>${esc(d.name)}</dd><dt>${esc(L('Date of birth', 'ജനനത്തീയതി'))}</dt><dd>${esc(d.dob)}</dd></dl></div>`;
    }
    async function scanQr() {
        aErr = ''; aTip = ''; aCode = '';
        let got = null;
        try { const Q = await qrLib(); got = await Q.scan(); } catch (e) { aErr = e.message; return paintAadhaar(); }
        if (!got) return;
        aQr = got; aFile = null; needPw = false; aResult = null;
        const card = aadhaarCard(); if (got.details.last4) card.dataset.num = 'XXXX XXXX ' + got.details.last4;
        paintAadhaar();
        checkQr();
    }
    async function checkQr() {
        const name = ($('patientName') || {}).value || '', dob = ($('dob') || {}).value || '';
        aErr = ''; aTip = ''; aCode = '';
        if (!name.trim() || !dob) { aErr = L('Fill in your full name and date of birth above first.', 'ആദ്യം മുകളിൽ പേരും ജനനത്തീയതിയും നൽകുക.'); return paintAadhaar(); }
        aBusy = true; paintAadhaar();
        try {
            const j = await api('/api/verify/aadhaar-qr', { qr: aQr.text, name, dob, person: person() });
            if (!j.ok) { aErr = j.message; aTip = j.tip || ''; aCode = j.code || ''; aResult = null; }
            else { aResult = j; if (j.number) aadhaarCard().dataset.num = j.number; if (j.verified) { delete aadhaarCard().dataset.redo; await load(); if (window.showToast) showToast('✅ ' + L('Identity verified with Aadhaar', 'ആധാർ ഉപയോഗിച്ച് സ്ഥിരീകരിച്ചു'), 'success'); } }
        } catch (e) { aErr = e.message; }
        aBusy = false; paintAadhaar();
    }
    async function checkAadhaar() {
        if (!aFile && aQr) return checkQr();
        aErr = ''; aTip = ''; aCode = '';
        if (!aFile) { aErr = L('Choose your Aadhaar photo or e-Aadhaar PDF first.', 'ആദ്യം ആധാർ ഫോട്ടോ അല്ലെങ്കിൽ PDF തിരഞ്ഞെടുക്കുക.'); return paintAadhaar(); }
        const name = ($('patientName') || {}).value || '', dob = ($('dob') || {}).value || '';
        if (!name.trim() || !dob) { aErr = L('Fill in your full name and date of birth above first.', 'ആദ്യം മുകളിൽ പേരും ജനനത്തീയതിയും നൽകുക.'); return paintAadhaar(); }
        const fd = new FormData();
        let f = aFile;
        if (!/pdf$/i.test(f.name) && window.NxCamera && NxCamera.shrink) try { f = await NxCamera.shrink(f, 2000); } catch (e) {}
        fd.append('file', f, f.name || 'aadhaar.jpg');
        fd.append('name', name); fd.append('dob', dob); fd.append('person', person());
        fd.append('password', needPw ? (($('nxvPw') || {}).value || '') : '');
        aBusy = true; paintAadhaar();
        try {
            const j = await api('/api/verify/aadhaar', null, fd);
            if (j.needs_password) { needPw = true; aErr = j.wrong ? L('That password didn\'t work. Check the capitals and the year.', 'പാസ്‌വേഡ് ശരിയല്ല.') : ''; aResult = null; }
            else if (!j.ok) { aErr = j.message; aTip = j.tip || ''; aCode = j.code || ''; aResult = null; }
            else { needPw = false; aResult = j; if (j.number) aadhaarCard().dataset.num = j.number; if (j.verified) { delete aadhaarCard().dataset.redo; await load(); if (window.showToast) showToast('✅ ' + L('Identity verified with Aadhaar', 'ആധാർ ഉപയോഗിച്ച് സ്ഥിരീകരിച്ചു'), 'success'); } }
        } catch (e) { aErr = e.message; }
        aBusy = false; paintAadhaar();
        if (needPw) { const p = $('nxvPw'); if (p) p.focus(); }
    }

    // ---------- wiring ----------
    const fullyVerified = () => !!(st && st.people && st.people.me && st.people.me.aadhaar && st.people.me.aadhaar.verified && (st.email || st.phone));
    async function load() {
        try {
            const t = await token();
            signedIn = !!t;
            if (t) { const j = await api('/api/verify/status', {}); if (j.ok) st = j; }
            try { const u = await NeutrixCloud.currentUser(); admin = !!(u && NeutrixCloud.isAdmin && NeutrixCloud.isAdmin(u)); } catch (e) {}
        } catch (e) {}
        if (st) try { Storage.prototype.setItem.call(localStorage, 'nxVerified', admin || fullyVerified() ? '1' : '0'); } catch (e) {}
        paint('phone'); paint('email'); paintAadhaar(); banner();
    }
    // the steps still to do, at the top of the profile
    function banner() {
        if (window.NX_DEMO || admin || person() !== 'me') { const b = $('nxvSteps'); if (b) b.remove(); return; }
        const form = document.querySelector('form') || document.querySelector('.ehr-card');
        if (!form) return;
        let b = $('nxvSteps');
        if (fullyVerified()) { if (b) b.remove(); return; }
        if (!b) { b = document.createElement('div'); b.id = 'nxvSteps'; b.className = 'nxv-card'; b.style.borderColor = 'rgba(245,158,11,.5)'; form.insertAdjacentElement('beforebegin', b); }
        const a = !!(st && st.people && st.people.me && st.people.me.aadhaar && st.people.me.aadhaar.verified), c = !!(st && (st.email || st.phone));
        b.innerHTML = `<h3>🛡️ ${esc(L('Verify your identity to use Neutrix', 'ന്യൂട്രിക്സ് ഉപയോഗിക്കാൻ സ്ഥിരീകരിക്കുക'))}</h3>
            <p class="s" style="margin-bottom:8px">${esc(L('Required for every account: your Aadhaar and your email.', 'എല്ലാ അക്കൗണ്ടിനും നിർബന്ധം: ആധാറും ഇമെയിലും.'))}</p>
            <div style="display:grid;gap:6px;font-weight:700;font-size:14px">
                <span>${signedIn ? '✅' : '⬜'} ${esc(L('Signed in', 'സൈൻ ഇൻ'))}</span>
                <a href="#nxvAadhaar" style="color:inherit">${a ? '✅' : '⬜'} ${esc(L('Aadhaar verified', 'ആധാർ സ്ഥിരീകരിച്ചു'))}</a>
                <a href="#patientEmail" style="color:inherit">${c ? '✅' : '⬜'} ${esc(L('Email verified', 'ഇമെയിൽ സ്ഥിരീകരിച്ചു'))}</a></div>`;
    }
    // the profile can't be saved until the account holder is verified
    document.addEventListener('submit', async e => {
        if (window.NX_DEMO || admin || person() !== 'me' || !e.target.closest || !e.target.querySelector('#patientName')) return;
        if (fullyVerified()) return;
        e.preventDefault(); e.stopImmediatePropagation();
        const msg = !signedIn ? L('Please sign in, then verify your Aadhaar and your email before saving.', 'സൈൻ ഇൻ ചെയ്ത് ആധാറും ഇമെയിൽ/ഫോണും സ്ഥിരീകരിക്കുക.')
            : !(st && st.people && st.people.me && st.people.me.aadhaar && st.people.me.aadhaar.verified) ? L('Verify your identity with Aadhaar first (the Aadhaar box on this page).', 'ആദ്യം ആധാർ ഉപയോഗിച്ച് സ്ഥിരീകരിക്കുക.')
            : L('Verify your email with a code first.', 'ആദ്യം ഇമെയിൽ കോഡ് ഉപയോഗിച്ച് സ്ഥിരീകരിക്കുക.');
        if (window.NxDialog) NxDialog.alert({ icon: '🛡️', title: L('Verification needed', 'സ്ഥിരീകരണം വേണം'), text: msg }); else alert(msg);
        const target = !(st && st.people && st.people.me && st.people.me.aadhaar && st.people.me.aadhaar.verified) ? $('nxvAadhaar') : $('patientEmail');
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, true);
    document.addEventListener('click', e => {
        const b = e.target.closest('[data-v],[data-a]');
        if (!b || !b.closest('.nxv-act,.nxv-card')) return;
        if (b.dataset.v) { e.preventDefault(); act(b.dataset.k, b.dataset.v, b); return; }
        const a = b.dataset.a;
        if (a === 'pick') $('nxvFile').click();
        if (a === 'scan') { e.preventDefault(); scanQr(); }
        if (a === 'check') { e.preventDefault(); checkAadhaar(); }
        if (a === 'redo') { aadhaarCard().dataset.redo = '1'; paintAadhaar(); }
        if (a === 'fix') { const t = $(e.target.closest('[data-f]').dataset.f); if (t) { t.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => t.focus(), 350); } }
        if (a === 'showpw') { const p = $('nxvPw'); p.type = p.type === 'password' ? 'text' : 'password'; }
    });
    document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.closest('.nxv-drop')) $('nxvFile').click(); if (e.key === 'Enter' && e.target.id === 'nxvPw') { e.preventDefault(); checkAadhaar(); } if (e.key === 'Enter' && e.target.dataset && e.target.dataset.v === 'code') { e.preventDefault(); act(e.target.dataset.k, 'check'); } });
    ['patientPhone', 'patientEmail'].forEach(id => { const i = $(id); if (i) i.addEventListener('input', () => { const k = id === 'patientPhone' ? 'phone' : 'email'; flow[k].step = 'idle'; flow[k].msg = ''; paint(k); }); });
    function start() { paint('phone'); paint('email'); paintAadhaar(); load(); setTimeout(() => { paint('phone'); paint('email'); }, 1500);
        if (location.hash === '#verify') setTimeout(() => { const t = $('nxvSteps') || $('nxvAadhaar'); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 1200); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(start, 300)); else setTimeout(start, 300);
    document.addEventListener('neutrix:langchange', () => { paint('phone'); paint('email'); paintAadhaar(); });
    window.NxVerify = { load, aadhaarOk };
})();
