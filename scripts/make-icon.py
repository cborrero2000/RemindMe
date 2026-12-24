"""Draws every app icon in assets/. Run: python scripts/make-icon.py (needs Microsoft Edge and Pillow)."""
import subprocess, tempfile
from pathlib import Path
from PIL import Image

EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
ASSETS = Path(__file__).resolve().parent.parent / "assets"
BELL = "M512 214c-28 0-48 20-48 46v10c-98 22-162 106-162 212v104c0 34-16 58-40 84-26 28-8 62 28 62h444c36 0 54-34 28-62-24-26-40-50-40-84V482c0-106-64-190-162-212v-10c0-26-20-46-48-46z"
CLAPPER = "M440 752a76 76 0 0 0 144 0z"
CHECK = "M410 520l76 78 136-156"
DEFS = """<defs><g id="back"><rect x="-512" y="-512" width="2048" height="2048" fill="url(#bg)"/><rect x="-512" y="-512" width="2048" height="2048" fill="url(#cyan)"/><rect x="-512" y="-512" width="2048" height="2048" fill="url(#orange)"/></g>
<linearGradient id="bg" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1024" y2="1024"><stop offset="0" stop-color="#2A5BFF"/><stop offset=".5" stop-color="#6A2BFF"/><stop offset="1" stop-color="#E0309E"/></linearGradient>
<radialGradient id="cyan" gradientUnits="userSpaceOnUse" cx="225" cy="123" r="768"><stop offset="0" stop-color="#3FE0FF" stop-opacity=".85"/><stop offset="1" stop-color="#3FE0FF" stop-opacity="0"/></radialGradient>
<radialGradient id="orange" gradientUnits="userSpaceOnUse" cx="973" cy="1024" r="614"><stop offset="0" stop-color="#FF9A4D" stop-opacity=".95"/><stop offset="1" stop-color="#FF9A4D" stop-opacity="0"/></radialGradient>
<linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#DCD8FF"/></linearGradient>
<linearGradient id="dot" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFC24D"/><stop offset="1" stop-color="#FF4F6D"/></linearGradient>
<filter id="sh" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="30" stdDeviation="28" flood-color="#1A0650" flood-opacity=".5"/></filter>
<mask id="cut" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><rect width="1024" height="1024" fill="#fff"/><g transform="rotate(-10 512 500)"><path d="M410 520l76 78 136-156" fill="none" stroke="#000" stroke-width="66" stroke-linecap="round" stroke-linejoin="round"/></g><circle cx="722" cy="300" r="112" fill="#000"/></mask></defs>"""


def back(scale=1):
    return f'<use href="#back" transform="translate(512 512) scale({scale}) translate(-512 -512)"/>'


def mark(scale, mono=False):
    """The bell. `mono` is flat white with the check cut out, for icons Android tints itself."""
    if mono:
        art = f'<g mask="url(#cut)"><g transform="rotate(-10 512 500)" fill="#fff"><path d="{CLAPPER}"/><path d="{BELL}"/></g></g><circle cx="722" cy="300" r="82" fill="#fff"/>'
    else:
        art = f'''<g transform="rotate(-10 512 500)" filter="url(#sh)"><path d="{CLAPPER}" fill="url(#w)"/><path d="{BELL}" fill="url(#w)"/>
<path d="{CHECK}" fill="none" stroke="#5A2BF0" stroke-width="66" stroke-linecap="round" stroke-linejoin="round"/></g><circle cx="722" cy="300" r="82" fill="url(#dot)"/>'''
    return f'<g transform="translate(512 512) scale({scale}) translate(-522 -508)">{art}</g>'


def render(name, body, size=1024):
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        page, shot = Path(tmp, "i.html"), Path(tmp, "i.png")
        page.write_text(f'<style>*{{margin:0}}svg{{display:block}}</style><svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">{DEFS}{body}</svg>')
        subprocess.run([EDGE, "--headless", "--disable-gpu", "--hide-scrollbars", "--default-background-color=00000000", "--force-device-scale-factor=1",
                        f"--user-data-dir={tmp}/profile", "--window-size=1024,1024", f"--screenshot={shot}", page.as_uri()], capture_output=True, timeout=60)
        with Image.open(shot) as img:
            img.convert("RGBA").resize((size, size), Image.LANCZOS).save(ASSETS / name)


# Android shows only the middle 72 of an adaptive icon's 108 units.
ADAPTIVE = 72 / 108
render("icon.png", back() + mark(1.06))
render("adaptive-icon.png", mark(1.06 * ADAPTIVE))
render("adaptive-background.png", back(ADAPTIVE))
render("adaptive-monochrome.png", mark(1.06 * ADAPTIVE, mono=True))
render("splash-icon.png", mark(1.06))
render("favicon.png", back() + mark(1.25), 48)
render("notification-icon.png", mark(1.55, mono=True), 96)
