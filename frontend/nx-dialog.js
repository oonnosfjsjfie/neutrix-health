// =====================================================
// nx-dialog.js: Neutrix's own pop-up for "Are you sure?" and short notices, instead of the browser's grey box
// ("neutrix-health.onrender.com says…"). Light/dark, every language (the DOM translator translates it), keyboard
// friendly. Loaded on every page by nx-i18n.js.
//   await NxDialog.confirm({ title, text, ok, cancel, danger, icon })  → true / false
//   await NxDialog.alert({ title, text, icon })
// =====================================================
(function () {
    if (window.NxDialog) return;
    const ml = () => { try { return (window.neutrixLang || localStorage.getItem('neutrixLang')) === 'Malayalam'; } catch (e) { return false; } };
    const L = (en, m) => (ml() ? m : en);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const css = `
    .nxd-wrap { position: fixed; inset: 0; z-index: 10700; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(8, 12, 24, .58); backdrop-filter: blur(3px); animation: nxdF .18s ease both; }
    @keyframes nxdF { from { opacity: 0; } }
    .nxd { width: min(420px, 100%); border-radius: 22px; padding: 22px 20px 18px; background: #fff; color: #10222a; text-align: center;
        box-shadow: 0 30px 70px rgba(0, 0, 0, .45); font-family: Inter, system-ui, sans-serif; animation: nxdI .26s cubic-bezier(.2, .9, .3, 1.2) both; }
    [data-theme="dark"] .nxd { background: #161d2b; color: #f3f4f6; box-shadow: 0 30px 70px rgba(0, 0, 0, .7), 0 0 0 1px rgba(255, 255, 255, .08); }
    @keyframes nxdI { from { opacity: 0; transform: translateY(12px) scale(.96); } }
    .nxd .ic { width: 60px; height: 60px; margin: 0 auto 10px; display: grid; place-items: center; font-size: 30px; border-radius: 19px; background: rgba(20, 184, 166, .13); }
    .nxd.danger .ic { background: rgba(220, 38, 38, .12); }
    .nxd h3 { margin: 0 0 6px; font: 800 19px/1.3 Inter, system-ui, sans-serif; color: inherit; }
    .nxd p { margin: 0; font-size: 14.5px; line-height: 1.5; opacity: .8; }
    .nxd .row { display: flex; gap: 10px; margin-top: 18px; flex-wrap: wrap; }
    .nxd .row button { flex: 1 1 130px; min-height: 46px; border-radius: 13px; cursor: pointer; font: 800 14.5px Inter, system-ui, sans-serif; border: 1.5px solid rgba(127, 127, 127, .3); background: transparent; color: inherit; }
    .nxd .row button.ok { border: 0; color: #fff; background: linear-gradient(135deg, #14b8a6, #0f766e); }
    .nxd.danger .row button.ok { background: linear-gradient(135deg, #ef4444, #b91c1c); box-shadow: 0 8px 20px rgba(220, 38, 38, .3); }
    html.nx-elder .nxd .row button { min-height: 56px; font-size: 17px; }`;
    function show(o, two) {
        if (!document.getElementById('nxdCss')) { const s = document.createElement('style'); s.id = 'nxdCss'; s.textContent = css; document.head.appendChild(s); }
        return new Promise(resolve => {
            const w = document.createElement('div');
            w.className = 'nxd-wrap';
            w.innerHTML = `<div class="nxd${o.danger ? ' danger' : ''}" role="alertdialog" aria-modal="true" aria-labelledby="nxdT">
                <div class="ic" aria-hidden="true">${esc(o.icon || (o.danger ? '⚠️' : two ? '❓' : 'ℹ️'))}</div>
                ${o.title ? `<h3 id="nxdT">${esc(o.title)}</h3>` : ''}${o.text ? `<p>${esc(o.text)}</p>` : ''}
                <div class="row">${two ? `<button type="button" data-v="0">${esc(o.cancel || L('Cancel', 'റദ്ദാക്കുക'))}</button>` : ''}
                <button type="button" class="ok" data-v="1">${esc(o.ok || (two ? L('Yes', 'അതെ') : L('OK', 'ശരി')))}</button></div></div>`;
            const done = v => { removeEventListener('keydown', key, true); w.remove(); resolve(v); };
            const key = e => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } };
            addEventListener('keydown', key, true);
            w.addEventListener('click', e => { if (e.target === w) return done(false); const b = e.target.closest('button[data-v]'); if (b) done(b.dataset.v === '1'); });
            document.body.appendChild(w);
            w.querySelector(two ? 'button[data-v="0"]' : 'button.ok').focus();
        });
    }
    const norm = o => (typeof o === 'string' ? { text: o } : (o || {}));
    window.NxDialog = { confirm: o => show(norm(o), true), alert: o => show(norm(o), false) };
})();
