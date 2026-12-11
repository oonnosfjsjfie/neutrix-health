// =====================================================
// family.js: family / caregiver sharing (private, per person).
// The patient turns sharing on for one medical issue. Their device keeps a small summary in Firestore at
// shares/{id} (a long secret id): today's doses, the last 7 days, refills, red flags; and, for people allowed
// "everything", shareMore/{id}: reports, progress report, exercise history, the 3D view and doctor messages.
// Never the patient profile.
// Each family member gets their OWN one-time invite code (invites/{code}: works once, for 24 hours, a new code
// every time). When they type it, they are added to shares/{id}/viewers/{uid} with their name, and only people on
// that list can read anything. The patient sees who is watching and can stop it for one person at any time.
// Family can send a gentle reminder (a "nudge") that shows up on the patient's phone.
// Data on this device: 'neutrixShare' (per issue) { id, since, invites: [{ code, exp, level, label }] };
// 'neutrixWatching' (who I look after): [{ id, name, issue, level }].
// =====================================================
(function () {
    const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';     // no 0/O, 1/I
    const newCode = () => { const a = new Uint32Array(10); crypto.getRandomValues(a); return [...a].map(n => ALPHA[n % ALPHA.length]).join(''); };
    const fmtCode = c => String(c || '').replace(/(.{5})(.{5})/, '$1-$2');
    const cleanCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    const todayK = () => dayKey(new Date());

    async function db() {
        if (!window.NeutrixCloud || !NeutrixCloud.configured) throw new Error('not-configured');
        const { db } = await NeutrixCloud.init();
        const user = await NeutrixCloud.currentUser();
        if (!user) throw new Error('not-signed-in');
        return { db, user };
    }
    function firstName() {
        try { return (JSON.parse(localStorage.getItem('neutrix_hospital_profile') || '{}').patientName || '').trim().split(/\s+/)[0] || ''; } catch (e) { return ''; }
    }

    // What family can see (built on the patient's device)
    function summary() {
        const sch = storeGet('neutrixSchedule');
        const out = { name: firstName().slice(0, 40), issue: String((window.neutrixActiveIssue || {}).title || '').slice(0, 80), day: todayK(),
            due: 0, taken: 0, pending: [], week: [], pct: -1, low: [], alerts: [] };
        if (sch && window.dosesForDay) {
            const doses = dosesForDay(sch, todayK());
            const ticks = (sch.ticks && sch.ticks[todayK()]) || {};
            out.due = doses.length;
            out.taken = doses.filter(d => ticks[d.id]).length;
            out.pending = doses.filter(d => !ticks[d.id]).slice(0, 20).map(d => ({ m: `${d.medicine} ${d.strength || ''}`.trim().slice(0, 60), s: d.slot || 'unclear' }));
        }
        if (window.NxCare) {
            const a = NxCare.adherence(7);
            if (a) { out.week = a.days.map(d => ({ d: d.day, due: d.due, taken: d.taken })); out.pct = a.pct == null ? -1 : a.pct; }
            out.low = NxCare.refills().filter(r => r.low).map(r => `${r.name} (${r.daysLeft}d)`.slice(0, 60)).slice(0, 10);
            out.alerts = NxCare.urgentReadings().map(x => x.split('.')[0].slice(0, 140)).slice(0, 3);
            // red-flag medicine safety warnings are shown to family too
            try {
                const sch2 = storeGet('neutrixSchedule');
                const doses2 = sch2 && window.dosesForDay ? dosesForDay(sch2, todayK()) : [];
                NxCare.safety(doses2).filter(x => x.level === 'high').slice(0, 2).forEach(x => out.alerts.push(('💊 ' + x.title).slice(0, 140)));
            } catch (e) {}
        }
        const since = Date.now() - 3 * 86400000;
        (storeGet('neutrixSymptoms') || []).filter(s => new Date(s.at).getTime() >= since && (s.severity === 'severe' || /chest pain|breathless|faint|bleeding|weakness/i.test(s.symptoms.join(' '))))
            .slice(-3).forEach(s => out.alerts.push(`${s.symptoms.join(', ')} (${s.severity}, ${new Date(s.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })})`.slice(0, 140)));
        // Red flags from the Recovery Tracker (danger signs typed in the last 3 days) go first
        const DANGER = /chest pain|difficulty breathing|breathless|severe bleeding|faint|unconscious|severe stomach pain|blood in stool|high fever/i;
        (storeGet('neutrixTracker') || []).filter(t => t && t.at && new Date(t.at).getTime() >= since && DANGER.test(String(t.symptoms || ''))).slice(-2).reverse()
            .forEach(t => out.alerts.unshift(`🚩 Red flag: ${String(t.symptoms).slice(0, 80)} (${new Date(t.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}). Told to get urgent care.`.slice(0, 140)));
        out.alerts = out.alerts.slice(0, 5);
        // Healing Score (daily check-in) for family
        try { const hz = storeGet('neutrixHealing'); const d = hz && hz.days || {}; const k = todayK(); out.heal = d[k] ? d[k].s : -1; out.healPain = d[k] ? d[k].p : -1;
            out.healWeek = []; for (let i = 6; i >= 0; i--) { const t = new Date(); t.setDate(t.getDate() - i); const kk = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; out.healWeek.push(d[kk] ? d[kk].s : -1); }
            if (out.healPain >= 8) out.alerts.unshift(('Very strong pain today (' + out.healPain + '/10)').slice(0, 140));
            out.alerts = out.alerts.slice(0, 5);
        } catch (e) {}
        // Shopping list (safe foods) for whoever goes to the shop
        try { const sh = storeGet('neutrixShopping'); out.shop = (sh && Array.isArray(sh.items) ? sh.items : []).filter(x => !x.done).slice(0, 30).map(x => String(x.n || '').slice(0, 60)); } catch (e) { out.shop = []; }
        // Distress button on: family get the link to the live map
        try { const dz = JSON.parse(localStorage.getItem('nxDistress') || 'null'); if (dz && dz.active && dz.family && Date.now() < dz.until) out.distress = { id: dz.id, at: dz.startedAt }; } catch (e) {}
        return out;
    }

    // More for family (never the patient profile): reports and summaries, the progress report, exercise history,
    // the 3D view's body areas and the messages sent to the doctor. Kept at shareMore/{code}.
    function more() {
        const cut = (x, n) => String(x == null ? '' : x).slice(0, n);
        const pick = m => (m && typeof m === 'object') ? (m.English || m.Malayalam || Object.values(m)[0] || '') : (m || '');
        const out = { reports: [], progress: null, exercise: [], body: null, sex: 'neutral', doctor: [] };
        try {
            const r = storeGet('neutrixReport');
            if (r && window.summaryHistory) {
                out.reports = summaryHistory(r).filter(h => h && h.summary).slice(-6).map(h => ({ at: cut(h.createdAt, 30), kind: cut(h.kind, 12), files: cut(h.files, 200), text: cut(pick(h.summary), 6000) }));
                if (!out.reports.length && r.summaries) out.reports = [{ at: cut(r.createdAt, 30), kind: 'first', files: '', text: cut(pick(r.summaries), 6000) }];
            }
        } catch (e) {}
        try { const p = storeGet('neutrixProgressReport'); if (p && p.markdown) out.progress = { at: cut(p.createdAt, 30), text: cut(p.markdown, 9000) }; } catch (e) {}
        try {
            const log = storeGet('neutrixExerciseLog') || {};
            out.exercise = Object.keys(log).sort().slice(-30).map(d => ({ d, items: Object.values(log[d] || {}).slice(0, 8).map(e => ({ n: cut(e.name_en || e.name || 'Exercise', 60), s: e.sessions || 0, r: e.reps || 0 })) }));
        } catch (e) {}
        try {
            const b = storeGet('neutrixBodyMap');
            const data = b && (b.data || (b.maps && b.maps[b.key]));
            if (data && Array.isArray(data.areas)) out.body = { overview: cut(data.overview, 600), areas: data.areas.slice(0, 12).map(a => JSON.parse(JSON.stringify(a))) };
            const g = String((JSON.parse(localStorage.getItem('neutrix_hospital_profile') || '{}').gender) || '').toLowerCase();
            out.sex = g.startsWith('f') ? 'female' : g.startsWith('m') ? 'male' : 'neutral';
        } catch (e) {}
        try { out.doctor = (storeGet('neutrixBriefLog') || []).slice(-20).map(m => ({ at: cut(m.at, 30), subject: cut(m.subject, 160), text: cut(m.text, 3000) })); } catch (e) {}
        if (out.body && JSON.stringify(out.body).length > 60000) out.body = null;
        return out;
    }
    async function pushMore(d, user, code) {
        try { await d.collection('shareMore').doc(code).set({ ...more(), owner: user.uid, v: 1, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }); }
        catch (e) { console.warn('[family] more', e); }
    }
    async function readMore(code) {
        const { db: d } = await db();
        const snap = await d.collection('shareMore').doc(cleanCode(code)).get();
        return snap.exists ? snap.data() : null;
    }

    const ID_ALPHA = ALPHA;
    // Phone push (works when the app is closed): the server sends it; here we only ask it to
    const pushOn = () => { try { return localStorage.getItem('nxPushOn') === '1'; } catch (e) { return false; } };
    async function pushAsk(kind, id) {
        try {
            const { user } = await db();
            const token = await user.getIdToken();
            await fetch((window.API_BASE || '') + '/api/push/family', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ share: id, kind }) });
        } catch (e) { console.warn('[family] push', e); }
    }
    let lastAlerts = '';
    const newId = () => { const a = new Uint32Array(20); crypto.getRandomValues(a); return [...a].map(n => ID_ALPHA[n % ID_ALPHA.length]).join(''); };
    const ts = () => firebase.firestore.FieldValue.serverTimestamp();
    const share = () => { const s = storeGet('neutrixShare'); return s && s.id ? s : null; };
    const keep = s => storeSet('neutrixShare', s);

    let timer = null;
    function update() {
        const sh = share();
        if (!sh) return Promise.resolve(false);
        clearTimeout(timer);
        return new Promise(resolve => {
            timer = setTimeout(async () => {
                try {
                    const { db: d, user } = await db();
                    const sum = summary();
                    await d.collection('shares').doc(sh.id).set({ ...sum, owner: user.uid, v: 2, updatedAt: ts() });
                    pushMore(d, user, sh.id);
                    const al = JSON.stringify(sum.alerts || []);
                    if ((sum.alerts || []).length && al !== lastAlerts) pushAsk('alerts', sh.id);
                    lastAlerts = al;
                    resolve(true);
                } catch (e) { console.warn('[family] update', e); resolve(false); }
            }, 800);
        });
    }
    // Turn sharing on (nobody can see anything until they use an invite code)
    async function start() {
        const old = share();
        if (old) return old.id;
        const { db: d, user } = await db();
        const id = newId();
        await d.collection('shares').doc(id).set({ ...summary(), owner: user.uid, v: 2, updatedAt: ts() });
        keep({ id, since: new Date().toISOString(), invites: [] });
        pushMore(d, user, id);
        watchMine();
        return id;
    }
    // A new one-time code for one person: works once, for 24 hours. level: 'full' (everything) or 'basic' (doses and alerts)
    async function invite(opts) {
        opts = opts || {};
        const id = await start();
        const { db: d, user } = await db();
        const code = newCode(), exp = Date.now() + 24 * 3600000;
        const level = opts.level === 'basic' ? 'basic' : 'full';
        await d.collection('invites').doc(code).set({
            owner: user.uid, share: id, name: firstName().slice(0, 40), issue: String((window.neutrixActiveIssue || {}).title || '').slice(0, 80),
            level, label: String(opts.label || '').slice(0, 40), used: false, usedBy: '', expires: firebase.firestore.Timestamp.fromMillis(exp), createdAt: ts()
        });
        const sh = share();
        sh.invites = [{ code, exp, level, label: String(opts.label || '').slice(0, 40) }, ...(sh.invites || []).filter(x => x.exp > Date.now())].slice(0, 10);
        keep(sh);
        return { code, exp, level };
    }
    async function cancelInvite(code) {
        try { const { db: d } = await db(); await d.collection('invites').doc(code).delete(); } catch (e) { console.warn('[family] cancel', e); }
        const sh = share();
        if (sh) { sh.invites = (sh.invites || []).filter(x => x.code !== code); keep(sh); }
    }
    // Undo a code I gave someone: if they already used it, they are removed from that issue's viewers; if not, it stops working
    async function revokeCode(code) {
        const { db: d } = await db();
        const ref = d.collection('invites').doc(cleanCode(code));
        const snap = await ref.get().catch(() => null);
        if (snap && snap.exists) {
            const inv = snap.data();
            if (inv.usedBy && inv.share) await d.collection('shares').doc(inv.share).collection('viewers').doc(inv.usedBy).delete().catch(() => {});
            await ref.delete().catch(() => {});
        }
    }
    async function inviteStatus(code) {
        try { const { db: d } = await db(); const s = await d.collection('invites').doc(code).get(); return s.exists ? s.data() : null; } catch (e) { return null; }
    }
    // Who can see (live)
    async function viewers(onList, onError) {
        const sh = share();
        if (!sh) { onList([]); return () => {}; }
        const { db: d } = await db();
        return d.collection('shares').doc(sh.id).collection('viewers').onSnapshot(
            q => onList(q.docs.map(x => ({ uid: x.id, ...x.data() }))), e => { if (onError) onError(e); });
    }
    async function removeViewer(uid) {
        const sh = share(); if (!sh) return;
        const { db: d } = await db();
        await d.collection('shares').doc(sh.id).collection('viewers').doc(uid).delete();
    }
    async function setLevel(uid, level) {
        const sh = share(); if (!sh) return;
        const { db: d } = await db();
        await d.collection('shares').doc(sh.id).collection('viewers').doc(uid).update({ level: level === 'basic' ? 'basic' : 'full' });
    }
    // Stop sharing with everyone: everything shared is deleted, every code stops working
    async function stop() {
        const sh = storeGet('neutrixShare');
        if (sh) {
            try {
                const { db: d } = await db();
                if (sh.id) {
                    const v = await d.collection('shares').doc(sh.id).collection('viewers').get().catch(() => null);
                    if (v) await Promise.all(v.docs.map(x => x.ref.delete().catch(() => {})));
                    await Promise.all((sh.invites || []).map(x => d.collection('invites').doc(x.code).delete().catch(() => {})));
                    await d.collection('shareMore').doc(sh.id).delete().catch(() => {});
                    await d.collection('shares').doc(sh.id).delete();
                } else if (sh.code) {
                    await d.collection('shareMore').doc(sh.code).delete().catch(() => {});
                    await d.collection('shares').doc(sh.code).delete().catch(() => {});
                }
            } catch (e) { console.warn('[family] stop', e); }
        }
        try { localStorage.removeItem('neutrixShare'); } catch (e) {}
        if (mineUnsub) { mineUnsub(); mineUnsub = null; }
    }

    // ---------- the family member's side ----------
    // People I look after: [{ id, name, issue, level }] (old 10-letter codes from before are kept as { legacy })
    const watching = () => {
        let l = [];
        try { l = JSON.parse(localStorage.getItem('neutrixWatching') || '[]'); } catch (e) {}
        return (Array.isArray(l) ? l : []).map(x => typeof x === 'string' ? { legacy: x, id: x } : x).filter(x => x && x.id);
    };
    const setWatching = list => { try { localStorage.setItem('neutrixWatching', JSON.stringify(list.slice(0, 10))); } catch (e) {} };
    function myName(user) {
        // the account holder's own name (not whichever patient profile happens to be open)
        let n = (user && user.displayName) || '';
        if (!n) try { n = (JSON.parse(localStorage.getItem('neutrix_hospital_profile') || '{}').patientName || '').trim(); } catch (e) {}
        return (n || (user && user.email ? user.email.split('@')[0] : '') || 'Family member').slice(0, 60);
    }
    // Type a code: checks it, adds me to their list of viewers (the code is then used up)
    async function redeem(rawCode) {
        const code = cleanCode(rawCode);
        if (code.length !== 10) throw new Error('code');
        const { db: d, user } = await db();
        const ref = d.collection('invites').doc(code);
        const snap = await ref.get();
        if (!snap.exists) throw new Error('nocode');
        const inv = snap.data();
        if (inv.owner === user.uid) throw new Error('own');
        if (inv.used) {
            if (inv.usedBy !== user.uid) throw new Error('used');
        } else {
            if (inv.expires && inv.expires.toMillis() < Date.now()) throw new Error('expired');
            const batch = d.batch();
            batch.update(ref, { used: true, usedBy: user.uid, usedAt: ts() });
            batch.set(d.collection('shares').doc(inv.share).collection('viewers').doc(user.uid), {
                name: myName(user), email: String(user.email || '').slice(0, 120), invite: code, level: inv.level === 'basic' ? 'basic' : 'full', addedAt: ts(), lastSeen: ts()
            });
            await batch.commit();
            pushAsk('joined', inv.share);
        }
        const entry = { id: inv.share, name: String(inv.name || '').slice(0, 40), issue: String(inv.issue || '').slice(0, 80), level: inv.level || 'full' };
        setWatching([entry, ...watching().filter(x => x.id !== entry.id)]);
        return entry;
    }
    async function read(id) {
        const { db: d } = await db();
        const snap = await d.collection('shares').doc(id).get();
        return snap.exists ? snap.data() : null;
    }
    // Live: calls back with the shared summary every time the patient's phone updates it (and once at the start)
    async function watch(id, onData, onError) {
        const { db: d } = await db();
        return d.collection('shares').doc(id).onSnapshot(snap => onData(snap.exists ? snap.data() : null), e => { if (onError) onError(e); });
    }
    async function readMore(id) {
        const { db: d } = await db();
        const snap = await d.collection('shareMore').doc(id).get();
        return snap.exists ? snap.data() : null;
    }
    // "I looked" (the patient sees when each person last looked) and gentle reminders
    const lastSeenAt = {};
    async function seen(id) {
        if (Date.now() - (lastSeenAt[id] || 0) < 10 * 60000) return;
        lastSeenAt[id] = Date.now();
        try { const { db: d, user } = await db(); await d.collection('shares').doc(id).collection('viewers').doc(user.uid).update({ lastSeen: ts() }); } catch (e) {}
    }
    async function nudge(id, text) {
        const { db: d, user } = await db();
        await d.collection('shares').doc(id).collection('viewers').doc(user.uid).update({ nudge: { text: String(text || '').slice(0, 160), at: ts() } });
        pushAsk('nudge', id);
    }
    async function leave(id) {
        try { const { db: d, user } = await db(); await d.collection('shares').doc(id).collection('viewers').doc(user.uid).delete(); } catch (e) {}
        setWatching(watching().filter(x => x.id !== id));
    }

    // ---------- the patient's side, on every page: someone new can see, or sent a reminder ----------
    // every medical issue you share (not only the one open now): reminders reach you on any page
    function allMyShares() {
        const out = [];
        try {
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (!/^neutrixShare(::|$)/.test(k)) continue;
                try { const v = JSON.parse(Storage.prototype.getItem.call(localStorage, k) || 'null'); if (v && v.id) out.push(v.id); } catch (e) {}
            }
        } catch (e) {}
        const cur = share(); if (cur && cur.id) out.push(cur.id);
        return [...new Set(out)];
    }
    const mineSubs = {};
    async function watchMine() {
        const ids = allMyShares();
        if (!ids.length) return;
        let d;
        try { d = (await db()).db; } catch (e) { return; }
        ids.filter(id => !mineSubs[id]).forEach(id => {
            mineSubs[id] = d.collection('shares').doc(id).collection('viewers').onSnapshot(
                q => onViewers(q.docs.map(x => ({ uid: x.id, ...x.data() }))), () => { delete mineSubs[id]; });
        });
    }
    let mineUnsub = null;
    function onViewers(listIn) {
        {
            const known = (() => { try { return JSON.parse(localStorage.getItem('nxShareKnown') || '{}'); } catch (e) { return {}; } })();
            (list => {
                const name = v => v.name || v.email || L('A family member', 'ഒരു കുടുംബാംഗം');
                list.forEach(v => {
                    const k = known[v.uid] || {};
                    if (!k.seen && window.NxNotify) NxNotify.add({ id: `share|join|${v.uid}`, icon: '👀', level: 'amber', title: L(`${name(v)} can now see your medicines`, `${name(v)} ഇപ്പോൾ നിങ്ങളുടെ മരുന്നുകൾ കാണുന്നു`), text: L('You can stop it for them any time in Family Sharing.', 'Family Sharing-ൽ എപ്പോൾ വേണമെങ്കിലും നിർത്താം.'), href: 'family.html', issue: '', noPhone: pushOn() });
                    const at = v.nudge && v.nudge.at && v.nudge.at.toMillis ? v.nudge.at.toMillis() : 0;
                    if (at && at > (k.nudge || 0) && window.NxNotify) NxNotify.add({ id: `share|nudge|${v.uid}|${at}`, icon: '💌', level: 'amber', title: L(`${name(v)} sent you a reminder`, `${name(v)} ഓർമ്മപ്പെടുത്തൽ അയച്ചു`), text: v.nudge.text || '', href: 'schedule.html', noPhone: pushOn() });
                    known[v.uid] = { seen: 1, nudge: Math.max(at, k.nudge || 0) };
                });
                try { localStorage.setItem('nxShareKnown', JSON.stringify(known)); } catch (e) {}
            })(listIn);
        }
    }
    const L = (en, m) => (window.neutrixLang === 'Malayalam' && m ? m : en);

    // Sharing made before invites (one code for everyone): switched to the new private sharing
    let upgrading = null;
    function upgradeOld() {
        const sh = storeGet('neutrixShare');
        if (!sh || sh.id || !sh.code) return upgrading || Promise.resolve(false);
        return upgrading || (upgrading = (async () => {
            await stop().catch(() => {});
            try { localStorage.setItem('nxShareUpgraded', '1'); } catch (e) {}
            await start();
            return true;
        })());
    }

    // Keep the shared copy fresh when the patient logs readings or symptoms, ticks doses or updates refills
    (function pushOnChange() {
        const KEYS = /^(neutrixSchedule|neutrixTracker|neutrixSymptoms|neutrixRefills|neutrixReport|neutrixProgressReport|neutrixExerciseLog|neutrixBodyMap|neutrixBriefLog)(::|$)/;
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, v) {
            const r = set.apply(this, arguments);
            try { if (this === localStorage && KEYS.test(String(k)) && share()) update(); } catch (e) {}
            return r;
        };
    })();

    window.NxFamily = { update, start, stop, invite, cancelInvite, revokeCode, inviteStatus, viewers, removeViewer, setLevel, share, redeem, read, readMore, watch, seen, nudge, leave,
        more, summary, watching, setWatching, fmtCode, cleanCode, upgradeOld, pushAsk };
    // keep the shared copy fresh whenever a page with it opens, and hear about new viewers / reminders
    setTimeout(() => { upgradeOld().catch(() => {}).finally(() => { if (share()) update(); watchMine(); }); }, 1500);
    // keep it fresh: when the page comes back into view and every 30 minutes (a new day shows today's doses)
    document.addEventListener('visibilitychange', () => { if (!document.hidden && share()) update(); });
    setInterval(() => { if (share()) update(); }, 30 * 60000);
})();
