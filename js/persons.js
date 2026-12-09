// PERSONEN-PROFILE
// ═══════════════════════════════════════════════════

// ── Profilbilder (v6.58) ────────────────────────────────────────────────
// Gleiches Muster wie loadRelationships/saveRelationship (claude.js): localStorage,
// per Drive-Settings synchronisiert. Schlüssel = Anzeigename der Person (wie bei Beziehungskontext).
function loadPersonPhotos() {
  try { return JSON.parse(localStorage.getItem('personPhotos') || '{}'); } catch { return {}; }
}
function savePersonPhoto(name, dataUrl) {
  const photos = loadPersonPhotos();
  if (dataUrl) photos[name] = dataUrl; else delete photos[name];
  localStorage.setItem('personPhotos', JSON.stringify(photos));
  if (typeof queueSettingsSave === 'function') queueSettingsSave();
}
function getPersonPhoto(name) {
  return loadPersonPhotos()[name] || '';
}
function removePersonPhoto(name) {
  if (!confirm(`Profilbild von "${name}" entfernen?`)) return;
  savePersonPhoto(name, '');
  renderPersonProfile(name);
}

let _personPhotoTargetName = null;
function triggerPersonPhotoUpload(name) {
  _personPhotoTargetName = name;
  document.getElementById('personPhotoInput')?.click();
}
// Bild verkleinern/quadratisch zuschneiden (Cover-Crop, 200×200) bevor es in localStorage landet
function handlePersonPhotoSelected(event) {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file || !_personPhotoTargetName) return;
  const targetName = _personPhotoTargetName;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const size = 200;
      const canvas = document.createElement('canvas');
      canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext('2d');
      const scale = Math.max(size / img.width, size / img.height);
      const w = img.width * scale, h = img.height * scale;
      ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      savePersonPhoto(targetName, canvas.toDataURL('image/jpeg', 0.85));
      if (typeof renderPersonProfile === 'function') renderPersonProfile(targetName);
      showToast('Profilbild gespeichert ✓', 'success');
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

// Rundes Avatar-Bild oder Initialen-Placeholder, für Karte + Profil-Header
function _avatarHtml(name, size, clickable) {
  const photo = getPersonPhoto(name);
  const cursorStyle = clickable ? 'cursor:pointer;' : '';
  const clickAttr = clickable
    ? ` onclick="event.stopPropagation(); triggerPersonPhotoUpload('${escHtml(name).replace(/'/g,"\\'")}')" title="Profilbild ändern"`
    : '';
  if (photo) {
    return `<img src="${photo}" class="person-avatar" style="width:${size}px;height:${size}px;${cursorStyle}"${clickAttr} />`;
  }
  const initial = escHtml((name || '?').trim().charAt(0).toUpperCase());
  return `<div class="person-avatar-placeholder" style="width:${size}px;height:${size}px;font-size:${Math.round(size*0.42)}px"${clickAttr}>${initial}</div>`;
}

// v6.55: Merge-Schlüssel für Namensvarianten derselben Person (z.B. "Jan" / "Jan R." → gleicher Schlüssel "jan")
// Gleiche Heuristik wie in projects.js (_resolvePersonKey): erstes Wort, kleingeschrieben.
function _personKey(name) {
  return (name || '').trim().toLowerCase().split(/[\s(,]/)[0];
}

function getAllPersons() {
  const hidden = getHiddenPersons().map(h => _personKey(h));
  const map = {};
  sessions.forEach(s => {
    if (s.status !== 'done' && !s.utterances?.length) return;
    const seenKeys = new Set(); // eine Sitzung nur einmal zählen, auch wenn mehrere Namensvarianten drinstehen
    (s.persons || []).forEach(p => {
      const key = _personKey(p);
      if (!key || hidden.includes(key)) return;
      if (!map[key]) map[key] = { name: p, count: 0, lastDate: null, topics: [] };
      // Längere Form gewinnt als Anzeigename (z.B. "Jan R." statt "Jan")
      if (p.length > map[key].name.length) map[key].name = p;
      if (!map[key].lastDate || s.date > map[key].lastDate) map[key].lastDate = s.date;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        map[key].count++;
        // Nur ⭐ markierte Themen ins Profil
        const starred = (s.claudeTopics || []).filter(t => typeof t === 'object' && t.status === 'starred').map(t => t.text);
        if (starred.length) map[key].topics.push(...starred);
      }
    });
  });
  return Object.values(map).sort((a, b) => new Date(b.lastDate) - new Date(a.lastDate));
}

function getPersonData(name) {
  const nameLower = name.toLowerCase().trim();
  const key = _personKey(name);
  // v6.55: Sitzungen über Namensvarianten (gleicher Merge-Schlüssel) finden, nicht nur exakten Namen
  const personSessions = sessions
    .filter(s => (s.status === 'done' || s.utterances?.length > 0) &&
                 s.persons?.some(p => _personKey(p) === key))
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  const wishes = [], agreements = [], openTopics = [], workTasks = [], allTopics = [];

  personSessions.forEach(s => {
    const dateStr = new Date(s.date).toLocaleDateString('de-DE');
    const meta    = { sessionDate: s.date, sessionLabel: s.label, dateStr };

    (s.privateAnalysis?.wishes || []).forEach(w => {
      const wPerson = (typeof w === 'object' ? w.person : '') || '';
      // Wunsch zuordnen: entweder kein Person-Feld, oder Person stimmt mit name überein
      if (!wPerson || wPerson.toLowerCase().includes(nameLower) || nameLower.includes(wPerson.toLowerCase().trim())) {
        wishes.push({ text: typeof w === 'object' ? w.wish : w, ...meta });
      }
    });
    (s.privateAnalysis?.agreements || []).forEach(a => agreements.push({ text: a, ...meta }));
    (s.privateAnalysis?.openTopics || []).forEach(t => openTopics.push({ text: t, ...meta }));
    (s.workAnalysis?.tasks || []).filter(t => t.person?.toLowerCase().includes(nameLower))
      .forEach(t => workTasks.push({ ...t, ...meta }));
    const starredPD = (s.claudeTopics || []).filter(t => typeof t === 'object' && t.status === 'starred').map(t => t.text);
    allTopics.push(...starredPD);
  });

  const topicCount = {};
  allTopics.forEach(t => { topicCount[t] = (topicCount[t] || 0) + 1; });
  const topTopics = Object.entries(topicCount).sort((a,b)=>b[1]-a[1]).slice(0,10).map(([t,c])=>({topic:t,count:c}));

  return { name, sessions: personSessions, wishes, agreements, openTopics, workTasks, topTopics,
           lastContact: personSessions[0]?.date, firstContact: personSessions[personSessions.length-1]?.date };
}

// v6.54: "Mein Profil" nur noch aus Sitzungen, in denen Daniel tatsächlich Sprecher A ODER B ist
// (Text-/Scan-Importe ohne ihn als Sprecher fielen vorher fälschlich mit rein)
function _isMyName(name) {
  const myNames = new Set(['ich', 'daniel', (ownerName || '').toLowerCase().trim()].filter(Boolean));
  return myNames.has((name || '').toLowerCase().trim());
}

// v6.55: erkennt bewusst eingetragenes "kein zweiter Sprecher" (z.B. Sprecher B = "keinen")
function _isNoSecondSpeaker(name) {
  const none = new Set(['keinen', 'keiner', 'niemand', 'kein', 'none', '-', '0']);
  return none.has((name || '').toLowerCase().trim());
}

// v6.56: Platzhalter-/unklare Sprechernamen – weder "kein Sprecher" noch ein echter Name.
// Gilt symmetrisch für jeden Sprecher-Slot (A, B, C, D), nicht nur B.
function _isUnclearSpeakerName(name) {
  const placeholders = new Set([
    'sprecher a', 'sprecher b', 'sprecher c', 'sprecher d',
    'gesprächspartner/in', 'kollege/kollegin', '?', 'unbekannt', 'unklar', ''
  ]);
  return placeholders.has((name || '').trim().toLowerCase());
}

function getMeinProfilData() {
  const done = sessions.filter(s => (s.status === 'done' || s.utterances?.length > 0)
    && (s.type === 'gedanken' || _isMyName(s.speakerA) || _isMyName(s.speakerB)));
  done.sort((a, b) => new Date(b.date) - new Date(a.date));

  const myWishes = [], myCommitments = [], myTasks = [],
        openTopics = [], keyThoughts = [], nextSteps = [], allTopics = [];

  done.forEach(s => {
    const dateStr = new Date(s.date).toLocaleDateString('de-DE');
    const meta    = { sessionDate: s.date, sessionLabel: s.label, dateStr, sessionType: s.type };
    // meName: die Sprecherseite, die tatsächlich Daniel ist (A oder B) – Fallback wie bisher speakerA
    const meName  = (_isMyName(s.speakerB) && !_isMyName(s.speakerA) ? s.speakerB : (s.speakerA || ownerName || 'Ich')).toLowerCase();

    // Eigene Wünsche: wishes wo person = speakerA / "Ich"
    (s.privateAnalysis?.wishes || []).forEach(w => {
      const wPerson = (typeof w === 'object' ? w.person : '') || '';
      if (!wPerson || wPerson.toLowerCase().includes(meName) || meName.includes(wPerson.toLowerCase().trim())) {
        myWishes.push({ text: typeof w === 'object' ? w.wish : w, ...meta });
      }
    });

    // Vereinbarungen (alle – der Nutzer ist immer beteiligt)
    (s.privateAnalysis?.agreements || []).forEach(a => myCommitments.push({ text: a, ...meta }));

    // Eigene Aufgaben aus Arbeits-Analyse
    (s.workAnalysis?.tasks || []).filter(t => {
      const p = (t.person || '').toLowerCase();
      return p.includes(meName) || p === 'ich' || p === 'offen' || p === '';
    }).forEach(t => myTasks.push({ ...t, ...meta }));

    // Offene Themen (alle Sitzungen)
    (s.privateAnalysis?.openTopics || []).forEach(t => openTopics.push({ text: t, ...meta }));

    // Kerngedanken + nächste Schritte (nur Gedanken-Sitzungen)
    if (s.type === 'gedanken') {
      (s.privateAnalysis?.keyThoughts || []).forEach(t => keyThoughts.push({ text: t, ...meta }));
      (s.privateAnalysis?.nextSteps   || []).forEach(t => nextSteps.push({ text: t, ...meta }));
    }

    const starredMein = (s.claudeTopics || []).filter(t => typeof t === 'object' && t.status === 'starred').map(t => t.text);
    allTopics.push(...starredMein);
  });

  const topicCount = {};
  allTopics.forEach(t => { topicCount[t] = (topicCount[t]||0)+1; });
  const topTopics = Object.entries(topicCount).sort((a,b)=>b[1]-a[1]).slice(0,12).map(([t,c])=>({topic:t,count:c}));

  return { sessions: done, myWishes, myCommitments, myTasks, openTopics, keyThoughts, nextSteps, topTopics };
}

// v6.54: Sitzungen mit unklarer Sprecherzuordnung (Sprecher A/B noch auf Platzhalter, nie umbenannt)
// Gedanken-Sitzungen (nur ein Sprecher, immer Daniel) und Scan-Import (keine Sprecher) sind ausgenommen.
function getSessionsUnclearSpeakers() {
  return sessions
    .filter(s => (s.status === 'done' || s.utterances?.length > 0)
              && s.type !== 'gedanken'
              && s.source !== 'scan_import'
              && (
                   _isUnclearSpeakerName(s.speakerA)
                || (!_isNoSecondSpeaker(s.speakerB) && _isUnclearSpeakerName(s.speakerB))
                 ))
    .sort((a, b) => new Date(b.date) - new Date(a.date));
}

// v6.55: Für Sitzungen mit bereits eindeutigen Sprechernamen (nicht in getSessionsUnclearSpeakers)
// die externen Sprecher als "Beteiligte Person" nachtragen. Ergänzt nur, überschreibt/löscht nie
// bestehende Einträge. "Sprecher = keinen" wird korrekt übersprungen.
// v6.56: Prüft ALLE Sprecher-Slots (A, B, C, D) statt nur B – bei manchen Sitzungen ist Daniel
// Sprecher A und die externe Person Sprecher B (z.B. nach swapAllSpeakers()), das wurde vorher übersehen.
function syncPersonsFromSpeakers() {
  const unclearIds = new Set(getSessionsUnclearSpeakers().map(s => s.id));
  const candidates = sessions.filter(s =>
       (s.status === 'done' || s.utterances?.length > 0)
    && s.type !== 'gedanken'
    && s.source !== 'scan_import'
    && !unclearIds.has(s.id)
  );

  let changed = 0;
  candidates.forEach(s => {
    // Merge-Schlüssel statt exaktem Namen – "Jan R." wird nicht doppelt ergänzt wenn "Jan" schon drinsteht
    const have = new Set((s.persons || []).map(p => _personKey(p)));
    const extra = (s.speakers || []).filter(sp => sp.id !== 'A' && sp.id !== 'B');
    const toAdd = [];
    [s.speakerA, s.speakerB, ...extra.map(sp => sp.name || sp.label)].forEach(n => {
      if (!n) return;
      const key = _personKey(n);
      // v6.56: auch bei C/D (von getSessionsUnclearSpeakers nicht geprüft) Platzhalter wie "?" ausschließen
      if (!key || _isNoSecondSpeaker(n) || _isUnclearSpeakerName(n) || _isMyName(n) || have.has(key)) return;
      toAdd.push(n.trim());
      have.add(key);
    });
    if (toAdd.length) {
      s.persons = [...(s.persons || []), ...toAdd];
      saveToArchive(s).catch(() => {});
      changed++;
    }
  });
  if (changed) saveSessions();
  return changed;
}

function runSyncPersonsFromSpeakers() {
  if (!confirm('Beteiligte Personen aus bereits eindeutig benannten Sprechern nachtragen?\n\nBestehende Einträge bleiben erhalten, es wird nur ergänzt. Sitzungen mit noch unklaren Sprechernamen (Liste oben) werden dabei übersprungen – die zuerst korrigieren.')) return;
  const changed = syncPersonsFromSpeakers();
  showToast(changed ? `${changed} Sitzung(en) ergänzt ✓` : 'Nichts zu ergänzen – schon vollständig', changed ? 'success' : 'info');
  renderPersonsView();
}

function renderPersonsView() {
  const el = document.getElementById('personsView');
  const persons = getAllPersons();
  const meine = getMeinProfilData();
  const meinTopics = meine.topTopics.slice(0,3).map(t=>t.topic);
  const unclear = getSessionsUnclearSpeakers();

  // v7.5: Listenansicht statt Kacheln, immer alphabetisch
  const meinRow = `
    <div class="person-row person-row-me" onclick="renderMeinProfil()">
      ${_avatarHtml(ownerName || 'Ich', 32, false)}
      <div class="person-row-main">
        <div class="person-row-name">${escHtml(ownerName || 'Mein Profil')} <span class="person-row-badge">Ich</span></div>
        <div class="person-row-meta">${meine.sessions.length} Gespräch${meine.sessions.length!==1?'e':''} · alle Sitzungen</div>
      </div>
      <div class="person-row-topics">${meinTopics.map(t=>`<span class="person-topic-chip">${escHtml(t)}</span>`).join('')}</div>
    </div>`;
  const sortedPersons = [...persons].sort((a, b) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base' }));

  const hidden = getHiddenPersons();
  const showHidden = el.dataset.showHidden === '1';

  el.innerHTML = `<div style="max-width:900px; margin:0 auto; padding:4px 0 32px">
    <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:20px">
      <h2 style="font-size:1.1rem; font-weight:700; display:flex;align-items:center;gap:7px">${icon('users',16)} Personen-Profile <button class="help-icon" data-help="Automatisch erkannte Gesprächspartner aus allen Sitzungen. Jede Person hat ein Profil mit Wünschen, Vereinbarungen, offenen Themen und Sitzungsverlauf." onclick="showHelpTooltip(this)">?</button></h2>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:flex-end">
        ${hidden.length ? `<button onclick="toggleHiddenPersons()" style="background:none;border:1px solid var(--border);border-radius:6px;padding:4px 10px;font-size:0.78rem;color:var(--muted);cursor:pointer">
          ${showHidden ? 'Ausgeblendete verbergen' : `${hidden.length} ausgeblendet`}
        </button>` : ''}
        <span id="personsCount" style="font-size:0.78rem; color:var(--muted)">${persons.length} Person${persons.length!==1?'en':''} + du</span>
        <button onclick="runSyncPersonsFromSpeakers()" title="Einmalige Nachholung für bestehende Sitzungen – neue Sitzungen übernehmen Sprecher automatisch" style="background:none;border:1px solid var(--border);border-radius:6px;padding:4px 10px;font-size:0.78rem;color:var(--muted);cursor:pointer">
          ${icon('refresh-cw',12,'margin-right:4px;vertical-align:middle')}Personen aus Sprechern nachtragen
        </button>
      </div>
    </div>
    ${unclear.length ? `
    <div style="margin-bottom:20px; padding:14px 16px; background:rgba(251,191,36,0.06); border:1px solid rgba(251,191,36,0.25); border-radius:10px">
      <div style="font-size:0.8rem; font-weight:600; margin-bottom:8px; display:flex;align-items:center;gap:6px">
        ${icon('alert-circle',13)} ${unclear.length} Sitzung${unclear.length!==1?'en':''} mit unklarer Sprecherzuordnung
      </div>
      <div style="display:flex; flex-direction:column; gap:2px">
        ${unclear.map(s => {
          const d = new Date(s.date).toLocaleDateString('de-DE',{day:'numeric',month:'short',year:'numeric'});
          return `<div style="font-size:0.8rem; cursor:pointer; padding:4px 6px; border-radius:6px"
            onclick="showTranscript(sessions.find(x=>x.id==='${s.id}'))"
            onmouseover="this.style.background='rgba(255,255,255,0.05)'" onmouseout="this.style.background=''">
            <span style="color:var(--muted)">${d}</span> · ${escHtml(s.label)}
            <span style="color:var(--muted)"> — A: ${escHtml(s.speakerA || '–')} · B: ${escHtml(s.speakerB || '–')}</span>
          </div>`;
        }).join('')}
      </div>
    </div>` : ''}

    <div class="person-search-wrap">
      ${icon('search',14)}
      <input type="search" id="personsSearch" placeholder="Person oder Thema suchen…" autocomplete="off" oninput="filterPersonsList(this.value)">
    </div>
    <div class="person-list" id="personsList">
      ${meinRow}
      ${sortedPersons.map(p => {
        const topicCount = {};
        p.topics.forEach(t => { topicCount[t] = (topicCount[t]||0)+1; });
        const top3 = Object.entries(topicCount).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([t])=>t);
        const lastDate = p.lastDate ? new Date(p.lastDate).toLocaleDateString('de-DE',{day:'numeric',month:'short',year:'numeric'}) : '–';
        const searchText = [p.name, ...p.topics].join(' ').toLowerCase();
        return `<div class="person-row" data-search="${escHtml(searchText)}" onclick="renderPersonProfile('${escHtml(p.name).replace(/'/g,"\\'")}')">
          ${_avatarHtml(p.name, 32, false)}
          <div class="person-row-main">
            <div class="person-row-name">${escHtml(p.name)}</div>
            <div class="person-row-meta">${p.count} Gespräch${p.count!==1?'e':''} · zuletzt ${lastDate}</div>
          </div>
          <div class="person-row-topics">${top3.map(t=>`<span class="person-topic-chip">${escHtml(t)}</span>`).join('')}</div>
        </div>`;
      }).join('')}
    </div>
    <div id="personsNoResult" style="display:none; font-size:0.8rem; color:var(--muted); margin-top:16px; text-align:center">Keine Person gefunden.</div>
    ${persons.length === 0 ? `<div style="font-size:0.8rem; color:var(--muted); margin-top:16px; text-align:center">
      Trage bei neuen Sitzungen im Feld "Beteiligte Personen" ein, mit wem du gesprochen hast.
    </div>` : ''}

    ${showHidden && hidden.length ? `
    <div style="margin-top:24px; padding-top:20px; border-top:1px solid var(--border)">
      <div style="font-size:0.78rem; color:var(--muted); margin-bottom:12px; display:flex;align-items:center;gap:6px">
        ${icon('eye-off',13)} Ausgeblendete Personen
      </div>
      <div class="person-list">
        ${[...hidden].sort((x, y) => x.localeCompare(y, 'de', { sensitivity: 'base' })).map(name => `
          <div class="person-row" style="opacity:0.5;border-style:dashed;cursor:default">
            ${_avatarHtml(name, 32, false)}
            <div class="person-row-main"><div class="person-row-name">${escHtml(name)}</div></div>
            <button onclick="unhidePerson('${escHtml(name).replace(/'/g,"\\'")}'); event.stopPropagation()"
              style="background:none;border:1px solid var(--border);border-radius:6px;padding:3px 10px;font-size:0.75rem;color:var(--text);cursor:pointer">
              Einblenden
            </button>
          </div>`).join('')}
      </div>
    </div>` : ''}
  </div>`;
}

// v7.5: Personensuche – blendet Zeilen nur ein/aus (kein Neuaufbau, Fokus bleibt im Feld)
function filterPersonsList(query) {
  const q = (query || '').trim().toLowerCase();
  const rows = document.querySelectorAll('#personsList .person-row[data-search]');
  let visible = 0;
  rows.forEach(r => {
    const hit = !q || r.dataset.search.includes(q);
    r.style.display = hit ? '' : 'none';
    if (hit) visible++;
  });
  const me = document.querySelector('#personsList .person-row-me');
  if (me) me.style.display = q ? 'none' : '';
  const cnt = document.getElementById('personsCount');
  if (cnt) cnt.textContent = q ? `${visible} von ${rows.length} Person${rows.length!==1?'en':''}` : `${rows.length} Person${rows.length!==1?'en':''} + du`;
  const none = document.getElementById('personsNoResult');
  if (none) none.style.display = (q && visible === 0) ? '' : 'none';
}

function renderMeinProfil() {
  const el   = document.getElementById('personsView');
  const data = getMeinProfilData();
  const typeIcons = { arbeit: icon('briefcase',12), privat: icon('message-circle',12), wissen: icon('brain',12), gedanken: icon('message-square',12) };

  const section = (title, items, renderItem) => items.length === 0 ? '' : `
    <div class="work-section">
      <div class="work-section-title">${title}</div>
      ${items.map(renderItem).join('')}
    </div>`;

  const itemRow = (ico, text, meta='') => `
    <div class="work-item"><span>${ico}</span>
      <div><div>${escHtml(text)}</div>${meta?`<div class="work-item-meta">${meta}</div>`:''}</div>
    </div>`;

  el.innerHTML = `<div style="max-width:820px; margin:0 auto; padding:4px 0 32px">

    <button class="profile-back" onclick="renderPersonsView()">← Alle Personen</button>

    <div class="profile-header">
      <div>
        <div class="profile-name">${escHtml(ownerName || 'Mein Profil')}</div>
        <div class="profile-stats">
          ${data.sessions.length} Gespräch${data.sessions.length!==1?'e':''} insgesamt ·
          ${data.sessions.filter(s=>s.type==='gedanken').length} Gedanken-Sitzungen
        </div>
      </div>
      <button class="btn btn-primary" id="syntheseBtn" onclick="synthesizeMeinProfil()">
        ✦ Selbst-Synthese
      </button>
    </div>

    <div id="syntheseResult" style="display:none"></div>

    ${section(`${icon('target',13,'margin-right:5px')} Meine Wünsche & Ziele`, data.myWishes,
      w => itemRow('→', w.text, `${w.dateStr} · ${w.sessionLabel}`))}

    ${section(`${icon('check',13,'margin-right:5px')} Meine Vereinbarungen`, data.myCommitments,
      c => itemRow(icon('check',11,'color:var(--green)'), c.text, `${c.dateStr} · ${c.sessionLabel}`))}

    ${section(`${icon('check-circle',13,'margin-right:5px')} Meine Aufgaben`, data.myTasks,
      t => itemRow(icon('square',12), t.task, [t.deadline?'Fällig: '+t.deadline:'', t.dateStr, t.sessionLabel].filter(Boolean).join(' · ')))}

    ${section(`${icon('lightbulb',13,'margin-right:5px')} Kerngedanken (aus Gedanken-Sitzungen)`, data.keyThoughts,
      t => itemRow('→', t.text, `${t.dateStr} · ${t.sessionLabel}`))}

    ${section(`${icon('skip-forward',13,'margin-right:5px')} Nächste Schritte`, data.nextSteps,
      t => itemRow(icon('square',12), t.text, `${t.dateStr} · ${t.sessionLabel}`))}

    ${section(`${icon('clock',13,'margin-right:5px')} Offene Themen (aus allen Gesprächen)`, data.openTopics.slice(0,15),
      t => itemRow('○', t.text, `${t.dateStr} · ${t.sessionLabel}`))}

    ${data.topTopics.length ? `<div class="work-section">
      <div class="work-section-title">${icon('tag',13,'margin-right:5px')} Häufigste Themen deiner Gespräche</div>
      <div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:4px">
        ${data.topTopics.map(t=>`<span class="person-topic-chip" style="font-size:0.72rem">${escHtml(t.topic)}${t.count>1?` ×${t.count}`:''}</span>`).join('')}
      </div>
    </div>` : ''}

    <div class="work-section">
      <div class="work-section-title">${icon('calendar',13,'margin-right:5px')} Alle Sitzungen</div>
      ${data.sessions.map(s => {
        const d = new Date(s.date).toLocaleDateString('de-DE',{day:'numeric',month:'short',year:'numeric'});
        const t = s.type || 'privat';
        return `<div class="profile-session-row" onclick="showTranscript(sessions.find(x=>x.id==='${s.id}'))">
          <span class="profile-session-type sc-type sc-type-${t}" style="display:inline-flex;align-items:center;gap:3px">${typeIcons[t]||icon('message-circle',12)}</span>
          <span class="profile-session-date">${d}</span>
          <span>${escHtml(s.label)}</span>
        </div>`;
      }).join('')}
    </div>

  </div>`;
}

async function synthesizeMeinProfil() {
  const btn    = document.getElementById('syntheseBtn');
  const result = document.getElementById('syntheseResult');
  if (!_hasActiveAiKey()) { showToast(_missingAiKeyMessage(), 'error'); return; } // v6.60

  btn.disabled = true;
  btn.innerHTML = '<span class="synthese-spin">✦</span> Wird erstellt…';
  result.style.display = 'block';
  result.innerHTML = `<div class="synthese-box" style="color:var(--muted)">Deine KI analysiert deine Gespräche und Gedanken…</div>`;

  const data = getMeinProfilData();
  const lines = [];
  lines.push(`Gespräche insgesamt: ${data.sessions.length}`);
  lines.push(`Davon Gedanken-Sitzungen: ${data.sessions.filter(s=>s.type==='gedanken').length}`);
  if (data.topTopics.length)    lines.push(`Häufigste Themen: ${data.topTopics.map(t=>t.topic).join(', ')}`);
  if (data.myWishes.length)     lines.push(`Eigene Wünsche & Ziele:\n${data.myWishes.slice(0,8).map(w=>'- '+w.text).join('\n')}`);
  if (data.myCommitments.length)lines.push(`Vereinbarungen die ich eingegangen bin:\n${data.myCommitments.slice(0,6).map(c=>'- '+c.text).join('\n')}`);
  if (data.keyThoughts.length)  lines.push(`Kerngedanken aus Reflexionen:\n${data.keyThoughts.slice(0,6).map(t=>'- '+t.text).join('\n')}`);
  if (data.openTopics.length)   lines.push(`Offene Themen:\n${data.openTopics.slice(0,6).map(t=>'- '+t.text).join('\n')}`);

  const prompt = getEditablePromptText('builtin_self_synthesis')
    .replace(/\{\{personData\}\}/g, lines.join('\n\n'));

  try {
    const { text, inputTokens, outputTokens } = await callClaudeAPI(prompt);
    if (data.sessions[0]) {
      addTokensToSession(data.sessions[0], inputTokens, outputTokens);
      saveSessions();
      saveToArchive(data.sessions[0]).catch(()=>{});
    }
    result.innerHTML = `<div class="synthese-box">${escHtml(text)}</div>`;
  } catch(e) {
    result.innerHTML = `<div class="synthese-box" style="color:var(--red)">Fehler: ${escHtml(e.message)}</div>`;
  } finally {
    btn.disabled = false;
    btn.innerHTML = '✦ Selbst-Synthese';
  }
}

function renderPersonProfile(name) {
  const el   = document.getElementById('personsView');
  const data = getPersonData(name);
  const typeIcons2 = { arbeit: icon('briefcase',12), privat: icon('message-circle',12), wissen: icon('brain',12), gedanken: icon('message-square',12) };

  const firstDate = data.firstContact ? new Date(data.firstContact).toLocaleDateString('de-DE',{month:'long',year:'numeric'}) : '–';
  const lastDate  = data.lastContact  ? new Date(data.lastContact).toLocaleDateString('de-DE',{month:'long',year:'numeric'}) : '–';

  const section = (title, items, renderItem) => items.length === 0 ? '' : `
    <div class="work-section">
      <div class="work-section-title">${title}</div>
      ${items.map(renderItem).join('')}
    </div>`;

  const itemRow = (ico, text, meta='') => `
    <div class="work-item"><span>${ico}</span>
      <div><div>${escHtml(text)}</div>${meta ? `<div class="work-item-meta">${meta}</div>` : ''}</div>
    </div>`;

  el.innerHTML = `<div style="max-width:820px; margin:0 auto; padding:4px 0 32px">

    <button class="profile-back" onclick="renderPersonsView()">← Alle Personen</button>

    <div class="profile-header">
      <div style="display:flex; align-items:flex-start; gap:14px; flex:1; min-width:0">
        <div style="display:flex; flex-direction:column; align-items:center; gap:4px; flex-shrink:0">
          ${_avatarHtml(name, 64, true)}
          ${getPersonPhoto(name) ? `<button onclick="removePersonPhoto('${escHtml(name).replace(/'/g,"\\'")}')" style="background:none;border:none;color:var(--muted);font-size:0.68rem;cursor:pointer;padding:0">entfernen</button>` : ''}
        </div>
        <div style="flex:1; min-width:0">
        <div class="profile-name">${escHtml(name)}</div>
        <div class="profile-stats">
          ${data.sessions.length} Gespräch${data.sessions.length!==1?'e':''}
          ${data.firstContact !== data.lastContact ? ` · ${firstDate} – ${lastDate}` : ` · ${lastDate}`}
        </div>
        <div style="margin-top:8px; display:flex; align-items:center; gap:8px">
          <span style="font-size:0.76rem; color:var(--muted); white-space:nowrap; display:inline-flex;align-items:center;gap:4px">${icon('link',11)} Beziehung:</span>
          <input id="relCtxInput"
            type="text"
            value="${escHtml(getRelationship(name))}"
            placeholder="z.B. Freundin · Kollegin · Vorgesetzte · Therapeutin"
            style="flex:1; background:var(--surface2); border:1px solid var(--border); border-radius:6px; padding:5px 10px; color:var(--text); font-size:0.81rem; outline:none; transition:border-color 0.2s"
            onfocus="this.style.borderColor='var(--accent)'"
            onblur="this.style.borderColor='var(--border)'; saveRelationship('${escHtml(name).replace(/'/g,"\\'")}', this.value)"
            onkeydown="if(event.key==='Enter') this.blur()" />
        </div>
        </div>
      </div>
      <div style="display:flex; gap:8px; align-items:flex-start; flex-wrap:wrap">
        <button class="btn btn-primary" id="syntheseBtn" onclick="synthesizePerson('${escHtml(name).replace(/'/g,"\\'")}')">
          ✦ Profil-Synthese
        </button>
        <button class="btn btn-ghost" title="Person ausblenden (reversibel)"
          onclick="deletePerson('${escHtml(name).replace(/'/g,"\\'")}')">Ausblenden</button>
        <button class="btn btn-ghost" title="Person endgültig löschen" style="color:var(--red); border-color:rgba(239,68,68,0.3); display:inline-flex;align-items:center;gap:5px"
          onclick="deletePersonPermanently('${escHtml(name).replace(/'/g,"\\'")}')">
          ${icon('trash-2',12)} Löschen</button>
      </div>
    </div>

    <div id="syntheseResult" style="display:none"></div>

    ${section(`${icon('target',13,'margin-right:5px')} Wünsche & Bedürfnisse`, data.wishes,
      w => itemRow('→', w.text, `${w.dateStr} · ${w.sessionLabel}`))}

    ${section(`${icon('check',13,'margin-right:5px')} Vereinbarungen`, data.agreements,
      a => itemRow(icon('check',11,'color:var(--green)'), a.text, `${a.dateStr} · ${a.sessionLabel}`))}

    ${section(`${icon('clock',13,'margin-right:5px')} Offene Themen`, data.openTopics,
      t => itemRow('○', t.text, `${t.dateStr} · ${t.sessionLabel}`))}

    ${section(`${icon('check-circle',13,'margin-right:5px')} Aufgaben (Arbeit)`, data.workTasks,
      t => itemRow(icon('square',12), t.task, `${t.person ? t.person : ''} ${t.deadline ? '· Fällig: '+t.deadline : ''} · ${t.dateStr}`))}

    ${data.topTopics.length ? `<div class="work-section">
      <div class="work-section-title">${icon('tag',13,'margin-right:5px')} Häufige Themen</div>
      <div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:4px">
        ${data.topTopics.map(t=>`<span class="person-topic-chip" style="font-size:0.72rem">${escHtml(t.topic)}${t.count>1?` ×${t.count}`:''}</span>`).join('')}
      </div>
    </div>` : ''}

    <div class="work-section">
      <div class="work-section-title">${icon('calendar',13,'margin-right:5px')} Gespräche</div>
      ${data.sessions.map(s => {
        const d = new Date(s.date).toLocaleDateString('de-DE',{day:'numeric',month:'short',year:'numeric'});
        const t = s.type || 'privat';
        return `<div class="profile-session-row" onclick="showTranscript(sessions.find(x=>x.id==='${s.id}'))">
          <span class="profile-session-type sc-type sc-type-${t}" style="display:inline-flex;align-items:center;gap:3px">${typeIcons2[t]||icon('message-circle',12)}</span>
          <span class="profile-session-date">${d}</span>
          <span>${escHtml(s.label)}</span>
        </div>`;
      }).join('')}
    </div>

  </div>`;
}

async function synthesizePerson(name) {
  const btn = document.getElementById('syntheseBtn');
  const result = document.getElementById('syntheseResult');
  if (!_hasActiveAiKey()) { showToast(_missingAiKeyMessage(), 'error'); return; } // v6.60

  btn.disabled = true;
  btn.innerHTML = '<span class="synthese-spin">✦</span> Wird erstellt…';
  result.style.display = 'block';
  result.innerHTML = `<div class="synthese-box" style="color:var(--muted)">Deine KI analysiert alle Gespräche mit ${escHtml(name)}…</div>`;

  const data = getPersonData(name);
  const firstDate = data.firstContact ? new Date(data.firstContact).toLocaleDateString('de-DE') : '–';
  const lastDate  = data.lastContact  ? new Date(data.lastContact).toLocaleDateString('de-DE')  : '–';

  const relContext = getRelationship(name);
  const lines = [];
  lines.push(`Person: ${name}`);
  if (relContext) lines.push(`Beziehung des Nutzers zu ${name}: ${relContext}`);
  lines.push(`Gespräche: ${data.sessions.length} (${firstDate} – ${lastDate})`);
  if (data.topTopics.length)   lines.push(`Häufige Themen: ${data.topTopics.map(t=>t.topic).join(', ')}`);
  if (data.wishes.length)      lines.push(`Wünsche/Bedürfnisse:\n${data.wishes.slice(0,8).map(w=>'- '+w.text).join('\n')}`);
  if (data.agreements.length)  lines.push(`Vereinbarungen:\n${data.agreements.slice(0,6).map(a=>'- '+a.text).join('\n')}`);
  if (data.openTopics.length)  lines.push(`Offene Themen:\n${data.openTopics.slice(0,6).map(t=>'- '+t.text).join('\n')}`);

  const prompt = getEditablePromptText('builtin_person_profile')
    .replace(/\{\{personData\}\}/g, lines.join('\n\n'))
    .replace(/\{\{personName\}\}/g, name);

  try {
    const { text, inputTokens, outputTokens } = await callClaudeAPI(prompt);
    // Tokens auf erste verfügbare Session dieser Person buchen
    if (data.sessions[0]) {
      addTokensToSession(data.sessions[0], inputTokens, outputTokens);
      saveSessions();
      saveToArchive(data.sessions[0]).catch(()=>{});
    }
    result.innerHTML = `<div class="synthese-box">${escHtml(text)}</div>`;
  } catch(e) {
    result.innerHTML = `<div class="synthese-box" style="color:var(--red)">Fehler: ${escHtml(e.message)}</div>`;
  } finally {
    btn.disabled = false;
    btn.innerHTML = '✦ Profil-Synthese';
  }
}

function renderCostsView() {
  const el = document.getElementById('costsView');
  if (!el) return;

  const done = sessions.filter(s => s.status === 'done' || (s.utterances && s.utterances.length > 0));
  if (done.length === 0) {
    el.innerHTML = '<div class="browser-empty">Noch keine abgeschlossenen Sitzungen vorhanden.</div>';
    return;
  }

  // v6.49: Globales Kosten-Log lesen (Semantiksuche, Prompt-Generator etc.)
  const globalLog = JSON.parse(localStorage.getItem('distill_globalCostLog') || '[]');
  const globalByLabel = {};
  let totalGlobalEur = 0;
  const globalRate = USD_TO_EUR_FALLBACK;
  globalLog.forEach(entry => {
    const lbl = entry.label || 'Sonstige';
    if (!globalByLabel[lbl]) globalByLabel[lbl] = { calls: 0, input: 0, output: 0, eur: 0 };
    const cost = ((entry.input || 0) / 1e6 * PRICING.claude.inputPerMToken
                + (entry.output || 0) / 1e6 * PRICING.claude.outputPerMToken) * globalRate;
    globalByLabel[lbl].calls++;
    globalByLabel[lbl].input  += entry.input  || 0;
    globalByLabel[lbl].output += entry.output || 0;
    globalByLabel[lbl].eur   += cost;
    totalGlobalEur += cost;
  });

  // Gesamtkosten – werden nach byMonth-Aufbau aus den Monatssummen aggregiert (weiter unten).
  // Vorläufige Initialisierung, Werte werden nach der Monatsgruppierung gesetzt.
  let totalAsmEur = 0;

  // Monatsgruppen:
  // AssemblyAI-Kosten  → Transkriptionsdatum (processedAt), Fallback date
  // KI-Kosten          → je Log-Eintrag einzeln mit eigenem Datum (claudeCostLog), providerbewusst (v6.59)
  //                      Fallback für alte Sitzungen: claudeLastCallAt / processedAt
  const byMonth = {};

  const getOrCreateMonth = (dateStr) => {
    const d   = new Date(dateStr);
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
    const lbl = d.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
    if (!byMonth[key]) byMonth[key] = { label: lbl, sessions: new Map(), asmEur: 0, providerEur: {} }; // v6.59: providerEur statt claudeEur
    return key;
  };

  const getOrCreateEntry = (key, s) => {
    if (!byMonth[key].sessions.has(s.id))
      byMonth[key].sessions.set(s.id, { s, asmEur: 0, providerEur: {} }); // v6.59
    return byMonth[key].sessions.get(s.id);
  };

  // v6.59: Kosten einem Anbieter zuschreiben (statt fest "claude")
  const addProviderEur = (obj, provider, eur) => {
    obj.providerEur[provider] = (obj.providerEur[provider] || 0) + eur;
  };
  const sumProviderEur = (providerEur) => Object.values(providerEur).reduce((a, b) => a + b, 0);

  done.forEach(s => {
    const rate = getSessionRate(s);
    const c    = calculateSessionCost(s);

    // AssemblyAI → Transkriptions-Monat
    const keyAsm = getOrCreateMonth(s.processedAt || s.date);
    const asmEur = c.assemblyai * rate;
    byMonth[keyAsm].asmEur += asmEur;
    getOrCreateEntry(keyAsm, s).asmEur += asmEur;

    // KI-Anbieter → je Log-Eintrag einzeln, providerbewusst (v6.59)
    if (s.claudeCostLog && s.claudeCostLog.length > 0) {
      s.claudeCostLog.forEach(entry => {
        const keyCla   = getOrCreateMonth(entry.date);
        const provider = entry.provider || 'claude'; // alte Einträge ohne provider-Feld = Claude
        const eur      = calcLogEntryCost(entry) * rate;
        addProviderEur(byMonth[keyCla], provider, eur);
        addProviderEur(getOrCreateEntry(keyCla, s), provider, eur);
      });
    } else if (c.claude > 0) {
      // Fallback für alte Sitzungen ohne Log
      const keyCla = getOrCreateMonth(s.claudeLastCallAt || s.processedAt || s.date);
      const eur    = c.claude * rate;
      addProviderEur(byMonth[keyCla], 'claude', eur);
      addProviderEur(getOrCreateEntry(keyCla, s), 'claude', eur);
    }
  });
  // Map → Array für Rendering
  Object.values(byMonth).forEach(m => { m.sessions = Array.from(m.sessions.values()); });

  // Gesamtsummen aus Monatswerten ableiten (korrekte Zuordnung nach Kostenentstehungs-Zeitpunkt)
  const totalByProvider = {}; // v6.59: { claude: eur, mistral: eur, … }
  Object.values(byMonth).forEach(m => {
    totalAsmEur += m.asmEur;
    Object.entries(m.providerEur).forEach(([prov, eur]) => {
      totalByProvider[prov] = (totalByProvider[prov] || 0) + eur;
    });
  });
  const totalAiEur   = sumProviderEur(totalByProvider);
  const totalAllEur  = totalAsmEur + totalAiEur + totalGlobalEur;

  const pricingUpdated = PRICING.assemblyai.updatedAt;

  el.innerHTML = `
  <div style="max-width:820px; margin:0 auto; padding:8px 0 32px">

    <div style="display:flex; align-items:center; margin-bottom:20px">
      <h2 style="font-size:1.1rem; font-weight:700; display:flex; align-items:center; gap:7px">
        ${icon('bar-chart-2',16)} API-Kosten
        <button class="help-icon" data-help="Übersicht deiner API-Nutzungskosten. AssemblyAI für Transkription, Anthropic Claude für Analysen – aufgeschlüsselt nach Monat und Sitzung. Preise werden in Euro angezeigt." onclick="showHelpTooltip(this)">?</button>
      </h2>
    </div>

    <!-- Gesamtübersicht (v6.59: eine Card pro tatsächlich genutztem KI-Anbieter) -->
    <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:14px; margin-bottom:28px">
      ${costCard(icon('mic',13,'margin-right:4px') + ' AssemblyAI', PRICING.assemblyai.model, fmtEur(totalAsmEur),
          `$${(PRICING.assemblyai.perMinute + PRICING.assemblyai.diarizationPerMin).toFixed(4)}/min (inkl. Diarization)`,
          PRICING.assemblyai.source)}
      ${Object.keys(totalByProvider).sort().map(prov => {
          const p = PRICING[prov];
          if (!p) return '';
          const priceLine = prov === 'ollama'
            ? 'Lokal – keine API-Kosten'
            : prov === 'mistral' && p.originalEur
              ? `${p.originalEur.input.toFixed(2)} €/1M Input · ${p.originalEur.output.toFixed(2)} €/1M Output`
              : `$${(p.inputPerMToken / 1e6).toFixed(7)}/Token Input · $${(p.outputPerMToken / 1e6).toFixed(7)}/Token Output`;
          return costCard('✦ ' + p.name, p.model, fmtEur(totalByProvider[prov]), priceLine, p.source);
        }).join('')}
      <div style="background:color-mix(in srgb, var(--accent) 10%, transparent); border:1px solid color-mix(in srgb, var(--accent) 30%, transparent);
                  border-radius:12px; padding:18px; text-align:center">
        <div style="font-size:0.75rem; color:var(--muted); margin-bottom:4px; text-transform:uppercase; letter-spacing:0.06em">Gesamt</div>
        <div style="font-size:1.8rem; font-weight:800; color:var(--accent2)">${fmtEur(totalAllEur)}</div>
        <div style="font-size:0.72rem; color:var(--muted); margin-top:6px">${done.length} Sitzung${done.length!==1?'en':''}</div>
        <div style="font-size:0.65rem; color:var(--muted); margin-top:8px; border-top:1px solid var(--border); padding-top:8px">
          Preise Stand: ${pricingUpdated}
        </div>
      </div>
    </div>

    <!-- Monatsweise Aufschlüsselung -->
    ${Object.keys(byMonth).sort().reverse().map(key => {
      const m = byMonth[key];
      const mAiEur    = sumProviderEur(m.providerEur);
      const mTotalEur = m.asmEur + mAiEur;
      return `
      <div style="margin-bottom:24px">
        <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px">
          <h3 style="font-size:0.88rem; font-weight:700; color:var(--accent2)">${m.label}</h3>
          <span style="font-size:0.82rem; color:var(--green); font-weight:600">${fmtEur(mTotalEur)}</span>
        </div>
        <table style="width:100%; border-collapse:collapse; font-size:0.8rem">
          <thead>
            <tr style="color:var(--muted); font-size:0.72rem; text-transform:uppercase; letter-spacing:0.05em">
              <th style="text-align:left; padding:6px 8px; border-bottom:1px solid var(--border)">Sitzung</th>
              <th style="text-align:left; padding:6px 8px; border-bottom:1px solid var(--border)">Datum</th>
              <th style="text-align:right; padding:6px 8px; border-bottom:1px solid var(--border)">Dauer</th>
              <th style="text-align:right; padding:6px 8px; border-bottom:1px solid var(--border)">AssemblyAI</th>
              <th style="text-align:left; padding:6px 8px; border-bottom:1px solid var(--border)">Modell(e)</th>
              <th style="text-align:right; padding:6px 8px; border-bottom:1px solid var(--border)">Gesamt</th>
            </tr>
          </thead>
          <tbody>
            ${m.sessions.map(({s, asmEur, providerEur}) => {
              const aiEur    = sumProviderEur(providerEur);
              const rowTotal = asmEur + aiEur;
              // Tooltip zeigt alle Log-Einträge dieser Session
              const logTip = (s.claudeCostLog && s.claudeCostLog.length > 1)
                ? `${s.claudeCostLog.length} Analyse-Aufrufe`
                : '';
              return `
            <tr style="border-bottom:1px solid var(--border); cursor:pointer"
                onclick="showTranscript(sessions.find(x=>x.id==='${s.id}'))"
                onmouseover="this.style.background='color-mix(in srgb, var(--accent) 5%, transparent)'"
                onmouseout="this.style.background=''">
              <td style="padding:8px 8px; font-weight:600; max-width:180px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap">${escHtml(s.label)}</td>
              <td style="padding:8px 8px; color:var(--muted)">
                <div>${new Date(s.processedAt || s.date).toLocaleDateString('de-DE')}</div>
                ${s.claudeLastCallAt ? `<div style="font-size:0.68rem;opacity:0.6;margin-top:2px">${icon('sparkles',10,'margin-right:2px;vertical-align:middle')}Analyse: ${new Date(s.claudeLastCallAt).toLocaleDateString('de-DE')}${logTip ? ` (${logTip})` : ''}</div>` : ''}
              </td>
              <td style="padding:8px 8px; text-align:right; color:var(--muted)">${s.duration ? formatDuration(s.duration) : '?'}</td>
              <td style="padding:8px 8px; text-align:right">${asmEur > 0 ? fmtEur(asmEur) : '—'}</td>
              <td style="padding:8px 8px">${_providerChips(providerEur)}</td>
              <td style="padding:8px 8px; text-align:right; font-weight:700; color:var(--green)">${fmtEur(rowTotal)}</td>
            </tr>`;}).join('')}
            <tr style="font-weight:700; font-size:0.78rem; color:var(--muted); background:rgba(255,255,255,0.02)">
              <td colspan="3" style="padding:8px 8px">Monatssumme</td>
              <td style="padding:8px 8px; text-align:right">${fmtEur(m.asmEur)}</td>
              <td style="padding:8px 8px; text-align:left">${fmtEur(mAiEur)}</td>
              <td style="padding:8px 8px; text-align:right; color:var(--green)">${fmtEur(mTotalEur)}</td>
            </tr>
          </tbody>
        </table>
      </div>`;
    }).join('')}

    <!-- v6.49: Sonstige API-Kosten (nicht sitzungsbezogen) -->
    ${Object.keys(globalByLabel).length > 0 ? `
    <div style="margin-bottom:24px">
      <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px">
        <h3 style="font-size:0.88rem; font-weight:700; color:var(--accent2)">Sonstige API-Kosten <span style="font-size:0.72rem; font-weight:400; color:var(--muted)">(nicht sitzungsbezogen)</span></h3>
        <span style="font-size:0.82rem; color:var(--green); font-weight:600">${fmtEur(totalGlobalEur)}</span>
      </div>
      <table style="width:100%; border-collapse:collapse; font-size:0.8rem">
        <thead>
          <tr style="color:var(--muted); font-size:0.72rem; text-transform:uppercase; letter-spacing:0.05em">
            <th style="text-align:left; padding:6px 8px; border-bottom:1px solid var(--border)">Funktion</th>
            <th style="text-align:right; padding:6px 8px; border-bottom:1px solid var(--border)">Aufrufe</th>
            <th style="text-align:right; padding:6px 8px; border-bottom:1px solid var(--border)">Input-Tokens</th>
            <th style="text-align:right; padding:6px 8px; border-bottom:1px solid var(--border)">Output-Tokens</th>
            <th style="text-align:right; padding:6px 8px; border-bottom:1px solid var(--border)">Kosten</th>
          </tr>
        </thead>
        <tbody>
          ${Object.entries(globalByLabel).map(([lbl, g]) => `
          <tr style="border-bottom:1px solid var(--border)">
            <td style="padding:8px 8px; font-weight:600">${escHtml(lbl)}</td>
            <td style="padding:8px 8px; text-align:right; color:var(--muted)">${g.calls}</td>
            <td style="padding:8px 8px; text-align:right; color:var(--muted)">${g.input.toLocaleString('de-DE')}</td>
            <td style="padding:8px 8px; text-align:right; color:var(--muted)">${g.output.toLocaleString('de-DE')}</td>
            <td style="padding:8px 8px; text-align:right; font-weight:700; color:var(--green)">${fmtEur(g.eur)}</td>
          </tr>`).join('')}
          <tr style="font-weight:700; font-size:0.78rem; color:var(--muted); background:rgba(255,255,255,0.02)">
            <td colspan="4" style="padding:8px 8px">Summe</td>
            <td style="padding:8px 8px; text-align:right; color:var(--green)">${fmtEur(totalGlobalEur)}</td>
          </tr>
        </tbody>
      </table>
    </div>` : ''}

    <!-- Preishinweis -->
    <div style="margin-top:16px; padding:12px 16px; background:rgba(107,114,128,0.08);
                border:1px solid var(--border); border-radius:10px; font-size:0.75rem; color:var(--muted); line-height:1.6">
      <strong style="color:var(--text); display:inline-flex; align-items:center; gap:4px">${icon('info',13)} Preishinweis</strong> – Stand ${pricingUpdated} · Fallback-Kurs 1 USD = ${USD_TO_EUR_FALLBACK} € (Tageskurs wird pro Sitzung gespeichert)<br>
      Originalpreise der Anbieter sind in USD. Alle Beträge hier in Euro umgerechnet.<br>
      AssemblyAI: <a href="${PRICING.assemblyai.source}" target="_blank" style="color:var(--accent)">assemblyai.com/pricing</a> ·
      Claude: <a href="${PRICING.claude.source}" target="_blank" style="color:var(--accent)">platform.claude.com/docs/pricing</a><br>
      Claude-Kosten werden erst nach einer Analyse angezeigt (Token-Tracking ab v2.2).
      Bestehende Sitzungen ohne Token-Daten zeigen nur AssemblyAI-Kosten.
    </div>
  </div>`;
}

// v6.59: Modell-Chips für die Kosten-Tabelle – ein Chip pro tatsächlich genutztem Anbieter dieser Sitzung
const _PROVIDER_CHIP_COLORS = {
  claude:  { bg: '#EEEDFE', fg: '#26215C' },
  mistral: { bg: '#FAEEDA', fg: '#412402' },
  ollama:  { bg: '#E3F5E9', fg: '#0B4222' }, // v6.63
};
function _providerChips(providerEur) {
  // v6.63: kein eur>0-Filter mehr – Ollama kostet 0€, soll aber trotzdem als genutztes Modell erscheinen
  const entries = Object.entries(providerEur || {});
  if (!entries.length) return '<span style="color:var(--muted)">—</span>';
  return entries.map(([prov, eur]) => {
    const c = _PROVIDER_CHIP_COLORS[prov] || { bg: 'var(--surface2)', fg: 'var(--text)' };
    const label = PRICING[prov]?.name || prov;
    return `<span style="background:${c.bg}; color:${c.fg}; border-radius:999px; padding:2px 9px; font-size:0.68rem; font-weight:600; white-space:nowrap; display:inline-block; margin:1px 4px 1px 0">${escHtml(label)} · ${fmtEur(eur)}</span>`;
  }).join('');
}

function costCard(title, model, amount, pricing, source) {
  return `<div style="background:var(--surface2); border:1px solid var(--border); border-radius:12px; padding:18px">
    <div style="font-size:0.75rem; color:var(--muted); margin-bottom:4px; text-transform:uppercase; letter-spacing:0.06em">${title}</div>
    <div style="font-size:1.6rem; font-weight:800; color:var(--text); margin-bottom:6px">${amount}</div>
    <div style="font-size:0.68rem; color:var(--muted); margin-bottom:4px">${model}</div>
    <div style="font-size:0.68rem; color:var(--muted); border-top:1px solid var(--border); padding-top:8px; margin-top:8px">
      ${pricing}<br>
      <a href="${source}" target="_blank" style="color:var(--accent)">Preisseite →</a>
    </div>
  </div>`;
}

function toggleHiddenPersons() {
  const el = document.getElementById('personsView');
  if (!el) return;
  el.dataset.showHidden = el.dataset.showHidden === '1' ? '0' : '1';
  renderPersonsView();
}

function unhidePerson(name) {
  const key = _personKey(name); // v6.55: Merge-Schlüssel statt exaktem Namen
  const hidden = getHiddenPersons().filter(h => _personKey(h) !== key);
  localStorage.setItem('hiddenPersons', JSON.stringify(hidden));
  renderPersonsView();
  showToast(`"${name}" wieder eingeblendet`, 'ok');
}

// ═══════════════════════════════════════════════════
