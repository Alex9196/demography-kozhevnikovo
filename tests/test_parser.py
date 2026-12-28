# -*- coding: utf-8 -*-
"""Тесты парсера ФЕРЗЛ и нормализации адресов."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent.parent))
from core.parser import parse_ferzl_file, detect_slice_id  # noqa: E402
from build_db import norm_np, canon_np, mkb_class, norm_enp  # noqa: E402

DATA = Path(r"D:\II\Население\насел")


@pytest.fixture(scope="module")
def parsed_618():
    return parse_ferzl_file(DATA / "reply_618 (1).xls")


@pytest.fixture(scope="module")
def parsed_275():
    return parse_ferzl_file(DATA / "reply_275 (1).xls")


def test_parse_618_rows(parsed_618):
    assert parsed_618.n_rows == 3992
    assert parsed_618.n_deaths == 3992


def test_parse_275_rows(parsed_275):
    # живой реестр 12.2026: три СМО, без дат смерти
    assert parsed_275.n_rows == 15366
    assert parsed_275.n_deaths == 0


def test_fields_not_shifted(parsed_618):
    v = parsed_618.rows[0].values
    assert v["fam"] == "Носонова"
    assert v["dr"] == "11.04.1947"
    assert v["sex"] in ("Ж", "М")
    assert len(norm_enp(v["enp"])) == 16
    assert v["death_date"] == "24.06.2013"
    assert "миеломная" in v["death_cause"]


def test_all_rows_window_consistent(parsed_618, parsed_275):
    for rec in parsed_618.rows:
        assert rec.values["_parse_ok"]
    for rec in parsed_275.rows:
        assert rec.values["_parse_ok"]


@pytest.mark.parametrize("addr,expected", [
    ("с. Кожевниково ул. Маркса д.28", "Кожевниково"),
    ("С КОЖЕВНИКОВО КИРОВА д.50 кв.2", "Кожевниково Кирова"),
    ("636160, Томская обл, р-н Кожевниковский, с. Уртам, ул. Центр. д.1", "Уртам"),
    ("дер. КОЖЕВНИКОВО НА ШЕГАРКЕ, ул. НОВАЯ, д.33", "Кожевниково На Шегарке"),
    ("д. Аптала, Новая, д.5", "Аптала Новая"),
    ("", "(нет адреса)"),
])
def test_norm_np(addr, expected):
    assert norm_np(addr) == expected


def test_canon_np_prefers_shortest():
    canonical = {"Кожевниково", "Кожевниково На Шегарке"}
    assert canon_np("Кожевниково Мичурина", canonical) == "Кожевниково"
    # осознанное поведение: сведение к самому короткому префиксу —
    # «Кожевниково На Шегарке» уходит в «Кожевниково», пока пользователь
    # не подтвердит их раздельность (сверка np_review.txt).
    assert canon_np("Кожевниково На Шегарке", canonical) == "Кожевниково"
    assert canon_np("Уртам Ленина", {"Уртам"}) == "Уртам"
    assert canon_np("Неизвестно", {"Уртам"}) == "Неизвестно"


@pytest.mark.parametrize("mkb,cls", [
    ("[C18.6] ЗНО", "C"),
    ("[I21.2] Инфаркт", "I"),
    ("[0659]", ""),
    ("", ""),
])
def test_mkb_class(mkb, cls):
    assert mkb_class(mkb) == cls


def test_detect_slice():
    assert detect_slice_id("в ФЕРЗЛ на 01.12.2022 (ferzl_zl)", "x") == "2022-12"


# ---------- эталонный справочник НП ТФОМС (ref/NP.DBF) ----------
from core.ref_np import RefNp, load_ref  # noqa: E402


@pytest.fixture(scope="module")
def ref():
    return RefNp(load_ref())


def test_ref_loads_kozhevnikovsky_district(ref):
    names = {r.name for r in ref.records}
    assert "Кожевниково" in names
    assert "Кожевниково На Шегарке" in names  # отдельная деревня
    assert len(ref.records) == 73


def test_ref_archived_marked(ref):
    archived = [r for r in ref.records if not r.active]
    assert archived, "должны быть архивные '**'-записи"
    assert all(not r.name.startswith("*") for r in ref.records)


def test_ref_canon_separates_shegarke(ref):
    assert ref.canon("Кожевниково") == "Кожевниково"
    assert ref.canon("Кожевниково На Шегарке") == "Кожевниково На Шегарке"
    assert ref.canon("Кожевниково На Шегарке Комсомольская") == "Кожевниково На Шегарке"
    # обычные улицы Кожевниково не должны уходить «на Шегарку»
    assert ref.canon("Кожевниково Мичурина") == "Кожевниково"


def test_ref_canon_abbrev_and_hyphen(ref):
    assert ref.canon("Красный Яр Вороновск Коммунистическая") == "Красный Яр Вороновский"
    assert ref.canon("Песочно-Дубровка") == "Песочно-Дубровка"
    assert ref.canon("Верхняя Уртамка") == "Верхняя Уртамка"


def test_ref_canon_foreign_is_none(ref):
    # Томск — есть в справочнике, но не в Кожевниковском районе
    assert ref.canon("Томск") is None
    assert ref.canon("Неизвестное") is None


def test_ref_canon_yo_and_hyphen(ref):
    assert ref.canon("Хмелёвка Советская") == "Хмелевка"
    assert ref.canon("Кожевниково-На-Шегарке Береговая") == "Кожевниково На Шегарке"


def test_norm_np_kozhev_junk():
    from build_db import norm_np
    assert norm_np("Кожевниковский р-н, (Кожев.)с. Вороново, ул. Ленина, д.5") == "Вороново"
    assert norm_np("(Кожев.)дер. Малиновка, ул. Советская, д.2") == "Малиновка"


def test_ref_manual_aliases(ref):
    assert ref.canon("Верхн Уртамка") == "Верхняя Уртамка"
    assert ref.canon("Красный Яр Воро") == "Красный Яр Вороновский"
    assert ref.canon("Песочнодубровка Школьная") == "Песочно-Дубровка"
    assert ref.canon("Им Демьяна Бедного") == "Бедного"
    assert ref.canon("Кедровый 2-Й") == "Кедровый 2-Й"
