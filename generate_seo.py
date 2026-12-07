import json
import os
import re
import html
import urllib.request
from io import BytesIO
from datetime import datetime
from PIL import Image, ImageFilter, ImageEnhance

PROTO_S = "https" + "://"
PROTO_H = "http" + "://"

SITE_HOST = "libhub-books" + ".duckdns" + ".org"
SITE_DOMAIN = PROTO_S + SITE_HOST

INDEXNOW_KEY = "7f8e9d0c1b2a3f4e5d6c7b8a9f0e1d2c"
INDEXNOW_API = PROTO_S + "yandex" + ".com" + "/indexnow"

SCHEMA_BOOK = PROTO_S + "schema" + ".org" + "/Book"
SITEMAP_XMLNS = PROTO_H + "www.sitemaps" + ".org" + "/schemas/sitemap/0.9"
OUTPUT_DIR = "books"
OG_DIR = os.path.join(OUTPUT_DIR, "og")

def get_existing_urls():
    existing = {}
    if not os.path.exists("sitemap.xml"):
        return existing
    try:
        with open("sitemap.xml", "r", encoding="utf-8") as f:
            content = f.read()
        blocks = re.findall(r"<url>(.*?)</url>", content, re.DOTALL)
        for block in blocks:
            loc_match = re.search(r"<loc>(.*?)</loc>", block)
            mod_match = re.search(r"<lastmod>(.*?)</lastmod>", block)
            if loc_match:
                url = loc_match.group(1).strip()
                lastmod = mod_match.group(1).strip() if mod_match else ""
                existing[url] = lastmod
    except Exception as e:
        print(f"Не удалось прочитать старый sitemap.xml: {e}")
    return existing

def fetch_json(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode('utf-8'))

def clean_text(raw):
    if not raw:
        return ""
    text = html.unescape(raw)
    text = re.sub(r"http[s]?://\S+", "", text)
    return text.strip()

def make_og_image(book_id, cover_url):
    og_filename = f"{book_id}.jpg"
    og_path = os.path.join(OG_DIR, og_filename)
    og_url = SITE_DOMAIN + "/" + OUTPUT_DIR + "/og/" + og_filename

    if os.path.exists(og_path):
        return og_url
    if not cover_url or not cover_url.startswith("http"):
        return cover_url

    try:
        req = urllib.request.Request(cover_url, headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req, timeout=20) as resp:
            img = Image.open(BytesIO(resp.read())).convert("RGB")

        W, H = 1200, 630
        bg = img.resize((W, H), Image.Resampling.LANCZOS)
        bg = bg.filter(ImageFilter.GaussianBlur(radius=30))
        bg = ImageEnhance.Brightness(bg).enhance(0.45)

        target_h = 560
        ratio = target_h / img.height
        target_w = int(img.width * ratio)
        fg = img.resize((target_w, target_h), Image.Resampling.LANCZOS)

        x = (W - target_w) // 2
        y = (H - target_h) // 2
        bg.paste(fg, (x, y))

        bg.save(og_path, "JPEG", quality=88)
        print(f"Создана широкая OG-обложка: {og_path}")
        return og_url
    except Exception as e:
        print(f"Не удалось создать OG-обложку для {book_id}: {e}")
        return cover_url

def send_to_indexnow(urls):
    if not urls:
        print("Новых книг нет — отправка в IndexNow не требуется.")
        return
    payload = json.dumps({
        "host": SITE_HOST,
        "key": INDEXNOW_KEY,
        "keyLocation": SITE_DOMAIN + "/" + INDEXNOW_KEY + ".txt",
        "urlList": urls
    }).encode("utf-8")

    req = urllib.request.Request(
        INDEXNOW_API,
        data=payload,
        headers={"Content-Type": "application/json; charset=utf-8"}
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            print(f"Яндекс IndexNow принял новые ссылки! Статус: {resp.status} (отправлено: {len(urls)})")
    except Exception as e:
        print(f"Ошибка отправки в IndexNow: {e}")

def main():
    print("Читаем локальный books.json...")
    with open("books.json", "r", encoding="utf-8") as f:
        data = json.load(f)
    books = data.get("books", []) if isinstance(data, dict) else data

    os.makedirs(OUTPUT_DIR, exist_ok=True)
    os.makedirs(OG_DIR, exist_ok=True)
    today = datetime.now().strftime("%Y-%m-%d")
    old_urls = get_existing_urls()

    new_urls_to_notify = []
    sitemap_urls = [
        f"""  <url>
    <loc>{SITE_DOMAIN}/</loc>
    <lastmod>{today}</lastmod>
    <priority>1.0</priority>
  </url>"""
    ]

    for book in books:
        book_id = str(book.get("id", ""))
        page_filename = f"{book_id}.html"
        page_path = os.path.join(OUTPUT_DIR, page_filename)
        page_url = SITE_DOMAIN + "/" + OUTPUT_DIR + "/" + page_filename

        is_new_book = (page_url not in old_urls) or (not os.path.exists(page_path))
        book_lastmod = today if is_new_book else (old_urls.get(page_url) or today)

        if is_new_book:
            title = html.escape(book.get("title", "Без названия"))
            author = html.escape(book.get("author", "Неизвестный автор"))
            genre = html.escape(book.get("genre", "").strip())
            genre_lower = genre.lower()

            cleaned_desc = clean_text(book.get("description", ""))
            raw_desc = cleaned_desc.replace("\n", " ").strip()
            short_desc = html.escape(raw_desc[:160] + ("..." if len(raw_desc) > 160 else ""))
            full_desc = html.escape(cleaned_desc).replace("\n", "<br>")
            raw_cover = book.get("cover", "")
            cover = html.escape(raw_cover)
            og_image = html.escape(make_og_image(book_id, raw_cover))
            text_url = book.get("textUrl", "")

            if genre:
                page_title = f"{title} — {author} | Читать {genre_lower} онлайн на LIBHUB"
                meta_desc = f"Читать {genre_lower} «{title}» ({author}) онлайн бесплатно на LIBHUB. {short_desc}"
            else:
                page_title = f"{title} — {author} | Читать онлайн на LIBHUB"
                meta_desc = f"Читать книгу «{title}» автора {author} онлайн бесплатно на LIBHUB. {short_desc}"

            preview_text = ""
            if text_url and text_url.startswith("http"):
                try:
                    text_data = fetch_json(text_url)
                    chapters = text_data.get("chapters", [])
                    if chapters:
                        ch_title = html.escape(chapters[0].get("title", "Глава 1"))
                        ch_body = html.escape(chapters[0].get("content", "")[:4000]).replace("\n", "</p><p>")
                        preview_text = f"<h2>{ch_title}</h2><p>{ch_body}...</p>"
                except Exception as e:
                    print(f"Текст пропущен для {title}: {e}")

            page_html = f"""<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{page_title}</title>
  <meta name="description" content="{meta_desc}">
  <link rel="canonical" href="{page_url}">
  <meta property="og:url" content="{page_url}">
  <meta property="og:title" content="{page_title}">
  <meta property="og:description" content="{meta_desc}">
  <meta property="og:image" content="{og_image}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:type" content="book">
  <link rel="stylesheet" href="../css/base.css">
  <link rel="stylesheet" href="../css/reader.css">
</head>
<body style="background:#0f172a;color:#f8fafc;font-family:sans-serif;max-width:800px;margin:0 auto;padding:20px;line-height:1.6;">
  <nav style="margin-bottom:20px;">
    <a href="../index.html" style="color:#38bdf8;text-decoration:none;font-weight:bold;">← Вернуться в библиотеку LIBHUB</a>
  </nav>
  <article itemscope itemtype="{SCHEMA_BOOK}">
    <div style="display:flex;gap:20px;flex-wrap:wrap;margin-bottom:24px;">
      <img src="{cover}" alt="Обложка: {title}" itemprop="image" style="width:180px;border-radius:10px;object-fit:cover;">
      <div>
        <h1 itemprop="name" style="margin:0 0 8px 0;">{title}</h1>
        <p style="margin:4px 0;color:#94a3b8;">Автор: <strong itemprop="author">{author}</strong></p>
        <p style="margin:4px 0;color:#94a3b8;">Жанр: <span itemprop="genre">{genre}</span></p>
        <a href="../index.html?book={book_id}" style="display:inline-block;margin-top:14px;background:#2563eb;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold;">Читать полностью в читалке</a>
      </div>
    </div>
    <section>
      <h2>Аннотация</h2>
      <p itemprop="description">{full_desc}</p>
    </section>
    <hr style="border-color:#1e293b;margin:24px 0;">
    <section>
      {preview_text}
      <p><a href="../index.html?book={book_id}" style="color:#38bdf8;">Открыть все главы в полной версии читалки →</a></p>
    </section>
  </article>
</body>
</html>"""

            with open(page_path, "w", encoding="utf-8") as f:
                f.write(page_html)

            new_urls_to_notify.append(page_url)
            print(f"Создана новая страница: {page_path}")

        sitemap_urls.append(f"""  <url>
    <loc>{page_url}</loc>
    <lastmod>{book_lastmod}</lastmod>
    <priority>0.8</priority>
  </url>""")

    if new_urls_to_notify:
        new_urls_to_notify.insert(0, SITE_DOMAIN + "/")

    sitemap_content = f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="{SITEMAP_XMLNS}">\n' + "\n".join(sitemap_urls) + "\n</urlset>"
    with open("sitemap.xml", "w", encoding="utf-8") as f:
        f.write(sitemap_content)

    print(f"Готово! Файл sitemap.xml обновлен (всего книг: {len(books)}, новых: {len(new_urls_to_notify) - 1 if new_urls_to_notify else 0}).")
    send_to_indexnow(new_urls_to_notify)

if __name__ == "__main__":
    main()
