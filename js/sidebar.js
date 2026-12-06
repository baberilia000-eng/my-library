function getMyLibraryIds() {
  try {
    return JSON.parse(localStorage.getItem('libhub_my_library') || '[]').map(String);
  } catch {
    return [];
  }
}

function updateLibraryNavBadge() {
  const btn = document.getElementById('navFavBtn');
  if (!btn) return;
  const count = getMyLibraryIds().length;
  const label = btn.querySelector('span');
  if (label) {
    label.textContent = count > 0 ? `Моя библиотека (${count})` : 'Моя библиотека';
  }
}

function openSidebar() {
  updateLibraryNavBadge();
  document.getElementById('sidebar').classList.add('open');
  document.getElementById('sidebarBackdrop').classList.add('open');
}

function closeSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebarBackdrop').classList.remove('open');
}

function selectNav(btn, action) {
  document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
  if (btn) btn.classList.add('active');
  closeSidebar();

  if (action === 'all') {
    if (typeof filterState !== 'undefined') filterState.onlyLibrary = false;
    resetFilters();
  } else if (action === 'library' || action === 'favorites') {
    if (typeof filterState !== 'undefined') {
      filterState.onlyLibrary = true;
      renderBooks();
    }
  } else if (action === 'filters') {
    if (typeof filterState !== 'undefined') filterState.onlyLibrary = false;
    openFilterModal();
  } else if (action === 'search') {
    const input = document.getElementById('searchInput');
    input.focus();
    input.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function copySupportEmail(email, btnEl) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(email).then(() => {
      const label = btnEl.querySelector('span');
      if (label) {
        const oldText = label.textContent;
        label.textContent = 'Почта скопирована';
        setTimeout(() => { label.textContent = oldText; }, 2000);
      }
    });
  } else {
    prompt('Скопируй почту для связи:', email);
  }
}

document.addEventListener('DOMContentLoaded', updateLibraryNavBadge);
