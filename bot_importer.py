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

MAX_BOOKS_PER_RUN = 15
MIN_TOTAL_LENGTH = 15000

# Поисковые запросы, по которым в Викитеке находятся тысячи готовых книг с главами
SEARCH_QUERIES = [
    ("intitle:\"Глава 1\"", "Классика", ["Русская классика"]),
    ("intitle:\"Часть первая\"", "Классика", ["Русская классика"]),
    ("intitle:\"Глава I\"", "Классика", ["Русская классика"]),
    ("фантастика роман глава", "Фантастика", ["Научная фантастика"])
]

def wiki_request(params):
    query = urllib.parse.urlencode(params)
    url = WIKI_API + "?" + query
    req = urllib.request.Request(url, headers={"User-Agent": "LIBHUB-Bot/4.0"})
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

def main():
    os.makedirs("storage_repo/texts", exist_ok=True)
    os.makedirs("storage_repo/covers", exist_ok=True)

    if os.path.exists(BOOKS_JSON_PATH):
        with open(BOOKS_JSON_PATH, "r", encoding="utf-8") as f:
            catalog = json.load(f)
    else:
        catalog = {"books": []}

    existing_titles = {b["title"].strip().lower() for b in catalog["books"]}
    checked_bases = set()
    added = 0

    for query_str, genre, subgenres in SEARCH_QUERIES:
        if added >= MAX_BOOKS_PER_RUN:
            break

        print("Ищу книги по запросу: " + query_str)
        sroffset = 0

        while added < MAX_BOOKS_PER_RUN and sroffset < 200:
            data = wiki_request({
                "action": "query",
                "list": "search",
                "srsearch": query_str,
                "srlimit": "50",
                "sroffset": str(sroffset),
                "format": "json"
            })
            results = data.get("query", {}).get("search", [])
            if not results:
                break

            for item in results:
                if added >= MAX_BOOKS_PER_RUN:
                    break

                found_title = item.get("title", "")
                if "/" not in found_title:
                    continue

                # Берём корневое название книги до первого слэша
                base_title = found_title.split("/", 1)[0].strip()
                if base_title in checked_bases:
                    continue
                checked_bases.add(base_title)

                title, author_name = parse_title_and_author(base_title)
                if not title or title.lower() in existing_titles:
                    continue

                try:
                    subpages = get_subpages(base_title)
                    if len(subpages) < 2:
                        continue

                    print("Собираю книгу: " + title + " (найдено глав: " + str(len(subpages)) + ")")
                    chapters_data = []
                    for sub in subpages[:40]:
                        ch_text = get_page_text(sub)
                        if len(ch_text) > 300:
                            ch_name = sub.split("/", 1)[1].replace("/", " — ")
                            chapters_data.append({"title": ch_name[:60], "content": ch_text})
                        time.sleep(0.25)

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
                    print("Готово! Добавлена книга: " + title)

                except Exception as e:
                    print("Ошибка на книге '" + base_title + "': " + str(e))

            sroffset += 50

    with open(BOOKS_JSON_PATH, "w", encoding="utf-8") as f:
        json.dump(catalog, f, ensure_ascii=False, indent=2)

    print("Итог: добавлено книг в каталог: " + str(added))

if __name__ == "__main__":
    main()
