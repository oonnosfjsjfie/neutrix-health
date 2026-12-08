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
        const draw = () => {
            const inc = people.filter(p => p.status === 'incoming'), acc = people.filter(p => p.status === 'accepted'), sent = people.filter(p => p.status === 'sent');
            const row = (p, acts) => `<li data-uid="${esc(p.uid)}"><span class="av" aria-hidden="true">${esc(initial(p.name))}</span><div><b>${esc(p.name || p.email)}</b><small>${esc(p.email || '')}</small></div><div class="acts">${acts}</div></li>`;
            box.innerHTML = `<form class="nxtp-add"><input type="email" name="e" required autocomplete="email" inputmode="email" placeholder="${esc(L('Their email (their Neutrix account)', 'അവരുടെ ഇമെയിൽ (Neutrix അക്കൗണ്ട്)'))}" aria-label="${esc(L('Email', 'ഇമെയിൽ'))}">
                <button type="submit" class="pri">+ ${esc(L('Add', 'ചേർക്കുക'))}</button></form>
                <p class="msg" aria-live="polite">${esc(msg)}</p>
                ${inc.length ? `<h4>${esc(L('Requests for you', 'നിങ്ങൾക്കുള്ള അഭ്യർത്ഥനകൾ'))}</h4><ul>${inc.map(p => row(p, `<button type="button" class="pri" data-a="accept">${esc(L('Accept', 'സ്വീകരിക്കുക'))}</button><button type="button" class="ghost" data-a="decline">${esc(L('Decline', 'നിരസിക്കുക'))}</button>`)).join('')}</ul>` : ''}
                <h4>${esc(L('Your trusted people', 'നിങ്ങളുടെ വിശ്വസ്തർ'))}</h4>
                ${acc.length ? `<ul>${acc.map(p => row(p, `<button type="button" class="ghost" data-a="remove" aria-label="${esc(L('Remove', 'നീക്കുക'))} ${esc(p.name || '')}">${esc(L('Remove', 'നീക്കുക'))}</button>`)).join('')}</ul>`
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
            run({ action: b.dataset.a, uid: li.dataset.uid });
        });
        try { people = await api({ action: 'list' }); } catch (e) { msg = e.message; }
        draw();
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

    window.NxTrusted = { manage, pick, list: () => api({ action: 'list' }), cached: () => accepted(cached()) };
})();
