from __future__ import annotations

import asyncio
import base64
import io
from pathlib import Path
from typing import Any

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from PIL import Image

from backend.config import MAX_UPLOAD_BYTES, SettingsStore
from backend.image_utils import (
    infer_closest_aspect_ratio,
    prepare_image_for_api,
    read_image_dimensions,
)
from backend.main import _read_upload_bytes_limited, create_app
from backend.tryon_service import (
    DEFAULT_SYSTEM_PROMPT,
    TryOnResult,
    TryOnService,
    build_tryon_payload,
    map_openai_image_size,
    normalize_gemini_rest_base,
    normalize_openai_v1_base,
)


def _make_png_bytes(width: int = 300, height: int = 400, color=(40, 40, 40)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (width, height), color).save(buf, format="PNG")
    return buf.getvalue()


class FakeTryOnService:
    def __init__(self, output_size: tuple[int, int] = (450, 600)) -> None:
        self.calls: list[dict[str, Any]] = []
        self.output_size = output_size

    def generate_tryon(
        self,
        *,
        avatar_item: dict[str, Any],
        ref_avatar_items: list[dict[str, Any]],
        garment_entries: list[tuple[str, dict[str, Any]]],
        uploads_dir: Path,
        user_prompt: str,
        model: str,
        provider: str,
        image_size: str,
        aspect_ratio: str,
    ) -> TryOnResult:
        images, full_prompt = build_tryon_payload(
            avatar_item=avatar_item,
            ref_avatar_items=ref_avatar_items,
            garment_entries=garment_entries,
            uploads_dir=uploads_dir,
            user_prompt=user_prompt,
        )
        self.calls.append(
            {
                "type": "generate",
                "num_images": len(images),
                "full_prompt": full_prompt,
                "model": model,
                "provider": provider,
                "image_size": image_size,
                "aspect_ratio": aspect_ratio,
            }
        )
        return TryOnResult(
            image_bytes=_make_png_bytes(*self.output_size, (120, 120, 120)),
            mime_type="image/png",
            interaction_id="fake-interaction-001" if provider == "gemini" else None,
            full_prompt=full_prompt,
        )

    def refine_tryon(
        self,
        *,
        parent_generation: dict[str, Any],
        source_image_path: Path,
        refine_prompt: str,
        model: str,
        provider: str,
        image_size: str,
        aspect_ratio: str,
    ) -> TryOnResult:
        assert source_image_path.exists()
        self.calls.append(
            {
                "type": "refine",
                "parent_interaction_id": parent_generation.get("interaction_id"),
                "refine_prompt": refine_prompt,
                "model": model,
                "provider": provider,
                "aspect_ratio": aspect_ratio,
                "source_image_path": str(source_image_path),
            }
        )
        return TryOnResult(
            image_bytes=_make_png_bytes(*self.output_size, (180, 180, 180)),
            mime_type="image/png",
            interaction_id="fake-interaction-002" if provider == "gemini" else None,
            full_prompt=f"REFINE: {refine_prompt}",
        )


def test_image_utils_and_url_normalizers(tmp_path: Path) -> None:
    large_path = tmp_path / "large.png"
    large_path.write_bytes(_make_png_bytes(2400, 3200))

    b64_data, mime = prepare_image_for_api(large_path, max_edge=1200)
    assert mime == "image/jpeg"
    assert len(b64_data) > 100

    assert infer_closest_aspect_ratio(900, 1200) == "3:4"
    assert infer_closest_aspect_ratio(1000, 1000) == "1:1"
    assert infer_closest_aspect_ratio(1080, 1920) == "9:16"

    assert normalize_openai_v1_base("https://relay.example.com") == "https://relay.example.com/v1"
    assert normalize_openai_v1_base("https://relay.example.com/v1/") == "https://relay.example.com/v1"
    assert normalize_gemini_rest_base("https://relay.example.com/v1beta/") == "https://relay.example.com"
    assert map_openai_image_size("3:4") == "1024x1536"
    assert map_openai_image_size("16:9") == "1536x1024"
    assert map_openai_image_size("1:1") == "1024x1024"


def test_settings_and_relay_providers_http(tmp_path: Path, monkeypatch: Any) -> None:
    store = SettingsStore(tmp_path)
    store.update(
        {
            "gemini_api_key": "gem-test-key-1234",
            "gemini_base_url": "https://relay.test.local",
            "gemini_protocol": "generate_content",
            "openai_api_key": "sk-test-key-5678",
            "openai_base_url": "https://relay.test.local/v1",
            "custom_models": [
                {"id": "my-relay-flux", "label": "Flux Relay", "provider": "openai_chat"}
            ],
        }
    )

    pub = store.get_public_view()
    assert pub["gemini_configured"] is True
    assert pub["openai_configured"] is True
    assert pub["gemini_api_key_masked"] == "gem-***1234"
    assert pub["openai_api_key_masked"] == "sk-t***5678"

    png_b64 = base64.b64encode(_make_png_bytes(120, 160)).decode("utf-8")
    captured: list[dict[str, Any]] = []

    class DummyResp:
        def __init__(self, payload: dict[str, Any]) -> None:
            self.status_code = 200
            self._payload = payload
            self.text = str(payload)

        def json(self) -> dict[str, Any]:
            return self._payload

    def fake_post(url: str, **kwargs: Any) -> DummyResp:
        captured.append({"url": url, "kwargs": kwargs})
        if url.endswith(":generateContent"):
            return DummyResp(
                {
                    "candidates": [
                        {
                            "content": {
                                "parts": [
                                    {"inlineData": {"mimeType": "image/png", "data": png_b64}}
                                ]
                            }
                        }
                    ]
                }
            )
        if url.endswith("/images/edits"):
            return DummyResp({"data": [{"b64_json": png_b64}]})
        if url.endswith("/chat/completions"):
            return DummyResp(
                {
                    "choices": [
                        {
                            "message": {
                                "content": f"Here is your outfit:\n![tryon](data:image/png;base64,{png_b64})"
                            }
                        }
                    ]
                }
            )
        raise AssertionError(f"Unexpected URL: {url}")

    monkeypatch.setattr("backend.tryon_service.httpx.post", fake_post)

    uploads_dir = tmp_path / "uploads"
    uploads_dir.mkdir(exist_ok=True)
    (uploads_dir / "a.png").write_bytes(_make_png_bytes(300, 400))
    (uploads_dir / "t.png").write_bytes(_make_png_bytes(300, 400))
    avatar = {"id": "a1", "filename": "a.png", "name": "me"}
    top = {"id": "t1", "filename": "t.png", "name": "coat"}

    svc = TryOnService(store)

    # 1. Gemini generateContent relay
    r1 = svc.generate_tryon(
        avatar_item=avatar,
        ref_avatar_items=[],
        garment_entries=[("top", top)],
        uploads_dir=uploads_dir,
        user_prompt="",
        model="gemini-nano-banana-3",
        provider="gemini",
        image_size="1K",
        aspect_ratio="3:4",
    )
    assert r1.image_bytes.startswith(b"\x89PNG")
    assert captured[-1]["url"] == "https://relay.test.local/v1beta/models/gemini-nano-banana-3:generateContent"

    # 2. OpenAI GPT Image 2.6 multipart /v1/images/edits
    r2 = svc.generate_tryon(
        avatar_item=avatar,
        ref_avatar_items=[],
        garment_entries=[("top", top)],
        uploads_dir=uploads_dir,
        user_prompt="外套敞开",
        model="gpt-image-2.6-sunburst",
        provider="openai_images",
        image_size="2K",
        aspect_ratio="3:4",
    )
    assert r2.image_bytes.startswith(b"\x89PNG")
    assert captured[-1]["url"] == "https://relay.test.local/v1/images/edits"
    assert captured[-1]["kwargs"]["data"]["size"] == "1024x1536"
    assert captured[-1]["kwargs"]["data"]["quality"] == "high"
    assert len(captured[-1]["kwargs"]["files"]) == 2

    # 3. OpenAI Chat Completions relay (custom model)
    r3 = svc.generate_tryon(
        avatar_item=avatar,
        ref_avatar_items=[],
        garment_entries=[("top", top)],
        uploads_dir=uploads_dir,
        user_prompt="",
        model="my-relay-flux",
        provider="openai_chat",
        image_size="1K",
        aspect_ratio="3:4",
    )
    assert r3.image_bytes.startswith(b"\x89PNG")
    assert captured[-1]["url"] == "https://relay.test.local/v1/chat/completions"


def test_full_workbench_lifecycle(tmp_path: Path) -> None:
    fake_service = FakeTryOnService()
    app = create_app(data_dir=tmp_path, tryon_service=fake_service)
    client = TestClient(app)

    # 1. Config & Frontend HTML
    cfg = client.get("/api/config").json()
    assert cfg["default_system_prompt"] == DEFAULT_SYSTEM_PROMPT
    assert cfg["default_model"] == "gemini-nano-banana-3"
    assert cfg["favorites_dir_label"]
    model_ids = {m["id"] for m in cfg["models"]}
    assert model_ids == {
        "gemini-nano-banana-3",
        "gemini-3-pro-image",
        "gemini-3-pro-image-preview",
        "gemini-nano-banana-2.1",
        "gemini-3.1-flash-image",
        "gemini-3.1-flash-lite-image",
        "gpt-image-2.6-sunburst",
        "gpt-image-2.6-flare",
        "gpt-image-2.5-sunburst",
        "gpt-image-2.5-flare",
    }
    assert all(m["label"] == m["id"] and " " not in m["label"] for m in cfg["models"])

    # Update settings via API (base URL + custom model)
    upd = client.put(
        "/api/settings",
        json={
            "gemini_base_url": "https://relay.demo.com",
            "gemini_protocol": "generate_content",
            "openai_base_url": "https://relay.demo.com/v1",
            "custom_models": [
                {"id": "custom-gpt-vton", "label": "Custom VTON", "provider": "openai_chat"}
            ],
        },
    )
    assert upd.status_code == 200, upd.text
    upd_cfg = upd.json()
    assert upd_cfg["settings"]["gemini_base_url"] == "https://relay.demo.com"
    assert upd_cfg["settings"]["gemini_protocol"] == "generate_content"
    assert any(m["id"] == "custom-gpt-vton" for m in upd_cfg["models"])

    index_resp = client.get("/")
    assert index_resp.status_code == 200
    assert "Try it on" in index_resp.text

    # 2. Upload avatar + ref avatar + top + bottom + shoes
    def upload(category: str, name: str, w: int = 600, h: int = 800) -> dict[str, Any]:
        resp = client.post(
            "/api/assets",
            data={"category": category, "name": name},
            files={"file": (f"{name}.png", _make_png_bytes(w, h), "image/png")},
        )
        assert resp.status_code == 200, resp.text
        return resp.json()["item"]

    avatar = upload("avatar", "full_body", 900, 1200)
    ref_avatar = upload("avatar", "face_closeup", 600, 600)
    top = upload("top", "black_coat")
    bottom = upload("bottom", "wide_trousers")
    shoes = upload("shoes", "leather_boots")

    # 3. Generate with Gemini Nano Banana 3 and GPT Image 2.6
    gen_resp = client.post(
        "/api/generate",
        json={
            "avatar_id": avatar["id"],
            "ref_avatar_ids": [ref_avatar["id"]],
            "slots": {
                "top": top["id"],
                "inner": None,
                "bottom": bottom["id"],
                "shoes": shoes["id"],
                "accessories": [],
            },
            "user_prompt": "外套敞开穿",
            "model": "gemini-nano-banana-3",
            "image_size": "1K",
            "aspect_ratio": "auto",
        },
    )
    assert gen_resp.status_code == 200, gen_resp.text
    gen = gen_resp.json()["generation"]
    assert gen["aspect_ratio"] == "3:4"
    assert fake_service.calls[0]["provider"] == "gemini"

    gpt_resp = client.post(
        "/api/generate",
        json={
            "avatar_id": avatar["id"],
            "slots": {"top": top["id"], "bottom": bottom["id"], "shoes": shoes["id"]},
            "model": "gpt-image-2.6-sunburst",
            "image_size": "1K",
            "aspect_ratio": "auto",
        },
    )
    assert gpt_resp.status_code == 200, gpt_resp.text
    assert fake_service.calls[1]["provider"] == "openai_images"

    # 4. Multi-turn refine
    ref_resp = client.post(
        "/api/refine",
        json={
            "parent_generation_id": gen["id"],
            "refine_prompt": "把裤脚稍微改宽一点",
            "model": "gemini-nano-banana-3",
            "image_size": "1K",
            "aspect_ratio": "auto",
        },
    )
    assert ref_resp.status_code == 200, ref_resp.text
    assert ref_resp.json()["generation"]["parent_generation_id"] == gen["id"]

    # 5. Favorite saves dedicated copy into favorites_img_dir (img4TryOn/收藏), independent of history deletion
    fav_resp = client.post(
        "/api/favorites",
        json={
            "title": "全黑通勤搭配",
            "avatar_id": avatar["id"],
            "slots": {"top": top["id"], "bottom": bottom["id"], "shoes": shoes["id"]},
            "generation_id": gen["id"],
        },
    )
    assert fav_resp.status_code == 200, fav_resp.text
    fav = fav_resp.json()["favorite"]
    assert fav["preview_url"].startswith("/files/favorites/")
    saved_fav_file = tmp_path / "favorites" / fav["preview_filename"]
    assert saved_fav_file.exists()

    # Delete history generation: data/generated copy is removed, but favorite image stays intact!
    assert client.delete(f"/api/generations/{gen['id']}").status_code == 200
    assert not (tmp_path / "generated" / gen["filename"]).exists()
    assert saved_fav_file.exists()
    assert client.get(fav["preview_url"]).status_code == 200

    # Refine directly from the favorited outfit copy
    fav_refine_resp = client.post(
        "/api/refine",
        json={
            "favorite_id": fav["id"],
            "refine_prompt": "换一双白色运动鞋",
            "model": "gemini-nano-banana-3",
            "image_size": "1K",
            "aspect_ratio": "auto",
        },
    )
    assert fav_refine_resp.status_code == 200, fav_refine_resp.text

    assert client.delete(f"/api/favorites/{fav['id']}").status_code == 200
    assert not saved_fav_file.exists()


def _make_jpeg_bytes(
    width: int = 300,
    height: int = 400,
    color=(60, 60, 60),
    exif_orientation: int | None = None,
) -> bytes:
    buf = io.BytesIO()
    img = Image.new("RGB", (width, height), color)
    save_kwargs: dict[str, Any] = {"format": "JPEG", "quality": 92}
    if exif_orientation is not None:
        exif = img.getexif()
        exif[274] = exif_orientation
        save_kwargs["exif"] = exif
    img.save(buf, **save_kwargs)
    return buf.getvalue()


def _make_webp_bytes(width: int = 300, height: int = 400, color=(80, 80, 80)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (width, height), color).save(buf, format="WEBP")
    return buf.getvalue()


def test_refine_from_favorite_infers_actual_image_ratio_and_rejects_corrupt(
    tmp_path: Path,
) -> None:
    # Avatar is portrait 3:4 (900x1200), while the generated & favorited image is landscape 16:9 (1600x900)
    fake_service = FakeTryOnService(output_size=(1600, 900))
    app = create_app(data_dir=tmp_path, tryon_service=fake_service)
    client = TestClient(app)

    avatar = client.post(
        "/api/assets",
        data={"category": "avatar", "name": "portrait_avatar"},
        files={"file": ("avatar.png", _make_png_bytes(900, 1200), "image/png")},
    ).json()["item"]
    top = client.post(
        "/api/assets",
        data={"category": "top", "name": "jacket"},
        files={"file": ("top.png", _make_png_bytes(600, 800), "image/png")},
    ).json()["item"]

    gen_resp = client.post(
        "/api/generate",
        json={
            "avatar_id": avatar["id"],
            "slots": {"top": top["id"]},
            "model": "gemini-nano-banana-3",
            "image_size": "1K",
            "aspect_ratio": "16:9",
        },
    )
    assert gen_resp.status_code == 200, gen_resp.text
    gen = gen_resp.json()["generation"]

    fav_resp = client.post(
        "/api/favorites",
        json={
            "title": "宽屏成品图",
            "avatar_id": avatar["id"],
            "slots": {"top": top["id"]},
            "generation_id": gen["id"],
        },
    )
    assert fav_resp.status_code == 200, fav_resp.text
    fav = fav_resp.json()["favorite"]
    fav_file = tmp_path / "favorites" / fav["preview_filename"]
    assert read_image_dimensions(fav_file) == (1600, 900)

    # 1. With avatar & history still present, auto ratio must use favorite image (16:9), NOT avatar (3:4)
    r1 = client.post(
        "/api/refine",
        json={
            "favorite_id": fav["id"],
            "refine_prompt": "袖口收紧一点",
            "model": "gemini-nano-banana-3",
            "image_size": "1K",
            "aspect_ratio": "auto",
        },
    )
    assert r1.status_code == 200, r1.text
    assert r1.json()["generation"]["aspect_ratio"] == "16:9"
    assert fake_service.calls[-1]["aspect_ratio"] == "16:9"

    # 2. Delete history generation AND original avatar & garment: auto ratio must STILL infer 16:9, NOT fallback 3:4
    assert client.delete(f"/api/generations/{gen['id']}").status_code == 200
    assert client.delete(f"/api/assets/{avatar['id']}").status_code == 200
    assert client.delete(f"/api/assets/{top['id']}").status_code == 200

    r2 = client.post(
        "/api/refine",
        json={
            "favorite_id": fav["id"],
            "refine_prompt": "背景更柔和",
            "model": "gemini-nano-banana-3",
            "image_size": "1K",
            "aspect_ratio": "auto",
        },
    )
    assert r2.status_code == 200, r2.text
    assert r2.json()["generation"]["aspect_ratio"] == "16:9"
    assert fake_service.calls[-1]["aspect_ratio"] == "16:9"

    # 3. EXIF-rotated favorite image (raw 900x1600 with orientation=6 -> effective 1600x900 -> 16:9)
    fav_file.write_bytes(_make_jpeg_bytes(900, 1600, exif_orientation=6))
    r3 = client.post(
        "/api/refine",
        json={
            "favorite_id": fav["id"],
            "refine_prompt": "衣领整理一下",
            "model": "gemini-nano-banana-3",
            "image_size": "1K",
            "aspect_ratio": "auto",
        },
    )
    assert r3.status_code == 200, r3.text
    assert r3.json()["generation"]["aspect_ratio"] == "16:9"
    assert fake_service.calls[-1]["aspect_ratio"] == "16:9"

    # 4. Corrupted / truncated favorite image must return 400 and NEVER invoke the model
    calls_before = len(fake_service.calls)
    valid_png = _make_png_bytes(800, 800)
    for bad_bytes, ratio in (
        (valid_png[: len(valid_png) // 2], "auto"),
        (b"corrupted-not-an-image", "auto"),
        (b"corrupted-not-an-image", "1:1"),
    ):
        fav_file.write_bytes(bad_bytes)
        bad_resp = client.post(
            "/api/refine",
            json={
                "favorite_id": fav["id"],
                "refine_prompt": "换个颜色",
                "model": "gemini-nano-banana-3",
                "image_size": "1K",
                "aspect_ratio": ratio,
            },
        )
        assert bad_resp.status_code == 400, bad_resp.text
        detail = bad_resp.json()["detail"]
        assert "损坏" in detail or "无法读取" in detail
        assert len(fake_service.calls) == calls_before


def test_create_favorite_errors_when_specified_source_image_missing(tmp_path: Path) -> None:
    fake_service = FakeTryOnService()
    app = create_app(data_dir=tmp_path, tryon_service=fake_service)
    client = TestClient(app)

    avatar = client.post(
        "/api/assets",
        data={"category": "avatar", "name": "me"},
        files={"file": ("me.png", _make_png_bytes(600, 800), "image/png")},
    ).json()["item"]
    top = client.post(
        "/api/assets",
        data={"category": "top", "name": "shirt"},
        files={"file": ("shirt.png", _make_png_bytes(600, 800), "image/png")},
    ).json()["item"]

    # 1. Recipe-only favorite (no generation_id, no source_favorite_id) remains supported
    recipe_resp = client.post(
        "/api/favorites",
        json={
            "title": "纯配方搭配",
            "avatar_id": avatar["id"],
            "slots": {"top": top["id"]},
        },
    )
    assert recipe_resp.status_code == 200, recipe_resp.text
    recipe_fav = recipe_resp.json()["favorite"]
    assert recipe_fav["preview_filename"] is None
    assert recipe_fav["preview_url"] is None

    # Create a generation and a favorite with preview image
    gen = client.post(
        "/api/generate",
        json={
            "avatar_id": avatar["id"],
            "slots": {"top": top["id"]},
            "model": "gemini-nano-banana-3",
            "image_size": "1K",
            "aspect_ratio": "auto",
        },
    ).json()["generation"]

    img_fav = client.post(
        "/api/favorites",
        json={
            "title": "带图收藏",
            "avatar_id": avatar["id"],
            "slots": {"top": top["id"]},
            "generation_id": gen["id"],
        },
    ).json()["favorite"]
    assert img_fav["preview_url"].startswith("/files/favorites/")

    # Valid clone from source_favorite_id succeeds
    cloned_resp = client.post(
        "/api/favorites",
        json={
            "title": "复制带图收藏",
            "avatar_id": avatar["id"],
            "slots": {"top": top["id"]},
            "source_favorite_id": img_fav["id"],
        },
    )
    assert cloned_resp.status_code == 200, cloned_resp.text
    assert cloned_resp.json()["favorite"]["preview_url"].startswith("/files/favorites/")

    count_before = len(client.get("/api/favorites").json()["items"])

    # 2. Non-existent generation_id must error even when slots are populated
    r_missing_gen = client.post(
        "/api/favorites",
        json={
            "title": "不存在的生成",
            "avatar_id": avatar["id"],
            "slots": {"top": top["id"]},
            "generation_id": "missing-gen-id",
        },
    )
    assert r_missing_gen.status_code == 404, r_missing_gen.text

    # 3. Existing generation_id whose image file is missing on disk must error (no silent downgrade)
    (tmp_path / "generated" / gen["filename"]).unlink()
    r_missing_gen_file = client.post(
        "/api/favorites",
        json={
            "title": "文件丢失的生成",
            "avatar_id": avatar["id"],
            "slots": {"top": top["id"]},
            "generation_id": gen["id"],
        },
    )
    assert r_missing_gen_file.status_code == 404, r_missing_gen_file.text

    # 4. Non-existent source_favorite_id must error even when slots are populated
    r_missing_src_fav = client.post(
        "/api/favorites",
        json={
            "title": "不存在的源收藏",
            "avatar_id": avatar["id"],
            "slots": {"top": top["id"]},
            "source_favorite_id": "missing-fav-id",
        },
    )
    assert r_missing_src_fav.status_code == 404, r_missing_src_fav.text

    # 5. source_favorite_id pointing to a recipe-only favorite (no preview image) must error
    r_no_img_src_fav = client.post(
        "/api/favorites",
        json={
            "title": "无图源收藏",
            "avatar_id": avatar["id"],
            "slots": {"top": top["id"]},
            "source_favorite_id": recipe_fav["id"],
        },
    )
    assert r_no_img_src_fav.status_code == 404, r_no_img_src_fav.text

    # 6. source_favorite_id whose preview image file was deleted on disk must error
    (tmp_path / "favorites" / img_fav["preview_filename"]).unlink()
    r_missing_src_fav_file = client.post(
        "/api/favorites",
        json={
            "title": "文件丢失的源收藏",
            "avatar_id": avatar["id"],
            "slots": {"top": top["id"]},
            "source_favorite_id": img_fav["id"],
        },
    )
    assert r_missing_src_fav_file.status_code == 404, r_missing_src_fav_file.text

    # None of the failed requests should have created a downgraded recipe-only favorite
    assert len(client.get("/api/favorites").json()["items"]) == count_before


def test_upload_corrupt_truncated_and_oversized_images(tmp_path: Path) -> None:
    app = create_app(data_dir=tmp_path, tryon_service=FakeTryOnService())
    client = TestClient(app)

    valid_png = _make_png_bytes(200, 200)
    corrupted_png = bytearray(valid_png)
    corrupted_png[len(corrupted_png) // 2] ^= 0xFF
    valid_jpg = _make_jpeg_bytes(200, 200)
    valid_webp = _make_webp_bytes(200, 200)

    bad_uploads = [
        ("empty.png", b"", "image/png"),
        ("garbage.png", b"not-a-valid-image-payload", "image/png"),
        ("trunc.png", valid_png[: len(valid_png) // 2], "image/png"),
        ("corrupt.png", bytes(corrupted_png), "image/png"),
        ("trunc.jpg", valid_jpg[: len(valid_jpg) // 2], "image/jpeg"),
        ("trunc.webp", valid_webp[: len(valid_webp) // 2], "image/webp"),
    ]
    for filename, payload, content_type in bad_uploads:
        resp = client.post(
            "/api/assets",
            data={"category": "top", "name": filename},
            files={"file": (filename, payload, content_type)},
        )
        assert resp.status_code == 400, f"{filename}: expected 400, got {resp.status_code} ({resp.text})"
        assert resp.json().get("detail")

    # 20MB rule preserved: > 20MB returns 413
    assert MAX_UPLOAD_BYTES == 20 * 1024 * 1024
    oversized_resp = client.post(
        "/api/assets",
        data={"category": "top", "name": "too_big"},
        files={"file": ("too_big.png", b"x" * (MAX_UPLOAD_BYTES + 1), "image/png")},
    )
    assert oversized_resp.status_code == 413, oversized_resp.text
    assert "20MB" in oversized_resp.json()["detail"]

    # Bounded stream reader stops once limit is exceeded instead of reading entire stream
    class CountingUploadStream:
        def __init__(self, total_size: int) -> None:
            self.remaining = total_size
            self.bytes_read = 0

        async def read(self, size: int = -1) -> bytes:
            if self.remaining <= 0:
                return b""
            to_read = self.remaining if size < 0 else min(size, self.remaining)
            self.remaining -= to_read
            self.bytes_read += to_read
            return b"a" * to_read

    exact_stream = CountingUploadStream(1024)
    exact_data = asyncio.run(_read_upload_bytes_limited(exact_stream, 1024))  # type: ignore[arg-type]
    assert len(exact_data) == 1024
    assert exact_stream.bytes_read == 1024

    huge_stream = CountingUploadStream(50 * 1024)
    with pytest.raises(HTTPException) as exc_info:
        asyncio.run(_read_upload_bytes_limited(huge_stream, 1024))  # type: ignore[arg-type]
    assert exc_info.value.status_code == 413
    assert huge_stream.bytes_read == 1025

    # No assets or files were written from any of the rejected uploads
    assert client.get("/api/assets").json()["items"] == []
    assert list((tmp_path / "uploads").iterdir()) == []


def test_start_bat_encoding_and_cmd_syntax(tmp_path: Path) -> None:
    import subprocess
    import sys

    bat_path = Path(__file__).resolve().parent.parent / "start.bat"
    raw = bat_path.read_bytes()
    # Guard against cmd.exe UTF-8 + LF byte-offset corruption bug
    text = raw.decode("ascii")
    assert b"\r\n" in raw, "start.bat must use Windows CRLF line endings"
    assert b"\n" not in raw.replace(b"\r\n", b""), "start.bat must not contain bare LF"

    if sys.platform == "win32":
        dry_lines = [
            "echo [DRY-RUN OK]" if "run.py" in ln else ln
            for ln in text.splitlines()
            if ln.strip().lower() != "pause"
        ]
        # Run in project root so .venv check runs against the real directory
        dry_bat = bat_path.parent / "_pytest_start_dryrun.bat"
        try:
            dry_bat.write_bytes(("\r\n".join(dry_lines) + "\r\n").encode("ascii"))
            res = subprocess.run(
                ["cmd.exe", "/c", str(dry_bat)],
                capture_output=True,
                text=True,
                timeout=15,
            )
            assert res.returncode == 0, res.stderr
            assert "[DRY-RUN OK]" in res.stdout
            assert res.stderr.strip() == ""
        finally:
            dry_bat.unlink(missing_ok=True)

