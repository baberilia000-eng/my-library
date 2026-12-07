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

function cleanBookNoise(text) {
  if (!text) return '';
  const junkLineRe = /^(?:скачано\s+с|книга\s+скачана|читать\s+продолжение|полная\s+версия\s+книги|электронная\s+библиотека|спасибо,\s+что\s+скачали|источник:|https?:\/\/|www\.|flibusta|author\.today|litnet|litres|rulit|royallib|fb2\s+создан|конвертировано\s+в)/i;

  const lines = text.split(/\r?\n/).filter(line => {
    const t = line.replace(/[\uFEFF\u200B-\u200D\u00A0]/g, ' ').trim();
    if (!t) return true;
    if (t.length < 160 && junkLineRe.test(t)) return false;
    return true;
  });

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function detectGenresAndRating(rawTags, title, desc, fullText) {
  const tagsStr = (rawTags || []).join(' ').toLowerCase();
  const metaSample = `${title} ${desc} ${fullText.slice(0, 6000)}`.toLowerCase();

  let detectedGenre = '';
  const detectedSubs = [];

  const fb2TagRules = [
    { re: /horror|thriller_mystic|gothic|vampire|zombie/, genre: 'Ужасы и мистика', sub: 'Хоррор' },
    { re: /sf_cyberpunk/, genre: 'Фантастика', sub: 'Киберпанк' },
    { re: /sf_postapocalyptic|postapoc/, genre: 'Фантастика', sub: 'Постапокалипсис' },
    { re: /sf_space/, genre: 'Фантастика', sub: 'Космическая фантастика' },
    { re: /sf_social|dystopia/, genre: 'Фантастика', sub: 'Антиутопия' },
    { re: /sf_action/, genre: 'Фантастика', sub: 'Боевая фантастика' },
    { re: /sf_history/, genre: 'Фантастика', sub: 'Альтернативная история' },
    { re: /^sf|science_fiction/, genre: 'Фантастика', sub: 'Научная фантастика' },
    { re: /litrpg|realrpg/, genre: 'Фэнтези', sub: 'ЛитРПГ / РеалРПГ' },
    { re: /popadanc|isekai/, genre: 'Фэнтези', sub: 'Попаданцы' },
    { re: /dark_fantasy/, genre: 'Фэнтези', sub: 'Тёмное фэнтези' },
    { re: /urban_fantasy/, genre: 'Фэнтези', sub: 'Городское фэнтези' },
    { re: /fantasy/, genre: 'Фэнтези', sub: 'Боевое фэнтези' },
    { re: /det_|detective|crime|noir/, genre: 'Детектив и триллер', sub: 'Классический детектив' },
    { re: /thriller/, genre: 'Детектив и триллер', sub: 'Остросюжетный триллер' },
    { re: /love_sf|love_fantasy/, genre: 'Романтика', sub: 'Фэнтези-романтика' },
    { re: /love_history/, genre: 'Романтика', sub: 'Исторический любовный роман' },
    { re: /love|romance/, genre: 'Романтика', sub: 'Современный любовный роман' },
    { re: /adv_|adventure|stalker/, genre: 'Приключения и боевик', sub: 'Выживание в дикой природе' },
    { re: /hist_|history/, genre: 'Историческая литература', sub: 'Исторический роман' },
    { re: /poetry|poem/, genre: 'Поэзия и стихи', sub: 'Лирика' },
    { re: /humor|satire/, genre: 'Юмор и сатира', sub: 'Юмористическая проза' },
    { re: /fanfic/, genre: 'Фанфики и АУ', sub: 'По книгам и фильмам' },
    { re: /ranobe|wuxia|xianxia/, genre: 'Ранобэ и Азия', sub: 'Исекай (перерождение)' },
    { re: /classic/, genre: 'Классическая литература', sub: 'Русская классика' },
    { re: /comp_|sci_|psy_|nonf/, genre: 'Нон-фикшн и знания', sub: 'Психология' }
  ];

  for (const rule of fb2TagRules) {
    if (rule.re.test(tagsStr)) {
      if (!detectedGenre) detectedGenre = rule.genre;
      if (rule.sub && !detectedSubs.includes(rule.sub)) detectedSubs.push(rule.sub);
    }
  }

  if (!detectedGenre) {
    const keywordRules = [
      { re: /\b(?:сталкер|аномали|артефакт|мутант|зона отчуждения)\b/, genre: 'Приключения и боевик', sub: 'Сталкеры и аномалии' },
      { re: /\b(?:литрпг|система|прокачк|уровень|статы|характеристик|инвентарь)\b/, genre: 'Фэнтези', sub: 'ЛитРПГ / РеалРПГ' },
      { re: /\b(?:попадан|переродил|другой мир|исекай)\b/, genre: 'Фэнтези', sub: 'Попаданцы' },
      { re: /\b(?:маг|магия|эльф|дракон|заклинан|некромант|демон)\b/, genre: 'Фэнтези', sub: 'Тёмное фэнтези' },
      { re: /\b(?:космос|звездолет|звездолёт|планет|галактик|киборг|андроид|нейросеть)\b/, genre: 'Фантастика', sub: 'Научная фантастика' },
      { re: /\b(?:постапокалипсис|бункер|выживш|радиац|зомби|вирус)\b/, genre: 'Фантастика', sub: 'Постапокалипсис' },
      { re: /\b(?:ужас|кошмар|призрак|кладбищ|проклят|маньяк|труп|кровь)\b/, genre: 'Ужасы и мистика', sub: 'Хоррор' },
      { re: /\b(?:детектив|убийств|следователь|улик|преступлен|расследован)\b/, genre: 'Детектив и триллер', sub: 'Классический детектив' },
      { re: /\b(?:поцелу|влюбил|страст|любовн|сердце билось)\b/, genre: 'Романтика', sub: 'Современный любовный роман' },
      { re: /\b(?:фанфик|кроссовер|ау\b|au\b)\b/, genre: 'Фанфики и АУ', sub: 'По книгам и фильмам' }
    ];

    for (const rule of keywordRules) {
      if (rule.re.test(metaSample)) {
        detectedGenre = rule.genre;
        if (rule.sub && !detectedSubs.includes(rule.sub)) detectedSubs.push(rule.sub);
        break;
      }
    }
  }

  const len = fullText.length;
  let formTag = '';
  if (len > 0 && len < 42000) formTag = 'Рассказ';
  else if (len >= 42000 && len < 165000) formTag = 'Повесть';
  else if (len >= 165000) formTag = 'Роман';

  if (!detectedGenre) {
    detectedGenre = formTag || 'Современная проза';
  }
  if (formTag && detectedGenre !== formTag && !detectedSubs.includes(formTag)) {
    detectedSubs.unshift(formTag);
  }

  const adultTagRe = /erotica|sex|adult|18\+|slash|femslash|bdsm/;
  const adultWordRe = /\b(?:бляд|блять|хуй|хуя|пизд|ебат|ебал|ёбан|секс|оргазм|минет|траха|член|вагин|эротик)\b/gi;
  const adultMatches = (fullText.slice(0, 25000).match(adultWordRe) || []).length;
  const isAdult = adultTagRe.test(tagsStr) || adultMatches >= 4;

  return {
    suggestedGenre: detectedGenre,
    suggestedSubgenres: detectedSubs.slice(0, 5),
    suggestedAgeRating: isAdult ? '18+' : ''
  };
}
function extractFb2Sections(bodyEl) {
  const chapters = [];
  const topSections = Array.from(bodyEl.children).filter(
    el => el.tagName.toLowerCase() === 'section'
  );

  const collectSection = (secEl) => {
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
      const cleanedBody = cleanBookNoise(ownParagraphs.join('\n\n'));
      if (cleanedBody) {
        chapters.push({
          title: ownTitle || `Глава ${chapters.length + 1}`,
          content: cleanedBody,
          collapsed: true
        });
      }
    } else if (ownTitle && nested.length) {
      const firstNestedTitle = nested[0].querySelector('title');
      if (!firstNestedTitle) {
        const fakeTitle = document.createElement('title');
        fakeTitle.textContent = ownTitle;
        nested[0].prepend(fakeTitle);
      }
    }

    nested.forEach(sub => collectSection(sub));
  };

  if (topSections.length) {
    topSections.forEach(sec => collectSection(sec));
  } else {
    const allParas = Array.from(bodyEl.querySelectorAll('p, subtitle, cite, poem'))
      .map(el => fixCaesarShiftIfNeeded(el.textContent.replace(/\s+/g, ' ').trim()))
      .filter(Boolean);
    if (allParas.length) {
      const cleanedBody = cleanBookNoise(allParas.join('\n\n'));
      if (cleanedBody) {
        chapters.push({
          title: 'Глава 1',
          content: cleanedBody,
          collapsed: false
        });
      }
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
      let rawFb2Genres = [];

      if (rawName.includes(' - ')) {
        const parts = rawName.split(' - ');
        suggestedAuthor = parts[0].trim();
        suggestedTitle = parts.slice(1).join(' - ').trim();
      }

      if (file.name.toLowerCase().endsWith('.fb2')) {
        const doc = new DOMParser().parseFromString(text, 'text/html');

        rawFb2Genres = Array.from(doc.querySelectorAll('title-info genre'))
          .map(el => el.textContent.trim())
          .filter(Boolean);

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
          suggestedDesc = cleanBookNoise(
            fixCaesarShiftIfNeeded(annotEl.textContent.replace(/\s+/g, ' ').trim())
          );
        }

        coverBlob = extractFb2CoverBlob(doc);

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

      text = cleanBookNoise(text);
      const { suggestedGenre, suggestedSubgenres, suggestedAgeRating } = detectGenresAndRating(
        rawFb2Genres,
        suggestedTitle,
        suggestedDesc,
        text
      );

      resolve({
        text,
        suggestedTitle,
        suggestedAuthor,
        suggestedDesc,
        extractedChapters,
        coverBlob,
        suggestedGenre,
        suggestedSubgenres,
        suggestedAgeRating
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
