import os
import re
import io
import json
import time
import base64
import zipfile
import urllib.request
import urllib.parse
import xml.etree.ElementTree as ET

GITHUB_USER = "baberilia000-eng"
STORAGE_REPO = "libhub-storage"
BRANCH = "main"
BOOKS_JSON_PATH = "books.json"

PROTO = "https" + chr(58) + "//"
RAW_HOST = "raw" + "." + "github" + "usercontent" + "." + "com"
RAW_BASE_URL = PROTO + RAW_HOST + "/" + GITHUB_USER + "/" + STORAGE_REPO + "/" + BRANCH

# Ссылки на открытые OPDS-каталоги (можешь добавить сюда любой свой OPDS-адрес)
OPDS_FEEDS = [
    PROTO + "ru" + "." + "anarchistlibraries" + "." + "net/opds/titles",
    PROTO + "m" + "." + "gutenberg" + "." + "org/ebooks.opds/?query=l.ru"
]

MAX_BOOKS_PER_RUN = 10

def fetch_bytes(url):
    req = urllib.request.Request(url, headers={
        "User-Agent": "LIBHUB-OPDS-Bot/1.0 (FB2 Reader)"
    })
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.read()

def strip_ns(tag):
    return tag.split("}", 1)[-1] if "}" in tag else tag

def get_text_recursive(elem):
    return "".join(elem.itertext()).strip()

def parse_fb2_bytes(raw_bytes):
    # Если книга в архиве .fb2.zip — распаковываем в памяти
    if raw_bytes[:2] == b"PK":
        with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
            fb2_names = [n for n in zf.namelist() if n.lower().endswith(".fb2")]
            if not fb2_names:
                return None
            raw_bytes = zf.read(fb2_names[0])

    root = ET.fromstring(raw_bytes)
    title = ""
    author = ""
    annotation = ""
    genre_raw = ""
    cover_id = ""
    binaries = {}
    chapters = []

    for elem in root.iter():
        tag = strip_ns(elem.tag)
        if tag == "book-title" and not title:
            title = get_text_recursive(elem)
        elif tag == "author" and not author:
            first_n = ""
            last_n = ""
            for child in elem:
                ctag = strip_ns(child.tag)
                if ctag == "first-name":
                    first_n = get_text_recursive(child)
                elif ctag == "last-name":
                    last_n = get_text_recursive(child)
            author = (first_n + " " + last_n).strip()
        elif tag == "annotation" and not annotation:
            annotation = get_text_recursive(elem)
        elif tag == "genre" and not genre_raw:
            genre_raw = get_text_recursive(elem)
        elif tag == "coverpage" and not cover_id:
            for img in elem.iter():
                if strip_ns(img.tag) == "image":
                    for k, v in img.attrib.items():
                        if k.endswith("href"):
                            cover_id = v.lstrip("#")
        elif tag == "binary":
            bin_id = elem.attrib.get("id", "")
            if bin_id and elem.text:
                binaries[bin_id] = elem.text.strip()

    # Извлекаем обложку в байтах, если она есть внутри fb2
    cover_bytes = None
    if cover_id and cover_id in binaries:
        try:
            cover_bytes = base64.b64decode(binaries[cover_id])
        except Exception:
            cover_bytes = None
    # Извлекаем главы из <body> -> <section>
    for body in root.iter():
        if strip_ns(body.tag) == "body":
            for sec in body:
                if strip_ns(sec.tag) == "section":
                    ch_title = ""
                    paragraphs = []
                    for child in sec:
                        ctag = strip_ns(child.tag)
                        if ctag == "title" and not ch_title:
                            ch_title = " ".join(get_text_recursive(child).split())
                        else:
                            p_txt = get_text_recursive(child)
                            if p_txt:
                                paragraphs.append(p_txt)
                    content = "\n\n".join(paragraphs).strip()
                    if len(content) > 150:
                        if not ch_title:
                            ch_title = "Глава " + str(len(chapters) + 1)
                        chapters.append({
                            "title": ch_title[:60],
                            "content": content
                        })
            if chapters:
                break

    if not title or not chapters:
        return None

    return {
        "title": title.strip(),
        "author": author if author else "Неизвестный автор",
        "annotation": annotation.strip(),
        "genre_raw": genre_raw.lower(),
        "cover_bytes": cover_bytes,
        "chapters": chapters
    }

def map_fb2_genre(genre_raw):
    if "sf" in genre_raw or "sci" in genre_raw:
        return "Фантастика", ["Научная фантастика"]
    if "fantasy" in genre_raw or "mag" in genre_raw:
        return "Фэнтези", ["Классическое фэнтези"]
    if "horror" in genre_raw or "thriller" in genre_raw:
        return "Ужасы", ["Мистика"]
    if "det" in genre_raw or "crime" in genre_raw:
        return "Детектив", ["Классический детектив"]
    return "Классика", ["Русская классика"]

def parse_opds_entries(feed_url):
    xml_bytes = fetch_bytes(feed_url)
    root = ET.fromstring(xml_bytes)
    entries = []
    next_url = None

    for link in root.findall("{http://w3.org}link"):
        if link.attrib.get("rel") == "next":
            next_url = urllib.parse.urljoin(feed_url, link.attrib.get("href", ""))

    for entry in root.findall("{http://w3.org}entry"):
        fb2_link = None
        for link in entry.findall("{http://w3.org}link"):
            ltype = link.attrib.get("type", "").lower()
            href = link.attrib.get("href", "")
            if "fb2" in ltype or href.lower().endswith(".fb2") or href.lower().endswith(".fb2.zip"):
                fb2_link = urllib.parse.urljoin(feed_url, href)
                break
        if fb2_link:
            entries.append(fb2_link)

    return entries, next_url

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

    for start_feed in OPDS_FEEDS:
        if added >= MAX_BOOKS_PER_RUN:
            break
        current_feed = start_feed
        pages_checked = 0

        while current_feed and added < MAX_BOOKS_PER_RUN and pages_checked < 5:
            print("Читаю OPDS-каталог: " + current_feed)
            try:
                fb2_urls, current_feed = parse_opds_entries(current_feed)
                pages_checked += 1
            except Exception as e:
                print("Ошибка OPDS-ленты: " + str(e))
                break

            for fb2_url in fb2_urls:
                if added >= MAX_BOOKS_PER_RUN:
                    break
                try:
                    raw_file = fetch_bytes(fb2_url)
                    parsed = parse_fb2_bytes(raw_file)
                    if not parsed:
                        continue

                    title = parsed["title"]
                    if title.lower() in existing_titles:
                        continue

                    book_id = int(time.time() * 1000) + added
                    text_filename = str(book_id) + ".txt"

                    # Сохраняем главы в формате libhub-chapters-v1
                    text_payload = {
                        "format": "libhub-chapters-v1",
                        "chapters": parsed["chapters"]
                    }
                    with open("storage_repo/texts/" + text_filename, "w", encoding="utf-8") as f:
                        json.dump(text_payload, f, ensure_ascii=False)

                    # Сохраняем обложку из FB2, если она вшита в файл
                    cover_url = ""
                    if parsed["cover_bytes"]:
                        cover_filename = str(book_id) + ".jpg"
                        with open("storage_repo/covers/" + cover_filename, "wb") as cf:
                            cf.write(parsed["cover_bytes"])
                        cover_url = RAW_BASE_URL + "/covers/" + cover_filename

                    genre, subgenres = map_fb2_genre(parsed["genre_raw"])
                    desc = parsed["annotation"] if parsed["annotation"] else parsed["chapters"][0]["content"][:240]
                    desc = " ".join(desc.split())[:260] + "..."

                    book_entry = {
                        "id": book_id,
                        "title": title,
                        "author": parsed["author"],
                        "genre": genre,
                        "subgenres": subgenres,
                        "cover": cover_url,
                        "description": desc,
                        "textUrl": RAW_BASE_URL + "/texts/" + text_filename,
                        "chapters": [ch["title"] for ch in parsed["chapters"]],
                        "placement": "filter"
                    }

                    catalog["books"].insert(0, book_entry)
                    existing_titles.add(title.lower())
                    added += 1
                    print("Добавлена FB2-книга: " + title + " (" + parsed["author"] + ", глав: " + str(len(parsed["chapters"])) + ")")
                    time.sleep(1.0)

                except Exception as e:
                    print("Пропуск файла: " + str(e))

    with open(BOOKS_JSON_PATH, "w", encoding="utf-8") as f:
        json.dump(catalog, f, ensure_ascii=False, indent=2)

    print("Готово! Всего добавлено книг из OPDS: " + str(added))

if __name__ == "__main__":
    main()
