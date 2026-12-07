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

function splitByChunksFallback(sourceText) {
  const CHUNK_SIZE = 15000;
  const paragraphs = sourceText.split(/\n\s*\n/);
  const res = [];
  let buf = [];
  let len = 0;

  for (const p of paragraphs) {
    const clean = p.trim();
    if (!clean) continue;
    if (len > 0 && len + clean.length > CHUNK_SIZE) {
      res.push({ title: `Часть ${res.length + 1}`, content: buf.join('\n\n'), collapsed: true });
      buf = [clean];
      len = clean.length;
    } else {
      buf.push(clean);
      len += clean.length;
    }
  }
  if (buf.length) {
    res.push({ title: `Часть ${res.length + 1}`, content: buf.join('\n\n'), collapsed: true });
  }
  return res;
}

function autoSplitTextSmart(sourceText) {
  const headingRe = /^(?:(?:глава|часть|пролог|эпилог|акт|книга|том|интерлюдия|предисловие|послесловие|chapter|part|prologue|epilogue)(?:[\s:.,—–-]|$).*|(?:[IVXLCDM]+|\d{1,3})\.\s+[А-ЯЁA-Z«"„].*|\*\s*\*\s*\*)$/i;

  const res = [];
  let title = 'Начало';
  let buf = [];

  sourceText.split(/\r?\n/).forEach(line => {
    const cleanLine = line.replace(/[\uFEFF\u200B-\u200D\u00A0]/g, ' ').trim();
    if (cleanLine && cleanLine.length <= 120 && headingRe.test(cleanLine)) {
      const bodyText = buf.join('\n').trim();
      if (bodyText) {
        res.push({ title, content: bodyText, collapsed: true });
      }
      title = /^\*\s*\*\s*\*$/.test(cleanLine) ? `Глава ${res.length + 1}` : cleanLine;
      buf = [];
    } else {
      buf.push(line);
    }
  });

  const tailText = buf.join('\n').trim();
  if (tailText) {
    res.push({ title, content: tailText, collapsed: true });
  }

  if (res.length > 1) return res;
  if (sourceText.length > 22000) {
    const chunks = splitByChunksFallback(sourceText);
    if (chunks.length > 1) return chunks;
  }
  return null;
}

function splitImportedIntoChapters(silent = false) {
  syncChapters();
  const sourceText = loadedFileText || chaptersList.map(c => c.content).join('\n\n');
  if (!sourceText || !sourceText.trim()) {
    if (!silent) alert('Сначала загрузи файл или вставь текст книги.');
    return;
  }

  const autoRes = autoSplitTextSmart(sourceText);
  if (autoRes && autoRes.length > 1) {
    autoRes[0].collapsed = false;
    chaptersList = autoRes;
    renderChaptersEditor();
    if (!silent) alert(`Готово! Разбито на частей: ${autoRes.length}`);
  } else if (!silent) {
    alert('Текст слишком короткий для разбивки.');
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
      coverBlob,
      suggestedGenre,
      suggestedSubgenres,
      suggestedAgeRating
    } = await parseBookFile(file);

    loadedFileText = text;

    if (!$('bTitle').value && suggestedTitle) $('bTitle').value = suggestedTitle;
    if (!$('bAuthor').value && suggestedAuthor) $('bAuthor').value = suggestedAuthor;
    if (!$('bDesc').value && suggestedDesc) $('bDesc').value = suggestedDesc;

    if (suggestedGenre && $('bGenre') && !$('bGenre').value && GENRES_MAP[suggestedGenre]) {
      $('bGenre').value = suggestedGenre;
      if (Array.isArray(suggestedSubgenres) && suggestedSubgenres.length) {
        selectedSubgenres = suggestedSubgenres.slice(0, 5);
      }
      if (typeof renderSubgenres === 'function') renderSubgenres();
    }

    if (suggestedAgeRating && typeof setAgeRating === 'function') {
      setAgeRating(suggestedAgeRating);
    }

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
      if (extractedChapters && extractedChapters.length > 1) {
        extractedChapters[0].collapsed = false;
        chaptersList = extractedChapters;
        renderChaptersEditor();
      } else {
        const smartChapters = autoSplitTextSmart(text);
        if (smartChapters && smartChapters.length > 1) {
          smartChapters[0].collapsed = false;
          chaptersList = smartChapters;
        } else {
          chaptersList[0].content = text;
        }
        renderChaptersEditor();
      }
    }

    const tagsBadge = suggestedGenre ? ` • ${suggestedGenre}${suggestedAgeRating ? ' (' + suggestedAgeRating + ')' : ''}` : '';
    const chBadge = chaptersList.length > 1 ? ` • ${chaptersList.length} гл.` : '';
    $('fileLoadedInfo').textContent = `📄 ${text.length.toLocaleString('ru-RU')} симв.${chBadge}${tagsBadge}`;
    $('fileLoadedBadge').classList.remove('hidden');
  } catch (e) {
    alert(e.message);
  }
}

function clearLoadedFile() {
  loadedFileText = '';
  $('bFile').value = '';
  $('fileLoadedBadge').classList.add('hidden');
}
