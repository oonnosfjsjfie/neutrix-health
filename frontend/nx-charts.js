// =====================================================
// nx-charts.js — small SVG charts for the chat ("show me a chart of my BP")
// The AI answers with a ```chart {json}``` block; NxCharts.render(spec) turns it into an SVG.
// spec: { type: 'line'|'bar'|'pie', title, unit, labels: [...], series: [{ name, values: [...] }] }
// =====================================================
(function () {
    const COLORS = ['#7c3aed', '#0ea5e9', '#f59e0b', '#16a34a', '#e11d48', '#64748b'];
    const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const num = v => (v === null || v === undefined || v === '' || isNaN(Number(v))) ? null : Number(v);

    function niceMax(v) {
        if (v <= 0) return 1;
        const p = Math.pow(10, Math.floor(Math.log10(v)));
        const n = v / p;
        return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
    }
    function fmt(v) { return Math.abs(v) >= 100 || Number.isInteger(v) ? String(Math.round(v)) : v.toFixed(1); }

    function legend(series) {
        if (series.length < 2) return '';
        return `<div class="nxc-legend">${series.map((s, i) => `<span><i style="background:${COLORS[i % COLORS.length]}"></i>${esc(s.name)}</span>`).join('')}</div>`;
    }

    function axisChart(spec, kind) {
        const labels = (spec.labels || []).map(String);
        const series = (spec.series || []).map(s => ({ name: s.name || '', values: (s.values || []).map(num) })).filter(s => s.values.some(v => v !== null));
        if (!labels.length || !series.length) return null;
        const W = 340, H = 200, L = 40, R = 10, T = 12, B = 34;
        const all = series.flatMap(s => s.values).filter(v => v !== null);
        let lo = Math.min(...all), hi = Math.max(...all);
        if (kind === 'bar') lo = Math.min(0, lo);
        else { const pad = (hi - lo) * 0.15 || Math.abs(hi) * 0.1 || 1; lo = lo - pad; hi = hi + pad; if (Math.min(...all) >= 0) lo = Math.max(0, lo); }
        const top = kind === 'bar' ? niceMax(hi) : hi;
        const y = v => T + (H - T - B) * (1 - (v - lo) / ((top - lo) || 1));
        const n = labels.length;
        const step = (W - L - R) / n;
        const xMid = i => L + step * (i + 0.5);
        let g = '';
        // grid + y labels
        for (let k = 0; k <= 4; k++) {
            const v = lo + (top - lo) * k / 4;
            const yy = y(v);
            g += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" class="nxc-grid"/><text x="${L - 6}" y="${yy + 3}" text-anchor="end" class="nxc-axis">${fmt(v)}</text>`;
        }
        // x labels (skip some when crowded)
        const every = Math.ceil(n / 7);
        labels.forEach((lab, i) => {
            if (i % every && i !== n - 1) return;
            g += `<text x="${xMid(i)}" y="${H - B + 16}" text-anchor="middle" class="nxc-axis">${esc(lab.length > 9 ? lab.slice(0, 8) + '…' : lab)}</text>`;
        });
        if (kind === 'bar') {
            const bw = Math.max(4, (step * 0.7) / series.length);
            series.forEach((s, si) => s.values.forEach((v, i) => {
                if (v === null) return;
                const x = xMid(i) - (bw * series.length) / 2 + si * bw;
                const y0 = y(Math.max(0, lo)), y1 = y(v);
                g += `<rect x="${x}" y="${Math.min(y0, y1)}" width="${bw - 1}" height="${Math.max(1, Math.abs(y0 - y1))}" rx="2" fill="${COLORS[si % COLORS.length]}"><title>${esc(s.name)} ${esc(labels[i])}: ${fmt(v)}${esc(spec.unit ? ' ' + spec.unit : '')}</title></rect>`;
            }));
        } else {
            series.forEach((s, si) => {
                const c = COLORS[si % COLORS.length];
                let d = '', pen = false;
                s.values.forEach((v, i) => {
                    if (v === null) { pen = false; return; }
                    d += `${pen ? 'L' : 'M'}${xMid(i).toFixed(1)},${y(v).toFixed(1)} `;
                    pen = true;
                });
                g += `<path d="${d}" fill="none" stroke="${c}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
                s.values.forEach((v, i) => {
                    if (v === null) return;
                    g += `<circle cx="${xMid(i)}" cy="${y(v)}" r="3.5" fill="${c}"><title>${esc(s.name)} ${esc(labels[i])}: ${fmt(v)}${esc(spec.unit ? ' ' + spec.unit : '')}</title></circle>`;
                });
            });
        }
        return `<svg viewBox="0 0 ${W} ${H}" class="nxc-svg" role="img" aria-label="${esc(spec.title || 'Chart')}">${g}</svg>${legend(series)}`;
    }

    function pieChart(spec) {
        const labels = (spec.labels || []).map(String);
        const values = ((spec.series || [])[0] || {}).values || [];
        const items = labels.map((l, i) => ({ l, v: num(values[i]) })).filter(x => x.v && x.v > 0);
        const total = items.reduce((a, x) => a + x.v, 0);
        if (!items.length || !total) return null;
        const R = 70, C = 80;
        let a0 = -Math.PI / 2, g = '';
        items.forEach((it, i) => {
            const a1 = a0 + (it.v / total) * Math.PI * 2;
            const large = a1 - a0 > Math.PI ? 1 : 0;
            const p = (a) => `${(C + R * Math.cos(a)).toFixed(1)},${(C + R * Math.sin(a)).toFixed(1)}`;
            g += items.length === 1
                ? `<circle cx="${C}" cy="${C}" r="${R}" fill="${COLORS[i % COLORS.length]}"/>`
                : `<path d="M${C},${C} L${p(a0)} A${R},${R} 0 ${large} 1 ${p(a1)} Z" fill="${COLORS[i % COLORS.length]}"><title>${esc(it.l)}: ${fmt(it.v)}</title></path>`;
            a0 = a1;
        });
        const leg = items.map((it, i) => `<span><i style="background:${COLORS[i % COLORS.length]}"></i>${esc(it.l)}: ${fmt(it.v)} (${Math.round(it.v / total * 100)}%)</span>`).join('');
        return `<div class="nxc-pie"><svg viewBox="0 0 160 160" class="nxc-svg pie" role="img" aria-label="${esc(spec.title || 'Chart')}">${g}</svg><div class="nxc-legend col">${leg}</div></div>`;
    }

    // ---------- "Explain this chart" (#13) ----------
    // A plain-language explanation worked out from the chart's own numbers (no AI, so nothing is made up and it
    // works offline): which way it went, the highest and lowest, the biggest jump and, when the chart has dates,
    // how many medicine doses were missed in the 3 days before that jump. It never says what the numbers mean
    // medically: that stays with the doctor.
    const isMl = () => (window.neutrixLang || (function () { try { return Storage.prototype.getItem.call(localStorage, 'neutrixLang'); } catch (e) { return ''; } })()) === 'Malayalam';
    function missedBefore(iso) {
        try {
            if (!iso || !window.storeGet || !window.dosesForDay || !window.dayKey) return null;
            const sch = storeGet('neutrixSchedule');
            if (!sch) return null;
            const end = new Date(iso);
            if (isNaN(end)) return null;
            let missed = 0, due = 0;
            const ticksAll = sch.ticks || {};
            for (let i = 1; i <= 3; i++) {
                const d = new Date(end); d.setDate(d.getDate() - i);
                const k = dayKey(d);
                if (sch.startDate && k < sch.startDate) continue;
                const doses = dosesForDay(sch, k) || [];
                const t = ticksAll[k] || {};
                due += doses.length;
                missed += doses.filter(x => !t[x.id]).length;
            }
            return due ? { missed, due } : null;
        } catch (e) { return null; }
    }
    function explain(spec) {
        const ml = isMl();
        const L = (en, m) => ml ? m : en;
        const labels = (spec.labels || []).map(String);
        const unit = spec.unit ? ' ' + spec.unit : '';
        const out = [];
        const series = (spec.series || []).map(s => ({ name: s.name || spec.title || '', values: (s.values || []).map(num) })).slice(0, 2);
        for (const s of series) {
            const pts = s.values.map((v, i) => ({ v, i })).filter(p => p.v !== null);
            if (!pts.length) continue;
            const name = series.length > 1 ? s.name : (spec.title || s.name);
            if (pts.length < 2) { out.push(L(`${name}: only one reading so far (${fmt(pts[0].v)}${unit}), so there is no trend yet.`, `${name}: ഇതുവരെ ഒരു റീഡിംഗ് മാത്രം (${fmt(pts[0].v)}${unit}), അതിനാൽ മാറ്റം പറയാനാവില്ല.`)); continue; }
            const a = pts[0], b = pts[pts.length - 1];
            const change = b.v - a.v, rel = Math.abs(change) / (Math.abs(a.v) || 1);
            const dirEn = rel < 0.03 ? 'stayed about the same' : change < 0 ? 'went down' : 'went up';
            const dirMl = rel < 0.03 ? 'ഏകദേശം അതേപടി തുടർന്നു' : change < 0 ? 'കുറഞ്ഞു' : 'കൂടി';
            out.push(L(`${name} ${dirEn}: ${fmt(a.v)} on ${labels[a.i] || 'the first day'} → ${fmt(b.v)}${unit} on ${labels[b.i] || 'the last day'}.`,
                `${name} ${dirMl}: ${labels[a.i] || ''} ${fmt(a.v)} → ${labels[b.i] || ''} ${fmt(b.v)}${unit}.`));
            if (pts.length >= 3) {
                const hi = pts.reduce((x, y) => y.v > x.v ? y : x), lo = pts.reduce((x, y) => y.v < x.v ? y : x);
                if (hi.i !== a.i && hi.i !== b.i) out.push(L(`Highest: ${fmt(hi.v)} on ${labels[hi.i]}.`, `ഏറ്റവും കൂടുതൽ: ${labels[hi.i]} ${fmt(hi.v)}.`));
                if (lo.i !== a.i && lo.i !== b.i) out.push(L(`Lowest: ${fmt(lo.v)} on ${labels[lo.i]}.`, `ഏറ്റവും കുറവ്: ${labels[lo.i]} ${fmt(lo.v)}.`));
                const range = hi.v - lo.v;
                let jump = null;
                for (let k = 1; k < pts.length; k++) {
                    const d = pts[k].v - pts[k - 1].v;
                    if (!jump || Math.abs(d) > Math.abs(jump.d)) jump = { d, from: pts[k - 1], to: pts[k] };
                }
                if (jump && range > 0 && Math.abs(jump.d) >= range * 0.4 && Math.abs(jump.d) / (Math.abs(jump.from.v) || 1) >= 0.08) {
                    let line = L(`The biggest change was on ${labels[jump.to.i]}: ${fmt(jump.from.v)} → ${fmt(jump.to.v)}.`,
                        `ഏറ്റവും വലിയ മാറ്റം ${labels[jump.to.i]}-ന്: ${fmt(jump.from.v)} → ${fmt(jump.to.v)}.`);
                    const m = spec.dates && spec.dates[jump.to.i] ? missedBefore(spec.dates[jump.to.i]) : null;
                    if (m && m.missed > 0) line += ' ' + L(`In the 3 days before it, ${m.missed} of ${m.due} medicine doses were not ticked as taken.`, `അതിന് മുമ്പുള്ള 3 ദിവസം ${m.due}-ൽ ${m.missed} ഡോസുകൾ കഴിച്ചതായി ടിക്ക് ചെയ്തിട്ടില്ല.`);
                    else if (m) line += ' ' + L('All medicine doses were ticked in the 3 days before it.', 'അതിന് മുമ്പുള്ള 3 ദിവസം എല്ലാ ഡോസുകളും ടിക്ക് ചെയ്തിരുന്നു.');
                    out.push(line);
                }
            }
            if (spec.better === 'lower' || spec.better === 'higher') {
                const good = spec.better === 'lower' ? change < 0 : change > 0;
                if (rel >= 0.03) out.push(good ? L('For this test, that direction is usually a good sign.', 'ഈ പരിശോധനയ്ക്ക് ഈ ദിശ സാധാരണ നല്ല സൂചനയാണ്.') : L('For this test, that direction usually needs a word with your doctor.', 'ഈ പരിശോധനയ്ക്ക് ഈ ദിശ സാധാരണ ഡോക്ടറോട് സംസാരിക്കേണ്ടതാണ്.'));
            }
        }
        if (!out.length) return '';
        out.push(L('Ask your doctor what these numbers mean for you.', 'ഈ സംഖ്യകളുടെ അർത്ഥം ഡോക്ടറോട് ചോദിക്കുക.'));
        return out.join(' ');
    }

    function render(spec) {
        if (!spec || typeof spec !== 'object') return null;
        const type = String(spec.type || 'line').toLowerCase();
        const body = type === 'pie' ? pieChart(spec) : axisChart(spec, type === 'bar' ? 'bar' : 'line');
        if (!body) return null;
        const why = type === 'pie' ? '' : explain(spec);
        const btn = why ? `<details class="nxc-why"><summary>💡 ${esc(isMl() ? 'ഈ ചാർട്ട് വിശദീകരിക്കുക' : 'Explain this chart')}</summary><p>${esc(why)}</p></details>` : '';
        return `<figure class="nxc"><figcaption>${esc(spec.title || '')}${spec.unit && type !== 'pie' ? ` <small>(${esc(spec.unit)})</small>` : ''}</figcaption>${body}${btn}</figure>`;
    }

    // Replace ```chart {...}``` blocks in an AI answer: returns { text (with placeholders), charts: [html] }
    function extract(text) {
        const charts = [];
        const out = String(text || '').replace(/```chart\s*([\s\S]*?)```/g, (m, json) => {
            let html = null;
            try { html = render(JSON.parse(json.trim())); } catch (e) { html = null; }
            if (!html) return '';
            charts.push(html);
            return `\n\nNXCHART${charts.length - 1}\n\n`;
        });
        return { text: out, charts };
    }

    const style = document.createElement('style');
    style.textContent = `
        .nxc { margin: 8px 0; padding: 10px; border: 1px solid var(--border-color, #e5e3df); border-radius: 12px; background: var(--card-bg, #fff); }
        .nxc figcaption { font-weight: 700; font-size: 13px; margin-bottom: 4px; color: var(--text-primary, #191919); }
        .nxc figcaption small { font-weight: 500; color: var(--text-muted, #999); }
        .nxc-why { margin-top: 8px; }
        .nxc-why summary { cursor: pointer; display: inline-flex; align-items: center; min-height: 40px; padding: 0 14px; border-radius: 20px; list-style: none;
            border: 1px solid var(--border-color, #e5e3df); font-weight: 700; font-size: 13px; color: var(--accent, #0c9b80); }
        .nxc-why summary::-webkit-details-marker { display: none; }
        .nxc-why[open] summary { background: color-mix(in srgb, var(--accent, #0c9b80) 10%, transparent); }
        .nxc-why p { margin: 10px 2px 2px; font-size: 14px; line-height: 1.55; color: var(--text-primary, #191919); }
        .nxc-svg { width: 100%; height: auto; display: block; }
        .nxc-svg.pie { width: 140px; flex-shrink: 0; }
        .nxc-grid { stroke: var(--border-color, #e5e3df); stroke-width: 1; }
        .nxc-axis { font-size: 9.5px; fill: var(--text-muted, #888); font-family: inherit; }
        .nxc-legend { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 11.5px; color: var(--text-secondary, #666); margin-top: 4px; }
        .nxc-legend.col { flex-direction: column; }
        .nxc-legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 5px; vertical-align: -1px; }
        .nxc-pie { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
    `;
    document.head.appendChild(style);

    window.NxCharts = { explain, render, extract };
})();
