import os
import json
import html
import re
import time
import random
import urllib.request
import urllib.parse

VK_TOKEN = (os.environ.get("VK_TOKEN") or "").strip()
VK_GROUP_ID = (os.environ.get("VK_GROUP_ID") or "").strip()
SITE_URL = "https://" + "libhub-books" + "." + "duckdns" + "." + "org"
VK_API_URL = "https://" + "api" + "." + "vk" + "." + "com" + "/method/"
BOOKS_FILE = "books.json"
STATE_FILE = "vk_posted.json"
GROUP_MENTION = "@club244053645 (LIBHUB)"

def vk_api(method, params):
    params["access_token"] = VK_TOKEN
    params["v"] = "5.199"
    data = urllib.parse.urlencode(params).encode("utf-8")
    req = urllib.request.Request(VK_API_URL + method, data=data)
    with urllib.request.urlopen(req, timeout=30) as resp:
        res = json.loads(resp.read().decode("utf-8"))
        if "error" in res:
            raise RuntimeError(f"Ошибка VK API ({method}): {res['error']}")
        return res["response"]

def clean_description(raw_desc):
    if not raw_desc:
        return ""
    text = html.unescape(raw_desc)
    text = re.sub(r"http[s]?://\S+", "", text)
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    clean = "\n".join(lines)
    if len(clean) > 650:
        clean = clean[:647].rsplit(" ", 1)[0] + "..."
    return clean

def build_post_text(book):
    title = book.get("title", "Без названия")
    author = book.get("author", "Неизвестный автор")
    genre = book.get("genre", "")
    subgenres = book.get("subgenres", [])
    book_id = book.get("id")

    genres_list = [g for g in [genre] + subgenres if g]
    genres_str = ", ".join(genres_list)
    desc = clean_description(book.get("description", ""))
    book_link = f"{SITE_URL}/books/{book_id}.html"

    tags = ["#LIBHUB", "#книги", "#чтопочитать", "#читатьонлайн"]
    if genre:
        clean_genre_tag = re.sub(r"[^а-яА-ЯёЁa-zA-Z0-9]", "", genre)
        if clean_genre_tag:
            tags.append(f"#{clean_genre_tag}")
    tags_str = " ".join(tags)

    g_line = f"🏷 Жанр: {genres_str}\n" if genres_str else ""
    d_block = f"\n{desc}\n" if desc else ""
    footer = f"\n📚 Больше книг в {GROUP_MENTION}\n{tags_str}"

    templates = [
        # 1
        f"🔥 НОВИНКА НА LIBHUB\n\n📖 «{title}» — {author}\n{g_line}{d_block}\n👉 Читать бесплатно:\n{book_link}{footer}",
        # 2
        f"✨ Что почитать сегодня? В {GROUP_MENTION} пополнение!\n\n📕 «{title}»\n✍️ Автор: {author}\n{g_line}{d_block}\n🔗 Открыть книгу на сайте:\n{book_link}{footer}",
        # 3
        f"🌙 Новая история уже ждёт своего читателя...\n\n📚 «{title}» | {author}\n{g_line}{d_block}\n📖 Перейти к чтению:\n{book_link}{footer}",
        # 4
        f"⚡ Свежий релиз в библиотеке {GROUP_MENTION}!\n\n«{title}» ({author})\n{g_line}{d_block}\n📲 Читать онлайн без регистрации:\n{book_link}{footer}",
        # 5
        f"💎 Добавили в каталог отличную книгу!\n\n📘 Название: «{title}»\n🖋 Автор: {author}\n{g_line}{d_block}\n➡️ Начать читать бесплатно:\n{book_link}{footer}",
        # 6
        f"🔮 Готовы погрузиться в новый сюжет?\n\n📖 «{title}» — {author}\n{g_line}{d_block}\n🌐 Полный текст уже на сайте:\n{book_link}{footer}",
        # 7
        f"🚀 Только что загрузили на {GROUP_MENTION}!\n\n📕 «{title}»\n👤 Автор: {author}\n{g_line}{d_block}\n👇 Жми, чтобы начать читать:\n{book_link}{footer}",
        # 8
        f"🕯 Ищете книгу, от которой невозможно оторваться?\n\n📚 «{title}» ({author})\n{g_line}{d_block}\n📖 Читать полностью:\n{book_link}{footer}",
        # 9
        f"📌 Сохраняйте на вечер, чтобы не потерять!\n\n📗 «{title}» — {author}\n{g_line}{d_block}\n🔗 Ссылка на книгу:\n{book_link}{footer}",
        # 10
        f"🎭 Новая глава в нашей онлайн-библиотеке {GROUP_MENTION}!\n\n«{title}»\n✍️ {author}\n{g_line}{d_block}\n👉 Читать онлайн:\n{book_link}{footer}",
        # 11
        f"🌪 История, которая затягивает с первых строк...\n\n📖 «{title}» — {author}\n{g_line}{d_block}\n📲 Открыть на LIBHUB:\n{book_link}{footer}",
        # 12
        f"⭐ Рекомендация дня от {GROUP_MENTION}\n\n📘 «{title}»\n🖋 Автор: {author}\n{g_line}{d_block}\n📖 Читать бесплатно прямо сейчас:\n{book_link}{footer}",
        # 13
        f"🗝 Откройте для себя новую вселенную!\n\n📚 «{title}» | {author}\n{g_line}{d_block}\n➡️ Перейти к книге:\n{book_link}{footer}",
        # 14
        f"💥 Встречайте новинку на сайте!\n\n📕 «{title}» ({author})\n{g_line}{d_block}\n🌐 Читать без ограничений:\n{book_link}{footer}",
        # 15
        f"🧭 Не знаете, чем занять свободный вечер? Вот отличный вариант:\n\n📖 «{title}» — {author}\n{g_line}{d_block}\n👇 Читать на LIBHUB:\n{book_link}{footer}",
    ]

    return random.choice(templates)

def main():
    if not VK_TOKEN or not VK_GROUP_ID:
        print("VK_TOKEN или VK_GROUP_ID не заданы. Пропускаем постинг.")
        return

    with open(BOOKS_FILE, "r", encoding="utf-8") as f:
        data = json.load(f)

    books = data.get("books", [])
    if not books:
        print("Список книг пуст.")
        return

    if os.path.exists(STATE_FILE):
        with open(STATE_FILE, "r", encoding="utf-8") as f:
            posted_ids = set(json.load(f))
        new_books = [b for b in books if b["id"] not in posted_ids]
    else:
        posted_ids = {b["id"] for b in books[1:]}
        new_books = [books[0]]

    if not new_books:
        print("Новых книг для публикации в ВК нет.")
        return

    for book in reversed(new_books[:5]):
        book_id = book["id"]
        age = str(book.get("ageRating", "")).strip()

        if "18+" in age:
            print(f"Пропускаем книгу 18+: {book.get('title')} (ID: {book_id})")
            posted_ids.add(book_id)
            continue

        print(f"Публикуем книгу: {book.get('title')} (ID: {book_id})")
        text = build_post_text(book)
        book_link = f"{SITE_URL}/books/{book_id}.html"

        try:
            vk_api("wall.post", {
                "owner_id": VK_GROUP_ID,
                "from_group": 1,
                "message": text,
                "attachments": book_link
            })
        except RuntimeError as e:
            if "link_photo_sizing_rule" in str(e):
                print("Обложка не подошла по размеру для карточки ВК, публикуем пост без карточки...")
                vk_api("wall.post", {
                    "owner_id": VK_GROUP_ID,
                    "from_group": 1,
                    "message": text
                })
            else:
                raise

        posted_ids.add(book_id)
        time.sleep(2)

    with open(STATE_FILE, "w", encoding="utf-8") as f:
        json.dump(sorted(list(posted_ids)), f, ensure_ascii=False, indent=2)

    print("Постинг в ВК успешно завершён!")

if __name__ == "__main__":
    main()
