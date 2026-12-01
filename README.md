<div align="center">

# 🔥 نَسَب · Nasab

**شجرة العشيرة بلمسة نار ونيون — تفاعلية، ثنائية اللغة، وجاهزة للطباعة حتى 16K**

**A fiery-neon, bilingual (Arabic / English) clan & family tree — interactive, offline, print-ready up to 16K**

**المطور: مهند سات لنك**<br>
[github.com/tara44x-code/AL-Nasab](https://github.com/tara44x-code/AL-Nasab)

🌐 **جرّبه الآن / Live demo:** [tara44x-code.github.io/AL-Nasab](https://tara44x-code.github.io/AL-Nasab/)

![Nasab desktop](docs/desktop.png)

</div>

---

## ✨ المزايا

- 🌳 **شجرة حقيقية:** جذع وجذور وأغصان متوهجة، يكبر سُمك الغصن بكثرة الذرية، والجد المؤسس في الأسفل.
- 🔥 **نيون ناري:** توهج متحرك وشرر متطاير (ويمكن إيقافه لتخفيف الحمل على الهاتف).
- 🍁 **أوراق قابلة للتبديل:** غيّر ورقة أي شخص أو فرع كامل أو الشجرة كلها بصورة PNG من عندك.
- 🔍 **بحث ونسب:** ابحث عن أي اسم، واضغط عليه ليظهر نسبه الكامل ويضيء عمود نسبه حتى الجد.
- 🌐 **عربي / English:** الواجهة والأسماء بلغتين، مع عرض الاسم العربي أو الأجنبي أو كليهما.
- 🖨️ **طباعة عالية الدقة:** PNG بدقة 4K / 8K / 12K / 16K أو أي حجم (حتى 32000 بكسل، 300 dpi)، أو SVG بدقة غير محدودة للمطابع.
- 📱 **يعمل على الهاتف:** سحب وتكبير باللمس، ولوحة تفاصيل من أسفل الشاشة.
- 📴 **بلا خادم وبلا إنترنت:** صفحة HTML واحدة، والبيانات في ملف `clan.json` واحد.

<p align="center"><img src="docs/mobile-panel.png" width="300" alt="mobile"></p>

## 🚀 التشغيل

**على GitHub Pages:** من إعدادات المستودع ← Pages ← اختر الفرع `main` والمجلد `/ (root)`. ستفتح الشجرة التجريبية على الرابط tara44x-code.github.io/AL-Nasab، ومن القائمة ☰ ← «فتح ملف clan.json» تفتح شجرتك.

**على جهازك:**
```bash
python3 -m http.server      # ثم افتح http://localhost:8000
```

**صفحة واحدة لمشاركتها (البيانات والصور بداخلها):**
```bash
python3 scripts/render_tree.py examples/clan.json -o my-tree.html
```

## 🧰 أدوات سطر الأوامر

```bash
C="python3 scripts/clan.py -f clan.json"
$C init --name "عشيرة آل حسن" --name-en "Al-Hassan Clan" --root "حسن" --root-en Hassan
$C add-sons --father "حسن" --names "علي، محمد، أحمد" --names-en "Ali,Mohammed,Ahmed"
$C add-chain "مصطفى بن كريم بن علي بن حسن"
$C lineage "مصطفى"                 # مصطفى بن كريم بن علي بن حسن
$C relation "مصطفى" "منتظر"        # الجد المشترك وصلة القرابة
$C stats                           # الأجيال والأفخاذ
$C validate
python3 scripts/export_image.py my-tree.html -o tree-16k.png --size 15360   # يحتاج playwright + Chrome
```

## 🗂️ هيكل المشروع

```
app/index.html        البرنامج كله (HTML + CSS + JS في ملف واحد)
examples/clan.json    شجرة تجريبية
scripts/clan.py       إدارة البيانات: إضافة، تعديل، نسب، قرابة، إحصاءات
scripts/render_tree.py  يدمج clan.json والصور في صفحة واحدة
scripts/export_image.py تصدير PNG/SVG للطباعة
references/           بنية البيانات ومنهج كتابة سيرة العشيرة
SKILL.md              مهارة Claude لإدارة المشروع بالمحادثة
```

## 🛣️ القادم

- [ ] إضافة الأبناء وتعديل الأسماء من داخل الصفحة مباشرة
- [ ] قوالب أوراق جاهزة (ذهبي، زمردي، فضي…) وألوان ثيمات أخرى
- [ ] صور شخصية للأفراد داخل الورقة
- [ ] تصدير PDF بمقاسات الطباعة (A0 – A3)
- [ ] شجرة مقابلة لصفحة «سيرة العشيرة»

---

## English

Nasab draws a patrilineal clan tree (every person points to his father) as a glowing, fiery-neon tree. Everything lives in one `clan.json` file and one self-contained HTML app.

- Open `index.html` via GitHub Pages or any static server; load your own `clan.json` from the ☰ menu, or pass `?data=<url>`.
- Change any leaf to your own PNG (per person, per branch, or the whole tree). Changes are kept in the browser — use **Save data** to download the updated `clan.json`.
- Export print images at 4K / 8K / 12K / 16K or custom sizes (streamed, tiled PNG encoder — works even where the browser can't make a 16K canvas), or SVG for print shops.
- `scripts/clan.py` manages data from the command line (add, add-chain, edit, move, remove, find, lineage, relation, stats, validate, export-csv). `--lang en` prints lineage as "Ali son of Hassan".

Data format: see [`references/data-format.md`](references/data-format.md).

## 👤 المطور · Developer

**مهند سات لنك — Muhannad Sat Link**<br>
[github.com/tara44x-code/AL-Nasab](https://github.com/tara44x-code/AL-Nasab)

## License

MIT © مهند سات لنك (Muhannad Sat Link) — see [LICENSE](LICENSE).
