const MAIN_REPO = 'baberilia000-eng/my-library';
const STORAGE_REPO = 'baberilia000-eng/libhub-storage';
const BRANCH = 'main';
const API = '/gh-api';

function getToken() {
  return (localStorage.getItem('gh_token') || '').trim();
}

async function fetchBooksCatalog() {
  const res = await fetch(`${API}/repos/${MAIN_REPO}/contents/books.json?ref=${BRANCH}&t=${Date.now()}`, {
    headers: { 'Authorization': 'token ' + getToken(), 'Accept': 'application/vnd.github+json' }
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Код ${res.status}: ${errText}`);
  }
  const file = await res.json();
  const parsed = JSON.parse(b64Decode(file.content));
  return { books: parsed.books || [], sha: file.sha };
}

async function saveBooksCatalog(books, sha, msg) {
  const payload = JSON.stringify({ books }, null, 2);
  const res = await fetch(`${API}/repos/${MAIN_REPO}/contents/books.json`, {
    method: 'PUT',
    headers: { 'Authorization': 'token ' + getToken(), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: msg,
      content: b64Encode(payload),
      sha: sha,
      branch: BRANCH
    })
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Ошибка сохранения books.json (${res.status}): ${err}`);
  }
  const data = await res.json();
  return data.content.sha;
}

async function uploadToStorage(path, base64Content, msg) {
  const res = await fetch(`${API}/repos/${STORAGE_REPO}/contents/${path}`, {
    method: 'PUT',
    headers: { 'Authorization': 'token ' + getToken(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: msg, content: base64Content, branch: BRANCH })
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Ошибка загрузки ${path} (${res.status}): ${err}`);
  }
  return '/storage/' + path;
}

async function deleteFromStorage(storageUrl) {
  if (!storageUrl || !storageUrl.startsWith('/storage/')) return;
  const path = storageUrl.replace('/storage/', '');
  try {
    const getRes = await fetch(`${API}/repos/${STORAGE_REPO}/contents/${path}?ref=${BRANCH}`, {
      headers: { 'Authorization': 'token ' + getToken() }
    });
    if (!getRes.ok) return;
    const fileInfo = await getRes.json();
    await fetch(`${API}/repos/${STORAGE_REPO}/contents/${path}`, {
      method: 'DELETE',
      headers: { 'Authorization': 'token ' + getToken(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Delete ' + path, sha: fileInfo.sha, branch: BRANCH })
    });
  } catch (e) {}
}
