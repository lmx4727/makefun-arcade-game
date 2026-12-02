"""VOID HARVEST play-test + screenshots.

Serves game/ on localhost, loads the page in headless Chromium, plays it
with real keyboard/mouse input, asserts zero console errors, and takes the
four screenshots from shots.json into screenshots/ (1280x720 JPEG, q85).
Also takes a live-play frame and a small-viewport frame to /tmp for review.
"""
import json
import os
import subprocess
import sys
import time
import urllib.request

from playwright.sync_api import sync_playwright

WORK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GAME = os.path.join(WORK, "game")
SHOTS = os.path.join(WORK, "shots.json")
OUT = os.path.join(WORK, "screenshots")
PORT = 8123
BASE = f"http://localhost:{PORT}"


def wait_for_server(url, timeout=20):
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            urllib.request.urlopen(url, timeout=2)
            return True
        except Exception:
            time.sleep(0.5)
    return False


def main():
    os.makedirs(OUT, exist_ok=True)
    with open(SHOTS) as f:
        shots = json.load(f)

    server = subprocess.Popen(
        ["node", "serve.ts", "--port", str(PORT)],
        cwd=WORK, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    try:
        assert wait_for_server(BASE + "/index.html"), "server did not come up"
        errors = []
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page(viewport={"width": 1280, "height": 720})
            page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: errors.append(str(e)))

            # 1. Live play: title -> start -> fly, shoot, dash.
            page.goto(BASE + "/index.html?seed=1")
            page.wait_for_timeout(800)
            page.keyboard.press("Enter")
            page.wait_for_timeout(500)
            page.mouse.move(900, 300)
            page.mouse.down()
            page.keyboard.down("KeyD")
            page.wait_for_timeout(1200)
            page.keyboard.up("KeyD")
            page.keyboard.down("KeyW")
            page.wait_for_timeout(800)
            page.keyboard.press("Space")  # dash
            page.wait_for_timeout(1500)
            page.mouse.up()
            page.keyboard.up("KeyW")
            state = page.evaluate("""() => {
                const s = window.__shotReady;
                return { shotReady: s };
            }""")
            page.screenshot(path="/tmp/live-play.png")
            print("live play frame -> /tmp/live-play.png")

            # 2. Small viewport HUD check.
            page.set_viewport_size({"width": 900, "height": 600})
            page.goto(BASE + "/index.html?shot=play&seed=1")
            page.wait_for_function("window.__shotReady === true", timeout=15000)
            page.screenshot(path="/tmp/small-viewport.png")
            print("small viewport -> /tmp/small-viewport.png")
            page.set_viewport_size({"width": 1280, "height": 720})

            # 3. The four staged shots.
            for shot in shots:
                page.goto(BASE + "/index.html" + shot["query"])
                page.wait_for_function("window.__shotReady === true", timeout=20000)
                path = os.path.join(OUT, shot["name"])
                page.screenshot(path=path, type="jpeg", quality=85)
                size = os.path.getsize(path)
                print(f"{shot['name']}: {size} bytes (limit 262144)")
                assert size <= 262144, f"{shot['name']} over the 256 KiB cap"
            browser.close()

        print("console errors:", errors if errors else "none")
        assert not errors, f"console errors: {errors}"
        print("SHOOT OK")
    finally:
        server.terminate()
        server.wait(timeout=10)


if __name__ == "__main__":
    sys.exit(main())
