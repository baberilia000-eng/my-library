const MOD_MAIN_REPO = 'baberilia000-eng/my-library';
const MOD_STORAGE_REPO = 'baberilia000-eng/libhub-storage';
const MOD_BRANCH = 'main';
const MOD_API = 'https://' + 'api.' + 'github.com';
const MOD_RAW = 'https://' + 'raw.' + 'githubusercontent.com';

function getModToken() {
  return (localStorage.getItem('gh_token') || '').replace(/[^\x21-\x7E]/g, '').trim();
}

function modB64Encode(str) {
  return btoa(unescape(encodeURIComponent(str)));
}

function modB64Decode(str) {
  return decodeURIComponent(escape(atob(str.replace(/\n/g, ''))));
}

async function modDeleteStorageFile(storageUrl, token) {
  if (!storageUrl) return;
  const prefix = MOD_RAW + '/' + MOD_STORAGE_REPO + '/' + MOD_BRANCH + '/';
  if (!storageUrl.startsWith(prefix)) return;
  const path = storageUrl.slice(prefix.length);

  try {
    const getRes = await fetch(MOD_API + '/repos/' + MOD_STORAGE_REPO + '/contents/' + path + '?ref=' + MOD_BRANCH, {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (!getRes.ok) return;
    const fileInfo = await getRes.json();
    await fetch(MOD_API + '/repos/' + MOD_STORAGE_REPO + '/contents/' + path, {
      method: 'DELETE',
      headers: {
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        message: 'Mod delete ' + path,
        sha: fileInfo.sha,
        branch: MOD_BRANCH
      })
    });
  } catch (_) {}
}

function renderBookModeratorPanel(container, book, onUpdated) {
  const token = getModToken();
  if (!token) return;

  const panel = document.createElement('div');
  panel.style.cssText = 'margin-top:18px;padding:14px;background:rgba(15,23,42,0.9);border:1px solid #3b82f6;border-radius:12px;';

  const head = document.createElement('div');
  head.style.cssText = 'font-weight:800;font-size:14px;color:#60a5fa;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;';
  head.innerHTML = '<span>🛡️ Быстрая модерация</span><span style="font-size:11px;color:#94a3b8;font-weight:600;">Видно только тебе</span>';
  panel.appendChild(head);

  // Выбор жанра
  const genreLabel = document.createElement('div');
  genreLabel.textContent = 'Основной жанр:';
  genreLabel.style.cssText = 'font-size:12px;color:#94a3b8;margin-bottom:4px;';

  const genreSelect = document.createElement('select');
  genreSelect.style.cssText = 'width:100%;padding:8px 10px;border-radius:8px;background:#1e293b;border:1px solid #334155;color:#f8fafc;font-size:13px;margin-bottom:10px;';
  const genresList = typeof GENRES_MAP !== 'undefined' ? Object.keys(GENRES_MAP) : [book.genre || 'Проза'];
  if (book.genre && !genresList.includes(book.genre)) genresList.unshift(book.genre);
  genresList.forEach(g => {
    const opt = document.createElement('option');
    opt.value = g;
    opt.textContent = g;
    if (g === book.genre) opt.selected = true;
    genreSelect.appendChild(opt);
  });

  // Рейтинг и размещение в одну строку
  const rowGrid = document.createElement('div');
  rowGrid.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;';

  const ageSelect = document.createElement('select');
  ageSelect.style.cssText = 'width:100%;padding:8px 10px;border-radius:8px;background:#1e293b;border:1px solid #334155;color:#f8fafc;font-size:13px;';
  [
    { v: '', t: 'Рейтинг: Нет' },
    { v: '12+', t: 'Рейтинг: 12+' },
    { v: '16+', t: 'Рейтинг: 16+' },
    { v: '18+', t: '🔞 Рейтинг: 18+' }
  ].forEach(item => {
    const opt = document.createElement('option');
    opt.value = item.v;
    opt.textContent = item.t;
    if ((book.ageRating || '') === item.v) opt.selected = true;
    ageSelect.appendChild(opt);
  });

  const placeSelect = document.createElement('select');
  placeSelect.style.cssText = 'width:100%;padding:8px 10px;border-radius:8px;background:#1e293b;border:1px solid #334155;color:#f8fafc;font-size:13px;';
  [
    { v: 'home', t: '🏠 На главной' },
    { v: 'filter', t: '⚙️ Только в фильтре' }
  ].forEach(item => {
    const opt = document.createElement('option');
    opt.value = item.v;
    opt.textContent = item.t;
    if ((book.placement || 'home') === item.v) opt.selected = true;
    placeSelect.appendChild(opt);
  });

  rowGrid.append(ageSelect, placeSelect);

  // Кнопки Сохранить и Удалить
  const btnRow = document.createElement('div');
  btnRow.style.cssText = 'display:grid;grid-template-columns:1fr auto;gap:8px;';

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.textContent = '💾 Сохранить';
  saveBtn.style.cssText = 'padding:9px 12px;border-radius:8px;border:none;background:#2563eb;color:#fff;font-weight:700;font-size:13px;cursor:pointer;';

  const delBtn = document.createElement('button');
  delBtn.type = 'button';
  delBtn.textContent = '🗑 Удалить';
  delBtn.style.cssText = 'padding:9px 12px;border-radius:8px;border:1px solid rgba(239,68,68,0.4);background:rgba(239,68,68,0.15);color:#f87171;font-weight:700;font-size:13px;cursor:pointer;';

  const statusLine = document.createElement('div');
  statusLine.style.cssText = 'font-size:12px;color:#94a3b8;margin-top:8px;display:none;';

  saveBtn.onclick = async () => {
    saveBtn.disabled = true;
    delBtn.disabled = true;
    statusLine.style.display = 'block';
    statusLine.style.color = '#60a5fa';
    statusLine.textContent = 'Сохраняем в GitHub...';

    try {
      const getRes = await fetch(MOD_API + '/repos/' + MOD_MAIN_REPO + '/contents/books.json?ref=' + MOD_BRANCH + '&t=' + Date.now(), {
        headers: { 'Authorization': 'Bearer ' + token }
      });
      if (!getRes.ok) throw new Error('Не удалось прочитать books.json');
      const file = await getRes.json();
      const parsed = JSON.parse(modB64Decode(file.content));
      const books = parsed.books || [];

      const target = books.find(b => String(b.id) === String(book.id));
      if (!target) throw new Error('Книга не найдена в базе');

      target.genre = genreSelect.value;
      target.ageRating = ageSelect.value;
      target.placement = placeSelect.value;

      const putRes = await fetch(MOD_API + '/repos/' + MOD_MAIN_REPO + '/contents/books.json', {
        method: 'PUT',
        headers: {
          'Authorization': 'Bearer ' + token,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: 'Mod update: ' + target.title,
          content: modB64Encode(JSON.stringify({ books }, null, 2)),
          sha: file.sha,
          branch: MOD_BRANCH
        })
      });
      if (!putRes.ok) throw new Error('Ошибка сохранения (' + putRes.status + ')');

      Object.assign(book, target);
      statusLine.style.color = '#4ade80';
      statusLine.textContent = '✅ Сохранено! Обновится на сайте через ~30 сек.';
      if (typeof onUpdated === 'function') onUpdated(book);
    } catch (err) {
      statusLine.style.color = '#f87171';
      statusLine.textContent = '❌ ' + err.message;
    } finally {
      saveBtn.disabled = false;
      delBtn.disabled = false;
    }
  };

  delBtn.onclick = async () => {
    if (!confirm(`Точно удалить книгу «${book.title}» навсегда?`)) return;
    saveBtn.disabled = true;
    delBtn.disabled = true;
    statusLine.style.display = 'block';
    statusLine.style.color = '#fbbf24';
    statusLine.textContent = 'Удаляем книгу и файлы...';

    try {
      const getRes = await fetch(MOD_API + '/repos/' + MOD_MAIN_REPO + '/contents/books.json?ref=' + MOD_BRANCH + '&t=' + Date.now(), {
        headers: { 'Authorization': 'Bearer ' + token }
      });
      if (!getRes.ok) throw new Error('Не удалось прочитать books.json');
      const file = await getRes.json();
      const parsed = JSON.parse(modB64Decode(file.content));
      const books = parsed.books || [];

      const target = books.find(b => String(b.id) === String(book.id));
      const filtered = books.filter(b => String(b.id) !== String(book.id));

      const putRes = await fetch(MOD_API + '/repos/' + MOD_MAIN_REPO + '/contents/books.json', {
        method: 'PUT',
        headers: {
          'Authorization': 'Bearer ' + token,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: 'Mod delete: ' + book.title,
          content: modB64Encode(JSON.stringify({ books: filtered }, null, 2)),
          sha: file.sha,
          branch: MOD_BRANCH
        })
      });
      if (!putRes.ok) throw new Error('Ошибка удаления (' + putRes.status + ')');

      if (target) {
        await Promise.all([
          modDeleteStorageFile(target.cover, token),
          modDeleteStorageFile(target.textUrl, token)
        ]);
      }

      statusLine.style.color = '#4ade80';
      statusLine.textContent = '✅ Книга удалена! Возвращаемся в каталог...';
      setTimeout(() => { window.location.href = 'index.html'; }, 900);
    } catch (err) {
      statusLine.style.color = '#f87171';
      statusLine.textContent = '❌ ' + err.message;
      saveBtn.disabled = false;
      delBtn.disabled = false;
    }
  };

  btnRow.append(saveBtn, delBtn);
  panel.append(genreLabel, genreSelect, rowGrid, btnRow, statusLine);
  container.appendChild(panel);
}
