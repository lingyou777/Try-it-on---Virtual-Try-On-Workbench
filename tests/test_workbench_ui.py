"""Optional browser tests. The real API uses a temporary wardrobe and a fake renderer."""

import os
import socket
from threading import Thread
from time import monotonic, sleep

import pytest
import uvicorn

from backend.main import create_app
from test_api import FakeTryOnService, _make_png_bytes

pw = pytest.importorskip("playwright.sync_api")


@pytest.fixture
def workbench(tmp_path, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-only")
    service = FakeTryOnService()
    app = create_app(data_dir=tmp_path, tryon_service=service)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        url = f"http://127.0.0.1:{sock.getsockname()[1]}"
        server = uvicorn.Server(uvicorn.Config(app, log_level="error"))
        thread = Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
        thread.start()
        try:
            deadline = monotonic() + 10
            while not server.started:
                assert thread.is_alive() and monotonic() < deadline
                sleep(0.02)
            with pw.sync_playwright() as p:
                browser = p.chromium.launch(channel=os.getenv("TRYON_BROWSER"))
                page = browser.new_page(base_url=url, has_touch=True)
                page.set_default_timeout(5000)
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.goto("/")
                page.wait_for_selector("#modelSelect option", state="attached")
                yield page
                browser.close()
                assert not errors
        finally:
            server.should_exit = True
            thread.join(timeout=5)


def test_responsive_workbench(workbench):
    page = workbench
    for width, height in [(1440, 900), (1024, 768), (820, 1180), (768, 1024),
                          (568, 320), (441, 896), (390, 844), (361, 740), (320, 568)]:
        page.set_viewport_size({"width": width, "height": height})
        for selector in ("#openSettingsBtn", "#openLookbookBtn", "#generateBtn"):
            button = page.locator(selector)
            box = button.bounding_box()
            assert box and box["x"] >= 0 and box["x"] + box["width"] <= width + 1, (
                width, selector, box
            )
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.locator("#paramsToggleBtn").click()
        page.locator("#paramsOpenSettingsBtn").click()
        page.keyboard.press("Escape")
        page.locator("#openSettingsBtn").click()
        page.locator("#saveSettingsBtn").scroll_into_view_if_needed()
        assert page.locator("#settingsModal").evaluate(
            "el => el.scrollWidth <= el.clientWidth + 1"
        )
        page.keyboard.press("Escape")
        pw.expect(page.locator("#settingsModal")).to_be_hidden()


def test_tryon_history_and_favorite(workbench):
    page = workbench
    for field, filename in [("avatarFileInput", "portrait"), ("garmentFileInput", "jacket")]:
        with page.expect_response("**/api/assets") as upload:
            page.locator(f"#{field}").set_input_files({
                "name": f"{filename}.png",
                "mimeType": "image/png",
                "buffer": _make_png_bytes(),
            })
        assert upload.value.ok
    top = upload.value.json()["item"]["id"]
    garment = page.locator(f'[data-select-garment="{top}"]')
    garment.wait_for()
    generate = page.locator("#generateBtn")
    if not generate.is_enabled():
        garment.click()
    page.locator("#userPromptInput").fill("Open jacket")
    page.route("**/api/generate", lambda route: route.fulfill(
        status=502, json={"detail": "Temporary failure"}
    ), times=1)
    generate.click()
    pw.expect(page.locator("#stageErrorMessage")).to_contain_text("Temporary failure")
    pw.expect(generate).to_be_enabled()
    pw.expect(page.locator("#userPromptInput")).to_have_value("Open jacket")
    with page.expect_response("**/api/generate") as result:
        page.locator("#retryActionBtn").click()
    generation = result.value.json()["generation"]
    assert generation["slots"]["top"] == top
    page.locator('[data-mode="compare"]').click()
    pw.expect(page.locator("#compareRange")).to_be_visible()
    garment.click()
    pw.expect(page.locator("#canvasToolbar")).to_be_hidden()
    pw.expect(generate).to_be_disabled()
    page.locator(f'[data-select-gen="{generation["id"]}"]').click()
    pw.expect(generate).to_be_enabled()
    page.locator("#favoriteResultBtn").click()
    page.locator("#favoriteTitleInput").fill("A" * 50)
    with page.expect_response("**/api/favorites") as saved:
        page.locator("#confirmSaveFavoriteBtn").click()
    favorite = saved.value.json()["favorite"]
    assert favorite["slots"] == generation["slots"]
    assert favorite["preview_url"]
    page.locator("#clearSlotsBtn").click()
    page.set_viewport_size({"width": 360, "height": 740})
    page.locator("#openLookbookBtn").click()
    pw.expect(page.locator("#lookbookList")).to_be_visible()
    assert page.locator("#lookbookList").evaluate(
        "el => el.scrollWidth <= el.clientWidth + 1"
    )
    page.locator(f'[data-load-fav="{favorite["id"]}"]').click()
    page.locator("#userPromptInput").fill("Roll sleeves")
    with page.expect_response("**/api/refine") as refined:
        page.locator("#refineBtn").click()
    assert refined.value.json()["generation"]["slots"] == generation["slots"]
    assert refined.value.request.post_data_json["favorite_id"] == favorite["id"]


def test_mobile_selection_and_busy_state(workbench):
    page = workbench
    page.set_viewport_size({"width": 320, "height": 568})
    page.route("**/fonts/*", lambda route: route.abort())
    for category, count in [("avatar", 4), ("accessory", 5)]:
        for i in range(count):
            response = page.request.post("/api/assets", multipart={
                "category": category,
                "file": {"name": f"{category}-{i}.png", "mimeType": "image/png",
                         "buffer": _make_png_bytes()},
            })
            assert response.ok
    page.reload()
    refs = page.locator("[data-toggle-ref]")
    for i in range(3):
        refs.nth(i).focus()
        refs.nth(i).press("Enter")
    page.locator('[data-category="accessory"]').click()
    garments = page.locator("[data-select-garment]")
    for i in range(5):
        garments.nth(i).click()
    pw.expect(page.locator('[data-select-garment][aria-pressed="true"]')).to_have_count(4)
    page.locator("#wardrobeSelectedBadge").click()
    assert page.evaluate("scrollY") == 0
    requests = []

    def check_busy(route):
        requests.append(route.request.post_data_json)
        assert page.locator("#generateBtn").is_disabled()
        page.locator("#generateBtn").evaluate("button => button.click()")
        route.continue_()

    page.route("**/api/generate", check_busy)
    page.locator("#generateBtn").click()
    pw.expect(page.locator("#canvasToolbar")).to_be_visible()
    assert len(requests) == 1
    assert len(requests[0]["ref_avatar_ids"]) == 2
    assert len(requests[0]["slots"]["accessories"]) == 4
