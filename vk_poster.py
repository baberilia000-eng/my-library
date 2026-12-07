import os
import json
import html
import re
import time
import urllib.request
import urllib.parse

VK_TOKEN = os.environ.get("VK_TOKEN")
VK_GROUP_ID = os.environ.get("VK_GROUP_ID")
SITE_URL = "https://" + "libhub-books" + "." + "duckdns" + "." + "org"
VK_API_URL = "https://" + "api" + "." + "vk" + "." + "com" + "/method/"
BOOKS_FILE = "books.json"
STATE_FILE = "vk_posted.json"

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

def upload_cover(book_id, cover_url):
    img_data = None
    local_path = os.path.join("storage_repo", "covers", f"{book_id}.jpg")
    
    if os.path.exists(local_path):
        with open(local_path, "rb") as f:
            img_data = f.read()
    elif cover_url:
        try:
            with urllib.request.urlopen(cover_url, timeout=30) as resp:
                img_data = resp.read()
        except Exception as e:
            print(f"Не удалось скачать обложку по ссылке: {e}")

    if not img_data:
        return None

    try:
        group_id_pos = str(abs(int(VK_GROUP_ID)))
        upload_server = vk_api("photos.getWallUploadServer", {"group_id": group_id_pos})
        upload_url = upload_server["upload_url"]

        boundary = "----LibhubBoundary7MA4YWxkTrZu0gW"
        body = (
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="photo"; filename="cover.jpg"\r\n'
            f"Content-Type: image/jpeg\r\n\r\n"
        ).encode("utf-8") + img_data + f"\r\n--{boundary}--\r\n".encode("utf-8")

        req = urllib.request.Request(upload_url, data=body)
        req.add_header("Content-Type", f"multipart/form-data; boundary={boundary}")
        with urllib.request.urlopen(req, timeout=30) as resp:
            upload_res = json.loads(resp.read().decode("utf-8"))

        saved = vk_api("photos.saveWallPhoto", {
            "group_id": group_id_pos,
            "photo": upload_res["photo"],
            "server": upload_res["server"],
            "hash": upload_res["hash"]
        })
        photo_obj = saved[0]
        return f"photo{photo_obj['owner_id']}_{photo_obj['id']}"
    except Exception as e:
        print(f"Не удалось загрузить обложку в ВК: {e}")
        return None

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
    age = book.get("ageRating", "")
    book_id = book.get("id")

    genres_list = [g for g in [genre] + subgenres if g]
    genres_str = ", ".join(genres_list)

    desc = clean_description(book.get("description", ""))
    book_link = SITE_URL + "/books/" + str(book_id) + ".html"

    parts = [f"📚 Новая книга на LIBHUB!\n\n«{title}»\n✍️ Автор: {author}"]
    if genres_str:
        parts.append(f"🎭 Жанр: {genres_str}")
    if age:
        parts.append(f"🔞 Возрастное ограничение: {age}")
    if desc:
        parts.append(f"\n{desc}")
    parts.append(f"\n📖 Читать онлайн бесплатно:\n{book_link}")
    parts.append("\n#LIBHUB #книги #читатьонлайн #литература")

    return "\n".join(parts)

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
        book_link = SITE_URL + "/books/" + str(book_id) + ".html"
        photo_attach = upload_cover(book_id, book.get("cover"))

        attachments = [book_link]
        if photo_attach:
            attachments.insert(0, photo_attach)

        vk_api("wall.post", {
            "owner_id": VK_GROUP_ID,
            "from_group": 1,
            "message": text,
            "attachments": ",".join(attachments)
        })

        posted_ids.add(book_id)
        time.sleep(2)

    with open(STATE_FILE, "w", encoding="utf-8") as f:
        json.dump(sorted(list(posted_ids)), f, ensure_ascii=False, indent=2)

    print("Постинг в ВК успешно завершён!")

if __name__ == "__main__":
    main()
