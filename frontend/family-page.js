// Family Sharing page (the patient's side): who can see, a new one-time code for each person, what they see,
// stop for one person or for everyone, and reminders family sent.
(function () {
    const F = window.NxFamily, C = window.NxCare, esc = C.esc, L = C.L;
    const ask = o => (window.NxDialog ? NxDialog.confirm(o) : Promise.resolve(confirm(o.title + '\n' + (o.text || ''))));
    // A viewer's real name: what they saved, else the name on their Trusted-people card, else their email
    const TRUST_CACHE = 'nxTrustedCache';
    const generic = n => !n || /^(family member|കുടുംബാംഗം)$/i.test(String(n).trim());
    function nameOf(v) {
        if (!generic(v.name)) return v.name;
        try {
            const ppl = window.NxTrusted && NxTrusted.cached ? NxTrusted.cached() : JSON.parse(localStorage.getItem(TRUST_CACHE) || '[]');
            const hit = ppl && (Array.isArray(ppl) ? ppl.find(p => p.uid === v.uid) : ppl[v.uid]);
            if (hit && (hit.name || hit.email)) return hit.name || hit.email;
        } catch (e) {}
        return v.email ? v.email.split('@')[0] : L('Family member', 'കുടുംബാംഗം');
    }
    const $ = id => document.getElementById(id);
    let busy = '', error = '', note = '', list = null, unsub = null, fresh = null, statuses = {};
    let label = '', level = 'full';

    const when = t => { const d = t && t.toDate ? t.toDate() : t ? new Date(t) : null; return d && !isNaN(d) ? d : null; };
    function ago(d) {
        if (!d) return L('never', 'ഇതുവരെ ഇല്ല');
        const m = Math.round((Date.now() - d.getTime()) / 60000);
        if (m < 2) return L('just now', 'ഇപ്പോൾ');
        if (m < 60) return L(`${m} min ago`, `${m} മിനിറ്റ് മുമ്പ്`);
        const h = Math.round(m / 60);
        if (h < 24) return L(`${h} h ago`, `${h} മണിക്കൂർ മുമ്പ്`);
        return d.toLocaleDateString(localeFor(), { day: 'numeric', month: 'short' });
    }
    const errText = e => {
        const s = String(e && (e.code || e.message) || e);
        return /permission|insufficient/i.test(s) ? L('Sharing is not switched on for this app yet (the database rules need updating). Please ask the Neutrix team.', 'ഈ ആപ്പിൽ പങ്കിടൽ ഇതുവരെ ഓണാക്കിയിട്ടില്ല.')
            : /not-signed-in/.test(s) ? L('Please sign in again first.', 'ആദ്യം വീണ്ടും സൈൻ ഇൻ ചെയ്യുക.')
            : L('Could not do that. Check the internet and try again.', 'ചെയ്യാനായില്ല. ഇന്റർനെറ്റ് നോക്കി വീണ്ടും ശ്രമിക്കുക.');
    };
    async function act(name, fn) {
        busy = name; error = ''; render();
        try { await fn(); } catch (e) { console.warn('[family]', e); error = errText(e); }
        busy = ''; render();
    }

    function how() {
        $('famHowTitle').textContent = L('How it works', 'എങ്ങനെ പ്രവർത്തിക്കുന്നു');
        $('famHow').innerHTML = [
            L('Make a code for one person. They must use it within 24 hours, and it works only once, so an old or forwarded code is useless. Once they use it, they keep seeing your updates until you or they turn it off.', 'ഒരാൾക്ക് ഒരു കോഡ്. ഓരോ കോഡും ഒരിക്കൽ മാത്രം, 24 മണിക്കൂർ. ഓരോ തവണയും പുതിയ കോഡ്.'),
            L('They sign in to Neutrix with their own account, open “Looking after” and type the code. Their name appears in “Who can see” here.', 'അവർ സ്വന്തം അക്കൗണ്ടിൽ സൈൻ ഇൻ ചെയ്ത് “Looking after”-ൽ കോഡ് ടൈപ്പ് ചെയ്യുക. അവരുടെ പേര് ഇവിടെ കാണാം.'),
            L('Choose what each person sees: everything (doses, red flags, reports, progress report, exercise, 3D view, doctor messages) or only doses and alerts. Never your profile.', 'ഓരോരുത്തരും കാണുന്നത് തിരഞ്ഞെടുക്കുക: എല്ലാം, അല്ലെങ്കിൽ ഡോസുകളും അലേർട്ടുകളും മാത്രം. പ്രൊഫൈൽ ഒരിക്കലും ഇല്ല.'),
            L('Stop it for one person, or for everyone, at any time. They lose access at once.', 'ഒരാൾക്കോ എല്ലാവർക്കുമോ എപ്പോൾ വേണമെങ്കിലും നിർത്താം. അപ്പോൾ തന്നെ കാണാനാകില്ല.'),
            L('Family can send you a gentle reminder; it shows in your notifications.', 'കുടുംബത്തിന് ഓർമ്മപ്പെടുത്തൽ അയയ്ക്കാം; അത് നോട്ടിഫിക്കേഷനിൽ വരും.')
        ].map(x => `<li>${esc(x)}</li>`).join('');
    }
    function css() {
        if ($('famStyle')) return;
        const st = document.createElement('style');
        st.id = 'famStyle';
        st.textContent = `.fs-sec{margin:22px 0 0}.fs-sec h3{display:flex;align-items:center;gap:8px;margin:0 0 10px;font-size:17px}
            .fs-sec h3 small{font-size:12px;font-weight:700;padding:2px 9px;border-radius:12px;background:var(--pill-bg,rgba(127,127,127,.15));color:var(--text-muted)}
            .fs-on{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 14px;border-radius:16px;border:1px solid color-mix(in srgb,#10b981 45%,var(--border-color));background:color-mix(in srgb,#10b981 9%,var(--card-bg))}
            .fs-dot{width:10px;height:10px;border-radius:50%;background:#10b981;box-shadow:0 0 0 4px color-mix(in srgb,#10b981 25%,transparent)}
            .fs-person{display:flex;gap:12px;align-items:flex-start;flex-wrap:wrap;padding:14px;border:1px solid var(--border-color);border-radius:16px;margin:0 0 10px;background:var(--card-bg)}
            .fs-av{width:42px;height:42px;border-radius:50%;display:grid;place-items:center;font-weight:800;font-size:18px;background:linear-gradient(135deg,#a855f7,#3b82f6);color:#fff;flex:none}
            .fs-info{flex:1;min-width:180px}.fs-info b{font-size:15.5px}.fs-info p{margin:2px 0 0;font-size:13px;color:var(--text-muted)}
            .fs-nudge{margin-top:8px;padding:8px 11px;border-radius:12px;background:color-mix(in srgb,#f59e0b 10%,transparent);font-size:13.5px}
            .fs-btns{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
            .fs-btn{display:inline-flex;align-items:center;gap:6px;padding:9px 14px;border-radius:999px;border:1px solid var(--border-color);background:transparent;color:var(--text-primary);font:700 13.5px/1 inherit;cursor:pointer;text-decoration:none}
            .fs-btn:hover{border-color:var(--text-primary)}.fs-btn.on{border-color:#10b981;background:color-mix(in srgb,#10b981 14%,transparent)}
            .fs-btn.red{border-color:#ef4444;color:#ef4444}.fs-btn.red:hover{background:color-mix(in srgb,#ef4444 10%,transparent)}
            .fs-btn.primary{background:var(--mx-saffron,#f59e0b);border-color:var(--mx-saffron,#f59e0b);color:var(--mx-on-saffron,#2a1800)}
            .fs-btn[disabled]{opacity:.55;cursor:default}
            .fs-seg{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0 12px}
            .fs-seg button{display:flex;flex-direction:column;gap:3px;text-align:left;padding:11px 13px;border-radius:14px;border:1.5px solid var(--border-color);background:transparent;color:var(--text-primary);cursor:pointer;font:inherit}
            .fs-seg button b{font-size:14px}.fs-seg button small{font-size:12px;color:var(--text-muted);line-height:1.3}
            .fs-seg button.on{border-color:#10b981;background:color-mix(in srgb,#10b981 12%,transparent)}
            .fs-code{margin:12px 0;padding:16px;border-radius:18px;border:2px dashed color-mix(in srgb,#10b981 60%,var(--border-color));text-align:center}
            .fs-code .c{font:800 30px/1.1 ui-monospace,Menlo,monospace;letter-spacing:.14em}.fs-code p{margin:6px 0 10px;font-size:13px;color:var(--text-muted)}
            .fs-code .fs-btns{justify-content:center}
            .fs-inv{display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 12px;border:1px solid var(--border-color);border-radius:14px;margin:0 0 8px;font-size:13.5px}
            .fs-inv code{font:700 14px ui-monospace,Menlo,monospace;letter-spacing:.08em}
            .fs-lvl{font-size:11.5px;font-weight:800;padding:3px 9px;border-radius:10px;background:color-mix(in srgb,#6366f1 16%,transparent)}
            .fs-note{padding:10px 13px;border-radius:12px;background:color-mix(in srgb,#6366f1 10%,transparent);margin:10px 0;font-size:13.5px}
            .fs-label{width:100%;box-sizing:border-box}`;
        document.head.appendChild(st);
    }
    const lvlName = l => l === 'basic' ? L('Doses & alerts only', 'ഡോസുകളും അലേർട്ടുകളും മാത്രം') : L('Everything', 'എല്ലാം');

    let listening = false;
    function listen() {
        if (listening || unsub || !F.share()) return;
        listening = true;
        F.viewers(l => { list = l.sort((a, b) => (when(b.addedAt) || 0) - (when(a.addedAt) || 0)); render(); }, e => { error = errText(e); list = []; render(); })
            .then(u => { unsub = u; }).catch(e => { listening = false; error = errText(e); list = []; render(); });
    }
    async function checkInvites() {
        const sh = F.share(); if (!sh) return;
        await Promise.all((sh.invites || []).map(async x => { if (statuses[x.code] === undefined) { statuses[x.code] = await F.inviteStatus(x.code); } }));
        render();
    }

    function render() {
        css(); how();
        const sh = F.share();
        const s = F.summary();
        const issue = (window.neutrixActiveIssue || {}).title || '';
        const errorBox = error ? `<div class="nxc-issue high">${esc(error)}</div>` : '';
        let upgraded = false; try { upgraded = localStorage.getItem('nxShareUpgraded') === '1'; } catch (e) {}
        const upgradeBox = upgraded ? `<div class="fs-note">🔒 ${esc(L('Sharing is now safer: each person gets their own one-time code, and you can see and remove who is watching. Your old code was switched off, so please invite your family again below.', 'പങ്കിടൽ ഇപ്പോൾ കൂടുതൽ സുരക്ഷിതം: ഓരോരുത്തർക്കും സ്വന്തം കോഡ്. പഴയ കോഡ് ഓഫാക്കി; കുടുംബത്തെ വീണ്ടും ക്ഷണിക്കുക.'))} <button type="button" class="fs-btn" id="fsUpOk" style="margin-left:6px">${esc(L('OK', 'ശരി'))}</button></div>` : '';

        // what they see (preview)
        const preview = `<div class="fam-preview"><b>${esc(L('What they can see', 'അവർക്ക് കാണാവുന്നത്'))}:</b><ul>
            <li>${esc(L(`Today: ${s.taken} of ${s.due} doses taken, and which are still to take`, `ഇന്ന്: ${s.due}-ൽ ${s.taken} ഡോസ്, ബാക്കിയുള്ളവ`))}</li>
            <li>${esc(L('The last 7 days, medicines running low', 'കഴിഞ്ഞ 7 ദിവസം, തീരാറായ മരുന്നുകൾ'))}</li>
            <li>${esc(L('Red flags: dangerous readings, serious symptoms, medicine safety warnings', 'അപകട സൂചനകൾ: റീഡിംഗുകൾ, ഗുരുതര ലക്ഷണങ്ങൾ, മരുന്ന് സുരക്ഷാ മുന്നറിയിപ്പുകൾ'))}</li>
            <li>${esc(L('With “Everything”: your reports and summaries, progress report, exercise history, 3D view and messages to your doctor', '“എല്ലാം” ആണെങ്കിൽ: റിപ്പോർട്ടുകൾ, പുരോഗതി റിപ്പോർട്ട്, വ്യായാമ ചരിത്രം, 3D വ്യൂ, ഡോക്ടർക്കുള്ള സന്ദേശങ്ങൾ'))}</li></ul>
            <p class="nxh-muted">${esc(L('Never your profile (age, phone, address, allergies list, ID).', 'നിങ്ങളുടെ പ്രൊഫൈൽ ഒരിക്കലും ഇല്ല.'))}</p></div>`;

        // invite form + the code just made
        const invForm = `<div class="fs-sec" id="fsInvite"><h3>✉️ ${esc(L('Invite someone', 'ഒരാളെ ക്ഷണിക്കുക'))}</h3>
            <input class="modern-input fs-label" id="fsLabel" maxlength="40" placeholder="${esc(L('Who is it for? (e.g. Amma, Rahul)', 'ആർക്ക്? (ഉദാ. അമ്മ)'))}" value="${esc(label)}">
            <div class="fs-seg" role="radiogroup">
                <button type="button" data-lvl="full" class="${level === 'full' ? 'on' : ''}"><b>🗂️ ${esc(L('Everything', 'എല്ലാം'))}</b><small>${esc(L('Doses, red flags, reports, progress, exercise, 3D, doctor messages', 'ഡോസുകൾ, റിപ്പോർട്ടുകൾ, പുരോഗതി, വ്യായാമം, 3D, സന്ദേശങ്ങൾ'))}</small></button>
                <button type="button" data-lvl="basic" class="${level === 'basic' ? 'on' : ''}"><b>💊 ${esc(L('Doses & alerts only', 'ഡോസുകളും അലേർട്ടുകളും'))}</b><small>${esc(L('Today, the last 7 days, refills and red flags', 'ഇന്ന്, 7 ദിവസം, റീഫിൽ, അപകട സൂചനകൾ'))}</small></button>
            </div>
            <button type="button" class="fs-btn primary" id="fsMake"${busy ? ' disabled' : ''}>🔑 ${esc(busy === 'invite' ? L('Making a code…', 'കോഡ് ഉണ്ടാക്കുന്നു…') : L('Make a new code', 'പുതിയ കോഡ് ഉണ്ടാക്കുക'))}</button>
            ${fresh ? (() => {
                const link = (window.NX_PUBLIC_BASE || location.origin + location.pathname.replace(/[^/]*$/, '')) + 'caregiver.html?code=' + fresh.code;
                const msg = L(`${fresh.label ? fresh.label + ', ' : ''}I'm sharing how my medicines are going on Neutrix Health. Open ${link} (sign in) and use this code: ${F.fmtCode(fresh.code)}. Use it within 24 hours; after that you'll keep seeing my updates until one of us turns it off.`,
                    `Neutrix Health-ൽ എന്റെ മരുന്നുകൾ പങ്കിടുന്നു. ${link} തുറന്ന് (സൈൻ ഇൻ ചെയ്ത്) ഈ കോഡ് ഉപയോഗിക്കുക: ${F.fmtCode(fresh.code)}. ഒരിക്കൽ മാത്രം, 24 മണിക്കൂർ.`);
                return `<div class="fs-code"><div class="c">${esc(F.fmtCode(fresh.code))}</div>
                    <p>${esc(L(`For ${fresh.label || 'one person'} · ${lvlName(fresh.level)} · use it once, before ${new Date(fresh.exp).toLocaleString(localeFor(), { weekday: 'short', hour: 'numeric', minute: '2-digit' })}`, `${fresh.label || 'ഒരാൾക്ക്'} · ${lvlName(fresh.level)} · ഒരിക്കൽ മാത്രം`))}</p>
                    <div class="fs-btns"><button type="button" class="fs-btn" id="fsCopy" data-msg="${esc(msg)}">📋 ${esc(L('Copy message', 'സന്ദേശം പകർത്തുക'))}</button>
                    <a class="fs-btn" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">🟢 ${esc(L('Send on WhatsApp', 'WhatsApp-ൽ അയയ്ക്കുക'))}</a></div></div>`;
            })() : ''}</div>`;

        if (!sh) {
            $('famOwner').innerHTML = `<div class="card-header"><div><h2>👨‍👩‍👧 ${esc(L('Share with family', 'കുടുംബവുമായി പങ്കിടുക'))}</h2>
                <p class="subtitle">${esc(L(`Let a son, daughter or carer follow how “${issue}” is going. You choose who, and what they see.`, `“${issue}” എങ്ങനെ പോകുന്നുവെന്ന് മകനോ മകളോ പരിചാരകനോ കാണട്ടെ. ആര്, എന്ത് എന്ന് നിങ്ങൾ തീരുമാനിക്കും.`))}</p></div></div>
                ${preview}${errorBox}${invForm}`;
        } else {
            const people = list === null ? `<p class="loading-line">${esc(L('Loading…', 'ലോഡ് ചെയ്യുന്നു…'))}</p>`
                : !list.length ? `<p class="hint">${esc(L('Nobody can see yet. Make a code below and send it to them.', 'ഇതുവരെ ആരും കാണുന്നില്ല. താഴെ കോഡ് ഉണ്ടാക്കി അയയ്ക്കുക.'))}</p>`
                : list.map(v => {
                    const nm = nameOf(v);
                    const nudgeAt = when(v.nudge && v.nudge.at);
                    return `<div class="fs-person"><div class="fs-av">${esc(nm.trim().charAt(0).toUpperCase() || '?')}</div>
                        <div class="fs-info"><b>${esc(nm)}</b>${v.email && v.email !== nm ? `<p>${esc(v.email)}</p>` : ''}
                            <p>${esc(L(`Joined ${ago(when(v.addedAt))} · last looked ${ago(when(v.lastSeen))}`, `ചേർന്നത് ${ago(when(v.addedAt))} · അവസാനം നോക്കിയത് ${ago(when(v.lastSeen))}`))}</p>
                            ${nudgeAt && v.nudge.text ? `<div class="fs-nudge">💌 “${esc(v.nudge.text)}” <span class="nxh-muted">· ${esc(ago(nudgeAt))}</span></div>` : ''}
                            <div class="fs-btns" style="margin-top:10px">
                                <button type="button" class="fs-btn${v.level !== 'basic' ? ' on' : ''}" data-uid="${esc(v.uid)}" data-setlvl="full">🗂️ ${esc(L('Everything', 'എല്ലാം'))}</button>
                                <button type="button" class="fs-btn${v.level === 'basic' ? ' on' : ''}" data-uid="${esc(v.uid)}" data-setlvl="basic">💊 ${esc(L('Doses & alerts only', 'ഡോസുകൾ മാത്രം'))}</button>
                                <button type="button" class="fs-btn red" data-uid="${esc(v.uid)}" data-name="${esc(nm)}" data-stop="1"${busy ? ' disabled' : ''}>⛔ ${esc(L(`Stop sharing with ${nm.split(' ')[0]}`, `${nm.split(' ')[0]}-മായി നിർത്തുക`))}</button>
                            </div></div></div>`;
                }).join('');
            const invites = (sh.invites || []).filter(x => x.exp > Date.now() - 6 * 3600000);
            const pending = invites.length ? `<div class="fs-sec"><h3>🔑 ${esc(L('Codes you made', 'നിങ്ങൾ ഉണ്ടാക്കിയ കോഡുകൾ'))}</h3>${invites.map(x => {
                const st = statuses[x.code];
                const state = st && st.used ? L('✅ Used', '✅ ഉപയോഗിച്ചു') : x.exp < Date.now() ? L('⌛ Expired', '⌛ കാലഹരണപ്പെട്ടു') : L('⏳ Waiting to be used', '⏳ ഉപയോഗിക്കാൻ കാത്തിരിക്കുന്നു');
                return `<div class="fs-inv"><span><code>${esc(F.fmtCode(x.code))}</code> ${x.label ? `· ${esc(x.label)} ` : ''}<span class="fs-lvl">${esc(lvlName(x.level))}</span> <span class="nxh-muted">· ${esc(state)}</span></span>
                    ${!(st && st.used) && x.exp > Date.now() ? `<button type="button" class="fs-btn red" data-cancel="${esc(x.code)}">${esc(L('Cancel code', 'കോഡ് റദ്ദാക്കുക'))}</button>` : ''}</div>`;
            }).join('')}</div>` : '';
            $('famOwner').innerHTML = `<div class="card-header"><div><h2>👨‍👩‍👧 ${esc(L('Family Sharing', 'കുടുംബ പങ്കിടൽ'))}</h2>
                <p class="subtitle">${esc(L(`For “${issue}”, since ${new Date(sh.since).toLocaleDateString(localeFor(), { day: 'numeric', month: 'short', year: 'numeric' })}.`, `“${issue}”, ${new Date(sh.since).toLocaleDateString(localeFor())} മുതൽ.`))}</p></div></div>
                ${upgradeBox}
                <div class="fs-on"><span class="fs-dot"></span><b>${esc(list && list.length ? L(`Sharing with ${list.map(nameOf).join(', ')}`, `${list.map(nameOf).join(', ')} എന്നിവരുമായി പങ്കിടുന്നു`) : L('Sharing is on', 'പങ്കിടൽ ഓണാണ്'))}</b><span class="nxh-muted">${esc(L('· updates live as you tick doses', '· ഡോസ് ടിക്ക് ചെയ്യുമ്പോൾ പുതുക്കും'))}</span></div>
                ${errorBox}
                <div class="fs-sec"><h3>👀 ${esc(L('Who can see', 'ആർക്കൊക്കെ കാണാം'))}${list && list.length ? `<small>${list.length}</small>` : ''}</h3>${people}</div>
                ${invForm}${pending}
                <div class="fs-sec">${preview}</div>
                <div class="fs-sec"><button type="button" class="fs-btn red" id="fsStopAll"${busy ? ' disabled' : ''}>⛔ ${esc(L('Stop sharing with everyone', 'എല്ലാവരുമായും പങ്കിടൽ നിർത്തുക'))}</button>
                    <p class="hint" style="margin-top:6px">${esc(L('Everything shared is deleted and every code stops working.', 'പങ്കിട്ടതെല്ലാം ഇല്ലാതാക്കും, എല്ലാ കോഡുകളും പ്രവർത്തിക്കില്ല.'))}</p></div>`;
            listen();
        }
        const o = $('famOwner');
        const lab = o.querySelector('#fsLabel'); if (lab) lab.addEventListener('input', () => { label = lab.value; });
        o.querySelectorAll('[data-lvl]').forEach(b => b.addEventListener('click', () => { level = b.dataset.lvl; render(); }));
        const mk = o.querySelector('#fsMake');
        if (mk) mk.addEventListener('click', () => act('invite', async () => {
            const r = await F.invite({ level, label: label.trim() });
            fresh = { ...r, label: label.trim() }; statuses[r.code] = { used: false };
            label = '';
            listen();
        }));
        const cp = o.querySelector('#fsCopy');
        if (cp) cp.addEventListener('click', async () => { try { await navigator.clipboard.writeText(cp.dataset.msg); cp.textContent = '✅ ' + L('Copied', 'പകർത്തി'); } catch (e) { cp.textContent = cp.dataset.msg; } });
        o.querySelectorAll('[data-setlvl]').forEach(b => b.addEventListener('click', () => act('level', () => F.setLevel(b.dataset.uid, b.dataset.setlvl))));
        o.querySelectorAll('[data-stop]').forEach(b => b.addEventListener('click', async () => {
            if (!await ask({ danger: true, icon: '⛔', title: L(`Stop sharing with ${b.dataset.name}?`, `${b.dataset.name}-മായി പങ്കിടൽ നിർത്തണോ?`), text: L('They lose access straight away. To share with them again, make a new code.', 'അവർക്ക് ഉടൻ കാണാൻ കഴിയില്ല. വീണ്ടും പങ്കിടാൻ പുതിയ കോഡ് ഉണ്ടാക്കുക.'), ok: L('Stop sharing', 'നിർത്തുക') })) return;
            act('stop1', () => F.removeViewer(b.dataset.uid));
        }));
        o.querySelectorAll('[data-cancel]').forEach(b => b.addEventListener('click', () => act('cancel', async () => { await F.cancelInvite(b.dataset.cancel); if (fresh && fresh.code === b.dataset.cancel) fresh = null; })));
        const sa = o.querySelector('#fsStopAll');
        if (sa) sa.addEventListener('click', async () => {
            const who = (list || []).map(v => nameOf(v)).filter(Boolean);
            if (!await ask({ danger: true, icon: '⛔', title: L('Stop sharing with everyone?', 'എല്ലാവരുമായും പങ്കിടൽ നിർത്തണോ?'),
                text: (who.length ? L(`${who.join(', ')} will lose access straight away. `, `${who.join(', ')} എന്നിവർക്ക് ഇനി കാണാനാകില്ല. `) : '') + L('Everything shared is deleted and every code stops working.', 'പങ്കിട്ടതെല്ലാം ഇല്ലാതാക്കും, എല്ലാ കോഡുകളും പ്രവർത്തിക്കില്ല.'), ok: L('Stop sharing', 'നിർത്തുക') })) return;
            act('stopall', async () => { if (unsub) { unsub(); unsub = null; } listening = false; await F.stop(); list = null; fresh = null; });
        });
        const up = o.querySelector('#fsUpOk'); if (up) up.addEventListener('click', () => { try { localStorage.removeItem('nxShareUpgraded'); } catch (e) {} render(); });

        $('famWatch').innerHTML = `<div class="card-header"><div><h2>🤝 ${esc(L('Look after someone', 'മറ്റൊരാളെ നോക്കുക'))}</h2>
            <p class="subtitle">${esc(L('If a family member gave you a code, see how their medicines are going.', 'ഒരു കുടുംബാംഗം കോഡ് തന്നെങ്കിൽ, അവരുടെ മരുന്നുകൾ കാണുക.'))}</p></div></div>
            <a class="fs-btn primary" href="caregiver.html">🤝 ${esc(L('Open “Looking after”', '“Looking after” തുറക്കുക'))}</a>`;
    }
    // the old one-code sharing is switched to the new one first
    F.upgradeOld().catch(() => {}).finally(() => { render(); checkInvites(); if (F.share()) F.update(); });
    render();
    setInterval(render, 60000);
    document.addEventListener('neutrix:langchange', render);
})();
