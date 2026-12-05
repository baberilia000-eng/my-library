import os, re, json, time, base64, zipfile, hashlib, urllib.request, urllib.parse
import xml.etree.ElementTree as ET
from io import BytesIO

BOOKS_JSON = "books.json"
STORAGE = "storage_repo"
TEXTS = os.path.join(STORAGE, "texts")
COVERS = os.path.join(STORAGE, "covers")
FEEDS = ["https://anarchistlibraries.net", "https://flibusta.is"]
MAX_NEW = 10
UA = {"User-Agent": "Mozilla/5.0"}

def ns(tag): return tag.split("}", 1)[1] if "}" in tag else tag
def get_id(s): return hashlib.sha1(s.encode("utf-8")).hexdigest()[:12]
def fetch(url): return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=25).read()

def load_books():
    if not os.path.exists(BOOKS_JSON): return []
    try:
        d = json.loads(open(BOOKS_JSON, encoding="utf-8").read().strip() or "{}")
        return d.get("books", []) if isinstance(d, dict) else (d if isinstance(d, list) else [])
    except Exception: return []

def save_books(books):
    txt = json.dumps({"books": books}, ensure_ascii=False, indent=2)
    json.loads(txt)
    open(BOOKS_JSON + ".tmp", "w", encoding="utf-8").write(txt)
    os.replace(BOOKS_JSON + ".tmp", BOOKS_JSON)
    print(f"Всего в каталоге: {len(books)}")

def make_cover(bid, title, author):
    t = (title or "Книга")[:38].replace("&", "&amp;").replace("<", "&lt;")
    a = (author or "Автор")[:32].replace("&", "&amp;").replace("<", "&lt;")
    svg = f'<svg xmlns="http://w3.org" width="400" height="600"><rect width="400" height="600" fill="#1e222a"/><text x="200" y="250" fill="#fff" font-family="sans-serif" font-size="22" text-anchor="middle">{t}</text><text x="200" y="300" fill="#aaa" font-family="sans-serif" font-size="16" text-anchor="middle">{a}</text></svg>'
    open(os.path.join(COVERS, f"{bid}.svg"), "w", encoding="utf-8").write(svg)
    return f"covers/{bid}.svg"

def recover(books):
    ids = {b.get("id") for b in books}
    rec = 0
    for fn in sorted(os.listdir(TEXTS)):
        if not fn.endswith(".json") or fn[:-5] in ids: continue
        bid = fn[:-5]
        try:
            d = json.load(open(os.path.join(TEXTS, fn), encoding="utf-8"))
            cov = next((f"covers/{bid}.{e}" for e in ("jpg","jpeg","png","webp","svg") if os.path.exists(os.path.join(COVERS, f"{bid}.{e}"))), None)
            if not cov: cov = make_cover(bid, d.get("title"), d.get("author"))
            books.append({"id": bid, "title": d.get("title") or bid, "author": d.get("author") or "Автор не указан", "cover": cov, "text": f"texts/{fn}", "chaptersCount": len(d.get("chapters") or [])})
            ids.add(bid); rec += 1
        except Exception: pass
    if rec: print(f"Восстановлено из хранилища: {rec}")
    return books

def parse_opds(url):
    root = ET.fromstring(fetch(url))
    links = []
    for el in root.iter():
        if ns(el.tag) == "entry":
            for ch in el.iter():
                if ns(ch.tag) == "link":
                    href, lt = ch.attrib.get("href", ""), ch.attrib.get("type", "").lower()
                    if href and ("fb2" in lt or href.lower().endswith((".fb2", ".fb2.zip"))):
                        links.append(urllib.parse.urljoin(url, href)); break
    return links

def parse_fb2(raw):
    if raw[:2] == b"PK":
        with zipfile.ZipFile(BytesIO(raw)) as z:
            raw = z.read(next(n for n in z.namelist() if n.lower().endswith(".fb2")))
    root = ET.fromstring(raw)
    title, authors, cov_id, bins, chaps = "", [], None, {}, []
    for el in root.iter():
        t = ns(el.tag)
        if t == "book-title" and not title: title = "".join(el.itertext()).strip()
        elif t == "author":
            fn = "".join(c.text or "" for c in el if ns(c.tag) == "first-name").strip()
            ln = "".join(c.text or "" for c in el if ns(c.tag) == "last-name").strip()
            if f"{fn} {ln}".strip(): authors.append(f"{fn} {ln}".strip())
        elif t == "coverpage":
            for c in el.iter():
                if ns(c.tag) == "image":
                    cov_id = next((v.lstrip("#") for k, v in c.attrib.items() if k.endswith("href")), cov_id)
        elif t == "binary" and el.attrib.get("id") and el.text:
            bins[el.attrib["id"]] = (el.attrib.get("content-type", "image/jpeg"), el.text.strip())
    bodies = [el for el in root.iter() if ns(el.tag) == "body"]
    if bodies:
        secs = [el for el in bodies[0] if ns(el.tag) == "section"] or [bodies[0]]
        for i, s in enumerate(secs, 1):
            st, paras = "", []
            for c in s:
                ct = ns(c.tag)
                if ct == "title" and not st: st = re.sub(r"\s+", " ", "".join(c.itertext())).strip()
                elif ct in ("p", "subtitle", "cite", "poem", "section"):
                    txt = re.sub(r"\s+", " ", "".join(c.itertext())).strip()
                    if txt: paras.append(txt)
            if paras: chaps.append({"title": st or f"Глава {i}", "content": "\n\n".join(paras)})
    c_bytes, c_ext = None, "jpg"
    if cov_id in bins:
        try:
            c_bytes = base64.b64decode(bins[cov_id][1])
            c_ext = "png" if "png" in bins[cov_id][0].lower() else "jpg"
        except Exception: pass
    return title or "Без названия", ", ".join(authors) or "Автор не указан", chaps, c_bytes, c_ext

def main():
    os.makedirs(TEXTS, exist_ok=True); os.makedirs(COVERS, exist_ok=True)
    books = recover(load_books())
    ids = {b.get("id") for b in books}
    titles = {(b.get("title", "").lower(), b.get("author", "").lower()) for b in books}
    added = 0
    for feed in FEEDS:
        if added >= MAX_NEW: break
        try: links = parse_opds(feed); print(f"{feed}: найдено {len(links)}")
        except Exception as e: print(f"Ошибка ленты {feed}: {e}"); continue
        for url in links:
            if added >= MAX_NEW: break
            bid = get_id(url)
            if bid in ids: continue
            try:
                t, a, chaps, cb, ce = parse_fb2(fetch(url))
                if not chaps or (t.lower(), a.lower()) in titles: continue
                json.dump({"id": bid, "title": t, "author": a, "chapters": chaps}, open(os.path.join(TEXTS, f"{bid}.json"), "w", encoding="utf-8"), ensure_ascii=False)
                if cb:
                    cov = f"covers/{bid}.{ce}"
                    open(os.path.join(COVERS, f"{bid}.{ce}"), "wb").write(cb)
                else: cov = make_cover(bid, t, a)
                books.append({"id": bid, "title": t, "author": a, "cover": cov, "text": f"texts/{bid}.json", "chaptersCount": len(chaps)})
                ids.add(bid); titles.add((t.lower(), a.lower())); added += 1
                print(f"+ {t} ({a})"); time.sleep(1)
            except Exception as e: print(f"Пропуск {url}: {e}")
    save_books(books)

if __name__ == "__main__":
    main()
