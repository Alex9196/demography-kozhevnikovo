# -*- coding: utf-8 -*-
"""Структура OUT/aggregates.json: ноозологическая разбивка смертей по НП."""
import json
from pathlib import Path

BASE = Path(__file__).resolve().parents[1]
AGG_PATH = BASE / "OUT" / "aggregates.json"


def _agg():
    assert AGG_PATH.exists(), "сначала запустите export_aggregates.py"
    return json.loads(AGG_PATH.read_text(encoding="utf-8"))


def test_by_np_mkb_exists_and_years():
    d = _agg()["deaths"]
    assert d["by_np_mkb_years"] == "2010–2018"
    assert isinstance(d["by_np_mkb"], dict) and d["by_np_mkb"]


def test_by_np_mkb_sums_match_by_year_mkb():
    """Сумма по НП == итог по годам 2010–2018 с заполненным МКБ."""
    deaths = _agg()["deaths"]
    expect = sum(r["n"] for r in deaths["by_year_mkb"]
                 if r["mkb_group"] != "не указана"
                 and "2010" <= r["year"] <= "2018")
    got = sum(n for d in deaths["by_np_mkb"].values()
              for n in d.values())
    assert got == expect


def test_by_np_mkb_no_unknown_group():
    for d in _agg()["deaths"]["by_np_mkb"].values():
        assert "не указана" not in d


def test_by_np_year_mkb_matches_by_np_mkb():
    """Суммы по годам совпадают с накопленным блоком by_np_mkb."""
    deaths = _agg()["deaths"]
    for np_, yd in deaths["by_np_year_mkb"].items():
        totals = {}
        for d in yd.values():
            for g, n in d.items():
                totals[g] = totals.get(g, 0) + n
        assert totals == deaths["by_np_mkb"][np_]
