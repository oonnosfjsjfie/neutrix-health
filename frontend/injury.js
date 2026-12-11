// =====================================================
// injury.js: Injury check (optional; only if you choose to use it).
// Photo of a cut, burn, bruise, swelling, rash, bite or a surgery wound → how serious it looks (home care / see a doctor /
// today / emergency), what to do now (step-by-step first aid you can tick), what to watch for, how it usually heals.
// Linked to the rest of Neutrix: your medicines and conditions make it more careful (blood thinners, diabetes, recent
// surgery, children); urgent → 108 / Distress / hospitals near you on Google Maps; "Tell my doctor" fills in Ask Doctor;
// the Injury log keeps a small picture of each check so "Check healing" can compare a new photo with the last one.
// The photo goes to Neutrix's AI only to be checked; the small picture stays in your own Neutrix (synced, like your notes).
// =====================================================
(function () {
    const app = document.getElementById('ijApp');
    if (!app) return;
    const ml = () => window.neutrixLang === 'Malayalam';
    const L = (en, m) => (ml() && m ? m : en);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const MAPS = 'https://www.google.com/maps/search/hospitals+near+me';
    const WHERE = [['head', '🙂', 'Head / face', 'തല / മുഖം'], ['arm', '💪', 'Arm', 'കൈ'], ['hand', '✋', 'Hand / fingers', 'കൈപ്പത്തി'], ['chest', '🫁', 'Chest', 'നെഞ്ച്'],
        ['belly', '🟠', 'Belly', 'വയർ'], ['back', '🔙', 'Back', 'മുതുക്'], ['leg', '🦵', 'Leg / knee', 'കാൽ / മുട്ട്'], ['foot', '🦶', 'Foot / toes', 'പാദം'], ['surgery', '🩹', 'Surgery wound', 'ശസ്ത്രക്രിയ മുറിവ്']];
    const WHAT = [['fall', '🤕', 'Fell down', 'വീണു'], ['cut', '🔪', 'Cut', 'മുറിഞ്ഞു'], ['burn', '🔥', 'Burn', 'പൊള്ളൽ'], ['bite', '🐕', 'Bite or sting', 'കടി'],
        ['sport', '⚽', 'Sports / play', 'കളി'], ['itch', '🔴', 'Rash or itch', 'ചൊറിച്ചിൽ'], ['unsure', '❓', 'Not sure', 'അറിയില്ല']];
    const LEVEL_ = () => ({
        self_care: ['🟢', L('Home care is enough', 'വീട്ടിൽ പരിചരിക്കാം'), '#16a34a'],
        see_doctor: ['🟡', L('See a doctor in 1–2 days', '1–2 ദിവസത്തിൽ ഡോക്ടറെ കാണുക'), '#ca8a04'],
        urgent: ['🟠', L('See a doctor today', 'ഇന്ന് ഡോക്ടറെ കാണുക'), '#ea580c'],
        emergency: ['🔴', L('Emergency: get help now', 'അടിയന്തരം: ഉടൻ സഹായം'), '#dc2626']
    });
    let where = '', what = '', file = null, preview = '', busy = false, result = null, err = '', done = new Set(), compareWith = null;
    const log = () => (window.storeGet && storeGet('neutrixInjuries')) || [];
    const saveLog = l => storeSet('neutrixInjuries', l.slice(0, 15));

    // what we know about the person (makes the check more careful)
    function context() {
        const c = {};
        try {
            const p = JSON.parse(localStorage.getItem('neutrix_hospital_profile') || '{}') || {};
            if (p.dob) { const a = Math.floor((Date.now() - new Date(p.dob)) / 31557600000); if (a >= 0) c.age = a; }
            if (p.allergies) c.allergies = String(p.allergies).slice(0, 120);
        } catch (e) {}
        try {
            const meds = window.NxCare ? NxCare.refills().map(m => m.name) : [];
            if (meds.length) c.medicines = meds.slice(0, 12);
            const blood = meds.filter(m => /clopidogrel|aspirin|warfarin|apixaban|rivaroxaban|dabigatran|ticagrelor|prasugrel|heparin|acenocoumarol/i.test(m));
            if (blood.length) c.blood_thinners = blood;
            if (meds.some(m => /metformin|insulin|glimepiride|gliclazide|sitagliptin|vildagliptin|empagliflozin|dapagliflozin/i.test(m))) c.diabetes = true;
            const issue = window.neutrixActiveIssue;
            if (issue && issue.title) c.condition = issue.title;
            if (window.loadReport && loadReport() && /surgery|bypass|cabg|operation|replacement|ectomy|otomy/i.test((issue && issue.title) || '')) c.recent_surgery = true;
        } catch (e) {}
        return c;
    }
    function thumb(f, side = 320) {
        return new Promise(res => {
            const img = new Image();
            img.onload = () => {
                const s = Math.min(1, side / Math.max(img.width, img.height));
                const cv = document.createElement('canvas'); cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s);
                cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
                res(cv.toDataURL('image/jpeg', 0.7));
                URL.revokeObjectURL(img.src);
            };
            img.onerror = () => res('');
            img.src = URL.createObjectURL(f);
        });
    }
    const dataToBlob = d => fetch(d).then(r => r.blob());

    const css = `
    .ij-main { grid-template-columns: 1fr !important; max-width: 980px; margin: 0 auto; }
    #ijApp { padding: clamp(16px, 3vw, 30px) !important; }
    .ij-priv { display: flex; gap: 10px; align-items: flex-start; padding: 12px 14px; border-radius: 16px; background: rgba(99, 102, 241, .08); border: 1px solid rgba(99, 102, 241, .22); font-size: 13.5px; line-height: 1.5; color: var(--text-primary); margin-bottom: 16px; }
    .ij-step { padding: 18px; border-radius: 22px; border: 1.5px solid var(--border-color, rgba(127,127,127,.22)); margin-bottom: 14px; }
    .ij-step h3 { display: flex; align-items: center; gap: 10px; margin: 0 0 12px; font: 800 17px Inter, system-ui, sans-serif; color: var(--text-primary); }
    .ij-step h3 i { font-style: normal; width: 28px; height: 28px; border-radius: 9px; display: grid; place-items: center; font: 800 14px Inter, sans-serif; color: #fff; background: linear-gradient(135deg, #f43f5e, #f97316); }
    .ij-chips { display: flex; flex-wrap: wrap; gap: 8px; }
    .ij-chip { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 14px; border-radius: 14px; cursor: pointer; border: 1.5px solid var(--border-color, rgba(127,127,127,.3)); background: transparent; color: var(--text-primary); font: 700 14px Inter, sans-serif; }
    .ij-chip.on { border-color: #f43f5e; background: rgba(244, 63, 94, .1); }
    .ij-drop { display: grid; place-items: center; gap: 10px; text-align: center; padding: 22px; border-radius: 20px; border: 2px dashed rgba(244, 63, 94, .4); background: rgba(244, 63, 94, .04); }
    .ij-drop .big { font-size: 46px; }
    .ij-drop p { margin: 0; font-size: 13.5px; color: var(--text-secondary); line-height: 1.5; }
    .ij-btns { display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; }
    .ij-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 50px; padding: 0 20px; border-radius: 15px; cursor: pointer; border: 0; color: #fff; text-decoration: none;
        font: 800 15px Inter, system-ui, sans-serif; background: linear-gradient(135deg, #f43f5e, #f97316); box-shadow: 0 10px 22px rgba(244, 63, 94, .3); }
    .ij-btn.alt { background: transparent; color: var(--text-primary); border: 1.5px solid var(--border-color, rgba(127,127,127,.35)); box-shadow: none; }
    .ij-btn.red { background: #dc2626; } .ij-btn.dark { background: #334155; box-shadow: none; }
    .ij-btn:disabled { opacity: .5; cursor: not-allowed; }
    .ij-prev { position: relative; max-width: 360px; margin: 0 auto; border-radius: 18px; overflow: hidden; box-shadow: 0 12px 30px rgba(0, 0, 0, .2); }
    .ij-prev img { display: block; width: 100%; max-height: 360px; object-fit: cover; }
    .ij-prev .scan { position: absolute; left: 0; right: 0; height: 3px; background: linear-gradient(90deg, transparent, #f43f5e, transparent); box-shadow: 0 0 18px #f43f5e; animation: ijScan 1.6s ease-in-out infinite; }
    @keyframes ijScan { 0%, 100% { top: 6%; } 50% { top: 92%; } }
    .ij-res { border-radius: 24px; overflow: hidden; border: 2px solid var(--lvl, #16a34a); margin-bottom: 14px; animation: ijIn .4s cubic-bezier(.2, .9, .3, 1.1) both; }
    @keyframes ijIn { from { opacity: 0; transform: translateY(10px); } }
    .ij-res .top { display: flex; gap: 14px; align-items: center; padding: 16px 18px; color: #fff; background: var(--lvl, #16a34a); }
    .ij-res .top .e { font-size: 34px; } .ij-res .top b { display: block; font: 800 19px Inter, sans-serif; } .ij-res .top small { opacity: .92; font-size: 13.5px; }
    .ij-res .body { padding: 16px 18px; }
    .ij-res h4 { margin: 14px 0 8px; font: 800 13px Inter, sans-serif; letter-spacing: .05em; text-transform: uppercase; color: var(--text-secondary); }
    .ij-res p { margin: 0; font-size: 14.5px; line-height: 1.55; color: var(--text-primary); }
    .ij-aid { display: grid; gap: 8px; counter-reset: aid; }
    .ij-aid button { counter-increment: aid; display: flex; gap: 12px; align-items: flex-start; text-align: left; width: 100%; padding: 12px 14px; border-radius: 14px; cursor: pointer; border: 1.5px solid var(--border-color, rgba(127,127,127,.22)); background: transparent; color: var(--text-primary); font: 600 14px/1.45 Inter, sans-serif; }
    .ij-aid button::before { content: counter(aid); flex-shrink: 0; width: 26px; height: 26px; border-radius: 8px; display: grid; place-items: center; font: 800 13px Inter, sans-serif; color: #fff; background: #f43f5e; }
    .ij-aid button.done { opacity: .55; text-decoration: line-through; } .ij-aid button.done::before { content: '✓'; background: #16a34a; }
    .ij-list { margin: 0; padding-left: 20px; font-size: 14px; line-height: 1.6; color: var(--text-primary); }
    .ij-flag { display: inline-block; margin: 0 6px 6px 0; padding: 5px 10px; border-radius: 10px; background: rgba(220, 38, 38, .1); color: #b91c1c; font-size: 13px; font-weight: 700; }
    [data-theme="dark"] .ij-flag { color: #fca5a5; }
    .ij-trend { display: flex; gap: 10px; align-items: center; padding: 12px 14px; border-radius: 14px; margin-bottom: 4px; font-size: 14px; font-weight: 600; color: var(--text-primary); background: rgba(127, 127, 127, .08); }
    .ij-log { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; }
    .ij-item { border-radius: 18px; overflow: hidden; border: 1.5px solid var(--border-color, rgba(127,127,127,.22)); background: var(--card-bg, transparent); }
    .ij-item img { display: block; width: 100%; height: 130px; object-fit: cover; }
    .ij-item .t { padding: 10px 12px; font-size: 13px; color: var(--text-primary); } .ij-item .t b { display: block; font-size: 14px; margin-bottom: 2px; }
    .ij-item .a { display: flex; gap: 6px; padding: 0 12px 12px; flex-wrap: wrap; }
    .ij-item .a button { min-height: 34px; padding: 0 10px; border-radius: 10px; border: 1.5px solid var(--border-color, rgba(127,127,127,.3)); background: transparent; color: var(--text-primary); font: 700 12.5px Inter, sans-serif; cursor: pointer; }
    .ij-err { padding: 12px 14px; border-radius: 14px; background: rgba(220, 38, 38, .1); color: #b91c1c; margin-bottom: 12px; font-size: 14px; } [data-theme="dark"] .ij-err { color: #fca5a5; }`;
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

    const chip = (list, cur, key) => list.map(x => `<button type="button" class="ij-chip${cur === x[0] ? ' on' : ''}" data-${key}="${x[0]}" aria-pressed="${cur === x[0]}">${x[1]} ${esc(L(x[2], x[3]))}</button>`).join('');
    function resultHtml(r) {
        const lv = LEVEL_()[r.level] || LEVEL_().see_doctor;
        if (!r.is_injury || r.photo_problem) {
            return `<div class="ij-err">📷 ${esc(r.photo_problem === 'blurry' ? L('The photo is blurry. Hold still and try again.', 'ഫോട്ടോ മങ്ങിയതാണ്. വീണ്ടും എടുക്കുക.') : r.photo_problem === 'too_dark' ? L('The photo is too dark. Use more light.', 'ഫോട്ടോ ഇരുണ്ടതാണ്.') : r.photo_problem === 'too_far' ? L('Move closer so the injury fills most of the photo.', 'കൂടുതൽ അടുത്ത് നിന്ന് എടുക്കുക.') : L('This doesn\'t look like an injury photo. Try again, close up, in good light.', 'ഇത് പരിക്കിന്റെ ഫോട്ടോ പോലെ തോന്നുന്നില്ല.'))}</div>`;
        }
        const urgent = r.level === 'urgent' || r.level === 'emergency';
        return `<div class="ij-res" style="--lvl:${lv[2]}"><div class="top"><span class="e">${lv[0]}</span><div><b>${esc(lv[1])}</b><small>${esc(r.title)}</small></div></div><div class="body">
            ${r.compare ? `<div class="ij-trend">${r.compare.trend === 'better' ? '📈 ' + esc(L('Healing: looks better than last time', 'ഭേദമാകുന്നു')) : r.compare.trend === 'worse' ? '⚠️ ' + esc(L('Looks worse than last time', 'കഴിഞ്ഞ തവണയേക്കാൾ മോശം')) : '➖ ' + esc(L('About the same as last time', 'ഏകദേശം അതുപോലെ'))}${r.compare.note ? ' · ' + esc(r.compare.note) : ''}</div>` : ''}
            ${urgent ? `<div class="ij-btns" style="justify-content:flex-start;margin:4px 0 6px"><a class="ij-btn red" href="tel:108">📞 108</a>${r.level === 'emergency' ? `<a class="ij-btn red" href="distress.html" style="background:#7f1d1d">🔴 ${esc(L('Distress', 'ഡിസ്ട്രസ്'))}</a>` : ''}<a class="ij-btn dark" href="${MAPS}" target="_blank" rel="noopener">🏥 ${esc(L('Hospitals near me', 'അടുത്തുള്ള ആശുപത്രി'))}</a></div>` : ''}
            <h4>👀 ${esc(L('What it looks like', 'കാണുന്നത്'))}</h4><p>${esc(r.looks_like)}</p>
            ${r.red_flags_seen.length ? `<h4>🚩 ${esc(L('Signs that need care', 'ശ്രദ്ധിക്കേണ്ട ലക്ഷണങ്ങൾ'))}</h4><div>${r.red_flags_seen.map(f => `<span class="ij-flag">${esc(f)}</span>`).join('')}</div>` : ''}
            ${r.first_aid.length ? `<h4>🩹 ${esc(L('Do this now (tap each step when done)', 'ഇപ്പോൾ ചെയ്യുക'))}</h4><div class="ij-aid">${r.first_aid.map((s, i) => `<button type="button" data-aid="${i}" class="${done.has(i) ? 'done' : ''}">${esc(s)}</button>`).join('')}</div>` : ''}
            ${r.see_doctor_if.length ? `<h4>🧑‍⚕️ ${esc(L('See a doctor if', 'ഡോക്ടറെ കാണേണ്ടത്'))}</h4><ul class="ij-list">${r.see_doctor_if.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
            ${r.healing ? `<h4>⏳ ${esc(L('Healing', 'ഭേദമാകൽ'))}</h4><p>${esc(r.healing)}</p>` : ''}
            <div class="ij-btns" style="justify-content:flex-start;margin-top:16px"><button type="button" class="ij-btn" data-act="save">💾 ${esc(L('Save to my injury log', 'ലോഗിൽ സേവ് ചെയ്യുക'))}</button>
                <a class="ij-btn alt" href="briefing.html" data-act="doctor">🧑‍⚕️ ${esc(L('Tell my doctor', 'ഡോക്ടറോട് പറയുക'))}</a>
                ${!urgent ? `<a class="ij-btn alt" href="${MAPS}" target="_blank" rel="noopener">🏥 ${esc(L('Hospitals near me', 'അടുത്തുള്ള ആശുപത്രി'))}</a>` : ''}
                <button type="button" class="ij-btn alt" data-act="again">📷 ${esc(L('Check another', 'മറ്റൊന്ന്'))}</button></div>
            <p style="margin-top:14px;font-size:12.5px;color:var(--text-secondary)">${esc(L('This is a guide from a photo, not a diagnosis. If you are worried, or it hurts a lot, see a doctor.', 'ഇത് ഫോട്ടോയിൽ നിന്നുള്ള മാർഗ്ഗനിർദ്ദേശം മാത്രം, രോഗനിർണയമല്ല.'))}</p></div></div>`;
    }
    function logHtml() {
        const l = log();
        if (!l.length) return '';
        return `<div class="ij-step"><h3>🗂️ ${esc(L('My injury log', 'എന്റെ പരിക്ക് ലോഗ്'))}</h3><div class="ij-log">${l.map(x => `<div class="ij-item">${x.img ? `<img src="${esc(x.img)}" alt="">` : ''}
            <div class="t"><b>${(LEVEL_()[x.level] || LEVEL_().see_doctor)[0]} ${esc(x.title || L('Injury', 'പരിക്ക്'))}</b>${esc(new Date(x.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }))}${x.trend ? ' · ' + esc(x.trend === 'better' ? L('healing', 'ഭേദമാകുന്നു') : x.trend === 'worse' ? L('worse', 'മോശം') : L('same', 'അതുപോലെ')) : ''}</div>
            <div class="a"><button type="button" data-heal="${esc(x.id)}">📈 ${esc(L('Check healing', 'ഭേദമായോ നോക്കുക'))}</button><button type="button" data-del="${esc(x.id)}">🗑️</button></div></div>`).join('')}</div></div>`;
    }
    function render() {
        const ready = !!file;
        app.innerHTML = `<div class="ij-priv"><span style="font-size:20px">🔒</span><div>${esc(L('Optional. Your photo is only sent to check it, and is not kept on the server. If you save it, a small copy stays in your own Neutrix.', 'ഐച്ഛികം. ഫോട്ടോ പരിശോധിക്കാൻ മാത്രം അയയ്ക്കും, സെർവറിൽ സൂക്ഷിക്കില്ല.'))}</div></div>
            ${compareWith ? `<div class="ij-trend">📈 ${esc(L(`Checking healing of: ${compareWith.title}. Take a new photo from the same angle.`, `${compareWith.title}: അതേ കോണിൽ പുതിയ ഫോട്ടോ എടുക്കുക.`))} <button type="button" class="ij-chip" data-act="nocmp" style="min-height:32px;margin-left:auto">✕</button></div>` : ''}
            ${result ? resultHtml(result) : ''}
            ${err ? `<div class="ij-err">⚠️ ${esc(err)}</div>` : ''}
            ${result && result.is_injury && !result.photo_problem ? '' : `
            <div class="ij-step"><h3><i>1</i>${esc(L('Where is it?', 'എവിടെയാണ്?'))}</h3><div class="ij-chips">${chip(WHERE, where, 'where')}</div></div>
            <div class="ij-step"><h3><i>2</i>${esc(L('What happened?', 'എന്താണ് സംഭവിച്ചത്?'))}</h3><div class="ij-chips">${chip(WHAT, what, 'what')}</div></div>
            <div class="ij-step"><h3><i>3</i>${esc(L('Take a photo', 'ഫോട്ടോ എടുക്കുക'))}</h3>
                ${preview ? `<div class="ij-prev"><img src="${esc(preview)}" alt="">${busy ? '<div class="scan"></div>' : ''}</div>` : `<div class="ij-drop"><span class="big">📸</span><p>${esc(L('Close up, in good light, injury in the middle. Put a coin next to it to show the size.', 'അടുത്ത്, നല്ല വെളിച്ചത്തിൽ. വലിപ്പം കാണിക്കാൻ ഒരു നാണയം അടുത്ത് വയ്ക്കുക.'))}</p></div>`}
                <div class="ij-btns" style="margin-top:14px"><button type="button" class="ij-btn alt" data-act="cam">📷 ${esc(preview ? L('Retake', 'വീണ്ടും എടുക്കുക') : L('Take photo', 'ഫോട്ടോ എടുക്കുക'))}</button>
                    <label class="ij-btn alt" style="cursor:pointer">🖼️ ${esc(L('Choose photo', 'ഫോട്ടോ തിരഞ്ഞെടുക്കുക'))}<input type="file" accept="image/*" id="ijFile" hidden></label>
                    <button type="button" class="ij-btn" data-act="check"${ready && !busy ? '' : ' disabled'}>${busy ? '⏳ ' + esc(L('Checking…', 'പരിശോധിക്കുന്നു…')) : '🔍 ' + esc(L('Check it', 'പരിശോധിക്കുക'))}</button></div></div>`}
            ${logHtml()}
            <div class="ij-btns" style="justify-content:flex-start"><a class="ij-btn alt" href="${MAPS}" target="_blank" rel="noopener">🏥 ${esc(L('Hospitals near me (Google Maps)', 'അടുത്തുള്ള ആശുപത്രികൾ (Google Maps)'))}</a><a class="ij-btn alt" href="tel:108">📞 108 ${esc(L('ambulance', 'ആംബുലൻസ്'))}</a></div>`;
        const inp = document.getElementById('ijFile');
        if (inp) inp.addEventListener('change', onFile);
    }
    async function onFile(e) {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        file = window.NxCamera ? await NxCamera.shrink(f, 1600) : f;
        preview = await thumb(file, 720);
        result = null; err = ''; render();
    }
    async function check() {
        if (!file || busy) return;
        busy = true; err = ''; render();
        try {
            const fd = new FormData();
            fd.append('file', file, file.name || 'injury.jpg');
            const W = WHERE.find(x => x[0] === where), H = WHAT.find(x => x[0] === what);
            fd.append('where', W ? W[2] : ''); fd.append('what', H ? H[2] : '');
            fd.append('context', JSON.stringify(context()));
            fd.append('language', (window.NxLang && NxLang.current && NxLang.current()) || window.neutrixLang || 'English');
            if (compareWith && compareWith.img) fd.append('previous', await dataToBlob(compareWith.img), 'previous.jpg');
            const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 90000);
            const res = await fetch(`${window.API_BASE || ''}/api/injury-check`, { method: 'POST', body: fd, signal: ctrl.signal });
            clearTimeout(t);
            const j = await res.json();
            if (!j.ok) throw new Error(j.message || 'failed');
            result = j; done = new Set();
            if (j.level === 'emergency' && window.NxSafety && NxSafety.speak) NxSafety.speak(L('This looks like an emergency. Call 108 now.', 'ഇത് അടിയന്തരമാണെന്ന് തോന്നുന്നു. 108 വിളിക്കുക.'));
        } catch (x) {
            err = x.name === 'AbortError' ? L('That took too long. Check your internet and try again.', 'വളരെ സമയമെടുത്തു. വീണ്ടും ശ്രമിക്കുക.') : L('Could not check the photo. Check your internet and try again.', 'ഫോട്ടോ പരിശോധിക്കാനായില്ല. വീണ്ടും ശ്രമിക്കുക.');
        }
        busy = false; render(); app.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    app.addEventListener('click', async e => {
        const b = e.target.closest('[data-where],[data-what],[data-act],[data-aid],[data-heal],[data-del]');
        if (!b) return;
        if (b.dataset.where) { where = b.dataset.where; render(); }
        else if (b.dataset.what) { what = b.dataset.what; render(); }
        else if (b.dataset.aid) { const i = +b.dataset.aid; done.has(i) ? done.delete(i) : done.add(i); b.classList.toggle('done'); }
        else if (b.dataset.heal) { compareWith = log().find(x => x.id === b.dataset.heal) || null; where = compareWith ? compareWith.where : where; result = null; file = null; preview = ''; render(); scrollTo({ top: 0, behavior: 'smooth' }); }
        else if (b.dataset.del) {
            if (window.NxDialog && !await NxDialog.confirm({ danger: true, title: L('Delete this from your log?', 'ലോഗിൽ നിന്ന് നീക്കണോ?'), ok: L('Delete', 'നീക്കുക') })) return;
            saveLog(log().filter(x => x.id !== b.dataset.del)); render();
        } else {
            const a = b.dataset.act;
            if (a === 'cam') { const inp = document.getElementById('ijFile'); if (window.NxCamera && NxCamera.open) NxCamera.open(inp, { facing: 'environment' }); else inp.click(); }
            if (a === 'check') check();
            if (a === 'again') { result = null; file = null; preview = ''; compareWith = null; render(); }
            if (a === 'nocmp') { compareWith = null; render(); }
            if (a === 'save' && result) {
                const img = preview ? await thumb(await dataToBlob(preview), 320) : '';
                saveLog([{ id: 'i' + Date.now().toString(36), at: Date.now(), where, what, level: result.level, title: result.title, kind: result.kind, img, trend: result.compare ? result.compare.trend : null }, ...log()]);
                b.textContent = '✅ ' + L('Saved', 'സേവ് ചെയ്തു'); b.disabled = true;
                setTimeout(render, 900);
            }
            if (a === 'doctor' && result) {
                try { sessionStorage.setItem('nxAskDocPrefill', JSON.stringify({ concern: `I have an injury I'd like you to check: ${result.title}.`, symptoms: `${result.looks_like}${result.red_flags_seen.length ? ' Signs noticed: ' + result.red_flags_seen.join(', ') + '.' : ''}` })); } catch (x) {}
            }
        }
    });
    render();
    document.addEventListener('neutrix:langchange', render);
})();
