# -*- coding: utf-8 -*-
"""Сбор всех выгрузок ФЕРЗЛ в единую обезличенную базу (этап 1).

Запуск: python build_db.py
Результат: data/demography.db

Особенности:
- живые реестры: reply_534/806/62/850/275 (срезы 01.2023 – 12.2026);
- умершие: reply_618 (основной) + reply_253 (2013–2017, дубли 618),
  дедупликация по ЕНП со слиянием непустых полей;
- два прохода по НП: сначала частотный словарь поселений, затем
  сведение вариантов «Поселение + улица» к каноническому названию;
  нераспознанные варианты (частота >= 10) пишутся в OUT/np_review.txt
  для ручной сверки.
ПДн (ЕНП/СНИЛС/ФИО) хранятся только локально для матчинга между срезами.
"""
from __future__ import annotations

import re
import sqlite3
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from core.parser import parse_ferzl_file  # noqa: E402
from core.ref_np import RefNp, load_ref  # noqa: E402

BASE = Path(__file__).parent
DATA_DIR = BASE / "data"
IN_DIR = Path(r"D:\II\Население\насел")
DB_PATH = DATA_DIR / "demography.db"

FILE_SLICE = {
    "reply_534.xls": "2023-01",
    "reply_806.xls": "2024-01",
    "reply_62.xls": "2025-01",
    "reply_850.xls": "2026-01",
    "reply_275 (1).xls": "2026-12",
    "reply_618 (1).xls": "deaths",
    "reply_253.xls": "deaths",
    "reply_542.xls": "treatments",   # иной формат (пролеченные), не парсится
    "reply_552 (1).xls": "hospital", # иной формат (пролеченные), не парсится
}

STREET_RE = re.compile(
    r"\s(?:ул|пер|тер|наб|тр|б-р|мкр|кв-л|пл|линия)\."   # аббревиатуры с точкой
    r"|\s(?:проезд|проспект|переулок|тракт|набережная)\b"
    r"|\sд\.\s*\d\S*",
    re.IGNORECASE,
)
NP_PREFIX_RE = re.compile(
    r"^(?:(?:с|п|пгт|дер|д|г|аул|пос)\.\s*|(?:с|п|пгт|дер|г|аул|пос)\s+)",
    re.IGNORECASE,
)
REGION_TOKEN_RE = re.compile(
    r"^(?:\d{6}\s*[.,]?\s*|[.,]\s*|Томская\s*(?:обл(?:асть)?)\s*[.,]?\s*"
    r"|р-н\s*Кожевниковск\w*\s*[.,]?\s*"
    r"|Кожевниковск\w*\s*р-?н\s*[.,]?\s*"
    r"|Томск(?:ая)?\s*[.,]?\s*)+",
    re.IGNORECASE,
)

CANON_MIN_FREQ = 100  # порог частоты для канонического названия поселения


def _strip_region(a: str) -> str:
    prev = None
    while prev != a:
        prev = a
        a = REGION_TOKEN_RE.sub("", a).strip(" .,")
    return a


def norm_np(addr: str) -> str:
    """Грубое извлечение названия НП (до сведения по словарю)."""
    a = (addr or "").strip().strip(" .,")
    if not a:
        return "(нет адреса)"
    a = _strip_region(a)
    if not a:
        return "(нет адреса)"
    m = STREET_RE.search(a)
    np_name = a[: m.start()].strip() if m else a
    np_name = NP_PREFIX_RE.sub("", np_name).strip(" .,")
    np_name = re.sub(r"\s+", " ", np_name)
    np_name = re.sub(r"[.,]", " ", np_name).strip()  # «Аптала, Новая» -> «Аптала Новая»
    np_name = re.sub(r"\(?Кожев\.?\)?(?![А-Яа-яЁё])", " ", np_name, flags=re.I).strip()
    np_name = re.sub(r"\s+", " ", np_name)
    # «(Кожев.)с Вороново» -> после вырезания «Кожев.» остаётся «)с Вороново»
    np_name = re.sub(r"^[)\]]?\s*(?:с|дер|д|пос)\s+(?=[А-ЯЁ])", "", np_name,
                     flags=re.IGNORECASE)
    # остаточные префиксы без точки: «Д Аптала Новая» -> «Аптала Новая»
    tokens = np_name.split()
    if tokens and tokens[0].lower() in {"д", "с", "п", "г", "дер", "пос",
                                        "пгт", "аул"}:
        tokens = tokens[1:]
    np_name = " ".join(tokens)
    return np_name.title() if np_name else "(без названия)"


def canon_np(raw: str, canonical: set) -> str:
    """Сведение к самому короткому каноническому названию-префиксу
    (резервный вариант, если справочник ТФОМС не сматчился)."""
    best = None
    for name in canonical:
        if raw == name or raw.startswith(name + " ") or raw.startswith(name + "("):
            if best is None or len(name) < len(best):
                best = name
    return best or raw


def norm_enp(v: str) -> str:
    return re.sub(r"\D", "", v or "")


def norm_snils(v: str) -> str:
    return re.sub(r"[\s\-]", "", v or "")


def mkb_class(mkb: str) -> str:
    m = re.match(r"\[?\s*([A-Z])", mkb or "")
    return m.group(1) if m else ""


def mkb_code(mkb: str) -> str:
    m = re.match(r"\[?\s*([A-Z]\d{2}(?:\.\d)?)", mkb or "")
    return m.group(1) if m else ""


def parse_all() -> dict:
    """Возвращает {slice_id: (kind, [PersonRecord,...])} с дедупликацией deaths."""
    parsed: dict = {}
    death_by_enp: dict = {}
    death_no_enp: list = []
    for fname, slice_id in FILE_SLICE.items():
        path = IN_DIR / fname
        if not path.exists():
            print(f"!! нет файла: {fname}")
            continue
        try:
            r = parse_ferzl_file(path)
        except ValueError as e:
            print(f"!! пропущен ({e})")
            continue
        kind = ("deaths" if slice_id == "deaths"
                else "aux" if slice_id in ("treatments", "hospital")
                else "registry")
        if kind == "deaths":
            for rec in r.rows:
                v = rec.values
                enp = norm_enp(v.get("enp", ""))
                if enp:
                    if enp in death_by_enp:
                        # слияние: заполняем пустые поля из дубля
                        old = death_by_enp[enp].values
                        for kk, vv in v.items():
                            if not old.get(kk) and vv:
                                old[kk] = vv
                        continue
                    death_by_enp[enp] = rec
                else:
                    death_no_enp.append(rec)
            print(f"{fname:22s} -> {slice_id:10s} строк: {len(r.rows):6d} "
                  f"(умерших: {r.n_deaths})")
        else:
            parsed.setdefault(slice_id, (kind, []))[1].extend(r.rows)
            print(f"{fname:22s} -> {slice_id:10s} строк: {len(r.rows):6d} "
                  f"(умерших: {r.n_deaths})")
    parsed["deaths"] = ("deaths", list(death_by_enp.values()) + death_no_enp)
    print(f"deaths после слияния: {len(parsed['deaths'][1])}")
    return parsed


def main() -> None:
    DATA_DIR.mkdir(exist_ok=True)
    if DB_PATH.exists():
        DB_PATH.unlink()

    parsed = parse_all()

    # --- проход 1: частотный словарь сырых НП
    freq: Counter = Counter()
    for sl, (kind, recs) in parsed.items():
        for rec in recs:
            v = rec.values
            addr = v.get("addr_fact") or v.get("addr_reg") or ""
            freq[norm_np(addr)] += 1
    # канонические названия: жадный проход по убыванию частоты —
    # «Кожевниково Мичурина» не попадёт в словарь, т.к. начинается
    # с уже принятого «Кожевниково»
    accepted: list = []
    for name, n in sorted(freq.items(), key=lambda x: -x[1]):
        if n < CANON_MIN_FREQ:
            break
        if name.startswith("(") or name == "(нет адреса)":
            continue
        if any(name.startswith(a + " ") or name.startswith(a + "(")
               for a in accepted):
            continue
        accepted.append(name)
    # усиление: у составного «Борзуновка Гагарина» есть основа «Борзуновка»
    # с частотой >= 30, но без улицы с типом она редко встречаетcя отдельно
    boost = set()
    for name in accepted:
        if " " in name:
            base = name.split(" ")[0]
            if freq.get(base, 0) >= 30:
                boost.add(base)
    accepted = sorted(set(accepted) | boost, key=lambda n: -freq[n])
    canonical = set(accepted)
    print(f"\nканонических поселений (freq>={CANON_MIN_FREQ}): "
          f"{len(canonical)}")
    for name in sorted(canonical):
        print(f"  {freq[name]:6d}  {name}")

    # --- эталонный справочник НП ТФОМС (ref/NP.DBF)
    ref = RefNp(load_ref())
    print(f"справочник ТФОМС: {len(ref.records)} НП района "
          f"({sum(1 for r in ref.records if r.active)} активных)")

    # --- нераспознанные варианты для ручной сверки: не матчатся
    #     ни к справочнику ТФОМС, ни к частотному словарю
    review = [(n, name) for name, n in freq.items()
              if n >= 10 and name not in canonical and ref.canon(name) is None]
    review.sort(key=lambda x: -x[0])
    out_review = BASE / "OUT" / "np_review.txt"
    out_review.parent.mkdir(exist_ok=True)
    out_review.write_text(
        "\n".join(f"{n:6d}  {name}" for n, name in review), encoding="utf-8")
    print(f"вариантов на сверку: {len(review)} -> {out_review}")

    def resolve_np(raw: str) -> tuple:
        """Эталонное название по справочнику, иначе частотный словарь."""
        m = ref.canon(raw)
        if m:
            return m, True
        return canon_np(raw, canonical), False

    # --- проход 2: запись в БД
    conn = sqlite3.connect(DB_PATH)
    try:
        conn.executescript("""
        CREATE TABLE slices (
            slice_id TEXT PRIMARY KEY,
            kind TEXT,
            source_files TEXT
        );
        CREATE TABLE persons (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            slice_id TEXT NOT NULL,
            fam TEXT, im TEXT, ot TEXT, dr TEXT, sex TEXT,
            enp TEXT, snils TEXT, id_lic TEXT,
            addr_reg TEXT, addr_fact TEXT, np TEXT, np_raw TEXT,
            smo TEXT, lpu_attach TEXT,
            death_date TEXT, death_cause TEXT, death_mkb TEXT,
            death_mkb_class TEXT, death_mkb_code TEXT, death_place TEXT,
            exit_reason TEXT,
            parse_ok INTEGER DEFAULT 1
        );
        CREATE INDEX idx_persons_slice ON persons(slice_id);
        CREATE INDEX idx_persons_enp ON persons(enp);
        CREATE INDEX idx_persons_np ON persons(np);
        CREATE INDEX idx_persons_death ON persons(death_date);
        CREATE TABLE np_ref (
            np TEXT PRIMARY KEY,
            type_name TEXT,
            kladr TEXT,
            okato_np TEXT,
            population_ref INTEGER,
            active INTEGER
        );
        """)
        # справочник НП (только активные — архивные не нужны дашборду)
        conn.executemany(
            "INSERT INTO np_ref VALUES (?,?,?,?,?,?)",
            [(r.name, r.type_name, r.kladr, r.okato_np, r.population, 1)
             for r in ref.records if r.active],
        )
        slice_files: dict = {}
        total = 0
        n_ref_rows = 0
        for fname, slice_id in FILE_SLICE.items():
            kind = ("deaths" if slice_id == "deaths"
                    else "aux" if slice_id in ("treatments", "hospital")
                    else "registry")
            slice_files.setdefault((slice_id, kind), []).append(fname)
        for sl, (kind, recs) in parsed.items():
            batch = []
            for rec in recs:
                v = rec.values
                addr = v.get("addr_fact") or v.get("addr_reg") or ""
                raw = norm_np(addr)
                np_name, by_ref = resolve_np(raw)
                if by_ref:
                    n_ref_rows += 1
                batch.append((
                    sl,
                    v.get("fam", ""), v.get("im", ""), v.get("ot", ""),
                    v.get("dr", ""), v.get("sex", ""),
                    norm_enp(v.get("enp", "")),
                    norm_snils(v.get("snils", "")),
                    v.get("id_lic", ""),
                    v.get("addr_reg", ""), v.get("addr_fact", ""),
                    np_name, raw,
                    v.get("smo", ""), v.get("lpu_attach", ""),
                    v.get("death_date", ""), v.get("death_cause", ""),
                    v.get("death_mkb", ""),
                    mkb_class(v.get("death_mkb", "")),
                    mkb_code(v.get("death_mkb", "")),
                    v.get("death_place", ""), v.get("exit_reason", ""),
                    1 if v.get("_parse_ok") else 0,
                ))
            conn.executemany(
                """INSERT INTO persons (slice_id, fam, im, ot, dr, sex, enp,
                snils, id_lic, addr_reg, addr_fact, np, np_raw, smo, lpu_attach,
                death_date, death_cause, death_mkb, death_mkb_class,
                death_mkb_code, death_place, exit_reason, parse_ok)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                batch,
            )
            total += len(batch)
        for (slice_id, kind), files in slice_files.items():
            conn.execute("INSERT OR REPLACE INTO slices VALUES (?,?,?)",
                         (slice_id, kind, ", ".join(files)))
        conn.commit()
        print(f"\nитого записей: {total}")
        print(f"из них сведено к справочнику ТФОМС: {n_ref_rows} "
              f"({100.0 * n_ref_rows / max(total, 1):.1f}%)")
        print(f"база: {DB_PATH}")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
