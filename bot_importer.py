import os
import re
import json
import time
import urllib.request
import urllib.parse
import urllib.error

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
MAX_CHAPTERS_PER_BOOK = 150

BANNED_WORDS = [
    "кодекс", "закон", "устав", "правила", "приказ", "постановление",
    "конституция", "регламент", "инструкция", "положение", "договор",
    "(до)", "скан", "pdf", "djvu", "собрание сочинений"
]

BANNED_SUBPAGE_WORDS = [
    "(до)", "дореволюц", "скан", "примечан", "комментар", "черновик",
    "вариант", "указатель", "оглавление", "содержание", "предисловие"
]

SEARCH_QUERIES = [
    ("intitle:\"Глава первая\" роман", "Классика", ["Русская классика"]),
    ("intitle:\"Глава I\" роман", "Классика", ["Русская классика"]),
    ("intitle:\"Глава 1\" повесть", "Классика", ["Русская классика"]),
    ("intitle:\"Глава 1\" фантастика", "Фантастика", ["Научная фантастика"]),
    ("intitle:\"Часть первая\" роман", "Классика", ["Русская классика"])
]

def wiki_request(params):
    query = urllib.parse.urlencode(params)
    url = WIKI_API + "?" + query
    headers = {
        "User-Agent": "LIBHUB-ReaderBot/7.0 (https://github.com; baberilia000@gmail.com)"
    }
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=30) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code == 429:
                wait_sec = 20 * (attempt + 1)
                print("Сервер попросил паузу (429), жду " + str(wait_sec) + " сек...")
                time.sleep(wait_sec)
            else:
                raise
    return {}

def normalize_russian(text):
    text = text.replace("ѣ", "е").replace("Ѣ", "Е")
    text = text.replace("і", "и").replace("І", "И")
    text = text.replace("ѳ", "ф").replace("Ѳ", "Ф")
    text = text.replace("ѵ", "и").replace("Ѵ", "И")
    text = re.sub(r'([бвгджзклмнпрстфхцчшщБВГДЖЗКЛМНПРСТФХЦЧШЩ])ъ\b', r'\1', text)
    text = re.sub(r'([бвгджзклмнпрстфхцчшщБВГДЖЗКЛМНПРСТФХЦЧШЩ])Ъ\b', r'\1', text)
    return text

def clean_wiki_text(text):
    if "Страница:" in text or ".pdf/" in text or ".djvu/" in text:
        return ""
    lines = text.splitlines()
    clean_lines = []
    short_lines = 0
    for line in lines:
        s = line.strip()
        if not s:
            clean_lines.append("")
            continue
        if s.startswith("←") or s.startswith("→") or "Викитеке" in s or "Опубл.:" in s:
            continue
        if len(s) < 35:
            short_lines += 1
        clean_lines.append(s)
    non_empty = [l for l in clean_lines if l]
    if not non_empty:
        return ""
    if len(non_empty) > 5 and (short_lines / len(non_empty)) > 0.75 and len("\n".join(non_empty)) < 2500:
        return ""
    result = "\n".join(clean_lines)
    result = re.sub(r'\n{3,}', '\n\n', result).strip()
    return normalize_russian(result)

def natural_sort_key(s):
    return [int(text) if text.isdigit() else text.lower() for text in re.split(r'(\d+)', s)]
def get_multiple_pages_text(titles_list):
    results_map = {}
    for i in range(0, len(titles_list), 20):
        batch = titles_list[i:i + 20]
        data = wiki_request({
            "action": "query",
            "prop": "extracts",
            "explaintext": "1",
            "titles": "|".join(batch),
            "format": "json"
        })
        pages = data.get("query", {}).get("pages", {})
        for page_obj in pages.values():
            p_title = page_obj.get("title", "")
            p_text = clean_wiki_text(page_obj.get("extract", ""))
            if p_title and len(p_text) >= 800:
                results_map[p_title] = p_text
        time.sleep(1.5)
    return results_map

def get_subpages(base_title):
    data = wiki_request({
        "action": "query",
        "list": "allpages",
        "apprefix": base_title + "/",
        "aplimit": str(MAX_CHAPTERS_PER_BOOK),
        "format": "json"
    })
    valid_subs = []
    for p in data.get("query", {}).get("allpages", []):
        sub_title = p["title"]
        low_sub = sub_title.lower()
        if any(bad in low_sub for bad in BANNED_SUBPAGE_WORDS):
            continue
        valid_subs.append(sub_title)
    valid_subs.sort(key=natural_sort_key)
    return valid_subs

def parse_title_and_author(raw_title):
    match = re.match(r'^(.*?)\s*\(([^)]+)\)$', raw_title)
    if match:
        title = match.group(1).strip()
        author = match.group(2).strip()
        if "," in author:
            author = author.split(",", 1)[0].strip()
        if author.lower() not in ["роман", "повесть", "рассказ", "сборник", "пьеса", "поэма", "сказка"]:
            return title, author
        return title, "Классик литературы"
    return raw_title.strip(), "Классик литературы"

def normalize_title_key(title):
    clean = re.sub(r'\([^)]*\)', '', title).lower()
    return re.sub(r'[^а-яa-z0-9]', '', clean)

def is_banned_title(title):
    low = title.lower()
    return any(word in low for word in BANNED_WORDS)

def main():
    os.makedirs("storage_repo/texts", exist_ok=True)
    os.makedirs("storage_repo/covers", exist_ok=True)
    if os.path.exists(BOOKS_JSON_PATH):
        with open(BOOKS_JSON_PATH, "r", encoding="utf-8") as f:
            catalog = json.load(f)
    else:
        catalog = {"books": []}
    existing_keys = {normalize_title_key(b["title"]) for b in catalog["books"]}
    checked_bases = set()
    added = 0
    for query_str, genre, subgenres in SEARCH_QUERIES:
        if added >= MAX_BOOKS_PER_RUN:
            break
        print("Ищу книги: " + query_str)
        sroffset = 0
        while added < MAX_BOOKS_PER_RUN and sroffset < 250:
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
            time.sleep(1.5)
            for item in results:
                if added >= MAX_BOOKS_PER_RUN:
                    break
                found_title = item.get("title", "")
                if "/" not in found_title:
                    continue
                base_title = found_title.split("/", 1)[0].strip()
                if base_title in checked_bases or is_banned_title(base_title):
                    continue
                checked_bases.add(base_title)
                title, author_name = parse_title_and_author(base_title)
                title_key = normalize_title_key(title)
                if not title or not title_key or title_key in existing_keys or is_banned_title(title):
                    continue
                try:
                    subpages = get_subpages(base_title)
                    time.sleep(1.5)
                    if len(subpages) < 2:
                        continue
                    print("Скачиваю: " + title)
                    texts_map = get_multiple_pages_text(subpages)
                    chapters_data = []
                    for sub in subpages:
                        ch_text = texts_map.get(sub, "")
                        if len(ch_text) >= 800:
                            ch_name = sub.split("/", 1)[1].replace("/", " — ")
                            chapters_data.append({"title": ch_name[:60], "content": ch_text})
                    total_chars = sum(len(c["content"]) for c in chapters_data)
                    if total_chars < MIN_TOTAL_LENGTH or len(chapters_data) < 2:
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
                    existing_keys.add(title_key)
                    added += 1
                    print("Добавлена: " + title + " (глав: " + str(len(chapters_data)) + ")")
                    time.sleep(2.0)
                except Exception as e:
                    print("Пропуск: " + str(e))
            sroffset += 50
    with open(BOOKS_JSON_PATH, "w", encoding="utf-8") as f:
        json.dump(catalog, f, ensure_ascii=False, indent=2)
    print("Готово! Добавлено книг: " + str(added))

if __name__ == "__main__":
    main()
