// =====================================================
// exercise-anim.js: moving pictures for every exercise.
// A friendly figure shows the movement on a loop (arm raises, shoulder rolls, marching, walking, sit-to-stand,
// knee extension, breathing, neck turns, ankle pumps, heel raises, wall push-ups, side bends, elbow bends...),
// picked from the exercise's camera move or its name. Also "Play along": the steps light up one by one with a
// beat, spoken aloud if voice is on, so people can follow without reading.
//   NxExAnim.figure(ex, { size: 'big' | 'small' })  → HTML
//   NxExAnim.kind(ex)                              → the animation's name
//   NxExAnim.playAlong(listEl, steps, { say, onEnd }) → { stop() }
// =====================================================
(function () {
    if (window.NxExAnim) return;
    const ml = () => window.neutrixLang === 'Malayalam';
    const L = (en, m) => (ml() && m ? m : en);

    // which animation: camera move first, then words in the name / steps
    const WORDS = [
        ['breathe', /breath|spiromet|inhal|exhal|lung|cough|ശ്വാസ/i],
        ['shoulder', /shoulder roll|shrug|shoulder circle|തോൾ/i],
        ['neck', /neck|head turn|chin tuck|കഴുത്ത്/i],
        ['ankle', /ankle|foot pump|toe point|calf pump|കണങ്കാൽ/i],
        ['heel', /heel raise|toe raise|calf raise|tip ?toe/i],
        ['wall', /wall push|push-?up/i],
        ['side', /side bend|lateral bend|trunk|twist|rotation/i],
        ['walk', /walk|stroll|treadmill|നടത്ത/i],
        ['march', /march|step in place|knee lift|high knee/i],
        ['sit', /sit.?to.?stand|chair stand|stand up|squat|കസേര/i],
        ['knee', /knee extension|leg straighten|quad|knee straight/i],
        ['elbow', /elbow|bicep|curl/i],
        ['arms', /arm raise|arm lift|overhead|reach|arm circle|കൈ/i],
        ['legraise', /leg raise|straight leg|hip/i],
        ['stretch', /stretch|yoga|relax|cool down|warm up/i]
    ];
    const BY_MOVE = { arm_raise: 'arms', elbow_bend: 'elbow', sit_to_stand: 'sit', knee_extension: 'knee', marching: 'march' };
    function kind(ex) {
        if (!ex) return 'stretch';
        const text = [ex.name_en, ex.name, ex.name_ml, ...(ex.steps_en || [])].filter(Boolean).join(' ');
        for (const [k, re] of WORDS.slice(0, 9)) if (re.test(ex.name_en || ex.name || '') ) return k;
        if (BY_MOVE[ex.move]) return BY_MOVE[ex.move];
        for (const [k, re] of WORDS) if (re.test(text)) return k;
        return 'stretch';
    }
    const CAPTION = {
        breathe: ['Breathe in… and slowly out', 'ശ്വാസം അകത്തേക്ക്… പതുക്കെ പുറത്തേക്ക്'],
        shoulder: ['Roll the shoulders up, back and down', 'തോളുകൾ മുകളിലേക്കും പിന്നിലേക്കും താഴേക്കും'],
        neck: ['Turn the head slowly, side to side', 'തല പതുക്കെ ഇരുവശത്തേക്കും'],
        ankle: ['Point the toes, then pull them up', 'കാൽവിരലുകൾ താഴേക്ക്, പിന്നെ മുകളിലേക്ക്'],
        heel: ['Rise onto the toes, then lower', 'കാൽവിരലുകളിൽ ഉയരുക, താഴുക'],
        wall: ['Bend the elbows toward the wall, push back', 'ചുമരിലേക്ക് കൈമുട്ട് മടക്കി തള്ളുക'],
        side: ['Lean gently to one side, then the other', 'ഒരു വശത്തേക്ക് ചരിയുക, പിന്നെ മറുവശത്തേക്ക്'],
        walk: ['Walk at an easy pace you can talk at', 'സംസാരിക്കാവുന്ന വേഗത്തിൽ നടക്കുക'],
        march: ['Lift one knee, then the other', 'ഒരു കാൽമുട്ട് ഉയർത്തുക, പിന്നെ മറ്റേത്'],
        sit: ['Stand up from the chair, sit back down slowly', 'കസേരയിൽ നിന്ന് എഴുന്നേറ്റ് പതുക്കെ ഇരിക്കുക'],
        knee: ['Straighten the knee, hold, lower', 'കാൽമുട്ട് നിവർത്തുക, പിടിക്കുക, താഴ്ത്തുക'],
        elbow: ['Bend the elbow up, then lower', 'കൈമുട്ട് മടക്കുക, താഴ്ത്തുക'],
        arms: ['Raise the arms up, then lower slowly', 'കൈകൾ ഉയർത്തുക, പതുക്കെ താഴ്ത്തുക'],
        legraise: ['Lift the straight leg, then lower', 'നിവർന്ന കാൽ ഉയർത്തുക, താഴ്ത്തുക'],
        stretch: ['Move gently, no pain, keep breathing', 'പതുക്കെ, വേദനയില്ലാതെ, ശ്വസിച്ചുകൊണ്ട്']
    };

    const css = `
    .exv { position: relative; border-radius: 22px; overflow: hidden; display: grid; place-items: center;
        background: radial-gradient(120% 90% at 50% 0%, rgba(20, 184, 166, .16), transparent 60%), linear-gradient(180deg, rgba(99, 102, 241, .07), rgba(20, 184, 166, .05));
        border: 1px solid rgba(20, 184, 166, .22); }
    .exv.big { min-height: 250px; padding: 10px 10px 44px; }
    .exv.small { width: 74px; height: 74px; border-radius: 18px; padding: 2px; }
    .exv svg { width: 100%; height: 100%; max-height: 250px; overflow: visible; }
    .exv.small svg { max-height: 70px; }
    .exv .cap { position: absolute; left: 10px; right: 10px; bottom: 10px; text-align: center; font: 700 13.5px/1.3 Inter, system-ui, sans-serif; color: var(--text-primary, #111); }
    .exv .cap b { display: inline-block; padding: 5px 12px; border-radius: 99px; background: var(--card-bg, #fff); box-shadow: 0 4px 14px rgba(0, 0, 0, .12); font-weight: 700; }
    .exv .beat { position: absolute; top: 10px; right: 12px; font: 800 12px Inter, system-ui, sans-serif; color: #0d9488; letter-spacing: .04em; }
    [data-theme="dark"] .exv .beat { color: #2dd4bf; }
    .exv .fig { stroke: #0f766e; stroke-width: 9; stroke-linecap: round; stroke-linejoin: round; fill: none; }
    [data-theme="dark"] .exv .fig { stroke: #5eead4; }
    .exv .skin { fill: #0f766e; } [data-theme="dark"] .exv .skin { fill: #5eead4; }
    .exv .prop { stroke: rgba(127, 127, 127, .55); stroke-width: 6; stroke-linecap: round; fill: none; }
    .exv .ground { stroke: rgba(127, 127, 127, .35); stroke-width: 4; stroke-dasharray: 14 12; }
    .exv .glow { fill: rgba(20, 184, 166, .18); }
    .exv g, .exv circle, .exv line, .exv path { transform-box: view-box; }
    .exv .ar { fill: none; stroke: #f59e0b; stroke-width: 4; stroke-linecap: round; opacity: .9; }
    @media (prefers-reduced-motion: reduce) { .exv * { animation-duration: 6s !important; } }

    /* --- arms up and down --- */
    .k-arms .ua-l { animation: exArmL 3.2s ease-in-out infinite; } .k-arms .ua-r { animation: exArmR 3.2s ease-in-out infinite; }
    @keyframes exArmL { 0%, 12% { transform: rotate(0); } 45%, 60% { transform: rotate(160deg); } 92%, 100% { transform: rotate(0); } }
    @keyframes exArmR { 0%, 12% { transform: rotate(0); } 45%, 60% { transform: rotate(-160deg); } 92%, 100% { transform: rotate(0); } }
    /* --- elbow curl --- */
    .k-elbow .fa-l, .k-elbow .fa-r { animation: exCurl 2.6s ease-in-out infinite; }
    .k-elbow .fa-r { animation-name: exCurlR; }
    @keyframes exCurl { 0%, 10% { transform: rotate(0); } 50%, 60% { transform: rotate(150deg); } 100% { transform: rotate(0); } }
    @keyframes exCurlR { 0%, 10% { transform: rotate(0); } 50%, 60% { transform: rotate(-150deg); } 100% { transform: rotate(0); } }
    /* --- shoulder rolls --- */
    .k-shoulder .shl { animation: exRoll 2.4s linear infinite; }
    @keyframes exRoll { 0% { transform: translate(0, 0); } 25% { transform: translate(0, -9px); } 50% { transform: translate(-5px, -4px); } 75% { transform: translate(0, 4px); } 100% { transform: translate(0, 0); } }
    .exv .ar { animation: exArPulse 2.4s ease-in-out infinite; }
    @keyframes exArPulse { 50% { opacity: .35; } }
    /* --- neck turns --- */
    .k-neck .head { animation: exNeck 4s ease-in-out infinite; }
    @keyframes exNeck { 0%, 100% { transform: rotate(0); } 25% { transform: rotate(-22deg); } 50% { transform: rotate(0); } 75% { transform: rotate(22deg); } }
    /* --- side bend --- */
    .k-side .upper { animation: exSide 4.4s ease-in-out infinite; }
    .k-side .ua-l { transform: rotate(170deg); } .k-side .ua-r { transform: rotate(-20deg); }
    @keyframes exSide { 0%, 100% { transform: rotate(0); } 30%, 40% { transform: rotate(14deg); } 70%, 80% { transform: rotate(-14deg); } }
    /* --- stretch (gentle reach) --- */
    .k-stretch .ua-l { animation: exReachL 5s ease-in-out infinite; } .k-stretch .ua-r { animation: exReachR 5s ease-in-out infinite; }
    @keyframes exReachL { 0%, 100% { transform: rotate(10deg); } 50% { transform: rotate(95deg); } }
    @keyframes exReachR { 0%, 100% { transform: rotate(-10deg); } 50% { transform: rotate(-95deg); } }
    /* --- breathing --- */
    .k-breathe .chest { animation: exChest 8s ease-in-out infinite; transform-origin: 100px 100px; }
    .k-breathe .glow { animation: exGlow 8s ease-in-out infinite; transform-origin: 100px 98px; }
    @keyframes exChest { 0%, 100% { transform: scale(1, 1); } 40%, 50% { transform: scale(1.12, 1.04); } }
    @keyframes exGlow { 0%, 100% { transform: scale(.55); opacity: .35; } 40%, 50% { transform: scale(1.25); opacity: .9; } }
    .k-breathe .ua-l { transform: rotate(8deg); } .k-breathe .ua-r { transform: rotate(-8deg); }
    /* --- marching --- */
    .k-march .th-l { animation: exThigh 1.6s ease-in-out infinite; } .k-march .th-r { animation: exThigh 1.6s ease-in-out -.8s infinite; }
    .k-march .sh-l { animation: exShin 1.6s ease-in-out infinite; } .k-march .sh-r { animation: exShin 1.6s ease-in-out -.8s infinite; }
    .k-march .ua-l { animation: exSwing 1.6s ease-in-out -.8s infinite; } .k-march .ua-r { animation: exSwing 1.6s ease-in-out infinite; }
    @keyframes exThigh { 0%, 100% { transform: rotate(0); } 25% { transform: rotate(-70deg); } 50% { transform: rotate(0); } }
    @keyframes exShin { 0%, 100% { transform: rotate(0); } 25% { transform: rotate(75deg); } 50% { transform: rotate(0); } }
    @keyframes exSwing { 0%, 100% { transform: rotate(0); } 25% { transform: rotate(-28deg); } 75% { transform: rotate(28deg); } }
    /* --- walking --- */
    .k-walk .th-l { animation: exStep 1.4s ease-in-out infinite; } .k-walk .th-r { animation: exStep 1.4s ease-in-out -.7s infinite; }
    .k-walk .sh-l { animation: exKnee 1.4s ease-in-out infinite; } .k-walk .sh-r { animation: exKnee 1.4s ease-in-out -.7s infinite; }
    .k-walk .ua-l { animation: exStep 1.4s ease-in-out -.7s infinite; } .k-walk .ua-r { animation: exStep 1.4s ease-in-out infinite; }
    .k-walk .ground { animation: exGround .7s linear infinite; }
    @keyframes exStep { 0%, 100% { transform: rotate(-24deg); } 50% { transform: rotate(24deg); } }
    @keyframes exKnee { 0%, 40%, 100% { transform: rotate(0); } 70% { transform: rotate(35deg); } }
    @keyframes exGround { to { stroke-dashoffset: 26; } }
    /* --- heel raise --- */
    .k-heel .body { animation: exHeel 2.2s ease-in-out infinite; }
    @keyframes exHeel { 0%, 15%, 100% { transform: translateY(0); } 45%, 65% { transform: translateY(-12px); } }
    .k-heel .ua-l { transform: rotate(35deg); } .k-heel .ua-r { transform: rotate(-35deg); }
    /* --- ankle pumps (sitting) and knee extension (sitting) --- */
    .k-ankle .foot-r { animation: exAnkle 1.6s ease-in-out infinite; }
    @keyframes exAnkle { 0%, 100% { transform: rotate(-30deg); } 50% { transform: rotate(25deg); } }
    .k-knee .sh-r { animation: exKneeX 3s ease-in-out infinite; }
    @keyframes exKneeX { 0%, 15%, 100% { transform: rotate(0); } 45%, 70% { transform: rotate(-82deg); } }
    /* --- sit to stand --- */
    .k-sit .body { animation: exSitBody 3.6s ease-in-out infinite; }
    .k-sit .th-l, .k-sit .th-r { animation: exSitThigh 3.6s ease-in-out infinite; }
    .k-sit .sh-l, .k-sit .sh-r { animation: exSitShin 3.6s ease-in-out infinite; }
    .k-sit .upper { animation: exSitLean 3.6s ease-in-out infinite; }
    @keyframes exSitBody { 0%, 10%, 100% { transform: translate(0, 38px); } 45%, 65% { transform: translate(0, 0); } }
    @keyframes exSitThigh { 0%, 10%, 100% { transform: rotate(-80deg); } 45%, 65% { transform: rotate(0); } }
    @keyframes exSitShin { 0%, 10%, 100% { transform: rotate(80deg); } 45%, 65% { transform: rotate(0); } }
    @keyframes exSitLean { 0%, 100% { transform: rotate(0); } 25% { transform: rotate(18deg); } 45%, 65% { transform: rotate(0); } }
    /* --- wall push-up --- */
    .k-wall .body { transform: rotate(14deg); transform-origin: 100px 214px; }
    .k-wall .ua-l, .k-wall .ua-r { transform: rotate(-75deg); }
    .k-wall .fa-l, .k-wall .fa-r { animation: exWall 2.4s ease-in-out infinite; }
    .k-wall .upper { animation: exWallLean 2.4s ease-in-out infinite; }
    @keyframes exWall { 0%, 100% { transform: rotate(0); } 50% { transform: rotate(70deg); } }
    @keyframes exWallLean { 0%, 100% { transform: translateX(0); } 50% { transform: translateX(10px); } }
    /* --- leg raise (standing, holding a chair) --- */
    .k-legraise .th-r { animation: exLeg 3s ease-in-out infinite; }
    @keyframes exLeg { 0%, 15%, 100% { transform: rotate(0); } 45%, 65% { transform: rotate(-40deg); } }
    .k-legraise .ua-l { transform: rotate(-30deg); }

    /* play-along steps */
    .steps-list.exs-cards { list-style: none; padding: 0; margin: 0; display: grid; gap: 10px; counter-reset: exs; }
    .steps-list.exs-cards li { counter-increment: exs; position: relative; display: flex; align-items: flex-start; gap: 12px; padding: 12px 14px; border-radius: 16px;
        background: rgba(127, 127, 127, .07); border: 1.5px solid transparent; transition: all .3s ease; line-height: 1.45; }
    .steps-list.exs-cards li::before { content: counter(exs); flex-shrink: 0; width: 30px; height: 30px; border-radius: 10px; display: grid; place-items: center;
        background: linear-gradient(135deg, #14b8a6, #6366f1); color: #fff; font: 800 14px Inter, sans-serif; }
    .steps-list.exs-cards li.now { border-color: #14b8a6; background: rgba(20, 184, 166, .12); transform: scale(1.02); box-shadow: 0 8px 22px rgba(20, 184, 166, .18); }
    .steps-list.exs-cards li.past { opacity: .55; }
    .steps-list.exs-cards li.past::before { content: '✓'; }
    .exs-play { display: inline-flex; align-items: center; gap: 8px; margin: 12px 0 2px; min-height: 42px; padding: 0 16px; border-radius: 12px; border: 0; cursor: pointer;
        background: linear-gradient(135deg, #14b8a6, #6366f1); color: #fff; font: 800 14px Inter, system-ui, sans-serif; box-shadow: 0 8px 18px rgba(99, 102, 241, .28); }
    .exs-play.on { background: #475569; box-shadow: none; }
    .ex-card-top .exv.small { margin: -4px 0 0 -4px; }`;
    function addCss() { if (document.getElementById('exvCss')) return; const s = document.createElement('style'); s.id = 'exvCss'; s.textContent = css; document.head.appendChild(s); }

    // Figure: viewBox 0 0 200 240. Joints: shoulders (86,66)/(114,66), hips (92,132)/(108,132), ground y=214.
    function arm(side) {
        const x = side === 'l' ? 86 : 114;
        return `<g class="ua-${side}" style="transform-origin:${x}px 66px"><line class="fig" x1="${x}" y1="66" x2="${x}" y2="100"/>
            <g class="fa-${side}" style="transform-origin:${x}px 100px"><line class="fig" x1="${x}" y1="100" x2="${x}" y2="132"/><circle class="skin" cx="${x}" cy="135" r="5.5"/></g></g>`;
    }
    function leg(side, seated) {
        const x = side === 'l' ? 93 : 107;
        // seated: thigh forward, shin down
        if (seated) return `<g class="th-${side}" style="transform-origin:${x}px 132px"><line class="fig" x1="${x}" y1="132" x2="${x + 44}" y2="132"/>
            <g class="sh-${side}" style="transform-origin:${x + 44}px 132px"><line class="fig" x1="${x + 44}" y1="132" x2="${x + 44}" y2="176"/>
            <g class="foot-${side}" style="transform-origin:${x + 44}px 176px"><line class="fig" x1="${x + 44}" y1="176" x2="${x + 58}" y2="176"/></g></g></g>`;
        return `<g class="th-${side}" style="transform-origin:${x}px 132px"><line class="fig" x1="${x}" y1="132" x2="${x}" y2="173"/>
            <g class="sh-${side}" style="transform-origin:${x}px 173px"><line class="fig" x1="${x}" y1="173" x2="${x}" y2="212"/><line class="fig" x1="${x}" y1="212" x2="${x + (side === 'l' ? -9 : 9)}" y2="212"/></g></g>`;
    }
    function svg(k) {
        const seated = k === 'ankle' || k === 'knee';
        const chair = k === 'sit' || seated
            ? `<path class="prop" d="M70 140 H118 M74 140 V214 M114 140 V214 M70 140 V92"/>` : '';
        const wall = k === 'wall' ? `<line class="prop" x1="168" y1="30" x2="168" y2="214"/>` : '';
        const rail = k === 'legraise' ? `<path class="prop" d="M40 120 H70 M44 120 V214 M66 120 V214"/>` : '';
        const arrows = k === 'shoulder' ? `<path class="ar" d="M126 70 a13 13 0 1 0 -6 -18 M120 52 l-1 -8 M120 52 l8 -2"/><path class="ar" d="M74 70 a13 13 0 1 1 6 -18 M80 52 l1 -8 M80 52 l-8 -2"/>`
            : k === 'neck' ? `<path class="ar" d="M74 14 Q100 0 126 14 M74 14 l3 -8 M74 14 l8 2 M126 14 l-3 -8 M126 14 l-8 2"/>` : '';
        const upper = `<g class="upper" style="transform-origin:100px 132px">
            ${k === 'breathe' ? '<circle class="glow" cx="100" cy="98" r="44"/>' : ''}
            <g class="chest"><line class="fig" x1="100" y1="62" x2="100" y2="132"/></g>
            <g class="head" style="transform-origin:100px 58px"><circle class="skin" cx="100" cy="38" r="17"/></g>
            <g class="shl"><line class="fig" x1="86" y1="66" x2="114" y2="66"/>${arm('l')}${arm('r')}</g>
            ${arrows}</g>`;
        const legs = seated ? `${leg('l', true)}${leg('r', true)}` : `${leg('l')}${leg('r')}`;
        const lift = seated ? 'transform="translate(-10 0)"' : '';
        return `<svg viewBox="0 0 200 240" aria-hidden="true">${wall}${rail}${chair}
            <line class="ground" x1="10" y1="217" x2="190" y2="217"/>
            <g ${lift}><g class="body" style="transform-origin:100px 214px"><line class="fig" x1="93" y1="132" x2="107" y2="132"/>${legs}${upper}</g></g></svg>`;
    }
    function figure(ex, o = {}) {
        addCss();
        const k = typeof ex === 'string' ? ex : kind(ex);
        const c = CAPTION[k] || CAPTION.stretch;
        return `<div class="exv ${o.size === 'small' ? 'small' : 'big'} k-${k}" role="img" aria-label="${L(c[0], c[1]).replace(/"/g, '')}">${svg(k)}${o.size === 'small' ? '' : `<div class="cap"><b>${L(c[0], c[1])}</b></div>`}</div>`;
    }

    // Steps light up one at a time (about 5 s each, longer for long steps), read aloud if `say` is given
    function playAlong(list, steps, o = {}) {
        addCss();
        const items = [...list.querySelectorAll('li')];
        let i = -1, t = null, stopped = false;
        const next = () => {
            if (stopped) return;
            if (i >= 0 && items[i]) { items[i].classList.remove('now'); items[i].classList.add('past'); }
            i++;
            if (i >= items.length) { stop(true); return; }
            items[i].classList.add('now');
            items[i].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            if (o.say) try { o.say(steps[i] || items[i].textContent); } catch (e) {}
            t = setTimeout(next, Math.max(4500, (steps[i] || '').split(/\s+/).length * 420));
        };
        function stop(done) {
            stopped = true; clearTimeout(t);
            items.forEach(li => li.classList.remove('now', 'past'));
            if (o.onEnd) o.onEnd(!!done);
        }
        next();
        return { stop: () => stop(false) };
    }

    window.NxExAnim = { figure, kind, playAlong, KINDS: Object.keys(CAPTION) };
})();
