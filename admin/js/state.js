let selectedSubgenres = [];
let booksData = [];
let fileSha = '';
let loadedFileText = '';
let chaptersList = [{ title: 'Глава 1', content: '', collapsed: false }];
let publishPlacement = 'home';
let showAllSubgenresMode = false;
let subgenreSearchQuery = '';

const MAX_SUBGENRES = 5;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const $ = id => document.getElementById(id);

function setPlacement(mode) {
  publishPlacement = mode;
  $('placeHomeBtn').classList.toggle('active', mode === 'home');
  $('placeFilterBtn').classList.toggle('active', mode === 'filter');
}

function initGenresSelect() {
  const s = $('bGenre');
  s.innerHTML = '<option value="">— Выбери основной жанр —</option>';
  Object.keys(GENRES_MAP).forEach(g => s.add(new Option(g, g)));
}

function getAllUniqueSubgenres() {
  const set = new Set();
  Object.values(GENRES_MAP).forEach(arr => arr.forEach(item => set.add(item)));
  return Array.from(set);
}

function createSubgenreChip(sub, isExtra = false) {
  const chip = document.createElement('div');
  chip.className = 'sub-chip' + (selectedSubgenres.includes(sub) ? ' active' : '');
  chip.textContent = sub;
  if (isExtra && !selectedSubgenres.includes(sub)) {
    chip.style.opacity = '0.88';
  }
  chip.onclick = () => {
    const i = selectedSubgenres.indexOf(sub);
    if (i !== -1) {
      selectedSubgenres.splice(i, 1);
    } else if (selectedSubgenres.length < MAX_SUBGENRES) {
      selectedSubgenres.push(sub);
    } else {
      alert(`Максимум ${MAX_SUBGENRES} поджанров!`);
      return;
    }
    renderSubgenres();
  };
  return chip;
}

function renderSubgenres() {
  const genre = $('bGenre').value;
  const wrap = $('subgenresWrap');
  const list = $('subgenresList');
  list.innerHTML = '';

  const hasGenre = Boolean(genre && GENRES_MAP[genre]);
  wrap.classList.toggle('hidden', !hasGenre && selectedSubgenres.length === 0);
  if (!hasGenre && selectedSubgenres.length === 0) return;

  const labelEl = wrap.querySelector('label');
  if (labelEl) {
    labelEl.textContent = `Поджанры и форма (выбрано: ${selectedSubgenres.length} из ${MAX_SUBGENRES}):`;
  }

  // Поле быстрого поиска по всем тегам
  const searchWrap = document.createElement('div');
  searchWrap.style.cssText = 'grid-column:1/-1;display:flex;gap:6px;margin-bottom:6px;';

  const searchInput = document.createElement('input');
  searchInput.type = 'text';
  searchInput.placeholder = 'Найти любой тег (Роман, Повесть, Рассказ, Хоррор...)';
  searchInput.value = subgenreSearchQuery;
  searchInput.style.cssText = 'margin:0;padding:8px 10px;font-size:13px;flex:1;';
  searchInput.oninput = (e) => {
    subgenreSearchQuery = e.target.value;
    renderSubgenres();
    const restored = $('subgenresList').querySelector('input');
    if (restored) {
      restored.focus();
      restored.setSelectionRange(restored.value.length, restored.value.length);
    }
  };
  searchWrap.appendChild(searchInput);
  list.appendChild(searchWrap);

  const primaryList = hasGenre ? GENRES_MAP[genre] : [];
  const allSubs = getAllUniqueSubgenres();
  const q = subgenreSearchQuery.trim().toLowerCase();

  if (q) {
    const matches = allSubs.filter(s => s.toLowerCase().includes(q));
    if (!matches.length) {
      const emptyNote = document.createElement('div');
      emptyNote.style.cssText = 'grid-column:1/-1;color:#94a3b8;font-size:13px;padding:4px 0;';
      emptyNote.textContent = 'Ничего не найдено.';
      list.appendChild(emptyNote);
    } else {
      matches.forEach(sub => list.appendChild(createSubgenreChip(sub, !primaryList.includes(sub))));
    }
    return;
  }

  // 1. Сначала показываем уже выбранные теги из других разделов (если есть)
  const foreignSelected = selectedSubgenres.filter(s => !primaryList.includes(s));
  foreignSelected.forEach(sub => list.appendChild(createSubgenreChip(sub, true)));

  // 2. Затем родные поджанры выбранного основного жанра
  primaryList.forEach(sub => list.appendChild(createSubgenreChip(sub, false)));

  // 3. Кнопка раскрытия всех остальных тегов из других разделов
  const otherSubs = allSubs.filter(s => !primaryList.includes(s) && !foreignSelected.includes(s));
  if (otherSubs.length > 0) {
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'ch-mini-btn';
    toggleBtn.style.cssText = 'grid-column:1/-1;margin-top:6px;padding:8px;color:#60a5fa;text-align:center;';
    toggleBtn.textContent = showAllSubgenresMode
      ? '▴ Скрыть теги из других разделов'
      : `▾ Показать все остальные теги (${otherSubs.length}) — Роман, Повесть, Рассказ и др.`;
    toggleBtn.onclick = () => {
      showAllSubgenresMode = !showAllSubgenresMode;
      renderSubgenres();
    };
    list.appendChild(toggleBtn);

    if (showAllSubgenresMode) {
      otherSubs.forEach(sub => list.appendChild(createSubgenreChip(sub, true)));
    }
  }
}
