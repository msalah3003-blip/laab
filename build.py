# --- ad units (Adsterra + Monetag only: these sites carry no AdSense) ---
_AD_MT = "<script>(function(s){s.dataset.zone='%s',s.src='https://nap5k.com/tag.min.js'})" \
         "([document.documentElement, document.body].filter(Boolean).pop().appendChild(document.createElement('script')))</script>"
AD_HEAD = (_AD_MT % "12515460") + (_AD_MT % "12515464")
AD_END = (_AD_MT % "12515465") + (_AD_MT % "12515466")
AD_BANNER = ('<div class="ad-slot ad-slot-a" data-ad-slot="a" style="text-align:center;margin:18px 0;'
             'overflow:hidden;min-height:90px"><script>atOptions = { \'key\' : \'8ea432186d9eb9fa57b73ae557cb0fe2\', '
             '\'format\' : \'iframe\', \'height\' : 90, \'width\' : 728, \'params\' : {} };</script>'
             '<script data-cfasync="false" src="https://bauval.org/22/8ea432186d9eb9fa57b73ae557cb0fe2"></script></div>')
AD_BOX = ('<div class="ad-slot ad-slot-b" data-ad-slot="b" style="text-align:center;margin:18px 0;'
          'overflow:hidden;min-height:250px"><script>atOptions = { \'key\' : \'8447dd9fe112fc63f9d6cfebd56a6566\', '
          '\'format\' : \'iframe\', \'height\' : 250, \'width\' : 300, \'params\' : {} };</script>'
          '<script data-cfasync="false" src="https://bauval.org/22/8447dd9fe112fc63f9d6cfebd56a6566"></script></div>')


def with_ads(html):
    """3 Adsterra units + 4 Monetag tags per page. Never AdSense: one network per page."""
    if not html or "atOptions" in html:
        return html
    html = html.replace("</head>", AD_HEAD + "\n</head>", 1)
    return html.replace("</body>", AD_BANNER + AD_BOX + AD_BANNER + AD_END + "\n</body>", 1)

# --- end ad units ---
#!/usr/bin/env python3
"""بناء صفحات موقع لعب من ملفات المحتوى.

القاعدة: المحتوى في content/*.json، والبناء هنا، وعزل النصوص اللاتينية والأرقام
داخل العربية يُطبَّق في وقت البناء (U+2068 / U+2069) لا في المتصفح.
المخرجات في dist/ فقط؛ لا شيء يُكتب في المصدر.
"""
import hashlib
import html
import json
import os
import re
import shutil

ROOT = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.join(ROOT, "dist")
LRI, PDI = "\u2068", "\u2069"

# الأرقام والكلمات اللاتينية تُعزل حتى لا يقلبها اتجاه النص العربي
LATIN = "A-Za-z\u00C0-\u024F\u1E00-\u1EFF"
ISO_RE = re.compile(r"([%s][%s0-9 .,:/&\-']*(?: ?\([%s0-9 .,:/&'\-]*\))?|[0-9]+(?:[.,:][0-9]+)*)" % (LATIN, LATIN, LATIN))


def iso(text):
    """يعزل المقاطع اللاتينية والأرقام داخل نص عربي."""
    def wrap(m):
        run = m.group(0)
        core = run.rstrip(" ")
        return LRI + core + PDI + run[len(core):]
    return ISO_RE.sub(wrap, text)


def esc(text):
    return html.escape(iso(text), quote=False)


def load(name):
    with open(os.path.join(ROOT, "content", name + ".json"), encoding="utf-8") as f:
        return json.load(f)


def css_version():
    """بصمة قصيرة لملفات الأنماط والسكربتات حتى لا يخدم المتصفح نسخة قديمة."""
    h = hashlib.sha1()
    for name in ("style.css", "js/engine.js", "js/ui.js"):
        with open(os.path.join(ROOT, name), "rb") as f:
            h.update(f.read())
    return h.hexdigest()[:8]


SITE = "https://msalah3003-blip.github.io/laab/"
# بصمة i18n.js في مستودع الصفحات؛ تتغير لما يتغير الملف نفسه
I18N_SRC = "https://msalah3003-blip.github.io/i18n.js?v=7443d7a2"
# شريط اللغة: نفس العلامة التي يكتبها مولّد الترجمة، عشان البناء يعيد إنتاجها
LANG_BAR = (
    '<nav class="ow-lang" aria-label="Language" dir="rtl" style="padding:10px 16px;'
    'font:14px/1.6 system-ui,sans-serif;text-align:center;background:#eef3f5;color:#1a1a1a;'
    'border-bottom:1px solid #dbe4e8"><span class="ow-lang-on" aria-current="true" '
    'style="font-weight:700">العربية</span> · '
    '<a href="%s?lang=en" hreflang="en" lang="en">English</a></nav>'
)

# شريط اللغة لما مفيش نسخة إنجليزية: يقولها صريح بدل ما يسيب الصفحة من غير شريط
LANG_BAR_NO_EN = (
    '<nav class="ow-lang" aria-label="Language" dir="rtl" style="padding:10px 16px;'
    'font:14px/1.6 system-ui,sans-serif;text-align:center;background:#eef3f5;color:#1a1a1a;'
    'border-bottom:1px solid #dbe4e8"><span class="ow-lang-on" aria-current="true" '
    'style="font-weight:700">العربية</span> · '
    '<span style="color:#5a6b70">النسخة الإنجليزية لسه مش موجودة</span></nav>'
)


def lang_layer(page):
    """طبقة اللغة لصفحة واحدة: canonical دايماً، وhreflang وشريط وسكربت لو فيه نسخة إنجليزية.

    وجود النسخة بيتعرّف من en/<name> في المستودع، فالبناء يعيد إنتاج الطبقة نفسها
    بدل ما يمسحها أول ما حد يعيد توليد الصفحات.
    """
    name = "index.html" if page == "index" else page + ".html"
    ar = SITE + ("" if name == "index.html" else name)
    en = SITE + "en/" + ("" if name == "index.html" else name)
    has_en = os.path.exists(os.path.join(ROOT, "en", name))
    head = ['<link rel="canonical" href="%s">' % ar]
    if has_en:
        head = [
            '<link rel="alternate" hreflang="ar" href="%s">' % ar,
            '<link rel="alternate" hreflang="en" href="%s">' % en,
            '<link rel="alternate" hreflang="x-default" href="%s">' % ar,
        ] + head
    if not has_en:
        head = [
            '<link rel="alternate" hreflang="ar" href="%s">' % ar,
            '<link rel="alternate" hreflang="x-default" href="%s">' % ar,
        ] + head
    return "\n".join(head), (LANG_BAR % en if has_en else LANG_BAR_NO_EN), (
        '<script src="%s" defer></script>' % I18N_SRC if has_en else "")


def shell(site, title, body, page):
    head_lang, bar, script = lang_layer(page)
    bar = (bar + "\n") if bar else ""
    script = (script + "\n") if script else ""
    nav = "".join(
        '<a href="%s">%s</a>' % (c["slug"] + ".html", esc(c["title"]))
        for c in site["cards"] if c["live"]
    )
    return """<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>%s</title>
<meta name="description" content="%s">
<meta property="og:title" content="%s">
<meta property="og:description" content="%s">
<meta property="og:type" content="website">
<meta property="og:image" content="assets/brand/header-dark-1500.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#FAF6EC">
<link rel="icon" href="assets/brand/favicon.svg" type="image/svg+xml">
<link rel="icon" href="assets/brand/favicon-32.png" sizes="32x32" type="image/png">
<link rel="icon" href="assets/brand/favicon-192.png" sizes="192x192" type="image/png">
<link rel="apple-touch-icon" href="assets/brand/favicon-180.png">
<link rel="stylesheet" href="style.css?v=%s">
%s
</head>
<body>
%s<header class="top"><div class="wrap">
  <a class="brand" href="index.html">%s<span>.</span></a>
  <nav class="top-nav">%s<a href="https://msalah3003-blip.github.io/">كل المواقع</a></nav>
</div></header>
<main class="wrap">
%s
</main>
<footer><div class="wrap">%s<p class="legal"><a href="about.html">من نحن</a> · <a href="privacy.html">الخصوصية</a> · <a href="disclaimer.html">تنبيه الاستخدام</a></p></div></footer>
<div class="ow-network">
  <div class="ow-name">عالم واحد</div>
  <div class="ow-en">ONE WORLD</div>
  <div class="ow-links"><a href="https://msalah3003-blip.github.io/">كل المواقع</a> · <a href="https://msalah3003-blip.github.io/about/">من نحن</a> · <a href="https://msalah3003-blip.github.io/#channels">القنوات</a> · <a href="https://msalah3003-blip.github.io/#blogs">المدونات</a></div>
  <div class="ow-note">مواقع وقنوات تشرح العلوم والتاريخ والقصص واللغة والتقنية ببساطة، وكل رقم فيه مصدره.</div>
</div>
<script src="js/engine.js?v=%s"></script>
<script src="js/ui.js?v=%s"></script>
%s</body>
</html>
""" % (esc(title), esc(site["tagline"]), esc(title), esc(site["tagline"]),
       css_version(), head_lang, bar, esc(site["name"]), nav, body, esc(site["footer"]),
       css_version(), css_version(), script)


def index_page(site):
    cards = []
    for c in site["cards"]:
        tag = '<span class="tag">جاهزة للعب</span>' if c["live"] else '<span class="tag">قريباً</span>'
        inner = "<h2>%s%s</h2><p>%s</p>" % (esc(c["title"]), tag, esc(c["desc"]))
        if c["live"]:
            cards.append('<a class="card" href="%s.html">%s</a>' % (c["slug"], inner))
        else:
            cards.append('<div class="card soon">%s</div>' % inner)
    body = """<h1>%s</h1>
<p class="lead">%s</p>
%s
<p>كل لعبة على الصفحة دي جاهزة للعب دلوقتي: %s. ما بننشرش لعبة قبل ما تتلعب فعلاً.</p>""" % (
        esc(site["name"]), esc(site["intro"]), '<div class="cards">%s</div>' % "".join(cards),
        esc("، ".join(c["title"] for c in site["cards"] if c["live"])))
    return shell(site, "%s — %s" % (site["name"], site["tagline"]), body, "index")


def game_page(site, data, slug):
    secs = "".join(
        "<h2>%s</h2>%s" % (esc(s["h"]), "".join("<p>%s</p>" % esc(p) for p in s["paras"]))
        for s in data["sections"]
    )
    if slug == "taawla":
        game = """<div class="panel" data-game="taawla">
  <div class="row">
    <button class="btn primary" data-roll type="button">ارمِ النرد</button>
    <button class="btn" data-new type="button">لعبة جديدة</button>
    <button class="btn" data-level type="button">الخصم: مبتدئ</button>
    <button class="btn small" data-flip type="button">اتجاه اللوحة: من اليمين</button>
  </div>
  <div class="dice" data-dice></div>
  <div class="moves" data-moves></div>
  <p class="status" data-status role="status"></p>
  <p class="off" data-off></p>
  <div class="board mt" data-board data-flip="0"></div>
</div>"""
    elif slug == "damma":
        game = """<div class="panel" data-game="dama">
  <div class="row">
    <button class="btn" data-new type="button">لعبة جديدة</button>
    <button class="btn" data-level type="button">الخصم: مبتدئ</button>
    <button class="btn small" data-flip type="button">اتجاه اللوحة: من الأسفل</button>
  </div>
  <p class="status" data-status role="status"></p>
  <p class="off" data-log></p>
  <div class="moves" data-moves></div>
  <div class="dama" data-board dir="ltr"></div>
  <p class="off" data-score></p>
  <p class="off">لوحة المفاتيح: Tab للتنقل بين النقلات وEnter للاختيار، والأسهم للتنقل بينها. الخانات للعرض فقط، والنقل بالأزرار لا بالخانات.</p>
</div>"""
    elif slug == "senet":
        game = """<div class="panel" data-game="senet">
  <div class="row">
    <button class="btn primary" data-roll type="button">ارمِ العصي</button>
    <button class="btn" data-new type="button">لعبة جديدة</button>
    <button class="btn" data-level type="button">الخصم: مبتدئ</button>
    <button class="btn small" data-flip type="button">اتجاه اللوحة: من اليسار</button>
  </div>
  <div class="sticks" data-sticks></div>
  <p class="off">الدائرة الفاتحة قطعتك، والداكنة قطعة الخصم. البيوت الذهبية هي البيوت المزخرفة: 15 و26 إلى 30.</p>
  <div class="moves" data-moves></div>
  <p class="status" data-status role="status"></p>
  <p class="off" data-log></p>
  <div class="senet" data-board dir="ltr"></div>
  <p class="off" data-score></p>
  <p class="off">لوحة المفاتيح: Tab للتنقل بين الأزرار وEnter للاختيار، والأسهم للتنقل بين النقلات. الخانات نفسها للعرض فقط، والنقل بالأزرار لا بالخانات.</p>
</div>"""
    elif slug == "nim":
        game = """<div class="panel" data-game="nim">
  <div class="row">
    <button class="btn" data-new type="button">لعبة جديدة</button>
    <button class="btn" data-who type="button">يبدأ: أنت</button>
    <button class="btn small" data-hint type="button">اقترح نقلة</button>
  </div>
  <p class="status" data-status role="status"></p>
  <p class="off" data-log></p>
  <div class="heaps" data-heaps></div>
  <p class="hintbox" data-hintbox></p>
</div>"""
    elif slug == "mancala":
        game = """<div class="panel" data-game="kalah">
  <div class="row">
    <button class="btn" data-new type="button">لعبة جديدة</button>
    <button class="btn" data-level type="button">الخصم: مبتدئ</button>
    <button class="btn small" data-flip type="button">اتجاه اللوحة: عكس الساعة</button>
  </div>
  <p class="status" data-status role="status"></p>
  <p class="off" data-log></p>
  <div class="kalah" data-board dir="ltr"></div>
</div>"""
    else:
        game = """<div class="panel" data-game="fifteen">
  <div class="grid15" data-grid></div>
  <div class="row mt">
    <button class="btn primary" data-new type="button">اخلط المربعات</button>
  </div>
  <p class="status" data-status></p>
  <p class="off" data-moves></p>
  <p class="off">بلوحة المفاتيح: Tab للتنقل وEnter أو Space للتحريك، أو الأسهم لتحريك المربع في اتجاهها.</p>
</div>"""
    frames = json.dumps(data["example"]["frames"], ensure_ascii=False)
    frames_attr = html.escape(frames, quote=True)
    example = """<h2>%s</h2>
<div class="panel" data-example data-kind="%s" data-frames="%s">
  <div data-frame></div>
  <p class="example-text" data-example-text></p>
  <div class="example-actions">
    <button class="btn small" data-prev type="button">السابق</button>
    <button class="btn small primary" data-next type="button">التالي</button>
  </div>
</div>""" % (esc(data["example"]["title"]), data["example"]["kind"], frames_attr)
    srcs = data.get("sources") or [data["source"]]
    source = "".join("""<p class="source">المصدر: <a href="%s" rel="noopener">%s</a> — %s. %s</p>""" % (
        html.escape(s["url"]), esc(s["title"]), esc(s["read"]), esc(s["note"])) for s in srcs)
    body = '<h1>%s</h1>\n<p class="lead">%s</p>\n%s\n%s\n%s\n%s' % (
        esc(data["title"]), esc(data["lead"]), game, example, secs, source)
    return shell(site, "%s — %s" % (data["title"], site["name"]), body, slug)


def legal_page(site, key, data):
    secs = "".join(
        "<h2>%s</h2>%s" % (esc(x["h"]), "".join("<p>%s</p>" % esc(p) for p in x["paras"]))
        for x in data["sections"]
    )
    body = '<h1>%s</h1>\n<p class="lead">%s</p>\n%s' % (esc(data["title"]), esc(data["lead"]), secs)
    return shell(site, "%s — %s" % (data["title"], site["name"]), body, key)


def sitemap(site, extra, today):
    urls = ["index.html"] + [c["slug"] + ".html" for c in site["cards"] if c["live"]] + extra
    items = "".join(
        "<url><loc>https://msalah3003-blip.github.io/laab/%s</loc><lastmod>%s</lastmod></url>" % (u, today)
        for u in urls
    )
    return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">%s</urlset>\n' % items


def main():
    site = load("site")
    os.makedirs(DIST, exist_ok=True)
    pages = {"index.html": index_page(site)}
    for c in site["cards"]:
        if c["live"]:
            content = {"mancala": "mancala"}.get(c["slug"], c["slug"])
            pages[c["slug"] + ".html"] = game_page(site, load(content), c["slug"])
    legal = load("legal")
    for key in ("about", "privacy", "disclaimer"):
        pages[key + ".html"] = legal_page(site, key, legal[key])
    for name, content in pages.items():
        with open(os.path.join(DIST, name), "w", encoding="utf-8") as f:
            f.write(content)
        print("built", name, len(content), "bytes")
    # حارس: أي صفحة تطلع من غير canonical، أو فيها نسخة إنجليزية في المستودع
    # من غير شريط/سكربت i18n، البناء يفشل بدل ما ينشر صفحات ناقصة
    missing = []
    for name, content in pages.items():
        if 'rel="canonical"' not in content:
            missing.append(name + ": canonical")
        if os.path.exists(os.path.join(ROOT, "en", name)):
            for token, label in (('class="ow-lang"', "ow-lang bar"),
                                 ('hreflang="x-default"', "hreflang"),
                                 ("i18n.js", "i18n.js script")):
                if token not in content:
                    missing.append("%s: %s" % (name, label))
    if missing:
        raise SystemExit("lang layer missing -> " + "; ".join(missing))
    mirrors = [n for n in pages if os.path.exists(os.path.join(ROOT, "en", n))]
    print("lang layer ok:", len(pages), "pages with canonical,", len(mirrors), "with English mirror")
    for name in ("style.css",):
        shutil.copy(os.path.join(ROOT, name), os.path.join(DIST, name))
        print("copied", name)
    src_assets = os.path.join(ROOT, "assets")
    if os.path.isdir(src_assets):
        shutil.copytree(src_assets, os.path.join(DIST, "assets"), dirs_exist_ok=True)
        print("copied assets/")
    os.makedirs(os.path.join(DIST, "js"), exist_ok=True)
    for name in ("engine.js", "ui.js"):
        shutil.copy(os.path.join(ROOT, "js", name), os.path.join(DIST, "js", name))
        print("copied js/" + name)
    today = __import__("datetime").date.today().isoformat()
    with open(os.path.join(DIST, "sitemap.xml"), "w", encoding="utf-8") as f:
        f.write(sitemap(site, ["about.html", "privacy.html", "disclaimer.html"], today))
    print("built sitemap.xml")


# re-emit every page through with_ads() so the ad units cannot be dropped by a rebuild
_orig_page_fn = shell


def shell(*a, **k):
    return with_ads(_orig_page_fn(*a, **k))


if __name__ == "__main__":
    main()
