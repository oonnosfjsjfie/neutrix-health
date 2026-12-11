// Looking after: what family members shared with me (codes kept on this device)
(function () {
    const F = window.NxFamily;
    const ml = () => window.neutrixLang === 'Malayalam';
    const L = (en, m) => (ml() && m ? m : en);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const $ = id => document.getElementById(id);
    const SLOT_END = { morning: 12, afternoon: 16, evening: 21, night: 24, unclear: 24 };
    const SLOT_NAME = { morning: ['Morning', 'രാവിലെ'], afternoon: ['Afternoon', 'ഉച്ച'], evening: ['Evening', 'വൈകുന്നേരം'], night: ['Night', 'രാത്രി'], unclear: ['Time to check', 'സമയം ഉറപ്പില്ല'] };
    let data = {}, msg = '', live = false;
    const subs = {};                 // code -> stop listening
    const seen = {};                 // code -> Set of things already shown (no popup twice for the same thing)

    // ---------- what is new and needs a popup ----------
    function overdueOf(d) {
        if (!d || d.day !== dayKey(new Date())) return [];
        const h = new Date().getHours();
        return (d.pending || []).filter(p => h >= SLOT_END[p.s]);
    }
    // Distress button: a live map link while it is on (stops by itself after 4 hours)
    function distressOf(d) { return d && d.distress && d.distress.id && (!d.distress.at || Date.now() - d.distress.at < 4 * 3600000) ? d.distress : null; }
    function events(code, d) {
        if (!d || d.error) return [];
        const who = d.name || entryOf(code).name || L('Your family member', 'കുടുംബാംഗം');
        const out = [];
        overdueOf(d).forEach(p => out.push({ id: `o|${d.day}|${p.m}|${p.s}`, level: 'amber',
            text: L(`${who} hasn't ticked ${p.m} (${L(...(SLOT_NAME[p.s] || SLOT_NAME.unclear)).toLowerCase()}) and the time has passed.`, `${who} ${p.m} ടിക്ക് ചെയ്തിട്ടില്ല, സമയം കഴിഞ്ഞു.`) }));
        (d.alerts || []).forEach(a => out.push({ id: `a|${a}`, level: 'red', text: `${who}: ${a}` }));
        if (distressOf(d)) out.push({ id: `dz|${d.distress.id}`, level: 'red', text: L(`🆘 ${who} pressed the Distress button. Open the live map now.`, `🆘 ${who} ഡിസ്ട്രസ് ബട്ടൺ അമർത്തി. ലൈവ് മാപ്പ് തുറക്കുക.`) });
        return out;
    }
    let audio = null;
    function unlockSound() { try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume(); } catch (e) {} }
    addEventListener('pointerdown', unlockSound, { once: true });
    function beep(urgent) {
        try {
            if (!audio) return;
            const t = audio.currentTime;
            [0, urgent ? 0.22 : null].filter(x => x != null).forEach(off => {
                const o = audio.createOscillator(), g = audio.createGain();
                o.frequency.value = urgent ? 880 : 660; o.connect(g); g.connect(audio.destination);
                g.gain.setValueAtTime(0.0001, t + off); g.gain.exponentialRampToValueAtTime(0.25, t + off + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + off + 0.18);
                o.start(t + off); o.stop(t + off + 0.2);
            });
        } catch (e) {}
    }
    // Distress only: a loud siren (the same sound the phone notification uses), three times
    let sirenOn = null;
    function siren() {
        try {
            if (sirenOn) return;
            const a = new Audio('assets/distress.wav'); let n = 0;
            a.onended = () => { if (++n < 3) a.play().catch(() => {}); else sirenOn = null; };
            sirenOn = a; a.play().catch(() => { sirenOn = null; beep(true); });
        } catch (e) { beep(true); }
    }
    function popup(code, ev) {
        let stack = document.getElementById('cgPops');
        if (!stack) { stack = document.createElement('div'); stack.id = 'cgPops'; stack.className = 'cg-pops'; stack.setAttribute('aria-live', 'assertive'); document.body.appendChild(stack); }
        const el = document.createElement('div');
        el.className = 'cg-pop ' + ev.level;
        el.setAttribute('role', 'alert');
        el.innerHTML = `<div class="cg-pop-ic" aria-hidden="true">${ev.level === 'red' ? '⚠️' : '⏰'}</div><div class="cg-pop-txt"><b>${esc(ev.level === 'red' ? L('Needs attention', 'ശ്രദ്ധിക്കേണ്ടത്') : L('Dose missed', 'ഡോസ് വിട്ടുപോയി'))}</b><p></p>
            <div class="cg-pop-btns"><button type="button" class="btn-primary cg-pop-view">${esc(L('View', 'കാണുക'))}</button><button type="button" class="btn-secondary cg-pop-x">${esc(L('Dismiss', 'അടയ്ക്കുക'))}</button></div></div>`;
        el.querySelector('p').textContent = ev.text;
        el.querySelector('.cg-pop-x').onclick = () => el.remove();
        el.querySelector('.cg-pop-view').onclick = () => { el.remove(); const c = document.getElementById('cg-' + code); if (c) { c.scrollIntoView({ behavior: 'smooth', block: 'center' }); c.classList.add('flash'); setTimeout(() => c.classList.remove('flash'), 1800); } };
        stack.prepend(el);
        while (stack.children.length > 4) stack.lastChild.remove();
        const dzId = String(ev.id).startsWith('dz|') ? String(ev.id).slice(3) : '';
        if (dzId && window.NxNotify) NxNotify.add({ id: `family|${code}|${ev.id}`, icon: '🆘', level: 'red', alarm: true, title: L('Distress: needs help now', 'ഡിസ്ട്രസ്: ഉടനെ സഹായം വേണം'), text: ev.text, href: 'distress.html?id=' + dzId, issue: '', silent: true, noPhone: (() => { try { return localStorage.getItem('nxPushOn') === '1'; } catch (e) { return false; } })() });
        else if (window.NxNotify) NxNotify.add({ id: `family|${code}|${ev.id}`, icon: '👨‍👩‍👧', level: ev.level, title: ev.level === 'red' ? L('Family: needs attention', 'കുടുംബം: ശ്രദ്ധിക്കുക') : L('Family: dose missed', 'കുടുംബം: ഡോസ് വിട്ടുപോയി'), text: ev.text, href: 'caregiver.html', issue: '', silent: true, noPhone: (() => { try { return localStorage.getItem('nxPushOn') === '1'; } catch (e) { return false; } })() });
        if (String(ev.id).startsWith('dz|')) { if (window.NxDistress && NxDistress.alarm) NxDistress.alarm(data[code] && data[code].name || entryOf(code).name, dzId, 'fam|' + dzId); else siren(); } else beep(ev.level === 'red');
        if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
            try { const n = new Notification(ev.level === 'red' ? L('Neutrix: needs attention', 'Neutrix: ശ്രദ്ധിക്കുക') : L('Neutrix: dose missed', 'Neutrix: ഡോസ് വിട്ടുപോയി'), { body: ev.text, tag: code + ev.id, icon: 'assets/neutrix-icon.png' }); n.onclick = () => { window.focus(); n.close(); }; } catch (e) {}
        }
        if (navigator.vibrate) try { navigator.vibrate(ev.level === 'red' ? [200, 100, 200] : 150); } catch (e) {}
    }
    // first look at someone: no popups for what was already there; after that, popup for anything new
    function check(code, quiet) {
        const s = seen[code] || (seen[code] = new Set());
        events(code, data[code]).forEach(ev => { if (!s.has(ev.id)) { s.add(ev.id); if (!quiet) popup(code, ev); } });
    }
    function how() {
        $('famHowTitle').textContent = L('Looking after someone', 'ഒരാളെ നോക്കുന്നു');
        $('famHow').innerHTML = [
            L('Type the code they gave you. You only see what they chose to share.', 'അവർ നൽകിയ കോഡ് ടൈപ്പ് ചെയ്യുക. അവർ പങ്കിട്ടത് മാത്രം കാണാം.'),
            L('Red means a dose is past its time and not ticked yet. A gentle phone call can help.', 'ചുവപ്പ്: സമയം കഴിഞ്ഞിട്ടും ടിക്ക് ചെയ്യാത്ത ഡോസ്. ഒരു ഫോൺ വിളി സഹായിക്കും.'),
            L('It updates live, within seconds of them ticking a dose or logging a reading. If a dose is missed or something needs attention, a popup appears here.', 'അവർ ഡോസ് ടിക്ക് ചെയ്യുമ്പോഴോ റീഡിംഗ് രേഖപ്പെടുത്തുമ്പോഴോ നിമിഷങ്ങൾക്കുള്ളിൽ ലൈവായി പുതുക്കും. ഡോസ് വിട്ടുപോയാലോ ശ്രദ്ധിക്കേണ്ടത് ഉണ്ടായാലോ ഇവിടെ പോപ്പപ്പ് വരും.'),
            L('Popups only reach you while this page is open (a background tab is fine). Turn on browser alerts to be told even when you are on another tab.', 'ഈ പേജ് തുറന്നിരിക്കുമ്പോൾ മാത്രമേ പോപ്പപ്പ് വരൂ (പിന്നിലുള്ള ടാബ് മതി). മറ്റൊരു ടാബിലായിരിക്കുമ്പോഴും അറിയാൻ ബ്രൗസർ അലേർട്ടുകൾ ഓണാക്കുക.')
        ].map(x => `<li>${esc(x)}</li>`).join('');
    }
    const entryOf = code => F.watching().find(x => x.id === code) || { id: code };
    function card(code, d) {
        const e = entryOf(code);
        const who0 = e.name || L('Family member', 'കുടുംബാംഗം');
        if (e.legacy) return `<div class="fam-card"><b>${esc(F.fmtCode(code))}</b><p class="nxh-muted">${esc(L('Sharing became safer: each person now gets their own one-time code. Ask them for a new code (Family Sharing → Make a new code) and type it above.', 'പങ്കിടൽ കൂടുതൽ സുരക്ഷിതമായി. അവരോട് പുതിയ കോഡ് ചോദിച്ച് മുകളിൽ ടൈപ്പ് ചെയ്യുക.'))}</p><div class="fs-row"><button type="button" class="cg-more-btn fam-rm" data-code="${esc(code)}">🗑 ${esc(L('Remove', 'നീക്കുക'))}</button></div></div>`;
        if (d === undefined) return `<div class="fam-card"><b>${esc(who0)}</b><p class="loading-line">${esc(L('Loading…', 'ലോഡ് ചെയ്യുന്നു…'))}</p></div>`;
        const rm = `<button type="button" class="cg-more-btn fam-rm" data-code="${esc(code)}">🚪 ${esc(L('Stop looking after', 'നോക്കുന്നത് നിർത്തുക'))}</button>`;
        if (d === null || (d.error && d.denied)) return `<div class="fam-card"><b>${esc(who0)}</b><p class="nxh-muted">${esc(L(`${who0} stopped sharing with you, or turned sharing off. If they want you to see again, they can send you a new code.`, `${who0} നിങ്ങളുമായുള്ള പങ്കിടൽ നിർത്തി. വീണ്ടും കാണാൻ അവർ പുതിയ കോഡ് അയയ്ക്കണം.`))}</p><div class="fs-row">${rm}</div></div>`;
        if (d.error) return `<div class="fam-card"><b>${esc(who0)}</b><p class="nxh-muted">${esc(d.error)}</p><div class="fs-row">${rm}</div></div>`;
        const updated = d.updatedAt && d.updatedAt.toDate ? d.updatedAt.toDate() : null;
        const today = dayKey(new Date()), isToday = d.day === today, h = new Date().getHours();
        const overdue = isToday ? (d.pending || []).filter(p => h >= SLOT_END[p.s]) : [];
        const later = isToday ? (d.pending || []).filter(p => h < SLOT_END[p.s]) : [];
        const stale = !updated || Date.now() - updated.getTime() > 24 * 3600000;
        const max = Math.max(1, ...(d.week || []).map(x => x.due));
        return `<div class="fam-card${overdue.length || (d.alerts || []).length || distressOf(d) ? ' warn' : ''}" data-code="${esc(code)}">
            <div class="fam-card-head"><div><b>${esc(d.name || L('Family member', 'കുടുംബാംഗം'))}</b> <span class="nxh-muted">${esc(d.issue || '')}</span></div>
                <span class="nxh-muted">${esc(updated ? L('Updated ', 'പുതുക്കിയത് ') + updated.toLocaleString(localeFor(), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '')}</span></div>
            ${stale ? `<p class="nxc-issue">${esc(L('Not updated for over a day. They may not have opened the app, or their phone is offline.', 'ഒരു ദിവസത്തിലേറെയായി പുതുക്കിയിട്ടില്ല.'))}</p>` : ''}
            ${distressOf(d) ? `<a class="cg-distress" href="distress.html?id=${encodeURIComponent(d.distress.id)}"><span class="cg-dz-dot" aria-hidden="true"></span><span><b>🆘 ${esc(L(`${d.name || 'They'} pressed the Distress button`, `${d.name || 'അവർ'} ഡിസ്ട്രസ് ബട്ടൺ അമർത്തി`))}</b><small>${esc(L('Tap to see where they are now (live map)', 'ഇപ്പോൾ എവിടെയാണെന്ന് കാണാൻ തൊടുക (ലൈവ് മാപ്പ്)'))}</small></span><span aria-hidden="true">›</span></a>` : ''}
            ${(d.alerts || []).length ? `<div class="nxc-urgent"><b>⚠️ ${esc(L('Needs attention', 'ശ്രദ്ധിക്കേണ്ടത്'))}</b>${d.alerts.map(a => `<p>${esc(a)}</p>`).join('')}</div>` : ''}
            <div class="cg-brief-row"><button type="button" class="btn-primary cg-brief" data-code="${esc(code)}">▶ ${esc(L("Play today's briefing", 'ഇന്നത്തെ വിവരം കേൾക്കുക'))}</button><button type="button" class="btn-secondary cg-brief-share" data-code="${esc(code)}">💬 ${esc(L('Share', 'ഷെയർ'))}</button></div>
            ${healBlock(d)}
            ${(d.shop || []).length ? `<details class="cg-shop"><summary>🛒 ${esc(L(`Shopping list (${d.shop.length})`, `ഷോപ്പിങ് ലിസ്റ്റ് (${d.shop.length})`))}</summary><ul>${d.shop.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
                <button type="button" class="btn-secondary cg-shop-share" data-code="${esc(code)}" style="width:auto;margin:0">💬 ${esc(L('Share list', 'ലിസ്റ്റ് ഷെയർ'))}</button></details>` : ''}
            ${isToday ? `<p class="fam-today"><b>${esc(L(`Today: ${d.taken} of ${d.due} doses taken`, `ഇന്ന്: ${d.due}-ൽ ${d.taken} ഡോസ്`))}</b></p>
                ${overdue.length ? `<div class="nxc-issue high"><b>${esc(L('Not ticked yet (time has passed)', 'ടിക്ക് ചെയ്തിട്ടില്ല (സമയം കഴിഞ്ഞു)'))}</b><ul>${overdue.map(p => `<li>${esc(p.m)} · ${esc(L(...SLOT_NAME[p.s] || SLOT_NAME.unclear))}</li>`).join('')}</ul></div>` : ''}
                ${later.length ? `<p class="nxh-muted">${esc(L('Later today', 'ഇന്ന് പിന്നീട്'))}: ${esc(later.map(p => p.m).join(', '))}</p>` : ''}
                ${!overdue.length && d.due && d.taken === d.due ? `<div class="nxc-ok">✅ ${esc(L('All of today’s doses are ticked.', 'ഇന്നത്തെ എല്ലാ ഡോസുകളും ടിക്ക് ചെയ്തു.'))}</div>` : ''}`
                : `<p class="nxh-muted">${esc(L('No update today yet.', 'ഇന്ന് ഇതുവരെ അപ്ഡേറ്റ് ഇല്ല.'))}${d.day && d.due ? esc(L(` Last update (${new Date(d.day + 'T00:00:00').toLocaleDateString(localeFor(), { weekday: 'short', day: 'numeric', month: 'short' })}): ${d.taken} of ${d.due} doses taken.`, ` അവസാന വിവരം: ${d.due}-ൽ ${d.taken} ഡോസ്.`)) : ''}</p>`}
            ${(d.week || []).length ? `<div class="nxc-week">${d.week.map(x => `<div class="nxc-day"><div class="nxc-bar"><span style="height:${Math.round(x.due / max * 100)}%"><i style="height:${x.due ? Math.round(x.taken / x.due * 100) : 0}%"></i></span></div><div class="nxc-dl">${esc(new Date(x.d + 'T00:00:00').toLocaleDateString(localeFor(), { weekday: 'short' }))}</div><div class="nxc-dn">${x.taken}/${x.due}</div></div>`).join('')}</div>` : ''}
            ${d.pct >= 0 ? `<p>${esc(L(`Last days: ${d.pct}% of doses taken.`, `കഴിഞ്ഞ ദിവസങ്ങൾ: ${d.pct}% ഡോസ്.`))}</p>` : ''}
            ${(d.low || []).length ? `<p class="nxc-issue">🔁 ${esc(L('Running low', 'തീരാറായി'))}: ${esc(d.low.join(', '))}</p>` : ''}
            ${e.level === 'basic' ? `<p class="nxh-muted">💊 ${esc(L('They share doses and alerts with you.', 'ഡോസുകളും അലേർട്ടുകളും പങ്കിടുന്നു.'))}</p>` : moreButtons(code)}
            <div class="fs-row"><button type="button" class="cg-more-btn cg-nudge" data-code="${esc(code)}">💌 ${esc(L('Send a reminder', 'ഓർമ്മപ്പെടുത്തൽ അയയ്ക്കുക'))}</button><button type="button" class="cg-more-btn cg-tasks-btn" data-code="${esc(code)}" aria-expanded="${tasksOpen[code] ? 'true' : 'false'}">📝 ${esc(L('Family tasks', 'കുടുംബ ജോലികൾ'))}</button>${rm}</div>
            ${nudged[code] ? `<p class="nxh-muted">✅ ${esc(nudged[code])}</p>` : ''}
            <div class="cg-tasks" data-code="${esc(code)}"${tasksOpen[code] ? '' : ' hidden'}></div></div>`;
    }
    // ---------- More they shared: reports, progress report, exercise history, 3D view, messages to the doctor ----------
    const moreData = {}, lastMore = {};
    async function getMore(code, force) {
        if (!force && moreData[code] !== undefined) return;
        moreData[code] = moreData[code] || null;
        try { moreData[code] = await F.readMore(code); } catch (e) { console.warn('[caregiver] more', e); }
        render();
    }
    function moreButtons(code) {
        const m = moreData[code];
        if (m === undefined) { setTimeout(() => getMore(code), 0); return ''; }
        if (!m) return '';
        const b = (view, icon, label, n) => `<button type="button" class="cg-more-btn" data-code="${esc(code)}" data-view="${view}"><span>${icon}</span>${esc(label)}${n ? `<small>${n}</small>` : ''}</button>`;
        const list = [
            (m.reports || []).length ? b('reports', '📄', L('Reports', 'റിപ്പോർട്ടുകൾ'), m.reports.length) : '',
            m.progress ? b('progress', '📊', L('Progress report', 'പുരോഗതി റിപ്പോർട്ട്')) : '',
            (m.exercise || []).length ? b('exercise', '🏃', L('Exercise history', 'വ്യായാമ ചരിത്രം'), m.exercise.length) : '',
            m.body && (m.body.areas || []).length ? b('body', '🫀', L('3D view', '3D വ്യൂ')) : '',
            (m.doctor || []).length ? b('doctor', '✉️', L('Messages to the doctor', 'ഡോക്ടർക്കുള്ള സന്ദേശങ്ങൾ'), m.doctor.length) : ''
        ].filter(Boolean);
        return list.length ? `<div class="cg-more">${list.join('')}</div>` : '';
    }
    const when = s => { const d = new Date(s); return isNaN(d) ? '' : d.toLocaleString(localeFor(), { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }); };
    const mdHtml = t => window.renderMarkdown ? renderMarkdown(String(t || '')) : `<p>${esc(t).replace(/\n/g, '<br>')}</p>`;
    function openView(code, view) {
        const m = moreData[code] || {}, d = data[code] || {};
        const who = d.name || L('Family member', 'കുടുംബാംഗം');
        if (view === 'body') {
            try { sessionStorage.setItem('nxSharedBody', JSON.stringify({ code, name: who, sex: m.sex || 'neutral', data: m.body })); } catch (e) {}
            location.href = 'body3d.html?shared=' + encodeURIComponent(code);
            return;
        }
        let title = '', html = '';
        if (view === 'reports') {
            title = L('Reports', 'റിപ്പോർട്ടുകൾ');
            html = m.reports.slice().reverse().map((r, i) => `<details class="cg-item"${i === 0 ? ' open' : ''}><summary><b>${esc(r.kind === 'first' ? L('First report', 'ആദ്യ റിപ്പോർട്ട്') : L('Added report', 'ചേർത്ത റിപ്പോർട്ട്'))}</b> <span class="nxh-muted">${esc(when(r.at))}</span>${r.files ? `<small>${esc(r.files)}</small>` : ''}</summary><div class="cg-md">${mdHtml(r.text)}</div></details>`).join('');
        } else if (view === 'progress') {
            title = L('Progress report', 'പുരോഗതി റിപ്പോർട്ട്');
            html = `<p class="nxh-muted">${esc(L('Made ', 'തയ്യാറാക്കിയത് ') + when(m.progress.at))}</p><div class="cg-md">${mdHtml(m.progress.text)}</div>`;
        } else if (view === 'exercise') {
            title = L('Exercise history', 'വ്യായാമ ചരിത്രം');
            html = `<table class="cg-table"><thead><tr><th>${esc(L('Day', 'ദിവസം'))}</th><th>${esc(L('Exercises done', 'ചെയ്ത വ്യായാമങ്ങൾ'))}</th></tr></thead><tbody>${m.exercise.slice().reverse().map(x => `<tr><td>${esc(new Date(x.d + 'T00:00:00').toLocaleDateString(localeFor(), { weekday: 'short', day: 'numeric', month: 'short' }))}</td><td>${x.items.map(i => `${esc(i.n)} · ${i.s}×${i.r ? ` (${i.r} ${esc(L('reps', 'തവണ'))})` : ''}`).join('<br>')}</td></tr>`).join('')}</tbody></table>`;
        } else if (view === 'doctor') {
            title = L('Messages sent to the doctor', 'ഡോക്ടർക്ക് അയച്ച സന്ദേശങ്ങൾ');
            html = m.doctor.slice().reverse().map((x, i) => `<details class="cg-item"${i === 0 ? ' open' : ''}><summary><b>${esc(x.subject || L('Message', 'സന്ദേശം'))}</b> <span class="nxh-muted">${esc(when(x.at))}</span></summary><div class="cg-md" style="white-space:pre-wrap">${esc(x.text)}</div></details>`).join('');
        }
        document.getElementById('cgModal')?.remove();
        const w = document.createElement('div');
        w.id = 'cgModal';
        w.className = 'modal-backdrop';
        w.innerHTML = `<div class="modal-card cg-modal" role="dialog" aria-modal="true"><div class="cg-modal-head"><div><h2>${esc(title)}</h2><p class="nxh-muted">${esc(who)}${d.issue ? ' · ' + esc(d.issue) : ''}</p></div><button type="button" class="btn-secondary cg-close" style="width:auto;margin:0">${esc(L('Close', 'അടയ്ക്കുക'))}</button></div><div class="cg-modal-body">${html}</div></div>`;
        document.body.appendChild(w);
        const close = () => w.remove();
        w.addEventListener('click', e => { if (e.target === w) close(); });
        w.querySelector('.cg-close').addEventListener('click', close);
    }
    if (!document.getElementById('cgMoreStyle')) {
        const st = document.createElement('style');
        st.id = 'cgMoreStyle';
        st.textContent = `.cg-more{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 6px}
            .cg-more-btn{display:inline-flex;align-items:center;gap:7px;padding:9px 14px;border-radius:999px;border:1px solid var(--border-color);background:var(--card-bg);color:var(--text-primary);font:700 13.5px/1 inherit;cursor:pointer}
            .cg-more-btn:hover{border-color:var(--text-primary)}.cg-more-btn small{font-size:11px;padding:2px 7px;border-radius:10px;background:var(--pill-bg,rgba(127,127,127,.15));color:var(--text-muted)}
            #cgModal{position:fixed;inset:0;z-index:6000;background:rgba(2,8,10,.6);display:grid;place-items:center;padding:12px}
            #cgModal .cg-modal{background:var(--card-bg);color:var(--text-primary);border:1px solid var(--border-color);border-radius:20px;padding:20px 20px 16px;box-shadow:0 24px 60px rgba(0,0,0,.45);box-sizing:border-box}
            .cg-modal{max-width:760px;width:min(760px,calc(100vw - 24px));max-height:86vh;display:flex;flex-direction:column}
            .cg-modal-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;margin-bottom:10px}.cg-modal-head h2{margin:0}
            .cg-modal-body{overflow-y:auto;padding-right:4px}
            .cg-item{border:1px solid var(--border-color);border-radius:14px;padding:10px 14px;margin:0 0 10px}.cg-item summary{cursor:pointer;display:flex;flex-wrap:wrap;gap:6px;align-items:baseline}
            .cg-item summary small{flex-basis:100%;color:var(--text-muted)}.cg-md{margin-top:10px;line-height:1.55;font-size:14.5px}
            .fs-row{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 4px}.cg-more-btn{text-decoration:none}
            .cg-table{width:100%;border-collapse:collapse;font-size:14px}.cg-table th,.cg-table td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--border-color);vertical-align:top}`;
        document.head.appendChild(st);
    }

    function render() {
        const old = $('cgView').querySelector('.fam-add input');
        const typed = old && old.value ? { v: old.value, focus: document.activeElement === old } : null;
        how();
        const codes = F.watching().map(x => x.id);
        $('cgView').innerHTML = `<div class="card-header"><div><h2>🤝 ${esc(L('People I look after', 'ഞാൻ നോക്കുന്നവർ'))}</h2>
            <p class="subtitle">${esc(L('Type the code a family member shared with you.', 'കുടുംബാംഗം പങ്കിട്ട കോഡ് ടൈപ്പ് ചെയ്യുക.'))}</p></div>
            <div class="cg-tools"><span class="cg-live${live ? ' on' : ''}" title="${esc(L('Updates by itself', 'സ്വയം പുതുക്കുന്നു'))}">${esc(live ? L('Live', 'ലൈവ്') : L('Connecting…', 'ബന്ധിപ്പിക്കുന്നു…'))}</span>
            ${'Notification' in window && Notification.permission !== 'granted' && Notification.permission !== 'denied' ? `<button type="button" class="btn-secondary cg-notify" style="width:auto;margin:0">🔔 ${esc(L('Turn on browser alerts', 'ബ്രൗസർ അലേർട്ടുകൾ ഓണാക്കുക'))}</button>` : ''}
            <button type="button" class="btn-secondary fam-refresh" style="width:auto;margin:0">${esc(L('Refresh', 'പുതുക്കുക'))}</button></div></div>
            <form class="fam-add"><input class="modern-input" name="code" maxlength="12" autocomplete="off" placeholder="ABCDE-23456" aria-label="${esc(L('Code', 'കോഡ്'))}"><button class="btn-primary" type="submit" style="width:auto;margin:0"${adding ? ' disabled' : ''}>${esc(adding ? L('Checking…', 'പരിശോധിക്കുന്നു…') : L('Add', 'ചേർക്കുക'))}</button></form>
            <p class="hint">${esc(L('Each code must be used within 24 hours, and only once. After you use it, you keep seeing their updates until they or you turn it off.', 'ഓരോ കോഡും ഒരിക്കൽ, 24 മണിക്കൂർ മാത്രം.'))}</p>
            ${msg ? `<p class="nxc-issue">${esc(msg)}</p>` : ''}
            <div class="fam-cards">${codes.length ? codes.map(c => card(c, data[c])).join('') : `<p class="hint">${esc(L('Nobody yet.', 'ഇതുവരെ ആരുമില്ല.'))}</p>`}</div>`;
        $('cgView').querySelector('.fam-add').addEventListener('submit', e => {
            e.preventDefault();
            addCode(e.target.code.value);
        });
        $('cgView').querySelector('.fam-refresh').addEventListener('click', () => { Object.keys(subs).forEach(c => { subs[c](); delete subs[c]; }); Object.keys(moreData).forEach(c => delete moreData[c]); load(); });
        if (typed) { const inp = $('cgView').querySelector('.fam-add input'); inp.value = typed.v; if (typed.focus) { inp.focus(); inp.setSelectionRange(typed.v.length, typed.v.length); } }
        const nb = $('cgView').querySelector('.cg-notify');
        if (nb) nb.addEventListener('click', async () => { try { await Notification.requestPermission(); } catch (e) {} unlockSound(); render(); });
        $('cgView').querySelectorAll('.fam-rm').forEach(b => b.addEventListener('click', async () => {
            const c = b.dataset.code, en = entryOf(c);
            if (!en.legacy && !await (window.NxDialog ? NxDialog.confirm({ danger: true, icon: '👋', title: L(`Stop looking after ${en.name || 'them'}?`, 'നോക്കുന്നത് നിർത്തണോ?'), text: L('You will need a new code from them to see again.', 'വീണ്ടും കാണാൻ അവരിൽ നിന്ന് പുതിയ കോഡ് വേണം.'), ok: L('Stop', 'നിർത്തുക') }) : confirm(L(`Stop looking after ${en.name || 'them'}?`, 'നോക്കുന്നത് നിർത്തണോ?')))) return;
            if (subs[c]) { subs[c](); delete subs[c]; }
            delete data[c];
            if (en.legacy) F.setWatching(F.watching().filter(x => x.id !== c)); else await F.leave(c);
            render();
        }));
        $('cgView').querySelectorAll('.cg-nudge').forEach(b => b.addEventListener('click', () => nudgeBox(b.dataset.code)));
        // optional family task list (nx-tasks.js), opened per person
        $('cgView').querySelectorAll('.cg-tasks-btn').forEach(b => b.addEventListener('click', () => {
            const code = b.dataset.code, box = $('cgView').querySelector(`.cg-tasks[data-code="${CSS.escape(code)}"]`);
            tasksOpen[code] = !tasksOpen[code];
            b.setAttribute('aria-expanded', String(!!tasksOpen[code]));
            if (!box) return;
            box.hidden = !tasksOpen[code];
            if (tasksOpen[code] && window.NxTasks) NxTasks.mount(box, code, entryOf(code).name || '');
        }));
        $('cgView').querySelectorAll('.cg-tasks:not([hidden])').forEach(box => { if (window.NxTasks && !box.childElementCount) NxTasks.mount(box, box.dataset.code, entryOf(box.dataset.code).name || ''); });
        $('cgView').querySelectorAll('.fam-card[data-code]').forEach(c => { c.id = 'cg-' + c.dataset.code; });
        $('cgView').querySelectorAll('.cg-more-btn[data-view]').forEach(b => b.addEventListener('click', () => openView(b.dataset.code, b.dataset.view)));
        $('cgView').querySelectorAll('.cg-brief').forEach(b => b.addEventListener('click', () => playBrief(b)));
        $('cgView').querySelectorAll('.cg-brief-share').forEach(b => b.addEventListener('click', () => shareBrief(b.dataset.code)));
        $('cgView').querySelectorAll('.cg-shop-share').forEach(b => b.addEventListener('click', () => { const d = data[b.dataset.code]; if (!d) return; window.open('https://wa.me/?text=' + encodeURIComponent('🛒 ' + L(`Shopping list for ${d.name || ''}`, `${d.name || ''}-ന് ഷോപ്പിങ് ലിസ്റ്റ്`) + '\n' + (d.shop || []).map(x => '• ' + x).join('\n')), '_blank'); }));
    }
    // ---------- Healing Score (the patient's daily check-in) ----------
    function healBlock(d) {
        if (!d || d.heal == null || d.heal < 0 && !(d.healWeek || []).some(x => x >= 0)) return '';
        const b = s => s >= 75 ? ['good', L('Healing well', 'നന്നായി ഭേദമാകുന്നു')] : s >= 50 ? ['ok', L('Getting there', 'മെച്ചപ്പെടുന്നു')] : s >= 30 ? ['low', L('A hard day', 'ബുദ്ധിമുട്ടുള്ള ദിവസം')] : ['bad', L('Not a good day', 'നല്ല ദിവസമല്ല')];
        const t = d.heal >= 0 ? b(d.heal) : null;
        return `<div class="cg-heal"><div><b>💗 ${esc(L('Healing Score', 'ഹീലിങ് സ്കോർ'))}</b><small>${esc(t ? t[1] + (d.healPain >= 0 ? L(` · pain ${d.healPain}/10`, ` · വേദന ${d.healPain}/10`) : '') : L('No check-in today yet', 'ഇന്ന് ചെക്ക്-ഇൻ ചെയ്തിട്ടില്ല'))}</small></div>
            <div class="cg-heal-bars" aria-hidden="true">${(d.healWeek || []).map(x => `<i class="${x < 0 ? 'none' : b(x)[0]}" style="height:${x < 0 ? 8 : Math.max(10, x)}%"></i>`).join('')}</div>
            <span class="cg-heal-n ${t ? t[0] : ''}">${d.heal >= 0 ? d.heal : '–'}</span></div>`;
    }
    // ---------- Today's briefing: everything in 30 seconds, read aloud (for whoever takes over care) ----------
    function briefText(code) {
        const d = data[code];
        if (!d || d.error) return '';
        const who = d.name || entryOf(code).name || L('your family member', 'കുടുംബാംഗം');
        const today = dayKey(new Date()), isToday = d.day === today, h = new Date().getHours();
        const out = [L(`Here is today's update for ${who}.`, `${who}-ന്റെ ഇന്നത്തെ വിവരം.`)];
        if (distressOf(d)) out.push(L(`Important: ${who} pressed the Distress button. Open the live map now.`, `പ്രധാനം: ${who} ഡിസ്ട്രസ് ബട്ടൺ അമർത്തി. ലൈവ് മാപ്പ് ഇപ്പോൾ തുറക്കുക.`));
        if (isToday && d.due) {
            out.push(L(`${d.taken} of ${d.due} medicines taken so far.`, `${d.due}-ൽ ${d.taken} മരുന്നുകൾ കഴിച്ചു.`));
            const over = (d.pending || []).filter(p => h >= SLOT_END[p.s]), later = (d.pending || []).filter(p => h < SLOT_END[p.s]);
            if (over.length) out.push(L(`Not taken yet, and the time has passed: ${over.map(p => p.m).join(', ')}.`, `സമയം കഴിഞ്ഞിട്ടും കഴിച്ചിട്ടില്ല: ${over.map(p => p.m).join(', ')}.`));
            if (later.length) { const p = later[0]; out.push(L(`Next: ${p.m}, ${(SLOT_NAME[p.s] || SLOT_NAME.unclear)[0].toLowerCase()}.`, `അടുത്തത്: ${p.m}, ${(SLOT_NAME[p.s] || SLOT_NAME.unclear)[1]}.`)); }
            if (!over.length && !later.length) out.push(L('All medicines for today are done.', 'ഇന്നത്തെ എല്ലാ മരുന്നുകളും കഴിഞ്ഞു.'));
        } else if (!isToday) out.push(L('Their phone has not sent today\'s medicines yet.', 'ഇന്നത്തെ മരുന്ന് വിവരം ഇതുവരെ വന്നിട്ടില്ല.'));
        if (d.heal >= 0) out.push(L(`Healing score today: ${d.heal} out of 100${d.healPain >= 0 ? `, pain ${d.healPain} out of 10` : ''}.`, `ഇന്നത്തെ ഹീലിങ് സ്കോർ ${d.heal}/100${d.healPain >= 0 ? `, വേദന ${d.healPain}/10` : ''}.`));
        const al = (d.alerts || []);
        if (al.length) out.push(L(`Needs attention: ${al.join('. ')}.`, `ശ്രദ്ധിക്കേണ്ടത്: ${al.join('. ')}.`));
        if ((d.low || []).length) out.push(L(`Running low: ${d.low.join(', ')}.`, `തീരാറായത്: ${d.low.join(', ')}.`));
        if (d.pct >= 0) out.push(L(`This week they took ${d.pct} percent of their medicines.`, `ഈ ആഴ്ച ${d.pct}% മരുന്നുകൾ കഴിച്ചു.`));
        return out.join(' ');
    }
    let briefing = null;
    async function playBrief(b) {
        const A = window.NxAssistant;
        if (briefing === b.dataset.code) { try { A && A.stopSpeak && A.stopSpeak(); speechSynthesis && speechSynthesis.cancel(); } catch (e) {} briefing = null; b.textContent = '▶ ' + L("Play today's briefing", 'ഇന്നത്തെ വിവരം കേൾക്കുക'); return; }
        const text = briefText(b.dataset.code); if (!text) return;
        briefing = b.dataset.code; b.textContent = '■ ' + L('Stop', 'നിർത്തുക');
        const code = window.NxLang ? NxLang.speech() : window.neutrixLang === 'Malayalam' ? 'ml-IN' : 'en-IN';
        try {
            if (A && A.speak) await A.speak(text, code);
            else if ('speechSynthesis' in window) await new Promise(r => { const u = new SpeechSynthesisUtterance(text); u.lang = code; u.onend = u.onerror = r; speechSynthesis.speak(u); });
        } catch (e) {}
        if (briefing === b.dataset.code) { briefing = null; b.textContent = '▶ ' + L("Play today's briefing", 'ഇന്നത്തെ വിവരം കേൾക്കുക'); }
    }
    function shareBrief(code) {
        const text = briefText(code); if (!text) return;
        const msg = '📋 ' + text + '\n— Neutrix';
        if (navigator.share && /Android|iPhone|iPad/i.test(navigator.userAgent) && !window.NX_EMBED) { navigator.share({ text: msg }).catch(() => {}); return; }
        window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank');
    }
    const errText = e => /permission|insufficient/i.test(String(e && (e.code || e.message))) ? L('Not shared with you any more.', 'ഇനി പങ്കിടുന്നില്ല.') : L('Could not load. Check the internet.', 'ലോഡ് ചെയ്യാനായില്ല. ഇന്റർനെറ്റ് നോക്കുക.');
    const errOf = e => ({ error: errText(e), denied: /permission|insufficient/i.test(String(e && (e.code || e.message))) });
    let adding = false;
    const nudged = {};
    const tasksOpen = {};
    try { if (location.hash === '#tasks') F.watching().forEach(x => { tasksOpen[x.id] = true; }); } catch (e) {}
    async function addCode(raw) {
        const code = F.cleanCode(raw);
        if (code.length !== 10) { msg = L('A code has 10 letters and numbers.', 'കോഡിൽ 10 അക്ഷരങ്ങളും അക്കങ്ങളുമുണ്ട്.'); render(); return; }
        adding = true; msg = ''; render();
        try {
            const en = await F.redeem(code);
            msg = L(`Added. You can now see how ${en.name || 'they'} ${en.name ? 'is' : 'are'} doing.`, 'ചേർത്തു.');
            const inp = $('cgView').querySelector('.fam-add input'); if (inp) inp.value = '';
        } catch (e) {
            const m = String(e && (e.message || e.code) || e);
            msg = m === 'nocode' ? L('That code does not exist. Check it with them.', 'ആ കോഡ് നിലവിലില്ല.')
                : m === 'used' ? L('That code was already used by someone else. Ask them to make a new code for you.', 'ആ കോഡ് മറ്റൊരാൾ ഉപയോഗിച്ചു. പുതിയ കോഡ് ചോദിക്കുക.')
                : m === 'expired' ? L('That code has expired (codes work for 24 hours). Ask them for a new one.', 'കോഡ് കാലഹരണപ്പെട്ടു. പുതിയത് ചോദിക്കുക.')
                : m === 'own' ? L('That is your own code: give it to the family member who should look after you.', 'ഇത് നിങ്ങളുടെ സ്വന്തം കോഡാണ്.')
                : /not-signed-in/.test(m) ? L('Please sign in first.', 'ആദ്യം സൈൻ ഇൻ ചെയ്യുക.')
                : /permission|insufficient/i.test(m) ? L('That code cannot be used (expired, used or cancelled). Ask them for a new one.', 'ആ കോഡ് ഉപയോഗിക്കാനാകില്ല. പുതിയത് ചോദിക്കുക.')
                : L('Could not add. Check the internet and try again.', 'ചേർക്കാനായില്ല.');
        }
        adding = false;
        load();
    }
    function nudgeBox(code) {
        const en = entryOf(code), who = en.name || L('them', 'അവർ');
        const opts = [L('Please take your medicines 💊', 'മരുന്ന് കഴിക്കാൻ മറക്കരുത് 💊'), L('How are you feeling? Call me 📞', 'എങ്ങനെയുണ്ട്? എന്നെ വിളിക്കൂ 📞'), L('Please log your BP / sugar today 🩺', 'ഇന്ന് BP / ഷുഗർ രേഖപ്പെടുത്തൂ 🩺'), L("Don't forget your check-up 📅", 'ചെക്കപ്പ് മറക്കരുത് 📅'), L('Thinking of you ❤️', 'നിങ്ങളെ ഓർക്കുന്നു ❤️')];
        document.getElementById('cgModal')?.remove();
        const w = document.createElement('div');
        w.id = 'cgModal';
        w.innerHTML = `<div class="cg-modal" role="dialog" aria-modal="true" style="max-width:460px"><div class="cg-modal-head"><div><h2>💌 ${esc(L(`Send ${who} a reminder`, `${who}-ക്ക് ഓർമ്മപ്പെടുത്തൽ`))}</h2><p class="nxh-muted">${esc(L('It shows up in their notifications.', 'അത് അവരുടെ നോട്ടിഫിക്കേഷനിൽ വരും.'))}</p></div></div>
            <div class="cg-modal-body"><div class="fs-row" style="flex-direction:column;align-items:stretch">${opts.map(o => `<button type="button" class="cg-more-btn cg-pick" style="justify-content:flex-start">${esc(o)}</button>`).join('')}</div>
            <input class="modern-input cg-own" maxlength="140" placeholder="${esc(L('Or write your own…', 'അല്ലെങ്കിൽ സ്വന്തമായി എഴുതുക…'))}" style="margin-top:10px">
            <div class="fs-row" style="margin-top:12px;justify-content:flex-end"><button type="button" class="cg-more-btn cg-x">${esc(L('Cancel', 'റദ്ദാക്കുക'))}</button><button type="button" class="cg-more-btn cg-send" style="background:var(--mx-saffron,#f59e0b);color:#2a1800;border-color:transparent">${esc(L('Send', 'അയയ്ക്കുക'))}</button></div></div></div>`;
        document.body.appendChild(w);
        const close = () => w.remove();
        w.addEventListener('click', e => { if (e.target === w) close(); });
        w.querySelector('.cg-x').onclick = close;
        const send = async text => {
            if (!text.trim()) return;
            try { await F.nudge(code, text.trim()); nudged[code] = L(`Reminder sent to ${who}.`, 'ഓർമ്മപ്പെടുത്തൽ അയച്ചു.'); }
            catch (e) { nudged[code] = errText(e); }
            close(); render();
        };
        w.querySelectorAll('.cg-pick').forEach(b => b.onclick = () => send(b.textContent));
        w.querySelector('.cg-send').onclick = () => send(w.querySelector('.cg-own').value);
    }
    async function load() {
        const codes = F.watching().filter(x => !x.legacy).map(x => x.id);
        Object.keys(subs).forEach(c => { if (!codes.includes(c)) { subs[c](); delete subs[c]; } });
        codes.forEach(c => { if (!(c in data)) data[c] = undefined; });
        render();
        await Promise.all(codes.map(async c => {
            if (subs[c]) return;
            try {
                let first = true;
                subs[c] = await F.watch(c, d => {
                    data[c] = d; live = true;
                    F.seen(c);
                    if (Date.now() - (lastMore[c] || 0) > 120000) { lastMore[c] = Date.now(); getMore(c, true); }
                    check(c, first && !seen[c]); first = false;
                    render();
                }, e => { console.warn('[caregiver] live', e); data[c] = errOf(e); delete subs[c]; render(); });
            } catch (e) {
                console.warn('[caregiver]', e);
                try { data[c] = await F.read(c); check(c, !seen[c]); } catch (e2) { data[c] = errOf(e2); }
                render();
            }
        }));
    }
    // doses turn overdue as the clock moves, even when nothing new arrives
    setInterval(() => { Object.keys(data).forEach(c => check(c, false)); render(); }, 60000);
    addEventListener('online', load);
    const fromUrl = F.cleanCode(new URLSearchParams(location.search).get('code') || '');
    render();
    if (fromUrl.length === 10) setTimeout(() => addCode(fromUrl), 1200); else load();
    document.addEventListener('neutrix:langchange', render);
})();
