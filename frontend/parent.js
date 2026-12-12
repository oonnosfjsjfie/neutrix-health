// =====================================================
// parent.js: Parental controls page.
//  Child (under 18): make a 6-digit code for a parent, see who your parent is and what you can use.
//  Parent: type the child's code; for each child choose "Whole Neutrix" or kids' pages only, which features they can
//  use, and Monitoring (see today's medicines, latest readings, symptoms, last seen). Remove the link any time.
// =====================================================
(function () {
    const app = document.getElementById('pcApp');
    if (!app) return;
    const ml = () => window.neutrixLang === 'Malayalam';
    const L = (en, m) => (ml() && m ? m : en);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const K = () => window.NxKids;
    let kids = null, code = null, err = '', busy = false, kidStatus = null;
    const FEAT = [
        ['emma', '✨', 'Emma, the AI assistant', 'എമ്മ, AI സഹായി'],
        ['doctor', '🧑‍⚕️', 'Ask Doctor & doctor card', 'ഡോക്ടറോട് ചോദിക്കുക'],
        ['upload', '📄', 'Uploading reports', 'റിപ്പോർട്ട് അപ്‌ലോഡ്'],
        ['food', '🍽️', 'Food checker', 'ഭക്ഷണ പരിശോധന'],
        ['body3d', '🫀', '3D body view', '3D ശരീരം'],
        ['sharing', '🤝', 'Sharing & trusted people', 'പങ്കിടൽ'],
        ['refills', '🛒', 'Refills & ordering medicines', 'റീഫിൽ, ഓർഡർ']
    ];
    const ago = t => { if (!t) return L('never', 'ഇതുവരെ ഇല്ല'); const m = Math.round((Date.now() - t) / 60000); return m < 2 ? L('just now', 'ഇപ്പോൾ') : m < 60 ? L(`${m} min ago`, `${m} മിനിറ്റ് മുമ്പ്`) : m < 1440 ? L(`${Math.round(m / 60)} h ago`, `${Math.round(m / 60)} മണിക്കൂർ മുമ്പ്`) : L(`${Math.round(m / 1440)} days ago`, `${Math.round(m / 1440)} ദിവസം മുമ്പ്`); };
    const css = `
    .pc-main { grid-template-columns: 1fr !important; max-width: 1000px; margin: 0 auto; }
    #pcApp { padding: clamp(16px, 3vw, 30px) !important; }
    .pc-hero { display: flex; gap: 16px; align-items: center; flex-wrap: wrap; padding: 22px; border-radius: 24px; margin-bottom: 18px; color: #fff;
        background: radial-gradient(120% 140% at 0% 0%, #7c3aed, #4f46e5 50%, #0e7490); box-shadow: 0 18px 40px rgba(79, 70, 229, .28); }
    .pc-hero .ic { font-size: 46px; } .pc-hero h2 { margin: 0; font: 800 22px Inter, system-ui, sans-serif; color: #fff; } .pc-hero p { margin: 4px 0 0; opacity: .9; font-size: 14px; line-height: 1.5; }
    .pc-sec { padding: 18px; border-radius: 22px; border: 1.5px solid var(--border-color, rgba(127,127,127,.22)); margin-bottom: 14px; }
    .pc-sec h3 { margin: 0 0 6px; font: 800 17px Inter, system-ui, sans-serif; color: var(--text-primary); }
    .pc-sec p { margin: 0 0 12px; font-size: 13.5px; color: var(--text-secondary); line-height: 1.5; }
    .pc-code { display: flex; gap: 8px; justify-content: center; margin: 10px 0; }
    .pc-code span { width: 48px; height: 62px; display: grid; place-items: center; border-radius: 14px; font: 800 30px Inter, monospace; color: var(--text-primary);
        background: rgba(124, 58, 237, .1); border: 2px solid rgba(124, 58, 237, .35); }
    .pc-row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
    .pc-row input { flex: 1 1 200px; min-height: 50px; padding: 0 14px; border-radius: 14px; border: 1.5px solid var(--border-color, rgba(127,127,127,.3)); background: transparent; color: var(--text-primary); font: 800 22px Inter, monospace; letter-spacing: .3em; text-align: center; }
    .pc-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 48px; padding: 0 18px; border-radius: 14px; cursor: pointer; border: 0; color: #fff;
        font: 800 14.5px Inter, system-ui, sans-serif; background: linear-gradient(135deg, #7c3aed, #4f46e5); box-shadow: 0 8px 20px rgba(79, 70, 229, .3); text-decoration: none; }
    .pc-btn.alt { background: transparent; color: var(--text-primary); border: 1.5px solid var(--border-color, rgba(127,127,127,.3)); box-shadow: none; }
    .pc-btn.red { background: transparent; color: #dc2626; border: 1.5px solid rgba(220, 38, 38, .35); box-shadow: none; }
    .pc-err { margin-top: 10px; padding: 10px 12px; border-radius: 12px; background: rgba(220, 38, 38, .1); color: #b91c1c; font-size: 13.5px; } [data-theme="dark"] .pc-err { color: #fca5a5; }
    .pc-kid { padding: 18px; border-radius: 22px; border: 1.5px solid rgba(124, 58, 237, .3); margin-bottom: 14px; background: linear-gradient(180deg, rgba(124, 58, 237, .05), transparent); }
    .pc-kid .hd { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
    .pc-kid .av { width: 52px; height: 52px; border-radius: 18px; display: grid; place-items: center; font: 800 22px Inter, sans-serif; color: #fff; background: linear-gradient(135deg, #7c3aed, #06b6d4); }
    .pc-kid .hd b { font: 800 18px Inter, sans-serif; color: var(--text-primary); } .pc-kid .hd small { display: block; color: var(--text-secondary); font-size: 12.5px; }
    .pc-sw { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 14px; border-radius: 16px; background: rgba(127, 127, 127, .06); margin-top: 8px; cursor: pointer; border: 0; width: 100%; text-align: left; color: var(--text-primary); font: inherit; }
    .pc-sw .t b { display: block; font-size: 14.5px; } .pc-sw .t small { color: var(--text-secondary); font-size: 12.5px; line-height: 1.4; }
    .pc-sw i { flex-shrink: 0; width: 48px; height: 28px; border-radius: 99px; background: rgba(127, 127, 127, .35); position: relative; transition: .25s; }
    .pc-sw i::after { content: ''; position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%; background: #fff; transition: .25s; box-shadow: 0 2px 6px rgba(0, 0, 0, .25); }
    .pc-sw[aria-checked="true"] i { background: #7c3aed; } .pc-sw[aria-checked="true"] i::after { left: 23px; }
    .pc-feats { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 0 10px; }
    .pc-feats.off { opacity: .45; pointer-events: none; }
    .pc-act { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-top: 12px; }
    .pc-act div { padding: 12px; border-radius: 16px; background: var(--card-bg, rgba(127,127,127,.06)); border: 1px solid var(--border-color, rgba(127,127,127,.2)); }
    .pc-act b { display: block; font: 800 18px Inter, sans-serif; color: var(--text-primary); } .pc-act span { font-size: 12.5px; color: var(--text-secondary); }
    .pc-list { display: grid; gap: 6px; margin-top: 6px; font-size: 13.5px; color: var(--text-primary); }
    .pc-h4 { margin: 16px 0 4px; font: 800 13px Inter, sans-serif; letter-spacing: .05em; text-transform: uppercase; color: var(--text-secondary); }`;
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

    const sw = (on, title, sub, data) => `<button type="button" class="pc-sw" role="switch" aria-checked="${!!on}" ${data}><span class="t"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span><i></i></button>`;
    function childView() {
        const s = kidStatus || (K() && K().status());
        if (s && s.linked) {
            const c = s.controls || {};
            return `<div class="pc-hero"><span class="ic">🛡️</span><div><h2>${esc(L(`${s.parentName || 'Your parent'} is your parent in Neutrix`, `${s.parentName || 'രക്ഷിതാവ്'} ആണ് നിങ്ങളുടെ രക്ഷിതാവ്`))}</h2>
                <p>${esc(L('They help keep your health safe, and your Distress alerts reach them too.', 'അവർ നിങ്ങളുടെ ആരോഗ്യം സുരക്ഷിതമാക്കാൻ സഹായിക്കും.'))}</p></div></div>
                <div class="pc-sec"><h3>${esc(L('What you can use', 'നിങ്ങൾക്ക് ഉപയോഗിക്കാവുന്നത്'))}</h3>
                <p>${esc(c.full ? L('Everything in Neutrix.', 'ന്യൂട്രിക്സിലെ എല്ലാം.') : L('Your medicines, Medicine Quest, tracker, check-ups, emergency card, injury check and help, plus:', 'മരുന്നുകൾ, ക്വസ്റ്റ്, ട്രാക്കർ, എമർജൻസി കാർഡ്, കൂടാതെ:'))}</p>
                ${c.full ? '' : `<div class="pc-list">${FEAT.map(f => `<div>${(c.features || {})[f[0]] ? '✅' : '🔒'} ${f[1]} ${esc(L(f[2], f[3]))}</div>`).join('')}</div>`}
                <p style="margin-top:12px">${esc(c.monitor ? L('👀 Your parent can see your medicines, readings and symptoms.', '👀 നിങ്ങളുടെ മരുന്നുകളും റീഡിംഗുകളും രക്ഷിതാവിന് കാണാം.') : L('Your parent is not seeing your activity.', 'രക്ഷിതാവ് നിങ്ങളുടെ പ്രവർത്തനം കാണുന്നില്ല.'))}</p></div>`;
        }
        return `<div class="pc-hero"><span class="ic">🦊</span><div><h2>${esc(L('Link a parent', 'രക്ഷിതാവിനെ ബന്ധിപ്പിക്കുക'))}</h2>
            <p>${esc(L('You\'re under 18, so a parent or guardian should look after your Neutrix. Make a code and give it to them.', '18 വയസ്സിൽ താഴെ ആയതിനാൽ ഒരു രക്ഷിതാവ് വേണം. ഒരു കോഡ് ഉണ്ടാക്കി അവർക്ക് നൽകുക.'))}</p></div></div>
            <div class="pc-sec"><h3>1️⃣ ${esc(L('Make a code', 'കോഡ് ഉണ്ടാക്കുക'))}</h3>
            ${code ? `<div class="pc-code" translate="no">${code.split('').map(c => `<span>${c}</span>`).join('')}</div><p style="text-align:center">${esc(L('Works for 24 hours.', '24 മണിക്കൂർ ഉപയോഗിക്കാം.'))}</p>
                <div class="pc-row" style="justify-content:center"><a class="pc-btn" href="https://wa.me/?text=${encodeURIComponent(L(`Please link to my Neutrix as my parent: open Neutrix → menu under your picture → Parental controls → type ${code}`, `ന്യൂട്രിക്സിൽ രക്ഷിതാവായി ബന്ധിപ്പിക്കൂ: Parental controls → ${code}`))}" target="_blank" rel="noopener">🟢 ${esc(L('Send on WhatsApp', 'വാട്സ്ആപ്പിൽ അയയ്ക്കുക'))}</a><button type="button" class="pc-btn alt" data-a="check">🔄 ${esc(L('My parent typed it', 'രക്ഷിതാവ് ടൈപ്പ് ചെയ്തു'))}</button></div>`
            : `<button type="button" class="pc-btn" data-a="code"${busy ? ' disabled' : ''}>🔑 ${esc(L('Make my code', 'എന്റെ കോഡ് ഉണ്ടാക്കുക'))}</button>`}</div>
            <div class="pc-sec"><h3>2️⃣ ${esc(L('Your parent types it', 'രക്ഷിതാവ് ടൈപ്പ് ചെയ്യും'))}</h3><p>${esc(L('On their own Neutrix: menu under their picture → Parental controls → "Add my child".', 'അവരുടെ ന്യൂട്രിക്സിൽ: Parental controls → "Add my child".'))}</p></div>
            ${err ? `<div class="pc-err">${esc(err)}</div>` : ''}`;
    }
    function kidCard(k) {
        const c = k.controls, a = k.activity;
        return `<div class="pc-kid" data-kid="${esc(k.uid)}"><div class="hd"><span class="av">${esc((k.name || '?').charAt(0).toUpperCase())}</span><div style="flex:1"><b translate="no">${esc(k.name)}</b><small>${esc(L('Linked', 'ബന്ധിപ്പിച്ചത്'))} ${esc(ago(k.since))}</small></div></div>
            ${c.monitor ? `<div class="pc-h4">👀 ${esc(L('Today', 'ഇന്ന്'))}</div>${a ? `<div class="pc-act">
                <div><b>${a.doses && a.doses.due ? `${a.doses.taken}/${a.doses.due}` : '–'}</b><span>💊 ${esc(L('medicines taken today', 'ഇന്ന് കഴിച്ച മരുന്ന്'))}</span></div>
                <div><b>${esc((a.reading && (a.reading.bp || a.reading.sugar)) || '–')}</b><span>📊 ${esc(a.reading && a.reading.bp ? L('latest BP', 'പുതിയ BP') : L('latest reading', 'പുതിയ റീഡിംഗ്'))}</span></div>
                <div><b>${a.streak ? '🔥 ' + a.streak : '–'}</b><span>🎮 ${esc(L('day streak', 'ദിവസ സ്ട്രീക്ക്'))}</span></div>
                <div><b>${esc(ago(a.at))}</b><span>🕒 ${esc(L('last seen', 'അവസാനം കണ്ടത്'))}${a.page ? ' · ' + esc(a.page) : ''}</span></div></div>
                ${a.symptoms && a.symptoms.length ? `<p style="margin:10px 0 0">🤒 ${esc(L('Symptoms in the last 2 days', 'കഴിഞ്ഞ 2 ദിവസത്തെ ലക്ഷണങ്ങൾ'))}: <b>${esc(a.symptoms.join(', '))}</b></p>` : ''}`
                : `<p style="margin:6px 0 0;font-size:13.5px;color:var(--text-secondary)">${esc(L('Nothing yet. It appears when they open Neutrix.', 'ഇതുവരെ ഇല്ല. അവർ ന്യൂട്രിക്സ് തുറക്കുമ്പോൾ കാണാം.'))}</p>`}` : ''}
            ${(k.attempts || []).length ? `<div class="pc-h4">🔒 ${esc(L('Tried to open (switched off)', 'ഓഫാക്കിയവ തുറക്കാൻ ശ്രമിച്ചു'))}</div><div class="pc-list">${k.attempts.slice(0, 5).map(t => `<div>${/lock removed/.test(t.what) ? '⚠️' : '•'} <b>${esc(t.what)}</b> · ${esc(ago(t.at))}</div>`).join('')}</div>` : ''}
            <div class="pc-h4">⚙️ ${esc(L('Controls', 'നിയന്ത്രണങ്ങൾ'))}</div>
            ${sw(c.monitor, L('Monitoring', 'നിരീക്ഷണം'), L('See their medicines taken, readings, symptoms and when they last used Neutrix.', 'മരുന്നുകൾ, റീഡിംഗുകൾ, ലക്ഷണങ്ങൾ കാണാം.'), 'data-set="monitor"')}
            ${sw(c.full, L('Whole Neutrix', 'മുഴുവൻ ന്യൂട്രിക്സ്'), c.full ? L('They can use everything.', 'എല്ലാം ഉപയോഗിക്കാം.') : L('Off: only kids\' pages (medicines, Medicine Quest, tracker, check-ups, emergency card, injury check) plus what you allow below.', 'ഓഫ്: കുട്ടികളുടെ പേജുകൾ മാത്രം, കൂടാതെ താഴെ അനുവദിക്കുന്നവ.'), 'data-set="full"')}
            <div class="pc-feats${c.full ? ' off' : ''}">${FEAT.map(f => sw(c.features[f[0]], `${f[1]} ${L(f[2], f[3])}`, '', `data-feat="${f[0]}"`)).join('')}</div>
            <div class="pc-row" style="margin-top:14px"><button type="button" class="pc-btn red" data-a="unlink">${esc(L('Remove parental controls', 'നിയന്ത്രണം നീക്കുക'))}</button></div></div>`;
    }
    function parentView() {
        return `<div class="pc-hero"><span class="ic">👨‍👩‍👧</span><div><h2>${esc(L('Parental controls', 'രക്ഷാകർതൃ നിയന്ത്രണം'))}</h2>
            <p>${esc(L('For children under 18. You choose what they can use in Neutrix and whether you can see how they\'re doing. Their Distress alerts always reach you.', '18 വയസ്സിൽ താഴെയുള്ള കുട്ടികൾക്ക്. അവർക്ക് എന്ത് ഉപയോഗിക്കാം എന്ന് നിങ്ങൾ തീരുമാനിക്കുക.'))}</p></div></div>
            ${K().device() && K().me() && K().me() === K().device().parentUid ? `<div class="pc-sec"><h3>📱 ${esc(L('This is your child\'s device', 'ഇത് കുട്ടിയുടെ ഉപകരണമാണ്'))}</h3>
                <p>${esc(L('Other accounts are locked on it. If someone else (not your child) needs to use Neutrix here, allow it.', 'ഇതിൽ മറ്റ് അക്കൗണ്ടുകൾ ലോക്ക് ആണ്. മറ്റൊരാൾക്ക് ഉപയോഗിക്കണമെങ്കിൽ അനുവദിക്കുക.'))}</p>
                <button type="button" class="pc-btn alt" data-a="release">🔓 ${esc(L('Let other accounts use this device', 'മറ്റ് അക്കൗണ്ടുകൾക്ക് അനുവദിക്കുക'))}</button></div>` : ''}
            ${kids === null ? `<p>${esc(L('Loading…', 'ലോഡ് ചെയ്യുന്നു…'))}</p>` : kids.map(kidCard).join('')}
            <div class="pc-sec"><h3>➕ ${esc(L('Add my child', 'എന്റെ കുട്ടിയെ ചേർക്കുക'))}</h3>
            <p>${esc(L('On your child\'s Neutrix: Parental controls → "Make my code". Type the 6 numbers here.', 'കുട്ടിയുടെ ന്യൂട്രിക്സിൽ: Parental controls → "Make my code". ആ 6 അക്കങ്ങൾ ഇവിടെ നൽകുക.'))}</p>
            <div class="pc-row"><input id="pcCode" inputmode="numeric" maxlength="7" placeholder="000000" autocomplete="one-time-code" translate="no"><button type="button" class="pc-btn" data-a="link"${busy ? ' disabled' : ''}>🔗 ${esc(L('Link', 'ബന്ധിപ്പിക്കുക'))}</button></div>
            ${err ? `<div class="pc-err">${esc(err)}</div>` : ''}</div>`;
    }
    function render() {
        const kid = K() && K().isKid();
        app.innerHTML = kid ? childView() : parentView();
    }
    async function loadKids() { try { kids = (await K().api({ action: 'kids' })).kids || []; } catch (e) { kids = []; err = e.message; } render(); }
    app.addEventListener('click', async e => {
        const b = e.target.closest('[data-a],[data-set],[data-feat]');
        if (!b || busy) return;
        err = '';
        const card = b.closest('[data-kid]');
        try {
            if (b.dataset.a === 'release') {
                if (window.NxDialog && !await NxDialog.confirm({ title: L('Let other accounts use this device?', 'മറ്റ് അക്കൗണ്ടുകൾക്ക് അനുവദിക്കണോ?'), text: L('Your child could then sign in with a different account here.', 'അപ്പോൾ കുട്ടിക്ക് ഇവിടെ മറ്റൊരു അക്കൗണ്ട് ഉപയോഗിക്കാം.'), ok: L('Allow', 'അനുവദിക്കുക') })) return;
                K().releaseDevice(); render(); return;
            }
            if (b.dataset.a === 'code') { busy = true; render(); code = (await K().api({ action: 'code' })).code; }
            else if (b.dataset.a === 'check') { kidStatus = await K().pull(true); if (!(kidStatus && kidStatus.linked)) err = L('Not linked yet. Ask them to type the code, then try again.', 'ഇതുവരെ ബന്ധിപ്പിച്ചിട്ടില്ല.'); else K().apply(); }
            else if (b.dataset.a === 'link') {
                const c = (document.getElementById('pcCode').value || '').replace(/\D/g, '');
                if (c.length !== 6) { err = L('Type the 6 numbers from your child\'s screen.', 'കുട്ടിയുടെ സ്ക്രീനിലെ 6 അക്കങ്ങൾ നൽകുക.'); render(); return; }
                busy = true; render();
                const r = await K().api({ action: 'link', code: c });
                window.showToast && showToast(L(`🎉 ${r.childName} is linked`, `🎉 ${r.childName} ബന്ധിപ്പിച്ചു`), 'success');
                busy = false; await loadKids(); return;
            } else if (b.dataset.a === 'unlink') {
                const k = kids.find(x => x.uid === card.dataset.kid);
                if (window.NxDialog && !await NxDialog.confirm({ danger: true, title: L(`Remove parental controls for ${k.name}?`, `${k.name}-ന്റെ നിയന്ത്രണം നീക്കണോ?`), text: L('They will be able to use all of Neutrix, and you will stop seeing their activity. You stay trusted people.', 'അവർക്ക് എല്ലാം ഉപയോഗിക്കാം, നിങ്ങൾക്ക് ഇനി കാണാനാകില്ല.'), ok: L('Remove', 'നീക്കുക') })) return;
                await K().api({ action: 'unlink', child: k.uid }); await loadKids(); return;
            } else if (card) {
                const k = kids.find(x => x.uid === card.dataset.kid);
                const c = JSON.parse(JSON.stringify(k.controls));
                if (b.dataset.set) c[b.dataset.set] = !c[b.dataset.set];
                if (b.dataset.feat) c.features[b.dataset.feat] = !c.features[b.dataset.feat];
                k.controls = c; render();
                k.controls = (await K().api({ action: 'set', child: k.uid, controls: c })).controls;
            }
        } catch (x) { err = x.message || String(x); }
        busy = false; render();
    });
    function start() {
        if (!K()) return setTimeout(start, 200);
        K().pull(true).then(s => { kidStatus = s; if (!K().isKid()) loadKids(); render(); });
        if (K().isKid()) { kidStatus = K().status(); render(); }
        else { render(); loadKids(); }
    }
    start();
    document.addEventListener('neutrix:langchange', render);
})();
