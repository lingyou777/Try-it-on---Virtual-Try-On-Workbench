"""Download optional SIL OFL 1.1 open-source Chinese fonts into frontend/fonts/.

Usage:
    python scripts/fetch_fonts.py
    python scripts/fetch_fonts.py --force
"""

from __future__ import annotations

import argparse
import io
import json
import sys
import urllib.request
import zipfile
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
FONTS_DIR = ROOT_DIR / "frontend" / "fonts"
USER_AGENT = "Try-It-On-Font-Downloader/1.0"


def _http_get_bytes(url: str, timeout: int = 120) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def _download_file(url: str, dest: Path, force: bool = False) -> None:
    if dest.exists() and not force:
        print(f"[skip] {dest.name} 已存在 ({dest.stat().st_size / 1024 / 1024:.2f} MB)")
        return
    print(f"[download] {dest.name} <- {url}")
    data = _http_get_bytes(url)
    dest.write_bytes(data)
    print(f"[ok] {dest.name} ({len(data) / 1024 / 1024:.2f} MB)")


def _download_zhuque(force: bool = False) -> None:
    dest = FONTS_DIR / "ZhuqueFangsong-Regular.ttf"
    if dest.exists() and not force:
        print(f"[skip] {dest.name} 已存在 ({dest.stat().st_size / 1024 / 1024:.2f} MB)")
        return

    releases = json.loads(
        _http_get_bytes("https://api.github.com/repos/TrionesType/zhuque/releases", timeout=30)
    )
    zip_url = None
    for rel in releases:
        for asset in rel.get("assets", []):
            if asset.get("name", "").lower().endswith(".zip"):
                zip_url = asset["browser_download_url"]
                break
        if zip_url:
            break

    if not zip_url:
        raise RuntimeError("未能从 TrionesType/zhuque Releases 找到字体压缩包。")

    print(f"[download] {dest.name} <- {zip_url}")
    raw_zip = _http_get_bytes(zip_url)
    with zipfile.ZipFile(io.BytesIO(raw_zip)) as zf:
        for info in zf.infolist():
            if info.filename.lower().endswith(".ttf"):
                dest.write_bytes(zf.read(info))
                print(f"[ok] {dest.name} ({dest.stat().st_size / 1024 / 1024:.2f} MB)")
                return
    raise RuntimeError("朱雀仿宋压缩包内未找到 .ttf 文件。")


def _download_lxgw_wenkai_screen(force: bool = False) -> None:
    dest = FONTS_DIR / "LXGWWenKaiGBScreen.ttf"
    if dest.exists() and not force:
        print(f"[skip] {dest.name} 已存在 ({dest.stat().st_size / 1024 / 1024:.2f} MB)")
        return

    rel = json.loads(
        _http_get_bytes(
            "https://api.github.com/repos/lxgw/LxgwWenKai-Screen/releases/latest",
            timeout=30,
        )
    )
    assets = rel.get("assets", [])
    url = next(
        (
            a["browser_download_url"]
            for a in assets
            if "GBScreen.ttf" in a.get("name", "") and "Mono" not in a.get("name", "")
        ),
        None,
    ) or next(
        (
            a["browser_download_url"]
            for a in assets
            if "Screen.ttf" in a.get("name", "") and "Mono" not in a.get("name", "")
        ),
        None,
    )
    if not url:
        raise RuntimeError("未能从 lxgw/LxgwWenKai-Screen Releases 找到字体文件。")
    _download_file(url, dest, force=force)


def main() -> int:
    parser = argparse.ArgumentParser(description="下载 Try it on 可选高清开源中文字体")
    parser.add_argument("--force", action="store_true", help="强制重新下载已有字体")
    args = parser.parse_args()

    FONTS_DIR.mkdir(parents=True, exist_ok=True)

    _download_zhuque(force=args.force)
    _download_lxgw_wenkai_screen(force=args.force)
    _download_file(
        "https://github.com/google/fonts/raw/main/ofl/notoserifsc/NotoSerifSC%5Bwght%5D.ttf",
        FONTS_DIR / "NotoSerifSC-VF.ttf",
        force=args.force,
    )
    _download_file(
        "https://github.com/google/fonts/raw/main/ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf",
        FONTS_DIR / "NotoSansSC-VF.ttf",
        force=args.force,
    )
    print("\n全部高清开源字体已就绪，重启或刷新页面即可生效。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
