function b64Encode(str) {
  return btoa(unescape(encodeURIComponent(str)));
}

function b64Decode(str) {
  return decodeURIComponent(escape(atob(str.replace(/\n/g, ''))));
}

function decodeSmartText(buffer) {
  const utf8 = new TextDecoder('utf-8').decode(buffer);
  const head = utf8.slice(0, 350);

  const encMatch = head.match(/encoding=["']([^"']+)["']/i);
  if (encMatch) {
    const enc = encMatch[1].toLowerCase();
    if (enc !== 'utf-8' && enc !== 'utf8') {
      try {
        return new TextDecoder(enc).decode(buffer);
      } catch (_) {}
    }
  }

  if (utf8.includes('\uFFFD')) {
    const candidates = ['windows-1251', 'koi8-r', 'ibm866'];
    let bestText = utf8;
    let bestScore = -1;

    for (const enc of candidates) {
      try {
        const decoded = new TextDecoder(enc).decode(buffer);
        const ruLower = (decoded.slice(0, 5000).match(/[а-яё]/g) || []).length;
        if (ruLower > bestScore) {
          bestScore = ruLower;
          bestText = decoded;
        }
      } catch (_) {}
    }
    return bestText;
  }

  return utf8;
}

function fixCaesarShiftIfNeeded(text) {
  const sample = text.slice(0, 3000);
  const weirdFreq = (sample.match(/[ъщфцэ]/gi) || []).length;
  const normalFreq = (sample.match(/[оеаин]/gi) || []).length;

  if (weirdFreq > normalFreq * 0.45 && sample.length > 100) {
    const upper = 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ';
    const lower = 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя';
    const upper32 = 'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ';
    const lower32 = 'абвгдежзийклмнопрстуфхцчшщъыьэюя';

    const use32 = !/[ёЁ]/.test(sample);
    const uABC = use32 ? upper32 : upper;
    const lABC = use32 ? lower32 : lower;

    return text.replace(/[а-яёА-ЯЁ]/g, ch => {
      let idx = uABC.indexOf(ch);
      if (idx !== -1) return uABC[(idx - 1 + uABC.length) % uABC.length];
      idx = lABC.indexOf(ch);
      if (idx !== -1) return lABC[(idx - 1 + lABC.length) % lABC.length];
      return ch;
    });
  }
  return text;
}

function extractFb2Sections(bodyEl) {
  const chapters = [];
  const topSections = Array.from(bodyEl.children).filter(
    el => el.tagName.toLowerCase() === 'section'
  );

  const collectSection = (secEl, fallbackIdx) => {
    const nested = Array.from(secEl.children).filter(
      el => el.tagName.toLowerCase() === 'section'
    );

    const ownTitleEl = Array.from(secEl.children).find(
      el => el.tagName.toLowerCase() === 'title'
    );
    const ownTitle = ownTitleEl
      ? fixCaesarShiftIfNeeded(ownTitleEl.textContent.replace(/\s+/g, ' ').trim())
      : '';

    const ownParagraphs = [];
    for (const child of Array.from(secEl.children)) {
      const tag = child.tagName.toLowerCase();
      if (tag === 'section' || tag === 'title') continue;
      const clean = child.textContent.replace(/\s+/g, ' ').trim();
      if (clean) ownParagraphs.push(fixCaesarShiftIfNeeded(clean));
    }

    if (ownParagraphs.length) {
      chapters.push({
        title: ownTitle || `Глава ${chapters.length + 1}`,
        content: ownParagraphs.join('\n\n'),
        collapsed: true
      });
    } else if (ownTitle && nested.length) {
      // Если это раздел-обёртка (например «Часть 1»), передаём заголовок первой вложенной главе
      const firstNestedTitle = nested[0].querySelector('title');
      if (!firstNestedTitle) {
        const fakeTitle = document.createElement('title');
        fakeTitle.textContent = ownTitle;
        nested[0].prepend(fakeTitle);
      }
    }

    nested.forEach((sub, idx) => collectSection(sub, idx + 1));
  };

  if (topSections.length) {
    topSections.forEach((sec, idx) => collectSection(sec, idx + 1));
  } else {
    const allParas = Array.from(bodyEl.querySelectorAll('p, subtitle, cite, poem'))
      .map(el => fixCaesarShiftIfNeeded(el.textContent.replace(/\s+/g, ' ').trim()))
      .filter(Boolean);
    if (allParas.length) {
      chapters.push({
        title: 'Глава 1',
        content: allParas.join('\n\n'),
        collapsed: false
      });
    }
  }

  return chapters;
}

function extractFb2CoverBlob(doc) {
  try {
    const coverImg = doc.querySelector('coverpage image');
    if (!coverImg) return null;

    let href = '';
    for (const attr of Array.from(coverImg.attributes)) {
      if (attr.name.toLowerCase().endsWith('href')) {
        href = attr.value.replace(/^#/, '').trim();
        break;
      }
    }
    if (!href) return null;

    const binaries = Array.from(doc.querySelectorAll('binary'));
    const targetBin = binaries.find(b => (b.getAttribute('id') || '').trim() === href);
    if (!targetBin) return null;

    const mime = targetBin.getAttribute('content-type') || 'image/jpeg';
    const b64 = targetBin.textContent.replace(/\s+/g, '');
    if (!b64) return null;

    const byteChars = atob(b64);
    const byteNums = new Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) {
      byteNums[i] = byteChars.charCodeAt(i);
    }
    return new Blob([new Uint8Array(byteNums)], { type: mime });
  } catch (_) {
    return null;
  }
}

function parseBookFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const buffer = e.target.result;
      let text = decodeSmartText(buffer);

      const rawName = file.name.replace(/\.[^.]+$/, '');
      let suggestedTitle = rawName;
      let suggestedAuthor = '';
      let suggestedDesc = '';
      let extractedChapters = null;
      let coverBlob = null;

      if (rawName.includes(' - ')) {
        const parts = rawName.split(' - ');
        suggestedAuthor = parts[0].trim();
        suggestedTitle = parts.slice(1).join(' - ').trim();
      }

      if (file.name.toLowerCase().endsWith('.fb2')) {
        // Парсим через text/html — он не падает на неэкранированных & и битых тегах
        const doc = new DOMParser().parseFromString(text, 'text/html');

        const titleEl = doc.querySelector('title-info book-title');
        if (titleEl && titleEl.textContent.trim()) {
          suggestedTitle = fixCaesarShiftIfNeeded(titleEl.textContent.replace(/\s+/g, ' ').trim());
        }

        const first = doc.querySelector('title-info author first-name')?.textContent.trim() || '';
        const last = doc.querySelector('title-info author last-name')?.textContent.trim() || '';
        if (first || last) {
          suggestedAuthor = fixCaesarShiftIfNeeded(`${first} ${last}`.trim());
        }

        const annotEl = doc.querySelector('title-info annotation');
        if (annotEl && annotEl.textContent.trim()) {
          suggestedDesc = fixCaesarShiftIfNeeded(annotEl.textContent.replace(/\s+/g, ' ').trim());
        }

        coverBlob = extractFb2CoverBlob(doc);

        // Удаляем binary и description перед извлечением текста, чтобы base64 не попал в книгу
        doc.querySelectorAll('binary, description').forEach(el => el.remove());

        const bodyEl = doc.querySelector('body');
        if (bodyEl) {
          extractedChapters = extractFb2Sections(bodyEl);
          if (extractedChapters.length) {
            text = extractedChapters.map(c => `${c.title}\n\n${c.content}`).join('\n\n');
          } else {
            text = Array.from(bodyEl.querySelectorAll('p, title'))
              .map(el => fixCaesarShiftIfNeeded(el.textContent.trim()))
              .filter(Boolean)
              .join('\n\n');
          }
        } else {
          text = fixCaesarShiftIfNeeded(doc.body ? doc.body.textContent : text);
        }
      } else {
        text = fixCaesarShiftIfNeeded(text);
      }

      resolve({
        text: text.trim(),
        suggestedTitle,
        suggestedAuthor,
        suggestedDesc,
        extractedChapters,
        coverBlob
      });
    };
    reader.onerror = () => reject(new Error('Не удалось прочитать файл книги'));
    reader.readAsArrayBuffer(file);
  });
}

function compressCover(fileOrBlob, maxWidth = 450, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let w = img.width;
        let h = img.height;
        if (w > maxWidth) {
          h = Math.round((h * maxWidth) / w);
          w = maxWidth;
        }
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality).split(',')[1]);
      };
      img.onerror = () => reject(new Error('Ошибка обработки картинки'));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error('Не удалось открыть картинку'));
    reader.readAsDataURL(fileOrBlob);
  });
}
