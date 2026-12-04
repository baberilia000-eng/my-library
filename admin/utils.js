function b64Encode(str) {
  return btoa(unescape(encodeURIComponent(str)));
}

function b64Decode(str) {
  return decodeURIComponent(escape(atob(str.replace(/\n/g, ''))));
}

function parseBookFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const buffer = e.target.result;
      let text = new TextDecoder('utf-8').decode(buffer);

      // Поддержка кодировки Windows-1251 для старых русских книг
      if (text.includes('\uFFFD') || /encoding=["']windows-1251["']/i.test(text.slice(0, 200))) {
        text = new TextDecoder('windows-1251').decode(buffer);
      }

      const rawName = file.name.replace(/\.[^.]+$/, '');
      let suggestedTitle = rawName;
      let suggestedAuthor = '';
      let suggestedDesc = '';

      // Если имя файла формата "Автор - Название", разбиваем автоматически
      if (rawName.includes(' - ')) {
        const parts = rawName.split(' - ');
        suggestedAuthor = parts[0].trim();
        suggestedTitle = parts.slice(1).join(' - ').trim();
      }

      if (file.name.toLowerCase().endsWith('.fb2')) {
        const doc = new DOMParser().parseFromString(text, 'text/xml');

        const titleEl = doc.querySelector('title-info > book-title');
        if (titleEl && titleEl.textContent.trim()) {
          suggestedTitle = titleEl.textContent.trim();
        }

        const first = doc.querySelector('title-info > author > first-name')?.textContent.trim() || '';
        const last = doc.querySelector('title-info > author > last-name')?.textContent.trim() || '';
        if (first || last) {
          suggestedAuthor = `${first} ${last}`.trim();
        }

        const annotEl = doc.querySelector('title-info > annotation');
        if (annotEl && annotEl.textContent.trim()) {
          suggestedDesc = annotEl.textContent.trim().replace(/\s+/g, ' ');
        }

        const body = doc.querySelector('body');
        text = body
          ? Array.from(body.querySelectorAll('p, title')).map(el => el.textContent.trim()).join('\n\n')
          : text.replace(/<[^>]+>/g, ' ');
      }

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
