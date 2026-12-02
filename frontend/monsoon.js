// =====================================================
// monsoon.js: "Monsoon mode", a complete second design for Neutrix.
// Standard = no class (the current design). Monsoon = html.nx-monsoon (styles in monsoon.css).
// Saved on this device (localStorage nxLook) and applied in <head> before paint.
//
// Builds the living sky behind every page while Monsoon is on:
//   drifting clouds, a rain canvas with depth + splashes, low fog,
//   storm lightning (dark mode), an optional rain-sound toggle (Web Audio, off by default),
//   a raindrop ripple wherever you tap, and a "rain curtain" wash when switching.
// window.NxLook = { get, set(look, {toast}), toggle }
// =====================================================
(function () {
    const KEY = 'nxLook', SOUND_KEY = 'nxRainSound';
    const root = document.documentElement;
    const read = () => { try { return localStorage.getItem(KEY) === 'monsoon' ? 'monsoon' : 'standard'; } catch (e) { return 'standard'; } };
    const ml = () => (window.neutrixLang || (function () { try { return localStorage.getItem('neutrixLang'); } catch (e) { return ''; } })()) === 'Malayalam';
    const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isOn = () => root.classList.contains('nx-monsoon');
    const dark = () => root.getAttribute('data-theme') === 'dark';

    // ---------- Fonts (only fetched once Monsoon is used) ----------
    let fontsIn = false;
    function fonts() {
        if (fontsIn) return; fontsIn = true;
        const l = document.createElement('link');
        l.rel = 'stylesheet';
        l.href = 'https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght,SOFT,WONK@0,9..144,300..700,0..100,0..1;1,9..144,300..700,0..100,0..1&family=Manrope:wght@400..800&display=swap';
        document.head.appendChild(l);
    }

    function apply(look) {
        root.classList.toggle('nx-monsoon', look === 'monsoon');
        if (look === 'monsoon') fonts();
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) {
            if (!meta.dataset.std) meta.dataset.std = meta.content;
            meta.content = look === 'monsoon' ? (dark() ? '#040e0d' : '#c9dcd6') : meta.dataset.std;
        }
        if (document.body) scene(look === 'monsoon');
    }

    // =====================================================
    // The living sky
    // =====================================================
    let el = null, cv = null, ctx = null, drops = [], splashes = [], raf = 0, last = 0, W = 0, H = 0, dpr = 1, boltT = 0;
    function build() {
        if (el) return;
        el = document.createElement('div');
        el.id = 'mzScene';
        el.setAttribute('aria-hidden', 'true');
        el.innerHTML = '<div class="mz-sky"></div><div class="mz-cloud c3"></div><div class="mz-cloud c2"></div><canvas></canvas><div class="mz-cloud c1"></div><div class="mz-flash"></div><div class="mz-fog"></div>';
        document.body.prepend(el);
        cv = el.querySelector('canvas');
        ctx = cv.getContext('2d');
        addEventListener('resize', size, { passive: true });
        document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else if (isOn()) start(); });
        soundBtn();
    }
    function size() {
        if (!cv) return;
        dpr = Math.min(devicePixelRatio || 1, 1.5);
        W = innerWidth; H = innerHeight;
        cv.width = W * dpr; cv.height = H * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        seed();
    }
    function seed() {
        const n = Math.round((dark() ? 0.00016 : 0.00009) * W * H) + 30;
        drops = Array.from({ length: Math.min(n, 320) }, () => newDrop(true));
    }
    function newDrop(anywhere) {
        const z = Math.random();                 // depth: 0 far, 1 near
        return { x: Math.random() * (W + 200) - 100, y: anywhere ? Math.random() * H : -20 - Math.random() * 120,
            z, len: 10 + z * 22, sp: 420 + z * 780, w: 0.6 + z * 1.1 };
    }
    function frame(t) {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t;
        ctx.clearRect(0, 0, W, H);
        const wind = 0.16 + Math.sin(t / 5000) * 0.05;
        const col = dark() ? '170, 225, 235' : '50, 100, 110';
        ctx.lineCap = 'round';
        for (const d of drops) {
            d.y += d.sp * dt; d.x -= d.sp * wind * dt;
            if (d.y > H - 6 - (1 - d.z) * 60) {
                if (d.z > 0.55 && splashes.length < 90) splashes.push({ x: d.x, y: d.y, r: 1, a: 0.5 * d.z });
                Object.assign(d, newDrop(false));
                continue;
            }
            const a = (dark() ? 0.18 : 0.16) + d.z * (dark() ? 0.32 : 0.26);
            ctx.strokeStyle = `rgba(${col}, ${a})`;
            ctx.lineWidth = d.w;
            ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.len * wind, d.y - d.len); ctx.stroke();
        }
        for (let i = splashes.length - 1; i >= 0; i--) {
            const s = splashes[i];
            s.r += 26 * dt; s.a -= 0.9 * dt;
            if (s.a <= 0) { splashes.splice(i, 1); continue; }
            ctx.strokeStyle = `rgba(${col}, ${s.a})`; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.ellipse(s.x, s.y, s.r * 1.8, s.r * 0.45, 0, 0, Math.PI * 2); ctx.stroke();
        }
        if (dark() && t > boltT) { if (boltT) lightning(); boltT = t + 9000 + Math.random() * 16000; }
    }
    function start() { if (!raf && cv && !calm()) { last = 0; raf = requestAnimationFrame(frame); } }
    function stop() { cancelAnimationFrame(raf); raf = 0; }
    function scene(on) {
        if (on) { build(); size(); start(); }
        else if (el) { stop(); ctx && ctx.clearRect(0, 0, W, H); rainSound(false, true); }
    }

    // ---------- Lightning: flash + a jagged bolt (+ thunder if rain sound is on) ----------
    function lightning() {
        if (!el || calm()) return;
        const x = 10 + Math.random() * 80;
        const flash = el.querySelector('.mz-flash');
        flash.style.setProperty('--fx', x + '%');
        flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
        let p = 'M80 0', cx = 80, cy = 0;
        while (cy < 380) { cx += (Math.random() - 0.5) * 50; cy += 18 + Math.random() * 30; p += ` L${cx.toFixed(0)} ${cy.toFixed(0)}`; }
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 160 400');
        svg.setAttribute('class', 'mz-bolt');
        svg.style.left = `calc(${x}% - 80px)`;
        svg.innerHTML = `<path d="${p}" fill="none" stroke="#eaf8ff" stroke-width="2.2" stroke-linejoin="round"/>`;
        el.insertBefore(svg, el.querySelector('.mz-fog'));
        requestAnimationFrame(() => svg.classList.add('go'));
        setTimeout(() => svg.remove(), 700);
        if (audio && soundOn) setTimeout(thunder, 500 + Math.random() * 1400);
    }

    // =====================================================
    // Rain sound (generated, nothing downloaded). Off until the person taps it.
    // =====================================================
    let audio = null, rainNode = null, rainGain = null, soundOn = false, sBtn = null;
    function noiseBuffer(sec, brown) {
        const b = audio.createBuffer(1, audio.sampleRate * sec, audio.sampleRate), d = b.getChannelData(0);
        let last = 0;
        for (let i = 0; i < d.length; i++) {
            const w = Math.random() * 2 - 1;
            if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
        }
        return b;
    }
    function rainSound(on, silent) {
        soundOn = !!on;
        try { localStorage.setItem(SOUND_KEY, soundOn ? '1' : '0'); } catch (e) {}
        if (silent) { soundOn = false; }
        if (sBtn) {
            sBtn.setAttribute('aria-pressed', soundOn);
            sBtn.querySelector('b').textContent = soundOn ? (ml() ? 'മഴ ശബ്ദം ഓൺ' : 'Rain sound on') : (ml() ? 'മഴ ശബ്ദം' : 'Rain sound');
        }
        if (!soundOn) { if (rainGain && audio) rainGain.gain.setTargetAtTime(0, audio.currentTime, 0.3); return; }
        try {
            audio = audio || new (window.AudioContext || window.webkitAudioContext)();
            audio.resume();
            if (!rainNode) {
                rainNode = audio.createBufferSource(); rainNode.buffer = noiseBuffer(3, false); rainNode.loop = true;
                const hp = audio.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 400;
                const lp = audio.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000;
                const bed = audio.createBufferSource(); bed.buffer = noiseBuffer(4, true); bed.loop = true;
                const bedG = audio.createGain(); bedG.gain.value = 0.5;
                rainGain = audio.createGain(); rainGain.gain.value = 0;
                rainNode.connect(hp).connect(lp).connect(rainGain);
                bed.connect(bedG).connect(rainGain);
                rainGain.connect(audio.destination);
                rainNode.start(); bed.start();
            }
            rainGain.gain.setTargetAtTime(0.09, audio.currentTime, 0.6);
        } catch (e) {}
    }
    function thunder() {
        try {
            const s = audio.createBufferSource(); s.buffer = noiseBuffer(3, true);
            const lp = audio.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 160;
            const g = audio.createGain(); const n = audio.currentTime;
            g.gain.setValueAtTime(0, n); g.gain.linearRampToValueAtTime(0.5, n + 0.15); g.gain.exponentialRampToValueAtTime(0.001, n + 2.8);
            s.connect(lp).connect(g).connect(audio.destination); s.start(); s.stop(n + 3);
        } catch (e) {}
    }
    function soundBtn() {
        sBtn = document.createElement('button');
        sBtn.type = 'button';
        sBtn.className = 'mz-sound';
        sBtn.setAttribute('aria-pressed', 'false');
        sBtn.innerHTML = '<span class="mz-eq" aria-hidden="true"><i></i><i></i><i></i></span><b></b>';
        sBtn.addEventListener('click', () => rainSound(!soundOn));
        document.body.appendChild(sBtn);
        rainSound(false, true);
        document.addEventListener('neutrix:langchange', () => rainSound(soundOn, !soundOn));
    }

    // =====================================================
    // Switching
    // =====================================================
    function toast(look) {
        document.querySelectorAll('.mz-toast').forEach(t => t.remove());
        const t = document.createElement('div');
        t.className = 'mz-toast';
        t.setAttribute('role', 'status');
        const on = look === 'monsoon';
        t.innerHTML = '<span></span><button type="button"></button>';
        t.querySelector('span').textContent = on
            ? (ml() ? '🌧️ മൺസൂൺ മോഡ് ഓൺ' : '🌧️ Monsoon mode is on')
            : (ml() ? '☀️ സ്റ്റാൻഡേർഡ് ഡിസൈൻ' : '☀️ Back to Standard design');
        const b = t.querySelector('button');
        b.textContent = on ? (ml() ? 'സ്റ്റാൻഡേർഡിലേക്ക്' : 'Switch back') : (ml() ? 'പഴയപടി' : 'Undo');
        b.addEventListener('click', () => set(on ? 'standard' : 'monsoon', { toast: false }));
        document.body.appendChild(t);
        setTimeout(() => t.remove(), 5000);
    }

    function set(look, opts) {
        look = look === 'monsoon' ? 'monsoon' : 'standard';
        try { localStorage.setItem(KEY, look); } catch (e) {}
        const go = () => apply(look);
        if (look === 'monsoon') fonts();
        if (document.startViewTransition && !calm()) {
            root.classList.add('mz-wash');
            const vt = document.startViewTransition(go);
            vt.finished.finally(() => root.classList.remove('mz-wash'));
        } else go();
        document.dispatchEvent(new CustomEvent('neutrix:look', { detail: { look } }));
        if (!opts || opts.toast !== false) toast(look);
    }

    // Before paint: just the class. Scene once <body> exists.
    apply(read());
    if (!document.body) document.addEventListener('DOMContentLoaded', () => apply(read()));
    window.NxLook = { get: read, set, toggle: () => set(read() === 'monsoon' ? 'standard' : 'monsoon') };

    addEventListener('storage', e => { if (e.key === KEY) apply(read()); });
    new MutationObserver(() => { if (isOn()) { apply('monsoon'); if (cv) seed(); } })
        .observe(root, { attributes: true, attributeFilter: ['data-theme'] });

    // Raindrop ripple where you tap
    addEventListener('pointerdown', e => {
        if (!isOn() || calm() || (e.pointerType === 'mouse' && e.button !== 0)) return;
        ['', ' r2'].forEach(c => {
            const d = document.createElement('span');
            d.className = 'mz-drop' + c;
            d.style.left = e.clientX + 'px';
            d.style.top = e.clientY + 'px';
            document.body.appendChild(d);
            setTimeout(() => d.remove(), 900);
        });
    }, { passive: true });
})();
