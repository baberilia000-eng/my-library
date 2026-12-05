function openSidebar() {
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
    resetFilters();
  } else if (action === 'filters') {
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
      const oldText = btnEl.textContent;
      btnEl.textContent = '✅ Почта скопирована';
      setTimeout(() => { btnEl.textContent = oldText; }, 2000);
    });
  } else {
    prompt('Скопируй почту для связи:', email);
  }
}
