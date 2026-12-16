// =====================================================
// nx-settings.js: the Settings page (settings.html; from the menu under your picture and More in the app).
// Everything in one place, using the same switches as everywhere else (changing it here = changing it there):
// look & language, safety & easy mode (nx-safety.js), reminders & alerts, people & sharing, privacy, about.
// =====================================================
(function () {
    const ml = () => window.neutrixLang === 'Malayalam';
    const L = (en, m) => (ml() && m ? m : en);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const raw = Storage.prototype.getItem;
    const get = k => { try { return raw.call(localStorage, k); } catch (e) { return null; } };

    const css = `
    .nxst { font-family: Inter, system-ui, sans-serif; color: var(--text-primary, #10222a); }
    .nxst-hero { position: relative; overflow: hidden; padding: 26px 24px; border-radius: 28px; margin: 0 0 18px; color: #fff;
        background: radial-gradient(120% 140% at 100% 0%, rgba(255,255,255,.16), transparent 55%), linear-gradient(135deg, #0f766e, #4338ca); box-shadow: 0 18px 40px rgba(67,56,202,.25); }
    .nxst-hero h1 { margin: 0; font: 800 clamp(26px, 4vw, 34px)/1.1 var(--mx-font, Inter, system-ui, sans-serif); color: #fff; }
    .nxst-hero p { margin: 6px 0 0; opacity: .9; font-size: 15px; color: #fff; }
    .nxst-hero .gear { position: absolute; right: -12px; top: -22px; font-size: 120px; opacity: .18; animation: nxstSpin 40s linear infinite; pointer-events: none; }
    @keyframes nxstSpin { to { transform: rotate(360deg); } }
    .nxst-jump { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; margin: 0 0 16px; padding-bottom: 2px; }
    .nxst-jump a { flex: none; padding: 9px 14px; border-radius: 99px; background: var(--card-bg, #fff); border: 1.5px solid var(--border-color, rgba(127,127,127,.22)); color: inherit; text-decoration: none; font-weight: 700; font-size: 13.5px; white-space: nowrap; }
    .nxst-sec { margin: 0 0 18px; padding: 18px; border-radius: 24px; background: var(--card-bg, #fff); border: 1px solid var(--border-color, rgba(127,127,127,.2)); scroll-margin-top: 90px; }
    .nxst-sec > h2 { margin: 0 0 12px; font: 800 18px/1.2 Inter, system-ui, sans-serif; color: inherit; display: flex; align-items: center; gap: 10px; }
    .nxst-sec > h2 .ic { width: 40px; height: 40px; border-radius: 13px; display: grid; place-items: center; font-size: 22px; background: linear-gradient(135deg, rgba(20,184,166,.18), rgba(99,102,241,.18)); }
    .nxst-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 12px 0; border-top: 1px solid var(--border-color, rgba(127,127,127,.16)); }
    .nxst-row:first-of-type { border-top: 0; }
    .nxst-row b { display: block; font-size: 15px; } .nxst-row small { display: block; opacity: .7; font-size: 12.5px; line-height: 1.4; margin-top: 2px; }
    .nxst-chips { display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-end; }
    .nxst-chip { min-height: 40px; padding: 0 14px; border-radius: 99px; border: 1.5px solid var(--border-color, rgba(127,127,127,.3)); background: transparent; color: inherit; font: 700 13.5px Inter, system-ui, sans-serif; cursor: pointer; }
    .nxst-chip.on { border-color: #14b8a6; background: rgba(20,184,166,.14); }
    .nxst-sw { width: 54px; height: 32px; border-radius: 99px; background: rgba(127,127,127,.4); position: relative; border: 0; cursor: pointer; transition: background .3s; flex: none; }
    .nxst-sw::after { content: ''; position: absolute; top: 3px; left: 3px; width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: 0 2px 5px rgba(0,0,0,.3); transition: transform .3s cubic-bezier(.2, .9, .3, 1.4); }
    .nxst-sw[aria-checked="true"] { background: linear-gradient(135deg, #14b8a6, #6366f1); } .nxst-sw[aria-checked="true"]::after { transform: translateX(22px); }
    .nxst-btn { min-height: 42px; padding: 0 16px; border-radius: 13px; border: 1.5px solid var(--border-color, rgba(127,127,127,.3)); background: transparent; color: inherit; font: 700 13.5px Inter, system-ui, sans-serif; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
    .nxst-btn.pri { border: 0; color: #fff; background: linear-gradient(135deg, #14b8a6, #6366f1); }
    .nxst-links { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; }
    .nxst-link { display: flex; align-items: center; gap: 12px; padding: 14px; border-radius: 18px; border: 1.5px solid var(--border-color, rgba(127,127,127,.22)); text-decoration: none; color: inherit; transition: transform .15s, border-color .2s; background: transparent; cursor: pointer; font: inherit; text-align: left; }
    .nxst-link:hover { transform: translateY(-2px); border-color: #14b8a6; }
    .nxst-link .e { font-size: 26px; } .nxst-link b { display: block; font-size: 14.5px; } .nxst-link small { display: block; opacity: .7; font-size: 12px; }
    .nxst-ok { color: #16a34a; font-weight: 800; } .nxst-no { color: #d97706; font-weight: 800; }
    #nxstSafety .nxs-card { margin: 0; padding: 0; background: none; border: 0; }
    #nxstSafety .nxs-card > h3 { display: none; }
    @media (max-width: 560px) { .nxst-row { grid-template-columns: 1fr; } .nxst-chips { justify-content: flex-start; } }
    @media (prefers-reduced-motion: reduce) { .nxst * { animation: none !important; transition: none !important; } }`;

    function draw(box) {
        const lang = window.NxLang ? NxLang.current() : (get('neutrixLang') === 'Malayalam' ? 'Malayalam' : 'English');
        const langs = window.NxLang ? NxLang.LANGS : [{ id: 'English', name: 'English' }, { id: 'Malayalam', name: 'മലയാളം' }];
        const dark = document.documentElement.getAttribute('data-theme') === 'dark';
        const monsoon = !!(window.NxLook && NxLook.get() === 'monsoon');
        const easy = !!(window.NxExtras && NxExtras.readable.on());
        const app = !!(window.NxNative && NxNative.isApp && NxNative.isApp());
        const speak = app && NxNative.speak && NxNative.speak.available;
        const notif = 'Notification' in window ? Notification.permission : 'unsupported';
        const sw = (key, on, label) => `<button type="button" class="nxst-sw" role="switch" aria-checked="${on}" data-st="${key}" aria-label="${esc(label)}"></button>`;
        const row = (title, sub, ctrl) => `<div class="nxst-row"><div><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div><div>${ctrl}</div></div>`;
        const link = (href, e, t, sub, attr = '') => `<a class="nxst-link" href="${href}" ${attr}><span class="e" aria-hidden="true">${e}</span><span><b>${esc(t)}</b><small>${esc(sub)}</small></span></a>`;
        box.innerHTML = `<div class="nxst">
            <section class="nxst-hero"><span class="gear" aria-hidden="true">⚙️</span><h1>${esc(L('Settings', 'ക്രമീകരണങ്ങൾ'))}</h1>
                <p>${esc(L('Everything about how Neutrix looks, keeps you safe and reminds you, in one place.', 'Neutrix എങ്ങനെ കാണണം, സുരക്ഷ, ഓർമ്മപ്പെടുത്തലുകൾ: എല്ലാം ഒരിടത്ത്.'))}</p></section>
            <nav class="nxst-jump" aria-label="${esc(L('Sections', 'ഭാഗങ്ങൾ'))}">
                <a href="#stAcct">👤 ${esc(L('Account', 'അക്കൗണ്ട്'))}</a><a href="#stLook">🎨 ${esc(L('Look & language', 'രൂപവും ഭാഷയും'))}</a>${window.NxAssistant && NxAssistant.prefs ? `<a href="#stEmma">✨ Emma</a>` : ''}<a href="#stSafe">🛟 ${esc(L('Safety & easy mode', 'സുരക്ഷ'))}</a>
                <a href="#stAlerts">🔔 ${esc(L('Reminders & alerts', 'ഓർമ്മപ്പെടുത്തലുകൾ'))}</a><a href="#stPeople">🤝 ${esc(L('People & sharing', 'ആളുകൾ'))}</a>
                <a href="#stPrivacy">🔒 ${esc(L('Privacy & data', 'സ്വകാര്യത'))}</a><a href="#stHelp">🎧 ${esc(L('Help', 'സഹായം'))}</a><a href="#stAbout">ℹ️ ${esc(L('About', 'വിവരം'))}</a></nav>

            <section class="nxst-sec" id="stAcct"><h2><span class="ic" aria-hidden="true">👤</span>${esc(L('Account', 'അക്കൗണ്ട്'))}</h2><div id="nxstAcct"><div class="nxst-row"><div><small>${esc(L('Loading…', 'ലോഡ് ചെയ്യുന്നു…'))}</small></div></div></div></section>

            <section class="nxst-sec" id="stLook"><h2><span class="ic" aria-hidden="true">🎨</span>${esc(L('Look & language', 'രൂപവും ഭാഷയും'))}</h2>
                ${row(L('Language', 'ഭാഷ'), L('The whole app, Emma and spoken reminders.', 'മുഴുവൻ ആപ്പും എമ്മയും.'),
                    `<div class="nxst-chips" translate="no">${langs.map(l => `<button type="button" class="nxst-chip${l.id === lang ? ' on' : ''}" data-lang="${esc(l.id)}" aria-pressed="${l.id === lang}">${esc(l.name)}</button>`).join('')}</div>`)}
                ${row(L('Theme', 'തീം'), '', `<div class="nxst-chips"><button type="button" class="nxst-chip${!dark ? ' on' : ''}" data-theme-set="light">☀️ ${esc(L('Light', 'ലൈറ്റ്'))}</button><button type="button" class="nxst-chip${dark ? ' on' : ''}" data-theme-set="dark">🌙 ${esc(L('Dark', 'ഡാർക്ക്'))}</button></div>`)}
                ${window.NxLook ? row(L('🌧️ Monsoon mode', '🌧️ മൺസൂൺ മോഡ്'), L('A rainy-day design with sky, rain and soft sound.', 'മഴക്കാല ഡിസൈൻ.'), sw('monsoon', monsoon, 'Monsoon')) : ''}
                ${window.NxExtras ? row(L('🔤 Easy reading', '🔤 എളുപ്പത്തിൽ വായിക്കാൻ'), L('Bigger text, more space between lines, a dyslexia-friendly font (English).', 'വലിയ അക്ഷരം, കൂടുതൽ ഇടം.'), sw('easy', easy, 'Easy reading')) : ''}
                ${row(L('🎨 Dashboard design', '🎨 ഡാഷ്ബോർഡ് ഡിസൈൻ'), L('Standard, Today first, Today + tools, Grouped.', 'ഡാഷ്ബോർഡിന്റെ രൂപം.'), `<a class="nxst-btn" href="index.html#designs">${esc(L('Choose', 'തിരഞ്ഞെടുക്കുക'))} →</a>`)}
            </section>

            ${window.NxAssistant && NxAssistant.prefs ? (() => { const ep = NxAssistant.prefs(); const EN = { English: 'English', Malayalam: 'മലയാളം', Hindi: 'हिन्दी', Tamil: 'தமிழ்' };
              return `<section class="nxst-sec" id="stEmma"><h2><span class="ic" aria-hidden="true">✨</span>${esc(L('Emma, your assistant', 'എമ്മ, നിങ്ങളുടെ സഹായി'))}</h2>
                ${row(L('Emma’s language', 'എമ്മയുടെ ഭാഷ'), L('What Emma listens for and speaks. The rest of Neutrix keeps its own language.', 'എമ്മ കേൾക്കുന്നതും സംസാരിക്കുന്നതുമായ ഭാഷ.'),
                    `<div class="nxst-chips" translate="no">${NxAssistant.languages().map(l => `<button type="button" class="nxst-chip${l === ep.lang ? ' on' : ''}" data-emma-lang="${l}" aria-pressed="${l === ep.lang}">${EN[l] || l}</button>`).join('')}</div>`)}
                ${row(L('🔊 Speak answers out loud', '🔊 ഉത്തരങ്ങൾ ഉറക്കെ'), L('Emma reads her answers to you.', 'എമ്മ ഉത്തരം വായിച്ചുതരും.'), sw('emma-voice', ep.voice, 'Speak answers'))}
                ${row(L('📖 Detailed answers', '📖 വിശദമായ ഉത്തരങ്ങൾ'), L('Longer explanations instead of one or two sentences.', 'ഒന്നോ രണ്ടോ വാക്യത്തിന് പകരം വിശദമായി.'), sw('emma-detail', ep.detail, 'Detailed answers'))}
                ${row(L('🔠 Bigger text in Emma', '🔠 എമ്മയിൽ വലിയ അക്ഷരം'), '', sw('emma-big', ep.big, 'Bigger text'))}
                ${row(L('🎙️ Talk to Emma', '🎙️ എമ്മയോട് സംസാരിക്കുക'), L('Tap the mic, then say “Hey Emma” before what you need. It works in all four languages.', 'മൈക്ക് അമർത്തി “ഹേ എമ്മ” എന്ന് പറയുക.'), `<button type="button" class="nxst-btn pri" data-st-act="emma">✨ ${esc(L('Open Emma', 'എമ്മ തുറക്കുക'))}</button>`)}
              </section>`; })() : ''}

            <section class="nxst-sec" id="stSafe"><h2><span class="ic" aria-hidden="true">🛟</span>${esc(L('Safety & easy mode', 'സുരക്ഷയും എളുപ്പ മോഡും'))}</h2><div id="nxstSafety"></div></section>

            <section class="nxst-sec" id="stAlerts"><h2><span class="ic" aria-hidden="true">🔔</span>${esc(L('Reminders & alerts', 'ഓർമ്മപ്പെടുത്തലുകളും അലേർട്ടുകളും'))}</h2>
                ${app ? '' : row(L('Notifications on this device', 'ഈ ഉപകരണത്തിലെ അറിയിപ്പുകൾ'),
                    notif === 'granted' ? L('On: medicine reminders and family alerts arrive even when Neutrix is closed.', 'ഓൺ: ആപ്പ് അടച്ചാലും അറിയിപ്പുകൾ വരും.') : notif === 'denied' ? L('Blocked. Allow notifications for this site in your browser settings (the lock icon next to the address).', 'തടഞ്ഞിരിക്കുന്നു. ബ്രൗസർ സെറ്റിങ്സിൽ അനുവദിക്കുക.') : L('Off: turn on to get reminders and Distress alarms.', 'ഓഫ്: ഓണാക്കുക.'),
                    notif === 'granted' ? `<span class="nxst-ok">✓ ${esc(L('On', 'ഓൺ'))}</span>` : notif === 'denied' ? `<span class="nxst-no">${esc(L('Blocked', 'തടഞ്ഞു'))}</span>` : notif === 'unsupported' ? '' : `<button type="button" class="nxst-btn pri" data-st-act="notif">${esc(L('Turn on', 'ഓണാക്കുക'))}</button>`)}
                ${speak ? row(L('🗣️ Spoken reminders', '🗣️ ഉറക്കെ പറയുന്ന ഓർമ്മപ്പെടുത്തൽ'), L('Your phone says which medicines to take, in your language.', 'ഏത് മരുന്ന് കഴിക്കണമെന്ന് ഫോൺ പറയും.'),
                    `<div class="nxst-chips">${sw('speak', NxNative.speak.on(), 'Spoken reminders')}<button type="button" class="nxst-btn" data-st-act="hear">🔊 ${esc(L('Hear it', 'കേൾക്കുക'))}</button></div>`) : ''}
                ${row(L('🧪 Test notification', '🧪 പരീക്ഷണ അറിയിപ്പ്'), L('See and hear how an alert looks.', 'ഒരു അലേർട്ട് എങ്ങനെയെന്ന് കാണുക.'), `<button type="button" class="nxst-btn" data-st-act="test">${esc(L('Send me one', 'ഒന്ന് അയയ്ക്കുക'))}</button>`)}
                ${row(L('🌦️ Weather & air alerts', '🌦️ കാലാവസ്ഥ, വായു അലേർട്ടുകൾ'), L('Heat, rain and bad air for your town, once a day.', 'നിങ്ങളുടെ നഗരത്തിന്.'), `<a class="nxst-btn" href="care.html#careEnv">${esc(L('Set my town', 'നഗരം'))} →</a>`)}
            </section>

            <section class="nxst-sec" id="stPeople"><h2><span class="ic" aria-hidden="true">🤝</span>${esc(L('People & sharing', 'ആളുകളും പങ്കിടലും'))}</h2>
                <div class="nxst-links">
                    ${link('trusted.html', '🤝', L('Trusted people', 'വിശ്വസ്തർ'), L('Your circle, Distress alerts, share your health', 'നിങ്ങളുടെ വലയം'))}
                    ${link('parent.html', '👨‍👩‍👧', L('Parental controls', 'രക്ഷാകർതൃ നിയന്ത്രണം'), L('For children under 18: what they can use, and how they are doing', '18 വയസ്സിൽ താഴെയുള്ള കുട്ടികൾക്ക്'))}
                    ${link('refills.html', '🛒', L('Refills', 'റീഫിൽ'), L('Re-order medicines before they run out', 'മരുന്ന് തീരുന്നതിന് മുമ്പ് ഓർഡർ'))}
                    ${link('family.html', '👨‍👩‍👧', L('Family Sharing', 'കുടുംബ പങ്കിടൽ'), L('Who can see what, codes, stop sharing', 'ആര് എന്ത് കാണുന്നു'))}
                    ${link('issues.html', '👵', L('Family members', 'കുടുംബാംഗങ്ങൾ'), L('Whose health you look after', 'ആരുടെ ആരോഗ്യം'))}
                    ${link('caregiver.html', '👀', L('Looking after', 'ശ്രദ്ധിക്കുന്നവർ'), L('Health others share with you', 'മറ്റുള്ളവർ പങ്കിട്ടത്'))}
                </div></section>

            <section class="nxst-sec" id="stPrivacy"><h2><span class="ic" aria-hidden="true">🔒</span>${esc(L('Privacy & data', 'സ്വകാര്യതയും ഡാറ്റയും'))}</h2>
                <div class="nxst-links">
                    ${window.NxPerms && !app ? `<button type="button" class="nxst-link" data-st-act="perms"><span class="e" aria-hidden="true">📍</span><span><b>${esc(L('Permissions', 'അനുമതികൾ'))}</b><small>${esc(L('Notifications, location, camera, microphone', 'അറിയിപ്പ്, ലൊക്കേഷൻ, ക്യാമറ, മൈക്ക്'))}</small></span></button>` : ''}
                    ${link('privacy.html', '🗂️', L('Your data', 'നിങ്ങളുടെ ഡാറ്റ'), L('See, download or delete everything', 'കാണുക, ഡൗൺലോഡ്, ഡിലീറ്റ്'))}
                    ${link('privacy-policy.html', '📜', L('Privacy policy', 'സ്വകാര്യതാ നയം'), L('How Neutrix keeps your data safe', 'ഡാറ്റ എങ്ങനെ സുരക്ഷിതം'))}
                    ${link('profile.html', '🩺', L('My patient profile', 'എന്റെ പ്രൊഫൈൽ'), L('Name, allergies, emergency contact', 'പേര്, അലർജി, അടിയന്തര ബന്ധം'))}
                </div></section>

            <section class="nxst-sec" id="stHelp"><h2><span class="ic" aria-hidden="true">🎧</span>${esc(L('Help', 'സഹായം'))}</h2>
                ${row(L('🧭 How Neutrix works', '🧭 Neutrix എങ്ങനെ'), L('A short guided tour with a sample patient.', 'ഒരു ചെറിയ ടൂർ.'), `<a class="nxst-btn" href="demo.html">▶️ ${esc(L('Take the tour', 'ടൂർ കാണുക'))}</a>`)}
                ${row(L('🆘 In an emergency', '🆘 അടിയന്തരാവസ്ഥയിൽ'), L('Distress alerts your trusted people; call 108 for an ambulance.', 'വിശ്വസ്തരെ അറിയിക്കും; ആംബുലൻസിന് 108.'), `<div class="nxst-chips"><a class="nxst-btn" href="distress.html">🆘 Distress</a><a class="nxst-btn" href="tel:108">📞 108</a></div>`)}
                ${window.NxFeedback ? row(L('Report a problem', 'പ്രശ്നം അറിയിക്കുക'), L('Something not working? Tell us and add a screenshot.', 'എന്തെങ്കിലും പ്രശ്നം? ഞങ്ങളെ അറിയിക്കുക.'), `<button type="button" class="nxst-btn" onclick="NxFeedback.openReport()">🚩 ${esc(L('Report', 'അറിയിക്കുക'))}</button>`) : ''}
            </section>

            <section class="nxst-sec" id="stAbout"><h2><span class="ic" aria-hidden="true">ℹ️</span>${esc(L('About', 'വിവരം'))}</h2>
                ${row('Neutrix Health', L('Explains your medical reports and helps you follow your care. Not a doctor.', 'റിപ്പോർട്ടുകൾ വിശദീകരിക്കുന്നു. ഡോക്ടർ അല്ല.'), `<span id="nxstVer" translate="no" style="opacity:.7;font-weight:700"></span>`)}
                ${row(L('Get the newest version', 'പുതിയ പതിപ്പ്'), L('Neutrix updates by itself; this checks now.', 'ഇപ്പോൾ പരിശോധിക്കുക.'), `<button type="button" class="nxst-btn" data-st-act="update">🔄 ${esc(L('Check for updates', 'അപ്ഡേറ്റ് നോക്കുക'))}</button>`)}
                ${window.NxFeedback ? row(L('Tell us what you think', 'അഭിപ്രായം അറിയിക്കുക'), '', `<div class="nxst-chips"><button type="button" class="nxst-btn" data-st-act="rate">⭐ ${esc(L('Rate', 'റേറ്റ്'))}</button><button type="button" class="nxst-btn" data-st-act="report">🐞 ${esc(L('Report a problem', 'പ്രശ്നം അറിയിക്കുക'))}</button></div>`) : ''}
            </section></div>`;
        fillAccount();
        const safe = box.querySelector('#nxstSafety');
        if (safe && window.NxSafety) NxSafety.card(safe);
        // version: the service worker's cache name (changes with every release)
        try { caches.keys().then(k => { const v = k.find(x => /^neutrix-v/.test(x)); const el = document.getElementById('nxstVer'); if (el && v) el.textContent = v.replace('neutrix-', ''); }); } catch (e) {}
    }

    // ---------- Account: who is signed in, verification, switch / sign out ----------
    async function fillAccount() {
        const box = document.getElementById('nxstAcct');
        if (!box) return;
        const cloud = window.NeutrixCloud;
        let user = null;
        try { if (cloud && cloud.configured) { await cloud.init(); user = await cloud.currentUser(); } } catch (e) {}
        const row = (title, sub, ctrl) => `<div class="nxst-row"><div><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div><div>${ctrl}</div></div>`;
        if (!user) {
            box.innerHTML = row(L('Not signed in', 'സൈൻ ഇൻ ചെയ്തിട്ടില്ല'), L('Sign in to keep your health safe in your account and use it on any device.', 'സൈൻ ഇൻ ചെയ്യുക.'),
                `<a class="nxst-btn pri" href="signin.html?next=settings.html">🔑 ${esc(L('Sign in', 'സൈൻ ഇൻ'))}</a>`);
            return;
        }
        const p = (cloud.cachedProfile && cloud.cachedProfile()) || {};
        const name = p.name || user.displayName || (user.email || '').split('@')[0];
        const admin = !!(cloud.isAdmin && cloud.isAdmin(user));
        const others = (cloud.accounts ? cloud.accounts() : []).filter(a => a.uid !== user.uid).length;
        const av = user.photoURL ? `<img src="${esc(user.photoURL)}" alt="" referrerpolicy="no-referrer" style="width:100%;height:100%;object-fit:cover">` : esc((name || '?').trim()[0].toUpperCase());
        box.innerHTML = `<div class="nxst-row"><div style="display:flex;align-items:center;gap:12px"><span style="width:48px;height:48px;border-radius:50%;flex-shrink:0;display:grid;place-items:center;overflow:hidden;font-weight:800;color:#fff;background:linear-gradient(135deg,#14b8a6,#6366f1)">${av}</span>
                <span style="min-width:0"><b>${esc(name)}</b><small style="overflow-wrap:anywhere">${esc(user.email || '')}${admin ? ' · Admin' : ''}</small></span></div>
                <div class="nxst-chips"><a class="nxst-btn" href="profile.html">🩺 ${esc(L('Profile', 'പ്രൊഫൈൽ'))}</a></div></div>
            <div id="nxstVerify">${row(L('Identity check', 'ഐഡന്റിറ്റി പരിശോധന'), L('Checking…', 'പരിശോധിക്കുന്നു…'), '')}</div>
            ${row(L('🔄 Switch account', '🔄 അക്കൗണ്ട് മാറുക'), others ? L(`${others} other account${others > 1 ? 's' : ''} on this device.`, `ഈ ഉപകരണത്തിൽ ${others} മറ്റ് അക്കൗണ്ട്.`) : L('Use another account on this device. Each account’s health stays separate.', 'മറ്റൊരു അക്കൗണ്ട് ഉപയോഗിക്കുക.'),
                `<button type="button" class="nxst-btn" data-st-act="switch">${esc(L('Switch', 'മാറുക'))}</button>`)}
            ${row(L('🚪 Sign out', '🚪 സൈൻ ഔട്ട്'), L('Your data is saved to your account first.', 'ഡാറ്റ ആദ്യം അക്കൗണ്ടിൽ സേവ് ചെയ്യും.'), `<button type="button" class="nxst-btn" data-st-act="signout">${esc(L('Sign out', 'സൈൻ ഔട്ട്'))}</button>`)}
            ${row(L('🗑️ Delete account', '🗑️ അക്കൗണ്ട് ഡിലീറ്റ്'), L('Download or delete everything Neutrix keeps about you.', 'എല്ലാം ഡൗൺലോഡ് / ഡിലീറ്റ്.'), `<a class="nxst-btn" href="privacy.html">${esc(L('Your data', 'നിങ്ങളുടെ ഡാറ്റ'))} →</a>`)}`;
        // identity check (Aadhaar + email)
        const vb = document.getElementById('nxstVerify');
        try {
            const r = await fetch((window.API_BASE || '') + '/api/verify/status', { method: 'POST', headers: { Authorization: 'Bearer ' + await user.getIdToken() } });
            const j = await r.json();
            if (!j.ok) throw new Error();
            const a = !!(j.people && j.people.me && j.people.me.aadhaar && j.people.me.aadhaar.verified), em = !!(j.email || j.phone);
            const tick = (ok, t) => `<span class="${ok ? 'nxst-ok' : 'nxst-no'}">${ok ? '✓' : '✗'} ${esc(t)}</span>`;
            vb.innerHTML = row(L('Identity check', 'ഐഡന്റിറ്റി പരിശോധന'),
                admin ? L('Admins don’t need to verify.', 'അഡ്മിന് ആവശ്യമില്ല.') : a && em ? L('Done. Your account is verified.', 'പൂർത്തിയായി.') : L('Needed to use Neutrix: Aadhaar and your email.', 'ആധാറും ഇമെയിലും ആവശ്യമാണ്.'),
                `<div class="nxst-chips">${tick(a, 'Aadhaar')} ${tick(em, L('Email', 'ഇമെയിൽ'))}${a && em ? '' : ` <a class="nxst-btn pri" href="profile.html#verify">${esc(L('Verify', 'സ്ഥിരീകരിക്കുക'))} →</a>`}</div>`);
        } catch (e) {
            vb.innerHTML = row(L('Identity check', 'ഐഡന്റിറ്റി പരിശോധന'), L('Couldn’t check right now (offline?).', 'ഇപ്പോൾ പരിശോധിക്കാനായില്ല.'), `<a class="nxst-btn" href="profile.html#verify">${esc(L('Open', 'തുറക്കുക'))} →</a>`);
        }
    }

    function toast(t) {
        const d = document.createElement('div');
        d.style.cssText = 'position:fixed;left:50%;bottom:calc(110px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:10300;background:#111827;color:#fff;padding:12px 18px;border-radius:14px;font:700 15px Inter,system-ui,sans-serif;max-width:calc(100vw - 32px);box-shadow:0 12px 30px rgba(0,0,0,.35)';
        d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 3500);
    }

    function boot() {
        const box = document.getElementById('setBox');
        if (!box) return;
        if (!document.getElementById('nxstCss')) { const s = document.createElement('style'); s.id = 'nxstCss'; s.textContent = css; document.head.appendChild(s); }
        draw(box);
        box.addEventListener('click', async e => {
            const el = e.target.closest('[data-emma-lang]');
            if (el && window.NxAssistant) { NxAssistant.setLang(el.dataset.emmaLang); draw(box); return; }
            const l = e.target.closest('[data-lang]');
            if (l) { if (window.NxLang && l.dataset.lang !== NxLang.current()) NxLang.set(l.dataset.lang); return; }
            const th = e.target.closest('[data-theme-set]');
            if (th) { if (typeof applyTheme === 'function') applyTheme(th.dataset.themeSet); else document.documentElement.setAttribute('data-theme', th.dataset.themeSet); draw(box); return; }
            const s = e.target.closest('[data-st]');
            if (s) {
                const on = s.getAttribute('aria-checked') !== 'true';
                if (s.dataset.st === 'monsoon' && window.NxLook) NxLook.set(on ? 'monsoon' : 'standard');
                if (s.dataset.st === 'easy' && window.NxExtras) NxExtras.readable.set(on);
                if (s.dataset.st === 'speak' && window.NxNative && NxNative.speak) NxNative.speak.set(on);
                if (s.dataset.st.startsWith('emma-') && window.NxAssistant) NxAssistant.setPref(s.dataset.st.slice(5), on);
                draw(box);
                return;
            }
            const a = e.target.closest('[data-st-act]');
            if (!a) return;
            const act = a.dataset.stAct;
            if (act === 'notif') {
                try { const r = await Notification.requestPermission(); if (r === 'granted' && window.NxWebPush) NxWebPush.setup && NxWebPush.setup(); } catch (x) {}
                draw(box);
            } else if (act === 'hear') { try { NxNative.speak.test(); } catch (x) {} }
            else if (act === 'test') {
                const title = L('🧪 Test notification', '🧪 പരീക്ഷണ അറിയിപ്പ്'), text = L('This is how Neutrix alerts look. All good!', 'Neutrix അലേർട്ടുകൾ ഇങ്ങനെയാണ്.');
                if (window.NxNotify) NxNotify.add({ id: 'test|' + Date.now(), level: 'good', title, text, issue: '' });
                try { if ('Notification' in window && Notification.permission === 'granted') { const reg = await navigator.serviceWorker.getRegistration(); if (reg) reg.showNotification(title, { body: text, icon: 'assets/neutrix-icon.png', tag: 'nx-test' }); else new Notification(title, { body: text }); } } catch (x) {}
            } else if (act === 'perms') { if (window.NxPerms) NxPerms.open(); }
            else if (act === 'update') {
                toast(L('Checking…', 'പരിശോധിക്കുന്നു…'));
                try { const reg = await navigator.serviceWorker.getRegistration(); if (reg) await reg.update(); } catch (x) {}
                setTimeout(() => location.reload(), 900);
            } else if (act === 'switch') { if (window.NxAccountMenu) NxAccountMenu.switchAccount(); }
            else if (act === 'signout') { if (window.NxAccountMenu) NxAccountMenu.signOut(); }
            else if (act === 'emma') { if (window.NxAssistant) NxAssistant.open(); }
            else if (act === 'rate' && window.NxFeedback) NxFeedback.openRating();
            else if (act === 'report' && window.NxFeedback) NxFeedback.openReport();
        });
        document.addEventListener('neutrix:look', () => draw(box));
        // open a section straight away (settings.html#stSafe)
        if (location.hash) setTimeout(() => { const t = document.querySelector(location.hash); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 500);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
