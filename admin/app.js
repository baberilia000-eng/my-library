function b64Encode(str) {
  return btoa(unescape(encodeURIComponent(str)));
}

function b64Decode(str) {
  return decodeURIComponent(escape(atob(str.replace(/\n/g, ''))));
}

let selectedSubgenres = [];
let booksData = [];
let fileSha = '';
let loadedFileText = '';
let chaptersList = [{ title: 'Глава 1', content: '', collapsed: false }];

const sleep = ms => new Promise(r => setTimeout(r, ms));
const $ = id => document.getElementById(id);

function initGenresSelect() {
  const s = $('bGenre');
  s.innerHTML = '<option value="">— Выбери основной жанр —</option>';
  Object.keys(GENRES_MAP).forEach(g => s.add(new Option(g, g)));
}

function renderSubgenres() {
  const genre = $('bGenre').value;
  selectedSubgenres = [];
  $('subgenresList').innerHTML = '';
  $('subgenresWrap').classList.toggle('hidden', !genre || !GENRES_MAP[genre]);
  if (!genre || !GENRES_MAP[genre]) return;

  GENRES_MAP[genre].forEach(sub => {
    const chip = document.createElement('div');
    chip.className = 'sub-chip';
    chip.textContent = sub;
    chip.onclick = () => {
      const i = selectedSubgenres.indexOf(sub);
      if (i !== -1) { selectedSubgenres.splice(i, 1); chip.classList.remove('active'); }
      else if (selectedSubgenres.length < 3) { selectedSubgenres.push(sub); chip.classList.add('active'); }
      else alert('Максимум 3 поджанра!');
    };
    $('subgenresList').appendChild(chip);
  });
}

function syncChapters() {
  document.querySelectorAll('.ch-card').forEach((card, i) => {
    if (!chaptersList[i]) return;
    chaptersList[i].title = card.querySelector('.ch-title-input').value;
    const area = card.querySelector('.ch-content-input');
    if (area) chaptersList[i].content = area.value;
  });
}

function renderChaptersEditor() {
  const box = $('chaptersEditor');
  box.innerHTML = '';
  chaptersList.forEach((ch, i) => {
    const card = document.createElement('div');
    card.className = 'ch-card';
    card.innerHTML = `
      <div class="ch-head">
        <span class="ch-num">#${i + 1} (${(ch.content || '').length} симв.)</span>
        <div class="ch-actions">
          ${i > 0 ? `<button type="button" class="ch-mini-btn" onclick="moveCh(${i},-1)">↑</button>` : ''}
          ${i < chaptersList.length - 1 ? `<button type="button" class="ch-mini-btn" onclick="moveCh(${i},1)">↓</button>` : ''}
          <button type="button" class="ch-mini-btn" onclick="toggleCh(${i})">${ch.collapsed ? 'Развернуть' : 'Свернуть'}</button>
          ${chaptersList.length > 1 ? `<button type="button" class="ch-mini-btn del" onclick="delCh(${i})">✕</button>` : ''}
        </div>
      </div>
      <input type="text" class="ch-title-input" placeholder="Название главы ${i + 1}">
      ${ch.collapsed ? '' : '<textarea class="ch-content-input" style="min-height:140px;" placeholder="Текст главы..."></textarea>'}
    `;
    card.querySelector('.ch-title-input').value = ch.title;
    const area = card.querySelector('.ch-content-input');
    if (area) {
      area.value = ch.content;
      area.oninput = () => { card.querySelector('.ch-num').textContent = `#${i + 1} (${area.value.length} симв.)`; };
    }
    box.appendChild(card);
  });
}

function addChapterBlock() {
  syncChapters();
  chaptersList.forEach(c => c.collapsed = true);
  chaptersList.push({ title: `Глава ${chaptersList.length + 1}`, content: '', collapsed: false });
  renderChaptersEditor();
}

const toggleCh = i => { syncChapters(); chaptersList[i].collapsed = !chaptersList[i].collapsed; renderChaptersEditor(); };
const delCh = i => { syncChapters(); chaptersList.splice(i, 1); renderChaptersEditor(); };
const moveCh = (i, d) => {
  syncChapters();
  [chaptersList[i], chaptersList[i + d]] = [chaptersList[i + d], chaptersList[i]];
  renderChaptersEditor();
};

function splitImportedIntoChapters() {
  if (!loadedFileText) return;
  const re = /^(?:(?:глава|часть|пролог|эпилог|акт|книга|том|chapter|part)\b.*|[IVXLCDM]+(?:\.\s+.*|\.)?|\*\s*\*\s*\*)$/i;
  const res = [];
  let title = 'Начало', buf = [];

  loadedFileText.split(/\r?\n/).forEach(line => {
    const t = line.trim();
    if (t && t.length <= 90 && re.test(t)) {
      if (buf.join('\n').trim()) res.push({ title, content: buf.join('\n').trim(), collapsed: true });
      title = /^\*\s*\*\s*\*$/.test(t) ? `Глава ${res.length + 1}` : t;
      buf = [];
    } else buf.push(line);
  });
  if (buf.join('\n').trim()) res.push({ title, content: buf.join('\n').trim(), collapsed: true });

  if (res.length > 1) {
    res[0].collapsed = false;
    chaptersList = res;
    renderChaptersEditor();
    alert(`Разбито на глав: ${res.length}`);
  } else alert('Заголовки глав не найдены.');
}

function saveToken() {
  const val = $('tokenInput').value.trim();
  if (!val) return alert('Вставь токен!');
  localStorage.setItem('gh_token', val);
  init();
}

function logout() { localStorage.removeItem('gh_token'); location.reload(); }

async function init() {
  initGenresSelect();
  renderChaptersEditor();
  if (!getToken()) return;
  $('authBox').classList.add('hidden');
  $('adminBox').classList.remove('hidden');
  try {
    const data = await fetchBooksCatalog();
    booksData = data.books;
    fileSha = data.sha;
    renderList();
  } catch (e) {
    $('booksList').innerHTML = `<span style="color:#ef4444;">Ошибка: ${e.message}</span>`;
  }
}

function renderList() {
  const box = $('booksList');
  box.innerHTML = booksData.length ? '' : 'Книг пока нет';
  booksData.forEach((b, i) => {
    const item = document.createElement('div');
    item.className = 'book-item';
    const ch = b.chapters?.length ? ` • Глав: ${b.chapters.length}` : '';
    item.innerHTML = `<div><b>${b.title}</b><br><small style="color:#9ca3af">${b.author} • ${b.genre}${ch}</small></div>`;
    const del = document.createElement('button');
    del.className = 'btn btn-red';
    del.textContent = 'Удалить';
    del.onclick = () => deleteBook(i);
    item.appendChild(del);
    box.appendChild(item);
  });
}

async function handleBookFile(input) {
  const file = input.files[0];
  if (!file) return;
  try {
    const { text, suggestedTitle, suggestedAuthor, suggestedDesc } = await parseBookFile(file);
    loadedFileText = text;
    $('fileLoadedInfo').textContent = `📄 ${text.length.toLocaleString('ru-RU')} симв.`;
    $('fileLoadedBadge').classList.remove('hidden');
    if (!$('bTitle').value && suggestedTitle) $('bTitle').value = suggestedTitle;
    if (!$('bAuthor').value && suggestedAuthor) $('bAuthor').value = suggestedAuthor;
    if (!$('bDesc').value && suggestedDesc) $('bDesc').value = suggestedDesc;
    syncChapters();
    if (chaptersList.length === 1 && !chaptersList[0].content.trim()) {
      chaptersList[0].content = text;
      renderChaptersEditor();
    }
  } catch (e) { alert(e.message); }
}

function clearLoadedFile() {
  loadedFileText = '';
  $('bFile').value = '';
  $('fileLoadedBadge').classList.add('hidden');
}

async function addBook() {
  syncChapters();
  const title = $('bTitle').value.trim();
  const author = $('bAuthor').value.trim();
  const genre = $('bGenre').value;
  const description = $('bDesc').value.trim();
  const coverFile = $('bCover').files[0];

  const valid = chaptersList
    .map((c, i) => ({ title: c.title.trim() || `Глава ${i + 1}`, content: c.content.trim() }))
    .filter(c => c.content);

  if (!title || !author || !genre || !valid.length) return alert('Заполни название, автора, жанр и хотя бы одну главу!');

  const btn = $('pubBtn'), status = $('statusMsg');
  btn.disabled = true;
  try {
    const id = Date.now();
    const payload = JSON.stringify({ format: 'libhub-chapters-v1', chapters: valid });
    status.textContent = '1/3 Загружаем главы...';
    const textUrl = await uploadToStorage(`texts/${id}.txt`, b64Encode(payload), `Chapters ${id}`);

    let cover = '';
    if (coverFile) {
      await sleep(400);
      status.textContent = '2/3 Загружаем обложку...';
      cover = await uploadToStorage(`covers/${id}.jpg`, await compressCover(coverFile), `Cover ${id}`);
    }

    await sleep(400);
    status.textContent = '3/3 Обновляем каталог...';
    const latest = await fetchBooksCatalog();
    booksData = latest.books;
    booksData.unshift({ id, title, author, genre, subgenres: [...selectedSubgenres], cover, description, textUrl, chapters: valid.map(c => c.title) });
    fileSha = await saveBooksCatalog(booksData, latest.sha, `Добавлена книга: ${title}`);

    ['bTitle', 'bAuthor', 'bGenre', 'bDesc', 'bCover', 'bFile'].forEach(el => $(el).value = '');
    clearLoadedFile();
    renderSubgenres();
    chaptersList = [{ title: 'Глава 1', content: '', collapsed: false }];
    renderChaptersEditor();
    renderList();
    status.textContent = `✅ Готово! Глав: ${valid.length}`;
  } catch (e) {
    status.innerHTML = `<span style="color:#ef4444;">❌ ${e.message}</span>`;
  } finally { btn.disabled = false; }
}

async function deleteBook(index) {
  const book = booksData[index];
  if (!confirm(`Удалить «${book.title}»?`)) return;
  const status = $('statusMsg');
  status.textContent = 'Удаляем...';
  try {
    if (book.cover) { await deleteFromStorage(book.cover); await sleep(400); }
    if (book.textUrl) { await deleteFromStorage(book.textUrl); await sleep(400); }
    const latest = await fetchBooksCatalog();
    booksData = latest.books.filter(b => String(b.id) !== String(book.id));
    fileSha = await saveBooksCatalog(booksData, latest.sha, `Удалена книга: ${book.title}`);
    renderList();
    status.textContent = '🗑 Удалено';
  } catch (e) { status.innerHTML = `<span style="color:#ef4444;">❌ ${e.message}</span>`; }
}

init();
