# -*- coding: utf-8 -*-
"""
Парсер HTML-выгрузок реестра ФЕРЗЛ (файлы .xls, по сути HTML).

Особенность формата: каждая строка <tr> содержит 35 ячеек <td>, при этом
td[k] = склейка полей k+1..end записи («плывущее окно»). Поэтому значение
поля k = td[k-1] без суффикса td[k]. Первый символ td[0] — служебный 'X'
(колонка-флажок, она же разделитель записей).

Поля (36): Фамилия, Имя, Отчество, Дата рожд., Пол, Место рожд., Гражданство,
СМО, Вид полиса, серия полиса, № полиса, Един. полис, Номер бланка,
адрес рег., адрес факт., серия пасп, № пасп, выдача, оконч, продл, аннул,
Категория по СМО, Категория по ДЗТО, П-ка прикрепл, Участок прикрепл,
СНИЛС, СНИЛС ПФР, ID_LIC, Дата смерти, Причина смерти,
Причина смерти (МКБ), Код места смерти, Причина выбытия, '', 'X', ''
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional

from bs4 import BeautifulSoup

FIELDS = [
    "fam", "im", "ot", "dr", "sex", "birth_place", "citizenship", "smo",
    "policy_type", "policy_ser", "policy_num", "enp", "blank_num",
    "addr_reg", "addr_fact", "pass_ser", "pass_num",
    "pol_issue", "pol_end", "pol_prodl", "pol_annul",
    "status_smo", "status_dzto", "lpu_attach", "uchastok",
    "snils", "snils_pfr", "id_lic",
    "death_date", "death_cause", "death_mkb", "death_place", "exit_reason",
    "_empty1", "_x", "_empty2",
]

TD_COUNT = 35  # ячеек в строке данных
ROW_MARK = "X"  # первый символ td[0]

# метки срезов в заголовке вида "на 01_23", "на 12_26", "на 01.12.2022"
RE_SLICE = re.compile(r"на\s+(\d{2})[_\.](\d{2})(?:[ _\.](\d{2,4}))?")


@dataclass
class PersonRecord:
    slice_id: str
    source_file: str
    values: dict = field(default_factory=dict)

    def get(self, k: str) -> str:
        return (self.values.get(k) or "").strip()


@dataclass
class ParseResult:
    slice_id: str
    source_file: str
    rows: list
    n_rows: int
    n_deaths: int
    n_deaths_mkb: int


def detect_slice_id(html_text: str, fallback: str) -> str:
    """Определяет метку среза из заголовка, напр. '01.12.2022' -> '2022-12'."""
    m = RE_SLICE.search(html_text)
    if not m:
        return fallback
    dd, mm, yy = m.group(1), m.group(2), m.group(3)
    if yy:
        yy = ("20" + yy) if len(yy) == 2 else yy
        return f"{yy}-{mm}"
    return f"{dd}.{mm}"  # формат 01_23 — день_год неоднозначен, оставим как есть


def _slice_from_filename(fname: str) -> str:
    """Резервный вариант: метка среза из имени файла/заголовка reply_NNN."""
    return fname


def _find_fam_idx(cells: list[str]) -> int:
    """Индекс ячейки, с которой начинается окно (поле 'Фамилия')."""
    for k in range(len(cells) - 1):
        if cells[k].startswith("Фамилия") and "ИмяОтчество" in cells[k] or (
            cells[k].startswith("Фамилия") and cells[k + 1].startswith("Имя")
        ):
            return k
    for k in range(len(cells) - 1):
        if cells[k].startswith("Фамилия"):
            return k
    raise ValueError("не найдена колонка 'Фамилия' в заголовке")


def parse_ferzl_file(path: Path) -> ParseResult:
    raw = Path(path).read_bytes()
    text = raw.decode("cp1251", errors="ignore")
    soup = BeautifulSoup(text, "html.parser")
    tables = soup.find_all("table")
    if not tables:
        raise ValueError(f"нет таблиц: {path}")
    main = max(tables, key=lambda tb: len(tb.find_all("tr")))
    slice_id = detect_slice_id(text, Path(path).name)

    fam_idx: Optional[int] = None
    for tr in main.find_all("tr"):
        tds = tr.find_all(["td", "th"])
        if len(tds) != TD_COUNT:
            continue
        cells = [td.get_text(strip=True) for td in tds]
        if fam_idx is None:
            if any(c.startswith("Фамилия") for c in cells):
                fam_idx = _find_fam_idx(cells)
            continue  # строку заголовка в данные не берём
    if fam_idx is None:
        raise ValueError(f"заголовок с 'Фамилия' не найден: {path}")

    rows: list[PersonRecord] = []
    for tr in main.find_all("tr"):
        tds = tr.find_all(["td", "th"])
        if len(tds) != TD_COUNT:
            continue
        cells = [td.get_text(strip=True) for td in tds]
        if "ferzl_zl" in cells[0] or cells[0].startswith("?"):
            continue  # заголовок/служебная строка
        first = cells[fam_idx]
        if not first or first.startswith("Фамилия"):
            continue
        # td[fam_idx] = fields[0..32] (полная склейка без служебного 'X');
        # td[fam_idx+k] = fields[k..32]
        values: dict = {}
        win = cells[fam_idx:]
        ok = True
        for k in range(len(win) - 1):
            cur, nxt = win[k], win[k + 1]
            if not nxt:
                values[FIELDS[k]] = cur  # пустой суффикс — конец склейки, окно сходится
            elif cur.endswith(nxt):
                values[FIELDS[k]] = cur[: -len(nxt)]
            elif cur == nxt:
                values[FIELDS[k]] = ""
            else:
                values[FIELDS[k]] = cur  # расхождение суффикса
                ok = False
        values[FIELDS[len(win) - 1]] = win[-1]
        values["_parse_ok"] = ok
        rec = PersonRecord(slice_id=slice_id, source_file=Path(path).name, values=values)
        rows.append(rec)
    n_deaths = sum(1 for r in rows if r.get("death_date") or "умер" in r.get("exit_reason").lower())
    n_mkb = sum(1 for r in rows if r.get("death_mkb"))
    return ParseResult(
        slice_id=slice_id, source_file=Path(path).name, rows=rows,
        n_rows=len(rows), n_deaths=n_deaths, n_deaths_mkb=n_mkb,
    )
