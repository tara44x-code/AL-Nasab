#!/usr/bin/env python3
"""Export a rendered tree.html to a print-quality PNG (up to 16K and beyond) or SVG
using headless Chrome via Playwright. Uses the same exporter as the page's own button.

  python3 export_image.py tree.html -o tree-16k.png --size 15360 [--bg dark|none] [--lang ar|en]
  python3 export_image.py tree.html -o tree.svg --svg

Sizes: 4K=3840, 8K=7680, 12K=11520, 16K=15360 (pixels on the long side, 300 dpi tag).
"""
import argparse, os, shutil, sys


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("html")
    ap.add_argument("-o", "--out", required=True)
    ap.add_argument("--size", type=int, default=15360)
    ap.add_argument("--bg", default="dark", choices=["dark", "none"])
    ap.add_argument("--lang", choices=["ar", "en"])
    ap.add_argument("--svg", action="store_true")
    ap.add_argument("--screenshot", help="also save a viewport screenshot here (for checking the look)")
    ap.add_argument("--viewport", default="1400x900")
    a = ap.parse_args()
    from playwright.sync_api import sync_playwright
    vw, vh = map(int, a.viewport.split("x"))
    with sync_playwright() as p:
        kw = {}
        for exe in ["google-chrome", "chromium", "chromium-browser"]:
            if shutil.which(exe):
                kw["executable_path"] = shutil.which(exe)
                break
        browser = p.chromium.launch(args=["--disable-gpu"], **kw)
        page = browser.new_page(viewport={"width": vw, "height": vh}, accept_downloads=True)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto("file://" + os.path.abspath(a.html))
        page.wait_for_timeout(600)
        if a.lang:
            page.evaluate(f"ClanTree.setLang('{a.lang}')")
        if a.screenshot:
            page.screenshot(path=a.screenshot)
        page.evaluate(f"document.getElementById('bg').value='{a.bg}'")
        with page.expect_download(timeout=600_000) as dl:
            if a.svg:
                page.evaluate("ClanTree.exportSVG()")
            else:
                info = page.evaluate(f"ClanTree.exportPNG({a.size}, '{a.bg}')")
                print(f"rendered {info['width']}x{info['height']} px")
        dl.value.save_as(a.out)
        browser.close()
    if errors:
        print("page errors:", *errors, sep="\n  ", file=sys.stderr)
    print(f"wrote {a.out} ({os.path.getsize(a.out)/1e6:.1f} MB)")


if __name__ == "__main__":
    main()
