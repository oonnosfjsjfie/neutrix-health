// =====================================================
// person-scope.js: Family Hub (one login, several people)
// One adult often manages the whole family's health (Mom, Dad, Grandpa). Each person has their own profile and
// their own medical issues (reports, medicines, charts stay inside each issue as before).
//  - People: neutrixPeople = [{ id, name, relation, icon }]; "me" (the account owner) is always there.
//  - Each issue has issue.person (missing = "me").
//  - The profile keys below are kept per person ("key::p:<id>"), so every page keeps using plain localStorage.
// Load right after neutrix-cloud.js (before issue-scope.js).
// =====================================================
(function () {
    const proto = Storage.prototype;
    const rawGet = proto.getItem, rawSet = proto.setItem, rawRemove = proto.removeItem;
    const PER_PERSON_KEYS = ['neutrix_hospital_profile', 'neutrix_patient_name', 'neutrixDoctorEmail', 'neutrixFoodFavs'];
    const get = k => { try { return rawGet.call(localStorage, k); } catch (e) { return null; } };
    const set = (k, v) => { try { rawSet.call(localStorage, k, v); } catch (e) {} };
    const json = k => { try { return JSON.parse(get(k) || 'null'); } catch (e) { return null; } };

    function activeId() {
        // the person follows the open issue, so a page never shows one person's issue with another's profile
        const issues = json('neutrixIssues') || [];
        const open = issues.find(i => i.id === get('neutrixActiveIssue'));
        if (open) return open.person || 'me';
        const p = get('neutrixActivePerson') || 'me';
        return p === 'me' || people().some(x => x.id === p) ? p : 'me';
    }
    function scoped(store, key) {
        if (store !== localStorage || !PER_PERSON_KEYS.includes(key)) return key;
        const id = activeId();
        return id === 'me' ? key : `${key}::p:${id}`;
    }
    proto.getItem = function (key) { return rawGet.call(this, scoped(this, key)); };
    proto.setItem = function (key, value) { return rawSet.call(this, scoped(this, key), value); };
    proto.removeItem = function (key) { return rawRemove.call(this, scoped(this, key)); };

    function people() { const l = json('neutrixPeople'); return Array.isArray(l) ? l.filter(p => p && p.id && p.name) : []; }
    function meName() {
        const prof = json('neutrix_hospital_profile') || {};
        return String(prof.patientName || get('neutrix_patient_name') || '').trim();
    }
    const ml = () => get('neutrixLang') === 'Malayalam';
    function all() {
        return [{ id: 'me', name: meName() || (ml() ? 'ഞാൻ' : 'Me'), relation: ml() ? 'ഞാൻ' : 'Me', icon: '🙂', me: true }, ...people()];
    }
    function issuesOf(id) { return (json('neutrixIssues') || []).filter(i => (i.person || 'me') === id); }
    function setActive(id) {
        set('neutrixActivePerson', id);
        const open = (json('neutrixIssues') || []).find(i => i.id === get('neutrixActiveIssue'));
        if (open && (open.person || 'me') !== id) {
            const first = issuesOf(id).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))[0];
            if (first) set('neutrixActiveIssue', first.id); else rawRemove.call(localStorage, 'neutrixActiveIssue');
        }
        document.dispatchEvent(new CustomEvent('neutrix:personchange', { detail: { id } }));
    }
    function add(p) {
        const id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
        const list = people();
        list.push({ id, name: String(p.name || '').trim().slice(0, 40), relation: String(p.relation || '').trim().slice(0, 30), icon: p.icon || '🧑' });
        localStorage.setItem('neutrixPeople', JSON.stringify(list));
        // start their profile with the name
        rawSet.call(localStorage, `neutrix_hospital_profile::p:${id}`, JSON.stringify({ patientName: String(p.name || '').trim(), allergies: 'None reported', caregiverPhone: 'Not provided', medications: [] }));
        rawSet.call(localStorage, `neutrix_patient_name::p:${id}`, String(p.name || '').trim());
        return id;
    }
    function update(id, fields) {
        const list = people().map(p => p.id === id ? { ...p, ...fields } : p);
        localStorage.setItem('neutrixPeople', JSON.stringify(list));
    }
    function remove(id) {
        if (id === 'me' || issuesOf(id).length) return false;      // only someone with no medical issues
        localStorage.setItem('neutrixPeople', JSON.stringify(people().filter(p => p.id !== id)));
        if (get('neutrixActivePerson') === id) set('neutrixActivePerson', 'me');
        return true;
    }
    function current() { return all().find(p => p.id === activeId()) || all()[0]; }
    window.NxPeople = { all, people, current, activeId, setActive, add, update, remove, issuesOf };
})();
