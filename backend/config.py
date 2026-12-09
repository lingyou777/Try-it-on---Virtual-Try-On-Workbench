from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

DATA_DIR = Path(os.getenv("OUTFIT_DATA_DIR", str(BASE_DIR / "data")))
UPLOADS_DIR = DATA_DIR / "uploads"
GENERATED_DIR = DATA_DIR / "generated"

_raw_fav_dir = os.getenv("OUTFIT_FAVORITES_DIR", "").strip()
if _raw_fav_dir:
    _fav_path = Path(_raw_fav_dir)
    FAVORITES_IMG_DIR = _fav_path if _fav_path.is_absolute() else (BASE_DIR / _fav_path)
else:
    FAVORITES_IMG_DIR = DATA_DIR / "favorites"

FRONTEND_DIR = BASE_DIR / "frontend"
DB_PATH = DATA_DIR / "outfit_change.db"


def format_dir_label(path: Path) -> str:
    try:
        return path.resolve().relative_to(BASE_DIR.resolve()).as_posix()
    except ValueError:
        return str(path)

HOST = os.getenv("HOST", "127.0.0.1")
PORT = int(os.getenv("PORT", "8000"))
MAX_INPUT_IMAGE_EDGE = int(os.getenv("MAX_INPUT_IMAGE_EDGE", "1536"))
MAX_UPLOAD_BYTES = 20 * 1024 * 1024  # 20 MB

ASSET_CATEGORIES = ("avatar", "top", "inner", "bottom", "shoes", "accessory")
GARMENT_CATEGORIES = ("top", "inner", "bottom", "shoes", "accessory")

SUPPORTED_PROVIDERS = ("gemini", "openai_images", "openai_chat")
SUPPORTED_GEMINI_PROTOCOLS = ("interactions", "generate_content")

BUILTIN_MODELS: list[dict[str, str]] = [
    {
        "id": "gemini-nano-banana-3",
        "label": "gemini-nano-banana-3",
        "provider": "gemini",
        "group": "Google Gemini",
        "description": "Nano Banana 3 最新旗舰级生图与编辑模型",
    },
    {
        "id": "gemini-3-pro-image",
        "label": "gemini-3-pro-image",
        "provider": "gemini",
        "group": "Google Gemini",
        "description": "Nano Banana Pro 高画质专业版",
    },
    {
        "id": "gemini-3-pro-image-preview",
        "label": "gemini-3-pro-image-preview",
        "provider": "gemini",
        "group": "Google Gemini",
        "description": "Nano Banana Pro 预览版代号",
    },
    {
        "id": "gemini-nano-banana-2.1",
        "label": "gemini-nano-banana-2.1",
        "provider": "gemini",
        "group": "Google Gemini",
        "description": "Nano Banana 2.1 高速旗舰版，支持最多 14 张参考图",
    },
    {
        "id": "gemini-3.1-flash-image",
        "label": "gemini-3.1-flash-image",
        "provider": "gemini",
        "group": "Google Gemini",
        "description": "Nano Banana 2 标准高速版",
    },
    {
        "id": "gemini-3.1-flash-lite-image",
        "label": "gemini-3.1-flash-lite-image",
        "provider": "gemini",
        "group": "Google Gemini",
        "description": "Nano Banana 2 Lite 低延迟高性价比版",
    },
    {
        "id": "gpt-image-2.6-sunburst",
        "label": "gpt-image-2.6-sunburst",
        "provider": "openai_images",
        "group": "OpenAI GPT",
        "description": "GPT-Image-2.6 当前最强精细创作与编辑模型",
    },
    {
        "id": "gpt-image-2.6-flare",
        "label": "gpt-image-2.6-flare",
        "provider": "openai_images",
        "group": "OpenAI GPT",
        "description": "GPT-Image-2.6 极速交互生图模型",
    },
    {
        "id": "gpt-image-2.5-sunburst",
        "label": "gpt-image-2.5-sunburst",
        "provider": "openai_images",
        "group": "OpenAI GPT",
        "description": "GPT-Image-2.5 高精度主力模型",
    },
    {
        "id": "gpt-image-2.5-flare",
        "label": "gpt-image-2.5-flare",
        "provider": "openai_images",
        "group": "OpenAI GPT",
        "description": "GPT-Image-2.5 轻量高速模型",
    },
]

DEFAULT_IMAGE_MODEL = os.getenv("DEFAULT_IMAGE_MODEL", "gemini-nano-banana-3")
SUPPORTED_IMAGE_SIZES = ("1K", "2K")
SUPPORTED_ASPECT_RATIOS = ("auto", "3:4", "2:3", "4:5", "1:1", "9:16", "4:3", "3:2", "16:9")


def _clean_secret(value: str | None) -> str:
    val = (value or "").strip()
    if val in ("your_gemini_api_key_here", "your_openai_api_key_here"):
        return ""
    return val


def mask_secret(secret: str) -> str:
    if not secret:
        return ""
    if len(secret) <= 8:
        return "*" * len(secret)
    return f"{secret[:4]}***{secret[-4:]}"


class SettingsStore:
    """Persists local API & Base-URL settings inside data/settings.json, falling back to .env."""

    def __init__(self, data_dir: Path) -> None:
        self.path = data_dir / "settings.json"
        self.path.parent.mkdir(parents=True, exist_ok=True)

    def _read_override(self) -> dict[str, Any]:
        if not self.path.exists():
            return {}
        try:
            data = json.loads(self.path.read_text(encoding="utf-8"))
            return data if isinstance(data, dict) else {}
        except json.JSONDecodeError as exc:
            raise RuntimeError(f"配置文件损坏，请检查 {self.path}: {exc}") from exc

    def _write_override(self, data: dict[str, Any]) -> None:
        self.path.write_text(
            json.dumps(data, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

    def get_effective(self) -> dict[str, Any]:
        load_dotenv(BASE_DIR / ".env", override=False)
        override = self._read_override()

        gemini_api_key = _clean_secret(
            override["gemini_api_key"]
            if "gemini_api_key" in override
            else os.getenv("GEMINI_API_KEY", "")
        )
        gemini_base_url = (
            override["gemini_base_url"]
            if "gemini_base_url" in override
            else os.getenv("GEMINI_BASE_URL", "")
        ).strip().rstrip("/")

        gemini_protocol = (
            override["gemini_protocol"]
            if "gemini_protocol" in override
            else os.getenv("GEMINI_PROTOCOL", "interactions")
        ).strip()
        if gemini_protocol not in SUPPORTED_GEMINI_PROTOCOLS:
            gemini_protocol = "interactions"

        openai_api_key = _clean_secret(
            override["openai_api_key"]
            if "openai_api_key" in override
            else os.getenv("OPENAI_API_KEY", "")
        )
        openai_base_url = (
            override["openai_base_url"]
            if "openai_base_url" in override
            else os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1")
        ).strip().rstrip("/") or "https://api.openai.com/v1"

        raw_custom_models = override.get("custom_models", [])
        custom_models: list[dict[str, str]] = []
        if isinstance(raw_custom_models, list):
            for entry in raw_custom_models:
                if not isinstance(entry, dict):
                    continue
                mid = str(entry.get("id", "")).strip()
                provider = str(entry.get("provider", "openai_chat")).strip()
                if not mid or provider not in SUPPORTED_PROVIDERS:
                    continue
                label = str(entry.get("label", "")).strip() or mid
                custom_models.append(
                    {
                        "id": mid,
                        "label": label,
                        "provider": provider,
                        "group": "自定义中转模型",
                        "description": f"自定义模型 ({provider})",
                    }
                )

        return {
            "gemini_api_key": gemini_api_key,
            "gemini_base_url": gemini_base_url,
            "gemini_protocol": gemini_protocol,
            "openai_api_key": openai_api_key,
            "openai_base_url": openai_base_url,
            "custom_models": custom_models,
        }

    def get_all_models(self) -> list[dict[str, str]]:
        eff = self.get_effective()
        seen: set[str] = set()
        merged: list[dict[str, str]] = []
        for m in BUILTIN_MODELS:
            merged.append(m)
            seen.add(m["id"])
        for cm in eff["custom_models"]:
            if cm["id"] not in seen:
                merged.append(cm)
                seen.add(cm["id"])
        return merged

    def resolve_model(self, model_id: str, explicit_provider: str | None = None) -> dict[str, str]:
        if explicit_provider and explicit_provider not in SUPPORTED_PROVIDERS:
            raise ValueError(f"不支持的接口协议: {explicit_provider}")
        for m in self.get_all_models():
            if m["id"] == model_id:
                if explicit_provider:
                    return {**m, "provider": explicit_provider}
                return m
        # Allow ad-hoc relay model IDs if a valid provider is explicitly supplied
        if explicit_provider and model_id.strip():
            return {
                "id": model_id.strip(),
                "label": model_id.strip(),
                "provider": explicit_provider,
                "group": "自定义中转模型",
                "description": "",
            }
        raise ValueError(f"未找到模型 {model_id}，请从下拉列表选择或在「API 与模型设置」中添加自定义中转模型。")

    def get_public_view(self) -> dict[str, Any]:
        eff = self.get_effective()
        return {
            "gemini_configured": bool(eff["gemini_api_key"]),
            "gemini_api_key_masked": mask_secret(eff["gemini_api_key"]),
            "gemini_base_url": eff["gemini_base_url"],
            "gemini_protocol": eff["gemini_protocol"],
            "openai_configured": bool(eff["openai_api_key"]),
            "openai_api_key_masked": mask_secret(eff["openai_api_key"]),
            "openai_base_url": eff["openai_base_url"],
            "custom_models": eff["custom_models"],
        }

    def update(self, patch: dict[str, Any]) -> dict[str, Any]:
        current = self._read_override()

        # Keys: None means keep unchanged; empty string "" explicitly clears override
        for secret_field in ("gemini_api_key", "openai_api_key"):
            if secret_field in patch and patch[secret_field] is not None:
                current[secret_field] = _clean_secret(str(patch[secret_field]))

        if "gemini_base_url" in patch and patch["gemini_base_url"] is not None:
            current["gemini_base_url"] = str(patch["gemini_base_url"]).strip().rstrip("/")

        if "openai_base_url" in patch and patch["openai_base_url"] is not None:
            current["openai_base_url"] = (
                str(patch["openai_base_url"]).strip().rstrip("/")
                or "https://api.openai.com/v1"
            )

        if "gemini_protocol" in patch and patch["gemini_protocol"] is not None:
            proto = str(patch["gemini_protocol"]).strip()
            if proto not in SUPPORTED_GEMINI_PROTOCOLS:
                raise ValueError(f"不支持的 Gemini 协议模式: {proto}")
            current["gemini_protocol"] = proto

        if "custom_models" in patch and patch["custom_models"] is not None:
            cleaned: list[dict[str, str]] = []
            seen: set[str] = set()
            for item in patch["custom_models"]:
                mid = str(item.get("id", "")).strip()
                provider = str(item.get("provider", "openai_chat")).strip()
                label = str(item.get("label", "")).strip() or mid
                if not mid:
                    continue
                if provider not in SUPPORTED_PROVIDERS:
                    raise ValueError(f"自定义模型 {mid} 的协议无效: {provider}")
                if mid in seen:
                    continue
                seen.add(mid)
                cleaned.append({"id": mid, "label": label, "provider": provider})
            current["custom_models"] = cleaned

        self._write_override(current)
        return self.get_public_view()
