from __future__ import annotations

import base64
import io
import math
from pathlib import Path
from PIL import Image, ImageOps, UnidentifiedImageError

STANDARD_ASPECT_RATIOS: dict[str, float] = {
    "1:1": 1.0,
    "2:3": 2.0 / 3.0,
    "3:2": 3.0 / 2.0,
    "3:4": 3.0 / 4.0,
    "4:3": 4.0 / 3.0,
    "4:5": 4.0 / 5.0,
    "5:4": 5.0 / 4.0,
    "9:16": 9.0 / 16.0,
    "16:9": 16.0 / 9.0,
}


def validate_and_normalize_upload(raw_bytes: bytes) -> tuple[bytes, str, int, int, str]:
    """Validate uploaded image, fix EXIF orientation, and return (bytes, mime_type, w, h, ext)."""
    if not raw_bytes:
        raise ValueError("上传的文件为空。")

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            img.load()
            img = ImageOps.exif_transpose(img)
            width, height = img.size
            assert width > 0 and height > 0, "图片尺寸异常"

            has_alpha = img.mode in ("RGBA", "LA") or (
                img.mode == "P" and "transparency" in img.info
            )
            out = io.BytesIO()
            if has_alpha:
                rgba = img.convert("RGBA")
                rgba.save(out, format="PNG", optimize=True)
                return out.getvalue(), "image/png", width, height, ".png"

            rgb = img.convert("RGB")
            rgb.save(out, format="JPEG", quality=92, optimize=True)
            return out.getvalue(), "image/jpeg", width, height, ".jpg"
    except UnidentifiedImageError as exc:
        raise ValueError("无法识别的图片格式，请上传 JPG、PNG 或 WEBP 图片。") from exc


def prepare_image_for_api(file_path: Path, max_edge: int = 1536) -> tuple[str, str]:
    """Load local image, downscale longest edge to <= max_edge, and return (base64_str, mime_type)."""
    if not file_path.exists():
        raise FileNotFoundError(f"图片文件不存在: {file_path}")

    with Image.open(file_path) as img:
        img.load()
        img = ImageOps.exif_transpose(img)
        w, h = img.size
        longest = max(w, h)
        if longest > max_edge:
            scale = max_edge / float(longest)
            new_size = (max(1, int(round(w * scale))), max(1, int(round(h * scale))))
            img = img.resize(new_size, Image.Resampling.LANCZOS)

        has_alpha = img.mode in ("RGBA", "LA") or (
            img.mode == "P" and "transparency" in img.info
        )
        buf = io.BytesIO()
        if has_alpha:
            img.convert("RGBA").save(buf, format="PNG", optimize=True)
            mime_type = "image/png"
        else:
            img.convert("RGB").save(buf, format="JPEG", quality=90, optimize=True)
            mime_type = "image/jpeg"

    encoded = base64.b64encode(buf.getvalue()).decode("utf-8")
    return encoded, mime_type


def infer_closest_aspect_ratio(width: int, height: int) -> str:
    """Snap source image aspect ratio to the closest supported Nano Banana ratio."""
    assert width > 0 and height > 0, "图片宽高必须大于 0"
    actual = width / float(height)
    return min(
        STANDARD_ASPECT_RATIOS.keys(),
        key=lambda ratio_key: abs(math.log(actual / STANDARD_ASPECT_RATIOS[ratio_key])),
    )


def extension_for_mime(mime_type: str) -> str:
    mapping = {
        "image/png": ".png",
        "image/jpeg": ".jpg",
        "image/jpg": ".jpg",
        "image/webp": ".webp",
    }
    return mapping.get((mime_type or "").lower(), ".png")
