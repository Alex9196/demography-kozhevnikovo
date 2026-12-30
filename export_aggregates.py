# -*- coding: utf-8 -*-
"""Агрегаты для веб-дашборда (этап 2). Только обезличенные счётчики.

Запуск: python export_aggregates.py
Результат: OUT/aggregates.json
"""
from __future__ import annotations

import json
import re
import sqlite3
from collections import defaultdict
from pathlib import Path

BASE = Path(__file__).parent
DB_PATH = BASE / "data" / "demography.db"
OUT_PATH = BASE / "OUT" / "aggregates.json"

REGISTRY_SLICES = ["2023-01", "2024-01", "2025-01", "2026-01", "2026-12"]
AGE_GROUPS = [(0, 4), (5, 9), (10, 14), (15, 19), (20, 24), (25, 29),
              (30, 34), (35, 39), (40, 44), (45, 49), (50, 54), (55, 59),
              (60, 64), (65, 69), (70, 74), (75, 200)]
MKB_NAMES = {
    "A": "Инфекционные", "B": "Инфекционные", "C": "Новообразования",
    "D": "Новообразования", "E": "Болезни эндокринной системы",
    "F": "Психические расстройства", "G": "Болезни нервной системы",
    "H": "Болезни глаза/уха", "I": "Сердечно-сосудистые",
    "J": "Болезни органов дыхания", "K": "Болезни органов пищеварения",
    "L": "Болезни кожи", "M": "Болезни костно-мышечной системы",
    "N": "Болезни мочеполовой системы", "O": "Беременность и роды",
    "P": "Период новорождённости", "Q": "Врождённые аномалии",
    "R": "Иные симптомы", "S": "Травмы", "T": "Травмы",
    "U": "Диагностика травм", "V": "Транспортные травмы",
    "W": "Травмы", "X": "Травмы", "Y": "Травмы", "Z": "Факторы здоровья",
}


def age_group(age: int) -> str:
    for lo, hi in AGE_GROUPS:
        if lo <= age <= hi:
            return f"{lo}–{hi}" if hi < 200 else "75+"
    return "?"


def age_at(dr: str, on_date: tuple[int, int, int]) -> int | None:
    """Возраст в полных годах на дату (год, месяц, день) из 'дд.мм.гггг'."""
    m = re.match(r"(\d{2})\.(\d{2})\.(\d{4})", dr or "")
    if not m:
        return None
    d, mo, y = map(int, m.groups())
    a = on_date[0] - y
    if (on_date[1], on_date[2]) < (mo, d):
        a -= 1
    return a if 0 <= a <= 120 else None


SLICE_DATE = {"2023-01": (2023, 1, 1), "2024-01": (2024, 1, 1),
              "2025-01": (2025, 1, 1), "2026-01": (2026, 1, 1),
              "2026-12": (2026, 12, 1)}


def main() -> None:
    conn = sqlite3.connect(DB_PATH)
    try:
        c = conn.cursor()
        # срезы реестров из БД (порядок = хронологический: ISO-формат)
        REGISTRY_SLICES = [r[0] for r in c.execute(
            "SELECT slice_id FROM slices WHERE kind='registry' ORDER BY slice_id")]

        # --- 1. пирамиды и численность по срезам × НП × пол × возрастная группа
        pyramids: dict = {}
        totals: dict = {}
        for sl in REGISTRY_SLICES:
            on = (int(sl[:4]), int(sl[5:7]), 1)
            agg: dict = defaultdict(int)
            tot = 0
            np_tot: dict = defaultdict(int)
            np_child: dict = defaultdict(int)  # дети 0–17 (для приказа)
            for dr, sex, np_ in c.execute(
                    "SELECT dr, sex, np FROM persons WHERE slice_id=?", (sl,)):
                a = age_at(dr, on)
                if a is None:
                    continue
                g = age_group(a)
                m_f = "m" if sex.startswith("М") else "f"
                agg[(np_, g, m_f)] += 1
                tot += 1
                np_tot[np_] += 1
                if a <= 17:
                    np_child[np_] += 1
            pyramids[sl] = [
                {"np": np_, "age": g, "sex": m_f, "n": n}
                for (np_, g, m_f), n in sorted(agg.items())
            ]
            totals[sl] = {"total": tot,
                          "by_np": dict(sorted(np_tot.items(),
                                               key=lambda x: -x[1])),
                          "children": dict(sorted(np_child.items()))}

        # --- 2. смертность: классы МКБ по годам смерти × возраст
        deaths_mkb: dict = defaultdict(int)
        deaths_age: dict = defaultdict(int)
        deaths_place: dict = defaultdict(int)
        deaths_np: dict = defaultdict(int)
        deaths_np_year: dict = defaultdict(lambda: defaultdict(int))
        deaths_np_mkb: dict = defaultdict(lambda: defaultdict(int))
        deaths_np_year_mkb: dict = defaultdict(lambda: defaultdict(lambda: defaultdict(int)))
        n_death_rows = 0
        for dd, dr, mkb, place, np_ in c.execute(
                """SELECT death_date, dr, death_mkb_class, death_place, np
                   FROM persons WHERE slice_id='deaths'
                   AND death_date != ''"""):
            m = re.match(r"\d{2}\.\d{2}\.(\d{4})", dd)
            if not m:
                continue
            year = m.group(1)
            cls = mkb or "?"
            grp = MKB_NAMES.get(cls, "не указана")
            deaths_mkb[(year, grp)] += 1
            n_death_rows += 1
            deaths_np[np_] += 1
            deaths_np_year[year][np_] += 1
            # ноозологическая структура по НП только по годам с заполненным МКБ
            if grp != "не указана" and "2010" <= year <= "2018":
                deaths_np_mkb[np_][grp] += 1
                deaths_np_year_mkb[np_][year][grp] += 1
            ph = (place or "").strip()
            deaths_place[ph] += 1
            mdr = re.match(r"(\d{2})\.(\d{2})\.(\d{4})", dr or "")
            if mdr:
                age = int(year) - int(mdr.group(3))
                if 0 <= age <= 120:
                    deaths_age[(year, age_group(age))] += 1

        # --- 3. миграция и рождаемость: матчинг ЕНП между соседними срезами
        def enp_set(sl):
            return {e for (e,) in c.execute(
                "SELECT DISTINCT enp FROM persons WHERE slice_id=? AND enp!=''",
                (sl,))}

        migration = {}
        for a, b in zip(REGISTRY_SLICES, REGISTRY_SLICES[1:]):
            sa, sb = enp_set(a), enp_set(b)
            migration[f"{a}→{b}"] = {
                "stayed": len(sa & sb),
                "arrived": len(sb - sa),
                "left": len(sa - sb),
            }

        # миграция по НП: прибывшие прикреплены к НП нового среза,
        # выбывшие — к НП старого (среза, в котором они ещё числились)
        def enp_np(sl):
            return {e: np_ for e, np_ in c.execute(
                "SELECT DISTINCT enp, np FROM persons WHERE slice_id=? AND enp!=''",
                (sl,)) if e}

        migration_by_np = {}
        for a, b in zip(REGISTRY_SLICES, REGISTRY_SLICES[1:]):
            ma, mb = enp_np(a), enp_np(b)
            arr: dict = defaultdict(int)
            left_np: dict = defaultdict(int)
            for e in mb.keys() - ma.keys():
                arr[mb[e]] += 1
            for e in ma.keys() - mb.keys():
                left_np[ma[e]] += 1
            migration_by_np[f"{a}→{b}"] = {
                "arrived": dict(sorted(arr.items(), key=lambda x: -x[1])),
                "left": dict(sorted(left_np.items(), key=lambda x: -x[1])),
            }
        # рождаемость: новые ЕНП с датой рождения внутри интервала между срезами
        births = {}
        for a, b in zip(REGISTRY_SLICES, REGISTRY_SLICES[1:]):
            y0 = int(a[:4])
            y1 = int(b[:4])
            n = 0
            for dr, enp in c.execute(
                    "SELECT dr, enp FROM persons WHERE slice_id=? AND enp!=''",
                    (b,)):
                m = re.match(r"\d{2}\.\d{2}\.(\d{4})", dr or "")
                if m and y0 <= int(m.group(1)) <= y1 and enp:
                    n += 1
            births[f"{a}→{b}"] = n

        out = {
            "generated_from": "demography.db (реестры ФЕРЗЛ, без ПДн)",
            "registry_slices": REGISTRY_SLICES,
            "totals": totals,
            "pyramids": pyramids,
            "deaths": {
                "n_records": n_death_rows,
                "by_year_mkb": [
                    {"year": y, "mkb_group": g, "n": n}
                    for (y, g), n in sorted(deaths_mkb.items())],
                "by_year_age": [
                    {"year": y, "age": g, "n": n}
                    for (y, g), n in sorted(deaths_age.items())],
                "place": dict(sorted(deaths_place.items(),
                                      key=lambda x: -x[1])),
                "by_np": dict(sorted(deaths_np.items(),
                                     key=lambda x: -x[1])),
                "by_np_year": {y: dict(sorted(d.items(), key=lambda x: -x[1]))
                               for y, d in sorted(deaths_np_year.items())},
                "by_np_mkb": {np_: dict(sorted(d.items(), key=lambda x: -x[1]))
                              for np_, d in sorted(deaths_np_mkb.items())},
                "by_np_mkb_years": "2010–2018",
                "by_np_year_mkb": {np_: {y: dict(d) for y, d in sorted(yd.items())}
                                   for np_, yd in sorted(deaths_np_year_mkb.items())},
            },
            "migration": migration,
            "migration_by_np": migration_by_np,
            "births_new_enp": births,
        }
        OUT_PATH.parent.mkdir(exist_ok=True)
        OUT_PATH.write_text(json.dumps(out, ensure_ascii=False, indent=1),
                            encoding="utf-8")
        print(f"записей о смертях: {n_death_rows}")
        print(f"итог по срезам: " + ", ".join(
            f"{sl}={totals[sl]['total']}" for sl in REGISTRY_SLICES))
        print(f"файл: {OUT_PATH}")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
