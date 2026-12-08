#!/usr/bin/env python3
"""Download product images listed in data/products.json into images/.

Writes data/image-status.json so the site knows which images were saved.
Never fails the workflow: a blocked image just stays hotlinked.
"""
import datetime
import json
import os
import urllib.request

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")
EXT = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif"}

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
products = json.load(open(os.path.join(ROOT, "data", "products.json"), encoding="utf-8"))
status_path = os.path.join(ROOT, "data", "image-status.json")
status = json.load(open(status_path, encoding="utf-8")) if os.path.exists(status_path) else {}
os.makedirs(os.path.join(ROOT, "images"), exist_ok=True)

now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
saved = failed = skipped = 0

for p in products:
    remote = (p.get("image") or {}).get("remote")
    if not remote:
        continue
    old = status.get(p["id"], {})
    if old.get("ok") and old.get("src") == remote and os.path.exists(os.path.join(ROOT, old["file"])):
        skipped += 1
        continue
    try:
        req = urllib.request.Request(remote, headers={"User-Agent": UA, "Accept": "image/avif,image/webp,image/*,*/*;q=0.8"})
        with urllib.request.urlopen(req, timeout=30) as r:
            ctype = (r.headers.get("Content-Type") or "").split(";")[0].strip().lower()
            data = r.read()
        if ctype not in EXT or len(data) < 500:
            raise ValueError("not an image (%s, %d bytes)" % (ctype, len(data)))
        rel = "images/%s.%s" % (p["id"], EXT[ctype])
        with open(os.path.join(ROOT, rel), "wb") as f:
            f.write(data)
        status[p["id"]] = {"ok": True, "file": rel, "src": remote, "at": now}
        saved += 1
        print("saved", p["id"], rel)
    except Exception as e:  # keep going, record the reason
        status[p["id"]] = {"ok": False, "error": str(e)[:120], "src": remote, "at": now}
        failed += 1
        print("FAILED", p["id"], e)

with open(status_path, "w", encoding="utf-8") as f:
    json.dump(status, f, indent=2, ensure_ascii=False)
    f.write("\n")
print("saved %d, failed %d, unchanged %d" % (saved, failed, skipped))
