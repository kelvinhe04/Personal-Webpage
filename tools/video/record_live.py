"""Records the longer project clips in real time, at the site's own pace.

    python tools/video/record_live.py aula assets/video/aula.mp4 [first_frame.png]

record_clip.py takes one picture per step, so anything that animates by itself
comes out uneven. Here the screen is captured while it runs (Chrome's
screencast) and resampled to a steady 24 fps, then played SPEED times faster:
every part of a clip keeps the same proportion to the others.
Same 944x590 screen as the thumbnails. Needs playwright, Pillow and ffmpeg.
"""
import base64
import io
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

VIEW = {"width": 1280, "height": 800}
SIZE = (944, 590)
FPS = 24
FADE = 12  # frames blended into the first one, so the loop has no jump
PAGES = "https://kelvinhe04.github.io/"

CURSOR_JS = """() => {
    const c = document.createElement('div');
    c.id = 'rec-cursor';
    c.style.cssText = 'position:fixed;left:-60px;top:-60px;z-index:2147483647;pointer-events:none;width:26px;height:26px';
    c.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2l16 9.5-7 1.6L9.6 20z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    document.body.appendChild(c);
    addEventListener('pointermove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
}"""

# a scroll of constant speed, run by the page's own frames
GLIDE_JS = """([to, speed]) => new Promise((done) => {
    const from = scrollY, ms = Math.abs(to - from) / speed * 1000, t0 = performance.now();
    const step = (now) => {
        const t = ms ? Math.min(1, (now - t0) / ms) : 1;
        scrollTo({ top: from + (to - from) * t, behavior: 'instant' });
        t < 1 ? requestAnimationFrame(step) : done();
    };
    requestAnimationFrame(step);
})"""


class Tape:
    def __init__(self, page):
        self.page = page
        self.frames = []  # (timestamp, jpeg bytes)
        self.cdp = page.context.new_cdp_session(page)
        self.cdp.on("Page.screencastFrame", self._frame)
        self.x, self.y = 1100, 720
        self.stopped = None

    def _frame(self, event):
        if self.stopped:  # a late frame: the browser may already be closing
            return
        self.frames.append((event["metadata"]["timestamp"], base64.b64decode(event["data"])))
        self.cdp.send("Page.screencastFrameAck", {"sessionId": event["sessionId"]})

    def start(self):
        self.cdp.send("Page.startScreencast", {
            "format": "jpeg", "quality": 92,
            "maxWidth": VIEW["width"], "maxHeight": VIEW["height"],
        })
        self.started = time.time()

    def stop(self):
        self.stopped = time.time()
        self.cdp.send("Page.stopScreencast")

    def wait(self, seconds):
        self.page.wait_for_timeout(seconds * 1000)

    def move(self, x, y, seconds):
        x0, y0, t0 = self.x, self.y, time.time()
        while True:
            t = min(1, (time.time() - t0) / seconds)
            e = t * t * (3 - 2 * t)
            self.page.mouse.move(x0 + (x - x0) * e, y0 + (y - y0) * e)
            self.page.wait_for_timeout(16)
            if t == 1:
                break
        self.x, self.y = x, y

    def click(self, locator, travel=1.0):
        box = locator.bounding_box()
        self.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2, travel)
        self.wait(0.2)
        self.page.mouse.click(self.x, self.y)

    def glide(self, to, speed):
        self.page.evaluate(GLIDE_JS, [to, speed])

    def bottom(self):
        return self.page.evaluate("document.documentElement.scrollHeight - innerHeight")


def visit(page, name, wait):
    page.goto(PAGES + name + "/", wait_until="load", timeout=120000)
    page.wait_for_timeout(wait * 1000)


def to_the_end(name, speed):
    """The whole page, top to bottom, at one slow and even pace."""

    def record(page, tape):
        visit(page, name, 14)
        tape.start()
        tape.wait(2.5)
        tape.glide(tape.bottom(), speed)
        tape.wait(2.5)

    return record


def kh04(page, tape):
    visit(page, "kh04", 12)
    page.evaluate(CURSOR_JS)
    tape.start()
    tape.wait(0.5)
    # quick zigzag over the face: down from the crown to the chin, then back up
    down = [(470 if i % 2 == 0 else 810, 90 + i * 55) for i in range(8)]
    tape.move(*down[0], 0.3)
    for x, y in down[1:] + down[::-1][1:]:
        tape.move(x, y, 0.22)
    tape.move(1330, 760, 0.3)
    tape.glide(tape.bottom(), 1900)
    tape.wait(0.6)


def loveo(page, tape):
    visit(page, "lo-veo", 4)
    # the trailer comes up once YouTube has hidden its controls
    page.locator(".fondo-video.asoma").wait_for(timeout=60000)
    page.wait_for_timeout(2500)
    tape.start()
    tape.wait(6)
    tape.glide(3200, 420)
    tape.wait(2)


def globe(page, tape):
    visit(page, "vuelta-al-mundo", 14)
    page.evaluate(CURSOR_JS)
    tape.start()
    tape.wait(1.5)
    tape.click(page.get_by_text("Día y noche en vivo").first)
    tape.wait(3)
    tape.move(820, 420, 0.8)
    page.mouse.down()
    tape.move(400, 440, 3.5)
    page.mouse.up()
    tape.wait(2.5)
    box = page.get_by_placeholder("Busca un país", exact=False)
    tape.click(box)
    for ch in "Panamá":
        page.keyboard.type(ch)
        tape.wait(0.15)
    tape.wait(0.6)
    page.keyboard.press("Enter")
    tape.wait(6)


# a choice of its fifty figures, each held until the balls have built it
BALLS = ["bolitas", "ciudad", "nube", "zoro", "serpiente", "tigre", "eiffel", "tokio", "galaxia", "estudio"]


def balls(page, tape):
    visit(page, "cien-mil-bolitas", 8)
    jump = "id => scrollTo({top: document.getElementById(id).offsetTop, behavior: 'instant'})"
    for section in BALLS:  # fetch every model before the tape runs
        page.evaluate(jump, section)
        page.wait_for_timeout(1500)
    page.evaluate(jump, BALLS[0])
    page.wait_for_timeout(5000)
    tape.start()
    tape.wait(3)
    for section in BALLS[1:]:
        page.evaluate(jump, section)
        tape.wait(4)


SITES = {
    "kh04": kh04,
    "loveo": loveo,
    "globo": globe,
    "bolitas": balls,
    "mclaren": to_the_end("mclaren-765lt", 520),
    "trama": to_the_end("trama-350", 480),
    "aula": to_the_end("aula-f75", 450),
}


# how much faster than life each clip plays (kh04 is paced in its own recipe)
SPEED = {"loveo": 2, "globo": 2.5, "bolitas": 3, "mclaren": 4, "trama": 4, "aula": 4}


def main():
    name, out = sys.argv[1], Path(sys.argv[2])
    with sync_playwright() as p:
        browser = p.chromium.launch(
            channel="chromium", headless=True,
            args=["--ignore-gpu-blocklist", "--enable-gpu", "--use-angle=d3d11",
                  "--autoplay-policy=no-user-gesture-required"],
        )
        page = browser.new_page(viewport=VIEW, locale="es-PA", color_scheme="dark" if name == "loveo" else "light")
        tape = Tape(page)
        SITES[name](page, tape)
        tape.stop()
        browser.close()

    folder = Path(tempfile.mkdtemp(prefix="live_"))
    start = tape.frames[0][0]
    speed = SPEED.get(name, 1)
    total = int((tape.stopped - tape.started) / speed * FPS)
    at = 0
    first = None
    for n in range(total):
        while at + 1 < len(tape.frames) and tape.frames[at + 1][0] <= start + n / FPS * speed:
            at += 1
        image = Image.open(io.BytesIO(tape.frames[at][1])).convert("RGB")
        if first is None:
            first = image
        if n >= total - FADE:
            image = Image.blend(image, first, (n - (total - FADE) + 1) / FADE)
        image.resize(SIZE, Image.LANCZOS).save(folder / f"f{n:05d}.jpg", quality=94)
    if len(sys.argv) > 3:
        first.save(sys.argv[3])

    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-framerate", str(FPS), "-i", str(folder / "f%05d.jpg"),
         "-c:v", "libx264", "-profile:v", "main", "-pix_fmt", "yuv420p", "-crf", "30",
         "-preset", "slow", "-movflags", "+faststart", "-an", str(out)],
        check=True,
    )
    shutil.rmtree(folder, ignore_errors=True)
    print(name, f"{total / FPS:.1f}s", f"captured {len(tape.frames) / (total / FPS):.0f} fps",
          out.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
