const MAIN_REPO = 'baberilia000-eng/my-library';
const STORAGE_REPO = 'baberilia000-eng/libhub-storage';
const BRANCH = 'main';
const API = 'https://github.com';

function getToken() {
  return (localStorage.getItem('gh_token') || '').trim();
}

async function fetchBooksCatalog() {
  const res = await fetch(`${API}/repos/${MAIN_REPO}/contents/books.json?ref=${BRANCH}&t=${Date.now()}`, {
    headers: {
      'Authorization': 'token ' + getToken(),
      'Accept': 'application/vnd.github+json'
    }
  });
  if (res.status === 404) {
    return { books: [], sha: '' };
  }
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
  const bodyObj = {
    message: msg,
    content: b64Encode(payload),
    branch: BRANCH
  };
  if (sha) {
    bodyObj.sha = sha;
  }

  const res = await fetch(`${API}/repos/${MAIN_REPO}/contents/books.json`, {
    method: 'PUT',
    headers: {
      'Authorization': 'token ' + getToken(),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(bodyObj)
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
    headers: {
      'Authorization': 'token ' + getToken(),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      message: msg,
      content: base64Content,
      branch: BRANCH
    })
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Ошибка загрузки ${path} (${res.status}): ${err}`);
  }
  return `https://githubusercontent.com{STORAGE_REPO}/${BRANCH}/${path}`;
}

async function deleteFromStorage(storageUrl) {
  if (!storageUrl) return;
  const prefix = `https://githubusercontent.com{STORAGE_REPO}/${BRANCH}/`;
  let path = '';

  if (storageUrl.startsWith(prefix)) {
    path = storageUrl.slice(prefix.length);
  } else if (storageUrl.startsWith('/storage/')) {
    path = storageUrl.replace('/storage/', '');
  } else {
    return;
  }

  try {
    const getRes = await fetch(`${API}/repos/${STORAGE_REPO}/contents/${path}?ref=${BRANCH}`, {
      headers: { 'Authorization': 'token ' + getToken() }
    });
    if (!getRes.ok) return;
    const fileInfo = await getRes.json();
    await fetch(`${API}/repos/${STORAGE_REPO}/contents/${path}`, {
      method: 'DELETE',
      headers: {
        'Authorization': 'token ' + getToken(),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        message: 'Delete ' + path,
        sha: fileInfo.sha,
        branch: BRANCH
      })
    });
  } catch (e) {}
}
