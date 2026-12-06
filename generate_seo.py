import json
import os
import html
import urllib.request
from datetime import datetime

PROTO_S = "https" + "://"
PROTO_H = "http" + "://"

SITE_HOST = "libhub-books" + ".duckdns" + ".org"
SITE_DOMAIN = PROTO_S + SITE_HOST

INDEXNOW_KEY = "7f8e9d0c1b2a3f4e5d6c7b8a9f0e1d2c"
INDEXNOW_API = PROTO_S + "yandex" + ".com" + "/indexnow"

SCHEMA_BOOK = PROTO_S + "schema" + ".org" + "/Book"
SITEMAP_XMLNS = PROTO_H + "www.sitemaps" + ".org" + "/schemas/sitemap/0.9"
OUTPUT_DIR = "books"

def fetch_json(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode('utf-8'))

def send_to_indexnow(urls):
    if not urls:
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
            print(f"Яндекс IndexNow принял ссылки! Статус: {resp.status} (отправлено: {len(urls)})")
    except Exception as e:
        print(f"Ошибка отправки в IndexNow: {e}")

def main():
    print("Читаем локальный books.json...")
    with open("books.json", "r", encoding="utf-8") as f:
        data = json.load(f)
    books = data.get("books", []) if isinstance(data, dict) else data

    os.makedirs(OUTPUT_DIR, exist_ok=True)
    today = datetime.now().strftime("%Y-%m-%d")

    raw_urls = [SITE_DOMAIN + "/"]
    sitemap_urls = [
        f"""  <url>
    <loc>{SITE_DOMAIN}/</loc>
    <lastmod>{today}</lastmod>
    <priority>1.0</priority>
  </url>"""
    ]

    for book in books:
        book_id = str(book.get("id", ""))
        title = html.escape(book.get("title", "Без названия"))
        author = html.escape(book.get("author", "Неизвестный автор"))
        genre = html.escape(book.get("genre", ""))
        raw_desc = book.get("description", "").replace("\n", " ").strip()
        short_desc = html.escape(raw_desc[:160] + ("..." if len(raw_desc) > 160 else ""))
        full_desc = html.escape(book.get("description", "")).replace("\n", "<br>")
        cover = html.escape(book.get("cover", ""))
        text_url = book.get("textUrl", "")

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

        page_filename = f"{book_id}.html"
        page_path = os.path.join(OUTPUT_DIR, page_filename)
        page_url = f"{SITE_DOMAIN}/{OUTPUT_DIR}/{page_filename}"

        page_html = f"""<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{title} — {author} | Читать онлайн на LIBHUB</title>
  <meta name="description" content="Читать книгу «{title}» автора {author} онлайн бесплатно. {short_desc}">
  <link rel="canonical" href="{page_url}">
  <meta property="og:title" content="{title} — {author}">
  <meta property="og:description" content="{short_desc}">
  <meta property="og:image" content="{cover}">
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

        raw_urls.append(page_url)
        sitemap_urls.append(f"""  <url>
    <loc>{page_url}</loc>
    <lastmod>{today}</lastmod>
    <priority>0.8</priority>
  </url>""")
        print(f"Создана страница: {page_path}")

    sitemap_content = f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="{SITEMAP_XMLNS}">\n' + "\n".join(sitemap_urls) + "\n</urlset>"
    with open("sitemap.xml", "w", encoding="utf-8") as f:
        f.write(sitemap_content)

    print("Готово! Файл sitemap.xml обновлен.")
    send_to_indexnow(raw_urls)

if __name__ == "__main__":
    main()
