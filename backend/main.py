from __future__ import annotations

import re
import shutil
import uuid
from pathlib import Path
from typing import Any
from urllib.parse import quote

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from backend.config import (
    ASSET_CATEGORIES,
    DATA_DIR,
    DEFAULT_IMAGE_MODEL,
    FAVORITES_IMG_DIR,
    FRONTEND_DIR,
    MAX_UPLOAD_BYTES,
    SUPPORTED_ASPECT_RATIOS,
    SUPPORTED_GEMINI_PROTOCOLS,
    SUPPORTED_IMAGE_SIZES,
    SUPPORTED_PROVIDERS,
    SettingsStore,
    format_dir_label,
)
from backend.db import Database, utc_now_iso
from backend.image_utils import (
    extension_for_mime,
    infer_closest_aspect_ratio,
    read_image_dimensions,
    validate_and_normalize_upload,
)
from backend.tryon_service import DEFAULT_SYSTEM_PROMPT, TryOnService


class OutfitSlots(BaseModel):
    top: str | None = None
    inner: str | None = None
    bottom: str | None = None
    shoes: str | None = None
    accessories: list[str] = Field(default_factory=list)


class GenerateRequest(BaseModel):
    avatar_id: str
    ref_avatar_ids: list[str] = Field(default_factory=list)
    slots: OutfitSlots = Field(default_factory=OutfitSlots)
    user_prompt: str = ""
    model: str = DEFAULT_IMAGE_MODEL
    provider: str | None = None
    image_size: str = "1K"
    aspect_ratio: str = "auto"


class RefineRequest(BaseModel):
    parent_generation_id: str | None = None
    favorite_id: str | None = None
    refine_prompt: str
    model: str = DEFAULT_IMAGE_MODEL
    provider: str | None = None
    image_size: str = "1K"
    aspect_ratio: str = "auto"


class FavoriteCreateRequest(BaseModel):
    title: str = ""
    avatar_id: str | None = None
    ref_avatar_ids: list[str] = Field(default_factory=list)
    slots: OutfitSlots = Field(default_factory=OutfitSlots)
    user_prompt: str = ""
    generation_id: str | None = None
    source_favorite_id: str | None = None


class CustomModelEntry(BaseModel):
    id: str
    label: str = ""
    provider: str = "openai_chat"


class SettingsUpdateRequest(BaseModel):
    gemini_api_key: str | None = None
    gemini_base_url: str | None = None
    gemini_protocol: str | None = None
    openai_api_key: str | None = None
    openai_base_url: str | None = None
    custom_models: list[CustomModelEntry] | None = None


def _attach_asset_url(asset: dict[str, Any]) -> dict[str, Any]:
    return {**asset, "url": f"/files/uploads/{asset['filename']}"}


def _attach_generation_url(gen: dict[str, Any]) -> dict[str, Any]:
    return {**gen, "url": f"/files/generated/{gen['filename']}"}


def _sanitize_filename_stem(title: str, fallback: str) -> str:
    cleaned = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', "_", (title or "").strip())
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" .")
    return cleaned[:48] if cleaned else fallback


async def _read_upload_bytes_limited(file: UploadFile, max_bytes: int) -> bytes:
    """UploadFile is already spooled; read one extra byte to detect overflow."""
    data = await file.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise HTTPException(status_code=413, detail="单张图片不能超过 20MB。")
    return data


def create_app(
    data_dir: Path | None = None,
    tryon_service: Any | None = None,
    favorites_img_dir: Path | None = None,
) -> FastAPI:
    resolved_data_dir = Path(data_dir) if data_dir is not None else DATA_DIR
    uploads_dir = resolved_data_dir / "uploads"
    generated_dir = resolved_data_dir / "generated"
    if favorites_img_dir is not None:
        resolved_favorites_dir = Path(favorites_img_dir)
    elif data_dir is not None:
        resolved_favorites_dir = resolved_data_dir / "favorites"
    else:
        resolved_favorites_dir = FAVORITES_IMG_DIR

    uploads_dir.mkdir(parents=True, exist_ok=True)
    generated_dir.mkdir(parents=True, exist_ok=True)
    resolved_favorites_dir.mkdir(parents=True, exist_ok=True)

    db = Database(resolved_data_dir / "outfit_change.db")
    settings_store = SettingsStore(resolved_data_dir)
    service = tryon_service or TryOnService(settings_store)

    # Migrate any legacy favorites whose preview image is still only in data/generated/
    for existing_fav in db.list_favorites():
        fname = existing_fav.get("preview_filename")
        if fname and not (resolved_favorites_dir / fname).exists():
            legacy_src = generated_dir / fname
            if legacy_src.exists():
                shutil.copy2(legacy_src, resolved_favorites_dir / fname)

    app = FastAPI(title="OutFit Studio API", version="0.2.0")

    @app.middleware("http")
    async def no_cache_frontend_assets(request: Request, call_next: Any) -> Any:
        response = await call_next(request)
        path = request.url.path
        if path == "/" or path.endswith(".js") or path.endswith(".css"):
            response.headers["Cache-Control"] = "no-cache, must-revalidate"
        return response

    app.mount("/files/uploads", StaticFiles(directory=str(uploads_dir)), name="uploads")
    app.mount(
        "/files/generated", StaticFiles(directory=str(generated_dir)), name="generated"
    )
    app.mount(
        "/files/favorites",
        StaticFiles(directory=str(resolved_favorites_dir)),
        name="favorites",
    )
    if FRONTEND_DIR.exists():
        app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")

    @app.get("/")
    def serve_index() -> FileResponse:
        index_path = FRONTEND_DIR / "index.html"
        if not index_path.exists():
            raise HTTPException(status_code=404, detail="前端页面未找到。")
        return FileResponse(index_path)

    def _build_config_response() -> dict[str, Any]:
        public_settings = settings_store.get_public_view()
        all_models = settings_store.get_all_models()
        all_model_ids = {m["id"] for m in all_models}
        default_model = (
            DEFAULT_IMAGE_MODEL
            if DEFAULT_IMAGE_MODEL in all_model_ids
            else all_models[0]["id"]
        )
        return {
            "api_key_configured": public_settings["gemini_configured"]
            or public_settings["openai_configured"],
            "settings": public_settings,
            "favorites_dir_label": format_dir_label(resolved_favorites_dir),
            "default_model": default_model,
            "models": all_models,
            "providers": list(SUPPORTED_PROVIDERS),
            "gemini_protocols": list(SUPPORTED_GEMINI_PROTOCOLS),
            "image_sizes": list(SUPPORTED_IMAGE_SIZES),
            "aspect_ratios": list(SUPPORTED_ASPECT_RATIOS),
            "default_system_prompt": DEFAULT_SYSTEM_PROMPT,
        }

    @app.get("/api/config")
    def get_config() -> dict[str, Any]:
        return _build_config_response()

    @app.put("/api/settings")
    def update_settings(req: SettingsUpdateRequest) -> dict[str, Any]:
        patch = req.model_dump(exclude_none=False)
        if req.custom_models is not None:
            patch["custom_models"] = [m.model_dump() for m in req.custom_models]
        try:
            settings_store.update(patch)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        return _build_config_response()

    # --- Asset Library (Avatar & Wardrobe) ---
    @app.get("/api/assets")
    def list_assets(category: str | None = None) -> dict[str, Any]:
        if category and category not in ASSET_CATEGORIES:
            raise HTTPException(status_code=400, detail=f"不支持的分类: {category}")
        items = [_attach_asset_url(a) for a in db.list_assets(category=category)]
        return {"items": items}

    @app.post("/api/assets")
    async def upload_asset(
        category: str = Form(...),
        file: UploadFile = File(...),
        name: str = Form(""),
        note: str = Form(""),
    ) -> dict[str, Any]:
        if category not in ASSET_CATEGORIES:
            raise HTTPException(status_code=400, detail=f"不支持的分类: {category}")

        if file.size is not None and file.size > MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail="单张图片不能超过 20MB。")
        raw_bytes = await _read_upload_bytes_limited(file, MAX_UPLOAD_BYTES)

        try:
            norm_bytes, mime_type, width, height, ext = validate_and_normalize_upload(
                raw_bytes
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

        asset_id = uuid.uuid4().hex
        filename = f"{category}_{asset_id}{ext}"
        (uploads_dir / filename).write_bytes(norm_bytes)

        display_name = name.strip() or Path(file.filename or "untitled").stem[:40]
        record = {
            "id": asset_id,
            "category": category,
            "name": display_name,
            "filename": filename,
            "mime_type": mime_type,
            "width": width,
            "height": height,
            "tags": [],
            "note": note.strip(),
            "created_at": utc_now_iso(),
        }
        db.create_asset(record)
        return {"item": _attach_asset_url(record)}

    @app.delete("/api/assets/{asset_id}")
    def delete_asset(asset_id: str) -> dict[str, Any]:
        deleted = db.delete_asset(asset_id)
        if not deleted:
            raise HTTPException(status_code=404, detail="素材不存在。")
        file_path = uploads_dir / deleted["filename"]
        if file_path.exists():
            file_path.unlink()
        return {"deleted": True, "id": asset_id}

    # --- Try-On Generation & Multi-Turn Refinement ---
    @app.get("/api/generations")
    def list_generations(limit: int = 30) -> dict[str, Any]:
        safe_limit = max(1, min(limit, 100))
        items = [_attach_generation_url(g) for g in db.list_generations(limit=safe_limit)]
        return {"items": items}

    @app.post("/api/generate")
    def generate_outfit(req: GenerateRequest) -> dict[str, Any]:
        try:
            model_info = settings_store.resolve_model(req.model, req.provider)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

        if req.image_size not in SUPPORTED_IMAGE_SIZES:
            raise HTTPException(status_code=400, detail=f"不支持的分辨率: {req.image_size}")
        if req.aspect_ratio not in SUPPORTED_ASPECT_RATIOS:
            raise HTTPException(status_code=400, detail=f"不支持的比例: {req.aspect_ratio}")

        avatar = db.get_asset(req.avatar_id)
        if not avatar or avatar["category"] != "avatar":
            raise HTTPException(status_code=400, detail="请先选择有效的人物主底图。")

        clean_ref_ids = [
            rid for rid in dict.fromkeys(req.ref_avatar_ids) if rid and rid != req.avatar_id
        ][:2]
        ref_map = db.get_assets_by_ids(clean_ref_ids)
        ref_avatars = [
            ref_map[rid]
            for rid in clean_ref_ids
            if rid in ref_map and ref_map[rid]["category"] == "avatar"
        ]

        clean_acc_ids = [aid for aid in dict.fromkeys(req.slots.accessories) if aid][:4]
        garment_ids_to_fetch = [
            gid
            for gid in (
                req.slots.inner,
                req.slots.top,
                req.slots.bottom,
                req.slots.shoes,
                *clean_acc_ids,
            )
            if gid
        ]
        garment_map = db.get_assets_by_ids(garment_ids_to_fetch)

        garment_entries: list[tuple[str, dict[str, Any]]] = []
        for slot_key in ("inner", "top", "bottom", "shoes"):
            gid = getattr(req.slots, slot_key)
            if gid:
                item = garment_map.get(gid)
                if not item or item["category"] != slot_key:
                    raise HTTPException(
                        status_code=400, detail=f"所选 {slot_key} 单品不存在或分类不匹配。"
                    )
                garment_entries.append((slot_key, item))

        for aid in clean_acc_ids:
            item = garment_map.get(aid)
            if not item or item["category"] != "accessory":
                raise HTTPException(status_code=400, detail="所选配饰不存在或分类不匹配。")
            garment_entries.append(("accessory", item))

        if not garment_entries:
            raise HTTPException(
                status_code=400,
                detail="请至少选择一件上装、内搭、下装、鞋子或配饰后再生成。",
            )

        resolved_ratio = (
            infer_closest_aspect_ratio(avatar["width"], avatar["height"])
            if req.aspect_ratio == "auto"
            else req.aspect_ratio
        )

        try:
            result = service.generate_tryon(
                avatar_item=avatar,
                ref_avatar_items=ref_avatars,
                garment_entries=garment_entries,
                uploads_dir=uploads_dir,
                user_prompt=req.user_prompt,
                model=model_info["id"],
                provider=model_info["provider"],
                image_size=req.image_size,
                aspect_ratio=resolved_ratio,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except RuntimeError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc
        except Exception as exc:
            raise HTTPException(
                status_code=502, detail=f"调用生图接口失败: {exc}"
            ) from exc

        gen_id = uuid.uuid4().hex
        ext = extension_for_mime(result.mime_type)
        filename = f"tryon_{gen_id}{ext}"
        (generated_dir / filename).write_bytes(result.image_bytes)

        record = {
            "id": gen_id,
            "avatar_id": avatar["id"],
            "ref_avatar_ids": [r["id"] for r in ref_avatars],
            "slots": {
                "top": req.slots.top,
                "inner": req.slots.inner,
                "bottom": req.slots.bottom,
                "shoes": req.slots.shoes,
                "accessories": clean_acc_ids,
            },
            "user_prompt": req.user_prompt.strip(),
            "system_prompt": result.full_prompt,
            "model": model_info["id"],
            "image_size": req.image_size,
            "aspect_ratio": resolved_ratio,
            "interaction_id": result.interaction_id,
            "parent_generation_id": None,
            "filename": filename,
            "mime_type": result.mime_type,
            "created_at": utc_now_iso(),
        }
        db.create_generation(record)
        return {"generation": _attach_generation_url(record)}

    @app.post("/api/refine")
    def refine_outfit(req: RefineRequest) -> dict[str, Any]:
        try:
            model_info = settings_store.resolve_model(req.model, req.provider)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

        if req.image_size not in SUPPORTED_IMAGE_SIZES:
            raise HTTPException(status_code=400, detail=f"不支持的分辨率: {req.image_size}")
        if req.aspect_ratio not in SUPPORTED_ASPECT_RATIOS:
            raise HTTPException(status_code=400, detail=f"不支持的比例: {req.aspect_ratio}")

        parent = (
            db.get_generation(req.parent_generation_id)
            if req.parent_generation_id
            else None
        )
        source_image_path: Path | None = None
        if parent:
            source_image_path = generated_dir / parent["filename"]
        elif req.favorite_id:
            fav = db.get_favorite(req.favorite_id)
            if fav and fav.get("preview_filename"):
                fav_candidate = resolved_favorites_dir / fav["preview_filename"]
                gen_candidate = generated_dir / fav["preview_filename"]
                if fav_candidate.is_file():
                    source_image_path = fav_candidate
                elif gen_candidate.is_file():
                    source_image_path = gen_candidate

                if source_image_path is not None:
                    try:
                        img_width, img_height = read_image_dimensions(source_image_path)
                    except ValueError as exc:
                        raise HTTPException(
                            status_code=400,
                            detail=f"收藏成品图已损坏或无法读取，无法继续微调：{exc}",
                        ) from exc
                    inferred_ratio = infer_closest_aspect_ratio(img_width, img_height)
                    parent = {
                        "id": None,
                        "avatar_id": fav.get("avatar_id") or "",
                        "ref_avatar_ids": fav.get("ref_avatar_ids") or [],
                        "slots": fav.get("slots") or {},
                        "aspect_ratio": inferred_ratio,
                        "interaction_id": None,
                        "filename": fav["preview_filename"],
                    }

        if not parent or source_image_path is None or not source_image_path.is_file():
            raise HTTPException(status_code=404, detail="找不到要微调的历史生成记录或收藏成品图。")

        resolved_ratio = (
            parent["aspect_ratio"] if req.aspect_ratio == "auto" else req.aspect_ratio
        )

        try:
            result = service.refine_tryon(
                parent_generation=parent,
                source_image_path=source_image_path,
                refine_prompt=req.refine_prompt,
                model=model_info["id"],
                provider=model_info["provider"],
                image_size=req.image_size,
                aspect_ratio=resolved_ratio,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except RuntimeError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc
        except Exception as exc:
            raise HTTPException(
                status_code=502, detail=f"调用生图微调失败: {exc}"
            ) from exc

        gen_id = uuid.uuid4().hex
        ext = extension_for_mime(result.mime_type)
        filename = f"refine_{gen_id}{ext}"
        (generated_dir / filename).write_bytes(result.image_bytes)

        record = {
            "id": gen_id,
            "avatar_id": parent["avatar_id"],
            "ref_avatar_ids": parent["ref_avatar_ids"],
            "slots": parent["slots"],
            "user_prompt": req.refine_prompt.strip(),
            "system_prompt": result.full_prompt,
            "model": model_info["id"],
            "image_size": req.image_size,
            "aspect_ratio": resolved_ratio,
            "interaction_id": result.interaction_id,
            "parent_generation_id": parent["id"],
            "filename": filename,
            "mime_type": result.mime_type,
            "created_at": utc_now_iso(),
        }
        db.create_generation(record)
        return {"generation": _attach_generation_url(record)}

    @app.delete("/api/generations/{gen_id}")
    def delete_generation(gen_id: str) -> dict[str, Any]:
        deleted = db.delete_generation(gen_id)
        if not deleted:
            raise HTTPException(status_code=404, detail="生成记录不存在。")
        file_path = generated_dir / deleted["filename"]
        if file_path.exists():
            file_path.unlink()
        return {"deleted": True, "id": gen_id}

    # --- Lookbook Favorites ---
    def _hydrate_favorite(fav: dict[str, Any]) -> dict[str, Any]:
        slots = fav.get("slots") or {}
        ids_to_lookup: list[str] = []
        if fav.get("avatar_id"):
            ids_to_lookup.append(fav["avatar_id"])
        for k in ("top", "inner", "bottom", "shoes"):
            if slots.get(k):
                ids_to_lookup.append(slots[k])
        for aid in slots.get("accessories") or []:
            ids_to_lookup.append(aid)

        asset_map = {
            k: _attach_asset_url(v)
            for k, v in db.get_assets_by_ids(ids_to_lookup).items()
        }
        fname = fav.get("preview_filename")
        preview_url: str | None = None
        if fname:
            if (resolved_favorites_dir / fname).exists():
                preview_url = f"/files/favorites/{quote(fname)}"
            elif (generated_dir / fname).exists():
                preview_url = f"/files/generated/{quote(fname)}"
        return {
            **fav,
            "preview_url": preview_url,
            "resolved_assets": asset_map,
        }

    @app.get("/api/favorites")
    def list_favorites() -> dict[str, Any]:
        items = [_hydrate_favorite(f) for f in db.list_favorites()]
        return {"items": items}

    @app.post("/api/favorites")
    def create_favorite(req: FavoriteCreateRequest) -> dict[str, Any]:
        generation_id = (req.generation_id or "").strip() or None
        source_favorite_id = (req.source_favorite_id or "").strip() or None
        source_file: Path | None = None
        if generation_id:
            gen = db.get_generation(generation_id)
            if not gen:
                raise HTTPException(status_code=404, detail="关联的生成记录不存在。")
            candidate = generated_dir / gen["filename"]
            if not candidate.is_file():
                raise HTTPException(
                    status_code=404, detail="关联的生成效果图文件已缺失，无法收藏。"
                )
            source_file = candidate
        elif source_favorite_id:
            src_fav = db.get_favorite(source_favorite_id)
            if not src_fav:
                raise HTTPException(status_code=404, detail="关联的源收藏记录不存在。")
            preview_filename = src_fav.get("preview_filename")
            if not preview_filename:
                raise HTTPException(
                    status_code=404, detail="关联的源收藏不包含成品图，无法收藏效果图。"
                )
            fav_candidate = resolved_favorites_dir / preview_filename
            gen_candidate = generated_dir / preview_filename
            if fav_candidate.is_file():
                source_file = fav_candidate
            elif gen_candidate.is_file():
                source_file = gen_candidate
            else:
                raise HTTPException(
                    status_code=404, detail="关联的源收藏成品图文件已缺失，无法收藏。"
                )

        has_any_slot = any(
            [
                req.slots.top,
                req.slots.inner,
                req.slots.bottom,
                req.slots.shoes,
                req.slots.accessories,
            ]
        )
        if not has_any_slot and source_file is None:
            raise HTTPException(status_code=400, detail="请至少选中一件单品或关联一张效果图后再收藏。")

        fav_id = uuid.uuid4().hex
        title = req.title.strip() or f"穿搭方案 #{fav_id[:4].upper()}"

        saved_filename: str | None = None
        if source_file is not None:
            resolved_favorites_dir.mkdir(parents=True, exist_ok=True)
            safe_stem = _sanitize_filename_stem(title, f"outfit_{fav_id[:6]}")
            ext = source_file.suffix or ".png"
            saved_filename = f"{safe_stem}_{fav_id[:6]}{ext}"
            shutil.copy2(source_file, resolved_favorites_dir / saved_filename)

        record = {
            "id": fav_id,
            "title": title,
            "avatar_id": req.avatar_id,
            "ref_avatar_ids": list(dict.fromkeys(req.ref_avatar_ids)),
            "slots": {
                "top": req.slots.top,
                "inner": req.slots.inner,
                "bottom": req.slots.bottom,
                "shoes": req.slots.shoes,
                "accessories": list(dict.fromkeys(req.slots.accessories)),
            },
            "user_prompt": req.user_prompt.strip(),
            "generation_id": generation_id,
            "preview_filename": saved_filename,
            "created_at": utc_now_iso(),
        }
        db.create_favorite(record)
        return {"favorite": _hydrate_favorite(record)}

    @app.delete("/api/favorites/{fav_id}")
    def delete_favorite(fav_id: str) -> dict[str, Any]:
        deleted = db.delete_favorite(fav_id)
        if not deleted:
            raise HTTPException(status_code=404, detail="收藏记录不存在。")
        fname = deleted.get("preview_filename")
        if fname:
            fav_file = resolved_favorites_dir / fname
            if fav_file.exists():
                fav_file.unlink()
        return {"deleted": True, "id": fav_id}

    return app


app = create_app()
