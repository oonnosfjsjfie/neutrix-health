// =====================================================
// monsoon.js: "Monsoon mode", a second design for the whole site.
// Standard = no class (the current design). Monsoon = html.nx-monsoon (styles in monsoon.css).
// The choice is saved on this device (localStorage nxLook) and applied in <head> before paint.
// window.NxLook = { get, set(look, {toast}), toggle }
// =====================================================
(function () {
    const KEY = 'nxLook';
    const root = document.documentElement;
    const read = () => { try { return localStorage.getItem(KEY) === 'monsoon' ? 'monsoon' : 'standard'; } catch (e) { return 'standard'; } };
    const ml = () => (window.neutrixLang || (function () { try { return localStorage.getItem('neutrixLang'); } catch (e) { return ''; } })()) === 'Malayalam';

    function apply(look) {
        root.classList.toggle('nx-monsoon', look === 'monsoon');
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) {
            if (!meta.dataset.std) meta.dataset.std = meta.content;
            meta.content = look === 'monsoon' ? (root.getAttribute('data-theme') === 'dark' ? '#06140f' : '#0b2621') : meta.dataset.std;
        }
    }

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
        const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (document.startViewTransition && !calm) document.startViewTransition(go); else go();
        document.dispatchEvent(new CustomEvent('neutrix:look', { detail: { look } }));
        if (!opts || opts.toast !== false) toast(look);
    }

    apply(read());
    window.NxLook = { get: read, set, toggle: () => set(read() === 'monsoon' ? 'standard' : 'monsoon') };

    // Other tabs follow
    addEventListener('storage', e => { if (e.key === KEY) apply(read()); });
    // Keep the phone status-bar colour right when dark mode changes
    new MutationObserver(() => apply(read())).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

    // A raindrop ripple where you tap
    addEventListener('pointerdown', e => {
        if (!root.classList.contains('nx-monsoon') || e.pointerType === 'mouse' && e.button !== 0) return;
        const d = document.createElement('span');
        d.className = 'mz-drop';
        d.style.left = e.clientX + 'px';
        d.style.top = e.clientY + 'px';
        document.body.appendChild(d);
        setTimeout(() => d.remove(), 650);
    }, { passive: true });
})();
