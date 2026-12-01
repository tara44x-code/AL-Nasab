#!/usr/bin/env python3
"""Clan tree data manager (patrilineal: every person points to his father).

The single source of truth is a JSON file (default: clan.json):

{
  "clan": {"name": "...", "name_en": "...", "description": "...", "default_leaf": null},
  "people": [
    {"id": "p1", "name": "حسن", "name_en": "Hassan", "father": null,
     "title": "", "born": "", "died": "", "notes": "", "leaf_image": null, "order": 0}
  ]
}

Every command that takes a person accepts an id (p12), a name (علي) or a
lineage chain ("علي بن حسن بن محمد" / "Ali bin Hassan"). Ambiguous names make
the command stop and list the candidates with their lineage.

Usage examples:
  clan.py -f clan.json init --name "عشيرة آل حسن" --root "حسن" [--root-en Hassan]
  clan.py -f clan.json add-sons --father "حسن" --names "علي، محمد، أحمد"
  clan.py -f clan.json add --name "كريم" --father "علي بن حسن" --born 1950
  clan.py -f clan.json add-chain "كريم بن علي بن حسن"
  clan.py -f clan.json edit p7 --set name_en=Karim --set died=2010
  clan.py -f clan.json remove p7 [--force]
  clan.py -f clan.json move p7 --father p3
  clan.py -f clan.json find "علي"
  clan.py -f clan.json lineage p7 [--lang en]
  clan.py -f clan.json relation p7 p12
  clan.py -f clan.json descendants "علي"
  clan.py -f clan.json tree [--from "علي"] [--depth 3]
  clan.py -f clan.json stats
  clan.py -f clan.json validate
  clan.py -f clan.json export-csv out.csv
"""
import argparse
import csv
import json
import os
import re
import sys

FIELDS = ["name", "name_en", "title", "born", "died", "notes", "leaf_image", "order", "alive"]

# ---------------------------------------------------------------- utilities
_DIAC = re.compile(r"[ً-ٰٟـ]")  # harakat + tatweel


def norm(s):
    """Normalise a name for matching (Arabic letter variants, case, spaces)."""
    s = _DIAC.sub("", (s or "").strip())
    s = re.sub("[أإآٱ]", "ا", s).replace("ة", "ه").replace("ى", "ي")
    return re.sub(r"\s+", " ", s).casefold()


CHAIN_SPLIT = re.compile(r"\s+(?:بن|ابن|إبن|bin|ibn|son of|b\.)\s+", re.I)


def split_list(s):
    return [x.strip() for x in re.split(r"[,،\n;؛]+", s) if x.strip()]


class Clan:
    def __init__(self, path):
        self.path = path
        if os.path.exists(path):
            with open(path, encoding="utf-8") as f:
                self.data = json.load(f)
        else:
            self.data = {"clan": {"name": "", "description": "", "default_leaf": None}, "people": []}
        self.data.setdefault("clan", {})
        self.data.setdefault("people", [])
        self.reindex()

    # -- indexing
    def reindex(self):
        self.by_id = {p["id"]: p for p in self.data["people"]}
        self.kids = {}
        for i, p in enumerate(self.data["people"]):
            self.kids.setdefault(p.get("father"), []).append(p)
        for lst in self.kids.values():
            lst.sort(key=lambda p: (p.get("order", 0) or 0, self.data["people"].index(p)))

    def save(self):
        tmp = self.path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(self.data, f, ensure_ascii=False, indent=2)
        os.replace(tmp, self.path)

    def new_id(self):
        n = 0
        for pid in self.by_id:
            m = re.fullmatch(r"p(\d+)", pid)
            if m:
                n = max(n, int(m.group(1)))
        return f"p{n + 1}"

    # -- navigation
    def sons(self, pid):
        return self.kids.get(pid, [])

    def roots(self):
        return self.kids.get(None, [])

    def ancestors(self, pid):
        """[self, father, grandfather, ...]"""
        out, seen = [], set()
        while pid and pid in self.by_id and pid not in seen:
            seen.add(pid)
            out.append(self.by_id[pid])
            pid = self.by_id[pid].get("father")
        return out

    def depth(self, pid):
        return len(self.ancestors(pid)) - 1

    def descendants(self, pid):
        out, stack = [], list(reversed(self.sons(pid)))
        while stack:
            p = stack.pop()
            out.append(p)
            stack.extend(reversed(self.sons(p["id"])))
        return out

    def display(self, p, lang="ar"):
        if lang == "en" and p.get("name_en"):
            return p["name_en"]
        return p.get("name") or p.get("name_en") or p["id"]

    def lineage(self, pid, lang="ar", limit=None):
        chain = self.ancestors(pid)
        if limit:
            chain = chain[:limit]
        sep = " son of " if lang == "en" else " بن "
        return sep.join(self.display(p, lang) for p in chain)

    # -- resolution
    def _matches_chain(self, p, names):
        anc = self.ancestors(p["id"])
        if len(anc) < len(names):
            return False
        return all(norm(a.get("name")) == norm(n) or norm(a.get("name_en")) == norm(n)
                   for a, n in zip(anc, names))

    def candidates(self, ref):
        ref = ref.strip()
        if ref in self.by_id:
            return [self.by_id[ref]]
        names = [n for n in CHAIN_SPLIT.split(ref) if n.strip()]
        return [p for p in self.data["people"] if self._matches_chain(p, names)]

    def resolve(self, ref):
        c = self.candidates(ref)
        if len(c) == 1:
            return c[0]
        if not c:
            die(f"لم أجد أحداً باسم «{ref}». / No match for '{ref}'.")
        lines = "\n".join(f"  {p['id']}: {self.lineage(p['id'])}" for p in c)
        die(f"الاسم «{ref}» يطابق أكثر من شخص؛ حدّد بالرقم أو بالنسب:\n{lines}")

    # -- mutation
    def add(self, name, father_id, **extra):
        if father_id and father_id not in self.by_id:
            die(f"father {father_id} not found")
        sib = self.sons(father_id)
        for s in sib:
            if norm(s.get("name")) == norm(name) and not extra.get("allow_duplicate"):
                print(f"= موجود مسبقاً: {s['id']} {self.lineage(s['id'])}")
                return s
        extra.pop("allow_duplicate", None)
        p = {"id": self.new_id(), "name": name.strip(), "father": father_id,
             "order": (max([s.get("order", 0) or 0 for s in sib]) + 1) if sib else 0}
        for k, v in extra.items():
            if v not in (None, ""):
                p[k] = v
        self.data["people"].append(p)
        self.reindex()
        print(f"+ {p['id']}: {self.lineage(p['id'])}")
        return p


def die(msg):
    print(msg, file=sys.stderr)
    sys.exit(1)


# ---------------------------------------------------------------- kinship
def kinship(a, b, lang="ar"):
    """Term describing B relative to A, where a/b = generations from each up to the common ancestor."""
    ar = {
        (0, 1): "ابنه", (0, 2): "حفيده (ابن ابنه)", (1, 0): "أبوه", (2, 0): "جدّه",
        (3, 0): "جدّ أبيه", (1, 1): "أخوه", (1, 2): "ابن أخيه", (1, 3): "حفيد أخيه",
        (2, 1): "عمّه", (3, 1): "عمّ أبيه", (4, 1): "عمّ جدّه", (2, 2): "ابن عمّه",
        (2, 3): "ابن ابن عمّه", (3, 2): "ابن عمّ أبيه", (3, 3): "ابن ابن عمّ أبيه",
    }
    en = {
        (0, 1): "his son", (0, 2): "his grandson", (1, 0): "his father", (2, 0): "his grandfather",
        (3, 0): "his great-grandfather", (1, 1): "his brother", (1, 2): "his nephew",
        (1, 3): "his brother's grandson", (2, 1): "his paternal uncle",
        (3, 1): "his father's paternal uncle", (4, 1): "his grandfather's paternal uncle",
        (2, 2): "his paternal cousin", (2, 3): "his cousin's son",
        (3, 2): "his father's cousin", (3, 3): "his second cousin",
    }
    table = en if lang == "en" else ar
    if (a, b) in table:
        return table[(a, b)]
    if a == 0:
        return f"from his descendants, {b} generations down" if lang == "en" else f"من ذريته (بعده بـ {b} أجيال)"
    if b == 0:
        return f"an ancestor, {a} generations up" if lang == "en" else f"من أجداده (قبله بـ {a} أجيال)"
    return (f"a relative: {a} generations up from the first and {b} from the second to the common ancestor"
            if lang == "en" else f"قريب يلتقيان في جدّ مشترك (الأول بعده بـ {a} أجيال والثاني بـ {b})")


# ---------------------------------------------------------------- commands
def cmd_init(c, a):
    if c.data["people"] and not a.force:
        die("الملف فيه بيانات مسبقاً؛ استخدم --force لإعادة البدء.")
    c.data = {"clan": {"name": a.name, "name_en": a.name_en or "", "description": "",
                       "default_leaf": None}, "people": []}
    c.reindex()
    if a.root:
        c.add(a.root, None, name_en=a.root_en)
    c.save()


def _extra(a):
    return {k: getattr(a, k, None) for k in ["name_en", "title", "born", "died", "notes", "leaf_image"]}


def cmd_add(c, a):
    father = c.resolve(a.father)["id"] if a.father else None
    if father is None and c.data["people"] and not a.new_root:
        die("لم تحدد الأب. استخدم --father أو --new-root لإضافة جدّ أعلى منفصل.")
    c.add(a.name, father, allow_duplicate=a.allow_duplicate, **_extra(a))
    c.save()


def cmd_add_sons(c, a):
    father = c.resolve(a.father)["id"]
    en = split_list(a.names_en) if a.names_en else []
    for i, n in enumerate(split_list(a.names)):
        c.add(n, father, name_en=en[i] if i < len(en) else None)
    c.save()


def cmd_add_chain(c, a):
    for chain in split_list(a.chain) if "\n" in a.chain else [a.chain]:
        names = [n.strip() for n in CHAIN_SPLIT.split(chain) if n.strip()]
        top_down = list(reversed(names))  # oldest ancestor first
        anchor, start = None, 0
        for j in range(len(top_down) - 1, -1, -1):
            # person named top_down[j] whose ancestors match top_down[j-1], ... ,top_down[0]
            want = list(reversed(top_down[: j + 1]))
            cands = [p for p in c.data["people"] if c._matches_chain(p, want)]
            if len(cands) == 1:
                anchor, start = cands[0]["id"], j + 1
                break
            if len(cands) > 1:
                lines = "\n".join(f"  {p['id']}: {c.lineage(p['id'])}" for p in cands)
                die(f"«{top_down[j]}» غامض في السلسلة «{chain}»؛ أضف أجداداً أكثر:\n{lines}")
        if anchor is None:
            if c.data["people"] and not a.new_root:
                die(f"لم أجد أي جدّ من السلسلة «{chain}» في الشجرة. استخدم --new-root إن كان جدّاً جديداً.")
            anchor = c.add(top_down[0], None)["id"]
            start = 1
        for n in top_down[start:]:
            anchor = c.add(n, anchor)["id"]
    c.save()


def cmd_edit(c, a):
    p = c.resolve(a.person)
    for kv in a.set or []:
        if "=" not in kv:
            die(f"use key=value, got {kv}")
        k, v = kv.split("=", 1)
        if k not in FIELDS:
            die(f"unknown field {k}; allowed: {', '.join(FIELDS)}")
        if k == "order":
            v = int(v)
        elif k == "alive":
            v = v.lower() in ("1", "true", "yes", "نعم")
        if v == "":
            p.pop(k, None)
        else:
            p[k] = v
    c.reindex()
    c.save()
    print(json.dumps(p, ensure_ascii=False, indent=2))


def cmd_move(c, a):
    p = c.resolve(a.person)
    f = c.resolve(a.father)
    if f["id"] == p["id"] or f["id"] in {d["id"] for d in c.descendants(p["id"])}:
        die("لا يمكن جعل الشخص ابناً لأحد ذريته.")
    p["father"] = f["id"]
    c.reindex()
    c.save()
    print(f"~ {c.lineage(p['id'])}")


def cmd_remove(c, a):
    p = c.resolve(a.person)
    desc = c.descendants(p["id"])
    if desc and not a.force:
        die(f"لـ {p['name']} ذرية عددها {len(desc)}؛ استخدم --force لحذفه مع ذريته.")
    gone = {p["id"]} | {d["id"] for d in desc}
    c.data["people"] = [x for x in c.data["people"] if x["id"] not in gone]
    c.reindex()
    c.save()
    print(f"- حُذف {len(gone)} شخص")


def cmd_find(c, a):
    q = norm(a.query)
    hits = [p for p in c.data["people"] if q in norm(p.get("name")) or q in norm(p.get("name_en"))]
    if not hits:
        hits = c.candidates(a.query)
    for p in hits:
        print(f"{p['id']}\tالجيل {c.depth(p['id']) + 1}\t{c.lineage(p['id'], a.lang)}")
    if not hits:
        print("لا نتائج / no results")


def cmd_lineage(c, a):
    p = c.resolve(a.person)
    print(c.lineage(p["id"], a.lang))


def cmd_relation(c, a):
    p, q = c.resolve(a.a), c.resolve(a.b)
    up_p = [x["id"] for x in c.ancestors(p["id"])]
    up_q = [x["id"] for x in c.ancestors(q["id"])]
    common = next((x for x in up_p if x in up_q), None)
    if not common:
        print("لا يلتقيان في جدّ مسجّل في الشجرة. / No common ancestor recorded.")
        return
    i, j = up_p.index(common), up_q.index(common)
    lang = a.lang
    print(("Common ancestor: " if lang == "en" else "الجدّ المشترك: ") + c.lineage(common, lang))
    fmt = "{x} relative to {y}: {k}" if lang == "en" else "صلة {x} بـ{y}: {k}"
    print(fmt.format(x=c.display(q, lang), y=c.display(p, lang), k=kinship(i, j, lang)))
    print(fmt.format(x=c.display(p, lang), y=c.display(q, lang), k=kinship(j, i, lang)))
    print("—")
    print(c.lineage(p["id"], lang))
    print(c.lineage(q["id"], lang))


def cmd_descendants(c, a):
    p = c.resolve(a.person)
    d = c.descendants(p["id"])
    base = c.depth(p["id"])
    for x in d:
        print("  " * (c.depth(x["id"]) - base - 1) + f"- {c.display(x, a.lang)} ({x['id']})")
    print(f"\nالمجموع: {len(d)}")


def cmd_tree(c, a):
    starts = [c.resolve(a.start)] if a.start else c.roots()

    def walk(p, lvl):
        if a.depth and lvl >= a.depth:
            return
        tag = f" [{p.get('title')}]" if p.get("title") else ""
        print("  " * lvl + f"{c.display(p, a.lang)}{tag} ({p['id']})")
        for s in c.sons(p["id"]):
            walk(s, lvl + 1)
    for r in starts:
        walk(r, 0)


def cmd_stats(c, a):
    ppl = c.data["people"]
    print(f"العشيرة: {c.data['clan'].get('name', '')}")
    print(f"عدد الأفراد: {len(ppl)}")
    gens = {}
    for p in ppl:
        gens.setdefault(c.depth(p["id"]) + 1, 0)
        gens[c.depth(p["id"]) + 1] += 1
    print(f"عدد الأجيال: {len(gens)}")
    for g in sorted(gens):
        print(f"  الجيل {g}: {gens[g]}")
    for r in c.roots():
        print(f"\nفروع (أفخاذ) {c.display(r)}:")
        for s in c.sons(r["id"]):
            print(f"  {c.display(s)}: {len(c.descendants(s['id']))} من الذرية، {len(c.sons(s['id']))} أبناء")
    print(f"\nمن لا أبناء مسجّلين لهم: {sum(1 for p in ppl if not c.sons(p['id']))}")


def cmd_validate(c, a):
    problems = []
    ids = [p.get("id") for p in c.data["people"]]
    if len(ids) != len(set(ids)):
        problems.append("معرّفات مكررة")
    for p in c.data["people"]:
        if not p.get("name") and not p.get("name_en"):
            problems.append(f"{p['id']}: بلا اسم")
        f = p.get("father")
        if f and f not in c.by_id:
            problems.append(f"{p['id']}: الأب {f} غير موجود")
        seen, x = set(), p["id"]
        while x:
            if x in seen:
                problems.append(f"{p['id']}: حلقة في النسب")
                break
            seen.add(x)
            x = c.by_id.get(x, {}).get("father")
        li = p.get("leaf_image")
        if li and not li.startswith("data:"):
            path = li if os.path.isabs(li) else os.path.join(os.path.dirname(os.path.abspath(c.path)), li)
            if not os.path.exists(path):
                problems.append(f"{p['id']}: صورة الورقة غير موجودة {li}")
    for f, lst in c.kids.items():
        names = [norm(s.get("name")) for s in lst]
        for n in set(names):
            if n and names.count(n) > 1:
                problems.append(f"أخوان بنفس الاسم «{n}» تحت {f} — تأكّد أنه ليس تكراراً")
    print("\n".join(problems) if problems else "سليم ✓")
    if problems:
        sys.exit(2)


def cmd_export_csv(c, a):
    with open(a.out, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(["id", "name", "name_en", "father_id", "generation", "lineage", "title", "born", "died", "notes"])
        for p in c.data["people"]:
            w.writerow([p["id"], p.get("name", ""), p.get("name_en", ""), p.get("father") or "",
                        c.depth(p["id"]) + 1, c.lineage(p["id"]), p.get("title", ""),
                        p.get("born", ""), p.get("died", ""), p.get("notes", "")])
    print(f"wrote {a.out}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("-f", "--file", default="clan.json")
    sub = ap.add_subparsers(dest="cmd", required=True)

    def person_fields(sp):
        for k in ["name_en", "title", "born", "died", "notes", "leaf_image"]:
            sp.add_argument("--" + k.replace("_", "-"), dest=k)

    s = sub.add_parser("init"); s.add_argument("--name", required=True); s.add_argument("--name-en")
    s.add_argument("--root"); s.add_argument("--root-en"); s.add_argument("--force", action="store_true")
    s.set_defaults(fn=cmd_init)
    s = sub.add_parser("add"); s.add_argument("--name", required=True); s.add_argument("--father")
    s.add_argument("--new-root", action="store_true"); s.add_argument("--allow-duplicate", action="store_true")
    person_fields(s); s.set_defaults(fn=cmd_add)
    s = sub.add_parser("add-sons"); s.add_argument("--father", required=True); s.add_argument("--names", required=True)
    s.add_argument("--names-en"); s.set_defaults(fn=cmd_add_sons)
    s = sub.add_parser("add-chain"); s.add_argument("chain"); s.add_argument("--new-root", action="store_true")
    s.set_defaults(fn=cmd_add_chain)
    s = sub.add_parser("edit"); s.add_argument("person"); s.add_argument("--set", action="append")
    s.set_defaults(fn=cmd_edit)
    s = sub.add_parser("move"); s.add_argument("person"); s.add_argument("--father", required=True)
    s.set_defaults(fn=cmd_move)
    s = sub.add_parser("remove"); s.add_argument("person"); s.add_argument("--force", action="store_true")
    s.set_defaults(fn=cmd_remove)
    for name, fn, args in [("find", cmd_find, ["query"]), ("lineage", cmd_lineage, ["person"]),
                           ("relation", cmd_relation, ["a", "b"]), ("descendants", cmd_descendants, ["person"])]:
        s = sub.add_parser(name)
        for x in args:
            s.add_argument(x)
        s.add_argument("--lang", default="ar", choices=["ar", "en"])
        s.set_defaults(fn=fn)
    s = sub.add_parser("tree"); s.add_argument("--from", dest="start"); s.add_argument("--depth", type=int)
    s.add_argument("--lang", default="ar", choices=["ar", "en"]); s.set_defaults(fn=cmd_tree)
    sub.add_parser("stats").set_defaults(fn=cmd_stats)
    sub.add_parser("validate").set_defaults(fn=cmd_validate)
    s = sub.add_parser("export-csv"); s.add_argument("out"); s.set_defaults(fn=cmd_export_csv)

    a = ap.parse_args()
    if a.cmd != "init" and not os.path.exists(a.file):
        die(f"{a.file} غير موجود؛ ابدأ بأمر init.")
    a.fn(Clan(a.file), a)


if __name__ == "__main__":
    main()
