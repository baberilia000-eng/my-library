function b64Encode(str) {
  return btoa(unescape(encodeURIComponent(str)));
}

function b64Decode(str) {
  return decodeURIComponent(escape(atob(str.replace(/\n/g, ''))));
}

function decodeSmartText(buffer) {
  const utf8 = new TextDecoder('utf-8').decode(buffer);
  const head = utf8.slice(0, 300);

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

      if (rawName.includes(' - ')) {
        const parts = rawName.split(' - ');
        suggestedAuthor = parts[0].trim();
        suggestedTitle = parts.slice(1).join(' - ').trim();
      }

      if (file.name.toLowerCase().endsWith('.fb2')) {
        const doc = new DOMParser().parseFromString(text, 'text/xml');

        const titleEl = doc.querySelector('title-info > book-title');
        if (titleEl && titleEl.textContent.trim()) {
          suggestedTitle = fixCaesarShiftIfNeeded(titleEl.textContent.trim());
        }

        const first = doc.querySelector('title-info > author > first-name')?.textContent.trim() || '';
        const last = doc.querySelector('title-info > author > last-name')?.textContent.trim() || '';
        if (first || last) {
          suggestedAuthor = fixCaesarShiftIfNeeded(`${first} ${last}`.trim());
        }

        const annotEl = doc.querySelector('title-info > annotation');
        if (annotEl && annotEl.textContent.trim()) {
          suggestedDesc = fixCaesarShiftIfNeeded(annotEl.textContent.trim().replace(/\s+/g, ' '));
        }

        const body = doc.querySelector('body');
        text = body
          ? Array.from(body.querySelectorAll('p, title')).map(el => el.textContent.trim()).join('\n\n')
          : text.replace(/<[^>]+>/g, ' ');
      }

      text = fixCaesarShiftIfNeeded(text);

      resolve({
        text: text.trim(),
        suggestedTitle,
        suggestedAuthor,
        suggestedDesc
      });
    };
    reader.onerror = () => reject(new Error('Не удалось прочитать файл книги'));
    reader.readAsArrayBuffer(file);
  });
}

function compressCover(file, maxWidth = 450, quality = 0.78) {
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
    reader.readAsDataURL(file);
  });
}
