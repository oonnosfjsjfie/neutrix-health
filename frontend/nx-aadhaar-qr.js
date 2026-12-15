// =====================================================
// nx-aadhaar-qr.js: read the QR code on an Aadhaar card, e-Aadhaar or m-Aadhaar, right in the browser.
//   NxAadhaarQR.scan()          → opens the camera, scans live; resolves { text, details } (or null if closed)
//   NxAadhaarQR.fromFile(file)  → reads the QR from a photo;     resolves { text, details } (or null)
//   NxAadhaarQR.parse(text)     → details { name, dob, gender, last4, address, kind } (or null)
// Secure QR (2019+): a big decimal number → gzip → fields split by byte 255. Old QR: XML.
// Uses the browser's own BarcodeDetector when it reads QR codes, otherwise the bundled ZXing reader (vendor/zxing).
// The server decodes the QR text again itself before trusting anything.
// =====================================================
(function () {
    if (window.NxAadhaarQR) return;
    const ml = () => window.neutrixLang === 'Malayalam';
    const L = (en, m) => (ml() && m ? m : en);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    // ---------- decoding the QR text ----------
    const ADDR = ['careof', 'district', 'landmark', 'house', 'location', 'pincode', 'postoffice', 'state', 'street', 'subdistrict', 'vtc'];
    const GEN = { M: 'Male', F: 'Female', T: 'Transgender' };
    async function gunzip(bytes) {
        const ds = new DecompressionStream('gzip');
        const out = await new Response(new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer();
        return new Uint8Array(out);
    }
    async function parse(text) {
        const t = String(text || '').trim();
        if (t.startsWith('<') && /uid/i.test(t)) {
            const g = k => ((t.match(new RegExp('\\b' + k + '\\s*=\\s*"([^"]*)"', 'i')) || [])[1] || '');
            const uid = g('uid').replace(/\D/g, '');
            return { kind: 'old', name: g('name'), dob: g('dob').replace(/-/g, '/'), gender: GEN[g('gender').toUpperCase()[0]] || g('gender'), last4: uid.slice(-4),
                address: { careof: g('co'), house: g('house'), street: g('street'), landmark: g('lm'), location: g('loc'), vtc: g('vtc'), district: g('dist'), state: g('state'), pincode: g('pc') } };
        }
        if (!/^\d{200,}$/.test(t)) return null;
        try {
            let hex = BigInt(t).toString(16); if (hex.length % 2) hex = '0' + hex;
            const raw = new Uint8Array(hex.length / 2); for (let i = 0; i < raw.length; i++) raw[i] = parseInt(hex.substr(i * 2, 2), 16);
            const body = await gunzip(raw);
            const parts = []; let cur = [];
            for (let i = 0; i < Math.max(0, body.length - 256); i++) { if (body[i] === 255) { parts.push(cur); cur = []; if (parts.length > 30) break; } else cur.push(body[i]); }
            const str = a => new TextDecoder('iso-8859-1').decode(new Uint8Array(a)).trim();
            const f = parts.map(str);
            for (let i = 2; i < Math.min(8, f.length); i++) {
                if (/^\d{2}[-/]\d{2}[-/]\d{4}$/.test(f[i])) {
                    const ref = f[i - 2].replace(/\D/g, '');
                    const address = {}; ADDR.forEach((k, j) => { address[k] = f[i + 2 + j] || ''; });
                    return { kind: 'secure', name: f[i - 1], dob: f[i].replace(/-/g, '/'), gender: GEN[(f[i + 1] || '')[0]] || '', last4: ref.slice(0, 4), address };
                }
            }
        } catch (e) { console.warn('[aadhaar-qr]', e); }
        return null;
    }

    // ---------- finding a QR code in a picture ----------
    let zx = null;
    async function zxing() {
        if (zx) return zx;
        zx = new Promise((res, rej) => {
            if (window.ZXingWASM) return res(window.ZXingWASM);
            const s = document.createElement('script'); s.src = 'vendor/zxing/zxing-reader.js?v=3.1.9';
            s.onload = () => res(window.ZXingWASM); s.onerror = () => { zx = null; rej(new Error('Could not load the QR reader.')); };
            document.head.appendChild(s);
        }).then(Z => { Z.prepareZXingModule({ overrides: { locateFile: (p, prefix) => p.endsWith('.wasm') ? 'vendor/zxing/' + p + '?v=3.1.9' : prefix + p }, fireImmediately: true }); return Z; });
        return zx;
    }
    let native;
    async function nativeDetector() {
        if (native !== undefined) return native;
        native = null;
        try { if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) native = new BarcodeDetector({ formats: ['qr_code'] }); } catch (e) {}
        return native;
    }
    // source: an <img>, <video>, <canvas> or ImageBitmap → QR text or ''
    async function readFrom(source, hard) {
        const d = await nativeDetector();
        if (d) { try { const r = await d.detect(source); const hit = r.find(x => x.rawValue); if (hit) return hit.rawValue; } catch (e) {} if (!hard) return ''; }
        const Z = await zxing();
        const w = source.videoWidth || source.naturalWidth || source.width, h = source.videoHeight || source.naturalHeight || source.height;
        if (!w || !h) return '';
        const k = Math.min(1, 1600 / Math.max(w, h));
        const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
        const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(source, 0, 0, c.width, c.height);
        const r = await Z.readBarcodes(g.getImageData(0, 0, c.width, c.height), { formats: ['QRCode'], tryHarder: !!hard, maxNumberOfSymbols: 1 });
        return (r.find(x => x.isValid && x.text) || {}).text || '';
    }
    async function fromFile(file) {
        if (!file || !/^image\//.test(file.type || '')) return null;
        const url = URL.createObjectURL(file);
        try {
            const img = new Image(); img.src = url; await img.decode();
            const text = await readFrom(img, true);
            const details = text ? await parse(text) : null;
            return details ? { text, details } : null;
        } catch (e) { return null; } finally { URL.revokeObjectURL(url); }
    }

    // ---------- live scanner ----------
    const css = `
    .nxq { position: fixed; inset: 0; z-index: 2147483400; background: rgba(4, 10, 18, .92); display: grid; place-items: center; padding: 16px; font-family: Inter, system-ui, sans-serif; color: #fff; }
    .nxq .box { width: min(440px, 100%); display: grid; gap: 14px; text-align: center; }
    .nxq h3 { margin: 0; font: 800 19px/1.3 Inter, system-ui, sans-serif; }
    .nxq p { margin: 0; font-size: 14px; opacity: .8; line-height: 1.5; }
    .nxq .cam { position: relative; aspect-ratio: 1; border-radius: 24px; overflow: hidden; background: #000; }
    .nxq video { width: 100%; height: 100%; object-fit: cover; display: block; }
    .nxq .frame { position: absolute; inset: 12%; border-radius: 18px; box-shadow: 0 0 0 999px rgba(0, 0, 0, .35); }
    .nxq .frame::before, .nxq .frame::after { content: ''; position: absolute; inset: 0; border-radius: 18px; border: 3px solid transparent;
        border-image: linear-gradient(135deg, #2dd4bf, #818cf8) 1; clip-path: polygon(0 0, 22% 0, 22% 3px, 3px 3px, 3px 22%, 0 22%, 0 100%, 22% 100%, 22% calc(100% - 3px), 3px calc(100% - 3px), 3px 78%, 0 78%, 0 0, 100% 0, 100% 22%, calc(100% - 3px) 22%, calc(100% - 3px) 3px, 78% 3px, 78% 0, 100% 0, 100% 100%, 78% 100%, 78% calc(100% - 3px), calc(100% - 3px) calc(100% - 3px), calc(100% - 3px) 78%, 100% 78%); }
    .nxq .line { position: absolute; left: 14%; right: 14%; height: 2px; top: 14%; background: linear-gradient(90deg, transparent, #2dd4bf, transparent); animation: nxqScan 2.2s ease-in-out infinite; box-shadow: 0 0 12px #2dd4bf; }
    @keyframes nxqScan { 50% { top: 84%; } }
    .nxq .st { font-size: 13.5px; font-weight: 700; min-height: 20px; }
    .nxq .row { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; }
    .nxq button, .nxq label.b { border: 0; border-radius: 14px; padding: 12px 18px; font: 800 14px Inter, system-ui, sans-serif; cursor: pointer; background: rgba(255, 255, 255, .12); color: #fff; }
    .nxq .ok { color: #5eead4; } .nxq .err { color: #fca5a5; }
    @media (prefers-reduced-motion: reduce) { .nxq .line { animation: none; top: 50%; } }`;
    function scan() {
        return new Promise(resolve => {
            if (!document.getElementById('nxqCss')) { const s = document.createElement('style'); s.id = 'nxqCss'; s.textContent = css; document.head.appendChild(s); }
            const w = document.createElement('div'); w.className = 'nxq'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true');
            w.innerHTML = `<div class="box"><h3>📷 ${esc(L('Scan the QR code on your Aadhaar', 'ആധാറിലെ QR കോഡ് സ്കാൻ ചെയ്യുക'))}</h3>
                <p>${esc(L('Hold the big square QR code inside the box. It works with the card, the e-Aadhaar printout or m-Aadhaar on another phone.', 'വലിയ ചതുര QR കോഡ് ബോക്സിനുള്ളിൽ പിടിക്കുക. കാർഡ്, e-Aadhaar പ്രിന്റ്, m-Aadhaar എന്നിവയിൽ പ്രവർത്തിക്കും.'))}</p>
                <div class="cam"><video playsinline muted></video><div class="frame"></div><div class="line"></div></div>
                <div class="st" aria-live="polite">${esc(L('Starting the camera…', 'ക്യാമറ തുടങ്ങുന്നു…'))}</div>
                <div class="row"><label class="b">🖼️ ${esc(L('Use a photo instead', 'പകരം ഫോട്ടോ'))}<input type="file" accept="image/*" hidden></label><button type="button" data-x>✕ ${esc(L('Close', 'അടയ്ക്കുക'))}</button></div></div>`;
            document.body.appendChild(w);
            const v = w.querySelector('video'), st = w.querySelector('.st');
            let stream = null, done = false, busy = false, timer = null, tries = 0;
            const finish = r => { if (done) return; done = true; clearInterval(timer); if (stream) stream.getTracks().forEach(t => t.stop()); w.remove(); document.removeEventListener('keydown', key); resolve(r); };
            const key = e => { if (e.key === 'Escape') finish(null); };
            document.addEventListener('keydown', key);
            w.querySelector('[data-x]').onclick = () => finish(null);
            w.querySelector('input[type=file]').onchange = async e => {
                const f = e.target.files[0]; if (!f) return;
                st.className = 'st'; st.textContent = L('Reading the photo…', 'ഫോട്ടോ വായിക്കുന്നു…');
                const r = await fromFile(f);
                if (r) finish(r); else { st.className = 'st err'; st.textContent = L('No Aadhaar QR code found in that photo. Take it closer, sharp and in good light.', 'ആ ഫോട്ടോയിൽ ആധാർ QR കോഡ് കണ്ടില്ല.'); }
            };
            (async () => {
                try {
                    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
                    if (done) return stream.getTracks().forEach(t => t.stop());
                    v.srcObject = stream; await v.play();
                    st.textContent = L('Looking for the QR code…', 'QR കോഡ് തിരയുന്നു…');
                    timer = setInterval(async () => {
                        if (busy || done || v.readyState < 2) return;
                        busy = true; tries++;
                        try {
                            const text = await readFrom(v, tries % 4 === 0);
                            if (text) {
                                const details = await parse(text);
                                if (details) { st.className = 'st ok'; st.textContent = '✓ ' + L('Got it', 'കിട്ടി'); if (navigator.vibrate) navigator.vibrate(60); setTimeout(() => finish({ text, details }), 350); }
                                else { st.className = 'st err'; st.textContent = L('That QR code isn\'t an Aadhaar QR code.', 'ഇത് ആധാർ QR കോഡ് അല്ല.'); }
                            } else if (tries === 25) { st.className = 'st'; st.textContent = L('Move a little closer, keep it steady, and avoid glare.', 'കുറച്ച് അടുത്ത്, അനക്കാതെ, തിളക്കമില്ലാതെ പിടിക്കുക.'); }
                        } catch (e) { console.warn('[aadhaar-qr]', e); }
                        busy = false;
                    }, 280);
                } catch (e) {
                    st.className = 'st err';
                    st.textContent = e && e.name === 'NotAllowedError' ? L('Camera permission is off. Allow the camera, or use a photo instead.', 'ക്യാമറ അനുമതി ഓഫാണ്. അനുവദിക്കുക, അല്ലെങ്കിൽ ഫോട്ടോ ഉപയോഗിക്കുക.')
                        : L('Couldn\'t open the camera. Use a photo instead.', 'ക്യാമറ തുറക്കാനായില്ല. ഫോട്ടോ ഉപയോഗിക്കുക.');
                }
            })();
        });
    }

    // ---------- showing what the QR holds ----------
    function card(d, profile) {
        const a = d.address || {};
        const addr = [a.careof, a.house, a.street, a.landmark, a.location, a.vtc, a.subdistrict, a.district, a.state, a.pincode].filter(Boolean).join(', ');
        const rows = [[L('Name', 'പേര്'), d.name], [L('Date of birth', 'ജനനത്തീയതി'), d.dob], [L('Gender', 'ലിംഗം'), d.gender],
            ['Aadhaar', d.last4 ? 'XXXX XXXX ' + d.last4 : ''], [L('Address', 'വിലാസം'), addr]].filter(r => r[1]);
        return `<div class="nxq-card"><div class="t">🔳 ${esc(L('Details in your Aadhaar QR code', 'ആധാർ QR കോഡിലെ വിവരങ്ങൾ'))}</div>
            <dl>${rows.map(r => `<dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd>`).join('')}</dl></div>`;
    }

    window.NxAadhaarQR = { scan, fromFile, parse, card };
})();
