function getMyLibraryIds() {
  try {
    return JSON.parse(localStorage.getItem('libhub_my_library') || '[]').map(String);
  } catch {
    return [];
  }
}

function hasAdminToken() {
  return Boolean((localStorage.getItem('gh_token') || '').trim());
}

function ensureAdminNavButton() {
  const nav = document.querySelector('.sidebar-nav');
  if (!nav) return;

  let adminBtn = document.getElementById('navAdminBtn');
  if (!hasAdminToken()) {
    if (adminBtn) adminBtn.remove();
    return;
  }

  if (!adminBtn) {
    adminBtn = document.createElement('button');
    adminBtn.type = 'button';
    adminBtn.id = 'navAdminBtn';
    adminBtn.className = 'nav-item';
    adminBtn.innerHTML = `
      <svg class="nav-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
      </svg>
      <span>Админка</span>
    `;
    adminBtn.onclick = () => {
      window.location.href = 'admin/index.html';
    };
    nav.appendChild(adminBtn);
  }
}

function setupSecretAdminTap() {
  const sidebarLogo = document.querySelector('#sidebar .logo');
  if (!sidebarLogo || sidebarLogo.dataset.adminTapBound) return;
  sidebarLogo.dataset.adminTapBound = '1';

  let tapCount = 0;
  let tapTimer = null;

  sidebarLogo.addEventListener('click', () => {
    tapCount++;
    clearTimeout(tapTimer);
    if (tapCount >= 5) {
      tapCount = 0;
      window.location.href = 'admin/index.html';
      return;
    }
    tapTimer = setTimeout(() => { tapCount = 0; }, 1500);
  });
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
  ensureAdminNavButton();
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

document.addEventListener('DOMContentLoaded', () => {
  updateLibraryNavBadge();
  ensureAdminNavButton();
  setupSecretAdminTap();
});
