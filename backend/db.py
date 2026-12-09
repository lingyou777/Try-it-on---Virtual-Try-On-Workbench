from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class Database:
    def __init__(self, db_path: Path) -> None:
        self.db_path = db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        try:
            yield conn
            conn.commit()
        finally:
            conn.close()

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS assets (
                    id TEXT PRIMARY KEY,
                    category TEXT NOT NULL,
                    name TEXT NOT NULL,
                    filename TEXT NOT NULL,
                    mime_type TEXT NOT NULL,
                    width INTEGER NOT NULL,
                    height INTEGER NOT NULL,
                    tags TEXT NOT NULL DEFAULT '[]',
                    note TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_assets_category_created
                ON assets (category, created_at DESC);

                CREATE TABLE IF NOT EXISTS generations (
                    id TEXT PRIMARY KEY,
                    avatar_id TEXT NOT NULL,
                    ref_avatar_ids TEXT NOT NULL DEFAULT '[]',
                    slots_json TEXT NOT NULL,
                    user_prompt TEXT NOT NULL DEFAULT '',
                    system_prompt TEXT NOT NULL DEFAULT '',
                    model TEXT NOT NULL,
                    image_size TEXT NOT NULL,
                    aspect_ratio TEXT NOT NULL,
                    interaction_id TEXT,
                    parent_generation_id TEXT,
                    filename TEXT NOT NULL,
                    mime_type TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_generations_created
                ON generations (created_at DESC);

                CREATE TABLE IF NOT EXISTS favorites (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    avatar_id TEXT,
                    ref_avatar_ids TEXT NOT NULL DEFAULT '[]',
                    slots_json TEXT NOT NULL,
                    user_prompt TEXT NOT NULL DEFAULT '',
                    generation_id TEXT,
                    preview_filename TEXT,
                    created_at TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_favorites_created
                ON favorites (created_at DESC);
                """
            )

    @staticmethod
    def _row_to_asset(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "id": row["id"],
            "category": row["category"],
            "name": row["name"],
            "filename": row["filename"],
            "mime_type": row["mime_type"],
            "width": row["width"],
            "height": row["height"],
            "tags": json.loads(row["tags"] or "[]"),
            "note": row["note"] or "",
            "created_at": row["created_at"],
        }

    @staticmethod
    def _row_to_generation(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "id": row["id"],
            "avatar_id": row["avatar_id"],
            "ref_avatar_ids": json.loads(row["ref_avatar_ids"] or "[]"),
            "slots": json.loads(row["slots_json"] or "{}"),
            "user_prompt": row["user_prompt"] or "",
            "system_prompt": row["system_prompt"] or "",
            "model": row["model"],
            "image_size": row["image_size"],
            "aspect_ratio": row["aspect_ratio"],
            "interaction_id": row["interaction_id"],
            "parent_generation_id": row["parent_generation_id"],
            "filename": row["filename"],
            "mime_type": row["mime_type"],
            "created_at": row["created_at"],
        }

    @staticmethod
    def _row_to_favorite(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "id": row["id"],
            "title": row["title"],
            "avatar_id": row["avatar_id"],
            "ref_avatar_ids": json.loads(row["ref_avatar_ids"] or "[]"),
            "slots": json.loads(row["slots_json"] or "{}"),
            "user_prompt": row["user_prompt"] or "",
            "generation_id": row["generation_id"],
            "preview_filename": row["preview_filename"],
            "created_at": row["created_at"],
        }

    # --- Assets ---
    def create_asset(self, record: dict[str, Any]) -> dict[str, Any]:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO assets (id, category, name, filename, mime_type, width, height, tags, note, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    record["id"],
                    record["category"],
                    record["name"],
                    record["filename"],
                    record["mime_type"],
                    record["width"],
                    record["height"],
                    json.dumps(record.get("tags", []), ensure_ascii=False),
                    record.get("note", ""),
                    record["created_at"],
                ),
            )
        return record

    def list_assets(self, category: str | None = None) -> list[dict[str, Any]]:
        with self._connect() as conn:
            if category:
                rows = conn.execute(
                    "SELECT * FROM assets WHERE category = ? ORDER BY created_at DESC",
                    (category,),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM assets ORDER BY created_at DESC"
                ).fetchall()
        return [self._row_to_asset(r) for r in rows]

    def get_asset(self, asset_id: str) -> dict[str, Any] | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM assets WHERE id = ?", (asset_id,)
            ).fetchone()
        return self._row_to_asset(row) if row else None

    def get_assets_by_ids(self, asset_ids: list[str]) -> dict[str, dict[str, Any]]:
        unique_ids = [i for i in dict.fromkeys(asset_ids) if i]
        if not unique_ids:
            return {}
        placeholders = ",".join("?" for _ in unique_ids)
        with self._connect() as conn:
            rows = conn.execute(
                f"SELECT * FROM assets WHERE id IN ({placeholders})",
                tuple(unique_ids),
            ).fetchall()
        return {row["id"]: self._row_to_asset(row) for row in rows}

    def delete_asset(self, asset_id: str) -> dict[str, Any] | None:
        asset = self.get_asset(asset_id)
        if not asset:
            return None
        with self._connect() as conn:
            conn.execute("DELETE FROM assets WHERE id = ?", (asset_id,))
        return asset

    # --- Generations ---
    def create_generation(self, record: dict[str, Any]) -> dict[str, Any]:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO generations (
                    id, avatar_id, ref_avatar_ids, slots_json, user_prompt, system_prompt,
                    model, image_size, aspect_ratio, interaction_id, parent_generation_id,
                    filename, mime_type, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    record["id"],
                    record["avatar_id"],
                    json.dumps(record.get("ref_avatar_ids", []), ensure_ascii=False),
                    json.dumps(record.get("slots", {}), ensure_ascii=False),
                    record.get("user_prompt", ""),
                    record.get("system_prompt", ""),
                    record["model"],
                    record["image_size"],
                    record["aspect_ratio"],
                    record.get("interaction_id"),
                    record.get("parent_generation_id"),
                    record["filename"],
                    record["mime_type"],
                    record["created_at"],
                ),
            )
        return record

    def list_generations(self, limit: int = 30) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM generations ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
        return [self._row_to_generation(r) for r in rows]

    def get_generation(self, gen_id: str) -> dict[str, Any] | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM generations WHERE id = ?", (gen_id,)
            ).fetchone()
        return self._row_to_generation(row) if row else None

    def delete_generation(self, gen_id: str) -> dict[str, Any] | None:
        gen = self.get_generation(gen_id)
        if not gen:
            return None
        with self._connect() as conn:
            conn.execute("DELETE FROM generations WHERE id = ?", (gen_id,))
        return gen

    def is_generated_file_referenced(self, filename: str) -> bool:
        with self._connect() as conn:
            gen_count = conn.execute(
                "SELECT COUNT(1) FROM generations WHERE filename = ?", (filename,)
            ).fetchone()[0]
            fav_count = conn.execute(
                "SELECT COUNT(1) FROM favorites WHERE preview_filename = ?", (filename,)
            ).fetchone()[0]
        return (gen_count + fav_count) > 0

    # --- Favorites (Lookbook) ---
    def create_favorite(self, record: dict[str, Any]) -> dict[str, Any]:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO favorites (
                    id, title, avatar_id, ref_avatar_ids, slots_json, user_prompt,
                    generation_id, preview_filename, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    record["id"],
                    record["title"],
                    record.get("avatar_id"),
                    json.dumps(record.get("ref_avatar_ids", []), ensure_ascii=False),
                    json.dumps(record.get("slots", {}), ensure_ascii=False),
                    record.get("user_prompt", ""),
                    record.get("generation_id"),
                    record.get("preview_filename"),
                    record["created_at"],
                ),
            )
        return record

    def list_favorites(self) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM favorites ORDER BY created_at DESC"
            ).fetchall()
        return [self._row_to_favorite(r) for r in rows]

    def get_favorite(self, fav_id: str) -> dict[str, Any] | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM favorites WHERE id = ?", (fav_id,)
            ).fetchone()
        return self._row_to_favorite(row) if row else None

    def delete_favorite(self, fav_id: str) -> dict[str, Any] | None:
        fav = self.get_favorite(fav_id)
        if not fav:
            return None
        with self._connect() as conn:
            conn.execute("DELETE FROM favorites WHERE id = ?", (fav_id,))
        return fav
