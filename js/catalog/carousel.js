function setupCarouselControls() {
  const grid = document.getElementById('booksGrid');
  if (!grid || grid.parentElement.classList.contains('carousel-wrap')) return;

  const wrap = document.createElement('div');
  wrap.className = 'carousel-wrap';
  grid.parentNode.insertBefore(wrap, grid);
  wrap.appendChild(grid);

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.id = 'carouselPrevBtn';
  prevBtn.className = 'carousel-arrow prev hidden';
  prevBtn.setAttribute('aria-label', 'Назад');
  prevBtn.textContent = '‹';
  prevBtn.onclick = () => { grid.scrollBy({ left: -440, behavior: 'smooth' }); };

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.id = 'carouselNextBtn';
  nextBtn.className = 'carousel-arrow next hidden';
  nextBtn.setAttribute('aria-label', 'Вперёд');
  nextBtn.textContent = '›';
  nextBtn.onclick = () => { grid.scrollBy({ left: 440, behavior: 'smooth' }); };

  wrap.append(prevBtn, nextBtn);

  grid.addEventListener('wheel', (e) => {
    if (!grid.classList.contains('carousel-mode')) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.preventDefault();
      grid.scrollLeft += e.deltaY;
    }
  }, { passive: false });
}
