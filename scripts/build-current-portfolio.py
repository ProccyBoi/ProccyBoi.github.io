"""Publish the authored v2 portfolio at canonical, unversioned routes."""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
CHECK = "--check" in sys.argv
# Exclude internal CAD capture fixtures; only these sections are public at root.
sections = ["index.html", "about", "book", "projects"]
old_home_anchors = """<script>
  (() => {
    const archived = new Set(['home-title', 'selected-title', 'signal-path-title', 'home-experience-title', 'start-title']);
    let anchor = location.hash.slice(1);
    try { anchor = decodeURIComponent(anchor); } catch { return; }
    if (archived.has(anchor)) location.replace('/v0/' + location.search + location.hash);
  })();
</script>
"""
outdated = []
for section in sections:
    subtree = ROOT / "v2" / section
    for source in [subtree] if subtree.is_file() else sorted(subtree.rglob("*")):
        if not source.is_file():
            continue
        relative = source.relative_to(ROOT / "v2")
        target = ROOT / relative
        content = source.read_bytes()
        if source.suffix in (".html", ".js", ".css"):
            text = content.decode("utf-8").replace("\r\n", "\n")
            # Rewrite only the route prefix, never shared CAD and image URLs.
            original_text = text
            text = re.sub(r'(?<=[\x22\x27])/v2/', "/", text)
            text = re.sub(r'(?<=href=")https://andrewchung\.engineer/v2/', "/", text)
            if source.suffix == ".html":
                text = text.replace('<html lang="en">', '<html lang="en" data-portfolio-edition="current">', 1)
                text = text.replace("<!doctype html>", "<!doctype html>\n<!-- Generated from /v2/ by scripts/build-current-portfolio.py. -->", 1)
                if relative.as_posix() == "index.html":
                    text = text.replace("</head>", old_home_anchors + "</head>", 1)
            if text != original_text:
                content = text.encode("utf-8")
        if not target.exists() or target.read_bytes() != content:
            outdated.append(str(relative))
            if not CHECK:
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(content)

if outdated and CHECK:
    raise SystemExit("Regenerate root pages: " + ", ".join(outdated))
print("PASS: Current portfolio matches authored v2 routes." if CHECK else f"Refreshed {len(outdated)} current portfolio files.")
