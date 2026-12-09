// =====================================================
// nx-trusted.js: Trusted people. Like adding a friend: type someone's email (their Neutrix account), they accept,
// and each sees the other by the name in their patient profile. Friends or family, anyone you trust.
// Used by the Distress button: "Send to trusted people" picks one, some or all of them and sends the same in-app
// alarm (siren) as typing their email. Page: trusted.html (from Profile). Server: /api/trusted.
// =====================================================
(function () {
    if (window.NxTrusted) return;
    const ML = () => window.neutrixLang === 'Malayalam';
    const L = (en, ml) => (ML() ? ml : en);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const CACHE = 'nxTrustedCache';
    const myName = () => { try { return String((JSON.parse(localStorage.getItem('neutrix_hospital_profile') || '{}').patientName) || '').trim().slice(0, 60); } catch (e) { return ''; } };

    async function api(body) {
        if (!window.NeutrixCloud) throw new Error(L('Please sign in first.', 'ആദ്യം സൈൻ ഇൻ ചെയ്യുക.'));
        const { auth } = await NeutrixCloud.init();
        const u = auth.currentUser || (await NeutrixCloud.currentUser());
        if (!u) throw new Error(L('Please sign in first.', 'ആദ്യം സൈൻ ഇൻ ചെയ്യുക.'));
        const r = await fetch((window.API_BASE || '') + '/api/trusted', { method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await u.getIdToken() }, body: JSON.stringify({ name: myName(), ...body }) });
        const j = await r.json();
        if (!j.ok) throw new Error(j.message || L('Could not load.', 'ലോഡ് ചെയ്യാനായില്ല.'));
        try { localStorage.setItem(CACHE, JSON.stringify(j.people || [])); } catch (e) {}
        return j.people || [];
    }
    const cached = () => { try { return JSON.parse(localStorage.getItem(CACHE) || '[]') || []; } catch (e) { return []; } };
    const accepted = list => (list || []).filter(p => p.status === 'accepted' && p.email);

    const css = `
    .nxtp { font-family: Inter, system-ui, sans-serif; }
    .nxtp-add { display: flex; gap: 8px; margin: 0 0 14px; }
    .nxtp-add input { flex: 1; min-width: 0; min-height: 48px; padding: 0 14px; border-radius: 14px; border: 1.5px solid var(--card-border, rgba(127,127,127,.35)); background: transparent; color: inherit; font: 500 16px Inter, system-ui, sans-serif; }
    .nxtp button { min-height: 44px; padding: 0 14px; border-radius: 12px; border: 0; font: 700 14px Inter, system-ui, sans-serif; cursor: pointer; }
    .nxtp .pri { background: #0c9b80; color: #fff; } .nxtp .ghost { background: transparent; color: inherit; border: 1.5px solid var(--card-border, rgba(127,127,127,.35)); }
    .nxtp h4 { margin: 16px 0 8px; font-size: 13px; letter-spacing: .06em; text-transform: uppercase; opacity: .7; }
    .nxtp ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
    .nxtp li { display: grid; grid-template-columns: 42px minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 10px 12px; border-radius: 16px; background: var(--pill-bg, rgba(12,155,128,.08)); }
    .nxtp .av { width: 42px; height: 42px; border-radius: 50%; display: grid; place-items: center; font-weight: 800; background: #0c9b80; color: #fff; }
    .nxtp li b { display: block; font-size: 15.5px; overflow-wrap: anywhere; } .nxtp li small { display: block; opacity: .7; font-size: 12.5px; overflow-wrap: anywhere; }
    .nxtp .acts { display: flex; gap: 6px; } .nxtp .acts button { min-height: 38px; padding: 0 12px; font-size: 13px; }
    .nxtp .msg { min-height: 1.2em; font-size: 13.5px; margin: 8px 0 0; }
    .nxtp li.acc { grid-template-columns: 42px minmax(0, 1fr) auto; }
    .nxtp .share { grid-column: 2 / -1; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 0 2px; border-top: 1px dashed rgba(127,127,127,.3); }
    .nxtp .share span { font-size: 13.5px; line-height: 1.35; } .nxtp .share small { display: block; opacity: .7; font-size: 12px; }
    .nxtp .sw { position: relative; width: 50px; height: 30px; flex: none; }
    .nxtp .sw input { position: absolute; inset: 0; opacity: 0; margin: 0; cursor: pointer; }
    .nxtp .sw i { position: absolute; inset: 0; border-radius: 99px; background: rgba(127,127,127,.4); transition: background .2s; pointer-events: none; }
    .nxtp .sw i::after { content: ''; position: absolute; top: 3px; left: 3px; width: 24px; height: 24px; border-radius: 50%; background: #fff; transition: transform .2s; box-shadow: 0 1px 3px rgba(0,0,0,.3); }
    .nxtp .sw input:checked + i { background: #0c9b80; } .nxtp .sw input:checked + i::after { transform: translateX(20px); }
    .nxtp .sw input:disabled + i { opacity: .45; } .nxtp .sw input:focus-visible + i { outline: 3px solid #f59e0b; outline-offset: 2px; }
    .nxtp .issue-pick { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 4px 0 10px; font-size: 13.5px; }
    .nxtp .issue-pick select { min-height: 40px; border-radius: 10px; padding: 0 10px; border: 1.5px solid var(--card-border, rgba(127,127,127,.35)); background: transparent; color: inherit; font: 600 14px Inter, system-ui, sans-serif; max-width: 100%; }
    .nxtp .issue-pick select option { color: #111; }
    .nxtp-pick { position: fixed; inset: 0; z-index: 10100; background: rgba(10,6,8,.55); display: flex; align-items: flex-end; justify-content: center; padding: 12px; }
    @media (min-width: 700px) { .nxtp-pick { align-items: center; } }
    .nxtp-pick > div { font-family: Inter, system-ui, sans-serif; width: 100%; max-width: 420px; max-height: calc(100vh - 24px); overflow: auto; border-radius: 22px; padding: 18px; background: var(--nx-card, #fff); color: var(--nx-text, #1a1a1a); box-shadow: 0 30px 60px rgba(0,0,0,.35); }
    [data-theme="dark"] .nxtp-pick > div { background: #17181c; color: #f3f4f6; }
    .nxtp-pick h3 { margin: 0 0 4px; font-size: 19px; } .nxtp-pick p { margin: 0 0 12px; opacity: .75; font-size: 13.5px; line-height: 1.4; }
    .nxtp-pick label { display: flex; gap: 12px; align-items: center; padding: 10px 12px; border-radius: 14px; border: 1.5px solid rgba(127,127,127,.3); margin-bottom: 8px; cursor: pointer; }
    .nxtp-pick label input { width: 22px; height: 22px; accent-color: #dc2626; flex: none; }
    .nxtp-pick label b { display: block; } .nxtp-pick label small { opacity: .7; font-size: 12.5px; }
    .nxtp-pick .go { width: 100%; min-height: 52px; border: 0; border-radius: 16px; background: #dc2626; color: #fff; font: 800 16px Inter, system-ui, sans-serif; cursor: pointer; margin-top: 6px; }
    .nxtp-pick .go:disabled { opacity: .5; }
    .nxtp-pick .x { width: 100%; min-height: 44px; border: 0; background: transparent; color: inherit; opacity: .75; font: 700 14.5px Inter, system-ui, sans-serif; cursor: pointer; }
    .nxtp-pick .all { background: none; border: 0; color: #dc2626; font: 700 13.5px Inter, system-ui, sans-serif; cursor: pointer; padding: 4px 0 10px; }`;
    function addCss() { if (document.getElementById('nxtpCss')) return; const s = document.createElement('style'); s.id = 'nxtpCss'; s.textContent = css; document.head.appendChild(s); }
    const initial = n => (String(n || '?').trim()[0] || '?').toUpperCase();

    // ---------- the "Trusted people" page ----------
    async function manage(box) {
        addCss();
        box.classList.add('nxtp');
        let people = cached(), msg = '';
        // ---- sharing my health (one medical issue at a time) with a trusted person: off unless I turn it on ----
        const issue = window.neutrixActiveIssue || null;
        let issues = []; try { issues = JSON.parse(localStorage.getItem('neutrixIssues') || '[]') || []; } catch (e) {}
        const PK = issue ? 'nxTrustOffers::' + issue.id : '';
        const pend = () => { try { const o = JSON.parse(localStorage.getItem(PK) || '{}') || {}; Object.keys(o).forEach(k => { if (!o[k] || o[k].exp < Date.now()) delete o[k]; }); return o; } catch (e) { return {}; } };
        const setPend = o => { try { localStorage.setItem(PK, JSON.stringify(o)); } catch (e) {} };
        let viewers = new Set(), busy = '';
        const shareRow = p => {
            if (!issue) return '';
            const on = viewers.has(p.uid), wait = !on && !!pend()[p.uid];
            const sub = on ? L('They can see this issue in their Looking after.', 'അവർക്ക് ഇത് "ശ്രദ്ധിക്കുന്നവർ" എന്നതിൽ കാണാം.')
                : wait ? L('Sent. It starts when they next open Neutrix.', 'അയച്ചു. അവർ അടുത്ത തവണ Neutrix തുറക്കുമ്പോൾ തുടങ്ങും.')
                : L('Off: they can\'t see any of your health.', 'ഓഫ്: നിങ്ങളുടെ ആരോഗ്യ വിവരങ്ങൾ അവർക്ക് കാണാനാവില്ല.');
            return `<div class="share"><span>🩺 ${esc(L('Share my health with them', 'എന്റെ ആരോഗ്യം അവരുമായി പങ്കിടുക'))}<small>${esc(sub)}</small></span>
                <label class="sw"><input type="checkbox" data-share role="switch" ${on || wait ? 'checked' : ''} ${busy === p.uid ? 'disabled' : ''} aria-label="${esc(L('Share my health with', 'ആരോഗ്യം പങ്കിടുക:'))} ${esc(p.name || p.email)}"><i></i></label></div>`;
        };
        const issueLine = () => {
            if (!issues.length) return `<p style="opacity:.75;font-size:13.5px;line-height:1.45;margin:0 0 10px">${esc(L('Being trusted does not show them your health. To share it with someone, first add a medical issue in', 'വിശ്വസ്തരായാലും നിങ്ങളുടെ ആരോഗ്യം അവർ കാണില്ല. പങ്കിടാൻ ആദ്യം ഒരു ആരോഗ്യ പ്രശ്നം ചേർക്കുക:'))} <a href="issues.html">${esc(L('My Issues', 'എന്റെ പ്രശ്നങ്ങൾ'))}</a>.</p>`;
            return `<div class="issue-pick"><span>${esc(L('Sharing switches below are for:', 'താഴെയുള്ള പങ്കിടൽ ഇതിന്:'))}</span><select aria-label="${esc(L('Medical issue', 'ആരോഗ്യ പ്രശ്നം'))}">${issue ? '' : `<option value="">${esc(L('Choose a medical issue…', 'ഒരു പ്രശ്നം തിരഞ്ഞെടുക്കുക…'))}</option>`}${issues.map(i => `<option value="${esc(i.id)}" ${issue && i.id === issue.id ? 'selected' : ''}>${esc((i.icon || '🩺') + ' ' + (i.title || ''))}</option>`).join('')}</select></div>`;
        };
        const draw = () => {
            const inc = people.filter(p => p.status === 'incoming'), acc = people.filter(p => p.status === 'accepted'), sent = people.filter(p => p.status === 'sent');
            const row = (p, acts, extra) => `<li data-uid="${esc(p.uid)}"${extra ? ' class="acc"' : ''}><span class="av" aria-hidden="true">${esc(initial(p.name))}</span><div><b>${esc(p.name || p.email)}</b><small>${esc(p.email || '')}</small></div><div class="acts">${acts}</div>${extra || ''}</li>`;
            box.innerHTML = `<form class="nxtp-add"><input type="email" name="e" required autocomplete="email" inputmode="email" placeholder="${esc(L('Their email (their Neutrix account)', 'അവരുടെ ഇമെയിൽ (Neutrix അക്കൗണ്ട്)'))}" aria-label="${esc(L('Email', 'ഇമെയിൽ'))}">
                <button type="submit" class="pri">+ ${esc(L('Add', 'ചേർക്കുക'))}</button></form>
                <p class="msg" aria-live="polite">${esc(msg)}</p>
                ${inc.length ? `<h4>${esc(L('Requests for you', 'നിങ്ങൾക്കുള്ള അഭ്യർത്ഥനകൾ'))}</h4><ul>${inc.map(p => row(p, `<button type="button" class="pri" data-a="accept">${esc(L('Accept', 'സ്വീകരിക്കുക'))}</button><button type="button" class="ghost" data-a="decline">${esc(L('Decline', 'നിരസിക്കുക'))}</button>`)).join('')}</ul>` : ''}
                <h4>${esc(L('Your trusted people', 'നിങ്ങളുടെ വിശ്വസ്തർ'))}</h4>
                ${acc.length ? `${issueLine()}<ul>${acc.map(p => row(p, `<button type="button" class="ghost" data-a="remove" aria-label="${esc(L('Remove', 'നീക്കുക'))} ${esc(p.name || '')}">${esc(L('Remove', 'നീക്കുക'))}</button>`, shareRow(p))).join('')}</ul>`
                    : `<p style="opacity:.75;font-size:14px;line-height:1.45">${esc(L('Nobody yet. Add family or friends by their email; once they accept, you can send them your Distress alert in one tap.', 'ഇതുവരെ ആരുമില്ല. കുടുംബത്തെയോ സുഹൃത്തുക്കളെയോ ഇമെയിൽ വഴി ചേർക്കുക; അവർ സ്വീകരിച്ചാൽ ഒറ്റ ടാപ്പിൽ ഡിസ്ട്രസ് അലേർട്ട് അയയ്ക്കാം.'))}</p>`}
                ${sent.length ? `<h4>${esc(L('Waiting for them to accept', 'അവർ സ്വീകരിക്കാൻ കാത്തിരിക്കുന്നു'))}</h4><ul>${sent.map(p => row(p, `<button type="button" class="ghost" data-a="cancel">${esc(L('Cancel', 'റദ്ദാക്കുക'))}</button>`)).join('')}</ul>` : ''}`;
        };
        draw();
        const run = async body => {
            msg = L('Saving…', 'സേവ് ചെയ്യുന്നു…'); draw();
            try { people = await api(body); msg = body.action === 'request' ? (people.find(p => p.email === body.email && p.status === 'accepted') ? L('✓ Added.', '✓ ചേർത്തു.') : L('✓ Request sent. They will see it in their Neutrix.', '✓ അഭ്യർത്ഥന അയച്ചു. അവരുടെ Neutrix-ൽ കാണും.')) : ''; }
            catch (e) { msg = e.message; }
            draw();
        };
        box.addEventListener('submit', e => { e.preventDefault(); const v = e.target.e && e.target.e.value.trim().toLowerCase(); if (v) run({ action: 'request', email: v }); });
        box.addEventListener('click', e => {
            const b = e.target.closest('[data-a]'), li = e.target.closest('li[data-uid]');
            if (!b || !li) return;
            if (b.dataset.a === 'remove' && b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = L('Tap again to remove', 'നീക്കാൻ വീണ്ടും തൊടുക'); return; }
            if (b.dataset.a === 'remove') stopSharing(li.dataset.uid).catch(() => {});
            run({ action: b.dataset.a, uid: li.dataset.uid });
        });
        // which medical issue the switches are for (opens the page again with that issue)
        box.addEventListener('change', async e => {
            if (e.target.matches('.issue-pick select')) { if (e.target.value) location.href = 'trusted.html?issue=' + encodeURIComponent(e.target.value); return; }
            if (!e.target.matches('[data-share]')) return;
            const li = e.target.closest('li[data-uid]'), uid = li && li.dataset.uid, p = people.find(x => x.uid === uid);
            if (!p || !issue || !window.NxFamily) return;
            busy = uid; msg = L('Saving…', 'സേവ് ചെയ്യുന്നു…'); draw();
            try {
                if (e.target.checked) {
                    const inv = await NxFamily.invite({ level: 'full', label: (p.name || p.email || '').slice(0, 40) });
                    await api({ action: 'offer', uid, code: inv.code, issue: String(issue.title || '').slice(0, 80) });
                    const o = pend(); o[uid] = { code: inv.code, exp: inv.exp }; setPend(o);
                    msg = L(`✓ ${p.name || p.email} can now see “${issue.title}”.`, `✓ ${p.name || p.email}-ന് ഇപ്പോൾ “${issue.title}” കാണാം.`);
                } else {
                    await stopSharing(uid);
                    msg = L(`✓ Stopped. ${p.name || p.email} can't see your health any more.`, `✓ നിർത്തി. ${p.name || p.email}-ന് ഇനി കാണാനാവില്ല.`);
                }
            } catch (err) { msg = L('Could not change sharing. Check your internet and try again.', 'പങ്കിടൽ മാറ്റാനായില്ല. ഇന്റർനെറ്റ് നോക്കി വീണ്ടും ശ്രമിക്കുക.'); console.warn('[trusted] share', err); }
            busy = ''; draw();
        });
        async function stopSharing(uid) {
            if (!issue || !window.NxFamily) return;
            const o = pend(), w = o[uid];
            if (viewers.has(uid)) await NxFamily.removeViewer(uid);
            if (w) { await NxFamily.cancelInvite(w.code).catch(() => {}); await api({ action: 'unoffer', uid, code: w.code }).catch(() => {}); delete o[uid]; setPend(o); }
            viewers.delete(uid);
        }
        try { people = await api({ action: 'list' }); } catch (e) { msg = e.message; }
        draw();
        // who can see this issue right now (live), and health others shared with me
        if (issue && window.NxFamily) {
            NxFamily.viewers(list => {
                viewers = new Set((list || []).map(v => v.uid));
                const o = pend(); let ch = false; viewers.forEach(u => { if (o[u]) { delete o[u]; ch = true; } }); if (ch) setPend(o);
                draw();
            }, () => {}).catch(() => {});
        }
        takeOffers(people).then(n => { if (n) { msg = L('✓ Someone shared their health with you: see Looking after.', '✓ ഒരാൾ ആരോഗ്യം പങ്കിട്ടു: "ശ്രദ്ധിക്കുന്നവർ" കാണുക.'); draw(); } });
    }

    // ---------- the other side: a trusted person shared their health with me → join it (as if I typed their code) ----------
    async function takeOffers(list) {
        if (!window.NxFamily) return 0;
        let taken = 0;
        try { list = list || await api({ action: 'list' }); } catch (e) { return 0; }
        for (const p of list || []) for (const o of p.offers || []) {
            let done = false;
            try { await NxFamily.redeem(o.code); taken++; done = true; }
            catch (e) { done = ['nocode', 'used', 'expired', 'code', 'own'].includes(e && e.message); }
            if (done) await api({ action: 'took', uid: p.uid, code: o.code }).catch(() => {});
        }
        return taken;
    }

    // ---------- the picker the Distress button opens ----------
    // onSend(emails) runs with the chosen emails; label: the button text
    function pick(onSend, label) {
        addCss();
        const w = document.createElement('div');
        w.className = 'nxtp-pick'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true');
        let people = accepted(cached());
        const draw = (note) => {
            w.innerHTML = `<div><h3>🤝 ${esc(L('Send to trusted people', 'വിശ്വസ്തർക്ക് അയയ്ക്കുക'))}</h3>
                <p>${esc(L('Family or friends you added in Profile. They get a loud alarm in Neutrix with your live map.', 'പ്രൊഫൈലിൽ ചേർത്ത കുടുംബം / സുഹൃത്തുക്കൾ. അവർക്ക് Neutrix-ൽ ഉച്ചത്തിലുള്ള അലാറവും ലൈവ് മാപ്പും ലഭിക്കും.'))}</p>
                ${people.length ? `${people.length > 1 ? `<button type="button" class="all">${esc(L('Select everyone', 'എല്ലാവരെയും തിരഞ്ഞെടുക്കുക'))}</button>` : ''}
                    ${people.map(p => `<label><input type="checkbox" value="${esc(p.email)}" ${people.length === 1 ? 'checked' : ''}><div><b>${esc(p.name || p.email)}</b><small>${esc(p.email)}</small></div></label>`).join('')}
                    <button type="button" class="go">${esc(label || L('Send alarm', 'അലാറം അയയ്ക്കുക'))}</button>`
                    : `<p><b>${esc(note || L('No trusted people yet.', 'ഇതുവരെ വിശ്വസ്തർ ഇല്ല.'))}</b> <a href="trusted.html">${esc(L('Add them in Profile → Trusted people', 'പ്രൊഫൈൽ → വിശ്വസ്തർ എന്നതിൽ ചേർക്കുക'))}</a></p>`}
                <button type="button" class="x">${esc(L('Close', 'അടയ്ക്കുക'))}</button></div>`;
            const go = w.querySelector('.go');
            const upd = () => { if (go) go.disabled = !w.querySelector('input:checked'); };
            w.querySelectorAll('input').forEach(i => i.addEventListener('change', upd)); upd();
            const all = w.querySelector('.all'); if (all) all.onclick = () => { w.querySelectorAll('input').forEach(i => { i.checked = true; }); upd(); };
            if (go) go.onclick = () => { const emails = [...w.querySelectorAll('input:checked')].map(i => i.value); w.remove(); onSend(emails); };
            w.querySelector('.x').onclick = () => w.remove();
        };
        draw(people.length ? '' : L('Loading…', 'ലോഡ് ചെയ്യുന്നു…'));
        w.addEventListener('click', e => { if (e.target === w) w.remove(); });
        document.body.appendChild(w);
        // fresh list (the cached one shows at once, even offline)
        api({ action: 'list' }).then(l => { const n = accepted(l); if (document.body.contains(w) && JSON.stringify(n) !== JSON.stringify(people)) { people = n; draw(); } })
            .catch(e => { if (!people.length && document.body.contains(w)) draw(e.message); });
    }

    window.NxTrusted = { manage, pick, takeOffers, list: () => api({ action: 'list' }), cached: () => accepted(cached()) };
})();
