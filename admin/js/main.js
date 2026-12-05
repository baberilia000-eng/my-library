function saveToken() {
  const val = $('tokenInput').value.trim();
  if (!val) return alert('Вставь токен!');
  localStorage.setItem('gh_token', val);
  init();
}

function logout() {
  localStorage.removeItem('gh_token');
  location.reload();
}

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

init();
