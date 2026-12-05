import os
import re
import json
import time
import urllib.request
import urllib.parse

GITHUB_USER = "baberilia000-eng"
STORAGE_REPO = "libhub-storage"
BRANCH = "main"
BOOKS_JSON_PATH = "books.json"

PROTO = "https" + chr(58) + "//"
RAW_HOST = "raw" + "." + "github" + "usercontent" + "." + "com"
RAW_BASE_URL = PROTO + RAW_HOST + "/" + GITHUB_USER + "/" + STORAGE_REPO + "/" + BRANCH

WIKI_HOST = "ru" + "." + "wikisource" + "." + "org"
WIKI_API = PROTO + WIKI_HOST + "/w/api.php"

MAX_BOOKS_PER_RUN = 10
MIN_TOTAL_LENGTH = 15000

CATEGORIES = [
    ("Категория:Романы на русском языке", "Классика", ["Русская классика"]),
    ("Категория:Повести на русском языке", "Классика", ["Русская классика"]),
    ("Категория:Фантастика на русском языке", "Фантастика", ["Научная фантастика"]),
    ("Категория:Рассказы на русском языке", "Классика", ["Русская классика"])
]

def wiki_request(params):
    query = urllib.parse.urlencode(params)
    url = WIKI_API + "?" + query
    req = urllib.request.Request(url, headers={"User-Agent": "LIBHUB-Bot/3.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))

def clean_wiki_text(text):
    lines = text.splitlines()
    clean_lines = []
    for line in lines:
        s = line.strip()
        if not s:
            clean_lines.append("")
            continue
        if s.startswith("←") or s.startswith("→") or "Викитеке" in s or "Опубл.:" in s:
            continue
        clean_lines.append(s)
    result = "\n".join(clean_lines)
    return re.sub(r'\n{3,}', '\n\n', result).strip()

def get_page_text(page_title):
    data = wiki_request({
        "action": "query",
        "prop": "extracts",
        "explaintext": "1",
        "titles": page_title,
        "format": "json"
    })
    pages = data.get("query", {}).get("pages", {})
    if not pages:
        return ""
    page_obj = next(iter(pages.values()))
    return clean_wiki_text(page_obj.get("extract", ""))

def get_subpages(base_title):
    data = wiki_request({
        "action": "query",
        "list": "allpages",
        "apprefix": base_title + "/",
        "aplimit": "50",
        "format": "json"
    })
    return [p["title"] for p in data.get("query", {}).get("allpages", [])]

def parse_title_and_author(raw_title):
    match = re.match(r'^(.*?)\s*\(([^)]+)\)$', raw_title)
    if match:
        title = match.group(1).strip()
        author = match.group(2).strip()
        if author.lower() not in ["роман", "повесть", "рассказ", "сборник", "пьеса", "поэма"]:
            return title, author
        return title, "Классик литературы"
    return raw_title.strip(), "Классик литературы"

def split_single_text(raw_text):
    chunk_size = 15000
    chapters = []
    for idx in range(0, len(raw_text), chunk_size):
        chunk = raw_text[idx:idx + chunk_size].strip()
        if chunk:
            chapters.append({
                "title": "Глава " + str(len(chapters) + 1),
                "content": chunk
            })
    return chapters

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

    for cat_name, genre, subgenres in CATEGORIES:
        if added >= MAX_BOOKS_PER_RUN:
            break

        print("Проверяю категорию: " + cat_name)
        cmcontinue = None

        while added < MAX_BOOKS_PER_RUN:
            params = {
                "action": "query",
                "list": "categorymembers",
                "cmtitle": cat_name,
                "cmtype": "page",
                "cmlimit": "50",
                "format": "json"
            }
            if cmcontinue:
                params["cmcontinue"] = cmcontinue

            data = wiki_request(params)
            members = data.get("query", {}).get("categorymembers", [])
            if not members:
                break

            for page in members:
                if added >= MAX_BOOKS_PER_RUN:
                    break

                raw_page_title = page.get("title", "")
                if "/" in raw_page_title or ":" in raw_page_title:
                    continue

                title, author_name = parse_title_and_author(raw_page_title)
                if not title or title.lower() in existing_titles:
                    continue

                try:
                    chapters_data = []
                    subpages = get_subpages(raw_page_title)

                    if subpages:
                        print("Найдены главы для: " + title + " (" + str(len(subpages)) + " шт.)")
                        for sub in subpages[:30]:
                            ch_text = get_page_text(sub)
                            if len(ch_text) > 300:
                                ch_name = sub.split("/", 1)[1].replace("/", " — ")
                                chapters_data.append({"title": ch_name[:60], "content": ch_text})
                            time.sleep(0.3)
                    else:
                        full_text = get_page_text(raw_page_title)
                        if len(full_text) >= MIN_TOTAL_LENGTH:
                            chapters_data = split_single_text(full_text)

                    total_chars = sum(len(c["content"]) for c in chapters_data)
                    if total_chars < MIN_TOTAL_LENGTH or not chapters_data:
                        continue

                    book_id = int(time.time() * 1000) + added
                    text_filename = str(book_id) + ".txt"

                    text_payload = {
                        "format": "libhub-chapters-v1",
                        "chapters": chapters_data
                    }
                    with open("storage_repo/texts/" + text_filename, "w", encoding="utf-8") as f:
                        json.dump(text_payload, f, ensure_ascii=False)

                    first_text = chapters_data[0]["content"]
                    description = first_text[:240].replace("\n", " ").replace("\r", " ").strip() + "..."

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
                    print("Успешно добавлена книга: " + title + " (глав: " + str(len(chapters_data)) + ")")
                    time.sleep(0.5)

                except Exception as e:
                    print("Пропуск '" + raw_page_title + "': " + str(e))

            cmcontinue = data.get("continue", {}).get("cmcontinue")
            if not cmcontinue:
                break

    with open(BOOKS_JSON_PATH, "w", encoding="utf-8") as f:
        json.dump(catalog, f, ensure_ascii=False, indent=2)

    print("Готово! Добавлено книг: " + str(added))

if __name__ == "__main__":
    main()
