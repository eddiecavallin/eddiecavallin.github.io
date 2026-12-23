"""Build a static GitHub Pages artifact. Only public display fields leave the runner."""
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import shutil
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
COLLECTION = "https://api.discogs.com/users/ecav22/collection/folders/0/releases"
FILES = (
    "index.html", "publications.html", "about.html", "research.html", "cv.html",
    "rhinonet.html", "dreamfold.html", "voxpocket.html",
    "favicon.ico", "favicon.svg",
    "stylesheet.css", "site.js", "rhinonet-architecture.svg", "trpcage.js", "dreamfold.js",
    "cultures.js", "phenoscape.js", "aldolase.js", "rotate.js",
    "shelf.js", "Eddie-Cavallin-CV.pdf", "portrait.jpg", "rhino.png", "dream.jpg",
    "dreamfold-architecture.jpg",
    "Eddie-Cavallin-VoxPocket-Thesis.pdf",
    "voxpocket-1zaj.png", "voxpocket-1zaj-detail.png",
    "covers/*.jpg", "assets/academicpages/main.css",
    "assets/academicpages/LICENSE.txt", "assets/icons/*.svg", "assets/icons/LICENSE.txt",
)


def fetch_page(page, token):
    # Always use the same Discogs host. The token never appears in URLs or logs.
    request = Request(
        f"{COLLECTION}?sort=added&sort_order=desc&per_page=100&page={page}",
        headers={
            "User-Agent": "EddieCavallinRecordShelf/1.0 +https://www.discogs.com/user/ecav22",
            "Accept": "application/json",
        },
    )
    request.add_unredirected_header("Authorization", f"Discogs token={token}")
    for attempt in range(3):
        try:
            with urlopen(request, timeout=25) as response:
                return json.load(response)
        except HTTPError as error:
            if error.code in (401, 403):
                raise RuntimeError("Discogs denied access. Check the DISCOGS_TOKEN secret and collection permissions.") from None
            if attempt == 2 or (error.code != 429 and error.code < 500):
                raise RuntimeError(f"Discogs returned HTTP {error.code}.") from None
            delay = error.headers.get("Retry-After", "")
            time.sleep(min(int(delay), 65) if delay.isdigit() else (61 if error.code == 429 else 5))
        except (URLError, TimeoutError):
            if attempt == 2:
                raise RuntimeError("Could not reach Discogs after three attempts.") from None
            time.sleep(3 * (attempt + 1))


def artist_credit(artists):
    names = []
    for artist in artists:
        name = artist.get("anv") or artist.get("name") or ""
        if not name:
            continue
        names.append(re.sub(r" \(\d+\)$", "", name))
        join = (artist.get("join") or ",").strip()
        names.append(", " if join == "," else f" {join} ")
    return "".join(names[:-1]) or "Unknown artist"


def public_record(entry):
    info = entry["basic_information"]
    release_id = int(info["id"])
    title = info["title"].strip()
    if release_id < 1 or not title:
        raise ValueError("Incomplete release")
    cover = ""
    for field in ("cover_image", "thumb"):
        image = info.get(field) or ""
        url = urlsplit(image)
        if url.scheme == "https" and url.netloc in ("i.discogs.com", "img.discogs.com", "s.discogs.com"):
            cover = image
            break
    labels = info.get("labels") or []
    return {
        "id": release_id,
        "title": title,
        "artist": artist_credit(info.get("artists") or []),
        "year": info.get("year") or None,
        "country": info.get("country") or "",
        "label": (labels[0].get("name") or "") if labels else "",
        "cover": cover,
    }


def collection(token):
    records = []
    expected = None
    page = 1
    while True:
        result = fetch_page(page, token)
        meta = result["pagination"]
        if expected is None:
            expected = meta["items"]
        if meta["page"] != page or meta["items"] != expected:
            raise RuntimeError("Collection changed during pagination. Try the build again.")
        records.extend(public_record(entry) for entry in result["releases"])
        if page >= meta["pages"]:
            break
        page += 1
        time.sleep(1.1)
    if len(records) != expected:
        raise RuntimeError("Discogs returned an incomplete collection.")
    return records


def build():
    token = os.environ.get("DISCOGS_TOKEN", "").strip()
    # Only include the releases featured on the Personal page in the public feed.
    about = (ROOT / "about.html").read_text(encoding="utf-8")
    featured = re.findall(r'href="https://www\.discogs\.com/release/(\d+)"', about)
    # Without a token the Personal page displays its saved titles and cover art.
    releases = {record["id"]: record for record in collection(token)} if token else {}
    records = [releases[int(key)] for key in featured if int(key) in releases]
    payload = {
        "updated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "records": records,
    }
    serialized = json.dumps(payload, ensure_ascii=False)
    if token and token in serialized:
        raise RuntimeError("Refusing to publish private credentials.")
    output = ROOT / "_site"
    # A fresh directory keeps unrelated files, scripts and credentials out of Pages.
    output.mkdir()
    for pattern in FILES:
        for asset in ROOT.glob(pattern):
            if asset.parent == ROOT / "covers" and asset.stem not in featured:
                continue
            target = output / asset.relative_to(ROOT)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(asset, target)
    (output / "records.json").write_text(serialized, encoding="utf-8")
    print(f"Built the site with {len(records)} records.")


if __name__ == "__main__":
    try:
        build()
    except RuntimeError as error:
        sys.exit(str(error))
    except (KeyError, TypeError, ValueError, AttributeError):
        sys.exit("Unexpected Discogs response. The site was not published.")
