"""Capture and exercise the local four-concept study on a browser-enabled runner."""
import argparse
import hashlib
import json
from pathlib import Path

from playwright.sync_api import sync_playwright


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--browser-executable")
    args = parser.parse_args()
    root = Path(__file__).resolve().parent
    output = root / "captures"
    output.mkdir(exist_ok=True)
    results = []
    errors = []
    launch = {"headless": True}
    if args.browser_executable:
        launch["executable_path"] = args.browser_executable
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(**launch)
        try:
            for name, width, height in [("desktop", 1440, 1000), ("phone", 390, 844)]:
                for view in "abcd":
                    page = browser.new_page(viewport={"width": width, "height": height}, device_scale_factor=1)
                    page.on("pageerror", lambda error: errors.append(str(error)))
                    page.goto(root.joinpath("index.html").as_uri() + "?view=" + view)
                    assert page.locator("main h1").count() == 1
                    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (view, name, "overflow")
                    page.locator('[data-summary="tech"]').click()
                    assert page.locator("#summary-copy").inner_text().startswith("Reuse Composer")
                    page.locator('[data-summary="tech"]').press("ArrowLeft")
                    assert page.locator('[data-summary="plain"]').get_attribute("aria-selected") == "true"
                    if view == "b":
                        page.locator('[data-layer="2"]').click()
                        assert "Qualifications" in page.locator("#layer-detail").inner_text()
                        page.locator('[data-layer="0"]').click()
                    for theme in ["dark", "light"]:
                        if theme == "light":
                            page.locator("#theme").click()
                        page.evaluate("scrollTo(0, 0)")
                        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (view, name, theme, "overflow")
                        target = output / f"{view}-{name}-{theme}.png"
                        page.screenshot(path=str(target))
                        results.append({"candidate": view, "viewport": {"width": width, "height": height}, "theme": theme, "file": target.name, "sha256": hashlib.sha256(target.read_bytes()).hexdigest()})
                    page.close()
            page = browser.new_page(viewport={"width": 1522, "height": 1230}, device_scale_factor=1)
            page.goto(root.joinpath("overview.html").as_uri())
            page.screenshot(path=str(output / "overview.png"), full_page=True)
            page.close()
            assert not errors, errors
        finally:
            browser.close()
    receipt = {"scope": "Local design study only; no production or Clef execution", "javascript_errors": errors, "captures": results}
    (output / "capture-receipt.json").write_text(json.dumps(receipt, indent=2) + "\n")
    print(json.dumps({"captures": len(results), "javascript_errors": len(errors), "receipt": str(output / "capture-receipt.json")}))


if __name__ == "__main__":
    main()
