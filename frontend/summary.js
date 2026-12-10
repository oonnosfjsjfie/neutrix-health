// =====================================================
// AI Discharge Summary tab
// - No summary yet: first upload (reports + bills) -> back to dashboard
// - Summary exists: show saved reports + "Add New Report" to compare
// =====================================================

let savedRecord = loadReport();

function fileInfo(files) {
    return files.map(f => (f._nxHash ? { name: f.name, size: f.size, hash: f._nxHash } : { name: f.name, size: f.size }));
}
const LL = (en, ml) => (window.neutrixLang === 'Malayalam' && ml ? ml : en);
const escH = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function formatBytes(bytes) {
    if (!bytes) return '';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

function formatDate(iso) {
    try {
        return new Date(iso).toLocaleDateString(localeFor(), { day: 'numeric', month: 'short', year: 'numeric' });
    } catch (e) {
        return iso || '';
    }
}

// Older records only stored names as text, so rebuild a list from them
function savedFiles(record, listKey, namesKey) {
    if (Array.isArray(record[listKey])) return record[listKey];
    return (record[namesKey] || '').split(',').map(n => n.trim()).filter(Boolean).map(name => ({ name }));
}

// ---------- Pictures in the reports (🖼 Show visual representation) ----------
function startVisuals(files, hint) {
    return window.NxVisuals ? NxVisuals.collect(files, hint).catch(() => []) : Promise.resolve([]);
}
// Wait (at most 60 s more) for the pictures, then save them under this group
async function saveVisuals(job, group, startFresh) {
    if (!window.NxVisuals) return;
    showStatus('info', 'rawMsg', { msg: NxVisuals.savingText() });
    const items = await Promise.race([job, new Promise(r => setTimeout(() => r(null), 60000))]);
    if (startFresh) NxVisuals.clear();
    if (items && items.length) NxVisuals.add(group, items);
}

function backToDashboard() {
    showStatus('success', 'backToDashboard');
    setTimeout(() => { window.location.href = 'index.html'; }, 800);
}

// ---------- Saved reports list ----------
// Every saved file, with where it came from (so it can be removed later)
function savedItems(rec) {
    rec = rec || savedRecord;
    const items = [];
    if (!rec) return items;
    // record.files = first upload, then each "Add more files" update, in order
    const place = (list, firstList, key) => {
        const firstN = Array.isArray(firstList) ? firstList.length : list.length;
        const ups = [];
        (rec.updates || []).forEach(u => (u[key] || []).forEach(() => ups.push(u.createdAt)));
        return i => (i < firstN ? { date: rec.createdAt, first: true } : { date: ups[i - firstN] || rec.updatedAt || rec.createdAt, first: false });
    };
    const fp = place(savedFiles(rec, 'files', 'dischargeName'), rec.firstFiles, 'files');
    savedFiles(rec, 'files', 'dischargeName').forEach((f, i) => {
        const w = fp(i);
        items.push({ ...f, date: w.date, badge: w.first ? t('savedFirst') : t('savedAdded'), cls: w.first ? '' : 'later', src: { kind: 'file', i } });
    });
    const bp = place(savedFiles(rec, 'bills', 'billName'), rec.firstBills, 'bills');
    savedFiles(rec, 'bills', 'billName').forEach((f, i) =>
        items.push({ ...f, date: bp(i).date, badge: t('savedBill'), cls: 'bill', src: { kind: 'bill', i } }));
    loadFollowups().forEach(fu => (fu.files || []).forEach((f, i) =>
        items.push({ ...f, date: fu.createdAt, badge: t('savedLater'), cls: 'later', src: { kind: 'fu', id: fu.id, created: fu.createdAt, i } })));
    return items;
}

function renderSaved() {
    const list = document.getElementById('savedList');
    list.innerHTML = '';
    if (!savedRecord) return;
    sheetCss();

    savedItems().forEach(item => {
        const row = document.createElement('div');
        row.className = 'saved-item ' + item.cls;

        const icon = document.createElement('div');
        icon.className = 'file-chip-icon';
        icon.textContent = /\.(jpe?g|png|webp|heic|heif)$/i.test(item.name || '') ? 'IMG' : 'PDF';

        const info = document.createElement('div');
        info.className = 'file-chip-info';
        const name = document.createElement('div');
        name.className = 'file-chip-name';
        name.setAttribute('translate', 'no');
        name.textContent = item.name;
        const meta = document.createElement('div');
        meta.className = 'file-chip-size';
        meta.textContent = [formatDate(item.date), formatBytes(item.size)].filter(Boolean).join(' · ');
        info.append(name, meta);

        const badge = document.createElement('span');
        badge.className = 'saved-badge';
        badge.textContent = item.badge;

        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'saved-del';
        del.innerHTML = `<span aria-hidden="true">🗑️</span><span class="saved-del-t">${escH(LL('Remove', 'നീക്കുക'))}</span>`;
        del.setAttribute('aria-label', LL('Remove ', 'നീക്കുക: ') + item.name);
        del.addEventListener('click', () => askRemove(item));

        row.append(icon, info, badge, del);
        list.appendChild(row);
    });
}

// ---------- Pop-up card (used for "already uploaded" and "remove report") ----------
function sheetCss() {
    if (document.getElementById('nxRmCss')) return;
    const st = document.createElement('style');
    st.id = 'nxRmCss';
    st.textContent = `
    .saved-del { display: inline-flex; align-items: center; gap: 6px; min-height: 36px; padding: 0 12px; margin-left: 4px; border-radius: 10px; cursor: pointer;
        border: 1px solid rgba(220, 38, 38, .35); background: rgba(220, 38, 38, .07); color: #dc2626; font: 700 12.5px Inter, system-ui, sans-serif; flex-shrink: 0; }
    .saved-del:hover { background: rgba(220, 38, 38, .15); }
    [data-theme="dark"] .saved-del { color: #f87171; border-color: rgba(248, 113, 113, .35); background: rgba(248, 113, 113, .08); }
    @media (max-width: 560px) { .saved-del .saved-del-t { display: none; } .saved-del { padding: 0; width: 40px; justify-content: center; } .saved-item { gap: 10px; } }
    .nxrm-wrap { position: fixed; inset: 0; z-index: 10600; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(8, 12, 24, .58); animation: nxrmFade .2s ease both; }
    @keyframes nxrmFade { from { opacity: 0; } }
    .nxrm { width: min(460px, 100%); max-height: calc(100vh - 32px); overflow: auto; border-radius: 22px; padding: 22px 20px 18px; background: #fff; color: #10222a;
        box-shadow: 0 30px 70px rgba(0, 0, 0, .45); font-family: Inter, system-ui, sans-serif; animation: nxrmIn .28s cubic-bezier(.2, .9, .3, 1.2) both; }
    [data-theme="dark"] .nxrm { background: #161d2b; color: #f3f4f6; box-shadow: 0 30px 70px rgba(0, 0, 0, .7), 0 0 0 1px rgba(255, 255, 255, .08); }
    @keyframes nxrmIn { from { opacity: 0; transform: translateY(14px) scale(.96); } }
    .nxrm .sign { width: 62px; height: 62px; margin: 0 auto 10px; display: grid; place-items: center; font-size: 32px; border-radius: 20px; }
    .nxrm .sign.warn { background: rgba(245, 158, 11, .16); box-shadow: 0 0 0 6px rgba(245, 158, 11, .08); }
    .nxrm .sign.danger { background: rgba(220, 38, 38, .13); box-shadow: 0 0 0 6px rgba(220, 38, 38, .07); }
    .nxrm h3 { margin: 0 0 6px; text-align: center; font: 800 19px/1.3 Inter, system-ui, sans-serif; color: inherit; }
    .nxrm .sub { margin: 0 0 14px; text-align: center; font-size: 14px; opacity: .78; line-height: 1.45; }
    .nxrm .file { display: flex; align-items: center; gap: 10px; padding: 10px 12px; margin: 0 0 8px; border-radius: 12px; background: rgba(127, 127, 127, .1); font-size: 13.5px; }
    .nxrm .file b { display: block; word-break: break-all; font-weight: 700; }
    .nxrm .file small { opacity: .7; }
    .nxrm .file .ic { flex-shrink: 0; width: 34px; height: 34px; border-radius: 9px; display: grid; place-items: center; font: 800 10.5px Inter, sans-serif; color: #dc2626; background: rgba(220, 38, 38, .12); }
    .nxrm ul { margin: 12px 0 0; padding: 0; list-style: none; display: grid; gap: 8px; }
    .nxrm li { display: flex; gap: 10px; align-items: flex-start; font-size: 14px; line-height: 1.45; }
    .nxrm li span:first-child { flex-shrink: 0; width: 22px; text-align: center; }
    .nxrm .note { margin-top: 12px; padding: 10px 12px; border-radius: 12px; font-size: 13.5px; line-height: 1.45; }
    .nxrm .note.bad { background: rgba(220, 38, 38, .1); color: #b91c1c; border: 1px solid rgba(220, 38, 38, .25); }
    .nxrm .note.ok { background: rgba(20, 184, 166, .1); color: #0f766e; border: 1px solid rgba(20, 184, 166, .25); }
    [data-theme="dark"] .nxrm .note.bad { color: #fca5a5; } [data-theme="dark"] .nxrm .note.ok { color: #5eead4; }
    .nxrm .row { display: flex; gap: 10px; margin-top: 18px; flex-wrap: wrap; }
    .nxrm .row button { flex: 1 1 140px; min-height: 46px; border-radius: 13px; font: 800 14.5px Inter, system-ui, sans-serif; cursor: pointer; border: 1.5px solid rgba(127, 127, 127, .3); background: transparent; color: inherit; }
    .nxrm .row button.red { border: 0; color: #fff; background: linear-gradient(135deg, #ef4444, #b91c1c); box-shadow: 0 8px 20px rgba(220, 38, 38, .3); }
    .nxrm .row button.go { border: 0; color: #fff; background: linear-gradient(135deg, #14b8a6, #0f766e); }
    .nxrm .row button:disabled { opacity: .6; cursor: wait; }
    .nxrm .busy { display: flex; align-items: center; justify-content: center; gap: 10px; margin-top: 16px; font-size: 14px; font-weight: 600; }
    .nxrm .busy i { width: 18px; height: 18px; border-radius: 50%; border: 3px solid rgba(127, 127, 127, .3); border-top-color: #14b8a6; animation: nxrmSpin .8s linear infinite; }
    @keyframes nxrmSpin { to { transform: rotate(360deg); } }`;
    document.head.appendChild(st);
}
// Shows a card; buttons = [{ label, cls, value }]. Resolves with the chosen value (Esc / outside = first button's value).
function sheet(html, buttons) {
    sheetCss();
    return new Promise(resolve => {
        const wrap = document.createElement('div');
        wrap.className = 'nxrm-wrap';
        wrap.innerHTML = `<div class="nxrm" role="alertdialog" aria-modal="true">${html}<div class="row">${buttons.map((b, i) =>
            `<button type="button" class="${b.cls || ''}" data-i="${i}">${escH(b.label)}</button>`).join('')}</div></div>`;
        const done = v => { removeEventListener('keydown', key); wrap.remove(); resolve(v); };
        const key = e => { if (e.key === 'Escape') done(buttons[0].value); };
        addEventListener('keydown', key);
        wrap.addEventListener('click', e => {
            if (e.target === wrap) return done(buttons[0].value);
            const b = e.target.closest('button[data-i]');
            if (b) done(buttons[+b.dataset.i].value);
        });
        document.body.appendChild(wrap);
        wrap.querySelector('button[data-i="0"]').focus();
    });
}
const fileRow = (name, sub) => `<div class="file"><span class="ic">${/\.(jpe?g|png|webp|heic|heif)$/i.test(name || '') ? 'IMG' : 'PDF'}</span><div><b translate="no">${escH(name)}</b>${sub ? `<small>${escH(sub)}</small>` : ''}</div></div>`;

// ---------- Same report uploaded twice? ----------
async function fileHash(file) {
    if (file._nxHash !== undefined) return file._nxHash;
    try {
        const d = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
        file._nxHash = [...new Uint8Array(d)].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');
    } catch (e) { file._nxHash = ''; }
    return file._nxHash;
}
const sameFile = (a, b) => (a.hash && b.hash ? a.hash === b.hash
    : a.name === b.name && (!a.size || !b.size || a.size === b.size));

// Called by the uploader before files are added: returns the files to keep
window.neutrixDupCheck = async function (files, prefix) {
    if (!files.length) return files;
    for (const f of files) await fileHash(f);
    const known = savedItems().map(it => ({ name: it.name, size: it.size, hash: it.hash, where: `${it.badge} · ${formatDate(it.date)}` }));
    Object.entries(window.neutrixUploads || {}).forEach(([p, list]) => {
        if (p === prefix) return;   // the same list already skips exact repeats
        list.forEach(f => known.push({ name: f.name, size: f.size, hash: f._nxHash, where: LL('Already chosen above, not sent yet', 'മുകളിൽ തിരഞ്ഞെടുത്തു, ഇതുവരെ അയച്ചിട്ടില്ല') }));
    });
    const dups = [];
    files.forEach(f => {
        const me = { name: f.name, size: f.size, hash: f._nxHash };
        const hit = known.find(k => sameFile(me, k));
        if (hit) dups.push({ f, hit });
    });
    if (!dups.length) return files;
    const many = dups.length > 1;
    const html = `<div class="sign warn">⚠️</div>
        <h3>${escH(many ? LL('You already uploaded these', 'ഇവ ഇതിനകം അപ്‌ലോഡ് ചെയ്തതാണ്') : LL('You already uploaded this report', 'ഈ റിപ്പോർട്ട് ഇതിനകം അപ്‌ലോഡ് ചെയ്തതാണ്'))}</h3>
        <p class="sub">${escH(LL('Neutrix already has the same file saved for this medical issue. Adding it again won\'t add anything new, and can make your summary repeat itself.', 'ഈ ആരോഗ്യ പ്രശ്നത്തിന് ഇതേ ഫയൽ ഇതിനകം സേവ് ചെയ്തിട്ടുണ്ട്. വീണ്ടും ചേർത്താൽ പുതിയതായി ഒന്നും കിട്ടില്ല.'))}</p>
        ${dups.map(d => fileRow(d.f.name, (d.hit.name !== d.f.name ? LL('Same file as ', 'ഇതേ ഫയൽ: ') + d.hit.name + ' · ' : '') + d.hit.where)).join('')}`;
    const add = await sheet(html, [
        { label: many ? LL('Don\'t add them', 'ചേർക്കേണ്ട') : LL('Don\'t add it', 'ചേർക്കേണ്ട'), cls: 'go', value: false },
        { label: LL('Add anyway', 'എന്നാലും ചേർക്കുക'), value: true }
    ]);
    if (add) return files;
    const skip = new Set(dups.map(d => d.f));
    return files.filter(f => !skip.has(f));
};

// ---------- Remove a saved report ----------
function stripSection(text, label, name, nth) {
    text = text || '';
    const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|\\n\\n)===== ${esc(label)}: ${esc(name)} \\((?:FILE|PHOTO)\\) =====\\n[\\s\\S]*?(?=\\n\\n===== |$)`, 'g');
    const hits = [...text.matchAll(re)];
    if (!hits.length) return null;
    const h = hits[Math.min(nth, hits.length - 1)];
    return (text.slice(0, h.index) + text.slice(h.index + h[0].length)).replace(/^\n+/, '');
}

async function askRemove(item) {
    const rec = loadReport();
    if (!rec) return;
    const all = savedItems(rec);
    const reportsLeft = all.filter(x => x.src.kind === 'file').length - (item.src.kind === 'file' ? 1 : 0);
    const twin = all.some(x => x !== item && x.src.kind === item.src.kind && sameFile(x, item)
        && !(x.src.kind === item.src.kind && x.src.i === item.src.i && x.src.id === item.src.id));
    const lastOne = item.src.kind === 'file' && reportsLeft === 0;
    const later = loadFollowups().length;

    const pts = item.src.kind === 'bill'
        ? [['💊', LL('The bill check in your AI Discharge Summary (prices, missing medicines) will no longer use this bill.', 'AI ഡിസ്ചാർജ് സംഗ്രഹത്തിലെ ബിൽ പരിശോധന ഈ ബിൽ ഉപയോഗിക്കില്ല.')]]
        : [['🧠', LL('Everything Neutrix read from this report will be taken out of your AI Discharge Summary.', 'ഈ റിപ്പോർട്ടിൽ നിന്ന് ന്യൂട്രിക്സ് വായിച്ചതെല്ലാം AI ഡിസ്ചാർജ് സംഗ്രഹത്തിൽ നിന്ന് ഒഴിവാക്കും.')],
           ['💊', LL('Your medicine plan, check-ups and other AI pages will be made again without it.', 'മരുന്ന് പ്ലാൻ, ചെക്കപ്പുകൾ എന്നിവ ഇതില്ലാതെ വീണ്ടും തയ്യാറാക്കും.')]];
    if (item.src.kind === 'fu') pts.push(['📈', LL('Its comparison on My Improvements will be removed too.', 'എന്റെ പുരോഗതിയിലെ ഇതിന്റെ താരതമ്യവും നീക്കും.')]);
    pts.push(['↩️', LL('This can\'t be undone, but you can upload the report again later.', 'ഇത് പഴയപടിയാക്കാനാകില്ല, പക്ഷേ പിന്നീട് വീണ്ടും അപ്‌ലോഡ് ചെയ്യാം.')]);

    const html = `<div class="sign danger">⚠️</div>
        <h3>${escH(LL('Remove this report?', 'ഈ റിപ്പോർട്ട് നീക്കണോ?'))}</h3>
        <p class="sub">${escH(LL('Its information won\'t be in your AI Discharge Summary any more.', 'ഇതിലെ വിവരങ്ങൾ ഇനി AI ഡിസ്ചാർജ് സംഗ്രഹത്തിൽ ഉണ്ടാകില്ല.'))}</p>
        ${fileRow(item.name, `${item.badge} · ${formatDate(item.date)}`)}
        <ul>${pts.map(p => `<li><span>${p[0]}</span><span>${escH(p[1])}</span></li>`).join('')}</ul>
        ${lastOne ? `<div class="note bad">⛔ ${escH(LL(`This is your only main report. Removing it clears the AI Discharge Summary, medicine plan and check-ups for this medical issue${later ? `, and its ${later} later report${later > 1 ? 's' : ''}` : ''}. You'll start again with a new upload.`, 'ഇത് നിങ്ങളുടെ ഒരേയൊരു പ്രധാന റിപ്പോർട്ട് ആണ്. നീക്കിയാൽ ഈ ആരോഗ്യ പ്രശ്നത്തിന്റെ AI സംഗ്രഹം, മരുന്ന് പ്ലാൻ, ചെക്കപ്പുകൾ എല്ലാം മായ്ക്കും.'))}</div>`
        : twin ? `<div class="note ok">✅ ${escH(LL('Another copy of this same report is still saved, so your summary keeps its information.', 'ഇതേ റിപ്പോർട്ടിന്റെ മറ്റൊരു പകർപ്പ് സേവ് ചെയ്തിട്ടുണ്ട്, അതിനാൽ സംഗ്രഹത്തിൽ വിവരങ്ങൾ നിലനിൽക്കും.'))}</div>` : ''}`;
    const ok = await sheet(html, [
        { label: LL('Keep it', 'വേണ്ട, സൂക്ഷിക്കുക'), value: false },
        { label: '🗑️ ' + (lastOne ? LL('Remove and clear', 'നീക്കി മായ്ക്കുക') : LL('Remove report', 'റിപ്പോർട്ട് നീക്കുക')), cls: 'red', value: true }
    ]);
    if (ok) removeSaved(item, rec, lastOne);
}

function dropVisuals(names, groups) {
    try {
        const v = storeGet('neutrixVisuals');
        if (!v || !Array.isArray(v.items)) return;
        const items = v.items.filter(x => !(groups || []).includes(x.group) && !(names || []).includes(x.file));
        if (items.length !== v.items.length) storeSet('neutrixVisuals', { items });
    } catch (e) {}
}

async function removeSaved(item, rec, lastOne) {
    if (lastOne) {
        try {
            ['neutrixReport', 'neutrixPlan', 'neutrixCheckups', 'neutrixFollowups', 'neutrixVisuals', 'neutrixExercises'].forEach(k => localStorage.removeItem(k));
        } catch (e) {}
        location.reload();
        return;
    }
    const now = new Date().toISOString();
    const sameNameBefore = (list, i) => list.slice(0, i).filter(f => f.name === item.name).length;
    const stillThere = name => savedItems(rec).some(x => x.name === name);

    if (item.src.kind === 'file' || item.src.kind === 'bill') {
        const isBill = item.src.kind === 'bill';
        const listKey = isBill ? 'bills' : 'files', firstKey = isBill ? 'firstBills' : 'firstFiles';
        const list = savedFiles(rec, listKey, isBill ? 'billName' : 'dischargeName').slice();
        const i = item.src.i;
        const nth = sameNameBefore(list, i);
        const textKey = isBill ? 'billText' : 'reportText';
        const stripped = stripSection(rec[textKey], isBill ? 'PHARMACY BILL' : 'REPORT', item.name, nth);
        if (stripped !== null) rec[textKey] = stripped;
        list.splice(i, 1);
        // keep the history lists (first upload / each update) in step
        const firstN = Array.isArray(rec[firstKey]) ? rec[firstKey].length : 0;
        if (i < firstN) rec[firstKey] = rec[firstKey].filter((_, k) => k !== i);
        else {
            let k = i - firstN;
            (rec.updates || []).some(u => {
                const l = u[listKey] || [];
                if (k < l.length) { u[listKey] = l.filter((_, j) => j !== k); return true; }
                k -= l.length; return false;
            });
        }
        rec[listKey] = list;
        if (isBill) rec.billName = list.map(f => f.name).join(', ');
        else rec.dischargeName = list.map(f => f.name).join(', ');
    } else {
        const fus = loadFollowups();
        const fu = fus.find(f => f.id === item.src.id || f.createdAt === item.src.created);
        if (fu) {
            if ((fu.files || []).length <= 1) {
                fus.splice(fus.indexOf(fu), 1);
                dropVisuals([], [fu.id]);
            } else {
                const stripped = stripSection(fu.text, 'NEW REPORT', item.name, sameNameBefore(fu.files, item.src.i));
                if (stripped !== null) fu.text = stripped;
                fu.files = fu.files.filter((_, j) => j !== item.src.i);
            }
            storeSet('neutrixFollowups', fus);
        }
    }
    if (!stillThere(item.name)) dropVisuals([item.name], []);
    rec.updatedAt = now;                       // every AI page made from the old set is out of date now
    rec.summaryVersion = 'stale';
    storeSet('neutrixReport', rec);
    try { localStorage.removeItem('neutrixPlan'); localStorage.removeItem('neutrixCheckups'); } catch (e) {}
    savedRecord = rec;
    renderSaved();

    // Remake the summary now, without it
    sheetCss();
    const wrap = document.createElement('div');
    wrap.className = 'nxrm-wrap';
    wrap.innerHTML = `<div class="nxrm" role="alertdialog" aria-modal="true"><div class="sign warn">🧠</div><h3>${escH(LL('Updating your AI Discharge Summary…', 'AI ഡിസ്ചാർജ് സംഗ്രഹം പുതുക്കുന്നു…'))}</h3>
        <p class="sub">${escH(LL('Taking out everything from ', 'ഇതിലെ വിവരങ്ങൾ ഒഴിവാക്കുന്നു: ') + item.name)}</p><div class="busy"><i></i><span>${escH(LL('This takes about 20 seconds', 'ഏകദേശം 20 സെക്കൻഡ്'))}</span></div></div>`;
    document.body.appendChild(wrap);
    window.neutrixBusy = true;
    const lang = window.neutrixLang;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 120000);
    let done = false;
    try {
        const fd = new FormData();
        fd.append('previous_text', fullReportText(rec));
        fd.append('previous_bill_text', rec.billText || '');
        fd.append('language', lang);
        const res = await fetch(`${API_BASE}/api/summarize`, { method: 'POST', body: fd, signal: controller.signal });
        const data = res.ok ? await res.json() : null;
        if (data && data.ok !== false && data.summary) {
            rec.summaries = { [lang]: data.summary };
            rec.summaryVersion = reportVersion(rec);
            if (typeof addSummaryVersion === 'function') addSummaryVersion(rec, 'removed', item.name, rec.summaries);
            storeSet('neutrixReport', rec);
            savedRecord = rec;
            done = true;
        }
    } catch (e) {}
    clearTimeout(timer);
    window.neutrixBusy = false;
    wrap.remove();
    showStatus(done ? 'success' : 'warning', 'rawMsg', { msg: done
        ? LL(`✅ Removed ${item.name}. Your AI Discharge Summary has been updated without it.`, `✅ ${item.name} നീക്കി. AI ഡിസ്ചാർജ് സംഗ്രഹം പുതുക്കി.`)
        : LL(`Removed ${item.name}. Your summary will be updated without it the next time you open the AI Discharge Summary.`, `${item.name} നീക്കി. അടുത്ത തവണ സംഗ്രഹം തുറക്കുമ്പോൾ പുതുക്കും.`) });
}

// ---------- First upload ----------
document.getElementById('processBtn').addEventListener('click', async () => {
    const processBtn = document.getElementById('processBtn');
    const reports = window.neutrixUploads.pdf;
    const bills = window.neutrixUploads.bill;
    const language = window.neutrixLang;
    const resultOutput = document.getElementById('resultOutput');
    const aiTextResponse = document.getElementById('aiTextResponse');

    if (reports.length === 0) {
        showStatus('warning', 'noFile');
        return;
    }
    if (window.neutrixPhotoProblem && neutrixPhotoProblem(['pdf', 'bill'])) return;   // photos must be clear first

    const formData = new FormData();
    reports.forEach(file => formData.append("files", file));
    bills.forEach(file => formData.append("bills", file));
    formData.append("language", language);
    const visualsJob = startVisuals(reports, '');

    showStatus('info', 'loading');
    resultOutput.classList.add('hidden');
    processBtn.disabled = true;
    window.neutrixBusy = true;   // don't refresh for sync during an upload

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 120000);

    try {
        const response = await fetch(`${API_BASE}/api/summarize`, {
            method: 'POST',
            body: formData,
            signal: controller.signal
        });
        clearTimeout(timer);

        if (!response.ok) {
            throw new Error(`Server returned error code: ${response.status}`);
        }

        const data = await response.json();

        if (data.ok === false) {
            showStatus('error', 'rawMsg', { msg: data.summary });
            return;
        }

        const record = {
            summaries: { [language]: data.summary },
            reportText: data.transcription || "",
            billText: data.bill_text || "",
            language: language,
            files: fileInfo(reports),
            bills: fileInfo(bills),
            dischargeName: reports.map(f => f.name).join(', '),
            billName: bills.map(f => f.name).join(', '),
            createdAt: new Date().toISOString(),
            // Kept for the history on My Improvements
            firstSummary: { [language]: data.summary },
            firstFiles: fileInfo(reports),
            firstBills: fileInfo(bills),
            updates: [],
            summaryHistory: [{
                kind: 'first',
                createdAt: new Date().toISOString(),
                files: reports.concat(bills).map(f => f.name).join(', '),
                summary: { [language]: data.summary }
            }]
        };

        if (storeSet('neutrixReport', record)) {
            try {
                localStorage.removeItem('neutrixPlan');
                localStorage.removeItem('neutrixCheckups');
                localStorage.removeItem('neutrixFollowups');
            } catch (e) {}
            await saveVisuals(visualsJob, 'first', true);
            backToDashboard();
        } else {
            showStatus('warning', 'storageFail');
            aiTextResponse.innerHTML = renderMarkdown(data.summary);
            resultOutput.classList.remove('hidden');
        }

    } catch (err) {
        clearTimeout(timer);
        if (err.name === 'AbortError') {
            showStatus('error', 'timeout');
        } else {
            showStatus('error', 'serverError', { msg: err.message });
        }
    } finally {
        processBtn.disabled = false;
        window.neutrixBusy = false;
    }
});

// ---------- Add more files to the saved set and update the summary ----------
const addMorePanel = document.getElementById('addMorePanel');

document.getElementById('addMoreBtn').addEventListener('click', () => {
    addMorePanel.classList.toggle('hidden');
    if (!addMorePanel.classList.contains('hidden')) {
        addMorePanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
});

document.getElementById('cancelMoreBtn').addEventListener('click', () => {
    window.neutrixUploads.more.length = 0;
    window.neutrixUploads.morebill.length = 0;
    document.getElementById('moreList').innerHTML = '';
    document.getElementById('morebillList').innerHTML = '';
    document.getElementById('moreDropZone').classList.remove('compact');
    document.getElementById('morebillDropZone').classList.remove('compact');
    addMorePanel.classList.add('hidden');
    showStatus(null);
});

document.getElementById('updateBtn').addEventListener('click', async () => {
    const updateBtn = document.getElementById('updateBtn');
    const moreReports = window.neutrixUploads.more;
    const moreBills = window.neutrixUploads.morebill;
    const language = window.neutrixLang;

    if (!savedRecord) return;
    if (moreReports.length === 0 && moreBills.length === 0) {
        showStatus('warning', 'noMoreFile');
        return;
    }
    if (window.neutrixPhotoProblem && neutrixPhotoProblem(['more', 'morebill'])) return;   // photos must be clear first

    const formData = new FormData();
    moreReports.forEach(file => formData.append("files", file));
    moreBills.forEach(file => formData.append("bills", file));
    formData.append("previous_text", savedRecord.reportText || "");
    formData.append("previous_bill_text", savedRecord.billText || "");
    formData.append("language", language);
    const visualsJob = startVisuals(moreReports, savedRecord.reportText || '');
    const updateGroup = 'u' + (savedRecord.updates || []).length;

    showStatus('info', 'updateLoading');
    updateBtn.disabled = true;
    window.neutrixBusy = true;   // don't refresh for sync during an upload

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 120000);

    try {
        const response = await fetch(`${API_BASE}/api/summarize`, {
            method: 'POST',
            body: formData,
            signal: controller.signal
        });
        clearTimeout(timer);
        if (!response.ok) throw new Error(`Server returned error code: ${response.status}`);

        const data = await response.json();
        if (data.ok === false) {
            showStatus('error', 'rawMsg', { msg: data.summary });
            return;
        }

        const files = savedFiles(savedRecord, 'files', 'dischargeName').concat(fileInfo(moreReports));
        const bills = savedFiles(savedRecord, 'bills', 'billName').concat(fileInfo(moreBills));
        const record = {
            ...savedRecord,
            summaries: { [language]: data.summary },   // old translations are out of date
            reportText: data.transcription || savedRecord.reportText || "",
            billText: data.bill_text || savedRecord.billText || "",
            language: language,
            files: files,
            bills: bills,
            dischargeName: files.map(f => f.name).join(', '),
            billName: bills.map(f => f.name).join(', '),
            updatedAt: new Date().toISOString()
        };
        // Keep the first summary and add this upload to the history
        if (!record.firstSummary) record.firstSummary = { ...(savedRecord.summaries || {}) };
        if (!record.firstFiles) record.firstFiles = savedFiles(savedRecord, 'files', 'dischargeName');
        if (!record.firstBills) record.firstBills = savedFiles(savedRecord, 'bills', 'billName');
        record.summaryHistory = summaryHistory({ ...savedRecord }).slice();
        addSummaryVersion(record, 'update', moreReports.concat(moreBills).map(f => f.name).join(', '), { [language]: data.summary });
        record.updates = (savedRecord.updates || []).concat({
            createdAt: record.updatedAt,
            files: fileInfo(moreReports),
            bills: fileInfo(moreBills),
            summary: { [language]: data.summary }
        });
        // This summary doesn't include reports added with "Compare", so the
        // Reports Portal remakes it with everything if there are any
        record.summaryVersion = loadFollowups().length ? 'partial' : reportVersion(record);

        if (!storeSet('neutrixReport', record)) {
            showStatus('warning', 'storageFail');
            return;
        }
        // The plan and check-ups were made from the old files, so make them again
        try {
            localStorage.removeItem('neutrixPlan');
            localStorage.removeItem('neutrixCheckups');
        } catch (e) {}
        await saveVisuals(visualsJob, updateGroup, false);
        backToDashboard();

    } catch (err) {
        clearTimeout(timer);
        if (err.name === 'AbortError') {
            showStatus('error', 'timeout');
        } else {
            showStatus('error', 'serverError', { msg: err.message });
        }
    } finally {
        updateBtn.disabled = false;
        window.neutrixBusy = false;
    }
});

// ---------- Add a new report and compare ----------
document.getElementById('compareBtn').addEventListener('click', async () => {
    const compareBtn = document.getElementById('compareBtn');
    const newFiles = window.neutrixUploads.new;
    const language = window.neutrixLang;

    if (!savedRecord) return;
    if (newFiles.length === 0) {
        showStatus('warning', 'noNewFile');
        return;
    }
    if (window.neutrixPhotoProblem && neutrixPhotoProblem(['new'])) return;   // photos must be clear first

    const formData = new FormData();
    newFiles.forEach(file => formData.append("files", file));
    formData.append("previous_text", fullReportText(savedRecord));
    formData.append("language", language);
    const visualsJob = startVisuals(newFiles, (savedRecord.reportText || '').slice(0, 3000));
    const followupId = 'f' + Date.now().toString(36);

    showStatus('info', 'compareLoading');
    compareBtn.disabled = true;
    window.neutrixBusy = true;   // don't refresh for sync during an upload

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 120000);

    try {
        const response = await fetch(`${API_BASE}/api/compare`, {
            method: 'POST',
            body: formData,
            signal: controller.signal
        });
        clearTimeout(timer);
        if (!response.ok) throw new Error(`Server returned error code: ${response.status}`);

        const data = await response.json();
        if (data.ok === false) {
            showStatus('error', 'rawMsg', { msg: data.comparison });
            return;
        }

        const followups = loadFollowups();
        followups.push({
            id: followupId,
            createdAt: new Date().toISOString(),
            files: fileInfo(newFiles),
            text: data.new_text || '',
            comparison: { [language]: data.comparison }
        });

        if (!storeSet('neutrixFollowups', followups)) {
            showStatus('warning', 'storageFail');
            return;
        }
        await saveVisuals(visualsJob, followupId, false);
        backToDashboard();

    } catch (err) {
        clearTimeout(timer);
        if (err.name === 'AbortError') {
            showStatus('error', 'timeout');
        } else {
            showStatus('error', 'serverError', { msg: err.message });
        }
    } finally {
        compareBtn.disabled = false;
        window.neutrixBusy = false;
    }
});

document.getElementById('viewSummaryBtn').addEventListener('click', () => {
    window.location.href = 'report.html';
});

// ---------- Which view to show ----------
document.getElementById('firstUpload').classList.toggle('hidden', !!savedRecord);
document.getElementById('savedSection').classList.toggle('hidden', !savedRecord);
renderSaved();
document.addEventListener('neutrix:langchange', renderSaved);
