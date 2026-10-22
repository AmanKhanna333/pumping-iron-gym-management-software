"""
Regenerates the link-preview images and app icons in public/.
Only needed if the tagline, phone number or prices on the preview change.

    pip install playwright && python -m playwright install chromium
    python tools/make-images.py
"""
import pathlib
import tempfile
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
FONTS = ROOT / "node_modules" / "@fontsource"

font_css = f"""
@font-face {{ font-family: Oswald; font-weight: 700; src: url('{(FONTS / "oswald/files/oswald-latin-700-normal.woff2").as_uri()}'); }}
@font-face {{ font-family: Oswald; font-weight: 600; src: url('{(FONTS / "oswald/files/oswald-latin-600-normal.woff2").as_uri()}'); }}
@font-face {{ font-family: Mukta; font-weight: 500; src: url('{(FONTS / "mukta/files/mukta-latin-500-normal.woff2").as_uri()}'); }}
@font-face {{ font-family: Mukta; font-weight: 700; src: url('{(FONTS / "mukta/files/mukta-latin-700-normal.woff2").as_uri()}'); }}
@font-face {{ font-family: Mukta; font-weight: 500; src: url('{(FONTS / "mukta/files/mukta-devanagari-500-normal.woff2").as_uri()}'); unicode-range: U+0900-097F, U+1CD0-1CF9, U+200C-200D, U+20A8, U+20B9, U+25CC, U+A830-A839, U+A8E0-A8FF; }}
@font-face {{ font-family: Mukta; font-weight: 700; src: url('{(FONTS / "mukta/files/mukta-devanagari-700-normal.woff2").as_uri()}'); unicode-range: U+0900-097F, U+1CD0-1CF9, U+200C-200D, U+20A8, U+20B9, U+25CC, U+A830-A839, U+A8E0-A8FF; }}
"""

barbell = """
<svg viewBox="0 0 64 64" width="{s}" height="{s}"><g fill="#F5B700">
<rect x="7" y="22" width="7" height="20" rx="2"/><rect x="15" y="16" width="8" height="32" rx="2"/>
<rect x="41" y="16" width="8" height="32" rx="2"/><rect x="50" y="22" width="7" height="20" rx="2"/>
<rect x="23" y="29" width="18" height="6" rx="1"/></g></svg>
"""

def og_html(lang: str) -> str:
    if lang == "en":
        title = 'Join the<br><span class="y">Iron Tribe</span>'
        line = "Strength · Cardio · Calisthenics — three floors near Bhagat Singh Circle, Pilani"
        facts = ["₹75 trial day", "No admission fee", "WhatsApp 8003679008"]
        title_css = "font-family: Oswald; font-size: 128px; line-height: .95; text-transform: uppercase;"
    else:
        title = 'आयरन ट्राइब<br><span class="y">का हिस्सा बनिए</span>'
        line = "स्ट्रेंथ · कार्डियो · कैलिस्थेनिक्स — भगत सिंह सर्किल, पिलानी के पास तीन मंज़िलें"
        facts = ["₹75 में ट्रायल डे", "कोई एडमिशन फीस नहीं", "व्हाट्सऐप 8003679008"]
        title_css = "font-family: Mukta; font-weight: 700; font-size: 104px; line-height: 1.12;"
    chips = "".join(f'<span class="chip">{f}</span>' for f in facts)
    return f"""<!doctype html><html><head><meta charset="utf-8"><style>{font_css}
    * {{ margin: 0; box-sizing: border-box; }}
    body {{ width: 1200px; height: 630px; background: #111; color: #F3EEE6; font-family: Mukta; overflow: hidden; }}
    .wrap {{ position: relative; height: 100%; padding: 64px 72px; display: flex; flex-direction: column; justify-content: space-between; }}
    .brand {{ display: flex; align-items: center; gap: 16px; font-family: Oswald; font-weight: 700; font-size: 30px; letter-spacing: 3px; }}
    h1 {{ {title_css} font-weight: 700; }}
    .y {{ color: #F5B700; }}
    p {{ font-size: 30px; color: #CFC8BC; font-weight: 500; }}
    .chips {{ display: flex; gap: 14px; margin-top: 22px; }}
    .chip {{ padding: 8px 20px; border: 2px solid #3A3A3A; border-radius: 999px; font-size: 26px; font-weight: 700; color: #F3EEE6; }}
    .chip:first-child {{ background: #F5B700; border-color: #F5B700; color: #111; }}
    .bar {{ position: absolute; right: 0; top: 0; bottom: 0; width: 18px; background: #F5B700; }}
    </style></head><body><div class="wrap">
      <div class="brand">{barbell.format(s=52)} PUMPING IRON GYM</div>
      <div><h1>{title}</h1></div>
      <div><p>{line}</p><div class="chips">{chips}</div></div>
      <div class="bar"></div>
    </div></body></html>"""

def icon_html(size: int) -> str:
    return f"""<!doctype html><html><head><style>* {{ margin:0 }} body {{ width:{size}px; height:{size}px; background:#111; display:flex; align-items:center; justify-content:center; }}</style></head>
    <body>{barbell.format(s=int(size * 0.92))}</body></html>"""

with sync_playwright() as p:
    browser = p.chromium.launch()
    for lang, name in [("en", "og-image.png"), ("hi", "og-image-hi.png")]:
        page = browser.new_page(viewport={"width": 1200, "height": 630})
        # Load from a file (not set_content) so the local font files are allowed to load.
        with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False, encoding="utf-8") as f:
            f.write(og_html(lang))
        page.goto(pathlib.Path(f.name).as_uri(), wait_until="networkidle")
        page.evaluate("document.fonts.ready")
        page.wait_for_timeout(300)
        page.screenshot(path=str(PUBLIC / name))
        page.close()
    for size, name in [(180, "apple-touch-icon.png"), (32, "favicon-32.png"), (512, "icon-512.png")]:
        page = browser.new_page(viewport={"width": size, "height": size})
        page.set_content(icon_html(size))
        page.screenshot(path=str(PUBLIC / name))
        page.close()
    browser.close()
print("Images written to", PUBLIC)
