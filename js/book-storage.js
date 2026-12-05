function getSavedBookProgress(id) {
  try {
    return JSON.parse(localStorage.getItem('libhub_progress_' + id) || 'null');
  } catch (e) {
    return null;
  }
}

function getLibraryList() {
  try {
    return JSON.parse(localStorage.getItem('libhub_my_library') || '[]').map(String);
  } catch (e) {
    return [];
  }
}

function isBookInLibrary(id) {
  return getLibraryList().includes(String(id));
}

function toggleBookInLibrary(id) {
  const strId = String(id);
  let list = getLibraryList();
  if (list.includes(strId)) {
    list = list.filter(x => x !== strId);
  } else {
    list.unshift(strId);
  }
  localStorage.setItem('libhub_my_library', JSON.stringify(list));
  return list.includes(strId);
}
