function setupCarouselControls() {
  // Инициализация перенесена в wrapWithCarousel для каждой ленты жанра
}

function wrapWithCarousel(trackEl) {
  const wrap = document.createElement('div');
  wrap.className = 'carousel-wrap';
  wrap.appendChild(trackEl);

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'carousel-arrow prev';
  prevBtn.setAttribute('aria-label', 'Назад');
  prevBtn.textContent = '‹';
  prevBtn.onclick = () => { trackEl.scrollBy({ left: -440, behavior: 'smooth' }); };

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'carousel-arrow next';
  nextBtn.setAttribute('aria-label', 'Вперёд');
  nextBtn.textContent = '›';
  nextBtn.onclick = () => { trackEl.scrollBy({ left: 440, behavior: 'smooth' }); };

  wrap.append(prevBtn, nextBtn);

  // Крутим ленту колесом мыши только если зажат Shift
  // Обычное колесо мыши всегда листает страницу вверх-вниз!
  trackEl.addEventListener('wheel', (e) => {
    if (e.shiftKey && Math.abs(e.deltaY) > 0) {
      e.preventDefault();
      trackEl.scrollLeft += e.deltaY;
    }
  }, { passive: false });

  return wrap;
}
