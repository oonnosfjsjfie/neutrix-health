// =====================================================
// nx-tasks.js: the family task list (optional). Shared jobs for one patient's care, like "buy the Metformin refill"
// or "take Appa to Friday's check-up": who does it, and a tick when done. Off until someone turns it on.
// The patient sees it on "Family sharing" (family.html); people looking after them on "Looking after" (caregiver.html).
// Saved on the server (/api/family/tasks), so everyone in that family sees the same list.
// =====================================================
(function () {
    if (window.NxTasks) return;
    const ML = () => window.neutrixLang === 'Malayalam';
    const L = (en, ml) => (ML() ? ml : en);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const css = `
    .nxt { border: 1.5px solid var(--card-border, rgba(127,127,127,.25)); border-radius: 20px; padding: 16px; margin-top: 14px; background: var(--card-bg, transparent); }
    .nxt h3 { margin: 0 0 4px; font-size: 17px; display: flex; align-items: center; gap: 8px; }
    .nxt p.s { margin: 0 0 12px; opacity: .75; font-size: 13.5px; line-height: 1.45; }
    .nxt-add { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 150px) auto; gap: 8px; margin-bottom: 12px; }
    .nxt-add input { min-height: 44px; padding: 0 12px; border-radius: 12px; border: 1.5px solid var(--card-border, rgba(127,127,127,.35)); background: transparent; color: inherit; font: 500 15px Inter, system-ui, sans-serif; min-width: 0; }
    .nxt button { min-height: 44px; padding: 0 14px; border-radius: 12px; border: 0; font: 700 14px Inter, system-ui, sans-serif; cursor: pointer; }
    .nxt .pri { background: #0c9b80; color: #fff; } .nxt .ghost { background: transparent; color: inherit; border: 1.5px solid var(--card-border, rgba(127,127,127,.35)); }
    .nxt ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
    .nxt li { display: grid; grid-template-columns: 30px minmax(0, 1fr) auto; gap: 10px; align-items: center; padding: 10px 12px; border-radius: 14px; background: var(--pill-bg, rgba(12,155,128,.08)); }
    .nxt li input[type=checkbox] { width: 24px; height: 24px; accent-color: #0c9b80; margin: 0; }
    .nxt li.done .t { text-decoration: line-through; opacity: .6; }
    .nxt li .t { font-weight: 650; font-size: 15px; overflow-wrap: anywhere; } .nxt li small { display: block; opacity: .7; font-size: 12.5px; margin-top: 2px; }
    .nxt li .acts { display: flex; gap: 4px; } .nxt li .acts button { min-height: 36px; padding: 0 10px; font-size: 12.5px; background: transparent; color: inherit; border: 1px solid var(--card-border, rgba(127,127,127,.35)); }
    .nxt .msg { font-size: 13px; margin-top: 8px; min-height: 1em; }
    .nxt .off { margin-top: 10px; background: transparent; color: inherit; opacity: .7; font-weight: 600; min-height: 36px; padding: 0; text-decoration: underline; }
    @media (max-width: 560px) { .nxt-add { grid-template-columns: 1fr 1fr; } .nxt-add input:first-child { grid-column: 1 / -1; } }`;
    function addCss() { if (document.getElementById('nxtCss')) return; const s = document.createElement('style'); s.id = 'nxtCss'; s.textContent = css; document.head.appendChild(s); }

    async function token() {
        const { auth } = await NeutrixCloud.init();
        const u = auth.currentUser || (await NeutrixCloud.currentUser());
        if (!u) throw new Error(L('Please sign in first.', 'ആദ്യം സൈൻ ഇൻ ചെയ്യുക.'));
        return u.getIdToken();
    }
    async function api(share, body) {
        const t = await token();
        const r = await fetch((window.API_BASE || '') + '/api/family/tasks' + (body ? '' : '?share=' + encodeURIComponent(share)), {
            method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t },
            body: body ? JSON.stringify({ share, ...body }) : undefined
        });
        const j = await r.json();
        if (!j.ok) throw new Error(j.message || L('Could not load.', 'ലോഡ് ചെയ്യാനായില്ല.'));
        return j;
    }
    const when = ms => { try { return new Date(ms).toLocaleDateString(window.localeFor ? localeFor() : 'en-IN', { day: 'numeric', month: 'short' }); } catch (e) { return ''; } };

    // container: where it goes; share: the share id; who: the patient's name (for the heading)
    async function mount(box, share, who) {
        if (!box || !share) return;
        addCss();
        box.classList.add('nxt'); box.id = box.id || 'tasks';
        box.innerHTML = `<p class="s">${esc(L('Loading the task list…', 'ടാസ്ക് ലിസ്റ്റ് ലോഡ് ചെയ്യുന്നു…'))}</p>`;
        let st;
        try { st = await api(share); } catch (e) { box.innerHTML = `<p class="s">${esc(e.message)}</p>`; return; }
        const draw = (msg) => {
            const title = who ? L(`📝 Tasks for ${who}'s care`, `📝 ${who}-ന്റെ പരിചരണത്തിനുള്ള ജോലികൾ`) : L('📝 Family task list', '📝 കുടുംബ ടാസ്ക് ലിസ്റ്റ്');
            if (!st.enabled) {
                box.innerHTML = `<h3>${esc(title)}</h3><p class="s">${esc(L('Optional: share jobs like buying refills or going with them to a check-up, decide who does each one, and tick it when done. Everyone in this family sees the same list.', 'ഐച്ഛികം: മരുന്ന് വാങ്ങൽ, ചെക്കപ്പിന് കൂടെ പോകൽ പോലുള്ള ജോലികൾ പങ്കിടുക, ആര് ചെയ്യുമെന്ന് തീരുമാനിക്കുക, കഴിഞ്ഞാൽ ടിക്ക് ചെയ്യുക.'))}</p>
                    <button type="button" class="pri" data-a="enable">${esc(L('Turn on the task list', 'ടാസ്ക് ലിസ്റ്റ് ഓണാക്കുക'))}</button><p class="msg" aria-live="polite">${esc(msg || '')}</p>`;
                return;
            }
            const open = st.items.filter(i => !i.done), done = st.items.filter(i => i.done).slice(-8).reverse();
            const row = i => `<li class="${i.done ? 'done' : ''}" data-id="${esc(i.id)}"><input type="checkbox" ${i.done ? 'checked' : ''} aria-label="${esc(L('Done', 'കഴിഞ്ഞു'))}: ${esc(i.text)}">
                <div><div class="t">${esc(i.text)}</div><small>${esc([i.who ? '👤 ' + i.who : L('Nobody yet', 'ആരും ഇല്ല'), i.due ? '📅 ' + i.due : '', i.done ? '✅ ' + (i.doneBy || '') + ' ' + when(i.doneAt) : L('added by', 'ചേർത്തത്') + ' ' + (i.by || '')].filter(Boolean).join(' · '))}</small></div>
                <div class="acts">${!i.done && !i.who ? `<button type="button" data-a="take">${esc(L("I'll do it", 'ഞാൻ ചെയ്യാം'))}</button>` : ''}<button type="button" data-a="delete" aria-label="${esc(L('Delete', 'നീക്കുക'))}">🗑</button></div></li>`;
            box.innerHTML = `<h3>${esc(title)}</h3>
                <form class="nxt-add"><input name="t" maxlength="140" required placeholder="${esc(L('What needs doing? e.g. Buy Metformin refill', 'എന്ത് ചെയ്യണം? ഉദാ. മരുന്ന് വാങ്ങുക'))}" aria-label="${esc(L('New task', 'പുതിയ ജോലി'))}">
                    <input name="w" maxlength="40" placeholder="${esc(L('Who (optional)', 'ആര് (ഐച്ഛികം)'))}" aria-label="${esc(L('Who does it', 'ആര് ചെയ്യും'))}"><button type="submit" class="pri">+ ${esc(L('Add', 'ചേർക്കുക'))}</button></form>
                ${open.length ? `<ul>${open.map(row).join('')}</ul>` : `<p class="s">${esc(L('Nothing to do right now.', 'ഇപ്പോൾ ഒന്നും ചെയ്യാനില്ല.'))}</p>`}
                ${done.length ? `<p class="s" style="margin:14px 0 6px">${esc(L('Done', 'കഴിഞ്ഞവ'))}</p><ul>${done.map(row).join('')}</ul>` : ''}
                <p class="msg" aria-live="polite">${esc(msg || '')}</p>
                <button type="button" class="off" data-a="disable">${esc(L('Turn off the task list', 'ടാസ്ക് ലിസ്റ്റ് ഓഫാക്കുക'))}</button>`;
        };
        draw();
        let busy = false;
        const act = async body => {
            if (busy) return;
            busy = true;
            try { st = await api(share, body); draw(); }
            catch (e) { draw(e.message); }
            busy = false;
        };
        box.onsubmit = e => {
            e.preventDefault();
            const f = e.target.closest('form'); if (!f) return;
            const text = f.t.value.trim(); if (!text) return;
            act({ action: 'add', text, who: f.w.value.trim() });
        };
        box.onclick = e => {
            const b = e.target.closest('[data-a]');
            const li = e.target.closest('li[data-id]');
            if (e.target.matches('input[type=checkbox]') && li) { act({ action: e.target.checked ? 'done' : 'undo', id: li.dataset.id }); return; }
            if (!b) return;
            if (b.dataset.a === 'disable' && !confirmOff()) return;
            act(li ? { action: b.dataset.a, id: li.dataset.id } : { action: b.dataset.a });
        };
        const confirmOff = () => { const ok = box.dataset.offOk === '1'; if (!ok) { box.dataset.offOk = '1'; draw(L('Tap "Turn off" again to hide the list for everyone. The tasks are kept.', 'എല്ലാവർക്കും ലിസ്റ്റ് മറയ്ക്കാൻ വീണ്ടും "ഓഫാക്കുക" അമർത്തുക. ജോലികൾ സൂക്ഷിക്കും.')); setTimeout(() => { box.dataset.offOk = ''; }, 6000); } return ok; };
    }
    window.NxTasks = { mount };
})();
