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


def shell(site, title, body, page):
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
</head>
<body>
<header class="top"><div class="wrap">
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
</body>
</html>
""" % (esc(title), esc(site["tagline"]), esc(title), esc(site["tagline"]),
       css_version(), esc(site["name"]), nav, body, esc(site["footer"]), css_version(), css_version())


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
<p>الألعاب الجاهزة الآن: %s. الباقي يُبنى واحداً واحداً، ولا يُنشر منه شيء قبل أن يُلعب فعلاً.</p>""" % (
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


if __name__ == "__main__":
    main()
