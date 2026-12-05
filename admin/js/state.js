let selectedSubgenres = [];
let booksData = [];
let fileSha = '';
let loadedFileText = '';
let chaptersList = [{ title: 'Глава 1', content: '', collapsed: false }];
let publishPlacement = 'home';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const $ = id => document.getElementById(id);

function setPlacement(mode) {
  publishPlacement = mode;
  $('placeHomeBtn').classList.toggle('active', mode === 'home');
  $('placeFilterBtn').classList.toggle('active', mode === 'filter');
}

function initGenresSelect() {
  const s = $('bGenre');
  s.innerHTML = '<option value="">— Выбери основной жанр —</option>';
  Object.keys(GENRES_MAP).forEach(g => s.add(new Option(g, g)));
}

function renderSubgenres() {
  const genre = $('bGenre').value;
  selectedSubgenres = [];
  $('subgenresList').innerHTML = '';
  $('subgenresWrap').classList.toggle('hidden', !genre || !GENRES_MAP[genre]);
  if (!genre || !GENRES_MAP[genre]) return;

  GENRES_MAP[genre].forEach(sub => {
    const chip = document.createElement('div');
    chip.className = 'sub-chip';
    chip.textContent = sub;
    chip.onclick = () => {
      const i = selectedSubgenres.indexOf(sub);
      if (i !== -1) {
        selectedSubgenres.splice(i, 1);
        chip.classList.remove('active');
      } else if (selectedSubgenres.length < 3) {
        selectedSubgenres.push(sub);
        chip.classList.add('active');
      } else {
        alert('Максимум 3 поджанра!');
      }
    };
    $('subgenresList').appendChild(chip);
  });
}
