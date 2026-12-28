# -*- coding: utf-8 -*-
"""Справочник НП ТФОМС (ref/NP.DBF) — эталон для сведения адресов.

Источник: NP.ZIP (таблица dBase из системы ТФОМС, кодировка cp866).
Используем только обезличенные поля: название, тип, ОКАТО, КЛАДР, численность.

Особенности:
- район отбирается по префиксу ОКАТО района (COATODIST);
- записи с '**' в начале NAME — архивные (исключённые НП), помечаются active=False;
- сокращения «ВОРОНОВСК.» разворачиваются в «Вороновский»;
- для матчинга адресов генерируются алиасы (в т.ч. усечённое прилагательное:
  «Красный Яр Вороновск» -> «Красный Яр Вороновский»).
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

from dbfread import DBF

REF_DBF = Path(__file__).parent.parent / "ref" / "NP.DBF"
RAJ_OKATO_PREFIX = "1169228"  # Кожевниковский район (ОКАТО 11 692 28)

TYPE_NAMES = {"1": "г", "2": "п", "3": "с", "4": "пгт", "5": "дер", "7": "п", "8": "п"}

# ручные алиасы: варианты из выгрузок -> канон (в т.ч. посёлки, которые в
# справочнике помечены архивными '**', но реально заселены)
MANUAL_ALIASES = {
    "Верхн Уртамка": "Верхняя Уртамка",
    "Красный Яр Воро": "Красный Яр Вороновский",
    "Песочнодубровка": "Песочно-Дубровка",
    "Бедного": "Бедного",
    "Им Демьяна Бедного": "Бедного",
    "Демьяна Бедного": "Бедного",
    "Кедровый": "Кедровый",
    "Кедровый 2-Й": "Кедровый 2-Й",
}

# хвостовые сокращённые прилагательные: что -> во что разворачивать
TRAILING_ABBR = {
    "вороновск": "Вороновский",
    "елгайск": "Елгайский",
}


@dataclass
class RefNpRecord:
    npref: str
    name: str          # каноническое название (title case)
    type_name: str     # г/п/с/пгт/дер
    active: bool       # False для архивных '**'-записей
    kladr: str
    okato_np: str
    population: int    # численность из справочника (KOL_NAS)


def _expand(name: str) -> str:
    """«КРАСНЫЙ ЯР ВОРОНОВСК.» -> «Красный Яр Вороновский»."""
    t = name.title().strip()
    for abbr, full in TRAILING_ABBR.items():
        if t.lower().endswith(abbr + "."):
            t = t[: -len(abbr) - 1] + " " + full
    return re.sub(r"\s+", " ", t).strip()


def load_ref(raj_prefix: str = RAJ_OKATO_PREFIX,
             dbf_path: Path = REF_DBF) -> list[RefNpRecord]:
    records = []
    for r in DBF(str(dbf_path), encoding="cp866"):
        if not (r["COATODIST"] or "").startswith(raj_prefix):
            continue
        raw = (r["NAME"] or "").strip()
        active = not raw.startswith("**")
        name = _expand(raw.lstrip("*").strip())
        records.append(RefNpRecord(
            npref=(r["NPREF"] or "").strip(),
            name=name,
            type_name=TYPE_NAMES.get((r["TYPECNAME"] or "").strip(), ""),
            active=active,
            kladr=(r["KLADR"] or "").strip(),
            okato_np=(r["COATONP"] or "").strip(),
            population=int(r["KOL_NAS"] or 0),
        ))
    return records


class RefNp:
    """Быстрый матчинг сырых названий к эталонным (только активные НП)."""

    def __init__(self, records: list[RefNpRecord]):
        self.records = records
        active = [r for r in records if r.active and r.name]
        # самые длинные названия проверяем первыми, чтобы
        # «Кожевниково На Шегарке» не съедалось «Кожевниково»
        self._names = sorted((r.name for r in active),
                             key=lambda n: -len(n))
        alias2name: dict = {}
        for n in self._names:
            alias2name[n] = n
            if n.endswith("ий") and " " in n:
                alias2name[n[:-2]] = n  # «... Вороновский» -> «... Вороновск»
        alias2name.update(MANUAL_ALIASES)
        self._alias2name = alias2name
        self._aliases = sorted(alias2name, key=lambda n: -len(n))

    def canon(self, raw: str) -> str | None:
        """Эталонное название или None, если не матчится.

        Сравнение нечувствительно к ё/е и дефисам/пробелам:
        «Хмелёвка» = «Хмелевка», «Кожевниково-На-Шегарке» = «Кожевниково На Шегарке».
        """
        def key(s: str) -> str:
            s = s.replace("ё", "е").replace("Ё", "Е")
            return re.sub(r"[\s\-]+", " ", s).strip().lower()

        rk = key(raw)
        for a in self._aliases:
            ak = key(a)
            if rk == ak or rk.startswith(ak + " ") or rk.startswith(ak + "("):
                return self._alias2name[a]
        return None
