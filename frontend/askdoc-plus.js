// =====================================================
// askdoc-plus.js: Ask Doctor, made easier and smarter.
//  • 3 clear steps (What's wrong → How you feel → Your questions) with a progress bar
//  • One-tap topic chips (new symptom, medicine question, side effect, test results, wound/pain, BP/sugar, follow-up)
//  • Symptom chips + "add from my symptom diary"; suggested questions for the topic, using your own medicines
//  • Your latest home readings (BP, sugar, pulse, oxygen, temperature, weight) can be added to the message
//  • Danger words → "don't wait for an email" with 108 / 112 / Distress
//  • Send by email (as before), WhatsApp, or copy
// Works on top of the page's own message builder (briefing.html).
// =====================================================
(function () {
    const form = document.getElementById('briefForm');
    if (!form || window.NxAskDoc) return;
    const ml = () => window.neutrixLang === 'Malayalam';
    const L = (en, m) => (ml() && m ? m : en);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const $ = id => document.getElementById(id);
    const concern = $('mainConcern'), symptoms = $('briefSymptoms'), questions = $('questions');
    let topic = '';

    const TOPICS = [
        ['symptom', '🤒', 'New symptom', 'പുതിയ ലക്ഷണം', 'I have a new symptom since discharge that I would like you to check.'],
        ['medicine', '💊', 'Medicine question', 'മരുന്ന് സംശയം', 'I have a question about my medicines.'],
        ['side', '😣', 'Side effect', 'പാർശ്വഫലം', 'I think I may be having a side effect from one of my medicines.'],
        ['tests', '🧪', 'Test results', 'ടെസ്റ്റ് ഫലം', 'I have new test results and would like your advice on them.'],
        ['wound', '🩹', 'Wound or pain', 'മുറിവ് / വേദന', 'I am worried about my wound / pain.'],
        ['readings', '❤️', 'BP / sugar readings', 'BP / ഷുഗർ', 'My home BP / sugar readings have been out of the usual range.'],
        ['visit', '📅', 'Follow-up visit', 'ഫോളോ-അപ്പ്', 'I would like to confirm or change my follow-up visit.']
    ];
    const SYM = ['Chest pain', 'Breathlessness', 'Dizziness', 'Swelling in legs', 'Fever', 'Cough', 'Tiredness', 'Headache', 'Nausea', 'Pain at wound', 'Redness or discharge at wound', 'Poor sleep', 'Low mood', 'Palpitations'];
    const SYM_ML = ['നെഞ്ചുവേദന', 'ശ്വാസംമുട്ടൽ', 'തലകറക്കം', 'കാലിൽ നീര്', 'പനി', 'ചുമ', 'ക്ഷീണം', 'തലവേദന', 'ഓക്കാനം', 'മുറിവിൽ വേദന', 'മുറിവിൽ ചുവപ്പ് / പഴുപ്പ്', 'ഉറക്കക്കുറവ്', 'മനസ്സ് വിഷമം', 'നെഞ്ചിടിപ്പ്'];
    function meds() { try { return (window.NxCare ? NxCare.refills() : []).map(m => String(m.name).replace(/^\s*(tab|tablet|cap|capsule)\.?\s*/i, '')).slice(0, 4); } catch (e) { return []; } }
    function suggest() {
        const m = meds();
        const by = {
            symptom: ['Is this symptom expected during recovery?', 'Should I come in to be seen, or can I wait?', 'What signs mean I should go to the emergency room?'],
            medicine: [m[0] && `Can I take ${m[0]} with food, or on an empty stomach?`, 'What should I do if I miss a dose?', m[1] && `How long do I need to take ${m[1]}?`, 'Can I take a painkiller (like paracetamol) with my medicines?'],
            side: [m[0] && `Could ${m[0]} be causing this?`, 'Should I stop the medicine or keep taking it until I see you?', 'Is there another medicine I could take instead?'],
            tests: ['What do these results mean for my recovery?', 'Do any of my medicines need to change?', 'When should I repeat these tests?'],
            wound: ['Is this normal healing?', 'How should I clean and dress the wound?', 'When can I bathe normally?'],
            readings: ['What range should my BP / sugar be in?', 'Should my dose be changed?', 'How often should I check at home?'],
            visit: ['Can my follow-up visit be moved to another date?', 'Which tests should I do before the visit?', 'Should I bring anything to the visit?']
        };
        return (by[topic] || ['When can I return to normal activities (walking, work, driving)?', 'Is there any food I should avoid?', 'When is my next check-up?']).filter(Boolean);
    }
    function readings() {
        const all = ((window.storeGet && storeGet('neutrixTracker')) || []).filter(r => Date.now() - new Date(r.at).getTime() < 3 * 86400000);
        return all.slice(-4).map(r => {
            const p = [r.bp && `BP ${r.bp}`, r.sugar && `sugar ${r.sugar} mg/dL`, r.pulse && `pulse ${r.pulse}/min`, r.spo2 && `oxygen ${r.spo2}%`, r.temp && `temp ${r.temp} °F`, r.weight && `weight ${r.weight} kg`].filter(Boolean);
            return p.length ? `- ${new Date(r.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}: ${p.join(', ')}` : '';
        }).filter(Boolean);
    }
    const DANGER = /chest pain|breathless|can'?t breathe|difficulty breathing|faint|unconscious|severe bleeding|blood in (stool|vomit)|slurred|face droop|weakness on one side|seizure|നെഞ്ചുവേദന|ശ്വാസംമുട്ടൽ|ബോധക്ഷയം/i;

    const css = `
    .ad-steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 0 0 16px; }
    .ad-steps div { position: relative; padding: 10px 12px 12px; border-radius: 14px; background: rgba(127, 127, 127, .07); font: 700 12.5px Inter, sans-serif; color: var(--text-secondary); }
    .ad-steps div b { display: block; font-size: 11px; letter-spacing: .06em; text-transform: uppercase; opacity: .7; }
    .ad-steps div::after { content: ''; position: absolute; left: 12px; right: 12px; bottom: 6px; height: 3px; border-radius: 99px; background: rgba(127, 127, 127, .2); }
    .ad-steps div.on { color: var(--text-primary); background: rgba(20, 184, 166, .1); } .ad-steps div.on::after { background: linear-gradient(90deg, #14b8a6, #6366f1); }
    .ad-steps div.done::after { background: #14b8a6; }
    .ad-chips { display: flex; flex-wrap: wrap; gap: 8px; margin: 2px 0 10px; }
    .ad-chip { display: inline-flex; align-items: center; gap: 6px; min-height: 38px; padding: 0 13px; border-radius: 99px; cursor: pointer; border: 1.5px solid var(--border-color, rgba(127,127,127,.3)); background: transparent; color: var(--text-primary); font: 700 13px Inter, sans-serif; }
    .ad-chip.on { border-color: #14b8a6; background: rgba(20, 184, 166, .12); }
    .ad-chip.q { border-style: dashed; font-weight: 600; text-align: left; }
    .ad-mini { display: inline-flex; align-items: center; gap: 6px; min-height: 34px; padding: 0 12px; border-radius: 10px; border: 0; cursor: pointer; background: rgba(99, 102, 241, .12); color: #4f46e5; font: 800 12.5px Inter, sans-serif; }
    [data-theme="dark"] .ad-mini { color: #a5b4fc; }
    .ad-danger { display: flex; gap: 12px; padding: 14px 16px; border-radius: 18px; margin: 0 0 14px; background: rgba(239, 68, 68, .1); border: 1.5px solid rgba(239, 68, 68, .4); color: var(--text-primary); animation: adIn .3s ease both; }
    @keyframes adIn { from { opacity: 0; transform: translateY(6px); } }
    .ad-danger p { margin: 2px 0 8px; font-size: 13.5px; line-height: 1.45; }
    .ad-danger a { display: inline-flex; align-items: center; gap: 6px; min-height: 38px; padding: 0 14px; margin: 0 6px 6px 0; border-radius: 12px; background: #dc2626; color: #fff; font-weight: 800; text-decoration: none; font-size: 13.5px; }
    .ad-read { margin: 6px 0 14px; padding: 12px 14px; border-radius: 14px; background: rgba(20, 184, 166, .07); border: 1px solid rgba(20, 184, 166, .25); font-size: 13px; color: var(--text-primary); }
    .ad-read pre { margin: 6px 0 0; white-space: pre-wrap; font: 600 12.5px/1.5 Inter, sans-serif; opacity: .85; }
    .ad-wa { background: #16a34a !important; color: #fff !important; border: 0 !important; }`;
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

    // steps
    const steps = document.createElement('div');
    steps.className = 'ad-steps';
    const hdr = form.querySelector('.card-header');
    hdr.insertAdjacentElement('afterend', steps);
    const danger = document.createElement('div');
    steps.insertAdjacentElement('afterend', danger);
    const tchips = document.createElement('div'); tchips.className = 'ad-chips';
    concern.insertAdjacentElement('beforebegin', tchips);
    const schips = document.createElement('div'); schips.className = 'ad-chips';
    symptoms.insertAdjacentElement('beforebegin', schips);
    const qchips = document.createElement('div'); qchips.className = 'ad-chips';
    questions.insertAdjacentElement('beforebegin', qchips);
    const read = document.createElement('div');
    $('briefIncludeReports').closest('label').insertAdjacentElement('beforebegin', read);

    function paintSteps() {
        const a = document.activeElement;
        const cur = a === questions || qchips.contains(a) ? 2 : a === symptoms || schips.contains(a) ? 1 : 0;
        const done = [!!concern.value.trim(), !!symptoms.value.trim(), !!questions.value.trim()];
        steps.innerHTML = [[L('What\'s wrong', 'എന്താണ് പ്രശ്നം')], [L('How you feel', 'എങ്ങനെ തോന്നുന്നു')], [L('Your questions', 'നിങ്ങളുടെ ചോദ്യങ്ങൾ')]]
            .map((s, i) => `<div class="${i === cur ? 'on' : ''}${done[i] ? ' done' : ''}"><b>${esc(L('Step', 'ഘട്ടം'))} ${i + 1}</b>${done[i] ? '✓ ' : ''}${esc(s[0])}</div>`).join('');
        const txt = concern.value + ' ' + symptoms.value;
        danger.innerHTML = DANGER.test(txt) ? `<div class="ad-danger"><span style="font-size:24px">🚨</span><div><b>${esc(L('Don\'t wait for an email', 'ഇമെയിലിനായി കാത്തിരിക്കരുത്'))}</b>
            <p>${esc(L('What you wrote can be an emergency. If it is happening now, call for help first.', 'നിങ്ങൾ എഴുതിയത് അടിയന്തരമാകാം. ഇപ്പോൾ സംഭവിക്കുന്നെങ്കിൽ ആദ്യം സഹായം വിളിക്കുക.'))}</p>
            <a href="tel:108">📞 108</a><a href="tel:112" style="background:#334155">📞 112</a><a href="distress.html" style="background:#7f1d1d">🔴 ${esc(L('Distress', 'ഡിസ്ട്രസ്'))}</a></div></div>` : '';
    }
    const has = (el, t) => el.value.toLowerCase().includes(t.toLowerCase());
    const add = (el, t, sep) => { if (has(el, t)) return; el.value = el.value.trim() ? el.value.trim() + (sep || '\n') + t : t; el.dispatchEvent(new Event('input')); };
    function render() {
        tchips.innerHTML = TOPICS.map(t => `<button type="button" class="ad-chip${topic === t[0] ? ' on' : ''}" data-t="${t[0]}">${t[1]} ${esc(L(t[2], t[3]))}</button>`).join('');
        schips.innerHTML = SYM.map((s, i) => `<button type="button" class="ad-chip${has(symptoms, s) ? ' on' : ''}" data-s="${i}">${esc(L(s, SYM_ML[i]))}</button>`).join('')
            + `<button type="button" class="ad-mini" data-diary="1">📔 ${esc(L('Add from my symptom diary', 'ലക്ഷണ ഡയറിയിൽ നിന്ന് ചേർക്കുക'))}</button>`;
        qchips.innerHTML = suggest().map((q, i) => `<button type="button" class="ad-chip q${has(questions, q) ? ' on' : ''}" data-q="${i}">＋ ${esc(q)}</button>`).join('');
        const r = readings();
        read.innerHTML = r.length ? `<label class="ad-read" style="display:block;cursor:pointer"><input type="checkbox" id="adReadings" checked> <b>📊 ${esc(L('Add my latest home readings', 'എന്റെ പുതിയ റീഡിംഗുകൾ ചേർക്കുക'))}</b><pre>${esc(r.join('\n'))}</pre></label>` : '';
        paintSteps();
    }
    form.addEventListener('click', e => {
        const t = e.target.closest('[data-t]'), s = e.target.closest('[data-s]'), q = e.target.closest('[data-q]'), d = e.target.closest('[data-diary]');
        if (t) { topic = t.dataset.t; const T = TOPICS.find(x => x[0] === topic); add(concern, T[4]); render(); concern.focus(); }
        if (s) { add(symptoms, SYM[+s.dataset.s], ', '); render(); }
        if (q) { add(questions, suggest()[+q.dataset.q]); render(); }
        if (d) {
            const diary = ((window.storeGet && storeGet('neutrixSymptoms')) || []).filter(x => Date.now() - new Date(x.at).getTime() < 3 * 86400000);
            if (!diary.length) { d.textContent = L('Nothing in your diary in the last 3 days', 'കഴിഞ്ഞ 3 ദിവസം ഡയറിയിൽ ഒന്നുമില്ല'); return; }
            diary.forEach(x => add(symptoms, `${x.symptoms.join(', ')} (${x.severity}${x.note ? ', ' + x.note : ''}) – ${new Date(x.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`));
            render();
        }
    });
    [concern, symptoms, questions].forEach(el => { el.addEventListener('input', paintSteps); el.addEventListener('focus', paintSteps); });

    // add readings to the finished message, and a WhatsApp button
    form.addEventListener('submit', () => setTimeout(() => {
        const box = $('copyMessageArea');
        const cb = $('adReadings');
        if (box && cb && cb.checked) {
            const r = readings();
            if (r.length && !box.value.includes('MY RECENT HOME READINGS')) box.value = box.value.replace(/\nThank you for your time\./, `\nMY RECENT HOME READINGS:\n${r.join('\n')}\n\nThank you for your time.`);
        }
        const acts = document.querySelector('#briefOutput .bb-actions');
        if (acts && !acts.querySelector('.ad-wa')) {
            const b = document.createElement('button');
            b.type = 'button'; b.className = 'btn-secondary ad-wa';
            b.textContent = '🟢 ' + L('Send on WhatsApp', 'വാട്സ്ആപ്പിൽ അയയ്ക്കുക');
            b.addEventListener('click', () => window.open('https://wa.me/?text=' + encodeURIComponent($('copyMessageArea').value), '_blank', 'noopener'));
            acts.appendChild(b);
        }
    }, 0));
    try {
        const pre = JSON.parse(sessionStorage.getItem('nxAskDocPrefill') || 'null');
        if (pre) { sessionStorage.removeItem('nxAskDocPrefill'); if (pre.concern) add(concern, pre.concern); if (pre.symptoms) add(symptoms, pre.symptoms); topic = 'wound'; }
    } catch (e) {}
    render();
    document.addEventListener('neutrix:langchange', render);
    window.NxAskDoc = { render };
})();
