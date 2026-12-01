// =====================================================
// nx-extras.js: small features used on several pages
//  - Easy reading mode (#15): dyslexia-friendly font (OpenDyslexic, free licence, bundled), wider spacing,
//    larger text and bigger buttons on every page. Saved per device (nxReadable).
//  - Profile completeness (#14): "Profile 70% complete" ring + the one next thing to add.
//  - WhatsApp summary card (#10): the report as one clean picture for the family group.
// Load on every page (it only adds things where the page has a place for them).
// =====================================================
(function () {
    const rawGet = k => { try { return Storage.prototype.getItem.call(localStorage, k); } catch (e) { return null; } };
    const ml = () => (window.neutrixLang || rawGet('neutrixLang')) === 'Malayalam';
    const L = (en, m) => ml() ? m : en;
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const get = k => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } };

    // ---------------- Easy reading mode ----------------
    const css = document.createElement('style');
    css.textContent = `
        @font-face { font-family: 'OpenDyslexic'; src: url('assets/fonts/opendyslexic/OpenDyslexic-Regular.woff2') format('woff2'); font-weight: 400; font-display: swap; }
        @font-face { font-family: 'OpenDyslexic'; src: url('assets/fonts/opendyslexic/OpenDyslexic-Bold.woff2') format('woff2'); font-weight: 700; font-display: swap; }
        html.nx-readable { font-size: 118% !important; }
        html.nx-readable body, html.nx-readable body :is(p, li, span, a, b, strong, em, small, label, h1, h2, h3, h4, h5, h6, td, th, div, button, input, textarea, select, summary, figcaption) {
            font-family: 'OpenDyslexic', 'Inter', system-ui, sans-serif !important; letter-spacing: .035em; word-spacing: .14em; }
        html.nx-readable body :is(p, li, label, td, .hint, .subtitle, .output-text, .markdown-body) { line-height: 1.75 !important; font-size: max(1em, 17px); }
        html.nx-readable body :is(button, .btn-primary, .btn-secondary, .btn-success, .ctrl-btn, a.btn-primary, a.btn-secondary) { min-height: 52px; font-size: max(1em, 16.5px) !important; padding-left: 20px; padding-right: 20px; }
        html.nx-readable body :is(input, select, textarea) { min-height: 52px; font-size: max(1em, 17px) !important; }
        html.nx-readable body :is(svg, svg *, canvas, .nxc text) { font-family: system-ui, sans-serif !important; letter-spacing: 0; word-spacing: 0; }
        .nx-readable-btn { display: inline-flex; align-items: center; gap: 8px; }
        .nx-ring { display: flex; align-items: center; gap: 16px; padding: 16px; border-radius: 20px; border: 1px solid var(--border-color, #e5e3df); background: var(--card-bg, var(--bg-card, #fff)); margin: 0 0 18px; color: inherit; text-decoration: none; }
        .nx-ring svg { flex: none; width: 76px; height: 76px; }
        .nx-ring .r-txt b { display: block; font-size: 17px; }
        .nx-ring .r-txt span { display: block; color: var(--text-muted, #8a8780); font-size: 14px; margin-top: 2px; }
        .nx-ring .r-txt a, .nx-ring .r-next { color: var(--accent, #0c9b80); font-weight: 700; }
        .nx-card-btn { margin-top: 12px; }
    `;
    (document.head || document.documentElement).appendChild(css);
    const readableOn = () => rawGet('nxReadable') === '1';
    function applyReadable() { document.documentElement.classList.toggle('nx-readable', readableOn()); }
    function setReadable(on) {
        try { Storage.prototype.setItem.call(localStorage, 'nxReadable', on ? '1' : '0'); } catch (e) {}
        applyReadable();
        document.querySelectorAll('[data-nx-readable]').forEach(paintToggle);
    }
    function paintToggle(b) {
        b.textContent = `🔤 ${L('Easy reading', 'എളുപ്പത്തിൽ വായിക്കാൻ')}: ${readableOn() ? L('On', 'ഓൺ') : L('Off', 'ഓഫ്')}`;
        b.setAttribute('aria-pressed', readableOn());
    }
    applyReadable();
    // a toggle button on the website's top bar (the app has it in More)
    function addWebToggle() {
        if (document.documentElement.classList.contains('nx-app') || document.querySelector('[data-nx-readable]')) return;
        const slot = document.querySelector('.system-controls, .nav-controls, .header-controls');
        if (!slot) return;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ctrl-btn nx-readable-btn';
        b.dataset.nxReadable = '1';
        b.title = L('Dyslexia-friendly font, bigger text and buttons', 'ഡിസ്‌ലെക്സിയ-സൗഹൃദ ഫോണ്ട്, വലിയ അക്ഷരങ്ങൾ');
        paintToggle(b);
        b.addEventListener('click', () => setReadable(!readableOn()));
        slot.insertBefore(b, slot.firstChild);
    }

    // ---------------- Profile completeness ----------------
    function completeness() {
        const p = get('neutrix_hospital_profile') || {};
        const has = v => { const s = String(v ?? '').trim(); return !!s && !/^(not provided|none reported|select|unknown)$/i.test(s); };
        const who = window.NxPeople ? NxPeople.activeId() : 'me';
        const issues = (get('neutrixIssues') || []).filter(i => (i.person || 'me') === who);
        const anySchedule = issues.some(i => { try { return !!JSON.parse(rawGet('neutrixSchedule::' + i.id) || 'null'); } catch (e) { return false; } });
        const items = [
            ['name', has(p.patientName), L('Add your name', 'പേര് ചേർക്കുക'), 'profile.html'],
            ['dob', has(p.dob) || has(p.age), L('Add your date of birth', 'ജനന തീയതി ചേർക്കുക'), 'profile.html'],
            ['gender', has(p.gender), L('Add your gender', 'ലിംഗം ചേർക്കുക'), 'profile.html'],
            ['blood', has(p.bloodGroup), L('Add your blood group (it goes on your emergency card)', 'രക്ത ഗ്രൂപ്പ് ചേർക്കുക (എമർജൻസി കാർഡിൽ വരും)'), 'profile.html'],
            ['phone', has(p.patientPhone), L('Add your phone number', 'ഫോൺ നമ്പർ ചേർക്കുക'), 'profile.html'],
            ['allergies', has(p.allergies), L('Add your allergies, or write "None"', 'അലർജികൾ ചേർക്കുക, ഇല്ലെങ്കിൽ "None" എഴുതുക'), 'profile.html'],
            ['caregiver', has(p.caregiverName) && has(p.caregiverPhone), L('Add an emergency contact (name and phone)', 'അടിയന്തര ബന്ധം ചേർക്കുക (പേരും ഫോണും)'), 'profile.html'],
            ['doctor', has(localStorage.getItem('neutrixDoctorEmail')), L('Add your doctor’s email (in Ask Doctor)', 'ഡോക്ടറുടെ ഇമെയിൽ ചേർക്കുക (ഡോക്ടറോട് ചോദിക്കുക)'), 'briefing.html'],
            ['report', issues.length > 0, L('Add a medical issue and upload its report', 'ഒരു മെഡിക്കൽ പ്രശ്നം ചേർത്ത് റിപ്പോർട്ട് അപ്‌ലോഡ് ചെയ്യുക'), 'issues.html'],
            ['medicines', anySchedule, L('Make your medicine schedule from the report', 'റിപ്പോർട്ടിൽ നിന്ന് മരുന്ന് ഷെഡ്യൂൾ ഉണ്ടാക്കുക'), 'schedule.html'],
        ];
        const done = items.filter(x => x[1]).length;
        const next = items.find(x => !x[1]) || null;
        return { pct: Math.round(done / items.length * 100), done, total: items.length, next: next && { key: next[0], text: next[2], href: next[3] } };
    }
    function ringSvg(pct) {
        const r = 32, c = 2 * Math.PI * r, col = pct >= 100 ? 'var(--accent, #0c9b80)' : pct >= 60 ? '#f59e0b' : '#ef4444';
        return `<svg viewBox="0 0 76 76" role="img" aria-label="${pct}%"><circle cx="38" cy="38" r="${r}" fill="none" stroke="currentColor" stroke-opacity=".12" stroke-width="8"/>
            <circle cx="38" cy="38" r="${r}" fill="none" stroke="${col}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${(pct / 100 * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 38 38)"/>
            <text x="38" y="43" text-anchor="middle" font-size="16" font-weight="800" fill="currentColor">${pct}%</text></svg>`;
    }
    function ringHtml(compact) {
        const c = completeness();
        if (compact && c.pct >= 100) return '';
        return `<${c.next ? `a href="${c.next.href}"` : 'div'} class="nx-ring" data-nx-ring>${ringSvg(c.pct)}<div class="r-txt">
            <b>${esc(L(`Profile ${c.pct}% complete`, `പ്രൊഫൈൽ ${c.pct}% പൂർത്തിയായി`))}</b>
            <span>${c.next ? `${esc(L('Next:', 'അടുത്തത്:'))} <span class="r-next">${esc(c.next.text)}</span>` : esc(L('Everything is filled in. Your emergency card and doctor card are complete.', 'എല്ലാം പൂരിപ്പിച്ചു. എമർജൻസി കാർഡും ഡോക്ടർ കാർഡും പൂർണ്ണമാണ്.'))}</span></div></${c.next ? 'a' : 'div'}>`;
    }
    function paintRings() {
        document.querySelectorAll('[data-nx-ring-slot]').forEach(slot => { slot.innerHTML = ringHtml(slot.dataset.nxRingSlot === 'compact'); });
    }

    // ---------------- WhatsApp summary card ----------------
    function summaryParts() {
        const rec = get('neutrixReport');
        if (!rec) return null;
        const lang = ml() ? 'Malayalam' : 'English';
        const sums = rec.summaries || {};
        const md = String(sums[lang] || sums.English || Object.values(sums)[0] || '');
        // first section's first sentences = what happened (in the AI's careful, hedged words)
        const first = md.split(/\n##\s/)[0].replace(/^##\s.*\n/, '');
        const plain = first.replace(/[#*_>`|]/g, '').replace(/\[(.*?)\]\(.*?\)/g, '$1').replace(/\s+/g, ' ').trim();
        const sentences = plain.match(/[^.!?।]+[.!?।]+/g) || [plain];
        let what = '';
        for (const s of sentences) { if ((what + s).length > 260) break; what += s; }
        if (!what) what = plain.slice(0, 240) + '…';
        const sch = get('neutrixSchedule');
        let doses = [];
        try { if (sch && window.dosesForDay && window.dayKey) doses = dosesForDay(sch, dayKey(new Date())) || []; } catch (e) {}
        if (!doses.length && sch) doses = sch.doses || ((sch.versions || []).slice(-1)[0] || {}).doses || [];
        // one line per medicine, with all its times of day
        const seen = new Map();
        doses.forEach(d => {
            const k = String(d.medicine || '').toLowerCase().replace(/[^a-z0-9ഀ-ൿ]+/g, ' ').trim();
            if (!k) return;
            const g = seen.get(k) || { name: String(d.medicine).replace(/^(tab|cap|inj|syp|syr)\.?\s+/i, ''), strength: d.strength || '', slots: new Set() };
            g.slots.add(d.slot); seen.set(k, g);
        });
        const order = ['morning', 'afternoon', 'evening', 'night'];
        const meds = [...seen.values()].map(g => ({ name: g.name, strength: g.strength, slots: order.filter(o => g.slots.has(o)) }));
        const SL = { morning: L('Morning', 'രാവിലെ'), afternoon: L('Afternoon', 'ഉച്ച'), evening: L('Evening', 'വൈകുന്നേരം'), night: L('Night', 'രാത്രി') };
        const medLines = meds.slice(0, 7).map(m => `${m.name}${m.strength ? ' ' + m.strength : ''} · ${(m.slots || []).map(s => SL[s]).filter(Boolean).join(', ') || L('as needed', 'ആവശ്യത്തിന്')}`);
        // next visit: the first check-up date from today on
        let next = '';
        const ck = get('neutrixCheckups');
        const ckmd = ck && ck.content ? String(ck.content[lang] || ck.content.English || Object.values(ck.content)[0] || '') : '';
        const today = new Date(); today.setHours(0, 0, 0, 0);
        for (const line of ckmd.split('\n').filter(l => l.startsWith('###'))) {
            const m = line.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
            if (!m) continue;
            const d = new Date(+m[3], +m[2] - 1, +m[1]);
            if (d >= today) { next = line.replace(/^###\s*(📅\s*)?/, '').replace(/\*\*/g, '').trim(); break; }
        }
        const warn = window.NxCare && NxCare.warnings ? NxCare.warnings().flatMap(c => c.signs || []).slice(0, 3) : [];
        const p = get('neutrix_hospital_profile') || {};
        const issue = window.neutrixActiveIssue || {};
        return { name: String(p.patientName || '').split(' ')[0], issue: issue.title || '', icon: issue.icon || '🩺', what, medLines, more: Math.max(0, meds.length - 7), next, warn };
    }
    function wrapLines(ctx, text, max) {
        const words = String(text).split(/\s+/), lines = [];
        let line = '';
        for (const w of words) {
            const t = line ? line + ' ' + w : w;
            if (ctx.measureText(t).width > max && line) { lines.push(line); line = w; } else line = t;
        }
        if (line) lines.push(line);
        return lines;
    }
    async function makeCard() {
        const d = summaryParts();
        if (!d) return null;
        try { await document.fonts.ready; } catch (e) {}
        const W = 1080, P = 64, F = '"Noto Sans Malayalam", "Inter", system-ui, sans-serif';
        const c = document.createElement('canvas');
        const ctx = c.getContext('2d');
        // measure first, then draw at the right height
        const blocks = [];
        const add = (font, color, text, gap = 0, max = W - P * 2) => { ctx.font = font; wrapLines(ctx, text, max).forEach((l, i) => blocks.push({ font, color, l, gap: i === 0 ? gap : 0 })); };
        add(`800 54px ${F}`, '#ffffff', `${d.icon} ${d.issue || L('My report', 'എന്റെ റിപ്പോർട്ട്')}`, 0);
        if (d.name) add(`500 34px ${F}`, '#a7c8c4', L(`For ${d.name}`, `${d.name}-ന്`), 6);
        add(`800 30px ${F}`, '#4fe0c1', L('WHAT HAPPENED', 'എന്താണ് സംഭവിച്ചത്'), 40);
        add(`400 36px ${F}`, '#eaf6f4', d.what, 10);
        if (d.medLines.length) {
            add(`800 30px ${F}`, '#4fe0c1', L('MEDICINES', 'മരുന്നുകൾ'), 40);
            d.medLines.forEach(m => add(`500 34px ${F}`, '#eaf6f4', '💊 ' + m, 10));
            if (d.more) add(`500 30px ${F}`, '#a7c8c4', L(`+${d.more} more`, `+${d.more} കൂടി`), 6);
        }
        if (d.next) { add(`800 30px ${F}`, '#4fe0c1', L('NEXT VISIT', 'അടുത്ത സന്ദർശനം'), 40); add(`600 36px ${F}`, '#ffb547', '📅 ' + d.next, 10); }
        if (d.warn.length) { add(`800 30px ${F}`, '#ff8a8a', L('CALL 108 AT ONCE IF', 'ഉടൻ 108 വിളിക്കുക'), 40); d.warn.forEach(w => add(`500 32px ${F}`, '#ffd0d0', '⚠️ ' + w, 8)); }
        const lineH = b => parseInt(b.font.match(/(\d+)px/)[1], 10) * 1.38;
        const H = Math.ceil(P + 70 + blocks.reduce((a, b) => a + lineH(b) + b.gap, 0) + 60 + 120);
        c.width = W; c.height = H;
        const g = ctx.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, '#0b2a2f'); g.addColorStop(1, '#071417');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#4fe0c1'; ctx.fillRect(0, 0, W, 12);
        ctx.textBaseline = 'top';
        ctx.font = `800 30px ${F}`; ctx.fillStyle = '#4fe0c1'; ctx.fillText('NEUTRIX HEALTH', P, P);
        let y = P + 70;
        for (const b of blocks) { y += b.gap; ctx.font = b.font; ctx.fillStyle = b.color; ctx.fillText(b.l, P, y); y += lineH(b); }
        y += 40;
        ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(P, y, W - P * 2, 2);
        ctx.font = `500 26px ${F}`; ctx.fillStyle = '#8fb3b0';
        wrapLines(ctx, L('Explained simply by Neutrix from the hospital report. Not medical advice: always follow the doctor and check medicine labels.',
            'ആശുപത്രി റിപ്പോർട്ടിൽ നിന്ന് Neutrix ലളിതമായി വിശദീകരിച്ചത്. ഡോക്ടറെ അനുസരിക്കുക, മരുന്ന് ലേബലുകൾ പരിശോധിക്കുക.'), W - P * 2).forEach((l, i) => ctx.fillText(l, P, y + 24 + i * 36));
        return await new Promise(res => c.toBlob(res, 'image/png'));
    }
    async function shareCard(btn) {
        const old = btn && btn.textContent;
        if (btn) { btn.disabled = true; btn.textContent = L('Making the card…', 'കാർഡ് ഉണ്ടാക്കുന്നു…'); }
        try {
            const blob = await makeCard();
            if (!blob) { alert(L('Upload your report first.', 'ആദ്യം റിപ്പോർട്ട് അപ്‌ലോഡ് ചെയ്യുക.')); return; }
            const name = 'Neutrix-summary.png';
            const text = L('My report, explained simply by Neutrix.', 'എന്റെ റിപ്പോർട്ട്, Neutrix ലളിതമായി വിശദീകരിച്ചത്.');
            if (window.NxNative && NxNative.shareFile) { await NxNative.shareFile(blob, name, text); return; }
            const file = new File([blob], name, { type: 'image/png' });
            if (navigator.canShare && navigator.canShare({ files: [file] })) {
                try { await navigator.share({ files: [file], text }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
            }
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => window.open('https://wa.me/?text=' + encodeURIComponent(text + ' ' + L('(picture downloaded: attach it in WhatsApp)', '(ചിത്രം ഡൗൺലോഡ് ചെയ്തു: WhatsApp-ൽ ചേർക്കുക)')), '_blank', 'noopener'), 600);
        } finally {
            if (btn) { btn.disabled = false; btn.textContent = old; }
        }
    }
    function addCardButtons() {
        document.querySelectorAll('[data-nx-card-slot]').forEach(slot => {
            if (slot.querySelector('.nx-card-btn') || !get('neutrixReport')) return;
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'btn-success nx-card-btn';
            b.textContent = '🟢 ' + L('Share as WhatsApp card', 'WhatsApp കാർഡായി പങ്കിടുക');
            b.addEventListener('click', () => shareCard(b));
            slot.appendChild(b);
        });
    }

    // ---------------- Duplicate test detector (#12) ----------------
    // The same test done again within 30 days, in different reports (dates as written in the reports, copied by
    // the AI in My Improvements). Repeats are sometimes needed, so it only suggests asking the doctor.
    function duplicateTests(data) {
        const out = [];
        for (const t of ((data && data.tests) || [])) {
            const pts = (t.points || []).filter(p => /^\d{4}-\d{2}-\d{2}$/.test(p.date || '')).sort((a, b) => a.date.localeCompare(b.date));
            for (let i = 1; i < pts.length; i++) {
                const a = pts[i - 1], b = pts[i];
                if (a.date === b.date) continue;
                const days = Math.round((new Date(b.date) - new Date(a.date)) / 864e5);
                if (days > 0 && days <= 30) out.push({ name: t.name, first: a.date, second: b.date, days, v1: a.value, v2: b.value, unit: t.unit || '' });
            }
        }
        return out;
    }
    const nice = d => { try { return new Date(d + 'T00:00:00').toLocaleDateString(ml() ? 'ml-IN' : 'en-IN', { day: 'numeric', month: 'short' }); } catch (e) { return d; } };
    function duplicateText(x) {
        return L(`${x.name} was done on ${nice(x.first)} and again on ${nice(x.second)} (${x.days} days apart). Before the next one, ask your doctor whether a repeat is really needed.`,
            `${x.name} ${nice(x.first)}-നും വീണ്ടും ${nice(x.second)}-നും ചെയ്തു (${x.days} ദിവസം ഇടവിട്ട്). അടുത്ത തവണ, വീണ്ടും ചെയ്യേണ്ടതുണ്ടോ എന്ന് ഡോക്ടറോട് ചോദിക്കുക.`);
    }
    function notifyDuplicates(list) {
        if (!window.NxNotify) return;
        list.forEach(x => NxNotify.add({ id: `duptest|${x.name}|${x.second}`, icon: '🔁', level: 'amber', title: L('Same test done twice', 'ഒരേ പരിശോധന രണ്ടുതവണ'), text: duplicateText(x), href: 'improvements.html#labTrends', silent: true }));
    }
    // After a new report is added (2+ reports), read the test results in the background once, so the
    // repeat warning comes even if My Improvements is never opened.
    async function checkDuplicates() {
        try {
            if (!window.storeGet || !window.reportVersion || !window.fullReportText || !window.API_BASE) return;
            const rec = storeGet('neutrixReport');
            if (!rec) return;
            const fol = storeGet('neutrixFollowups');
            if (!Array.isArray(fol) || !fol.length) return;           // one report: nothing to compare
            const version = reportVersion(rec);
            let saved = storeGet('neutrixLabTrends');
            if (!saved || saved.version !== version) {
                if (!navigator.onLine) return;
                const res = await fetch(`${API_BASE}/api/lab-trends`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ report: fullReportText(rec) }) });
                if (!res.ok) return;
                const d = await res.json();
                if (!d || !Array.isArray(d.tests)) return;
                saved = { version, data: d, at: new Date().toISOString() };
                storeSet('neutrixLabTrends', saved);
            }
            notifyDuplicates(duplicateTests(saved.data));
        } catch (e) { console.warn('[extras] duplicate tests', e); }
    }

    function init() {
        addWebToggle(); paintRings(); addCardButtons();
        if (/(^|\/)(index\.html)?$/.test(location.pathname) && window.neutrixActiveIssue) setTimeout(checkDuplicates, 4000);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
    document.addEventListener('neutrix:langchange', () => { document.querySelectorAll('[data-nx-readable]').forEach(paintToggle); paintRings(); document.querySelectorAll('.nx-card-btn').forEach(b => b.remove()); addCardButtons(); });
    document.addEventListener('neutrix:personchange', paintRings);
    window.addEventListener('storage', paintRings);
    window.NxExtras = { parts: summaryParts, readable: { on: readableOn, set: setReadable }, completeness, ringHtml, paintRings, makeCard, shareCard, addCardButtons, duplicateTests, duplicateText, notifyDuplicates, checkDuplicates };
})();
