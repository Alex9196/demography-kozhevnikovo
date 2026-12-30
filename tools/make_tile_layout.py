# -*- coding: utf-8 -*-
"""Черновик гекс-раскладки НП для плиточной карты (этап 3, вкладка «Карта НП»).

Геокодирует активные НП справочника (Nominatim/OSM, с кэшем), квантует
координаты на гекс-сетку, разрешает коллизии (несколько НП в одной ячейке)
и пишет черновик OUT/np_tiles_draft.json. Финальная раскладка после ручной
доводки живёт в dashboard/data/np_tiles.json и скриптом не перезаписывается.

Запуск: python tools/make_tile_layout.py
Требуется интернет (только для НП, которых нет в кэше OUT/geocode_cache.json).
"""
from __future__ import annotations

import json
import math
import sqlite3
import time
import urllib.parse
import urllib.request
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
DB_PATH = BASE / "data" / "demography.db"
CACHE_PATH = BASE / "OUT" / "geocode_cache.json"
DRAFT_PATH = BASE / "OUT" / "np_tiles_draft.json"

# шаг гекс-сетки в метрах (расстояние между центрами соседних ячеек)
HEX_STEP_M = 7500
UA = {"User-Agent": "kozhevnikovo-demography-tilemap/1.0 (local analytics)"}

# грубая рамка Кожевниковского района: шир. 55.2–57.5, долг. 81.5–86.0
BBOX = (81.5, 55.2, 86.0, 57.5)

TYPE_FULL = {"с": "село", "дер": "деревня", "п": "посёлок", "ст": "станция"}

# координаты, которых нет в OSM/Nominatim (найдены вручную через Overpass)
MANUAL_COORDS = {
    # деревня у с. Вороново (Overpass: place-узел «Красный Яр», 56.085, 83.862)
    "Красный Яр Вороновский": (83.862213, 56.084995),
}

# соседи в аксиальных координатах (pointy-top)
DIRS = [(1, 0), (1, -1), (0, -1), (-1, 0), (-1, 1), (0, 1)]


def hex_round(q: float, r: float) -> tuple[int, int]:
    """Округление дробных аксиальных координат до ближайшей ячейки."""
    s = -q - r
    rq, rr, rs = round(q), round(r), round(s)
    dq, dr, ds = abs(rq - q), abs(rr - r), abs(rs - s)
    if dq > dr and dq > ds:
        rq = -rr - rs
    elif dr > ds:
        rr = -rq - rs
    return rq, rr


def lonlat_to_m(lon: float, lat: float, ref_lon: float, ref_lat: float) -> tuple[float, float]:
    """Эквивалентная прямоугольная проекция в метрах относительно референсной точки."""
    x = math.radians(lon - ref_lon) * 6371000 * math.cos(math.radians(ref_lat))
    y = math.radians(lat - ref_lat) * 6371000
    return x, y


def quantize(lon: float, lat: float, ref_lon: float, ref_lat: float) -> tuple[int, int]:
    """Координаты -> аксиальные координаты гекс-ячейки (pointy-top, шаг HEX_STEP_M)."""
    x, y = lonlat_to_m(lon, lat, ref_lon, ref_lat)
    size = HEX_STEP_M / math.sqrt(3)  # радиус гекса (центр -> вершина)
    q = (2 / 3 * x) / size
    r = (-1 / 3 * x + math.sqrt(3) / 3 * y) / size
    return hex_round(q, r)


def cell_center(q: int, r: int, ref_lon: float, ref_lat: float) -> tuple[float, float]:
    """Центр ячейки в метрах (для оценки искажения при коллизиях)."""
    size = HEX_STEP_M / math.sqrt(3)
    x = size * 3 / 2 * q
    y = size * math.sqrt(3) * (r + q / 2)
    return x, y


def _in_bbox(lon: float, lat: float) -> bool:
    lon0, lat0, lon1, lat1 = BBOX
    return lon0 <= lon <= lon1 and lat0 <= lat <= lat1


def geocode(np_name: str, type_name: str, cache: dict) -> tuple[float, float] | None:
    if np_name in MANUAL_COORDS:
        return MANUAL_COORDS[np_name]
    if np_name in cache:
        v = cache[np_name]
        return (v["lon"], v["lat"]) if v else None
    type_full = TYPE_FULL.get(type_name, type_name)
    queries = [
        f"{type_full} {np_name}, Кожевниковский район, Томская область",
        f"{np_name}, Кожевниковский район, Томская область",
        f"{type_full} {np_name}, Томская область",
        f"{np_name}, Томская область",
    ]
    for query in queries:
        url = "https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode(
            {"q": query, "format": "json", "limit": 1, "accept-language": "ru"})
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA),
                                        timeout=20) as resp:
                rows = json.loads(resp.read().decode("utf-8"))
        except Exception as e:  # noqa: BLE001 — проблема видна в отчёте
            print(f"  ! геокодинг не удался ({np_name}): {e}")
            time.sleep(1.1)
            continue
        time.sleep(1.1)  # политика Nominatim: не более 1 запроса в секунду
        if not rows:
            continue
        lon, lat = float(rows[0]["lon"]), float(rows[0]["lat"])
        if not _in_bbox(lon, lat):
            print(f"  ! вне рамки района ({np_name}): {lat:.3f},{lon:.3f} — {query}")
            continue
        cache[np_name] = {"lon": lon, "lat": lat}
        return lon, lat
    print(f"  ! не найдено: {np_name} ({type_name})")
    cache[np_name] = None
    return None


def resolve_collisions(items: list[dict], ref_lon: float, ref_lat: float) -> None:
    """Разносит НП, попавшие в одну ячейку, по соседним свободным.

    В ячейке остаётся НП с большей численностью из справочника, остальные
    сдвигаются в ближайшую свободную ячейку (по метрам от исходной точки).
    """
    for _ in range(20):  # ограничение итераций на случай плотных скоплений
        by_cell: dict[tuple[int, int], list[dict]] = {}
        for it in items:
            by_cell.setdefault((it["q"], it["r"]), []).append(it)
        busy = set(by_cell)
        moved = False
        for cell, group in sorted(by_cell.items()):
            if len(group) < 2:
                continue
            group.sort(key=lambda it: -it["population_ref"])
            for it in group[1:]:
                orig_x, orig_y = lonlat_to_m(it["lon"], it["lat"], ref_lon, ref_lat)
                best, best_d = None, None
                # кольцами радиуса 1..4 ищем свободную ячейку ближе всего к точке
                for radius in range(1, 5):
                    cands = []
                    q0, r0 = cell
                    for dq in range(-radius, radius + 1):
                        for dr in range(-radius, radius + 1):
                            if max(abs(dq), abs(dr), abs(-dq - dr)) != radius:
                                continue
                            cands.append((q0 + dq, r0 + dr))
                    for cand in cands:
                        if cand in busy:
                            continue
                        cx, cy = cell_center(*cand, ref_lon, ref_lat)
                        d = math.hypot(cx - orig_x, cy - orig_y)
                        if best_d is None or d < best_d:
                            best, best_d = cand, d
                    if best is not None:
                        break
                if best is None:
                    continue
                busy.discard(cell)
                busy.add(best)
                it["q"], it["r"] = best
                moved = True
        if not moved:
            return


def ascii_preview(items: list[dict]) -> None:
    """Печать схемы в консоль для быстрой ручной проверки."""
    qs = [it["q"] for it in items]
    rs = [it["r"] for it in items]
    cells = {(it["q"], it["r"]): it["np"] for it in items}
    print("\n--- черновик раскладки (схема) ---")
    for r in range(min(rs) - 1, max(rs) + 2):
        line = " " * ((r - min(rs)) % 2)
        for q in range(min(qs) - 1, max(qs) + 2):
            name = cells.get((q, r))
            line += (name[0] if name else "·") + " "
        print(f"r={r:3d}  {line}")
    print("--- легенда ---")
    for it in sorted(items, key=lambda x: (x["r"], x["q"])):
        print(f"  ({it['q']:+d},{it['r']:+d})  {it['np']}")


def main() -> None:
    conn = sqlite3.connect(DB_PATH)
    try:
        c = conn.cursor()
        nps = [{"np": r[0], "type": r[1], "population_ref": r[2]}
               for r in c.execute(
                   "SELECT np, type_name, population_ref FROM np_ref "
                   "WHERE active=1 ORDER BY population_ref DESC")]
    finally:
        conn.close()

    cache: dict = {}
    if CACHE_PATH.exists():
        cache = json.loads(CACHE_PATH.read_text(encoding="utf-8"))
    # неудачные попытки (null) не кэшируем насовсем — даём шанс новым вариантам запроса
    cache = {k: v for k, v in cache.items() if v}

    geo: dict[str, tuple[float, float]] = {}
    for it in nps:
        res = geocode(it["np"], it["type"], cache)
        if res:
            geo[it["np"]] = res
        else:
            print(f"  ! без координат, НП пропущен: {it['np']}")

    CACHE_PATH.write_text(json.dumps(cache, ensure_ascii=False, indent=1),
                          encoding="utf-8")

    ref_lon = sum(v[0] for v in geo.values()) / len(geo)
    ref_lat = sum(v[1] for v in geo.values()) / len(geo)

    items = []
    for it in nps:
        if it["np"] not in geo:
            continue
        lon, lat = geo[it["np"]]
        q, r = quantize(lon, lat, ref_lon, ref_lat)
        items.append({**it, "lon": lon, "lat": lat, "q": q, "r": r})

    resolve_collisions(items, ref_lon, ref_lat)

    DRAFT_PATH.write_text(json.dumps(
        {"hex_step_m": HEX_STEP_M, "items": items},
        ensure_ascii=False, indent=1), encoding="utf-8")

    dupes = len(items) - len({(it["q"], it["r"]) for it in items})
    print(f"\nНП размещено: {len(items)}, коллизий после разрешения: {dupes}")
    print(f"черновик: {DRAFT_PATH}")
    ascii_preview(items)


if __name__ == "__main__":
    main()
