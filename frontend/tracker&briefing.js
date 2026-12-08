// ==========================================
// 1. MODULE FOR: RECOVERY TRACKER LOGIC WITH TRIAGE
// ==========================================
const recoveryForm = document.getElementById('recoveryForm');
if (recoveryForm) {
    recoveryForm.addEventListener('submit', function(e) {
        e.preventDefault();
        
        const temp = document.getElementById('temp').value;
        const bp = document.getElementById('bp').value || "Not provided";
        const sugar = document.getElementById('sugar').value;
        const weight = document.getElementById('weight').value;
        const symptoms = document.getElementById('trackerSymptoms').value.trim() || "None";
        const meds = document.querySelector('input[name="medsRadio"]:checked').value;

        // --- Integrated Warning Signs Triage Execution ---
        let triageMessage = '';
        if (symptoms !== "None") {
            const danger_signs = [
                "chest pain",
                "difficulty breathing",
                "severe bleeding",
                "fainting",
                "unconscious",
                "severe stomach pain",
                "blood in stool",
                "high fever"
            ];

            const normalText = symptoms.toLowerCase();
            let matchesDanger = danger_signs.some(phrase => normalText.includes(phrase));

            if (matchesDanger) {
                triageMessage = `<div class="alert-danger" style="background-color:#f8d7da; color:#842029; padding:15px; border-radius:4px; font-weight:bold; margin-bottom:15px;">This Symptom may need urgent medical attention. Please contact your doctor or go to the nearest hospital.</div>`;
            } else {
                triageMessage = `<div class="alert-warning" style="background:#fff3cd; color:#664d03; padding:15px; border-radius:4px; margin-bottom:15px;">Please monitor the symptom. If it becomes worse, contact your doctor.</div>`;
            }
        }

        const summaryBox = document.getElementById('trackerSummary');
        summaryBox.innerHTML = `
            <div class="alert-success" style="background:#d1e7dd; color:#0f5132; padding:10px; border-radius:4px; margin-bottom:15px;">Recovery details saved successfully.</div>
            ${triageMessage}
            <h3> Today’s Recovery Summary</h3>
            <p><strong>Temperature:</strong> ${temp} °F</p>
            <p><strong>Blood Pressure:</strong> ${bp}</p>
            <p><strong>Blood Sugar:</strong> ${sugar} mg/dL</p>
            <p><strong>Weight:</strong> ${weight} kg</p>
            <p><strong>Symptoms:</strong> ${symptoms}</p>
            <p><strong>Medicines Taken:</strong> ${meds}</p>
        `;
        
        summaryBox.classList.remove('hidden');
    });
}


// Scrolls to the top after saving (used by the Save button in tracking.html)
function topFunction() {
  document.body.scrollTop = 0; // For Safari
  document.documentElement.scrollTop = 0; // For Chrome, Firefox, IE and Opera
}

// ---------- Health Connect card (Android app only): readings from a watch / BP machine come in by themselves ----------
(function () {
    const ML = () => window.neutrixLang === 'Malayalam';
    const L = (en, ml) => (ML() ? ml : en);
    async function paint() {
        const H = window.NxNative && NxNative.health;
        const form = document.getElementById('recoveryForm');
        if (!H || !H.available || !form) return;
        let box = document.getElementById('nxHealthCard');
        if (!box) {
            box = document.createElement('div');
            box.id = 'nxHealthCard';
            box.className = 'patient-card';
            box.style.cssText = 'margin-bottom:14px;padding:16px;border-radius:20px';
            form.parentNode.insertBefore(box, form);
        }
        const st = await H.status();
        if (!st || st.status === 'unsupported') { box.remove(); return; }
        const on = H.on() && st.status === 'ok' && st.granted !== false;
        const steps = H.steps();
        box.innerHTML = `<div style="display:flex;gap:10px;align-items:center"><span style="font-size:24px" aria-hidden="true">⌚</span>
            <b style="font-size:16px">${on ? L('Health Connect is on', 'Health Connect ഓണാണ്') : L('Bring readings in automatically', 'റീഡിംഗുകൾ തനിയെ കൊണ്ടുവരിക')}</b></div>
            <p style="margin:6px 0 12px;opacity:.8;font-size:13.5px;line-height:1.45">${on
                ? L('BP, sugar, weight, temperature and pulse from your watch or BP machine are added here by themselves.', 'വാച്ചിൽ നിന്നോ BP മെഷീനിൽ നിന്നോ BP, ഷുഗർ, ഭാരം, താപനില, പൾസ് തനിയെ ഇവിടെ ചേർക്കും.') + (steps != null ? ` 🚶 ${L('Steps today', 'ഇന്നത്തെ ചുവടുകൾ')}: ${steps}` : '')
                : st.status === 'missing' ? L('Install Health Connect (free, from Google) to bring in readings from your watch, BP machine or glucometer apps.', 'വാച്ച്, BP മെഷീൻ, ഗ്ലൂക്കോമീറ്റർ ആപ്പുകളിൽ നിന്ന് റീഡിംഗുകൾ കൊണ്ടുവരാൻ Health Connect (സൗജന്യം) ഇൻസ്റ്റാൾ ചെയ്യുക.')
                : L('Connect Health Connect and readings from your watch, BP machine or glucometer apps come in by themselves. Read only.', 'Health Connect ബന്ധിപ്പിച്ചാൽ വാച്ച്, BP മെഷീൻ, ഗ്ലൂക്കോമീറ്റർ ആപ്പുകളിലെ റീഡിംഗുകൾ തനിയെ വരും. വായിക്കാൻ മാത്രം.')}</p>
            <div style="display:flex;gap:8px;flex-wrap:wrap">${on
                ? `<button type="button" class="btn-primary" data-h="now">${L('Import now', 'ഇപ്പോൾ കൊണ്ടുവരിക')}</button><button type="button" class="btn-secondary" data-h="off">${L('Turn off', 'ഓഫ്')}</button>`
                : `<button type="button" class="btn-primary" data-h="connect">${st.status === 'missing' ? L('Get Health Connect', 'Health Connect നേടുക') : L('Connect Health Connect', 'Health Connect ബന്ധിപ്പിക്കുക')}</button>`}</div>
            <p class="hc-msg" aria-live="polite" style="margin:8px 0 0;font-size:13px"></p>`;
        box.onclick = async e => {
            const b = e.target.closest('[data-h]'); if (!b) return;
            const msg = box.querySelector('.hc-msg');
            b.disabled = true;
            if (b.dataset.h === 'connect') {
                const ok = await H.connect();
                msg.textContent = ok ? L('Connected. New readings will come in by themselves.', 'ബന്ധിപ്പിച്ചു. പുതിയ റീഡിംഗുകൾ തനിയെ വരും.')
                    : st.status === 'missing' ? L('After installing Health Connect, come back and tap Connect.', 'Health Connect ഇൻസ്റ്റാൾ ചെയ്ത ശേഷം തിരിച്ചു വന്ന് Connect അമർത്തുക.')
                    : L('Not allowed. You can allow it in the Health Connect app.', 'അനുവദിച്ചില്ല. Health Connect ആപ്പിൽ അനുവദിക്കാം.');
                if (ok) setTimeout(() => location.reload(), 1200); else b.disabled = false;
            } else if (b.dataset.h === 'now') {
                const n = await H.sync(true);
                msg.textContent = n ? L(`${n} new reading${n > 1 ? 's' : ''} added.`, `${n} പുതിയ റീഡിംഗ് ചേർത്തു.`) : L('No new readings.', 'പുതിയ റീഡിംഗുകൾ ഇല്ല.');
                if (n) setTimeout(() => location.reload(), 1200); else b.disabled = false;
            } else { H.off(); paint(); }
        };
    }
    const go = () => setTimeout(paint, 600);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(paint, 800); });
})();
