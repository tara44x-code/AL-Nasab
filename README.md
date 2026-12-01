<div align="center">

# 🔥 نَسَب · Nasab

**برنامج ويندوز لشجرة نسب القبائل والعشائر — بلمسة نار ونيون، ثنائي اللغة، وجاهز للطباعة حتى 16K**

**A fiery-neon, bilingual (Arabic / English) clan & family tree — interactive, offline, print-ready up to 16K**

**المطور: مهند سات لنك**<br>
[github.com/tara44x-code/AL-Nasab](https://github.com/tara44x-code/AL-Nasab)

🌐 **جرّبه الآن / Live demo:** [tara44x-code.github.io/AL-Nasab](https://tara44x-code.github.io/AL-Nasab/)

## ⬇️ تحميل البرنامج لويندوز

**[آخر إصدار من صفحة الإصدارات](https://github.com/tara44x-code/AL-Nasab/releases/latest)**

- `Nasab-Setup-x.y.z.exe` — برنامج التثبيت (مستحسن): يضيف اختصاراً على سطح المكتب وقائمة ابدأ.
- `Nasab-Portable-x.y.z.exe` — نسخة تعمل مباشرة بدون تثبيت.

> عند أول تشغيل قد يظهر تحذير ويندوز «Windows protected your PC» لأن البرنامج غير موقّع رقمياً بعد: اضغط **More info** ثم **Run anyway**.

![Nasab](docs/app-night.png)

## ✨ المزايا

- 🌳 **شجرة حقيقية:** جذع ولحاء وأغصان متدرّجة السُّمك وأغصان صغيرة، مثل الشجرة الطبيعية، بشكل «تاج» أو «طبقات».
- 🏕️ **خمسة مستويات:** قبيلة ← عشيرة ← فخذ ← بيت ← فرد، وتظهر القبائل والعشائر والأفخاذ والبيوت كأوسمة على الأغصان والأفراد كأوراق.
- 🍁 **17 شكلاً للورقة:** اللهب والجار والدردار والزان والكرز والبلوط والكينا والقيقب الحقلي والزعرور والبندق والبهشية وكستناء الحصان واللبلاب والغبيراء والبتولا الفضية والجميز والطقسوس، أو ورقتك الخاصة PNG.
- 🎨 **ألوان نيون:** لهب، سماوي، بنفسجي، أخضر، وردي، ذهبي، جليدي، أحمر، أزرق أو أي لون، أو ألوان طبيعية وخريفية، أو لون مختلف لكل فخذ. ويمكن تخصيص ورقة ولون لكل فرد أو لفرع كامل.
- 👤 **ملف كامل لكل فرد:** الصورة، اللقب، الولادة، الوفاة، الهاتف، المهنة، السكن، الأم، الزوجات، البنات، ملاحظات، وحقول إضافية تضيفها بنفسك. وتختار من الإعدادات الحقول التي تظهر.
- 🔒 **حماية ونسخ احتياطي:** كلمة مرور مع تشفير كامل للبيانات (AES-256)، ونسخة احتياطية تلقائية يومية (آخر 30 يوماً)، وتصدير واستيراد.
- 🖨️ **طباعة:** صورة PNG بدقة 4K / 8K / 12K / 16K أو أي حجم حتى 32000 بكسل (300 dpi)، وملف SVG للمطابع، و**كتاب النسب PDF** بفصل لكل وحدة.
- 🔍 بحث، وحساب صلة القرابة بين أي شخصين، وإحصاءات حسب الأجيال والوحدات، وتراجع وإعادة.
- 🌐 عربي / English.
- 💾 يبدأ فارغاً، ويُحفظ كل شيء تلقائياً على جهازك فقط.

<p align="center"><img src="docs/app-paper.png" width="49%"> <img src="docs/app-unit.png" width="49%"></p>

## 🌐 نسخة المتصفح

يمكن تجربة نفس البرنامج من المتصفح: [tara44x-code.github.io/AL-Nasab](https://tara44x-code.github.io/AL-Nasab/). البيانات فيها تُحفظ في المتصفح نفسه.

## 🛠️ للمطورين

```bash
cd desktop
npm install
npm start          # تشغيل البرنامج
npm run dist       # بناء ملفات exe لويندوز
```

كل دفعة إلى الفرع `main` تبني البرنامج تلقائياً عبر GitHub Actions وتنشره في صفحة الإصدارات.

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
desktop/                 برنامج ويندوز (Electron)
  main.js, preload.js    النافذة، الحفظ على الجهاز، النسخ الاحتياطي، الطباعة
  renderer/              واجهة البرنامج: الشجرة، الأوراق، الإعدادات، التصدير
  build/                 أيقونة البرنامج
app/index.html           النسخة الأولى (صفحة واحدة) التي تستخدمها أدوات سطر الأوامر
scripts/                 أدوات سطر الأوامر (clan.py وغيرها)
.github/workflows/       بناء البرنامج تلقائياً
```

## 🛣️ القادم

- [ ] سحب وإفلات الأفراد بين الأغصان
- [ ] توقيع رقمي للبرنامج لإزالة تحذير ويندوز
- [ ] استيراد الأسماء من ملف Excel
- [ ] نسخة للهاتف (أندرويد)

---

## English

Nasab is a Windows program (Electron) for tribe → clan → section → house → person lineages, drawn as a real organic tree with 17 leaf shapes, neon or natural colours, custom PNG leaves, full person profiles, AES-256 password lock, daily backups, and print exports (PNG up to 16K+, SVG, PDF lineage book). Download it from the [Releases page](https://github.com/tara44x-code/AL-Nasab/releases/latest).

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
