"""Build the published site from source/.

    python3 publish.py                 rebuild index.html, img/ and play/ from source/
    python3 publish.py <project-dir>   first copy the latest files in from a folder
                                       holding dead-tide/ and dead-tide-website/
"""
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
GAME = ROOT / "source" / "game"
SITE = ROOT / "source" / "website"
SCRIPT_TAG = '<script type="module" src="./game.js"></script>'
GAME_LINK = re.compile(
    r'href="https://claude\.ai/artifact/PYbH76ZPYYQxA681jg24ty"(?: target="_blank" rel="noopener")?'
)


def copy_images(src, dst):
    shutil.rmtree(dst, ignore_errors=True)
    dst.mkdir(parents=True)
    for image in sorted(src.glob("*.jpg")):
        shutil.copyfile(image, dst / image.name)


def pull(project):
    for name in ("index.html", "game.js"):
        shutil.copyfile(project / "dead-tide" / "source" / name, GAME / name)
    shutil.copyfile(project / "dead-tide-website" / "index.html", SITE / "index.html")
    copy_images(project / "dead-tide-website" / "img", SITE / "img")


def public(html):
    return html.replace('<meta name="claude:search"', '<meta name="description"')


def build():
    page = (GAME / "index.html").read_text(encoding="utf-8")
    code = (GAME / "game.js").read_text(encoding="utf-8")
    if page.count(SCRIPT_TAG) != 1 or "</script" in code:
        sys.exit("The game page or script has changed shape; check publish.py.")
    page = page.replace(SCRIPT_TAG, '<script type="module">\n' + code + "</script>")
    (ROOT / "play").mkdir(exist_ok=True)
    (ROOT / "play" / "index.html").write_text(public(page), encoding="utf-8")

    site = (SITE / "index.html").read_text(encoding="utf-8")
    site, links = GAME_LINK.subn('href="play/?new"', site)
    if not links or "claude.ai/" in site:
        sys.exit("The website's Play links have changed; check publish.py.")
    site = site.replace("<title>Dead Tide website</title>", "<title>Dead Tide</title>")
    (ROOT / "index.html").write_text(public(site), encoding="utf-8")
    copy_images(SITE / "img", ROOT / "img")


if __name__ == "__main__":
    if len(sys.argv) > 1:
        pull(Path(sys.argv[1]))
    build()
