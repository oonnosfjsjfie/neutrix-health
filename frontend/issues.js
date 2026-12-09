// =====================================================
// My Medical Issues: list, add, edit, delete and open issues.
// Each issue's data is stored as "key::issueId" (see issue-scope.js).
// =====================================================

const ISSUES_KEY = 'neutrixIssues';
const ACTIVE_KEY = 'neutrixActiveIssue';

const CATEGORIES = [
    { id: 'surgery',     icon: '🏥', en: 'Surgery / Operation',  ml: 'ശസ്ത്രക്രിയ' },
    { id: 'heart',       icon: '❤️', en: 'Heart',                ml: 'ഹൃദയം' },
    { id: 'diabetes',    icon: '🩸', en: 'Diabetes / Sugar',     ml: 'പ്രമേഹം' },
    { id: 'infection',   icon: '🦠', en: 'Infection / Fever',    ml: 'അണുബാധ / പനി' },
    { id: 'injury',      icon: '🦴', en: 'Injury / Fracture',    ml: 'പരിക്ക് / ഒടിവ്' },
    { id: 'respiratory', icon: '🫁', en: 'Breathing / Lungs',    ml: 'ശ്വാസകോശം' },
    { id: 'pregnancy',   icon: '🤰', en: 'Pregnancy',            ml: 'ഗർഭധാരണം' },
    { id: 'other',       icon: '🩺', en: 'Other',                ml: 'മറ്റുള്ളവ' }
];

const TEXT = {
    English: {
        pageTitle: 'Neutrix | My Medical Issues',
        title: '🗂 My Medical Issues',
        welcome: 'Welcome back, <span class="welcome-name">{name}</span>! 👋 Pick an issue to continue, or add a new one.',
        hint: 'Each issue keeps its own reports, summary, medicine schedule and chat.',
        addBtn: '＋ Add Medical Issue',
        addCard: 'Add a medical issue',
        signOut: '🚪 Sign Out',
        open: 'Open →',
        edit: '✏️ Edit',
        del: '🗑',
        delConfirm: 'Delete?',
        delTitle: 'Delete this issue and all its data',
        since: 'Since {date}',
        tagSummary: '📋 Summary ready',
        tagNoSummary: '📄 No reports yet',
        tagDoses: '💊 {done}/{total} doses today',
        tagMeds: '🧪 {n} manual medicines',
        tagLast: '⭐ Last opened',
        emptyTitle: 'No medical issues yet',
        emptyText: 'Add your first issue, for example "Heart surgery – Oct 2026", to start uploading reports.',
        howTitle: 'HOW IT WORKS',
        step1: 'Press ＋ to add a medical issue, like a surgery or an illness.',
        step2: 'Open the issue to reach its dashboard.',
        step3: 'Upload reports, get the AI summary, and track medicines for that issue.',
        step4: 'Add more issues anytime. Each one keeps its own data.',
        modalAdd: 'Add Medical Issue',
        modalEdit: 'Edit Medical Issue',
        modalSub: 'Give it a name you will recognise later.',
        fTitle: 'Issue name',
        fTitlePh: 'e.g. Heart surgery – Oct 2026',
        fTitleError: 'Please enter a name for this issue.',
        fCategory: 'Type',
        fDate: 'Start / admission date',
        fHospital: 'Hospital or doctor (optional)',
        fHospitalPh: 'e.g. Green Valley Hospital, Dr. Kumar',
        fNotes: 'Notes (optional)',
        fNotesPh: 'Anything you want to remember about this issue',
        cancel: 'Cancel',
        save: 'Add Issue',
        saveEdit: 'Save Changes',
        countOne: '1 issue',
        countMany: '{n} issues'
    },
    Malayalam: {
        pageTitle: 'ന്യൂട്രിക്സ് | എന്റെ ആരോഗ്യ പ്രശ്നങ്ങൾ',
        title: '🗂 എന്റെ ആരോഗ്യ പ്രശ്നങ്ങൾ',
        welcome: 'വീണ്ടും സ്വാഗതം, <span class="welcome-name">{name}</span>! 👋 തുടരാൻ ഒരു പ്രശ്നം തിരഞ്ഞെടുക്കുക, അല്ലെങ്കിൽ പുതിയത് ചേർക്കുക.',
        hint: 'ഓരോ പ്രശ്നത്തിനും അതിന്റേതായ റിപ്പോർട്ടുകൾ, സംഗ്രഹം, മരുന്ന് ഷെഡ്യൂൾ, ചാറ്റ് എന്നിവ ഉണ്ടാകും.',
        addBtn: '＋ ആരോഗ്യ പ്രശ്നം ചേർക്കുക',
        addCard: 'ഒരു ആരോഗ്യ പ്രശ്നം ചേർക്കുക',
        signOut: '🚪 സൈൻ ഔട്ട്',
        open: 'തുറക്കുക →',
        edit: '✏️ തിരുത്തുക',
        del: '🗑',
        delConfirm: 'ഇല്ലാതാക്കണോ?',
        delTitle: 'ഈ പ്രശ്നവും അതിലെ എല്ലാ വിവരങ്ങളും ഇല്ലാതാക്കുക',
        since: '{date} മുതൽ',
        tagSummary: '📋 സംഗ്രഹം തയ്യാർ',
        tagNoSummary: '📄 റിപ്പോർട്ടുകൾ ഇല്ല',
        tagDoses: '💊 ഇന്ന് {done}/{total} ഡോസുകൾ',
        tagMeds: '🧪 {n} മരുന്നുകൾ',
        tagLast: '⭐ അവസാനം തുറന്നത്',
        emptyTitle: 'ഇതുവരെ ആരോഗ്യ പ്രശ്നങ്ങൾ ഇല്ല',
        emptyText: 'റിപ്പോർട്ടുകൾ അപ്‌ലോഡ് ചെയ്യാൻ തുടങ്ങാൻ നിങ്ങളുടെ ആദ്യ പ്രശ്നം ചേർക്കുക, ഉദാ: "ഹൃദയ ശസ്ത്രക്രിയ – ഒക്ടോ 2026".',
        howTitle: 'ഇത് എങ്ങനെ പ്രവർത്തിക്കുന്നു',
        step1: 'ശസ്ത്രക്രിയ അല്ലെങ്കിൽ രോഗം പോലുള്ള ഒരു ആരോഗ്യ പ്രശ്നം ചേർക്കാൻ ＋ അമർത്തുക.',
        step2: 'അതിന്റെ ഡാഷ്ബോർഡിലേക്ക് പോകാൻ പ്രശ്നം തുറക്കുക.',
        step3: 'ആ പ്രശ്നത്തിനായി റിപ്പോർട്ടുകൾ അപ്‌ലോഡ് ചെയ്യുക, AI സംഗ്രഹം നേടുക, മരുന്നുകൾ ട്രാക്ക് ചെയ്യുക.',
        step4: 'എപ്പോൾ വേണമെങ്കിലും കൂടുതൽ പ്രശ്നങ്ങൾ ചേർക്കാം. ഓരോന്നിനും അതിന്റേതായ വിവരങ്ങൾ ഉണ്ടാകും.',
        modalAdd: 'ആരോഗ്യ പ്രശ്നം ചേർക്കുക',
        modalEdit: 'ആരോഗ്യ പ്രശ്നം തിരുത്തുക',
        modalSub: 'പിന്നീട് തിരിച്ചറിയാൻ കഴിയുന്ന ഒരു പേര് നൽകുക.',
        fTitle: 'പ്രശ്നത്തിന്റെ പേര്',
        fTitlePh: 'ഉദാ: ഹൃദയ ശസ്ത്രക്രിയ – ഒക്ടോ 2026',
        fTitleError: 'ഈ പ്രശ്നത്തിന് ഒരു പേര് നൽകുക.',
        fCategory: 'തരം',
        fDate: 'ആരംഭ / അഡ്മിഷൻ തീയതി',
        fHospital: 'ആശുപത്രി അല്ലെങ്കിൽ ഡോക്ടർ (ഓപ്ഷണൽ)',
        fHospitalPh: 'ഉദാ: ഗ്രീൻ വാലി ആശുപത്രി, ഡോ. കുമാർ',
        fNotes: 'കുറിപ്പുകൾ (ഓപ്ഷണൽ)',
        fNotesPh: 'ഈ പ്രശ്നത്തെക്കുറിച്ച് ഓർക്കേണ്ട എന്തും',
        cancel: 'റദ്ദാക്കുക',
        save: 'പ്രശ്നം ചേർക്കുക',
        saveEdit: 'മാറ്റങ്ങൾ സേവ് ചെയ്യുക',
        countOne: '1 പ്രശ്നം',
        countMany: '{n} പ്രശ്നങ്ങൾ'
    }
};

function tt(key, vars = {}) {
    let text = (TEXT[neutrixLang] || TEXT.English)[key] ?? TEXT.English[key] ?? key;
    for (const name in vars) text = text.replaceAll(`{${name}}`, vars[name]);
    return text;
}
function esc(s) {
    return String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
function catById(id) {
    return CATEGORIES.find(c => c.id === id) || CATEGORIES[CATEGORIES.length - 1];
}
function catName(c) {
    return neutrixLang === 'Malayalam' ? c.ml : c.en;
}
function loadIssues() {
    return storeGet(ISSUES_KEY) || [];
}
function saveIssues(list) {
    storeSet(ISSUES_KEY, list);
}
function newId() {
    return 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}
function issueData(key, id) {
    return storeGet(`${key}::${id}`);
}

// ---------- Rendering ----------
function applyWelcome() {
    let name = '';
    try { name = String((JSON.parse(localStorage.getItem('neutrix_hospital_profile') || '{}') || {}).patientName || '').trim().split(/\s+/)[0]; } catch (e) {}
    name = name || localStorage.getItem('neutrix_patient_name') || (ml() ? 'സുഹൃത്തേ' : 'there');
    document.getElementById('welcomeLine').innerHTML = tt('welcome', { name: esc(name) });
}
function applyPageTexts() {
    document.querySelectorAll('[data-it]').forEach(el => { el.textContent = tt(el.dataset.it); });
    document.querySelectorAll('[data-itp]').forEach(el => { el.placeholder = tt(el.dataset.itp); });
    document.title = tt('pageTitle');

    applyWelcome();

    // Category options
    const select = document.getElementById('fCategory');
    const current = select.value;
    select.innerHTML = '';
    CATEGORIES.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = `${c.icon} ${catName(c)}`;
        select.appendChild(opt);
    });
    if (current) select.value = current;
}

// ---------- Family Hub: whose issues are shown ----------
const REL = [
    ['Mother', 'അമ്മ', '👩'], ['Father', 'അച്ഛൻ', '👨'], ['Grandmother', 'മുത്തശ്ശി', '👵'], ['Grandfather', 'മുത്തച്ഛൻ', '👴'],
    ['Wife', 'ഭാര്യ', '👩'], ['Husband', 'ഭർത്താവ്', '👨'], ['Daughter', 'മകൾ', '👧'], ['Son', 'മകൻ', '👦'], ['Other', 'മറ്റൊരാൾ', '🧑']
];
const ml = () => neutrixLang === 'Malayalam';
const relName = r => { const x = REL.find(z => z[0] === r); return x ? (ml() ? x[1] : x[0]) : (r || ''); };
function personId() { return window.NxPeople ? NxPeople.activeId() : 'me'; }

function renderPeople() {
    const bar = document.getElementById('peopleBar');
    if (!bar || !window.NxPeople) return;
    const active = personId();
    const all = NxPeople.all();
    bar.innerHTML = `<div class="pb-label">${esc(ml() ? 'ആരുടെ ആരോഗ്യം' : 'Whose health')}</div><div class="pb-row">${all.map(p => `
        <button type="button" class="pb-chip${p.id === active ? ' on' : ''}" data-person="${esc(p.id)}" aria-pressed="${p.id === active}">
            <span class="pb-ic">${esc(p.icon || '🧑')}</span><span><b>${esc(p.name)}</b>${p.me ? '' : `<small>${esc(relName(p.relation))} · ${NxPeople.issuesOf(p.id).length}</small>`}${p.me ? `<small>${esc(ml() ? 'നിങ്ങൾ' : 'You')} · ${NxPeople.issuesOf('me').length}</small>` : ''}</span>
        </button>`).join('')}
        <button type="button" class="pb-chip pb-add" id="pbAdd">＋ ${esc(ml() ? 'കുടുംബാംഗം' : 'Add family member')}</button></div>
        ${active !== 'me' ? `<div class="pb-tools"><button type="button" id="pbEdit">✏️ ${esc(ml() ? 'പേര് മാറ്റുക / നീക്കം ചെയ്യുക' : 'Rename or remove')}</button>${(NxPeople.current() || {}).link === 'receive' ? '' : `<a href="profile.html">🪪 ${esc(ml() ? 'ഇവരുടെ പ്രൊഫൈൽ' : 'Their profile, allergies, emergency contact')}</a>`}${(NxPeople.current() || {}).link === 'receive' ? `<a class="pb-live" href="caregiver.html">🟢 ${esc(ml() ? 'അവരുടെ ഡോസുകൾ, റിപ്പോർട്ടുകൾ (തത്സമയം)' : 'Their doses, reports and alerts (live)')}</a>` : ''}</div>` : ''}`;
    bar.querySelectorAll('[data-person]').forEach(b => b.addEventListener('click', () => {
        NxPeople.setActive(b.dataset.person);
        applyPageTexts();
        renderIssues();
    }));
    document.getElementById('pbAdd').addEventListener('click', () => personModal());
    const edit = document.getElementById('pbEdit');
    if (edit) edit.addEventListener('click', () => personModal(NxPeople.current()));
}

function personModal(p = null) {
    document.getElementById('nxPersonModal')?.remove();
    const F = window.NxFamily;
    const L = (en, m) => (ml() ? m : en);
    // manage: I look after their health in my account (no code). receive: they use their own Neutrix and share with me.
    // (Sharing MY health is done per person in Trusted people, or in Family Sharing.)
    let mode = p && p.link === 'receive' ? 'receive' : 'manage';
    const wrap = document.createElement('div');
    wrap.id = 'nxPersonModal';
    wrap.className = 'modal-backdrop';
    wrap.innerHTML = `<form class="modal-card" novalidate>
        <h2>${esc(p ? L('Family member', 'കുടുംബാംഗം') : L('Add a family member', 'കുടുംബാംഗത്തെ ചേർക്കുക'))}</h2>
        <p class="hint">${esc(L('Each person gets their own profile, medical issues, reports and medicines. You manage them all from this one login.', 'ഓരോരുത്തർക്കും സ്വന്തം പ്രൊഫൈലും മെഡിക്കൽ പ്രശ്നങ്ങളും റിപ്പോർട്ടുകളും മരുന്നുകളും.'))}</p>
        <label class="field-label" for="pmName">${esc(L('Name', 'പേര്'))}</label>
        <input id="pmName" class="modern-input" maxlength="40" required value="${esc(p ? p.name : '')}">
        <label class="field-label" for="pmRel" style="margin-top:12px">${esc(L('Relation', 'ബന്ധം'))}</label>
        <select id="pmRel" class="modern-select">${REL.map(r => `<option value="${r[0]}"${p && p.relation === r[0] ? ' selected' : ''}>${r[2]} ${esc(ml() ? r[1] : r[0])}</option>`).join('')}</select>
        <div class="field-label" style="margin-top:14px">${esc(L('How do you look after them?', 'എങ്ങനെയാണ് നോക്കുന്നത്?'))}</div>
        <div class="pm-seg" role="radiogroup">
            <button type="button" data-mode="manage" role="radio"><b>🗂️ ${esc(L('I manage it here', 'ഞാൻ ഇവിടെ നോക്കുന്നു'))}</b><small>${esc(L('Their issues, reports and medicines live in my account', 'അവരുടെ വിവരങ്ങൾ എന്റെ അക്കൗണ്ടിൽ'))}</small></button>
            <button type="button" data-mode="receive" role="radio"><b>📥 ${esc(L('They use Neutrix', 'അവർ Neutrix ഉപയോഗിക്കുന്നു'))}</b><small>${esc(L('They share with me using a code', 'കോഡ് വഴി അവർ എന്നോട് പങ്കിടുന്നു'))}</small></button>
        </div>
        <div class="pm-codebox"><label class="field-label" for="pmCode" style="margin-top:14px">${esc(L('Their code', 'അവരുടെ കോഡ്'))}</label>
        <div class="pm-code"><input id="pmCode" class="modern-input" maxlength="11" autocomplete="off" spellcheck="false"><button type="button" class="btn-secondary" id="pmCopy" hidden>${esc(L('Copy', 'കോപ്പി'))}</button></div></div>
        <p class="hint" id="pmCodeHint" style="margin-top:6px"></p>
        <div class="form-error hidden" id="pmErr"></div>
        <div class="modal-actions" style="margin-top:18px;display:flex;gap:10px;flex-wrap:wrap">
            ${p ? `<button type="button" class="btn-secondary" id="pmRemove">${esc(L('Remove', 'നീക്കം ചെയ്യുക'))}</button>` : ''}
            <button type="button" class="btn-secondary" id="pmCancel">${esc(L('Cancel', 'റദ്ദാക്കുക'))}</button>
            <button type="submit" class="btn-success" id="pmSave">${esc(p ? L('Save', 'സേവ്') : L('Add', 'ചേർക്കുക'))}</button>
        </div></form>`;
    if (!document.getElementById('pmStyle')) {
        const st = document.createElement('style');
        st.id = 'pmStyle';
        st.textContent = `.pm-seg{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px}
            .pm-seg button{display:flex;flex-direction:column;gap:3px;text-align:left;padding:11px 13px;border-radius:14px;border:1.5px solid var(--border-color);background:transparent;color:var(--text-primary);cursor:pointer;font:inherit}
            .pm-seg button b{font-size:14.5px}.pm-seg button small{font-size:12px;color:var(--text-muted);line-height:1.3}
            .pm-seg button.on{border-color:var(--mx-mint,#10b981);background:color-mix(in srgb,var(--mx-mint,#10b981) 12%,transparent)}
            .pm-code{display:flex;gap:8px;align-items:center}.pm-code input{flex:1;font:700 17px/1 ui-monospace,Menlo,monospace!important;letter-spacing:.12em;text-transform:uppercase}
            .pm-code input[readonly]{opacity:.9}.pm-code input::placeholder{font:500 14px Inter,system-ui,sans-serif;letter-spacing:0;text-transform:none}.pm-code .btn-secondary{white-space:nowrap}`;
        document.head.appendChild(st);
    }
    document.body.appendChild(wrap);
    const $ = s => wrap.querySelector(s);
    const err = msg => { const e = $('#pmErr'); e.textContent = msg || ''; e.classList.toggle('hidden', !msg); };
    const close = () => wrap.remove();
    function paintMode() {
        wrap.querySelectorAll('.pm-seg button').forEach(b => { b.classList.toggle('on', b.dataset.mode === mode); b.setAttribute('aria-checked', String(b.dataset.mode === mode)); });
        const code = $('#pmCode'), hint = $('#pmCodeHint');
        err('');
        $('.pm-codebox').hidden = mode !== 'receive';
        if (mode === 'manage') {
            hint.innerHTML = esc(L('They get their own profile, medical issues, reports and medicines, kept separate from yours. No code needed. Want someone to see YOUR health? Use', 'അവർക്ക് സ്വന്തം പ്രൊഫൈലും പ്രശ്നങ്ങളും. കോഡ് വേണ്ട. നിങ്ങളുടെ ആരോഗ്യം ആരെങ്കിലും കാണണോ? ഉപയോഗിക്കുക:'))
                + ` <a href="trusted.html">🤝 ${esc(L('Trusted people', 'വിശ്വസ്തർ'))}</a>.`;
        } else {
            code.value = p && p.link === 'receive' && p.code ? F.fmtCode(p.code) : '';
            code.placeholder = 'XXXXX-XXXXX';
            hint.textContent = L('In their Neutrix they open Family Sharing → Invite someone and give you the 10-character code. Type it here: you will see their doses and alerts live.', 'അവരുടെ Neutrix-ൽ Family Sharing → Invite ചെയ്ത് 10 അക്ഷര കോഡ് തരും. ഇവിടെ ടൈപ്പ് ചെയ്യുക.');
        }
    }
    wrap.querySelectorAll('.pm-seg button').forEach(b => b.addEventListener('click', () => { mode = b.dataset.mode; paintMode(); }));
    $('#pmCode').addEventListener('input', e => { if (!e.target.readOnly && F) e.target.value = F.fmtCode(F.cleanCode(e.target.value)); });
    wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
    $('#pmCancel').addEventListener('click', close);
    $('#pmName').focus();
    paintMode();
    const rm = $('#pmRemove');
    let rmArmed = false, rmTimer = 0;
    if (rm) rm.addEventListener('click', () => {
        // someone with medical issues: the first tap says what will go, the second tap removes them and their issues
        const theirs = NxPeople.issuesOf(p.id);
        if (theirs.length && !rmArmed) {
            rmArmed = true;
            rm.style.cssText = 'border-color:#ef4444;color:#ef4444';
            rm.textContent = L(`Tap again: also deletes ${theirs.length} medical issue${theirs.length > 1 ? 's' : ''}`, `വീണ്ടും തൊടുക: ${theirs.length} പ്രശ്നങ്ങളും ഇല്ലാതാകും`);
            err(L(`This removes ${p.name || 'them'} and everything saved for them (${theirs.map(i => i.title).join(', ')}). It can't be undone.`, `${p.name || ''}-നെയും അവർക്കായി സേവ് ചെയ്തതെല്ലാം ഇല്ലാതാക്കും. തിരികെ കിട്ടില്ല.`));
            clearTimeout(rmTimer);
            rmTimer = setTimeout(() => { rmArmed = false; rm.style.cssText = ''; rm.textContent = L('Remove', 'നീക്കം ചെയ്യുക'); err(''); }, 6000);
            return;
        }
        clearTimeout(rmTimer);
        theirs.forEach(i => { try { deleteIssue(i.id); } catch (e) {} });
        if (!NxPeople.remove(p.id)) { err(L('Could not remove them. Try again.', 'നീക്കാനായില്ല. വീണ്ടും ശ്രമിക്കുക.')); return; }
        // cut the link both ways: I stop seeing them, or they stop seeing me
        if (p.link === 'receive' && p.share && F) F.leave(p.share);
        if (p.link === 'receive' && p.share) {         // came from Trusted people: forget it there too, so it doesn't come back
            try { const m = JSON.parse(localStorage.getItem('nxTrustWatch') || '{}') || {}; Object.keys(m).forEach(k => { m[k] = (m[k] || []).filter(x => x !== p.share); if (!m[k].length) delete m[k]; }); localStorage.setItem('nxTrustWatch', JSON.stringify(m)); } catch (e) {}
        }
        if (p.link === 'share' && p.code && F && F.revokeCode) F.revokeCode(p.code).catch(() => {});
        close(); applyPageTexts(); renderIssues();
    });
    $('form').addEventListener('submit', async e => {
        e.preventDefault();
        const name = $('#pmName').value.trim();
        const rel = $('#pmRel').value;
        const icon = (REL.find(r => r[0] === rel) || REL[REL.length - 1])[2];
        if (!name) { $('#pmName').focus(); return; }
        const save = $('#pmSave');
        const wasReceive = !!(p && p.link === 'receive');
        const unchanged = !!p && wasReceive === (mode === 'receive');      // just renaming: nothing to connect
        let shareId = unchanged ? (p.share || '') : '';
        if (mode === 'receive' && !unchanged) {
            if (!F) { err(L('Sign in (and be online) to connect.', 'കണക്റ്റ് ചെയ്യാൻ സൈൻ ഇൻ ചെയ്യുക.')); return; }
            save.disabled = true;
            try {
                const c = F.cleanCode($('#pmCode').value);
                const en = await F.redeem(c);
                shareId = en.id;
            } catch (x) {
                save.disabled = false;
                const m = String(x && x.message || x);
                err(m === 'code' ? L('Type the full 10-character code.', '10 അക്ഷര കോഡ് മുഴുവൻ ടൈപ്പ് ചെയ്യുക.')
                    : m === 'nocode' ? L('No one is sharing with this code. Check it with them.', 'ഈ കോഡിൽ ആരും പങ്കിടുന്നില്ല.')
                    : m === 'used' ? L('That code was already used. Ask them for a new one.', 'ആ കോഡ് ഉപയോഗിച്ചു. പുതിയത് ചോദിക്കുക.')
                    : m === 'expired' ? L('That code has expired (24 hours). Ask them for a new one.', 'കോഡ് കാലഹരണപ്പെട്ടു.')
                    : m === 'own' ? L('That is your own code: give it to them instead.', 'ഇത് നിങ്ങളുടെ സ്വന്തം കോഡാണ്.')
                    : /signed|configured/.test(m) ? L('Sign in (and be online) to connect.', 'കണക്റ്റ് ചെയ്യാൻ സൈൻ ഇൻ ചെയ്യുക (ഇന്റർനെറ്റ് വേണം).')
                    : L('Could not connect. Check the internet and try again.', 'കണക്റ്റ് ചെയ്യാനായില്ല.'));
                return;
            }
        }
        // switching away: stop what the old link did
        if (p && wasReceive && mode !== 'receive' && p.share && F) F.leave(p.share);
        if (p && p.link === 'share' && p.code && F && F.revokeCode) F.revokeCode(p.code).catch(() => {});   // older "Share" members
        const fields = { name, relation: rel, icon, link: mode === 'receive' ? 'receive' : '', code: '', share: mode === 'receive' ? shareId : '' };
        if (p) NxPeople.update(p.id, fields);
        else { const id = NxPeople.add(fields); NxPeople.update(id, { link: fields.link, code: '', share: fields.share }); NxPeople.setActive(id); }
        close(); applyPageTexts(); renderIssues();
    });
}

function renderIssues() {
    renderPeople();
    const grid = document.getElementById('issueGrid');
    // Someone who shares with you from their OWN account: their issues live in their account, not here.
    // You can't add issues for them; you see their doses, reports and alerts live instead.
    const cur = window.NxPeople && NxPeople.current();
    const addBtn = document.getElementById('addIssueBtn');
    if (cur && cur.link === 'receive') {
        const ml = localStorage.getItem('neutrixLang') === 'Malayalam';
        const who = esc(cur.name || (ml ? 'ഇവർ' : 'They'));
        addBtn.hidden = true;
        document.getElementById('issueCountBadge').textContent = '';
        document.getElementById('welcomeLine').innerHTML = ml
            ? `നിങ്ങൾ <span class="welcome-name">${who}</span>-നെ പരിചരിക്കുന്നു. അവരുടെ മെഡിക്കൽ പ്രശ്നങ്ങൾ അവരുടെ സ്വന്തം അക്കൗണ്ടിലാണ്.`
            : `You're looking after <span class="welcome-name">${who}</span>. Their medical issues stay in their own account.`;
        grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">
            <div class="empty-icon">📥</div>
            <h2>${esc(ml ? `${cur.name || 'ഇവർ'} അവരുടെ അക്കൗണ്ടിൽ നിന്ന് പങ്കിടുന്നു` : `${cur.name || 'They'} share from their own account`)}</h2>
            <p>${esc(ml ? 'അവരുടെ റിപ്പോർട്ടുകളും മരുന്നുകളും അവർ തന്നെ ചേർക്കുന്നു. ഇവിടെ നിങ്ങൾക്ക് അവരുടെ ഡോസുകളും റിപ്പോർട്ടുകളും അലേർട്ടുകളും തത്സമയം കാണാം.' : 'They add their own reports and medicines. Here you see their doses, reports and alerts live.')}</p>
            <a class="btn-success" href="caregiver.html" style="display:inline-block;text-decoration:none">🟢 ${esc(ml ? 'അവരുടെ ഡോസുകൾ, റിപ്പോർട്ടുകൾ (തത്സമയം)' : 'Their doses, reports and alerts (live)')}</a></div>`;
        return;
    }
    addBtn.hidden = false;
    applyWelcome();
    const issues = loadIssues().filter(i => (i.person || 'me') === personId()).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    const activeId = localStorage.getItem(ACTIVE_KEY);
    const today = dayKey(new Date());

    document.getElementById('issueCountBadge').textContent =
        issues.length === 1 ? tt('countOne') : tt('countMany', { n: issues.length });

    grid.innerHTML = '';

    if (issues.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.style.gridColumn = '1 / -1';
        empty.innerHTML = `
            <div class="empty-icon">🗂</div>
            <h2>${esc(tt('emptyTitle'))}</h2>
            <p>${esc(tt('emptyText'))}</p>`;
        const btn = document.createElement('button');
        btn.className = 'btn-success';
        btn.type = 'button';
        btn.textContent = tt('addBtn');
        btn.addEventListener('click', () => openModal());
        empty.appendChild(btn);
        grid.appendChild(empty);
        return;
    }

    issues.forEach(issue => {
        const cat = catById(issue.category);
        const report = issueData('neutrixReport', issue.id);
        const schedule = issueData('neutrixSchedule', issue.id);
        const meds = issueData('neutrix_meds', issue.id);

        const tags = [];
        if (issue.id === activeId) tags.push(`<span class="issue-tag last">${esc(tt('tagLast'))}</span>`);
        tags.push(report
            ? `<span class="issue-tag good">${esc(tt('tagSummary'))}</span>`
            : `<span class="issue-tag">${esc(tt('tagNoSummary'))}</span>`);
        const todayDoses = schedule ? dosesForDay(schedule, today) : [];
        if (todayDoses.length) {
            const ticks = (schedule.ticks && schedule.ticks[today]) || {};
            const done = todayDoses.filter(d => ticks[d.id]).length;
            tags.push(`<span class="issue-tag good">${esc(tt('tagDoses', { done, total: todayDoses.length }))}</span>`);
        }
        if (Array.isArray(meds) && meds.length) {
            tags.push(`<span class="issue-tag">${esc(tt('tagMeds', { n: meds.length }))}</span>`);
        }

        const metaParts = [catName(cat)];
        if (issue.startDate) {
            const [y, m, d] = issue.startDate.split('-').map(Number);
            const dateText = new Date(y, m - 1, d).toLocaleDateString(localeFor(), { day: 'numeric', month: 'short', year: 'numeric' });
            metaParts.push(tt('since', { date: dateText }));
        }
        if (issue.hospital) metaParts.push(issue.hospital);

        const card = document.createElement('div');
        card.className = 'issue-card' + (issue.id === activeId ? ' active' : '');
        card.innerHTML = `
            <div class="issue-top">
                <div class="issue-icon">${cat.icon}</div>
                <div style="min-width: 0;">
                    <div class="issue-title">${esc(issue.title)}</div>
                    <div class="issue-meta">${esc(metaParts.join(' · '))}</div>
                </div>
            </div>
            ${issue.notes ? `<div class="issue-notes">${esc(issue.notes)}</div>` : ''}
            <div class="issue-tags">${tags.join('')}</div>
            <div class="issue-actions">
                <button class="btn-primary open-btn" type="button">${esc(tt('open'))}</button>
                <button class="btn-secondary edit-btn" type="button">${esc(tt('edit'))}</button>
                <button class="btn-remove del-btn" type="button" title="${esc(tt('delTitle'))}">${esc(tt('del'))}</button>
            </div>`;

        card.querySelector('.open-btn').addEventListener('click', () => openIssue(issue.id));
        card.querySelector('.edit-btn').addEventListener('click', () => openModal(issue));

        // Two-step delete: first click asks, second click deletes
        const delBtn = card.querySelector('.del-btn');
        let armed = false;
        let timer = null;
        delBtn.addEventListener('click', () => {
            if (!armed) {
                armed = true;
                delBtn.textContent = tt('delConfirm');
                timer = setTimeout(() => {
                    armed = false;
                    delBtn.textContent = tt('del');
                }, 4000);
                return;
            }
            clearTimeout(timer);
            deleteIssue(issue.id);
        });

        grid.appendChild(card);
    });

    // "Add" card at the end of the grid
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'add-card';
    add.innerHTML = `<span class="plus">+</span><span>${esc(tt('addCard'))}</span>`;
    add.addEventListener('click', () => openModal());
    grid.appendChild(add);
}

// ---------- Actions ----------
function openIssue(id) {
    localStorage.setItem(ACTIVE_KEY, id);
    window.location.href = `index.html?issue=${encodeURIComponent(id)}`;
}

function deleteIssue(id) {
    saveIssues(loadIssues().filter(i => i.id !== id));

    // Remove every saved item that belongs to this issue
    const toRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.endsWith(`::${id}`)) toRemove.push(key);
    }
    toRemove.forEach(key => localStorage.removeItem(key));

    if (localStorage.getItem(ACTIVE_KEY) === id) localStorage.removeItem(ACTIVE_KEY);
    renderIssues();
}

// ---------- Add / edit modal ----------
const modal = document.getElementById('issueModal');
const form = document.getElementById('issueForm');
let editingId = null;

function openModal(issue = null) {
    if (!issue && window.NxPeople && (NxPeople.current() || {}).link === 'receive') return;   // their issues are in their own account
    editingId = issue ? issue.id : null;
    document.getElementById('modalTitle').textContent = tt(issue ? 'modalEdit' : 'modalAdd');
    document.getElementById('saveBtn').textContent = tt(issue ? 'saveEdit' : 'save');

    document.getElementById('fTitle').value = issue ? issue.title : '';
    document.getElementById('fCategory').value = issue ? issue.category : 'surgery';
    document.getElementById('fDate').value = issue ? (issue.startDate || '') : dayKey(new Date());
    document.getElementById('fHospital').value = issue ? (issue.hospital || '') : '';
    document.getElementById('fNotes').value = issue ? (issue.notes || '') : '';
    document.getElementById('fTitleError').classList.add('hidden');

    modal.classList.remove('hidden');
    setTimeout(() => document.getElementById('fTitle').focus(), 50);
}

function closeModal() {
    modal.classList.add('hidden');
    editingId = null;
}

form.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = document.getElementById('fTitle').value.trim();
    if (!title) {
        document.getElementById('fTitleError').classList.remove('hidden');
        document.getElementById('fTitle').focus();
        return;
    }

    const category = document.getElementById('fCategory').value;
    const fields = {
        title,
        category,
        icon: catById(category).icon,
        startDate: document.getElementById('fDate').value,
        hospital: document.getElementById('fHospital').value.trim(),
        notes: document.getElementById('fNotes').value.trim()
    };

    const issues = loadIssues();
    if (editingId) {
        const issue = issues.find(i => i.id === editingId);
        if (issue) Object.assign(issue, fields);
        saveIssues(issues);
        closeModal();
        renderIssues();
    } else {
        const issue = { id: newId(), createdAt: new Date().toISOString(), person: personId(), ...fields };
        issues.push(issue);
        saveIssues(issues);
        closeModal();
        openIssue(issue.id);   // go straight into the new issue's dashboard
    }
});

document.getElementById('cancelBtn').addEventListener('click', closeModal);
modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('hidden')) closeModal();
});
document.getElementById('addIssueBtn').addEventListener('click', () => openModal());


// ---------- Language ----------
document.addEventListener('neutrix:langchange', () => {
    applyPageTexts();
    renderIssues();
    if (!modal.classList.contains('hidden')) {
        document.getElementById('modalTitle').textContent = tt(editingId ? 'modalEdit' : 'modalAdd');
        document.getElementById('saveBtn').textContent = tt(editingId ? 'saveEdit' : 'save');
    }
});

applyPageTexts();
renderIssues();
