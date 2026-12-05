import os
import re
import json
import time
import urllib.request

# Настройки твоего GitHub и хранилища
GITHUB_USER = "baberilia000-eng"
STORAGE_REPO = "libhub-storage"
BRANCH = "main"
BOOKS_JSON_PATH = "books.json"

# Собираем базовый адрес строго через плюс по кускам
PROTO = "ht" + "tps" + "://"
RAW_HOST = "raw" + "." + "github" + "usercontent" + "." + "com"
RAW_BASE_URL = PROTO + RAW_HOST + "/" + GITHUB_USER + "/" + STORAGE_REPO + "/" + BRANCH

# Сколько полноценных книг заливать за один запуск робота
MAX_BOOKS_PER_RUN = 15

# Минимальная длина текста (отсеиваем короткие стихи и брошюры)
MIN_TEXT_LENGTH = 25000

# Перевод имён популярных авторов на русский
AUTHORS_RU = {
    "aleksandr sergeevich pushkin": "Александр Пушкин",
    "fyodor dostoyevsky": "Фёдор Достоевский",
    "leo tolstoy": "Лев Толстой",
    "anton pavlovich chekhov": "Антон Чехов",
    "nikolai vasilevich gogol": "Николай Гоголь",
    "ivan sergeevich turgenev": "Иван Тургенев",
    "mikhail yurevich lermontov": "Михаил Лермонтов",
    "alexander blok": "Александр Блок",
    "sergei yesenin": "Сергей Есенин",
    "maxim gorky": "Максим Горький",
    "ivan alekseyevich bunin": "Иван Бунин",
    "aleksandr kuprin": "Александр Куприн",
    "mikhail bulgakov": "Михаил Булгаков",
    "yevgeny zamyatin": "Евгений Замятин",
    "jules verne": "Жюль Верн",
    "h. g. wells": "Герберт Уэллс",
    "arthur conan doyle": "Артур Конан Дойл",
    "edgar allan poe": "Эдгар Аллан По",
    "jack london": "Джек Лондон",
    "mark twain": "Марк Твен"
}

def fetch_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": "LIBHUB-Bot/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))

def fetch_text(url):
    req = urllib.request.Request(url, headers={"User-Agent": "LIBHUB-Bot/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.read().decode("utf-8", errors="ignore")

def clean_gutenberg_text(text):
    # 1. Вырезаем главную техническую шапку и подвал
    start_match = re.search(r"\*\*\* START OF (THE|THIS) PROJECT GUTENBERG EBOOK.*?\*\*\*", text, re.IGNORECASE)
    if start_match:
        text = text[start_match.end():]
    end_match = re.search(r"\*\*\* END OF (THE|THIS) PROJECT GUTENBERG EBOOK.*?\*\*\*", text, re.IGNORECASE)
    if end_match:
        text = text[:end_match.start()]

    # 2. Убираем начальные английские абзацы волонтёров (Produced by...)
    paragraphs = re.split(r'\r?\n\s*\r?\n', text.strip())
    clean_paragraphs = []
    russian_started = False

    for p in paragraphs:
        if not russian_started:
            # Считаем русские буквы в абзаце
            ru_letters = len(re.findall(r'[а-яА-ЯёЁ]', p))
            if ru_letters >= 5:
                russian_started = True
                clean_paragraphs.append(p)
        else:
            clean_paragraphs.append(p)

    return "\n\n".join(clean_paragraphs).strip()

def format_author(authors_list):
    if not authors_list:
        return "Неизвестный автор"
    raw_name = authors_list[0].get("name", "").strip()
    if "," in raw_name:
        parts = [p.strip() for p in raw_name.split(",", 1)]
        raw_name = parts[1] + " " + parts[0]

    ru_name = AUTHORS_RU.get(raw_name.lower())
    if ru_name:
        return ru_name
    if raw_name.lower() == "various":
        return "Сборник авторов"
    return raw_name

def split_into_chapters(raw_text):
    parts = re.split(r'(?m)^((?:Глава|ГЛАВА|Часть|ЧАСТЬ|Письмо|ПИСЬМО)\s+[0-9IVXLCDM]+[^\n]*)$', raw_text)
    chapters = []

    if len(parts) > 1:
        for i in range(1, len(parts), 2):
            ch_title = parts[i].strip()[:60]
            ch_content = parts[i + 1].strip() if i + 1 < len(parts) else ""
            if len(ch_content) > 300:
                chapters.append({"title": ch_title, "content": ch_content})

    if not chapters:
        chunk_size = 15000
        for idx in range(0, len(raw_text), chunk_size):
            chunk = raw_text[idx:idx + chunk_size].strip()
            if chunk:
                chapters.append({
                    "title": "Глава " + str(len(chapters) + 1),
                    "content": chunk
                })
    return chapters

def map_genre(subjects):
    subj_str = " ".join(subjects).lower()
    if "science fiction" in subj_str:
        return "Фантастика", ["Научная фантастика"]
    if "fantasy" in subj_str:
        return "Фэнтези", ["Классическое фэнтези"]
    if "horror" in subj_str or "ghost" in subj_str:
        return "Ужасы", ["Мистика"]
    if "detective" in subj_str or "mystery" in subj_str:
        return "Детектив", ["Классический детектив"]
    return "Классика", ["Русская классика"]

def main():
    os.makedirs("storage_repo/texts", exist_ok=True)
    os.makedirs("storage_repo/covers", exist_ok=True)

    if os.path.exists(BOOKS_JSON_PATH):
        with open(BOOKS_JSON_PATH, "r", encoding="utf-8") as f:
            catalog = json.load(f)
    else:
        catalog = {"books": []}

    existing_titles = {b["title"].strip().lower() for b in catalog["books"]}
    added = 0

    api_host = "gutendex" + "." + "com"
    api_path = "/books/" + "?languages=ru"
    page_url = PROTO + api_host + api_path

    while page_url and added < MAX_BOOKS_PER_RUN:
        print("Проверяю каталог: " + page_url)
        data = fetch_json(page_url)
        page_url = data.get("next")

        for item in data.get("results", []):
            if added >= MAX_BOOKS_PER_RUN:
                break

            title = item.get("title", "").strip()
            if not title or title.lower() in existing_titles:
                continue

            formats = item.get("formats", {})
            txt_url = formats.get("text/plain; charset=utf-8") or formats.get("text/plain")
            if not txt_url or txt_url.endswith(".zip"):
                continue

            author_name = format_author(item.get("authors", []))

            try:
                print("Проверяю книгу: " + title)
                raw_text = fetch_text(txt_url)
                clean_text = clean_gutenberg_text(raw_text)

                if len(clean_text) < MIN_TEXT_LENGTH:
                    print("Пропущено (слишком короткий текст): " + title)
                    continue

                chapters_data = split_into_chapters(clean_text)
                if not chapters_data:
                    continue

                book_id = int(time.time() * 1000) + added
                text_filename = str(book_id) + ".txt"

                text_payload = {
                    "format": "libhub-chapters-v1",
                    "chapters": chapters_data
                }
                with open("storage_repo/texts/" + text_filename, "w", encoding="utf-8") as f:
                    json.dump(text_payload, f, ensure_ascii=False)

                genre, subgenres = map_genre(item.get("subjects", []))
                description = clean_text[:240].replace("\n", " ").replace("\r", " ").strip() + "..."

                book_entry = {
                    "id": book_id,
                    "title": title,
                    "author": author_name,
                    "genre": genre,
                    "subgenres": subgenres,
                    "cover": "",
                    "description": description,
                    "textUrl": RAW_BASE_URL + "/texts/" + text_filename,
                    "chapters": [ch["title"] for ch in chapters_data],
                    "placement": "filter"
                }

                catalog["books"].insert(0, book_entry)
                existing_titles.add(title.lower())
                added += 1
                print("Добавлено: " + title + " (" + str(len(chapters_data)) + " глав)")
                time.sleep(1)

            except Exception as e:
                print("Ошибка при обработке: " + str(e))

    with open(BOOKS_JSON_PATH, "w", encoding="utf-8") as f:
        json.dump(catalog, f, ensure_ascii=False, indent=2)

    print("Готово! Всего добавлено полноценных книг: " + str(added))

if __name__ == "__main__":
    main()
