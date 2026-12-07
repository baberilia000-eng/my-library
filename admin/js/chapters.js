let currentCoverPreviewUrl = '';

function showCoverPreview(fileOrBlob, sourceLabel) {
  const wrap = $('coverPreviewWrap');
  const img = $('coverPreviewImg');
  const info = $('coverPreviewInfo');
  if (!wrap || !img) return;

  if (currentCoverPreviewUrl) {
    URL.revokeObjectURL(currentCoverPreviewUrl);
    currentCoverPreviewUrl = '';
  }

  if (!fileOrBlob) {
    img.src = '';
    wrap.classList.add('hidden');
    return;
  }

  currentCoverPreviewUrl = URL.createObjectURL(fileOrBlob);
  img.src = currentCoverPreviewUrl;
  const kb = Math.max(1, Math.round(fileOrBlob.size / 1024));
  if (info) info.textContent = `${sourceLabel || 'Обложка'} (~${kb} КБ)`;
  wrap.classList.remove('hidden');
}

function previewCoverInput(input) {
  const file = input.files && input.files[0];
  if (!file) {
    showCoverPreview(null);
    return;
  }
  showCoverPreview(file, file.name);
}

function clearCoverPreview() {
  if ($('bCover')) $('bCover').value = '';
  showCoverPreview(null);
}

function syncChapters() {
  document.querySelectorAll('.ch-card').forEach((card, i) => {
    if (!chaptersList[i]) return;
    chaptersList[i].title = card.querySelector('.ch-title-input').value;
    const area = card.querySelector('.ch-content-input');
    if (area) chaptersList[i].content = area.value;
  });
}

function renderChaptersEditor() {
  const box = $('chaptersEditor');
  box.innerHTML = '';
  chaptersList.forEach((ch, i) => {
    const card = document.createElement('div');
    card.className = 'ch-card';
    card.innerHTML = `
      <div class="ch-head">
        <span class="ch-num">#${i + 1} (${(ch.content || '').length} симв.)</span>
        <div class="ch-actions">
          ${i > 0 ? `<button type="button" class="ch-mini-btn" onclick="moveCh(${i},-1)">↑</button>` : ''}
          ${i < chaptersList.length - 1 ? `<button type="button" class="ch-mini-btn" onclick="moveCh(${i},1)">↓</button>` : ''}
          <button type="button" class="ch-mini-btn" onclick="toggleCh(${i})">${ch.collapsed ? 'Развернуть' : 'Свернуть'}</button>
          ${chaptersList.length > 1 ? `<button type="button" class="ch-mini-btn del" onclick="delCh(${i})">✕</button>` : ''}
        </div>
      </div>
      <input type="text" class="ch-title-input" placeholder="Название главы ${i + 1}">
      ${ch.collapsed ? '' : '<textarea class="ch-content-input" style="min-height:140px;" placeholder="Текст главы..."></textarea>'}
    `;
    card.querySelector('.ch-title-input').value = ch.title;
    const area = card.querySelector('.ch-content-input');
    if (area) {
      area.value = ch.content;
      area.oninput = () => {
        card.querySelector('.ch-num').textContent = `#${i + 1} (${area.value.length} симв.)`;
      };
    }
    box.appendChild(card);
  });
}

function addChapterBlock() {
  syncChapters();
  chaptersList.forEach(c => c.collapsed = true);
  chaptersList.push({ title: `Глава ${chaptersList.length + 1}`, content: '', collapsed: false });
  renderChaptersEditor();
}

const toggleCh = i => {
  syncChapters();
  chaptersList[i].collapsed = !chaptersList[i].collapsed;
  renderChaptersEditor();
};

const delCh = i => {
  syncChapters();
  chaptersList.splice(i, 1);
  renderChaptersEditor();
};

const moveCh = (i, d) => {
  syncChapters();
  [chaptersList[i], chaptersList[i + d]] = [chaptersList[i + d], chaptersList[i]];
  renderChaptersEditor();
};

function splitImportedIntoChapters() {
  if (!loadedFileText) return;
  const re = /^(?:(?:глава|часть|пролог|эпилог|акт|книга|том|chapter|part)(?:[\s:.—–-]|$).*|[IVXLCDM]+(?:\.\s+.*|\.)?|\*\s*\*\s*\*)$/i;
  const res = [];
  let title = 'Начало', buf = [];

  loadedFileText.split(/\r?\n/).forEach(line => {
    const t = line.replace(/\u00A0/g, ' ').trim();
    if (t && t.length <= 100 && re.test(t)) {
      if (buf.join('\n').trim()) res.push({ title, content: buf.join('\n').trim(), collapsed: true });
      title = /^\*\s*\*\s*\*$/.test(t) ? `Глава ${res.length + 1}` : t;
      buf = [];
    } else {
      buf.push(line);
    }
  });
  if (buf.join('\n').trim()) res.push({ title, content: buf.join('\n').trim(), collapsed: true });

  if (res.length > 1) {
    res[0].collapsed = false;
    chaptersList = res;
    renderChaptersEditor();
    alert(`Разбито на глав: ${res.length}`);
  } else {
    alert('Заголовки глав не найдены.');
  }
}

async function handleBookFile(input) {
  const file = input.files[0];
  if (!file) return;
  try {
    const {
      text,
      suggestedTitle,
      suggestedAuthor,
      suggestedDesc,
      extractedChapters,
      coverBlob
    } = await parseBookFile(file);

    loadedFileText = text;
    const chNote = extractedChapters && extractedChapters.length > 1
      ? ` • ${extractedChapters.length} глав`
      : '';
    const covNote = coverBlob ? ' • обложка найдена' : '';
    $('fileLoadedInfo').textContent = `📄 ${text.length.toLocaleString('ru-RU')} симв.${chNote}${covNote}`;
    $('fileLoadedBadge').classList.remove('hidden');

    if (!$('bTitle').value && suggestedTitle) $('bTitle').value = suggestedTitle;
    if (!$('bAuthor').value && suggestedAuthor) $('bAuthor').value = suggestedAuthor;
    if (!$('bDesc').value && suggestedDesc) $('bDesc').value = suggestedDesc;

    if (coverBlob && $('bCover') && !$('bCover').files.length) {
      try {
        const dt = new DataTransfer();
        dt.items.add(new File([coverBlob], 'fb2_cover.jpg', { type: coverBlob.type || 'image/jpeg' }));
        $('bCover').files = dt.files;
        showCoverPreview(coverBlob, 'Обложка из FB2');
      } catch (_) {}
    }

    syncChapters();
    const isEditorEmpty = chaptersList.length === 1 && !chaptersList[0].content.trim();
    if (isEditorEmpty) {
      if (extractedChapters && extractedChapters.length) {
        extractedChapters[0].collapsed = false;
        chaptersList = extractedChapters;
      } else {
        chaptersList[0].content = text;
      }
      renderChaptersEditor();
    }
  } catch (e) {
    alert(e.message);
  }
}

function clearLoadedFile() {
  loadedFileText = '';
  $('bFile').value = '';
  $('fileLoadedBadge').classList.add('hidden');
}
