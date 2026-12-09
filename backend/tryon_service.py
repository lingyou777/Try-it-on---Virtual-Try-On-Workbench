from __future__ import annotations

import base64
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import httpx

from backend.config import MAX_INPUT_IMAGE_EDGE, SettingsStore
from backend.image_utils import extension_for_mime, prepare_image_for_api

DEFAULT_SYSTEM_PROMPT = """You are a photorealistic virtual try-on image editor.
Your ONLY task is to dress the target person from Image 1 in the specific clothing, footwear, and accessory items provided in the subsequent reference images.

Strict Generation Boundaries:
1. Garment-Only Replacement: Replace ONLY the garment/footwear/accessory categories explicitly mapped below. Leave any unmapped garments from Image 1 intact unless naturally occluded by a newly layered piece.
2. Strict Identity & Body Preservation: Keep the exact face, facial features, expression, hairstyle, skin tone, real body proportions, height, hands, and pose of the person in Image 1 unchanged. Do NOT slim, lengthen, or alter the subject's real physique to flatter the clothes.
3. Strict Scene & Framing Preservation: Keep the exact background, camera angle, framing, perspective, and ambient lighting of Image 1 unchanged.
4. Garment Fidelity & Isolation: Faithfully reproduce each reference item's exact color, fabric texture, pattern, prints, logos, seams, buttons, zippers, cut, and silhouette. Ignore any models, mannequins, hangers, backgrounds, or unrelated garments visible inside the reference item photos.
5. Physical Realism: Render natural garment layering (inner layer worn under outer top/jacket), realistic fabric drape, gravity wrinkles, accurate physical occlusion, and consistent shadows and color temperature matching Image 1."""

REFINE_BOUNDARY_PROMPT = """Edit the previously generated virtual try-on photograph according to the user's fine-tuning request below.
Strict Boundaries:
- Keep the person's exact face, hairstyle, real body proportions, pose, and background completely consistent with the previous image unless the user explicitly asks otherwise.
- Apply ONLY the requested styling/garment/fit adjustments naturally with realistic fabric folds, occlusion, and matching lighting."""

SLOT_DESCRIPTIONS = {
    "top": "Top / Outerwear — replace the person's upper-body garment (or outer layer if an inner layer is also provided) with ONLY this top/outerwear item.",
    "inner": "Inner Layer / Base Top — wear this item underneath the outer top (or as the main top if no outer top is provided), preserving collar/hem layering naturally.",
    "bottom": "Bottoms (Pants / Skirt) — replace the person's lower-body garment with ONLY this bottom item, preserving its exact cut, length, material, and drape.",
    "shoes": "Footwear — replace the person's shoes with ONLY this pair of shoes, matching foot perspective, ground contact, and shadows.",
    "accessory": "Accessory — have the person wear or carry ONLY this accessory naturally in its appropriate position (e.g., eyewear on face, headwear on head, bag on shoulder/hand, watch/jewelry on wrist/neck).",
}

DATA_URI_RE = re.compile(r"data:(image/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\r\n]+)")
MD_IMAGE_URL_RE = re.compile(r"!\[[^\]]*\]\((https?://[^\s)]+)\)")
HTTP_IMAGE_URL_RE = re.compile(r"(https?://[^\s\"'<>]+\.(?:png|jpg|jpeg|webp)(?:\?[^\s\"'<>]*)?)", re.IGNORECASE)


@dataclass
class PreparedImage:
    role: str
    b64_data: str
    raw_bytes: bytes
    mime_type: str


@dataclass
class TryOnResult:
    image_bytes: bytes
    mime_type: str
    interaction_id: str | None
    full_prompt: str


def normalize_openai_v1_base(base_url: str) -> str:
    cleaned = (base_url or "https://api.openai.com/v1").strip().rstrip("/")
    if not cleaned:
        return "https://api.openai.com/v1"
    if cleaned.endswith("/v1") or cleaned.endswith("/v1beta"):
        return cleaned
    return f"{cleaned}/v1"


def normalize_gemini_rest_base(base_url: str) -> str:
    cleaned = (base_url or "https://generativelanguage.googleapis.com").strip().rstrip("/")
    if not cleaned:
        return "https://generativelanguage.googleapis.com"
    for suffix in ("/v1beta", "/v1"):
        if cleaned.endswith(suffix):
            cleaned = cleaned[: -len(suffix)]
    return cleaned


def map_openai_image_size(aspect_ratio: str) -> str:
    if aspect_ratio == "1:1":
        return "1024x1024"
    if aspect_ratio in ("3:4", "2:3", "4:5", "9:16"):
        return "1024x1536"
    if aspect_ratio in ("4:3", "3:2", "5:4", "16:9"):
        return "1536x1024"
    return "auto"


def map_openai_quality(image_size: str) -> str:
    return "high" if image_size == "2K" else "medium"


def build_tryon_payload(
    avatar_item: dict[str, Any],
    ref_avatar_items: list[dict[str, Any]],
    garment_entries: list[tuple[str, dict[str, Any]]],
    uploads_dir: Path,
    user_prompt: str = "",
    max_edge: int = MAX_INPUT_IMAGE_EDGE,
) -> tuple[list[PreparedImage], str]:
    """Assemble ordered prepared images and deterministic numbered image mapping."""
    if not garment_entries:
        raise ValueError("请至少选择一件服饰单品（上装、内搭、下装、鞋子或配饰）。")

    ordered_paths: list[tuple[str, Path]] = []
    mapping_lines: list[str] = []

    ordered_paths.append(("primary_avatar", uploads_dir / avatar_item["filename"]))
    mapping_lines.append(
        "- Image 1 (Primary Subject & Base Scene): The target person and original scene. Strictly preserve face, body build, pose, framing, lighting, and background."
    )

    for ref_item in ref_avatar_items:
        idx = len(ordered_paths) + 1
        ordered_paths.append(("ref_avatar", uploads_dir / ref_item["filename"]))
        mapping_lines.append(
            f"- Image {idx} (Identity Reference Only): Additional angle/close-up of the SAME person in Image 1 to strengthen facial likeness. Do NOT copy this image's pose, clothes, or background."
        )

    for slot_key, item in garment_entries:
        idx = len(ordered_paths) + 1
        ordered_paths.append((slot_key, uploads_dir / item["filename"]))
        desc = SLOT_DESCRIPTIONS[slot_key]
        item_label = f" ({item['name']})" if item.get("name") else ""
        mapping_lines.append(f"- Image {idx} [{slot_key.upper()}{item_label}]: {desc}")

    assert len(ordered_paths) <= 14, (
        f"单次最多支持 14 张参考图，当前共 {len(ordered_paths)} 张。"
    )

    prompt_sections = [
        DEFAULT_SYSTEM_PROMPT,
        "Reference Image Mapping:\n" + "\n".join(mapping_lines),
    ]

    cleaned_user_prompt = (user_prompt or "").strip()
    if cleaned_user_prompt:
        prompt_sections.append(
            "User Styling & Fine-Tuning Instructions (apply carefully while respecting the identity and scene boundaries above):\n"
            + cleaned_user_prompt
        )

    prompt_sections.append(
        "Output a single natural, candid full-body photograph matching Image 1's framing and realism."
    )
    full_prompt = "\n\n".join(prompt_sections)

    prepared: list[PreparedImage] = []
    for role, img_path in ordered_paths:
        b64_data, mime_type = prepare_image_for_api(img_path, max_edge=max_edge)
        prepared.append(
            PreparedImage(
                role=role,
                b64_data=b64_data,
                raw_bytes=base64.b64decode(b64_data),
                mime_type=mime_type,
            )
        )

    assert len(prepared) == len(ordered_paths)
    return prepared, full_prompt


def _extract_image_from_interaction(interaction: Any) -> tuple[bytes, str]:
    output_image = getattr(interaction, "output_image", None)
    if output_image and getattr(output_image, "data", None):
        mime = getattr(output_image, "mime_type", None) or "image/png"
        return base64.b64decode(output_image.data), mime

    steps = getattr(interaction, "steps", None) or []
    for step in reversed(steps):
        if getattr(step, "type", None) == "model_output":
            for block in getattr(step, "content", None) or []:
                if getattr(block, "type", None) == "image" and getattr(block, "data", None):
                    mime = getattr(block, "mime_type", None) or "image/png"
                    return base64.b64decode(block.data), mime

    output_text = getattr(interaction, "output_text", None)
    detail = f" 模型返回文本：{output_text}" if output_text else ""
    raise RuntimeError(f"Gemini Interactions 未返回图像数据。{detail}")


def _detect_mime_from_bytes(img_bytes: bytes, fallback: str = "image/png") -> str:
    if img_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if img_bytes.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if img_bytes.startswith(b"RIFF") and img_bytes[8:12] == b"WEBP":
        return "image/webp"
    return fallback


def _download_image_url(url: str) -> tuple[bytes, str]:
    resp = httpx.get(url, timeout=90.0, follow_redirects=True)
    resp.raise_for_status()
    content_type = resp.headers.get("content-type", "").split(";")[0].strip().lower()
    mime = content_type if content_type.startswith("image/") else _detect_mime_from_bytes(resp.content)
    return resp.content, mime


def _extract_image_from_url_or_data_uri(value: str) -> tuple[bytes, str] | None:
    match = DATA_URI_RE.search(value)
    if match:
        mime = match.group(1)
        b64 = re.sub(r"\s+", "", match.group(2))
        return base64.b64decode(b64), mime
    if value.startswith("http://") or value.startswith("https://"):
        return _download_image_url(value)
    return None


class TryOnService:
    def __init__(self, settings_store: SettingsStore) -> None:
        self.settings_store = settings_store

    def _build_gemini_sdk_client(self, api_key: str, base_url: str) -> Any:
        from google import genai

        if base_url:
            return genai.Client(api_key=api_key, http_options={"base_url": base_url})
        return genai.Client(api_key=api_key)

    def _call_gemini_interactions(
        self,
        *,
        api_key: str,
        base_url: str,
        model: str,
        prompt: str,
        images: list[PreparedImage],
        image_size: str,
        aspect_ratio: str,
        previous_interaction_id: str | None = None,
    ) -> TryOnResult:
        client = self._build_gemini_sdk_client(api_key, base_url)
        response_format: dict[str, Any] = {
            "type": "image",
            "image_size": image_size,
            "aspect_ratio": aspect_ratio,
        }

        if previous_interaction_id:
            interaction = client.interactions.create(
                model=model,
                input=prompt,
                previous_interaction_id=previous_interaction_id,
                response_format=response_format,
            )
        else:
            input_blocks: list[dict[str, Any]] = [{"type": "text", "text": prompt}]
            for img in images:
                input_blocks.append(
                    {
                        "type": "image",
                        "data": img.b64_data,
                        "mime_type": img.mime_type,
                    }
                )
            interaction = client.interactions.create(
                model=model,
                input=input_blocks,
                response_format=response_format,
            )

        image_bytes, mime_type = _extract_image_from_interaction(interaction)
        return TryOnResult(
            image_bytes=image_bytes,
            mime_type=mime_type,
            interaction_id=getattr(interaction, "id", None),
            full_prompt=prompt,
        )

    def _call_gemini_generate_content(
        self,
        *,
        api_key: str,
        base_url: str,
        model: str,
        prompt: str,
        images: list[PreparedImage],
        image_size: str,
        aspect_ratio: str,
    ) -> TryOnResult:
        root = normalize_gemini_rest_base(base_url)
        url = f"{root}/v1beta/models/{model}:generateContent"

        parts: list[dict[str, Any]] = [{"text": prompt}]
        for img in images:
            parts.append(
                {
                    "inlineData": {
                        "mimeType": img.mime_type,
                        "data": img.b64_data,
                    }
                }
            )

        body: dict[str, Any] = {
            "contents": [{"role": "user", "parts": parts}],
            "generationConfig": {
                "responseModalities": ["IMAGE", "TEXT"],
                "imageConfig": {
                    "aspectRatio": aspect_ratio,
                    "imageSize": image_size,
                },
            },
        }

        resp = httpx.post(
            url,
            headers={
                "x-goog-api-key": api_key,
                "Content-Type": "application/json",
            },
            json=body,
            timeout=180.0,
        )
        if resp.status_code >= 400:
            raise RuntimeError(
                f"Gemini generateContent 返回错误 ({resp.status_code}): {resp.text[:500]}"
            )

        data = resp.json()
        text_fragments: list[str] = []
        for cand in data.get("candidates") or []:
            content = cand.get("content") or {}
            for part in content.get("parts") or []:
                inline = part.get("inlineData") or part.get("inline_data")
                if inline and inline.get("data"):
                    raw = base64.b64decode(inline["data"])
                    mime = (
                        inline.get("mimeType")
                        or inline.get("mime_type")
                        or _detect_mime_from_bytes(raw)
                    )
                    return TryOnResult(
                        image_bytes=raw,
                        mime_type=mime,
                        interaction_id=None,
                        full_prompt=prompt,
                    )
                if part.get("text"):
                    text_fragments.append(str(part["text"]))

        detail = f" 返回文本：{' '.join(text_fragments)[:300]}" if text_fragments else ""
        raise RuntimeError(f"Gemini generateContent 未返回图像数据。{detail}")

    def _call_openai_images_edit(
        self,
        *,
        api_key: str,
        base_url: str,
        model: str,
        prompt: str,
        images: list[PreparedImage],
        image_size: str,
        aspect_ratio: str,
    ) -> TryOnResult:
        v1_base = normalize_openai_v1_base(base_url)
        url = f"{v1_base}/images/edits"

        files = []
        for idx, img in enumerate(images, start=1):
            ext = extension_for_mime(img.mime_type)
            files.append(
                ("image[]", (f"ref_{idx}{ext}", img.raw_bytes, img.mime_type))
            )

        form_data = {
            "model": model,
            "prompt": prompt,
            "size": map_openai_image_size(aspect_ratio),
            "quality": map_openai_quality(image_size),
        }

        resp = httpx.post(
            url,
            headers={"Authorization": f"Bearer {api_key}"},
            data=form_data,
            files=files,
            timeout=180.0,
        )
        if resp.status_code >= 400:
            raise RuntimeError(
                f"OpenAI Images API 返回错误 ({resp.status_code}): {resp.text[:500]}"
            )

        payload = resp.json()
        items = payload.get("data") or []
        if not items:
            raise RuntimeError(f"OpenAI Images API 未返回图像数据: {resp.text[:300]}")

        first = items[0]
        if first.get("b64_json"):
            raw = base64.b64decode(first["b64_json"])
            mime = _detect_mime_from_bytes(raw)
            return TryOnResult(
                image_bytes=raw,
                mime_type=mime,
                interaction_id=None,
                full_prompt=prompt,
            )
        if first.get("url"):
            raw, mime = _download_image_url(first["url"])
            return TryOnResult(
                image_bytes=raw,
                mime_type=mime,
                interaction_id=None,
                full_prompt=prompt,
            )
        raise RuntimeError(f"无法解析 OpenAI Images API 响应: {str(first)[:300]}")

    def _call_openai_chat_completions(
        self,
        *,
        api_key: str,
        base_url: str,
        model: str,
        prompt: str,
        images: list[PreparedImage],
    ) -> TryOnResult:
        v1_base = normalize_openai_v1_base(base_url)
        url = f"{v1_base}/chat/completions"

        content: list[dict[str, Any]] = [{"type": "text", "text": prompt}]
        for img in images:
            content.append(
                {
                    "type": "image_url",
                    "image_url": {
                        "url": f"data:{img.mime_type};base64,{img.b64_data}",
                    },
                }
            )

        body = {
            "model": model,
            "messages": [{"role": "user", "content": content}],
        }

        resp = httpx.post(
            url,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json=body,
            timeout=180.0,
        )
        if resp.status_code >= 400:
            raise RuntimeError(
                f"OpenAI Chat 兼容接口返回错误 ({resp.status_code}): {resp.text[:500]}"
            )

        data = resp.json()
        choices = data.get("choices") or []
        if not choices:
            raise RuntimeError(f"中转站未返回有效 choices: {resp.text[:300]}")

        message = choices[0].get("message") or {}

        # 1. OpenRouter / newer OpenAI-compat message.images field
        for img_entry in message.get("images") or []:
            url_val = (
                (img_entry.get("image_url") or {}).get("url")
                if isinstance(img_entry, dict)
                else None
            )
            if url_val:
                extracted = _extract_image_from_url_or_data_uri(url_val)
                if extracted:
                    raw, mime = extracted
                    return TryOnResult(raw, mime, None, prompt)

        # 2. Structured list content blocks
        msg_content = message.get("content")
        if isinstance(msg_content, list):
            text_parts: list[str] = []
            for part in msg_content:
                if not isinstance(part, dict):
                    continue
                if part.get("type") == "image_url":
                    u = (part.get("image_url") or {}).get("url") or ""
                    extracted = _extract_image_from_url_or_data_uri(u)
                    if extracted:
                        raw, mime = extracted
                        return TryOnResult(raw, mime, None, prompt)
                if part.get("type") == "text" and part.get("text"):
                    text_parts.append(str(part["text"]))
            msg_content = "\n".join(text_parts)

        # 3. String content with data URI or markdown/HTTP image URL
        if isinstance(msg_content, str):
            data_match = DATA_URI_RE.search(msg_content)
            if data_match:
                mime = data_match.group(1)
                raw = base64.b64decode(re.sub(r"\s+", "", data_match.group(2)))
                return TryOnResult(raw, mime, None, prompt)

            md_match = MD_IMAGE_URL_RE.search(msg_content)
            if md_match:
                raw, mime = _download_image_url(md_match.group(1))
                return TryOnResult(raw, mime, None, prompt)

            url_match = HTTP_IMAGE_URL_RE.search(msg_content)
            if url_match:
                raw, mime = _download_image_url(url_match.group(1))
                return TryOnResult(raw, mime, None, prompt)

        snippet = str(msg_content)[:300] if msg_content else resp.text[:300]
        raise RuntimeError(f"OpenAI Chat 兼容接口未返回图像内容，返回内容：{snippet}")

    def _dispatch(
        self,
        *,
        provider: str,
        model: str,
        prompt: str,
        images: list[PreparedImage],
        image_size: str,
        aspect_ratio: str,
        previous_interaction_id: str | None = None,
    ) -> TryOnResult:
        cfg = self.settings_store.get_effective()

        if provider == "gemini":
            api_key = cfg["gemini_api_key"]
            if not api_key:
                raise RuntimeError(
                    "尚未配置 Gemini API Key。请点击右上角「API 设置」或编辑 .env 填入 GEMINI_API_KEY。"
                )
            base_url = cfg["gemini_base_url"]
            protocol = cfg["gemini_protocol"]
            if protocol == "generate_content":
                return self._call_gemini_generate_content(
                    api_key=api_key,
                    base_url=base_url,
                    model=model,
                    prompt=prompt,
                    images=images,
                    image_size=image_size,
                    aspect_ratio=aspect_ratio,
                )
            return self._call_gemini_interactions(
                api_key=api_key,
                base_url=base_url,
                model=model,
                prompt=prompt,
                images=images,
                image_size=image_size,
                aspect_ratio=aspect_ratio,
                previous_interaction_id=previous_interaction_id,
            )

        if provider in ("openai_images", "openai_chat"):
            api_key = cfg["openai_api_key"]
            if not api_key:
                raise RuntimeError(
                    "尚未配置 OpenAI / 中转站 API Key。请点击右上角「API 设置」或编辑 .env 填入 OPENAI_API_KEY。"
                )
            base_url = cfg["openai_base_url"]
            if provider == "openai_images":
                return self._call_openai_images_edit(
                    api_key=api_key,
                    base_url=base_url,
                    model=model,
                    prompt=prompt,
                    images=images,
                    image_size=image_size,
                    aspect_ratio=aspect_ratio,
                )
            return self._call_openai_chat_completions(
                api_key=api_key,
                base_url=base_url,
                model=model,
                prompt=prompt,
                images=images,
            )

        raise ValueError(f"不支持的生图协议: {provider}")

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
        prepared_images, full_prompt = build_tryon_payload(
            avatar_item=avatar_item,
            ref_avatar_items=ref_avatar_items,
            garment_entries=garment_entries,
            uploads_dir=uploads_dir,
            user_prompt=user_prompt,
        )
        return self._dispatch(
            provider=provider,
            model=model,
            prompt=full_prompt,
            images=prepared_images,
            image_size=image_size,
            aspect_ratio=aspect_ratio,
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
        cleaned = (refine_prompt or "").strip()
        if not cleaned:
            raise ValueError("请输入微调提示词后再继续微调。")

        full_prompt = f"{REFINE_BOUNDARY_PROMPT}\n\nUser Fine-Tuning Request:\n{cleaned}"
        cfg = self.settings_store.get_effective()
        prev_id = parent_generation.get("interaction_id")

        if provider == "gemini" and cfg["gemini_protocol"] == "interactions" and prev_id:
            return self._dispatch(
                provider=provider,
                model=model,
                prompt=full_prompt,
                images=[],
                image_size=image_size,
                aspect_ratio=aspect_ratio,
                previous_interaction_id=prev_id,
            )

        b64_data, mime_type = prepare_image_for_api(
            source_image_path,
            max_edge=MAX_INPUT_IMAGE_EDGE,
        )
        parent_img = PreparedImage(
            role="previous_generation",
            b64_data=b64_data,
            raw_bytes=base64.b64decode(b64_data),
            mime_type=mime_type,
        )
        return self._dispatch(
            provider=provider,
            model=model,
            prompt=full_prompt,
            images=[parent_img],
            image_size=image_size,
            aspect_ratio=aspect_ratio,
        )
