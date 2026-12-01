#!/usr/bin/env python3
"""Render clan.json into a single self-contained interactive HTML tree (fiery neon style).

  python3 render_tree.py clan.json -o tree.html [--default-leaf leaf.png] [--lang ar|en]

Leaf images given as file paths (per person `leaf_image`, or clan `default_leaf`)
are embedded as data URIs so the HTML works offline and can be shared as one file.
"""
import argparse, base64, json, mimetypes, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
TEMPLATE = os.path.join(HERE, "..", "app", "index.html")


def to_data_uri(ref, base):
    if not ref or str(ref).startswith("data:"):
        return ref
    path = ref if os.path.isabs(ref) else os.path.join(base, ref)
    if not os.path.exists(path):
        print(f"warning: leaf image not found, using default leaf: {ref}", file=sys.stderr)
        return None
    mime = mimetypes.guess_type(path)[0] or "image/png"
    with open(path, "rb") as f:
        return f"data:{mime};base64," + base64.b64encode(f.read()).decode()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("data")
    ap.add_argument("-o", "--out", default="tree.html")
    ap.add_argument("--default-leaf")
    ap.add_argument("--lang", choices=["ar", "en"])
    a = ap.parse_args()
    base = os.path.dirname(os.path.abspath(a.data))
    with open(a.data, encoding="utf-8") as f:
        data = json.load(f)
    clan = data.setdefault("clan", {})
    if a.default_leaf:
        clan["default_leaf"] = a.default_leaf
    if a.lang:
        clan["lang"] = a.lang
    clan["default_leaf"] = to_data_uri(clan.get("default_leaf"), base)
    for p in data.get("people", []):
        if p.get("leaf_image"):
            p["leaf_image"] = to_data_uri(p["leaf_image"], base)
    blob = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
    with open(TEMPLATE, encoding="utf-8") as f:
        html = f.read()
    title = clan.get("name") or clan.get("name_en") or "Clan Tree"
    html = html.replace("/*__CLAN_DATA__*/null", blob).replace("__TITLE__", title.replace("<", "&lt;"))
    with open(a.out, "w", encoding="utf-8") as f:
        f.write(html)
    print(f"wrote {a.out}  ({len(data.get('people', []))} people, {os.path.getsize(a.out)//1024} KB)")


if __name__ == "__main__":
    main()
