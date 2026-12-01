// =====================================================
// careflow.js: "My Recovery Path" (#16 care plan as a flowchart)
// The discharge advice in the report becomes ordered steps (Week 1 rest -> Week 2 stitches out -> Week 4 physio)
// with "when to get help" branches. Made by the AI from the report's own words (/api/care-flow); every step keeps
// the report line it came from, shown under "What your report says". Saved per issue and language, and made again
// only when the reports change.
// =====================================================
(function () {
    const T = {
        English: {
            title: '🧭 My Recovery Path', sub: 'Your doctor’s advice from the report, as steps in order. Tap a step to see where your report says it.',
            loading: 'Reading your report… (about 20 seconds)', failed: 'Could not make your recovery path. Check the internet and try again.', retry: 'Try again',
            none: 'Your report has no discharge or follow-up advice to show as steps. Follow what your doctor told you.',
            noReport: 'Upload your discharge summary first, then your recovery path appears here.', upload: 'Upload report',
            start: 'Discharge', step: 'Step', when: 'When', noWhen: 'Timing not given in the report', says: 'What your report says',
            help: 'If this happens', urgent: 'Emergency', call: 'Call 108', remake: 'Make it again',
            howTitle: 'HOW TO READ IT', how: ['Start at the top and go down, one step at a time.', 'The red and amber boxes say what to do if something goes wrong.', 'Every step comes from your own report. If something is unclear, ask your doctor.'],
            notice: 'Made by AI from your report. It does not add new advice. Always follow your doctor.'
        },
        Malayalam: {
            title: '🧭 എന്റെ രോഗമുക്തി വഴി', sub: 'റിപ്പോർട്ടിലെ ഡോക്ടറുടെ നിർദ്ദേശങ്ങൾ, ക്രമത്തിലുള്ള ഘട്ടങ്ങളായി. റിപ്പോർട്ടിൽ എവിടെയാണെന്ന് കാണാൻ ഘട്ടം അമർത്തുക.',
            loading: 'റിപ്പോർട്ട് വായിക്കുന്നു… (ഏകദേശം 20 സെക്കൻഡ്)', failed: 'വഴി ഉണ്ടാക്കാനായില്ല. ഇന്റർനെറ്റ് പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക.', retry: 'വീണ്ടും ശ്രമിക്കുക',
            none: 'ഘട്ടങ്ങളായി കാണിക്കാൻ റിപ്പോർട്ടിൽ ഡിസ്ചാർജ് / ഫോളോ-അപ്പ് നിർദ്ദേശങ്ങളില്ല. ഡോക്ടർ പറഞ്ഞത് അനുസരിക്കുക.',
            noReport: 'ആദ്യം ഡിസ്ചാർജ് സമ്മറി അപ്‌ലോഡ് ചെയ്യുക, പിന്നെ ഇവിടെ വഴി കാണാം.', upload: 'റിപ്പോർട്ട് അപ്‌ലോഡ് ചെയ്യുക',
            start: 'ഡിസ്ചാർജ്', step: 'ഘട്ടം', when: 'എപ്പോൾ', noWhen: 'റിപ്പോർട്ടിൽ സമയം പറഞ്ഞിട്ടില്ല', says: 'റിപ്പോർട്ടിൽ പറയുന്നത്',
            help: 'ഇങ്ങനെ സംഭവിച്ചാൽ', urgent: 'അടിയന്തരം', call: '108 വിളിക്കുക', remake: 'വീണ്ടും ഉണ്ടാക്കുക',
            howTitle: 'എങ്ങനെ വായിക്കാം', how: ['മുകളിൽ നിന്ന് താഴേക്ക്, ഓരോ ഘട്ടമായി പോകുക.', 'ചുവപ്പ്, മഞ്ഞ ബോക്സുകൾ എന്തെങ്കിലും തെറ്റിയാൽ ചെയ്യേണ്ടത് പറയുന്നു.', 'ഓരോ ഘട്ടവും നിങ്ങളുടെ റിപ്പോർട്ടിൽ നിന്നാണ്. സംശയമുണ്ടെങ്കിൽ ഡോക്ടറോട് ചോദിക്കുക.'],
            notice: 'റിപ്പോർട്ടിൽ നിന്ന് AI ഉണ്ടാക്കിയത്. പുതിയ നിർദ്ദേശങ്ങൾ ചേർക്കുന്നില്ല. എപ്പോഴും ഡോക്ടറെ അനുസരിക്കുക.'
        }
    };
    const lang = () => neutrixLang === 'Malayalam' ? 'Malayalam' : 'English';
    const t = () => T[lang()];
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const body = document.getElementById('cfBody');
    let busy = false, failed = false;

    const css = document.createElement('style');
    css.textContent = `
        .cf-flow { position: relative; margin: 8px 0 0; padding: 0; list-style: none; }
        .cf-node { position: relative; margin: 0 0 0 26px; padding: 0 0 26px 28px; border-left: 3px solid color-mix(in srgb, var(--accent, #0c9b80) 45%, transparent); }
        .cf-node:last-child { border-left-color: transparent; padding-bottom: 4px; }
        .cf-dot { position: absolute; left: -17px; top: 0; width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center;
            background: var(--accent, #0c9b80); color: #fff; font-weight: 800; font-size: 14px; box-shadow: 0 0 0 5px var(--card-bg, var(--bg-card, #fff)); }
        .cf-node.cf-start .cf-dot { background: #64748b; }
        .cf-card { border: 1px solid var(--border-color, #e5e3df); border-radius: 18px; padding: 14px 16px; background: var(--card-bg, var(--bg-card, #fff)); }
        .cf-when { display: inline-block; font-size: 12px; font-weight: 800; letter-spacing: 1px; text-transform: uppercase; color: var(--accent, #0c9b80); margin-bottom: 4px; }
        .cf-when.none { color: var(--text-muted, #8a8780); text-transform: none; letter-spacing: 0; font-weight: 600; }
        .cf-card h3 { margin: 2px 0 6px; font-size: 18px; }
        .cf-card ul { margin: 0; padding-left: 18px; line-height: 1.6; }
        .cf-card details { margin-top: 8px; }
        .cf-card summary { cursor: pointer; font-weight: 700; font-size: 13px; color: var(--accent, #0c9b80); min-height: 32px; display: flex; align-items: center; }
        .cf-card blockquote { margin: 6px 0 0; padding: 8px 12px; border-left: 3px solid var(--accent, #0c9b80); background: color-mix(in srgb, var(--accent, #0c9b80) 8%, transparent); border-radius: 8px; font-size: 14px; }
        .cf-arrow { position: absolute; left: -11px; bottom: 2px; font-size: 16px; color: color-mix(in srgb, var(--accent, #0c9b80) 70%, transparent); }
        .cf-branches { margin-top: 22px; }
        .cf-branches h3 { font-size: 17px; margin: 0 0 10px; }
        .cf-if { display: flex; gap: 10px; align-items: stretch; margin-bottom: 10px; }
        .cf-if .cf-sign, .cf-if .cf-act { flex: 1; border-radius: 14px; padding: 12px 14px; border: 1.5px solid #f59e0b; background: rgba(245, 158, 11, .08); }
        .cf-if.urgent .cf-sign, .cf-if.urgent .cf-act { border-color: #ef4444; background: rgba(239, 68, 68, .08); }
        .cf-if .cf-then { align-self: center; font-weight: 900; font-size: 20px; color: var(--text-muted, #8a8780); }
        .cf-if .cf-act b { display: block; }
        .cf-if .cf-tag { display: inline-block; font-size: 11px; font-weight: 800; color: #ef4444; text-transform: uppercase; letter-spacing: 1px; }
        .cf-if a.cf-call { display: inline-flex; margin-top: 6px; min-height: 40px; align-items: center; padding: 0 14px; border-radius: 20px; background: #dc2626; color: #fff; font-weight: 800; text-decoration: none; }
        .cf-if small { display: block; opacity: .75; margin-top: 4px; font-size: 12.5px; }
        @media (max-width: 560px) { .cf-if { flex-direction: column; } .cf-if .cf-then { transform: rotate(90deg); align-self: flex-start; margin-left: 14px; } }
    `;
    document.head.appendChild(css);

    function texts() {
        const l = t();
        document.getElementById('cfTitle').textContent = l.title;
        document.getElementById('cfSub').textContent = l.sub;
        document.getElementById('cfHowTitle').textContent = l.howTitle;
        document.getElementById('cfHow').innerHTML = l.how.map(x => `<li>${esc(x)}</li>`).join('');
        document.getElementById('cfNotice').textContent = l.notice;
        document.title = 'Neutrix | ' + l.title.replace(/^\S+\s/, '');
    }

    function draw(d) {
        const l = t();
        const steps = (d && d.steps) || [], warns = (d && d.warnings) || [];
        if (!steps.length && !warns.length) { body.innerHTML = `<p class="hint">${esc(l.none)}</p>`; return; }
        let h = `<ol class="cf-flow"><li class="cf-node cf-start"><span class="cf-dot">🏥</span><div class="cf-card"><h3>${esc(l.start)}</h3></div><span class="cf-arrow">▼</span></li>`;
        steps.forEach((s, i) => {
            h += `<li class="cf-node"><span class="cf-dot">${i + 1}</span><div class="cf-card">
                <span class="cf-when${s.when ? '' : ' none'}">${esc(s.when || l.noWhen)}</span>
                <h3>${esc(s.title)}</h3>
                ${s.do && s.do.length ? `<ul>${s.do.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
                ${s.from ? `<details><summary>🔎 ${esc(l.says)}</summary><blockquote>“${esc(s.from)}”</blockquote></details>` : ''}
            </div>${i < steps.length - 1 ? '<span class="cf-arrow">▼</span>' : ''}</li>`;
        });
        h += '</ol>';
        if (warns.length) {
            h += `<div class="cf-branches"><h3>⚠️ ${esc(l.help)}</h3>`;
            warns.forEach(w => {
                h += `<div class="cf-if${w.urgent ? ' urgent' : ''}"><div class="cf-sign">${w.urgent ? `<span class="cf-tag">${esc(l.urgent)}</span>` : ''}<b>${esc(w.sign)}</b></div>
                    <div class="cf-then" aria-hidden="true">→</div>
                    <div class="cf-act"><b>${esc(w.action)}</b>${w.urgent ? `<a class="cf-call" href="tel:108">📞 ${esc(l.call)}</a>` : ''}${w.from ? `<small>“${esc(w.from)}”</small>` : ''}</div></div>`;
            });
            h += '</div>';
        }
        h += `<p style="margin-top:16px"><button type="button" class="btn-secondary" id="cfRemake">${esc(l.remake)}</button></p>`;
        body.innerHTML = h;
        document.getElementById('cfRemake').onclick = () => load(true);
    }

    async function load(force) {
        const l = t();
        const rec = storeGet('neutrixReport');
        if (!rec) { body.innerHTML = `<p class="hint">${esc(l.noReport)}</p><a class="btn-primary" href="summary.html">${esc(l.upload)}</a>`; return; }
        const version = reportVersion(rec);
        const saved = storeGet('neutrixCareFlow') || {};
        const mine = saved[lang()];
        if (!force && mine && mine.version === version) { draw(mine.data); return; }
        if (busy) return;
        busy = true; failed = false;
        body.innerHTML = `<p class="loading-line">${esc(l.loading)}</p>`;
        try {
            const res = await fetch(`${API_BASE}/api/care-flow`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ report: fullReportText(rec), language: lang() }) });
            if (!res.ok) throw new Error('care flow ' + res.status);
            const d = await res.json();
            if (!d || !Array.isArray(d.steps)) throw new Error('bad answer');
            const all = storeGet('neutrixCareFlow') || {};
            all[lang()] = { version, data: d, at: new Date().toISOString() };
            storeSet('neutrixCareFlow', all);
            draw(d);
        } catch (e) {
            console.warn('[careflow]', e);
            if (mine && mine.data) draw(mine.data);            // an older path is better than none
            else { failed = true; body.innerHTML = `<p class="hint">${esc(l.failed)}</p><button type="button" class="btn-secondary" id="cfRetry">${esc(l.retry)}</button>`; document.getElementById('cfRetry').onclick = () => load(true); }
        } finally { busy = false; }
    }

    texts();
    load(false);
    document.addEventListener('neutrix:langchange', () => { texts(); load(false); });
})();
