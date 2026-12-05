function askAgeConfirmation(onConfirm, onCancel) {
  if (sessionStorage.getItem('libhub_age_18_ok') === '1') {
    return onConfirm();
  }

  let modal = document.getElementById('ageGateModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'ageGateModal';
    modal.style.cssText = 'position:fixed;inset:0;z-index:10000;background:rgba(9,13,22,0.9);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:20px;';
    modal.innerHTML = `
      <div style="max-width:380px;width:100%;background:#1e293b;border:1px solid #334155;border-radius:18px;padding:24px;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,0.6);color:#f8fafc;">
        <div style="display:inline-block;background:#dc2626;color:#fff;font-weight:900;font-size:15px;padding:6px 14px;border-radius:999px;margin-bottom:14px;">🔞 18+</div>
        <h3 style="font-size:19px;font-weight:800;margin-bottom:10px;">Подтвердите возраст</h3>
        <p style="font-size:14px;line-height:1.55;color:#94a3b8;margin-bottom:20px;">
          Эта книга содержит материалы, предназначенные только для совершеннолетних читателей (18+). Вам уже исполнилось 18 лет?
        </p>
        <div style="display:flex;gap:10px;">
          <button type="button" id="ageGateCancel" style="flex:1;padding:12px;border-radius:12px;border:1px solid #475569;background:#0f172a;color:#cbd5e1;font-weight:700;font-size:14px;cursor:pointer;">Отмена</button>
          <button type="button" id="ageGateConfirm" style="flex:1;padding:12px;border-radius:12px;border:none;background:#dc2626;color:#fff;font-weight:800;font-size:14px;cursor:pointer;">Да, мне есть 18</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  }

  modal.style.display = 'flex';

  document.getElementById('ageGateCancel').onclick = () => {
    modal.style.display = 'none';
    if (typeof onCancel === 'function') onCancel();
  };

  document.getElementById('ageGateConfirm').onclick = () => {
    sessionStorage.setItem('libhub_age_18_ok', '1');
    modal.style.display = 'none';
    onConfirm();
  };
}

function bindAgeProtectedLink(linkEl, isAdult) {
  if (!isAdult) return;
  linkEl.addEventListener('click', (e) => {
    if (sessionStorage.getItem('libhub_age_18_ok') === '1') return;
    e.preventDefault();
    const targetUrl = linkEl.href;
    askAgeConfirmation(() => {
      window.location.href = targetUrl;
    });
  });
}
