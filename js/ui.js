// ── Upload-Panel (Neue Aufnahme – Grid-Column) ────────────────────────────
function openUploadPanel() {
  document.getElementById('uploadPanel')?.classList.add('open');
  document.getElementById('uploadOverlay')?.classList.add('open');
  closeSidenav();
  if (typeof closeSessionSidebar === 'function') closeSessionSidebar(); // v5.17: Chat-Sidebar zuerst schließen (z-index 200 > 150)
  // Ordner-Selects sofort aus Cache befüllen, dann frisch aus Drive nachladen
  if (typeof renderSubfolderList === 'function') renderSubfolderList(rememberedFolders || []);
  if (typeof loadDriveSubfolders === 'function' && driveToken && driveFolderId) loadDriveSubfolders();
}
function _openUploadPanel_unused() {
  document.querySelector('.layout')?.classList.add('panel-open');
  closeSidenav();
}
function closeUploadPanel() {
  document.getElementById('uploadPanel')?.classList.remove('open');
  document.getElementById('uploadOverlay')?.classList.remove('open');
}
function _closeUploadPanel_unused() {
  document.querySelector('.layout')?.classList.remove('panel-open');
}

// ── Sidenav Mobile Toggle ──────────────────────────────────────────────────
function toggleSidenav() {
  const nav = document.getElementById('sidenav');
  const overlay = document.getElementById('sidenavOverlay');
  if (!nav) return;
  const isOpen = nav.classList.contains('mobile-open');
  if (isOpen) {
    nav.classList.remove('mobile-open');
    if (overlay) overlay.style.display = 'none';
  } else {
    nav.classList.add('mobile-open');
    if (overlay) overlay.style.display = 'block';
  }
}
function closeSidenav() {
  document.getElementById('sidenav')?.classList.remove('mobile-open');
  const overlay = document.getElementById('sidenavOverlay');
  if (overlay) overlay.style.display = 'none';
}

// ── Aktiven Nav-Link setzen ────────────────────────────────────────────────
function setSidenavActive(el) {
  document.querySelectorAll('.sidenav-item').forEach(i => i.classList.remove('active'));
  if (el) el.classList.add('active');
  // Auf Mobile Sidenav schließen nach Klick
  if (window.innerWidth <= 768) closeSidenav();
}

// TRANSCRIPT RENDERING
// ═══════════════════════════════════════════════════
// ═══════════════════════════════════════════════════
// SESSION BROWSER
// ═══════════════════════════════════════════════════
// v4.83: Hero-Startseite ein-/ausblenden
function showHero() {
  const hero = document.getElementById('heroView');
  const browser = document.getElementById('browserView');
  const transcript = document.getElementById('transcriptCard');
  if (hero) hero.classList.remove('hidden');
  if (browser) browser.classList.remove('visible');
  if (transcript) transcript.classList.remove('visible');
  // Alle Overlays schließen
  ['costsView','personsView','archView','promptsView','projectsView','contactsView'].forEach(id => {
    const el = document.getElementById(id); if (el) el.style.display = 'none';
  });
  // Fähnchen + Sidebar verstecken
  const flap = document.getElementById('sdcFlap');
  if (flap) flap.classList.add('hidden');
  document.getElementById('projAssistFlap')?.classList.add('hidden'); // v5.93
  if (typeof closeSessionSidebar === 'function') closeSessionSidebar();
  // Sidenav-Aktiv zurücksetzen
  document.querySelectorAll('.sidenav-item.active').forEach(el => el.classList.remove('active'));
}
function hideHero() {
  const hero = document.getElementById('heroView');
  if (hero) hero.classList.add('hidden');
}

function showBrowser() {
  hideHero(); // v4.83: Hero verstecken
  document.getElementById('browserView').classList.add('visible');
  document.getElementById('transcriptCard').classList.remove('visible');
  // Alle Overlay-Views schliessen
  ['costsView','personsView','archView','promptsView','projectsView','contactsView'].forEach(id => {
    const el = document.getElementById(id); if (el) el.style.display = 'none';
  });
  // v4.76: Fahnchen ausblenden + Sidebar zuklappen
  const flap = document.getElementById('sdcFlap');
  if (flap) flap.classList.add('hidden');
  document.getElementById('projAssistFlap')?.classList.add('hidden'); // v5.93
  if (typeof closeSessionSidebar === 'function') closeSessionSidebar();
  currentSessionId = null;
  renderBrowser();
}

function renderBrowser(filter = '') {
  const contactFilter  = document.getElementById('contactFilter')?.value || '';
  const projectFilter  = document.getElementById('projectFilter')?.value || '';
  const analysisFilter = document.getElementById('analysisFilter')?.value || '';
  const exportFilter   = document.getElementById('exportFilter')?.value || '';
  const searchVal = filter || document.getElementById('sidebarSearchMain')?.value || '';
  const grid = document.getElementById('sessionGrid');
  if (!grid) return;

  updateContactFilterDropdown();
  updateProjectFilterDropdown();

  // Sessions anzeigen: 'done'/'error' ODER wenn utterances vorhanden (aus Drive geladen)
  let list = sessions.filter(s =>
    s.status === 'done' || s.status === 'error' ||
    (s.utterances && s.utterances.length > 0)
  );

  if (contactFilter) {
    const contactProjectIds = new Set(getProjectsForContact(contactFilter).map(p => p.id));
    list = list.filter(s => contactProjectIds.has(s.projectId));
  }
  if (projectFilter) list = list.filter(s => s.projectId === projectFilter);
  if (analysisFilter === 'none') list = list.filter(s => !_sessionHasAnalysis(s));
  if (exportFilter === 'exported') list = list.filter(s => !!s.exportedAt);
  if (exportFilter === 'not-exported') list = list.filter(s => !s.exportedAt);

  if (searchVal.trim()) {
    const q = searchVal.toLowerCase();
    list = list.filter(s =>
      (s.label||'').toLowerCase().includes(q) ||
      (s.filename||'').toLowerCase().includes(q) ||
      (s.speakerA||'').toLowerCase().includes(q) ||
      (s.speakerB||'').toLowerCase().includes(q)
    );
  }

  list.sort((a, b) => new Date(b.date) - new Date(a.date));

  if (list.length === 0) {
    grid.innerHTML = `<div class="browser-empty">${searchVal || contactFilter ? 'Keine Treffer für diese Suche.' : 'Noch keine Sitzungen vorhanden.<br>Lade eine Aufnahme hoch, um zu starten.'}</div>`;
    return;
  }

  // ── Sync-Toolbar-Buttons ────────────────────────────────────────────────
  document.getElementById('viewGrid')?.classList.toggle('active', currentView === 'grid');
  document.getElementById('viewTimeline')?.classList.toggle('active', currentView === 'timeline');

  grid.innerHTML = '';
  list.forEach(s => {
    const card = document.createElement('div');
    const _typeClass = { arbeit: 'card-arbeit', privat: 'card-privat', gedanken: 'card-gedanken' }[s.type || 'privat'] || 'card-privat';
    card.className = 'session-card ' + _typeClass + (selectedIds.has(s.id) ? ' selected' : '');
    card.dataset.id = s.id;
    card.onclick = () => {
      if (selectMode) toggleCardSelect({ stopPropagation: ()=>{} }, s.id);
      else showTranscript(s);
    };
    const dur = s.duration ? formatDuration(s.duration) : '?';
    const statusClass = s.status === 'done' ? 'done' : 'error';
    const statusLabel = s.status === 'done'
      ? `${icon('check-circle',11,'margin-right:3px;color:var(--green)')} Transkribiert`
      : `${icon('x-circle',11,'margin-right:3px;color:var(--red)')} Fehler`;
    const tagsHtml = (s.tags||[]).map(t => `<span class="sc-tag">${escHtml(t)}</span>`).join('');
    const typeIconMap  = { arbeit: 'briefcase', privat: 'message-circle', wissen: 'brain', gedanken: 'message-square' };
    const typeLabel    = { arbeit: 'Arbeit', privat: 'Privat', wissen: 'Wissen', gedanken: 'Gedanken' };
    const typeCls      = { arbeit: 'sc-type-arbeit', privat: 'sc-type-privat', wissen: 'sc-type-wissen', gedanken: 'sc-type-gedanken' };
    const t = s.type || 'privat';
    card.innerHTML = `
      <div class="card-checkbox">${selectedIds.has(s.id) ? icon('check',11) : ''}</div>
      <div class="sc-actions" onclick="event.stopPropagation()">
        <button class="sc-btn del" onclick="deleteSession(event,'${s.id}')" style="display:inline-flex;align-items:center;justify-content:center">${icon('trash-2',13)}</button>
      </div>
      <div class="sc-icon">${icon(typeIconMap[t]||'message-circle', 17)}</div>
      <div class="sc-body">
        <span class="sc-type ${typeCls[t]||'sc-type-privat'}">${icon(typeIconMap[t]||'message-circle',11)} ${typeLabel[t]||'Privat'}</span>
        ${(()=>{ const proj = getProjectById(s.projectId); return proj ? `<span class="sc-project-badge" style="background:${proj.color}">${icon('layers',10,'margin-right:3px')}${escHtml(proj.name)}</span>` : ''; })()}
        <div class="sc-name">${escHtml(s.label)}</div>
        ${s.persons?.length ? `<div class="sc-persons" style="display:flex;align-items:center;gap:5px">${icon('users',12,'margin-right:3px')} ${s.persons.map(p=>escHtml(p)).join(' · ')}</div>` : ''}
        <div class="sc-meta">
          ${new Date(s.date).toLocaleDateString('de-DE', {day:'numeric',month:'long',year:'numeric'})}<br>
          ${s.source === 'scan_import'
            ? `Dokument · ${s.pageCount ?? (s.utterances||[]).length} Seite${((s.pageCount ?? (s.utterances||[]).length) !== 1) ? 'n' : ''}`
            : `${escHtml(s.filename || '')} · ${dur}`}
        </div>
        ${s.source !== 'scan_import' ? `<div class="sc-speakers">
          ${(()=>{
            const knownSpeakers = [...new Set((s.utterances||[]).map(u=>u.speaker))].sort();
            if (knownSpeakers.length === 0) knownSpeakers.push('A','B');
            return knownSpeakers.map(sp => {
              const nm = getSpeakerName(sp, s);
              const co = getSpeakerColor(sp);
              return `<span class="sc-speaker-tag"><span class="sc-dot" style="background:${co}"></span>${escHtml(nm)}</span>`;
            }).join('');
          })()}
        </div>` : ''}
        ${s.archiveFolder ? `<div class="sc-folder">${icon('folder',12)} ${escHtml(s.archiveFolder)}</div>` : ''}
        ${tagsHtml ? `<div class="sc-tags">${tagsHtml}</div>` : ''}
        <span class="sc-status ${statusClass}">${statusLabel}</span>
        ${s.exportedAt ? `<span class="sc-status done" title="Exportiert am ${new Date(s.exportedAt).toLocaleDateString('de-DE')}">${icon('check-circle',11,'margin-right:3px;color:var(--green)')} Exportiert</span>` : ''}
      </div>
    `;
    if (selectMode) card.classList.add('select-mode');
    grid.appendChild(card);
  });
  if (selectMode) grid.classList.add('select-mode');
}

function filterBrowser() {
  const q = document.getElementById('sidebarSearchMain')?.value || '';
  renderBrowser(q);
  if (currentView === 'timeline') renderTimeline(q);
}

function updateContactFilterDropdown() {
  const sel = document.getElementById('contactFilter');
  if (!sel) return;
  const current = sel.value;
  sel.innerHTML = '<option value="">Alle Kontexte</option>';
  (contacts || []).slice().sort((a, b) => a.name.localeCompare(b.name, 'de')).forEach(c => {
    const count = getSessionsForContact(c.id).length;
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = c.name + (count > 0 ? ` (${count})` : '');
    if (c.id === current) opt.selected = true;
    sel.appendChild(opt);
  });
}

function updateProjectFilterDropdown() {
  const sel = document.getElementById('projectFilter');
  if (!sel) return;
  const current = sel.value;
  sel.innerHTML = '<option value="">Alle Projekte</option>';
  (projects || []).filter(p => p.status !== 'archived').forEach(p => {
    const count = sessions.filter(s => s.projectId === p.id).length;
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.name + (count > 0 ? ` (${count})` : '');
    if (p.id === current) opt.selected = true;
    sel.appendChild(opt);
  });
}

// v6.76: prüft, ob für eine Sitzung schon irgendeine Analyse gelaufen ist (Standard-Analysen
// oder eigene Prompts) – für den Archiv-Filter "Nur ohne Analyse"
function _sessionHasAnalysis(s) {
  return !!(s.privateAnalysis || s.workAnalysis || s.claudeChapters?.length || s.claudeTopics?.length ||
    s.claude360 || s.claudeSentiment || (s.customResults && Object.keys(s.customResults).length));
}

// ═══════════════════════════════════════════════════

// EXPORT TXT
// ═══════════════════════════════════════════════════
function exportTxt() {
  const s = getSession();
  if (!s) return;
  const text = buildTranscriptText(s);
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${s.label.replace(/[^a-z0-9äöü ]/gi,'_')}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

// ═══════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════
function formatMs(ms) {
  if (ms == null) return '?';
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  if (h > 0) return `${h}:${pad(m%60)}:${pad(s%60)}`;
  return `${pad(m)}:${pad(s%60)}`;
}
function formatDuration(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return m > 0 ? `${m} min ${s} s` : `${s} s`;
}
function pad(n) { return String(n).padStart(2, '0'); }
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function escHtml(str) {
  // v6.74: String(str ?? '') statt direktem str.replace() – verhindert einen App-weiten
  // Absturz (inkl. Transkript-Anzeige), falls ein Feld mal kein String ist, z.B. wenn ein
  // KI-Anbieter (Mistral) ein Analyse-Feld als Objekt statt als Text zurückliefert.
  return String(str ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ═══════════════════════════════════════════════════
// ERROR CARD
// ═══════════════════════════════════════════════════
function showErrorCard(message, sessionLabel) {
  document.getElementById('emptyState').style.display = 'none';
  document.getElementById('transcriptCard').classList.remove('visible');
  const card = document.getElementById('progressCard');
  card.classList.add('visible');
  document.getElementById('progressTitle').innerHTML = `${icon('x-circle',15,'color:var(--red);margin-right:5px')} Fehler bei: ` + escHtml(sessionLabel);
  document.getElementById('progressStep').textContent = '';
  document.getElementById('progressBar').style.width = '100%';
  document.getElementById('progressBar').style.background = 'var(--red)';
  document.getElementById('progressLog').innerHTML =
    `<span style="color:var(--red); white-space:pre-wrap;">${escHtml(message)}</span>\n\n` +
    `<span style="color:var(--muted)">Mögliche Lösungen:\n` +
    `• API-Key überprüfen (oben rechts)\n` +
    `• Internetverbindung prüfen\n` +
    `• Dateiformat prüfen (MP3, WAV, M4A)\n` +
    `• Browser-Konsole öffnen (F12) für Details</span>`;
}

// ═══════════════════════════════════════════════════
// TOAST
// ═══════════════════════════════════════════════════
function showToast(msg, type = 'success') {
  const t = document.getElementById('toast');
  const iconName  = type === 'success' ? 'check-circle' : type === 'warning' ? 'alert-circle' : 'x-circle';
  const iconColor = type === 'success' ? 'var(--green)'  : type === 'warning' ? '#f59e0b'       : 'var(--red)';
  t.innerHTML = icon(iconName, 14, `margin-right:6px;color:${iconColor}`) + escHtml(msg);
  t.className = 'toast show ' + type;
  setTimeout(() => t.classList.remove('show'), 3500);
}

// ═══════════════════════════════════════════════════
// CLOSE MODALS ON BACKDROP CLICK
// ═══════════════════════════════════════════════════
document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
  backdrop.addEventListener('click', e => {
    if (e.target === backdrop) backdrop.classList.remove('open');
  });
});

// ═══════════════════════════════════════════════════

// MULTI-SELEKTION
// ═══════════════════════════════════════════════════
let selectMode = false;
let selectedIds = new Set();

function toggleSelectMode() {
  selectMode = !selectMode;
  selectedIds.clear();
  const btn = document.getElementById('selectModeBtn');
  const grid = document.getElementById('sessionGrid');
  btn.classList.toggle('active', selectMode);
  btn.innerHTML = selectMode
    ? icon('x',12,'margin-right:4px') + ' Abbrechen'
    : icon('check-circle',12,'margin-right:4px') + ' Auswählen';
  grid?.classList.toggle('select-mode', selectMode);
  updateSelectionBar();
  renderBrowser();
}

function toggleCardSelect(e, id) {
  e.stopPropagation();
  if (selectedIds.has(id)) selectedIds.delete(id);
  else selectedIds.add(id);
  updateSelectionBar();
  // Karte visuell aktualisieren
  document.querySelectorAll('.session-card').forEach(card => {
    const cid = card.dataset.id;
    card.classList.toggle('selected', selectedIds.has(cid));
    const cb = card.querySelector('.card-checkbox');
    if (cb) cb.innerHTML = selectedIds.has(cid) ? icon('check',11) : '';
  });
}

function updateSelectionBar() {
  const bar = document.getElementById('selectionBar');
  const count = document.getElementById('selectionCount');
  if (selectMode && selectedIds.size > 0) {
    bar.classList.add('visible');
    count.textContent = `${selectedIds.size} Sitzung${selectedIds.size > 1 ? 'en' : ''} ausgewählt`;
  } else {
    bar.classList.remove('visible');
  }
}

function clearSelection() {
  selectedIds.clear();
  selectMode = false;
  document.getElementById('selectModeBtn').classList.remove('active');
  document.getElementById('selectModeBtn').innerHTML = icon('check-circle',12,'margin-right:4px') + ' Auswählen';
  document.getElementById('sessionGrid')?.classList.remove('select-mode');
  updateSelectionBar();
  renderBrowser();
}

// ═══════════════════════════════════════════════════
// ANSICHT UMSCHALTEN
// ═══════════════════════════════════════════════════
let currentView = localStorage.getItem('distillSessionsView') || 'timeline';
function setView(v) {
  hideHero(); // v4.83: Hero verstecken beim View-Wechsel
  currentView = v;
  if (['grid','timeline'].includes(v)) localStorage.setItem('distillSessionsView', v);
  document.getElementById('viewGrid')?.classList.toggle('active', v === 'grid');
  document.getElementById('viewTimeline').classList.toggle('active', v === 'timeline');
  document.getElementById('sessionGrid').style.display = v === 'grid' ? '' : 'none';
  document.getElementById('timelineView').classList.toggle('visible', v === 'timeline');
  // Alle Overlay-Views verstecken
  ['costsView','personsView','archView','promptsView','projectsView','contactsView','settingsView'].forEach(id => {
    const el = document.getElementById(id); if (el) el.style.display = 'none';
  });
  // Browser-Toolbar bei Kachel- und Chronikansicht zeigen (v5.47)
  const bt = document.getElementById('browserToolbar'); if (bt) bt.style.display = (v === 'grid' || v === 'timeline') ? '' : 'none';
  // Alle Overlay-Buttons zurücksetzen inkl. navProjects + navKontakte
  ['headerCostsBtn','headerPersonsBtn','headerArchBtn','headerPromptsBtn','headerSettingsBtn','navProjects','navKontakte'].forEach(id => {
    const btn = document.getElementById(id);
    if (btn) { btn.classList.remove('active'); btn.style.borderColor='var(--border)'; btn.style.color='var(--muted)'; btn.style.background='none'; }
  });
  if (v === 'timeline') renderTimeline();
  else if (v === 'grid') renderBrowser();
}

// Hilfsfunktion: Session per ID öffnen (für List-View onclick)
function _openSessionById(id) {
  const s = (typeof sessions !== 'undefined') ? sessions.find(x => x.id === id) : null;
  if (s) showTranscript(s);
}

function _setHeaderBtn(id, active) {
  const btn = document.getElementById(id);
  if (!btn) return;
  btn.classList.toggle('active', active);
  // Farben werden jetzt per CSS .hdr-btn.active gesteuert
  btn.style.borderColor = '';
  btn.style.color       = '';
  btn.style.background  = '';
}

function _showOverlay(viewId, btnId, renderFn) {
  hideHero(); // v4.92: Hero beim Öffnen jeder Overlay-View verstecken
  // v5.74: sdcFlap + Projekt-Assistent-FAB ausblenden wenn Overlay öffnet
  const flap = document.getElementById('sdcFlap');
  if (flap) flap.classList.add('hidden');
  if (typeof closeProjectAssistant === 'function') closeProjectAssistant();
  if (viewId !== 'projectsView') document.getElementById('projAssistFlap')?.classList.add('hidden'); // v5.93
  const isProjects = viewId === 'projectsView';

  // Andere Overlay-Views (innerhalb browserView) schließen
  ['costsView','personsView','archView','promptsView','contactsView','settingsView'].forEach(id => {
    const el = document.getElementById(id);
    if (el && id !== viewId) el.style.display = 'none';
  });
  // projectsView ist ein eigenes Fixed-Panel – immer schließen wenn nicht aktiv
  if (!isProjects) {
    const pv = document.getElementById('projectsView');
    if (pv) pv.style.display = 'none';
  }
  ['headerCostsBtn','headerPersonsBtn','headerArchBtn','headerPromptsBtn','headerSettingsBtn','navProjects','navKontakte'].forEach(id => {
    if (id !== btnId) _setHeaderBtn(id, false);
  });

  if (isProjects) {
    // projectsView: fixed panel – browserView bleibt unberührt
    document.getElementById('projectsView').style.display = 'block';
  } else {
    document.getElementById('browserView').classList.add('visible');
    document.getElementById('transcriptCard').classList.remove('visible');
    document.getElementById('sessionGrid').style.display = 'none';
    document.getElementById('timelineView').classList.remove('visible');
    document.getElementById(viewId).style.display = '';
  }

  _setHeaderBtn(btnId, true);
  currentView = viewId.replace('View','');
  // Browser-Toolbar tauschen
  // Toolbar bei allen Overlays verstecken (v5.46)
  const bt = document.getElementById('browserToolbar');
  if (bt) bt.style.display = 'none';
  if (renderFn) renderFn();
}

function togglePersonsView() {
  const el = document.getElementById('personsView');
  if (el.style.display !== 'none') {
    el.style.display = 'none';
    _setHeaderBtn('headerPersonsBtn', false);
    setView(localStorage.getItem('distillSessionsView') || 'list');
  } else {
    if (typeof closeSessionSidebar === 'function') closeSessionSidebar(); // v5.17
    _showOverlay('personsView', 'headerPersonsBtn', renderPersonsView);
  }
}

function toggleCostsView() {
  const el = document.getElementById('costsView');
  if (el.style.display !== 'none') {
    el.style.display = 'none';
    _setHeaderBtn('headerCostsBtn', false);
    setView(localStorage.getItem('distillSessionsView') || 'list');
  } else {
    if (typeof closeSessionSidebar === 'function') closeSessionSidebar(); // v5.17
    _showOverlay('costsView', 'headerCostsBtn', renderCostsView);
  }
}

// v6.88: Einstellungen-Seite
function toggleSettingsView() {
  const el = document.getElementById('settingsView');
  if (el.style.display !== 'none') {
    el.style.display = 'none';
    _setHeaderBtn('headerSettingsBtn', false);
    setView(localStorage.getItem('distillSessionsView') || 'list');
  } else {
    if (typeof closeSessionSidebar === 'function') closeSessionSidebar(); // v5.17
    _showOverlay('settingsView', 'headerSettingsBtn', renderSettingsView);
  }
}

function toggleArchView() {
  const el = document.getElementById('archView');
  if (el.style.display !== 'none') {
    el.style.display = 'none';
    _setHeaderBtn('headerArchBtn', false);
    setView(localStorage.getItem('distillSessionsView') || 'list');
  } else {
    if (typeof closeSessionSidebar === 'function') closeSessionSidebar(); // v5.17
    _showOverlay('archView', 'headerArchBtn', renderArchView);
  }
}

// v5.42: Kontakte-Modul
function toggleContactsView() {
  const el = document.getElementById('contactsView');
  if (!el) return;
  if (el.style.display !== 'none') {
    el.style.display = 'none';
    _setHeaderBtn('navKontakte', false);
    setView(localStorage.getItem('distillSessionsView') || 'list');
  } else {
    if (typeof closeSessionSidebar === 'function') closeSessionSidebar();
    _showOverlay('contactsView', 'navKontakte', () => {
      if (typeof renderContactsView === 'function') renderContactsView();
      // Drive-Sync beim Öffnen (v5.42)
      if (typeof loadSettingsFromDrive === 'function') {
        loadSettingsFromDrive().catch(() => {});
      }
    });
  }
}

function exportArchPdf() {
  const el = document.getElementById('archView');
  if (!el) return;
  const title = 'Distill Voice – Systemarchitektur v7.7';
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title>
  <style>
    body { font-family: -apple-system, sans-serif; margin: 20px; color: #1a1a2e; background: #fff; }
    h2 { font-size: 1.2rem; margin-bottom: 4px; }
    @media print { @page { size: A4; margin: 15mm; } }
  </style></head><body>
  <h2>${title}</h2>
  ${el.innerHTML}
  </body></html>`;
  const win = window.open('', '_blank');
  if (!win) { showToast('Pop-up blockiert – bitte erlauben', 'error'); return; }
  win.document.write(html);
  win.document.close();
  win.onload = () => win.print();
}

function renderArchView() {
  const el = document.getElementById('archView');
  el.innerHTML = `
  <div style="max-width:960px; margin:0 auto; padding:8px 0 40px">

    <!-- Header + PDF-Export -->
    <div style="margin-bottom:24px; display:flex; align-items:flex-start; justify-content:space-between; flex-wrap:wrap; gap:12px">
      <div>
        <h2 style="font-size:1.3rem; font-weight:700; margin-bottom:4px; display:flex;align-items:center;gap:8px">${icon('layers',18)} Systemarchitektur</h2>
        <p style="font-size:0.82rem; color:var(--muted); line-height:1.6; margin:0">
          Alle Komponenten laufen vollständig im Browser – kein Backend-Server. API-Keys bleiben lokal.
          <span style="color:var(--accent); font-weight:600">Version 6.66</span> · 27 JS-Module
        </p>
      </div>
      <button onclick="exportArchPdf()" class="btn btn-ghost" style="font-size:0.8rem;padding:6px 14px;display:inline-flex;align-items:center;gap:5px;white-space:nowrap;flex-shrink:0">
        ${icon('download',13)} PDF exportieren
      </button>
    </div>

    <!-- Haupt-Diagramm -->
    <div style="background:var(--surface); border:1px solid var(--border); border-radius:14px; padding:24px 20px; margin-bottom:24px">

      <!-- Externe Dienste -->
      <div style="text-align:center; font-size:0.7rem; font-weight:700; text-transform:uppercase; letter-spacing:0.1em; color:var(--muted); margin-bottom:12px">Externe Dienste</div>
      <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(140px,1fr)); gap:10px; margin-bottom:16px">
        ${archBox(icon('mic',18,'color:#fbbf24'), 'AssemblyAI', 'Transkription + Speaker Diarization', '#fbbf24', 'REST API v2 (EU)')}
        ${archBox(icon('cpu',18,'color:#a78bfa'), 'Claude Sonnet', 'KI-Analyse · 360° · Mind Map · Chat', '#a78bfa', 'claude-sonnet-4-6')}
        ${archBox(icon('sparkles',18,'color:#fb923c'), 'Mistral Large 3', 'Alternative zu Claude (v6.58)', '#fb923c', 'mistral-large-latest')}
        ${archBox(icon('cloud',18,'color:#34d399'), 'Google Drive', 'Sitzungs-Archiv als JSON-Dateien', '#34d399', 'Drive API v3')}
        ${archBox(icon('calendar',18,'color:#60a5fa'), 'Google Calendar', 'Termine direkt eingetragen', '#60a5fa', 'Calendar API v3')}
        ${archBox(icon('mail',18,'color:#f472b6'), 'Gmail', 'E-Mail-Entwürfe gespeichert', '#f472b6', 'Gmail API v1')}
      </div>
      <div style="text-align:center; font-size:0.72rem; color:var(--muted); margin-bottom:16px">
        + optional lokal (kein externer Dienst, v6.63): <span style="color:#22c55e; font-weight:600">Ollama</span> – läuft auf deinem eigenen Rechner, kein API-Key
      </div>

      <!-- Pfeile -->
      <div style="display:grid; grid-template-columns:repeat(6,1fr); gap:10px; margin-bottom:12px; text-align:center">
        ${archArrow('#fbbf24')}${archArrow('#a78bfa')}${archArrow('#fb923c')}${archArrow('#34d399')}${archArrow('#60a5fa')}${archArrow('#f472b6')}
      </div>

      <!-- Browser App -->
      <div style="background:linear-gradient(135deg, color-mix(in srgb, var(--accent) 12%, transparent), color-mix(in srgb, var(--accent2) 6%, transparent)); border:2px solid var(--accent); border-radius:12px; padding:18px; margin-bottom:16px; text-align:center">
        <div style="margin-bottom:8px; display:flex;justify-content:center">${icon('globe',28,'color:var(--accent)')}</div>
        <div style="font-weight:700; font-size:1rem; margin-bottom:6px">Distill Voice – Browser-App (GitHub Pages)</div>
        <div style="font-size:0.78rem; color:var(--muted); line-height:1.9">
          <span style="opacity:0.7">app.js · config.js · storage.js · ui.js · claude.js · drive.js</span><br>
          <span style="opacity:0.7">assemblyai.js · recorder.js · sessions.js · auth.js · icons.js</span><br>
          <span style="color:#fb923c; font-weight:500">aiProvider.js</span><br>
          <span style="color:var(--accent2); font-weight:500">features.js · search.js · calendar.js · persons.js · contacts.js</span><br>
          <span style="color:var(--accent); font-weight:500">prompts.js · audio.js · tags.js · notes.js · import.js · photos.js · projects.js</span><br>
          <span style="color:var(--accent2); font-weight:500">scan.js · embeddings.js · templateLibrary.js</span><br>
          <span style="color:var(--accent); font-size:0.72rem">dndesi.github.io/Transkriptions-Dashboard-Cloud</span>
        </div>
      </div>

      <!-- Lokaler Speicher + Proxy + Auth -->
      <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); gap:12px">
        ${archBox(icon('lock',18,'color:#60a5fa'), 'localStorage', 'API-Keys · Theme · Einstellungen · distill_has_sessions-Flag', '#60a5fa', 'Nur lokal – nie in der Cloud')}
        ${archBox(icon('database',18,'color:#a78bfa'), 'IndexedDB', 'Sessions + Projekte (js/storage.js) · kein Größenlimit · automatische Migration aus localStorage', '#a78bfa', 'distill_voice_db')}
        ${archBox(icon('key',18,'color:#34d399'), 'Google OAuth 2.0', 'GIS Client · Drive + Calendar + Gmail · Token-Refresh', '#34d399', 'accounts.google.com/gsi')}
        ${archBox(icon('zap',18,'color:#f472b6'), 'Cloudflare Worker', 'CORS-Proxy für DELETE-Requests', '#f472b6', 'Optional – workers.dev')}
      </div>
    </div>

    <!-- JS-Module -->
    <div style="margin-bottom:14px; font-size:0.72rem; font-weight:700; text-transform:uppercase; letter-spacing:0.1em; color:var(--muted)">JavaScript-Module</div>
    <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(240px,1fr)); gap:10px; margin-bottom:24px">
      ${flowCard('config.js', 'Globaler State', 'API-Keys, Sessions[], Drive-Token, OAuth-Scopes, Preise, Wechselkurs', '#60a5fa')}
      ${flowCard('storage.js', 'IndexedDB-Speicher', 'initStorage(), saveSessions(), saveProjects() – Sessions + Projekte in IndexedDB, automatische Migration aus localStorage · v6.71: deletedProjectIds/deletedContactIds – Lösch-Tombstones für den Projekt-/Kontakt-Sync, saveDeletedProjectIds()/saveDeletedContactIds()', '#a78bfa')}
      ${flowCard('assemblyai.js', 'Transkription', 'AssemblyAI Upload → Polling → Utterances mit Speaker-Labels und Timestamps · v7.2: Häkchen #saveAudioToDrive – abgewählt wird saveToArchive() ohne Audiodatei aufgerufen · v7.3: uploadAudio() per XMLHttpRequest mit echtem Upload-Fortschritt (15→35 %, MB-Anzeige) + Abbruch nach 60 s Stillstand · v7.4: Knopf „Upload abbrechen" (cancelUpload(), nur während des Uploads) – leere Sitzung wird entfernt, Toast statt Fehlerkarte', '#fbbf24')}
      ${flowCard('claude.js', 'KI-Analyse', 'Privat/Arbeit/Gedanken-Analyse, Kapitel, Themen, Stimmung, Anonymisierung, Token-Tracking · v4.81: renderInsights() ruft _refreshAnalysenSubtabs() am Ende – Subtabs aktualisieren sich nach jeder Analyse · v6.26: max_tokens 32000, Freitext-Ergebnisse eigener Prompts über _parseMarkdown() mit Anker-Links (_jumpToAnchor()) · v6.62: Modell-Historie – _archiveAnalysisRun()/_renderRunPills(), erneute Analyse mit anderem Anbieter überschreibt das Ergebnis nicht mehr, Pillen-Switcher pro Analyse-Block · v6.67: MD-/TXT-Export eigener Prompts unterstützt jetzt alle 11 Ausgabe-Feld-Typen (vorher fehlten boolean, rating, quote, key_value, list_with_date, tag_list) · v6.68: Tabellen-Fallback ohne s.columns (Kopf-/Trennzeile), _mdInline() gegen Zeilenumbrüche in Listen/Zitaten/Tabellenzellen · v6.70: Sitzungsname fehlte in _mdFilename() (Dateiname), exportCustomResultPdf() und exportCustomResultText() (Titel/Inhalt) – jetzt ergänzt · v6.74: _claudeFetchWithRetry() (und aiProvider.js: _mistralFetchWithRetry()/callOllamaAPI()) mit 120s-Timeout über _fetchWithTimeout() (drive.js) – verhindert endlos hängende Analysen · renderInsights() + analysePrivate()/analyseWork() prüfen Textfelder (summary/dynamics/zwischenzeilen) jetzt per typeof statt nur auf leer, damit ein abweichendes KI-Antwortformat (z.B. Mistral) nicht mehr die Sitzungsansicht zum Absturz bringt · v6.75: extractJSON() maskiert rohe Steuerzeichen (z.B. unescapte Zeilenumbrüche) innerhalb von JSON-Strings selbst nach, bevor JSON.parse() läuft – behebt "Expected \',\' or \'}\'..."-Abbrüche bei Kapitel-/Themen-/eigenen Prompt-Analysen · v6.77: TIMEOUT_MS (hier + aiProvider.js) 120s→300s – lange Sitzungen (z.B. 72min) brauchten legitim länger als 120s und liefen in den v6.74-Timeout, kein echter Hänger · v6.78: exportAnalysisMd() in _prepareAnalysisMd() + Download aufgeteilt, neue shareAnalysisMd() – Analyse als MD-Datei direkt an den OS-Teilen-Dialog (navigator.share), Fallback auf Download ohne Datei-Teilen-Unterstützung · v6.79: _renderRunPills() zeigt die KI-Anbieter-Pille jetzt auch bei nur einer Analyse (vorher erst ab 2 archivierten Läufen) · v6.84: Teilen-Button (Web Share API) wieder entfernt – auf macOS+Chrome verweigert navigator.share() Datei-Freigaben zuverlässig mit "Permission denied", Fallback war ohnehin derselbe Download wie der MD-Button; neue saveAnalysisMdAs() nutzt showSaveFilePicker() (File System Access API), damit die MD-Datei in einen frei wählbaren Ordner statt immer in den Downloads-Ordner gespeichert wird · v6.85: _buildMdFrontmatter() um 4 optionale Felder für den Obsidian-Ingest ergänzt (quelle_link, quelle_typ, serie, teil) – manuell im Transkript-Header pflegbar (updateSessionQuelle()), rein additiv, keine automatische Ableitung aus session.type · v6.86: MD-Speichern/-Export prüft jetzt benannte Sprecher (_guardSpeakersNamed(), gleiche Logik wie beim Analyse-Start), teilnehmer-Liste im Frontmatter filtert bewusstes "kein zweiter Sprecher" (_isNoSecondSpeaker()) raus statt es als Namen zu zeigen · v6.87: checkSpeakersNamed() erkennt jetzt auch Platzhalter-Namen wie "Sprecher A" (_isUnclearSpeakerName()) statt nur leere Felder – betrifft dadurch auch die Analyse-Start-Guards, die dieselbe Funktion nutzen · v6.90: _buildMdFrontmatter() um fünftes optionales Feld "bereich" ergänzt, 1:1 aus session.type abgeleitet (bereichMap, kein neues UI-Feld) · v6.92: _markSessionExported() setzt session.exportedAt bei erfolgreichem Analyse-MD-Export/-Speichern (exportAnalysisMd()/saveAnalysisMdAs()) – Grundlage für Export-Badge/-Filter im Sitzungs-Archiv · v6.93: Bugfix – Bearbeiten-Icon bei Analyse-Feldern/-Einträgen war unsichtbar (icon(\'pencil\') nicht in icons.js registriert), auf icon(\'edit-2\') umgestellt · v6.99: _buildMdFrontmatter() – teilnehmer-Liste bezog bisher nur speakerA/speakerB ein, jetzt zusätzlich session.speakers[] (Sprecher C/D) und session.persons[] (Beteiligte Personen) vereint, dedupliziert und über _isUnclearSpeakerName() gefiltert · v7.0: eigener Sprecher-Platzhalter ("Ich" etc., _isMyName()) wird in der teilnehmer-Liste durch ownerName ersetzt statt roh als "Ich" zu erscheinen · v7.1: exportTranscriptMd()/exportTranscriptPdf() nutzen jetzt getSpeakerName() statt hartcodiertem A/B-Ternary – Sprecher C/D fielen vorher in den B-Zweig und wurden mit Sprecher B verschmolzen', '#a78bfa')}
      ${flowCard('drive.js', 'Cloud Storage', 'Google Drive OAuth, Ordner anlegen, Sessions als JSON speichern/laden/löschen · v6.72: verwaiste updateFolderDropdown()-Aufrufe entfernt (Ordner-Filter im Sitzungs-Archiv entfällt)', '#34d399')}
      ${flowCard('features.js', 'Erweiterte Features', '360°-Analyse, Aufnahme befragen (Chat, sendAskQuestion) · Mind Map (D3.js v7, JSON-Format, horizontal LTR, Zoom/Pan, SVG/PDF-Export) · v6.61: eigenes Claude/Mistral-Dropdown im Gesprächs-Chat, populatePersonaSelects() synct alle 3 Modell-Dropdowns auf den globalen Standard-Anbieter', '#f59e0b')}
      ${flowCard('claude.js (Follow-Up)', 'Folgegespräch', 'Analyse-Kontext aufbauen (_buildFollowUpContext), Folgefragen stellen (askFollowUp), Verlauf in session.claudeFollowUp[] speichern · v5.83: Feldnamen-Fix (entry.text + entry.promptName statt result/name) · v6.61: eigenes Claude/Mistral-Dropdown im Panel-Header (_aiProviderOverride pro Call)', '#06b6d4')}
      ${flowCard('ui.js (Navigation)', 'Sidenav', 'openUploadPanel/closeUploadPanel, toggleSidenav/closeSidenav, setSidenavActive – neue linke Navigation ersetzt 340px Upload-Sidebar', '#8b5cf6')}
      ${flowCard('claude.js (Präsentation)', 'Präsentation erstellen', 'generatePresentation(), _renderPresentationPreview(), exportPresentationPptx() via PptxGenJS. 3 Prompt-Typen wählbar. session.claudePresentation[] speichert Ergebnis', '#f43f5e')}
      ${flowCard('prompts.js', 'Prompt-Bibliothek', 'System/Standard/Feature-Prompts, editierbare Overrides in localStorage, eigene Prompts · v6.26: duplicatePromptById() – eigene Prompts duplizieren · v6.27: Icon-Feld nutzt volles Lucide-Set via iconLucide() · v6.29: Vorlagen-Datenbank-Tab (_renderTemplateLibrary), useTemplateAsPrompt() befüllt KI-Generator · v6.30: deutsche Kategorien, Kategorie-Picker vor Prompt-Erstellung, Vorlagen bearbeiten/löschen (_effectiveTemplates) · v6.73: runCustomPrompt() – zusätzliche Anweisung an die KI, echte Transkript-Namen statt "Sprecher A/B/C"-Platzhaltern zu verwenden', '#a78bfa')}
      ${flowCard('templateLibrary.js', 'Vorlagen-Datenbank', 'v6.29: TEMPLATE_LIBRARY[] – 220 eigene Prompt-Vorlagen-Zusammenfassungen in 15 Kategorien · v6.30: TEMPLATE_CATEGORY_LABELS_DE/_catLabelDe() für deutsche Anzeige', '#fb923c')}
      ${flowCard('search.js', 'Globale Suche', 'Instant-Textsuche über alle Felder inkl. Sprecher A/B/C/D (v6.57) · Claude-Semantiksuche (API, sendet Transkripte) · Lokale Semantiksuche via embeddings.js (runLocalSemanticSearch(), komplett offline)', '#6ee7b7')}
      ${flowCard('embeddings.js', 'Lokale Semantiksuche', 'Transformers.js (Xenova/paraphrase-multilingual-MiniLM-L12-v2, ~118MB, Browser-Download). embGetOrCompute() berechnet Vektor einmalig, IDB-Cache (emb_+id). embSearch() per Cosinus-Ähnlichkeit, Top-N-Ergebnisse mit Relevanz-Badge. embInvalidate() löscht gecachten Vektor. Kein API-Key, komplett lokal.', '#22d3ee')}
      ${flowCard('calendar.js', 'Kalender & Mail', 'Termine via Claude extrahieren → Google Calendar API · E-Mail-Entwürfe → Gmail API', '#f472b6')}
      ${flowCard('persons.js', 'Personen-Profile', 'Profil-Synthese, Selbst-Synthese, Beziehungskontext, Kosten-Übersicht, Ausblenden/Einblenden (toggleHiddenPersons/unhidePerson) · v6.54: Liste „Sitzungen mit unklarer Sprecherzuordnung" (getSessionsUnclearSpeakers) · v6.55: Personen aus benannten Sprechern nachtragen (syncPersonsFromSpeakers) + Namensvarianten-Merge über _personKey() (z.B. "Jan"/"Jan R.") · v6.56: Fix – prüft jetzt alle Sprecher-Slots (A/B/C/D) statt nur B, Platzhalter-Erkennung "?"/"unbekannt" (_isUnclearSpeakerName) · v6.57: Profilbilder (savePersonPhoto/getPersonPhoto/_avatarHtml), 200×200 Cover-Crop, Drive-Sync · v7.5: Listenansicht (alphabetisch) statt Kacheln + Personensuche nach Name/Themen (filterPersonsList)', '#f472b6')}
      ${flowCard('ui.js', 'UI-Rendering', 'Session-Browser, Zeitstrahl, Personen, Kosten, Systemarchitektur · v4.74: switchSessionTab(), toggleSessionSidebar(), setSidebarMode() · v4.82: switchAnalysenSubtab(), _analysenVisibleBlocks[] – echtes Tab-Verhalten in Analysen · v4.80: sdc-flap als Desktop-Stil auch auf Mobile (kein FAB) · v6.72: renderBrowser() – Ordner-/Tag-Filter raus, neuer Kontexte-Filter (#contactFilter) statt Ordner, updateContactFilterDropdown() ersetzt updateFolderDropdown() · v6.74: escHtml() wandelt den Wert jetzt per String(str ?? \'\') um statt direkt .replace() aufzurufen – ein einzelnes Feld mit falschem Datentyp kann damit nicht mehr die komplette Sitzungsansicht zum Absturz bringen · v6.76: neuer Filter #analysisFilter ("Nur ohne Analyse") in renderBrowser(), neue Hilfsfunktion _sessionHasAnalysis(s) · v6.80: _refreshAnalysenSubtabs() merkt sich den aktiven Tab vor dem Neuaufbau und stellt ihn wieder her, statt nach jeder Änderung (z.B. Löschen eines Analyse-Eintrags) hart auf den ersten Tab zu springen', '#c084fc')}
      ${flowCard('audio.js', 'Audio & Zeitstrahl', 'Audio-Player, Sync zu Utterances, Zeitstrahl-Ansicht nach Monat gruppiert', '#34d399')}
      ${flowCard('recorder.js', 'Audio-Aufnahme', 'MediaRecorder API, Mikrofon-Zugriff, WebM-Aufnahme direkt im Browser', '#34d399')}
      ${flowCard('sessions.js', 'Session-Verwaltung', 'Session speichern, Google Drive Archiv, Sitzungstypen (privat/arbeit/wissen/gedanken) · editAnalysisItem/Field, addAnalysisItem, saveAnalysisItem/Field · v5.95: renderChatGedanken(), deleteChatGedanke() · v6.31: Typ "Wissen" ergänzt, verhält sich wie privat/arbeit (checkSpeakersNamed()/analysePrivate() verzweigen nur auf "gedanken") · v6.36: renderUtterances() in claude.js zeigt bei scan_import kein Sprecher-Label mehr, sondern "Seite N" · v6.37: Aufnahme- und Sprecher-Sektion im Text-Tab bei scan_import ausgeblendet · v6.69: _initialSettingsLoaded-Guard in saveSettingsToDrive() – verhindert dass ein Gerät mit veraltetem lokalen Stand Projekte/Kontexte in Drive überschreibt, bevor es selbst einmal geladen hat · v6.70: printSingleChatGedanke() nutzte falschen Feldnamen session.name statt session.label – Sitzungsname fehlte in Titel/Inhalt · v6.71: loadSettingsFromDrive() – projects-Block von Full-Replace auf ID-Merge + Lösch-Tombstones umgestellt, deleteProject() trägt ID in Lösch-Liste ein, saveSettingsToDrive() lädt beide Lösch-Listen mit hoch · v6.72: verwaister updateFolderDropdown()-Aufruf in loadFromDrive() entfernt (Funktion existiert nicht mehr, Ordner-Filter im Sitzungs-Archiv entfällt) · v6.91: Sitzungs-Deep-Link – _sessionDeepLink()/_openDeepLinkSession(), ?session=&lt;id&gt; in der URL öffnet beim Laden direkt diese Sitzung, aufgerufen aus init() (app.js) und enterApp() (auth.js)', '#60a5fa')}
      ${flowCard('tags.js', 'Tags', 'Tag-System für Sitzungen, Chips-UI, Filter', '#f59e0b')}
      ${flowCard('import.js', 'Datei-Import', 'parseSamsungTranscript() (UTF-16 BOM), parsePlainText(), extractPdfText() (PDF.js). Multi-File: _importParsedDataList[], handleImportFileSelect() iteriert alle Dateien, startSamsungImport() erstellt eine Session pro Datei. Transkript-Editor: toggleTranscriptEdit(), saveTranscriptEdits() in claude.js', '#34d399')}
      ${flowCard('scan.js', 'Scan-Import', 'Standard-Engine: PaddleOCR (Tiny, lokal, models/paddleocr/, kein API-Key). Alternative: Claude Vision (auch Handschrift). Fotos + PDFs werden automatisch erkannt – PDF.js → _pdfToImageFiles() (Scale 2.0, JPEG). _reflowOcrText() fügt buchzeilenweisen Text zu Fließtext zusammen. Doppelseiten-Split (_splitImageHalves), manuelles Umsortieren. source=scan_import, pageCount statt duration, kein AssemblyAI.', '#2dd4bf')}
      ${flowCard('notes.js', 'Notizen', 'Persönliche Notizen pro Sitzung, Auto-Save', '#94a3b8')}
      ${flowCard('projects.js', 'Projektarbeit', 'Projekt-Browser (Kacheln, Anlegen/Bearbeiten/Archivieren), Detailansicht, Dashboard mit Statistiken, Aufgaben-Tracking (checklistItem), Projekt-Analyse via Claude (builtin_project_analysis) · BUILTIN_PROJECT_ID = Allgemeines Projekt · _buildProjectAnalysisContext(projectId, question): v5.87: smarte Session-Erkennung (Sitzungsname in Frage → nur diese laden, kein Limit), Fallback: MAX_CHARS=100.000, pro-Sitzung-Budget, neueste zuerst · v6.61: eigenes Claude/Mistral-Dropdown im Projekt-Assistent-Header', '#f59e0b')}
      ${flowCard('app.js', 'Initialisierung', 'async init() → await initStorage() → IndexedDB laden vor UI-Start · Theme-Toggle · Upload-Schrittvalidierung · Drag & Drop · v6.94: checkPendingShares() zusätzlich bei visibilitychange/pageshow (nicht nur einmalig in init()), da Android beim Teilen ein bereits offenes Fenster nur in den Vordergrund holen kann, ohne dass init() erneut läuft · v6.97: Fix-Versuch – manifest.json (baut den nativen Android-Teilen-Eintrag) hatte als einzige zentrale Datei keinen Cache-Buster, jetzt manifest.json?v=X.XX wie alle anderen Dateien · v6.98: Teilen-Popup-Problem bleibt trotzdem ungelöst (vermutlich außerhalb der App, Androids WebAPK-Rebuild), Suche eingestellt – Debug-Panel entfernt, visibilitychange/pageshow-Trigger aus v6.94 bleiben bestehen · v7.6: API-Test (testApiKeys) zeigt die Fehlermeldung des Anbieters mit an (_apiErrorDetail), z.B. HTTP 400 = Anthropic-Guthaben aufgebraucht', '#c084fc')}
      ${flowCard('auth.js', 'Google Auth', 'Progressive Auth: App startet ohne Login · GIS-Client initialisieren (initGoogleAuth) · Stille Token-Anfrage beim Laden · Werbeblocker-Fallback nach 15s', '#34d399')}
      ${flowCard('icons.js', 'Icon-Helfer', 'Inline Lucide SVG via icon(name, size, style) · Kein CDN-Aufruf zur Laufzeit · Icons als SVG-Strings direkt ins DOM injiziert', '#94a3b8')}
      ${flowCard('contacts.js', 'Kontakte', 'Manuelle Kontaktebene über Projekten: Kontakt → Projekt → Sitzung · CRUD (createContact/updateContact/deleteContact) · Farbkodierung · parallel zum Personen-System · v6.71: deleteContact() trägt ID in deletedContactIds ein (Lösch-Tombstone für Drive-Sync)', '#f472b6')}
      ${flowCard('settings.js', 'Einstellungen', 'v6.88: neue zentrale Einstellungen-Seite, wächst über die Zeit um weitere Grundeinstellungen. Erster Baustein: Quellentypen für das Quelle-Typ-Dropdown im Transkript-Header. · v6.89: Datenmodell auf editierbare Objekte umgestellt (quelleTypen = {id,value,label,builtin}[] statt String-Array) – alle Einträge inkl. der 5 ursprünglichen Basiswerte sind jetzt bearbeitbar (Label + interner Wert getrennt) und löschbar (addQuelleTyp()/startEditQuelleTyp()/saveEditQuelleTyp()/deleteQuelleTyp()), Drive-Sync mit ID-basierten Lösch-Tombstones (deletedQuelleTypenIds) analog contacts.js.', '#94a3b8')}
      ${flowCard('photos.js', 'Foto-Analyse', 'Foto-Upload (Drag & Drop + File-Input) · Komprimierung (max 1200px, JPEG 0.75) · Drive-Unterordner pro Sitzung · Claude-Bildanalyse via Foto-Prompts · renderPhotoResults() in Analysen-Tab · session.photos[] + session.photoResults[]', '#f59e0b')}
    </div>

    <!-- Datenflüsse -->
    <div style="margin-bottom:14px; font-size:0.72rem; font-weight:700; text-transform:uppercase; letter-spacing:0.1em; color:var(--muted)">Wichtige Datenflüsse</div>
    <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(260px,1fr)); gap:10px; margin-bottom:24px">
      ${flowCard('Mic / Datei → AssemblyAI', 'Transkription', 'Audio → Upload → Polling → Utterances mit Speaker-Labels (A/B/C…)', '#fbbf24')}
      ${flowCard('Browser → Claude/Mistral/Ollama', 'KI-Analyse', 'Transkript (opt. anonymisiert) → aiProvider.js wählt Anbieter (v6.63: auch lokales Ollama) → Analyse: Gesprächs/Arbeit/Gedanken, 360°, Kapitel, Mindmap · v7.7: Mistral-Antworten als Abschnitts-Liste (Denkphase) werden über _mistralContentToText() gelesen, nur type:\'text\' zählt', '#a78bfa')}
      ${flowCard('Browser → Google Drive', 'Cloud-Speicherung', 'Sitzung als JSON + Audio-Datei → Drive-Ordner → geladen beim nächsten Login', '#34d399')}
      ${flowCard('Browser → Google Calendar', 'Termine eintragen', 'Gewählte KI erkennt Termine im Transkript → RFC3339 Event → Calendar API v3 (POST)', '#60a5fa')}
      ${flowCard('Browser → Gmail', 'Entwürfe erstellen', 'Gewählte KI generiert E-Mails → Base64url → Gmail Drafts API → User sendet selbst ab', '#f472b6')}
      ${flowCard('Worker → AssemblyAI', 'Transkript löschen', 'DELETE via Cloudflare Worker (CORS-Bypass) → AssemblyAI entfernt Transkript', '#94a3b8')}
    </div>

    <!-- Tech-Stack -->
    <div style="background:var(--surface); border:1px solid var(--border); border-radius:14px; padding:22px; margin-bottom:14px">
      <div style="font-size:0.85rem; font-weight:700; margin-bottom:14px; display:flex;align-items:center;gap:6px">${icon('wrench',14)} Technologie-Stack</div>
      <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(280px,1fr)); gap:8px">
        ${techRow('Frontend', 'HTML5 · Vanilla JS (ES2022) · CSS Custom Properties')}
        ${techRow('Hosting', 'GitHub Pages (kostenlos, statisch)')}
        ${techRow('Transkription', 'AssemblyAI REST API v2 · EU-Endpunkt · Speaker Diarization')}
        ${techRow('KI-Modell', 'claude-sonnet-4-6 via Browser-Fetch (direct access)')}
        ${techRow('Cloud-Storage', 'Google Drive API v3 · OAuth 2.0 (GIS Client)')}
        ${techRow('Kalender', 'Google Calendar API v3 · Europe/Berlin Zeitzone')}
        ${techRow('E-Mail', 'Gmail API v1 · RFC 2822 · Base64url · Entwurfsmodus')}
        ${techRow('Mind Map', 'D3.js v7 (CDN) · horizontales LTR-Layout · JSON-Baumformat · gecacht in session.claudeMindmap · Zoom/Pan · SVG/PDF-Export · Mermaid-Fallback für Altdaten')}
        ${techRow('Folgegespräch', 'builtin_followup in Prompt-Bibliothek · Platzhalter: analyseContext/transcript/question · session.claudeFollowUp[] · DSGVO-Anonymisierung aktiv')}
        ${techRow('Präsentation', 'PptxGenJS v3.12 (CDN) · 6 Prompt-Typen (builtin_canva_*) · .pptx-Export · Claude Design Integration (claude.ai/design) · session.claudePresentation[] + session.designVersions[].designLinks[] (v5.80: Array statt einzelnem canvaLink)')}
        ${techRow('Prompt-System', 'Editierbare Prompts in localStorage · System/Standard/Feature/Eigene · usedIn-Badge zeigt Verwendungsort · assemblePromptText() aus Rolle/Tonalität/Grenzen/Kontext')}
        ${techRow('Session-Layout', 'Tab-Leiste (Transkript/Analysen/Mindmap/Design/Notizen/Tags) + einklappbare Assistent-Sidebar · Analysen: echte Sub-Tabs (Gespräch/Arbeit/Stimmung/Kapitel/Themen/360°) via switchAnalysenSubtab() · sdc-flap als vertikaler Streifen (Desktop + Mobile)')}
        ${techRow('OAuth Scopes', 'drive.file · userinfo.profile · calendar.events · gmail.compose')}
        ${techRow('Lokaler Speicher', 'IndexedDB (distill_voice_db, js/storage.js): Sessions + Projekte · kein Größenlimit · Auto-Migration · localStorage: API-Keys, Theme, Prompts, Akkordeon-State, Beziehungen, distill_has_sessions-Flag')}
        ${techRow('CORS-Proxy', 'Cloudflare Worker (optional, ~5 Min Setup)')}
        ${techRow('Wechselkurs', 'Frankfurter API (api.frankfurter.app) – USD → EUR')}
        ${techRow('Datenschutz', 'DSGVO: Anonymisierungs-Funktion vor API-Calls, Echtname bleibt lokal')}
        ${techRow('Icons', 'icons.js · Inline Lucide SVG via icon() · kein CDN-Aufruf zur Laufzeit · Lucide Icons v0.383 (Lizenz: MIT)')}
      </div>
    </div>

    <!-- Kontext-Aufbau -->
    <div style="margin-bottom:14px; font-size:0.72rem; font-weight:700; text-transform:uppercase; letter-spacing:0.1em; color:var(--muted)">Kontext-Aufbau der Assistenten</div>
    <div style="background:var(--surface); border:1px solid var(--border); border-radius:14px; padding:20px; margin-bottom:24px">
      <p style="font-size:0.8rem; color:var(--muted); margin:0 0 16px">Alle drei Assistenten nutzen dieselben Rollen aus der Prompt-Bibliothek (<code>populatePersonaSelects()</code>). Der Unterschied liegt ausschließlich im Kontext, der an Claude übergeben wird.</p>
      <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(220px,1fr)); gap:12px; margin-bottom:16px">
        <div style="background:var(--surface2); border:1px solid var(--border); border-radius:10px; padding:14px; border-top:3px solid #fbbf24">
          <div style="font-weight:700; font-size:0.85rem; margin-bottom:6px; color:#fbbf24">💬 Gesprächs-Chat</div>
          <div style="font-size:0.75rem; color:var(--muted); margin-bottom:8px"><code>features.js · askPersonaSelect</code></div>
          <div style="font-size:0.78rem; color:var(--text); line-height:1.6">Kontext: <strong>Rohes Transkript</strong> der aktuellen Sitzung. Kein Analyse-Ergebnis.</div>
        </div>
        <div style="background:var(--surface2); border:1px solid var(--border); border-radius:10px; padding:14px; border-top:3px solid #06b6d4">
          <div style="font-weight:700; font-size:0.85rem; margin-bottom:6px; color:#06b6d4">🔍 Analyse-Chat (Folgegespräch)</div>
          <div style="font-size:0.75rem; color:var(--muted); margin-bottom:8px"><code>claude.js · _buildFollowUpContext()</code></div>
          <div style="font-size:0.78rem; color:var(--text); line-height:1.6">Kontext: <strong>Alle Analyse-Felder</strong> – Gesprächs-/Arbeits-Analyse, Stimmung, Themen, Kapitel, 360°, eigene Prompt-Ergebnisse (<code>session.customResults</code>). Kein Rohtranskript.</div>
        </div>
        <div style="background:var(--surface2); border:1px solid var(--border); border-radius:10px; padding:14px; border-top:3px solid #f59e0b">
          <div style="font-weight:700; font-size:0.85rem; margin-bottom:6px; color:#f59e0b">📁 Projekt-Assistent</div>
          <div style="font-size:0.75rem; color:var(--muted); margin-bottom:8px"><code>projects.js · _buildProjectAnalysisContext()</code></div>
          <div style="font-size:0.78rem; color:var(--text); line-height:1.6"><strong>v5.87:</strong> Session-Name in Frage erkannt → nur diese Sitzung(en), kein Limit. Fallback: alle Sitzungen des Projekts, max 100k Zeichen, neueste zuerst, pro-Sitzung-Budget.</div>
        </div>
      </div>
      <div style="font-size:0.75rem; color:var(--muted); background:var(--surface2); border-radius:8px; padding:10px 14px; line-height:1.7">
        ${icon('shield',12,'margin-right:4px;color:var(--accent)')} Vor jedem API-Call: <code>anonymizeText()</code> → Claude API → <code>deanonymizeText()</code> · Klarnamen verlassen den Browser nie.
      </div>
    </div>

    <!-- Datenschutz -->
    <div style="padding:12px 16px; background:rgba(52,211,153,0.08); border:1px solid rgba(52,211,153,0.25); border-radius:10px; font-size:0.8rem; color:var(--muted); line-height:1.6">
      ${icon('lock',13,'margin-right:5px;color:var(--green)')} <strong style="color:var(--text)">Datenschutz-Architektur (DSGVO):</strong>
      API-Keys verlassen deinen Browser nie. Gespräche liegen in deiner persönlichen Google Drive.
      Vor jedem Claude-API-Call werden Klarnamen durch neutrale Labels ersetzt (buildAnonMap → anonymizeText → deanonymizeText).
      Kalender und Mail-Zugriff erfordert explizite Google-Zustimmung beim Login.
    </div>
  </div>`;
}

function archBox(icon, title, desc, color, sub) {
  return `<div style="background:var(--surface2); border:1px solid var(--border); border-radius:10px; padding:14px 12px; text-align:center; border-top:3px solid ${color}">
    <div style="font-size:1.4rem; margin-bottom:6px">${icon}</div>
    <div style="font-weight:700; font-size:0.85rem; margin-bottom:3px">${title}</div>
    <div style="font-size:0.72rem; color:var(--muted); line-height:1.4; margin-bottom:5px">${desc}</div>
    <div style="font-size:0.65rem; color:${color}; font-family:monospace; background:rgba(0,0,0,0.06); border-radius:4px; padding:2px 6px; display:inline-block">${sub}</div>
  </div>`;
}

function archArrow(color) {
  return `<div style="color:${color}; font-size:1.2rem; line-height:1">↕</div>`;
}

function flowCard(label, title, desc, color) {
  const _id = 'fc_' + label.replace(/\W/g, '_');
  return `<div style="background:var(--surface2); border:1px solid var(--border); border-radius:10px; padding:14px; border-left:3px solid ${color}">
    <div style="font-size:0.7rem; color:${color}; font-weight:700; text-transform:uppercase; letter-spacing:0.05em; margin-bottom:4px">${label}</div>
    <div style="font-weight:700; font-size:0.85rem; margin-bottom:5px">${title}</div>
    <div id="${_id}" style="font-size:0.77rem; color:var(--muted); line-height:1.5; max-height:4.5em; overflow:hidden">${desc}</div>
    <button onclick="(function(b,d){const ex=d.style.maxHeight==='none';d.style.maxHeight=ex?'4.5em':'none';b.textContent=ex?'▼':'▲'})(this,document.getElementById('${_id}'))" style="background:none;border:none;color:var(--muted);cursor:pointer;font-size:0.75rem;padding:3px 0 0;display:block">▼</button>
  </div>`;
}

function techRow(label, value) {
  return `<div style="padding:7px 10px; background:var(--surface2); border-radius:6px; font-size:0.8rem; display:flex; gap:10px; align-items:baseline">
    <span style="color:var(--muted); white-space:nowrap; min-width:110px; font-size:0.73rem">${label}</span>
    <span style="color:var(--text)">${value}</span>
  </div>`;
}

// ═══════════════════════════════════════════════════

// ─── RESPONSIVE: Hamburger-Menü & Mobile Sidebar ───
function toggleMobileMenu() {
  const nav  = document.getElementById('hdrNav');
  const btn  = document.getElementById('hamburgerBtn');
  const icon = document.getElementById('hamburgerIcon');
  const open = nav.classList.toggle('mobile-open');
  btn.setAttribute('aria-expanded', open);
  // Icon: menu ↔ x
  if (icon) {
    icon.setAttribute('data-lucide', open ? 'x' : 'menu');
    if (window.lucide) lucide.createIcons();
  }
  // Sidebar schließen wenn Menü öffnet
  if (open) closeSidebar();
}

function toggleSidebar() {
  const aside   = document.querySelector('aside');
  const overlay = document.getElementById('sidebarOverlay');
  if (!aside) return;
  const open = aside.classList.toggle('sidebar-open');
  overlay.classList.toggle('sidebar-open', open);
  // Hamburger-Menü schließen
  document.getElementById('hdrNav')?.classList.remove('mobile-open');
  const btn  = document.getElementById('hamburgerBtn');
  const icon = document.getElementById('hamburgerIcon');
  if (btn)  btn.setAttribute('aria-expanded', 'false');
  if (icon) { icon.setAttribute('data-lucide', 'menu'); if (window.lucide) lucide.createIcons(); }
}

function closeSidebar() {
  document.querySelector('aside')?.classList.remove('sidebar-open');
  document.getElementById('sidebarOverlay')?.classList.remove('sidebar-open');
}

// Bei Resize auf Desktop: Dropdown und Sidebar schließen
window.addEventListener('resize', () => {
  if (window.innerWidth > 768) {
    document.getElementById('hdrNav')?.classList.remove('mobile-open');
    closeSidebar();
  }
});


// ═══════════════════════════════════════════════════
// v4.74 – SESSION DETAIL: TABS + SIDEBAR
// ═══════════════════════════════════════════════════

let _currentSessionTab = 'transkript';
let _sidebarOpen = false;
let _currentSidebarMode = 'analysechat'; // v5.73: Analyse-Chat ist Standard

function switchSessionTab(name) {
  _currentSessionTab = name;

  // Tab-Buttons
  document.querySelectorAll('.sdc-tab').forEach(btn => {
    btn.classList.toggle('sdc-tab-active', btn.id === 'sdcTab-' + name);
  });

  // Tab-Panels
  document.querySelectorAll('.sdc-panel[id^="sdc-panel-"]').forEach(panel => {
    panel.classList.toggle('sdc-panel-active', panel.id === 'sdc-panel-' + name);
  });

  // Bei Analysen-Tab: Sub-Tabs aktualisieren
  if (name === 'analysen') _refreshAnalysenSubtabs();
  // Bei Notizen-Tab: Lesezeichen rendern (v5.50)
  if (name === 'notizen' && typeof renderHighlights === 'function') {
    const s = (typeof getSession === 'function') ? getSession() : null;
    if (s) renderHighlights(s);
  }
  // Bei Chat-Gedanken-Tab: Einträge rendern (v5.95)
  if (name === 'chatgedanken' && typeof renderChatGedanken === 'function') {
    const s = (typeof getSession === 'function') ? getSession() : null;
    if (s) renderChatGedanken(s);
  }
  // Bei Fotos-Tab: Photo-Grid rendern + einmalig Session aus Drive refreshen (v5.57/v5.61)
  if (name === 'fotos' && typeof renderPhotoTab === 'function') {
    const s = (typeof getSession === 'function') ? getSession() : null;
    if (s) {
      renderPhotoTab(s);
      // v5.61: Background-Refresh – holt frische session.photos[] aus Drive (einmalig pro Sitzung)
      const refreshKey = '_photoTabRefreshed_' + s.id;
      const hasToken = (typeof driveToken !== 'undefined') && driveToken;
      if (hasToken && s._fileId && !sessionStorage.getItem(refreshKey)) {
        sessionStorage.setItem(refreshKey, '1');
        driveDownloadJSON(s._fileId).then(function(fresh) {
          if (!fresh) return;
          // photos[] und photoResults[] übernehmen wenn neuer als lokal
          var changed = false;
          if (fresh.photos && JSON.stringify(fresh.photos) !== JSON.stringify(s.photos)) {
            s.photos = fresh.photos;
            changed = true;
          }
          if (fresh.photoResults && JSON.stringify(fresh.photoResults) !== JSON.stringify(s.photoResults)) {
            s.photoResults = fresh.photoResults;
            changed = true;
          }
          if (changed) {
            if (typeof saveSessions === 'function') saveSessions();
            renderPhotoTab(s);
            if (typeof renderPhotoResults === 'function') renderPhotoResults(s);
          }
        }).catch(function() { /* silent – Drive evtl. nicht erreichbar */ });
      }
    }
  }
}

// v4.82: Welche Analyse-Blöcke aktuell Inhalt haben (für switchAnalysenSubtab)
let _analysenVisibleBlocks = [];

function _refreshAnalysenSubtabs() {
  const container = document.getElementById('analysenSubtabs');
  if (!container) return;
  // v6.80: aktiven Tab merken, bevor die Leiste neu aufgebaut wird – sonst springt jeder Refresh
  // (z.B. nach dem Löschen eines einzelnen Analyse-Eintrags via deleteAnalysisItem()) auf den ersten Tab
  const activeBefore = container.querySelector('.sdc-subtab-active')?.dataset.block;
  const blockMap = [
    { id: 'privateBlock',  label: 'Gespräch' },
    { id: 'workBlock',     label: 'Arbeit' },
    { id: 'sentimentBlock',label: 'Stimmung' },
    { id: 'chaptersBlock', label: 'Kapitel' },
    { id: 'topicsBlock',   label: 'Themen' },
    { id: 'block360',      label: '360°' },
  ];
  // Custom-Prompt-Blöcke dynamisch ergänzen (v5.37)
  document.querySelectorAll('[id^="customBlock_"]').forEach(el => {
    const label = el.querySelector('.insights-block-title span')?.textContent?.trim() || 'Eigener Prompt';
    blockMap.push({ id: el.id, label });
  });
  // Foto-Analyse-Blöcke dynamisch ergänzen (v5.58)
  document.querySelectorAll('[id^="photoBlock_"]').forEach(el => {
    const raw = el.querySelector('.insights-block-title span')?.textContent?.trim() || '📸 Foto';
    // Label kürzen (Dateiname weglassen)
    const label = raw.split(' – ')[0] || raw;
    blockMap.push({ id: el.id, label });
  });
  const visible = blockMap.filter(b => {
    const el = document.getElementById(b.id);
    if (!el) return false;
    // Custom-Blöcke: existieren im DOM nur wenn Inhalt da ist
    if (b.id.startsWith('customBlock_')) return true;
    // Foto-Blöcke: existieren im DOM nur wenn Analyse vorliegt
    if (b.id.startsWith('photoBlock_')) return true;
    // Built-in-Blöcke: data-has-content Marker
    return el.dataset.hasContent === '1';
  });
  _analysenVisibleBlocks = visible.map(b => b.id);

  if (!visible.length) { container.innerHTML = ''; return; }

  // v6.80: beim vorher aktiven Tab bleiben, falls der noch sichtbar ist – sonst (z.B. weil
  // genau diese Analyse gerade komplett gelöscht wurde) wie bisher auf den ersten Tab zurückfallen
  const targetId = visible.some(b => b.id === activeBefore) ? activeBefore : visible[0].id;

  // v4.82: echte Tabs statt Anker – aktiver Tab direkt markiert
  container.innerHTML = visible.map(b =>
    `<button class="sdc-subtab${b.id === targetId ? ' sdc-subtab-active' : ''}" data-block="${b.id}" onclick="switchAnalysenSubtab('${b.id}')">${b.label}</button>`
  ).join('');

  switchAnalysenSubtab(targetId);
}

// v4.82: Zeigt nur den gewählten Analyse-Block, blendet alle anderen aus
function switchAnalysenSubtab(id) {
  _analysenVisibleBlocks.forEach(bid => {
    const el = document.getElementById(bid);
    if (el) el.style.display = bid === id ? 'block' : 'none';
  });
  document.querySelectorAll('#analysenSubtabs .sdc-subtab').forEach(btn => {
    btn.classList.toggle('sdc-subtab-active', btn.dataset.block === id);
  });
}

function toggleSessionSidebar() {
  const isMobile = window.innerWidth <= 768;
  const sidebar = document.getElementById('sdcSidebar');
  const overlay = document.getElementById('sdcOverlay');
  const toggle  = document.getElementById('sdcSidebarToggle');
  const flap    = document.getElementById('sdcFlap');

  _sidebarOpen = !_sidebarOpen;

  if (isMobile) {
    sidebar?.classList.toggle('sdc-sidebar-open', _sidebarOpen);
    sidebar?.classList.toggle('sdc-sidebar-collapsed', !_sidebarOpen);
    if (overlay) overlay.classList.toggle('active', _sidebarOpen);
  } else {
    sidebar?.classList.toggle('sdc-sidebar-collapsed', !_sidebarOpen);
    const handle = document.getElementById('sdcResizeHandle');
    const mainContent = document.getElementById('mainContent');
    if (sidebar) {
      if (_sidebarOpen) {
        // Gespeicherte Breite wiederherstellen (v4.90)
        const savedW = parseInt(localStorage.getItem('sidebarWidth'), 10);
        const sidebarW = (savedW >= 280) ? savedW : 300;
        const GAP = 12; // Abstand zwischen Content und Sidebar
        sidebar.style.width = sidebarW + 'px';
        if (handle) { handle.style.right = sidebarW + 'px'; handle.style.display = 'block'; }
        if (mainContent) mainContent.style.paddingRight = (sidebarW + GAP) + 'px';
      } else {
        sidebar.style.width = '';
        if (handle) { handle.style.display = 'none'; handle.style.right = ''; }
        if (mainContent) mainContent.style.paddingRight = '';
      }
    }
    if (overlay) overlay.classList.remove('active');
  }
  if (toggle) toggle.classList.toggle('active', _sidebarOpen);
  // v4.76: Fahnchen als einziger Toggle – Icon und Text wechseln statt verstecken
  if (flap) {
    flap.classList.toggle('sdc-flap-open', _sidebarOpen);
    const iconEl = flap.querySelector('[data-lucide]');
    if (iconEl) iconEl.setAttribute('data-lucide', _sidebarOpen ? 'panel-right-close' : 'panel-right-open');
    const spanEl = flap.querySelector('span');
    if (spanEl) spanEl.textContent = _sidebarOpen ? 'Schliessen' : 'Assistent';
  }

  // Lucide neu rendern nach Übergang
  setTimeout(() => { if (typeof lucide !== 'undefined') lucide.createIcons(); }, 250);
}

function openSessionSidebar() {
  if (!_sidebarOpen) toggleSessionSidebar();
}

function closeSessionSidebar() {
  if (_sidebarOpen) toggleSessionSidebar();
}

function setSidebarMode(mode) {
  _currentSidebarMode = mode;

  // Sidebar öffnen falls geschlossen
  openSessionSidebar();

  // Mode-Buttons
  document.querySelectorAll('.sdc-mode-btn').forEach(btn => {
    btn.classList.toggle('sdc-mode-active', btn.id === 'sdcMode-' + mode);
  });

  // Sidebar-Panels
  document.querySelectorAll('.sdc-sidebar-panel').forEach(panel => {
    panel.classList.toggle('sdc-panel-active', panel.id === 'sdc-sb-' + mode);
  });

  // Chat-Input: bei Fragen/Folgefragen anzeigen, sonst verstecken
  const inputWrap  = document.getElementById('sdcSidebarInput');
  const askInput   = document.getElementById('askInput');
  const followInput = document.getElementById('followUpInput');
  const sendBtn    = document.getElementById('askSendBtn');

  if (inputWrap) {
    // v5.73: analysechat = Analyse-Chat (followUpInput), gespraechschat = Gesprächs-Chat (askInput)
    const showInput = mode === 'analysechat' || mode === 'gespraechschat';
    inputWrap.classList.toggle('hidden', !showInput);

    if (followInput) followInput.style.display = (mode === 'analysechat')    ? 'block' : 'none';
    if (askInput)    askInput.style.display    = (mode === 'gespraechschat') ? 'block' : 'none';

    if (sendBtn) {
      sendBtn.onclick = mode === 'analysechat'
        ? () => askFollowUp()
        : () => sendAskQuestion();
    }
  }

  // v4.76 / v5.73: Modus-spezifische Initialisierung
  if (mode === 'analysechat') {
    // Bestehende Nachrichten aus der Session rendern
    const s = typeof getSession === 'function' ? getSession() : null;
    if (s && typeof renderFollowUpMessages === 'function') {
      renderFollowUpMessages(s);
    }
  }

  // Fokus auf aktives Input
  setTimeout(() => {
    if (mode === 'gespraechschat' && askInput) askInput.focus();
    else if (mode === 'analysechat' && followInput) followInput.focus();
  }, 300);

  // Persona-Dropdown aktuell halten (v4.90)
  if (typeof populatePersonaSelects === 'function') populatePersonaSelects();
}

// ── Sidebar Resize (v4.90, Desktop only) ──────────────────────────────────────
function initSidebarResize() {
  const sidebar = document.getElementById('sdcSidebar');
  const handle  = document.getElementById('sdcResizeHandle');
  if (!sidebar || !handle) return;

  const SIDEBAR_WIDTH_KEY = 'sidebarWidth';
  const MIN_W = 280;
  const MAX_W = () => Math.floor(window.innerWidth * 0.6);

  // Gespeicherte Breite wiederherstellen
  const saved = parseInt(localStorage.getItem(SIDEBAR_WIDTH_KEY), 10);
  if (saved >= MIN_W) sidebar.style.setProperty('--sidebar-custom-width', saved + 'px');

  let dragging = false;
  let startX   = 0;
  let startW   = 0;

  handle.addEventListener('mousedown', e => {
    if (window.innerWidth <= 768) return;   // Mobile: kein Resize
    dragging = true;
    startX   = e.clientX;
    startW   = sidebar.offsetWidth;
    handle.classList.add('dragging');
    document.body.style.userSelect = 'none';
    document.body.style.cursor     = 'col-resize';
    e.preventDefault();
  });

  document.addEventListener('mousemove', e => {
    if (!dragging) return;
    const delta = startX - e.clientX;   // nach links ziehen → breiter
    const newW  = Math.min(MAX_W(), Math.max(MIN_W, startW + delta));
    sidebar.style.width = newW + 'px';
    handle.style.right = newW + 'px';
    const mainContent = document.getElementById('mainContent');
    if (mainContent) mainContent.style.paddingRight = (newW + 12) + 'px';
  });

  document.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = false;
    handle.classList.remove('dragging');
    document.body.style.userSelect = '';
    document.body.style.cursor     = '';
    const currentW = sidebar.offsetWidth;
    if (currentW >= MIN_W) localStorage.setItem(SIDEBAR_WIDTH_KEY, currentW);
  });
}

// Resize beim Laden initialisieren
(function() {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSidebarResize);
  } else {
    initSidebarResize();
  }
})();
