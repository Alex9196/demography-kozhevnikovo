# -*- coding: utf-8 -*-
"""Добавление новой выгрузки ТФОМС в пайплайн демографии.

Usage:
    python tools/add_slice.py reply_999.xls 2027-01        # только маппинг
    python tools/add_slice.py reply_999.xls 2027-01 --run  # маппинг + пересборка:
        build_db.py -> export_aggregates.py -> копия в dashboard -> pytest

id среза: ГГГГ-ММ для реестров, либо 'deaths' для выгрузки умерших.
Файл должен лежать в папке исходников (D:/II/Население/насел).
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

BASE = Path(__file__).resolve().parents[1]
SLICES_JSON = BASE / "ref" / "slices.json"
IN_DIR = Path(r"D:\II\Население\насел")


def main() -> None:
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    fname, slice_id = sys.argv[1], sys.argv[2]
    run = "--run" in sys.argv[3:]

    if not re.fullmatch(r"\d{4}-\d{2}|deaths", slice_id):
        sys.exit(f"некорректный id среза '{slice_id}' (ожидается ГГГГ-ММ или deaths)")
    if not (IN_DIR / fname).exists():
        sys.exit(f"файл не найден: {IN_DIR / fname}")

    cfg = json.loads(SLICES_JSON.read_text(encoding="utf-8"))
    old = cfg["files"].get(fname)
    if old == slice_id:
        print(f"{fname} уже привязан к '{slice_id}'")
    else:
        if old:
            print(f"внимание: {fname} раньше был '{old}', перепривязываю к '{slice_id}'")
        cfg["files"][fname] = slice_id
        SLICES_JSON.write_text(
            json.dumps(cfg, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"записано: {fname} -> {slice_id} ({SLICES_JSON})")

    if not run:
        print("пересборка не запускалась (добавьте --run)")
        return
    for cmd in ([sys.executable, "build_db.py"],
                [sys.executable, "export_aggregates.py"],
                [sys.executable, "-m", "pytest", "tests", "-q"]):
        print("+", " ".join(cmd))
        subprocess.run(cmd, cwd=BASE, check=True)
    (BASE / "dashboard" / "data" / "aggregates.json").write_bytes(
        (BASE / "OUT" / "aggregates.json").read_bytes())
    print("готово: БД, агрегаты, тесты; dashboard/data/aggregates.json обновлён")


if __name__ == "__main__":
    main()
