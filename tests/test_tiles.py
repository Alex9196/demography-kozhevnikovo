# -*- coding: utf-8 -*-
"""Валидация гекс-раскладки плиточной карты (dashboard/data/np_tiles.json).

Без БД: сверяем раскладку только с обезличенными агрегатами.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE))

from core.ref_np import load_ref  # noqa: E402

TILES_PATH = BASE / "dashboard" / "data" / "np_tiles.json"
AGG_PATH = BASE / "OUT" / "aggregates.json"


def _load():
    tiles = json.loads(TILES_PATH.read_text(encoding="utf-8"))
    agg = json.loads(AGG_PATH.read_text(encoding="utf-8"))
    return tiles, agg


def test_tiles_file_exists_and_structure():
    tiles, _ = _load()
    assert isinstance(tiles, dict) and tiles, "раскладка пуста"
    for np_, t in tiles.items():
        assert isinstance(np_, str) and np_.strip()
        assert set(t) == {"q", "r"}, f"{np_}: лишние поля {set(t)}"
        assert isinstance(t["q"], int) and isinstance(t["r"], int), \
            f"{np_}: координаты должны быть целыми"


def test_no_collisions():
    tiles, _ = _load()
    cells = [(t["q"], t["r"]) for t in tiles.values()]
    assert len(cells) == len(set(cells)), "две плитки в одной ячейке"


def test_all_populated_nps_covered():
    """Каждый активный НП справочника ТФОМС с жителями хотя бы в одном
    срезе имеет плитку (адреса вне справочника — улицы/города — не в счёт)."""
    tiles, agg = _load()
    slices = agg["registry_slices"]
    active = {r.name for r in load_ref() if r.active}
    populated = {
        np_
        for sl in slices
        for np_, n in agg["totals"][sl]["by_np"].items()
        if n > 0 and np_ in active
    }
    missing = populated - set(tiles)
    assert not missing, f"НП справочника с жителями без плитки: {sorted(missing)}"


def test_tiles_have_population():
    """У каждой плитки есть жители хотя бы в одном срезе (пустые не рисуем)."""
    tiles, agg = _load()
    slices = agg["registry_slices"]
    for np_ in tiles:
        total = sum(agg["totals"][sl]["by_np"].get(np_, 0) for sl in slices)
        assert total > 0, f"{np_}: плитка без жителей во всех срезах"
