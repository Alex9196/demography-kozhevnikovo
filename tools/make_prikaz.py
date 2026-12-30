# -*- coding: utf-8 -*-
"""Генерация приложения к приказу «Численность прикреплённого населения» (docx).

Usage: python tools/make_prikaz.py 2026-01

Таблица по справочнику ref/uchastki.json (черновик из приказа 02/1-ОД от
12.01.2026): группы участков -> строки ФАП/ОВП -> НП реестра.
Колонки: ФАП/ОВП | № | Населённый пункт | Всего | Дети (0–17) | Взрослые.
НП реестра вне справочника участков попадают в строку «Прочие (вне перечня)».
Результат: OUT/prikaz_<slice>.docx (путь печатается в stdout).
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt

BASE = Path(__file__).resolve().parents[1]
AGG_PATH = BASE / "OUT" / "aggregates.json"
UCH_PATH = BASE / "ref" / "uchastki.json"
OUT_DIR = BASE / "OUT"


def main() -> None:
    if len(sys.argv) < 2 or not __import__("re").fullmatch(r"\d{4}-\d{2}", sys.argv[1]):
        sys.exit(__doc__)
    slice_id = sys.argv[1]

    agg = json.loads(AGG_PATH.read_text(encoding="utf-8"))
    uch = json.loads(UCH_PATH.read_text(encoding="utf-8"))
    if slice_id not in agg["totals"]:
        sys.exit(f"срез {slice_id} нет в {AGG_PATH}")
    t = agg["totals"][slice_id]
    by_np, children = t["by_np"], t.get("children", {})

    covered = {np for g in uch["groups"] for r in g["rows"] for np in r["nps"]}

    def sums(nps):
        tot = sum(by_np.get(np, 0) for np in nps)
        ch = sum(children.get(np, 0) for np in nps)
        return tot, ch, tot - ch

    doc = Document()
    style = doc.styles["Normal"]
    style.font.name = "Times New Roman"
    style.font.size = Pt(11)

    def centered(text, bold=False, size=11):
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        run = p.add_run(text)
        run.bold = bold
        run.font.size = Pt(size)
        return p

    centered("Приложение № 1 к приказу", bold=True, size=12)
    centered("Численность прикрепленного населения в соответствии с выгрузкой из "
             "Территориального фонда обязательного медицинского страхования Томской "
             f"области на {slice_id[8:10]}.{slice_id[5:7]}.{slice_id[:4]}", size=11)

    table = doc.add_table(rows=1, cols=6)
    table.style = "Table Grid"
    hdr = table.rows[0].cells
    for i, h in enumerate(["ФАП/ОВП", "№", "Населённый пункт",
                           "Всего", "Дети", "Взрослые"]):
        hdr[i].paragraphs[0].add_run(h).bold = True

    grand = [0, 0, 0]

    def add_row(cells_text, bold=False):
        cells = table.add_row().cells
        for i, v in enumerate(cells_text):
            run = cells[i].paragraphs[0].add_run(str(v))
            run.bold = bold
        return cells

    for g in uch["groups"]:
        gtot = [0, 0, 0]
        rows_data = []
        for r in g["rows"]:
            tot, ch, ad = sums(r["nps"])
            gtot = [gtot[0] + tot, gtot[1] + ch, gtot[2] + ad]
            rows_data.append((r, tot, ch, ad))
        grand = [grand[0] + gtot[0], grand[1] + gtot[1], grand[2] + gtot[2]]
        # подытог группы (как в приказе — до строк участка? в приказе после):
        # в приказе подытог идёт после строк группы — делаем так же
        for r, tot, ch, ad in rows_data:
            add_row([r["fap"] or "", r["num"], r["label"], tot, ch, ad])
        add_row([g["label"], "", "", gtot[0], gtot[1], gtot[2]], bold=True)

    # нераспределённые НП реестра
    rest = [(np, n) for np, n in by_np.items() if np not in covered]
    rest_tot = sum(n for _, n in rest)
    rest_ch = sum(children.get(np, 0) for np, _ in rest)
    if rest_tot:
        add_row(["Прочие (вне перечня приказа)", "", "", rest_tot,
                 rest_ch, rest_tot - rest_ch])
        grand = [grand[0] + rest_tot, grand[1] + rest_ch,
                 grand[2] + rest_tot - rest_ch]

    add_row(["Итого:", "", "", grand[0], grand[1], grand[2]], bold=True)

    OUT_DIR.mkdir(exist_ok=True)
    out = OUT_DIR / f"prikaz_{slice_id}.docx"
    doc.save(out)
    print(out)


if __name__ == "__main__":
    main()
