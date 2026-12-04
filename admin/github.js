const MAIN_REPO = 'baberilia000-eng/my-library';
const STORAGE_REPO = 'baberilia000-eng/libhub-storage';
const BRANCH = 'main';
const API = 'https://' + 'api.' + 'github.com';
const RAW_HOST = 'https://' + 'raw.' + 'githubusercontent.com';

function getToken() {
  return (localStorage.getItem('gh_token') || '').replace(/[^\x21-\x7E]/g, '').trim();
}

async function fetchBooksCatalog() {
  const token = getToken();
  if (!token) throw new Error('Токен пустой или содержит русские буквы');

  const res = await fetch(API + '/repos/' + MAIN_REPO + '/contents/books.json?ref=' + BRANCH + '&t=' + Date.now(), {
    method: 'GET',
    headers: {
      'Authorization': 'Bearer ' + token
    }
  });
  if (res.status === 404) {
    return { books: [], sha: '' };
  }
  if (!res.ok) {
    const errText = await res.text();
    throw new Error('Код ' + res.status + ': ' + errText);
  }
  const file = await res.json();
  const parsed = JSON.parse(b64Decode(file.content));
  return { books: parsed.books || [], sha: file.sha };
}

async function saveBooksCatalog(books, sha, msg) {
  const token = getToken();
  const payload = JSON.stringify({ books }, null, 2);
  const bodyObj = {
    message: msg,
    content: b64Encode(payload),
    branch: BRANCH
  };
  if (sha) {
    bodyObj.sha = sha;
  }

  const res = await fetch(API + '/repos/' + MAIN_REPO + '/contents/books.json', {
    method: 'PUT',
    headers: {
      'Authorization': 'Bearer ' + token,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(bodyObj)
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error('Ошибка сохранения books.json (' + res.status + '): ' + err);
  }
  const data = await res.json();
  return data.content.sha;
}

async function uploadToStorage(path, base64Content, msg) {
  const token = getToken();
  const res = await fetch(API + '/repos/' + STORAGE_REPO + '/contents/' + path, {
    method: 'PUT',
    headers: {
      'Authorization': 'Bearer ' + token,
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
    throw new Error('Ошибка загрузки ' + path + ' (' + res.status + '): ' + err);
  }
  return RAW_HOST + '/' + STORAGE_REPO + '/' + BRANCH + '/' + path;
}

async function deleteFromStorage(storageUrl) {
  if (!storageUrl) return;
  const token = getToken();
  const prefix = RAW_HOST + '/' + STORAGE_REPO + '/' + BRANCH + '/';
  let path = '';

  if (storageUrl.startsWith(prefix)) {
    path = storageUrl.slice(prefix.length);
  } else if (storageUrl.startsWith('/storage/')) {
    path = storageUrl.replace('/storage/', '');
  } else {
    return;
  }

  try {
    const getRes = await fetch(API + '/repos/' + STORAGE_REPO + '/contents/' + path + '?ref=' + BRANCH, {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (!getRes.ok) return;
    const fileInfo = await getRes.json();
    await fetch(API + '/repos/' + STORAGE_REPO + '/contents/' + path, {
      method: 'DELETE',
      headers: {
        'Authorization': 'Bearer ' + token,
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
