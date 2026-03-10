// ── Constants ──────────────────────────────────────────────────────────────
const WPM = 200;
const MAX_SCHEDULE_ROWS = 50;
const VERSE_CHUNK = 499; // API.Bible hard limit is 500 verses per request

// ── State ──────────────────────────────────────────────────────────────────
let bibles          = [];
let books           = [];
let chapters        = [];
let allVerses       = [];
let wordCount       = 0;
let passageName     = '';
let selectedBibleId = '';
let selectedBibleName = '';
let selectedBookId  = '';
let chapterFromId   = '';
let chapterToId     = '';
let verseFromId     = '';
let verseToId       = '';

// ── DOM refs ───────────────────────────────────────────────────────────────
const bibleSelect      = document.getElementById('bible-select');
const bookGrid         = document.getElementById('book-grid');
const chapterFromGrid  = document.getElementById('chapter-from-grid');
const chapterToGrid    = document.getElementById('chapter-to-grid');
const verseFromGrid    = document.getElementById('verse-from-grid');
const verseToGrid      = document.getElementById('verse-to-grid');
const analyzeBtn       = document.getElementById('analyze-btn');
const analyzeLabel     = document.getElementById('analyze-label');
const analyzeSpinner   = document.getElementById('analyze-spinner');
const searchError      = document.getElementById('search-error');
const idleState        = document.getElementById('idle-state');
const resultsEl        = document.getElementById('results');
const statWords        = document.getElementById('stat-words');
const statVerses       = document.getElementById('stat-verses');
const statTime         = document.getElementById('stat-time');
const passageRefEl     = document.getElementById('passage-ref');
const passageMetaEl    = document.getElementById('passage-meta');
const tfMonths         = document.getElementById('tf-months');
const tfWeeks          = document.getElementById('tf-weeks');
const tfDays           = document.getElementById('tf-days');
const tfSummaryEl      = document.getElementById('tf-summary');
const scheduleArea     = document.getElementById('schedule-area');

// ── API proxy helper ───────────────────────────────────────────────────────
async function api(path, params = {}) {
  const qs = new URLSearchParams(params).toString();
  const url = `/api/bible/${path}${qs ? '?' + qs : ''}`;
  const res = await fetch(url);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Request failed (${res.status})`);
  }
  const json = await res.json();
  return json.data;
}

// ── Init ───────────────────────────────────────────────────────────────────
(async () => {
  try {
    bibles = await api('bibles');
    console.log(bibles)
    populateBibles();
    bibleSelect.disabled = false;
  } catch (e) {
    bibleSelect.innerHTML = '<option value="">⚠ Could not load — check server</option>';
    console.error(e);
  }
})();

function populateBibles() {
  const allowed = [
    '63097d2a0a2f7db3-01', // NKJV
    '78a9f6124f344018-01', // NIV
    'a761ca71e0b3ddcf-01', // NASB
    'de4e12af7f28f599-02', //KJV
    
    // add or remove IDs here
  ];

  const filtered = bibles
    .filter(b => allowed.includes(b.id))
    .sort((a, b) => a.name.localeCompare(b.name));

  bibleSelect.innerHTML = '<option value="">Choose a version…</option>';
  filtered.forEach(b => {
    const opt = document.createElement('option');
    opt.value = b.id;
    opt.textContent = b.abbreviationLocal ? `${b.abbreviationLocal} — ${b.name}` : b.name;
    bibleSelect.appendChild(opt);
  });
}

// ── Bible change ───────────────────────────────────────────────────────────
bibleSelect.addEventListener('change', async () => {
  selectedBibleId   = bibleSelect.value;
  selectedBibleName = bibles.find(b => b.id === selectedBibleId)?.abbreviationLocal || '';
  resetFrom('book');
  if (!selectedBibleId) return;

  setGridLoading(bookGrid, 'Loading books…');

  try {
    books = await api(`bibles/${selectedBibleId}/books`);
    renderBookGrid();
  } catch {
    setGridError(bookGrid, 'Error loading books');
  }
});

function renderBookGrid() {
  bookGrid.innerHTML = '';
  bookGrid.classList.remove('disabled');

  const ntStart = books.findIndex(b => b.id === 'MAT');
  const groups  = ntStart > -1
    ? [{ label: 'Old Testament', items: books.slice(0, ntStart) },
       { label: 'New Testament', items: books.slice(ntStart) }]
    : [{ label: '', items: books }];

  groups.forEach(group => {
    if (group.label) {
      const lbl = document.createElement('div');
      lbl.style.cssText = 'width:100%; font-size:0.62rem; letter-spacing:0.1em; text-transform:uppercase; color:var(--text-subtle); margin: 6px 0 4px; flex-basis:100%;';
      lbl.textContent = group.label;
      bookGrid.appendChild(lbl);
    }
    group.items.forEach(b => {
      const chip = makeChip(b.name, () => selectBook(b.id, chip));
      chip.dataset.id = b.id;
      bookGrid.appendChild(chip);
    });
  });
}

async function selectBook(bookId, chip) {
  if (selectedBookId === bookId) return;
  selectedBookId = bookId;
  highlightChip(bookGrid, chip);
  resetFrom('chapter');

  setGridLoading(chapterFromGrid, 'Loading…');
  setGridLoading(chapterToGrid, 'Loading…');

  try {
    const raw = await api(`bibles/${selectedBibleId}/books/${bookId}/chapters`);
    chapters = raw.filter(c => !c.id.endsWith('.intro') && c.id !== bookId);
    renderChapterGrids();
  } catch {
    setGridError(chapterFromGrid, 'Error');
    setGridError(chapterToGrid, 'Error');
  }
}

// ── Chapter grids ──────────────────────────────────────────────────────────
function renderChapterGrids() {
  [chapterFromGrid, chapterToGrid].forEach((grid, idx) => {
    grid.innerHTML = '';
    grid.classList.remove('disabled');
    chapters.forEach(c => {
      const num  = c.number || c.reference || c.id;
      const chip = makeChip(num, () => {
        if (idx === 0) selectChapterFrom(c.id, chip);
        else           selectChapterTo(c.id, chip);
      });
      chip.dataset.id = c.id;
      grid.appendChild(chip);
    });
  });
}

async function selectChapterFrom(chapId, chip) {
  chapterFromId = chapId;
  highlightChip(chapterFromGrid, chip);
  verseFromId = '';
  setGridLoading(verseFromGrid, 'Loading verses…');

  const fromIdx = chapters.findIndex(c => c.id === chapId);
  const toIdx   = chapters.findIndex(c => c.id === chapterToId);
  if (!chapterToId || toIdx < fromIdx) {
    chapterToId = chapId;
    highlightChipById(chapterToGrid, chapId);
    verseToId = '';
    loadVerseGrid(verseToGrid, chapId, 'to');
  }

  await loadVerseGrid(verseFromGrid, chapId, 'from');
  checkReady();
}

async function selectChapterTo(chapId, chip) {
  chapterToId = chapId;
  highlightChip(chapterToGrid, chip);
  verseToId = '';
  setGridLoading(verseToGrid, 'Loading verses…');
  await loadVerseGrid(verseToGrid, chapId, 'to');
  checkReady();
}

async function loadVerseGrid(grid, chapId, side) {
  try {
    const verses = await api(`bibles/${selectedBibleId}/chapters/${chapId}/verses`);
    grid.innerHTML = '';
    grid.classList.remove('disabled');

    const allChip = makeChip('All', () => {
      if (side === 'from') verseFromId = '';
      else                 verseToId   = '';
      highlightChip(grid, allChip);
      checkReady();
    });
    allChip.classList.add('selected');
    grid.appendChild(allChip);

    verses.forEach(v => {
      const num  = v.reference.split(':')[1] ?? v.id;
      const chip = makeChip(num, () => {
        if (side === 'from') verseFromId = v.id;
        else                 verseToId   = v.id;
        highlightChip(grid, chip);
        checkReady();
      });
      chip.dataset.id = v.id;
      grid.appendChild(chip);
    });
  } catch {
    setGridError(grid, 'Error');
  }
}

// ── Analyze ────────────────────────────────────────────────────────────────
analyzeBtn.addEventListener('click', async () => {
  hideError();
  setLoading(true);

  try {
    // Step 1: collect all verse metadata for the full range (no API limit here)
    allVerses = await collectVerses(chapterFromId, chapterToId, verseFromId, verseToId);
    console.log('Total verses collected:', allVerses.length);

   // Step 2: fetch text chapter by chapter to avoid the 500-verse limit
let totalWords = 0;
const fromIdx  = chapters.findIndex(c => c.id === chapterFromId);
const toIdx    = chapters.findIndex(c => c.id === chapterToId);
const range    = chapters.slice(fromIdx, toIdx + 1);

for (const ch of range) {
  const data = await api(
    `bibles/${selectedBibleId}/chapters/${ch.id}`,
    { 'content-type': 'text', 'include-notes': 'false', 'include-titles': 'false',
      'include-chapter-numbers': 'false', 'include-verse-numbers': 'false' }
  );
  const text = data.content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  totalWords += text.split(/\s+/).filter(w => w.length > 0).length;
}

// Trim first/last chapter if specific verses were selected
if (verseFromId || verseToId) {
  // Proportionally adjust based on verse position within boundary chapters
  if (verseFromId) {
    const firstChVerses = await api(`bibles/${selectedBibleId}/chapters/${chapterFromId}/verses`);
    const fi = firstChVerses.findIndex(v => v.id === verseFromId);
    const skippedRatio = fi / firstChVerses.length;
    const firstChData = await api(`bibles/${selectedBibleId}/chapters/${chapterFromId}`,
      { 'content-type': 'text', 'include-notes': 'false', 'include-titles': 'false',
        'include-chapter-numbers': 'false', 'include-verse-numbers': 'false' });
    const firstChWords = firstChData.content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().split(/\s+/).length;
    totalWords -= Math.round(firstChWords * skippedRatio);
  }
  if (verseToId) {
    const lastChVerses = await api(`bibles/${selectedBibleId}/chapters/${chapterToId}/verses`);
    const ti = lastChVerses.findIndex(v => v.id === verseToId);
    const skippedRatio = (lastChVerses.length - 1 - ti) / lastChVerses.length;
    const lastChData = await api(`bibles/${selectedBibleId}/chapters/${chapterToId}`,
      { 'content-type': 'text', 'include-notes': 'false', 'include-titles': 'false',
        'include-chapter-numbers': 'false', 'include-verse-numbers': 'false' });
    const lastChWords = lastChData.content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().split(/\s+/).length;
    totalWords -= Math.round(lastChWords * skippedRatio);
  }
}

// Build passage name
wordCount = Math.max(totalWords, 1);

    setLoading(false);
    displayResults();
  } catch (e) {
    setLoading(false);
    showError(e.message || 'Could not fetch passage. Try a different range.');
  }
});

async function collectVerses(chFrom, chTo, vFrom, vTo) {
  const fromIdx = chapters.findIndex(c => c.id === chFrom);
  const toIdx   = chapters.findIndex(c => c.id === chTo);
  const range   = chapters.slice(fromIdx, toIdx + 1);

  let verses = [];
  for (const ch of range) {
    const chVerses = await api(`bibles/${selectedBibleId}/chapters/${ch.id}/verses`);
    verses = verses.concat(chVerses);
  }

  if (vFrom) {
    const fi = verses.findIndex(v => v.id === vFrom);
    if (fi > -1) verses = verses.slice(fi);
  }
  if (vTo) {
    const ti = verses.findIndex(v => v.id === vTo);
    if (ti > -1) verses = verses.slice(0, ti + 1);
  }

  return verses;
}

// ── Display results ────────────────────────────────────────────────────────
function displayResults() {
  idleState.style.display = 'none';
  passageRefEl.textContent  = passageName;
  passageMetaEl.textContent = `${selectedBibleName || 'Bible'} · ${WPM} wpm`;
  statWords.textContent  = wordCount.toLocaleString();
  statVerses.textContent = allVerses.length > 0 ? allVerses.length.toLocaleString() : '—';
  statTime.textContent   = formatTime(wordCount / WPM);

  renderSchedule();

  resultsEl.style.display = 'block';
  requestAnimationFrame(() => requestAnimationFrame(() => resultsEl.classList.add('visible')));
}

// ── Timeframe inputs ───────────────────────────────────────────────────────
[tfMonths, tfWeeks, tfDays].forEach(input => {
  input.addEventListener('input', renderSchedule);
});

function getTotalDays() {
  const m = parseInt(tfMonths.value) || 0;
  const w = parseInt(tfWeeks.value)  || 0;
  const d = parseInt(tfDays.value)   || 0;
  return Math.max(1, m * 30 + w * 7 + d);
}

// ── Schedule ───────────────────────────────────────────────────────────────
function renderSchedule() {
  if (!wordCount) return;

  const totalDays     = getTotalDays();
  const totalSessions = totalDays;
  const wordsPerSess  = Math.ceil(wordCount / totalSessions);
  const minsPerSess   = wordsPerSess / WPM;

  tfSummaryEl.innerHTML = `<strong>${formatTime(minsPerSess)}</strong> per day &nbsp;·&nbsp; ${totalSessions} sessions &nbsp;·&nbsp; ~${wordsPerSess.toLocaleString()} words each`;

  const sessions = buildSessions(totalSessions, wordsPerSess);

  scheduleArea.innerHTML = '';
  const table = document.createElement('div');
  table.className = 'schedule-table';

  const head = document.createElement('div');
  head.className = 'table-head';
  head.innerHTML = '<span>#</span><span>Passage</span><span>Words</span><span>Time</span>';
  table.appendChild(head);

  const shown = Math.min(sessions.length, MAX_SCHEDULE_ROWS);
  sessions.slice(0, shown).forEach((s, i) => {
    const row = document.createElement('div');
    row.className = 'table-row';
    row.innerHTML = `
      <span class="row-num">${i + 1}</span>
      <span class="row-name">${s.label}</span>
      <span class="row-words">${s.words.toLocaleString()}</span>
      <span class="row-time">${formatTime(s.words / WPM)}</span>
    `;
    table.appendChild(row);
  });

  if (sessions.length > MAX_SCHEDULE_ROWS) {
    const more = document.createElement('div');
    more.className = 'table-more';
    more.textContent = `+ ${sessions.length - MAX_SCHEDULE_ROWS} more sessions`;
    table.appendChild(more);
  }

  scheduleArea.appendChild(table);
}

function buildSessions(totalSessions, wordsPerSess) {
  if (allVerses.length === 0) {
    return Array.from({ length: totalSessions }, (_, i) => {
      const isLast = i === totalSessions - 1;
      const w = isLast ? Math.max(wordCount - wordsPerSess * i, 1) : wordsPerSess;
      return { label: `Session ${i + 1}`, words: w };
    });
  }

  const sessions = [];
  let verseIdx   = 0;

  for (let s = 0; s < totalSessions; s++) {
    if (verseIdx >= allVerses.length) break;

    const remaining    = allVerses.length - verseIdx;
    const sessionsLeft = totalSessions - s;
    const vCount       = Math.ceil(remaining / sessionsLeft);
    const endIdx       = Math.min(verseIdx + vCount - 1, allVerses.length - 1);

    const startVerse = allVerses[verseIdx];
    const endVerse   = allVerses[endIdx];
    const label      = formatSessionLabel(startVerse.reference, endVerse.reference);
    const actualV    = endIdx - verseIdx + 1;
    const w          = Math.round(wordCount * (actualV / allVerses.length));

    sessions.push({ label, words: Math.max(w, 1) });
    verseIdx = endIdx + 1;
  }

  return sessions;
}

function formatSessionLabel(refStart, refEnd) {
  if (refStart === refEnd) return refStart;

  const parse = ref => {
    const m = ref.match(/^(.+?)\s+(\d+):(\d+)$/);
    return m ? { book: m[1], ch: m[2], vs: m[3] } : null;
  };

  const s = parse(refStart);
  const e = parse(refEnd);

  if (!s || !e)          return `${refStart} – ${refEnd}`;
  if (s.book !== e.book) return `${refStart} – ${refEnd}`;
  if (s.ch === e.ch)     return `${s.book} ${s.ch}:${s.vs}–${e.vs}`;
  return `${s.book} ${s.ch}:${s.vs} – ${e.ch}:${e.vs}`;
}

// ── Grid helpers ───────────────────────────────────────────────────────────
function makeChip(label, onClick) {
  const btn = document.createElement('button');
  btn.className = 'picker-chip';
  btn.textContent = label;
  btn.addEventListener('click', onClick);
  return btn;
}

function highlightChip(grid, activeChip) {
  grid.querySelectorAll('.picker-chip').forEach(c => c.classList.remove('selected'));
  activeChip.classList.add('selected');
}

function highlightChipById(grid, id) {
  grid.querySelectorAll('.picker-chip').forEach(c => {
    c.classList.toggle('selected', c.dataset.id === id);
  });
}

function setGridLoading(grid, msg) {
  grid.innerHTML = `<div class="picker-placeholder">${msg}</div>`;
  grid.classList.add('disabled');
}

function setGridError(grid, msg) {
  grid.innerHTML = `<div class="picker-placeholder" style="color:var(--error)">${msg}</div>`;
  grid.classList.add('disabled');
}

// ── Misc helpers ───────────────────────────────────────────────────────────
function checkReady() {
  analyzeBtn.disabled = !(selectedBibleId && selectedBookId && chapterFromId && chapterToId);
}

function formatTime(minutes) {
  if (minutes < 1)  return `${Math.round(minutes * 60)}s`;
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function resetFrom(level) {
  if (level === 'book') {
    selectedBookId = '';
    setGridLoading(bookGrid, 'Select a version first…');
    bookGrid.classList.add('disabled');
  }
  if (level === 'book' || level === 'chapter') {
    chapterFromId = chapterToId = '';
    setGridLoading(chapterFromGrid, 'Select a book…');
    setGridLoading(chapterToGrid,   'Select a book…');
    verseFromId = verseToId = '';
    setGridLoading(verseFromGrid, 'Select a chapter…');
    setGridLoading(verseToGrid,   'Select a chapter…');
    analyzeBtn.disabled = true;
  }
}

function setLoading(on) {
  analyzeBtn.disabled = on;
  analyzeLabel.textContent = on ? 'Fetching passage…' : 'Calculate Reading Time';
  analyzeSpinner.style.display = on ? 'block' : 'none';
}

function showError(msg) {
  searchError.textContent = msg;
  searchError.style.display = 'block';
}

function hideError() {
  searchError.style.display = 'none';
}