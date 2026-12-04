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

      // Если UTF-8 дал битые символы или в FB2 явно указан windows-1251 — перечитываем в CP1251
      if (text.includes('\uFFFD') || /encoding=["']windows-1251["']/i.test(text.slice(0, 200))) {
        text = new TextDecoder('windows-1251').decode(buffer);
      }

      if (file.name.toLowerCase().endsWith('.fb2')) {
        const doc = new DOMParser().parseFromString(text, 'text/xml');
        const body = doc.querySelector('body');
        text = body
          ? Array.from(body.querySelectorAll('p, title')).map(el => el.textContent.trim()).join('\n\n')
          : text.replace(/<[^>]+>/g, ' ');
      }

      resolve({
        text: text.trim(),
        suggestedTitle: file.name.replace(/\.[^.]+$/, '')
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
