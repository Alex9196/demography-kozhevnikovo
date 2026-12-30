/* Демография Кожевниковского района — дашборд.
   Данные: data/aggregates.json (обезличенные агрегаты). Без внешних библиотек. */
"use strict";

const SEX_F = "#db2777", SEX_M = "#2563eb";
const COLOR_ARRIVED = "#059669", COLOR_LEFT = "#dc2626", COLOR_STAYED = "#94a3b8";
const MKB_COLORS = ["#2563eb","#dc2626","#059669","#d97706","#7c3aed","#0891b2","#be185d","#4d7c0f","#b45309","#64748b"];

let DATA = null;
const $ = (sel) => document.querySelector(sel);
const fmt = (n) => n.toLocaleString("ru-RU");

/* ---------- вкладки ---------- */
document.querySelectorAll("#tabs button").forEach((b) => {
  b.addEventListener("click", () => {
    document.querySelectorAll("#tabs button").forEach((x) => x.classList.remove("active"));
    document.querySelectorAll(".tab").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    $("#tab-" + b.dataset.tab).classList.add("active");
    if (b.dataset.tab === "prikaz") renderPrikaz();
    if (b.dataset.tab === "fc") renderFcPyramid();
  });
});

/* ---------- SVG-хелперы ---------- */
function svgEl(tag, attrs) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}
function svgRoot(w, h) {
  const s = svgEl("svg", { width: "100%", viewBox: `0 0 ${w} ${h}` });
  return s;
}
function text(s, x, y, str, anchor = "middle", size = 11, fill = "#64748b") {
  const t = svgEl("text", { x, y, "text-anchor": anchor, "font-size": size, fill });
  t.textContent = str;
  s.appendChild(t);
  return t;
}

/* ---------- пирамида возрастов ---------- */
const AGE_ORDER = ["0–4","5–9","10–14","15–19","20–24","25–29","30–34","35–39","40–44","45–49","50–54","55–59","60–64","65–69","70–74","75–79","80–84","85+"];
function drawPyramid(container, rows, titleF = "женщины", titleM = "мужчины", compact = false) {
  container.innerHTML = "";
  const byAge = {};
  for (const r of rows) {
    byAge[r.age] = byAge[r.age] || { m: 0, f: 0 };
    byAge[r.age][r.sex] += r.n;
  }
  const ages = AGE_ORDER.filter((a) => byAge[a]);
  if (!ages.length) { container.textContent = "нет данных"; return; }
  const maxV = Math.max(...ages.map((a) => Math.max(byAge[a].m, byAge[a].f)), 1);
  const W = compact ? 620 : 560, rowH = compact ? 13 : 22, gap = compact ? 2 : 4;
  const fs = compact ? 9 : 10, ft = compact ? 10 : 12;
  const H = ages.length * (rowH + gap) + (compact ? 22 : 34), cx = W / 2;
  const half = (W - 140) / 2, scale = half / maxV;
  const s = svgRoot(W, H);
  text(s, cx - half / 2, compact ? 11 : 14, titleF, "middle", ft, SEX_F);
  text(s, cx + half / 2, compact ? 11 : 14, titleM, "middle", ft, SEX_M);
  ages.forEach((age, i) => {
    const y = (compact ? 16 : 22) + i * (rowH + gap);
    const wf = byAge[age].f * scale, wm = byAge[age].m * scale;
    s.appendChild(svgEl("rect", { x: cx - wf, y, width: wf, height: rowH, fill: SEX_F, rx: 2 }));
    s.appendChild(svgEl("rect", { x: cx, y, width: wm, height: rowH, fill: SEX_M, rx: 2 }));
    if (byAge[age].f > 0) text(s, cx - Math.max(wf, 30) - 4, y + rowH / 2 + 3, fmt(byAge[age].f), "end", fs, SEX_F);
    if (byAge[age].m > 0) text(s, cx + Math.max(wm, 30) + 4, y + rowH / 2 + 3, fmt(byAge[age].m), "start", fs, SEX_M);
    const ageT = text(s, cx, y + rowH / 2 + 3, age, "middle", fs);
    ageT.setAttribute("stroke", "#ffffff");
    ageT.setAttribute("stroke-width", compact ? 3 : 4);
    ageT.setAttribute("paint-order", "stroke");
    ageT.setAttribute("stroke-linejoin", "round");
  });
  container.appendChild(s);
}

/* ---------- горизонтальные бары ---------- */
function drawHBars(container, items, color = "#2563eb", labelW = 190) {
  container.innerHTML = "";
  if (!items.length) { container.textContent = "нет данных"; return; }
  const maxV = Math.max(...items.map((x) => x.n), 1);
  const W = 560, rowH = 20, gap = 5, H = items.length * (rowH + gap) + 8;
  const s = svgRoot(W, H);
  items.forEach(([name, n], i) => {
    const y = 4 + i * (rowH + gap);
    const w = ((W - labelW - 70) * n) / maxV;
    text(s, labelW - 8, y + rowH / 2 + 4, name.length > 26 ? name.slice(0, 25) + "…" : name, "end", 11, "#1c2733");
    s.appendChild(svgEl("rect", { x: labelW, y, width: Math.max(w, 1), height: rowH, fill: color, rx: 3 }));
    text(s, labelW + w + 8, y + rowH / 2 + 4, fmt(n), "start", 11, "#1c2733");
  });
  container.appendChild(s);
}

/* ---------- группированные столбцы (миграция) ---------- */
function drawMigration(container, mig) {
  container.innerHTML = "";
  const keys = Object.keys(mig);
  if (!keys.length) { container.textContent = "нет данных"; return; }
  const W = 560, H = 300, padL = 46, padB = 46, padT = 16;
  const maxV = Math.max(...keys.flatMap((k) => [mig[k].arrived, mig[k].left]), 1);
  const s = svgRoot(W, H);
  const plotW = W - padL - 12, plotH = H - padT - padB;
  const y = (v) => padT + plotH - (v / maxV) * plotH;
  s.appendChild(svgEl("line", { x1: padL, y1: padT + plotH, x2: W - 8, y2: padT + plotH, stroke: "#e2e8f0" }));
  for (let f = 0; f <= 4; f++) {
    const v = (maxV / 4) * f;
    s.appendChild(svgEl("line", { x1: padL, y1: y(v), x2: W - 8, y2: y(v), stroke: "#f1f5f9" }));
    text(s, padL - 6, y(v) + 4, fmt(Math.round(v)), "end", 10);
  }
  const gw = plotW / keys.length, bw = 26;
  keys.forEach((k, i) => {
    const gx = padL + i * gw + gw / 2;
    s.appendChild(svgEl("rect", { x: gx - bw - 3, y: y(mig[k].arrived), width: bw, height: padT + plotH - y(mig[k].arrived), fill: COLOR_ARRIVED, rx: 3 }));
    s.appendChild(svgEl("rect", { x: gx + 3, y: y(mig[k].left), width: bw, height: padT + plotH - y(mig[k].left), fill: COLOR_LEFT, rx: 3 }));
    text(s, gx - bw / 2 - 3, y(mig[k].arrived) - 5, fmt(mig[k].arrived), "middle", 10, COLOR_ARRIVED);
    text(s, gx + bw / 2 + 3, y(mig[k].left) - 5, fmt(mig[k].left), "middle", 10, COLOR_LEFT);
    const saldo = mig[k].arrived - mig[k].left;
    text(s, gx, padT + plotH + 16, k.replace("→", " → "), "middle", 10);
    text(s, gx, padT + plotH + 32, "сальдо " + (saldo > 0 ? "+" : "") + fmt(saldo), "middle", 11, saldo >= 0 ? COLOR_ARRIVED : COLOR_LEFT);
  });
  container.appendChild(s);
  const lg = document.createElement("div");
  lg.className = "legend";
  lg.innerHTML = `<span style="color:${COLOR_ARRIVED}">прибыло</span><span style="color:${COLOR_LEFT}">выбыло</span>`;
  container.appendChild(lg);
}

/* ---------- столбцы с накоплением (смертность по годам) ---------- */
function drawStacked(container, byYear, groups) {
  container.innerHTML = "";
  const years = Object.keys(byYear).sort();
  if (!years.length) { container.textContent = "нет данных"; return; }
  const W = 720, H = 320, padL = 46, padB = 30, padT = 16;
  const totals = years.map((y) => groups.reduce((s, g) => s + (byYear[y][g] || 0), 0));
  const maxV = Math.max(...totals, 1);
  const s = svgRoot(W, H);
  const plotW = W - padL - 12, plotH = H - padT - padB;
  const y0 = padT + plotH;
  s.appendChild(svgEl("line", { x1: padL, y1: y0, x2: W - 8, y2: y0, stroke: "#e2e8f0" }));
  const gw = plotW / years.length, bw = Math.min(44, gw * 0.55);
  years.forEach((yr, i) => {
    let acc = 0;
    groups.forEach((g, gi) => {
      const v = byYear[yr][g] || 0;
      if (!v) return;
      const h = (v / maxV) * plotH;
      s.appendChild(svgEl("rect", { x: padL + i * gw + (gw - bw) / 2, y: y0 - acc - h, width: bw, height: h, fill: MKB_COLORS[gi % MKB_COLORS.length] }));
      acc += h;
    });
    text(s, padL + i * gw + gw / 2, y0 + 16, yr, "middle", 10);
    text(s, padL + i * gw + gw / 2, y0 - acc - 5, fmt(acc), "middle", 10, "#1c2733");
  });
  container.appendChild(s);
  const lg = document.createElement("div");
  lg.className = "legend";
  lg.innerHTML = groups.map((g, gi) => `<span style="color:${MKB_COLORS[gi % MKB_COLORS.length]}">${g}</span>`).join("");
  container.appendChild(lg);
}

/* ---------- простая линия/столбцы тренда НП ---------- */
function drawTrend(container, points) {
  container.innerHTML = "";
  if (!points.length) { container.textContent = "нет данных"; return; }
  const W = 560, H = 280, padL = 50, padB = 40, padT = 16;
  const maxV = Math.max(...points.map((p) => p.n), 1);
  const minV = Math.min(...points.map((p) => p.n), 0);
  const s = svgRoot(W, H);
  const plotW = W - padL - 12, plotH = H - padT - padB;
  const y = (v) => padT + plotH - ((v - minV) / (maxV - minV || 1)) * plotH;
  s.appendChild(svgEl("line", { x1: padL, y1: padT + plotH, x2: W - 8, y2: padT + plotH, stroke: "#e2e8f0" }));
  const gx = (i) => padL + (plotW * (i + 0.5)) / points.length;
  let d = "";
  points.forEach((p, i) => { d += (i ? " L" : "M") + gx(i) + " " + y(p.n); });
  s.appendChild(svgEl("path", { d, fill: "none", stroke: "#2563eb", "stroke-width": 2.5 }));
  points.forEach((p, i) => {
    s.appendChild(svgEl("circle", { cx: gx(i), cy: y(p.n), r: 4, fill: "#2563eb" }));
    text(s, gx(i), y(p.n) - 10, fmt(p.n), "middle", 11, "#1c2733");
    text(s, gx(i), padT + plotH + 16, p.slice, "middle", 10);
  });
  container.appendChild(s);
}

/* ---------- KPI ---------- */
function kpi(v, l, d, cls) {
  return `<div class="kpi"><div class="v">${v}</div><div class="l">${l}</div>${d ? `<div class="d ${cls || ""}">${d}</div>` : ""}</div>`;
}

/* ---------- вкладка «Обзор» ---------- */
function renderOverview(slice) {
  const t = DATA.totals[slice];
  if (!t) return;
  const slices = DATA.registry_slices;
  const idx = slices.indexOf(slice);
  let deltaHtml = "";
  if (idx > 0) {
    const prev = DATA.totals[slices[idx - 1]].total;
    const d = t.total - prev;
    deltaHtml = kpi((d > 0 ? "+" : "") + fmt(d), "изменение с прошлого среза", d < 0 ? "снижение" : "рост", d < 0 ? "down" : "up");
  }
  const migKey = Object.keys(DATA.migration).find((k) => k.startsWith(slice));
  let migHtml = "";
  if (migKey) {
    const m = DATA.migration[migKey];
    migHtml = kpi("+" + fmt(m.arrived), "прибыло за интервал") + kpi("−" + fmt(m.left), "выбыло за интервал");
  }
  $("#ov-kpis").innerHTML =
    kpi(fmt(t.total), "численность на " + slice) + deltaHtml + migHtml;

  drawPyramid($("#ov-pyramid"), DATA.pyramids[slice]);

  const top = Object.entries(t.by_np)
    .filter(([n]) => !n.startsWith("("))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([name, n]) => [name, n]);
  drawHBars($("#ov-topnp"), top);
}

/* ---------- вкладка «НП» ---------- */
function renderNp(np) {
  const slices = DATA.registry_slices;
  const pts = slices.map((s) => ({ slice: s, n: (DATA.totals[s].by_np[np] || 0) }));
  const last = pts[pts.length - 1].n, first = pts[0].n;
  const d = last - first;
  $("#np-kpis").innerHTML =
    kpi(fmt(last), "численность на " + slices[slices.length - 1]) +
    kpi((d > 0 ? "+" : "") + fmt(d), "изменение за весь период", d < 0 ? "снижение" : "рост", d < 0 ? "down" : "up") +
    kpi(fmt(DATA.deaths.by_np[np] || 0), "умерших за всё время (в выгрузках)");
  drawTrend($("#np-trend"), pts);
  const rows = DATA.pyramids[slices[slices.length - 1]].filter((r) => r.np === np);
  drawPyramid($("#np-pyramid"), rows);
  renderNpDeaths(np);
  NP_FC_CURRENT = np;
  $("#np-fc-year").value = 0;
  renderNpFcPyramid();
}

/* смертность по НП: таблица по годам (все выгрузки) + причины 2010–2018 */
function renderNpDeaths(np) {
  const by = (DATA.deaths.by_np_year) || {};
  const years = Object.keys(by).filter((y) => by[y][np]).sort();
  let html = "<div class='dim'>умерших по годам (все выгрузки)</div>" +
    "<table class='fc-table'><thead><tr><th>Год</th><th class='num'>Умерших</th></tr></thead><tbody>";
  years.forEach((y) => { html += `<tr><td>${y}</td><td class="num">${fmt(by[y][np])}</td></tr>`; });
  html += "</tbody></table>";
  $("#np-deaths-year").innerHTML = years.length ? html : "<div class='dim'>нет данных</div>";
  const mkb = ((DATA.deaths || {}).by_np_mkb || {})[np];
  const mkbY = ((DATA.deaths || {}).by_np_year_mkb || {})[np];
  if (!mkb) { $("#np-deaths-mkb").innerHTML = "<div class='dim'>причины смерти (МКБ заполнен 2010–2018): нет данных</div>"; return; }
  const YEARS = ["2010", "2011", "2012", "2013", "2014", "2015", "2016", "2017", "2018"];
  const tot = Object.values(mkb).reduce((a, b) => a + b, 0);
  let h = `<div class='dim'>причины смерти по годам, 2010–2018 (всего n=${tot})</div>` +
    "<table class='fc-table'><thead><tr><th>Причина</th>" +
    YEARS.map((y) => `<th class="num">${y.slice(2)}</th>`).join("") +
    `<th class="num">Σ</th><th class="num">%</th></tr></thead><tbody>`;
  Object.entries(mkb).sort((a, b) => b[1] - a[1]).forEach(([g, n]) => {
    const cells = YEARS.map((y) => {
      const v = (mkbY[y] || {})[g] || 0;
      return `<td class="num">${v || ""}</td>`;
    }).join("");
    h += `<tr><td>${g}</td>${cells}<td class="num"><b>${n}</b></td><td class="num">${(n / tot * 100).toFixed(1)}</td></tr>`;
  });
  // итоговая строка — всего умерших с заполненным МКБ по годам
  const yearTot = YEARS.map((y) => Object.values(mkbY[y] || {}).reduce((a, b) => a + b, 0));
  h += `<tr><td><b>Всего</b></td>${yearTot.map((v) => `<td class="num"><b>${v}</b></td>`).join("")}<td class="num"><b>${tot}</b></td><td class="num">100</td></tr>`;
  $("#np-deaths-mkb").innerHTML = h + "</tbody></table>";
}

/* ---------- вкладка «Сравнение» ---------- */
function renderCompare() {
  const slices = DATA.registry_slices;
  const pts = slices.map((s) => ({ slice: s, n: DATA.totals[s].total }));
  drawTrend($("#cmp-chart"), pts);
  let html = "<table class='data'><tr><th>Срез</th><th>Численность</th><th>Изменение</th><th>%</th></tr>";
  pts.forEach((p, i) => {
    if (i === 0) { html += `<tr><td>${p.slice}</td><td>${fmt(p.n)}</td><td>—</td><td>—</td></tr>`; return; }
    const d = p.n - pts[i - 1].n;
    html += `<tr><td>${p.slice}</td><td>${fmt(p.n)}</td><td style="color:${d < 0 ? "var(--bad)" : "var(--good)"}">${d > 0 ? "+" : ""}${fmt(d)}</td><td>${((d / pts[i - 1].n) * 100).toFixed(1)}%</td></tr>`;
  });
  $("#cmp-table").innerHTML = html + "</table>";
}

/* ---------- вкладка «Смертность» ---------- */
function renderDeaths(mode) {
  const d = DATA.deaths;
  if (mode === "mkb") {
    const byYear = {};
    for (const r of d.by_year_mkb) {
      byYear[r.year] = byYear[r.year] || {};
      byYear[r.year][r.mkb_group] = (byYear[r.year][r.mkb_group] || 0) + r.n;
    }
    const groups = [...new Set(d.by_year_mkb.map((r) => r.mkb_group))].sort((a, b) => (a === "не указана" ? 1 : b === "не указана" ? -1 : 0));
    drawStacked($("#dt-chart"), byYear, groups);
  } else {
    const byYear = {};
    for (const r of d.by_year_age) {
      byYear[r.year] = byYear[r.year] || {};
      byYear[r.year][r.age] = (byYear[r.year][r.age] || 0) + r.n;
    }
    const groups = [...new Set(d.by_year_age.map((r) => r.age))].sort((a, b) => AGE_ORDER.indexOf(a) - AGE_ORDER.indexOf(b));
    drawStacked($("#dt-chart"), byYear, groups);
  }
}

/* ---------- вкладка «Миграция» ---------- */
function renderMigration() {
  drawMigration($("#mg-chart"), DATA.migration);
  const cont = $("#mg-births");
  cont.innerHTML = "";
  const keys = Object.keys(DATA.births_new_enp);
  drawHBars(cont, keys.map((k) => [k.replace("→", " → "), DATA.births_new_enp[k]]), "#d97706", 200);
  const lg = document.createElement("div");
  lg.className = "legend";
  lg.textContent = "Новые ЕНП между срезами: рождения + первично прикреплённые";
  cont.appendChild(lg);
}

/* ---------- плиточная карта НП (гекс-сетка) ---------- */
let TILES = null; // { "<НП>": {q, r} } — dashboard/data/np_tiles.json

const SEQ_COLORS = ["#dbeafe", "#bfdbfe", "#93c5fd", "#60a5fa", "#2563eb", "#1e40af"];
const DIV_COLORS = ["#b2182b", "#ef8a62", "#f7f7f7", "#67a9cf", "#2166ac"];
const NA_COLOR = "#cbd5e1";
const MAP_SMALL_NP = 30;         // малые НП: полупрозрачность + пометка в тултипе

const MAP_INDICATORS = [
  { id: "pop",       name: "Численность",                    seq: true,  norm: false },
  { id: "delta1y",   name: "Изменение за год",               seq: false, norm: true },
  { id: "delta1yp",  name: "Изменение за год, %",            seq: false, norm: false },
  { id: "share65",   name: "Доля 65+, %",                    seq: true,  norm: false },
  { id: "migsaldo",  name: "Сальдо миграции за интервал",    seq: false, norm: true },
  { id: "deathrate", name: "Смертность в год, средн. 2023+", seq: true,  norm: true },
  { id: "mkbshare",  name: "Доля причины смерти, 2010–2018", seq: true,  norm: false, mkb: true },
];

/* выбранная ноозологическая группа для индикатора mkbshare */
let MAP_MKB = "Сердечно-сосудистые";

/* интервал миграции, заканчивающийся на выбранном срезе
   (показывает движение, приведшее к этому срезу); для первого среза — первый интервал */
function migrationIntervalFor(sliceIdx) {
  const keys = Object.keys(DATA.migration_by_np || {});
  if (!keys.length) return null;
  if (sliceIdx > 0) {
    const k = DATA.registry_slices[sliceIdx - 1] + "→" + DATA.registry_slices[sliceIdx];
    if (keys.includes(k)) return k;
  }
  return keys[0];
}

function share65(np, slice) {
  let n65 = 0;
  for (const r of DATA.pyramids[slice]) {
    if (r.np === np && (r.age === "65–69" || r.age === "70–74" || r.age === "75+")) n65 += r.n;
  }
  return n65;
}

/* значение индикатора для НП; null — нет данных */
function mapValue(np, ind, slice, norm) {
  const slices = DATA.registry_slices;
  const i = slices.indexOf(slice);
  const pop = DATA.totals[slice].by_np[np] || 0;
  const prevPop = i > 0 ? (DATA.totals[slices[i - 1]].by_np[np] || 0) : null;
  switch (ind.id) {
    case "pop":
      return pop;
    case "delta1y":
      if (prevPop === null) return null;
      const d = pop - prevPop;
      return norm ? (pop > 0 ? (d / pop) * 1000 : null) : d;
    case "delta1yp":
      return prevPop ? ((pop - prevPop) / prevPop) * 100 : null;
    case "share65":
      return pop ? (share65(np, slice) / pop) * 100 : null;
    case "migsaldo": {
      const k = migrationIntervalFor(i);
      if (!k) return null;
      const m = DATA.migration_by_np[k];
      const d = ((m.arrived || {})[np] || 0) - ((m.left || {})[np] || 0);
      return norm ? (pop > 0 ? (d / pop) * 1000 : null) : d;
    }
    case "deathrate": {
      const by = (DATA.deaths && DATA.deaths.by_np_year) || {};
      let n = 0, years = 0;
      for (const y of Object.keys(by)) {
        if (+y >= 2023 && by[y][np]) { n += by[y][np]; years++; }
      }
      if (!years) return null;
      const per = n / years;
      return norm ? (pop > 0 ? (per / pop) * 1000 : null) : per;
    }
    case "mkbshare": {
      const grp = MAP_MKB;
      const d = ((DATA.deaths || {}).by_np_mkb || {})[np];
      if (!d) return null;
      const tot = Object.values(d).reduce((a, b) => a + b, 0);
      return tot > 0 ? (d[grp] || 0) / tot * 100 : null;
    }
  }
  return null;
}

/* класс цвета (0..n-1) по набору значений */
function colorClass(v, ind, vals) {
  const arr = vals.filter((x) => x !== null).sort((a, b) => a - b);
  if (!arr.length || v === null) return -1;
  if (ind.seq) {
    const n = SEQ_COLORS.length;
    for (let k = 1; k < n; k++) {
      const t = arr[Math.min(arr.length - 1, Math.floor((arr.length * k) / n))];
      if (v <= t) return k - 1;
    }
    return n - 1;
  }
  const m = Math.max(...arr.map(Math.abs), 1e-9);
  const t = v / m;
  if (t <= -0.5) return 0;
  if (t <= -0.15) return 1;
  if (t < 0.15) return 2;
  if (t < 0.5) return 3;
  return 4;
}

const mapColor = (cls, ind) =>
  cls < 0 ? NA_COLOR : (ind.seq ? SEQ_COLORS : DIV_COLORS)[cls];

function fmtMap(v, ind) {
  if (v === null || v === undefined) return "нет данных";
  const f = Math.abs(v) >= 100 ? fmt(Math.round(v)) : (+v.toFixed(1)).toLocaleString("ru-RU");
  return (v > 0 && (ind.id === "delta1y" || ind.id === "migsaldo") ? "+" : "") + f;
}

/* pointy-top гекс: вершины многоугольника */
function hexPoints(cx, cy, R) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i - 30);
    pts.push((cx + R * Math.cos(a)).toFixed(1) + "," + (cy + R * Math.sin(a)).toFixed(1));
  }
  return pts.join(" ");
}

/* яркость заливки — для выбора цвета подписи (тёмный фон -> белый текст) */
function fillLuminance(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/* подпись НП в 1–2 строки по словам, с усечением длинных строк */
function tileLabelLines(np, maxLen) {
  const words = np.split(" ");
  let lines;
  if (words.length === 1) lines = [np];
  else if (words.length === 2) lines = words;
  else lines = [words[0], words.slice(1).join(" ")];
  return lines.map((ln) => (ln.length > maxLen ? ln.slice(0, maxLen - 1) + "…" : ln));
}

function renderMapLegend(ind, norm, vals, migKey) {
  const lg = $("#map-legend");
  const arr = vals.filter((x) => x !== null).sort((a, b) => a - b);
  let title = ind.name + (norm ? " (на 1000 жит.)" : "");
  if (ind.id === "migsaldo" && migKey) title += " · интервал " + migKey.replace("→", " → ");
  if (ind.id === "mkbshare") title = `Доля «${MAP_MKB}» среди причин смерти, % · 2010–2018`;
  if (!arr.length) { lg.innerHTML = `<div class="title">${title}</div><div class="dim">нет данных</div>`; return; }
  let bar, ticks;
  if (ind.seq) {
    bar = `linear-gradient(90deg, ${SEQ_COLORS.join(",")})`;
    ticks = [arr[0], arr[Math.floor(arr.length / 2)], arr[arr.length - 1]];
  } else {
    bar = `linear-gradient(90deg, ${DIV_COLORS.join(",")})`;
    const m = Math.max(...arr.map(Math.abs));
    ticks = [-m, 0, m];
  }
  lg.innerHTML =
    `<div class="title">${title}</div>` +
    `<div class="bar" style="background:${bar}"></div>` +
    `<div class="ticks ${ind.seq ? "" : "center"}">` +
    ticks.map((t) => `<span>${fmtMap(t, ind)}</span>`).join("") + `</div>`;
}

function tileTooltip(np, slice, ind) {
  const slices = DATA.registry_slices;
  const i = slices.indexOf(slice);
  const pop = DATA.totals[slice].by_np[np] || 0;
  const prevPop = i > 0 ? (DATA.totals[slices[i - 1]].by_np[np] || 0) : null;
  const per1000 = (v) => v === null ? "" :
    ` <span class="dim">(${(+v.toFixed(1)).toLocaleString("ru-RU")} на 1000)</span>`;
  const rows = [`<b>${np}</b>`, `<span class="dim">${slice}: ${fmt(pop)} чел.</span>`];
  if (prevPop !== null) {
    const d = pop - prevPop;
    rows.push(`<span>изменение за год: <b style="color:${d < 0 ? "#fca5a5" : "#86efac"}">` +
      `${d > 0 ? "+" : ""}${fmt(d)} чел.</b>${per1000(pop > 0 ? (d / pop) * 1000 : null)}</span>`);
  }
  if (pop > 0) rows.push(`<span class="dim">доля 65+: ${(share65(np, slice) / pop * 100).toFixed(1)}%</span>`);
  // ноозологическая структура смертности НП (2010–2018)
  const mkb = ((DATA.deaths || {}).by_np_mkb || {})[np];
  if (mkb) {
    const tot = Object.values(mkb).reduce((a, b) => a + b, 0);
    const top = Object.entries(mkb).sort((a, b) => b[1] - a[1]).slice(0, 4);
    rows.push(`<span>причины смерти 2010–2018 (n=${tot}):</span>`);
    for (const [g, n] of top) {
      const pct = (n / tot * 100).toFixed(0);
      rows.push(`<span class="dim">${g}: ${n} (${pct}%)</span>`);
    }
  }
  // текущий индикатор с нормировкой — показываем обе цифры: абсолют и на 1000
  if (ind && (ind.id === "migsaldo" || ind.id === "deathrate")) {
    const abs = mapValue(np, ind, slice, false);
    const per = mapValue(np, ind, slice, true);
    if (abs !== null) {
      const label = ind.id === "deathrate"
        ? "смертность (средн. в год, 2023+)"
        : "сальдо миграции · " + migrationIntervalFor(i).replace("→", " → ");
      rows.push(`<span>${label}: <b>${fmtMap(abs, ind)}</b>${per1000(per)}</span>`);
    }
  }
  if (pop > 0 && pop < MAP_SMALL_NP) rows.push(`<span class="dim">малый НП (n&lt;${MAP_SMALL_NP}) — коэффициенты нестабильны</span>`);
  return rows.join("<br>");
}

function renderTileMap() {
  if (!TILES || !DATA) return;
  const cont = $("#tile-map");
  cont.innerHTML = "";
  const slice = $("#map-slice").value;
  const ind = MAP_INDICATORS.find((x) => x.id === $("#map-indicator").value);
  const normAvail = !!ind.norm;
  $("#map-norm-wrap").style.visibility = normAvail ? "visible" : "hidden";
  const isMkb = !!ind.mkb;
  $("#map-mkb-wrap").classList.toggle("hidden", !isMkb);
  $("#map-mkb-note").classList.toggle("hidden", !isMkb);
  const norm = normAvail && $("#map-norm").checked;

  const nps = Object.keys(TILES);
  const values = {};
  nps.forEach((np) => { values[np] = mapValue(np, ind, slice, norm); });
  renderMapLegend(ind, norm, Object.values(values), migrationIntervalFor(DATA.registry_slices.indexOf(slice)));

  const R = 54;
  const pos = {};
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const [np, t] of Object.entries(TILES)) {
    const x = R * Math.sqrt(3) * (t.q + t.r / 2);
    const y = -R * 1.5 * t.r; // минус: север (больше широта) — вверх экрана
    pos[np] = { x, y };
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const pad = R + 8;
  const s = svgRoot(Math.round(maxX - minX + 2 * pad), Math.round(maxY - minY + 2 * pad));
  s.setAttribute("viewBox", `${minX - pad} ${minY - pad} ${maxX - minX + 2 * pad} ${maxY - minY + 2 * pad}`);

  const tip = $("#map-tip");
  const labelSize = Math.round(R * 0.2);
  const labelMaxLen = 11;
  const lineH = R * 0.32;
  for (const np of nps) {
    const { x, y } = pos[np];
    const pop = DATA.totals[slice].by_np[np] || 0;
    const fill = mapColor(colorClass(values[np], ind, Object.values(values)), ind);
    const hex = svgEl("polygon", {
      points: hexPoints(x, y, R - 2),
      fill,
      "class": "tile" + (pop > 0 && pop < MAP_SMALL_NP ? " small-np" : ""),
    });
    hex.addEventListener("mousemove", (e) => {
      tip.innerHTML = tileTooltip(np, slice, ind);
      tip.classList.remove("hidden");
      const w = tip.offsetWidth, h = tip.offsetHeight;
      tip.style.left = Math.min(e.clientX + 14, window.innerWidth - w - 8) + "px";
      tip.style.top = Math.min(e.clientY + 14, window.innerHeight - h - 8) + "px";
    });
    hex.addEventListener("mouseleave", () => tip.classList.add("hidden"));
    hex.addEventListener("click", () => openNpProfile(np));
    s.appendChild(hex);

    const labelFill = fillLuminance(fill) < 0.6 ? "#ffffff" : "#1c2733";
    const lines = tileLabelLines(np, labelMaxLen);
    lines.forEach((ln, li) => {
      const t = text(s, x, y + (li - (lines.length - 1) / 2) * lineH + R * 0.1,
        ln, "middle", labelSize, labelFill);
      t.setAttribute("class", "tile-label");
    });
  }
  cont.appendChild(s);
}

function openNpProfile(np) {
  const sel = $("#np-select");
  if (![...sel.options].some((o) => o.value === np)) return;
  sel.value = np;
  renderNp(np);
  document.querySelector('#tabs button[data-tab="np"]').click();
  window.scrollTo(0, 0);
}

/* ---------- когортный прогноз до 2040 (компоненты роста) ---------- */
const FC_AGES = ["0–4","5–9","10–14","15–19","20–24","25–29","30–34","35–39","40–44","45–49","50–54","55–59","60–64","65–69","70–74","75+"];
const FC_STEPS = [5, 5, 4];                 // 12.2026 -> 12.2031 -> 12.2036 -> 12.2040
const FC_FERT_AGES = [3, 4, 5, 6, 7];       // женщины 15–39
const FC_MIG_AGES = [4, 5, 6, 7, 8, 9];     // 20–49 — куда прикладываем миграцию
const FC_OPJ_RATE = 0.10;                   // эвристика: множитель смертности exp(-0.10·ΔОПЖ)
const FC_SCENARIOS = {
  base: { skr: 1, opj: 0, mig: 1 },
  opt:  { skr: 1.25, opj: 3, mig: 0 },
  pes:  { skr: 0.75, opj: -2, mig: 1.5 },
};

let FC_BASE = null;

const fcTotal = (pf) => pf.m.reduce((a, b) => a + b, 0) + pf.f.reduce((a, b) => a + b, 0);
const fcSliceYear = (sl) => { const [y, mo] = sl.split("-").map(Number); return y + (mo - 1) / 12; };

/* длительность интервала миграции в годах: "2026-01→2026-12" -> 11/12 */
function fcMigYears(key) {
  const [a, b] = key.split("→");
  const [ya, ma] = a.trim().split("-").map(Number);
  const [yb, mb] = b.trim().split("-").map(Number);
  return ((yb - ya) * 12 + (mb - ma)) / 12;
}

/* базовые коэффициенты из aggregates: пирамида 12.2026, смертность, рождаемость, миграция */
function fcBuildBase() {
  const slices = DATA.registry_slices;
  const last = slices[slices.length - 1];
  const nA = FC_AGES.length;
  const pop0 = {};
  for (const np of Object.keys(TILES)) pop0[np] = { m: new Array(nA).fill(0), f: new Array(nA).fill(0) };
  // адреса вне 38 официальных НП (улицы, прикреплённые из других городов) — в отдельную группу
  const REST = "(прочие адреса)";
  pop0[REST] = { m: new Array(nA).fill(0), f: new Array(nA).fill(0) };
  for (const r of DATA.pyramids[last]) {
    const i = FC_AGES.indexOf(r.age);
    if (i < 0) continue;
    (pop0[r.np] || pop0[REST])[r.sex][i] += r.n;
  }
  // возрастные коэффициенты смертности: средние смерти за последние полные годы
  // / численность групп последнего среза (вся раскладка по НП)
  const years = [...new Set(DATA.deaths.by_year_age.map((r) => r.year))].sort();
  const maxYear = years[years.length - 1];
  const useYears = years.filter((y) => +y >= 2023 && y < maxYear);
  const uy = useYears.length ? useYears : years.slice(-3);
  const deathsAvg = new Array(nA).fill(0);
  for (const r of DATA.deaths.by_year_age) {
    if (!uy.includes(r.year)) continue;
    const i = FC_AGES.indexOf(r.age);
    if (i >= 0) deathsAvg[i] += r.n;
  }
  deathsAvg.forEach((v, i) => { deathsAvg[i] = v / uy.length; });
  const grpTot = new Array(nA).fill(0);
  for (const pf of Object.values(pop0)) for (let i = 0; i < nA; i++) grpTot[i] += pf.m[i] + pf.f[i];
  const mortRate = deathsAvg.map((d, i) => (grpTot[i] > 0 ? d / grpTot[i] : 0));
  // рождаемость: новые ЕНП (рождения + первичное прикрепление) / женщины 15–39
  const newEnp = Object.values(DATA.births_new_enp);
  const yearsTotal = Object.keys(DATA.migration_by_np)
    .map((k) => fcMigYears(k)).reduce((a, b) => a + b, 0);
  const birthsPerYear = newEnp.reduce((a, b) => a + b, 0) / yearsTotal;
  let women = 0;
  for (const pf of Object.values(pop0)) for (const i of FC_FERT_AGES) women += pf.f[i];
  const fertRate = women > 0 ? birthsPerYear / women : 0;
  // миграция: среднегодовое сальдо по НП (аннуализировано по длине интервалов)
  const migYear = {};
  const intervals = Object.keys(DATA.migration_by_np);
  for (const np of Object.keys(pop0)) migYear[np] = 0;
  for (const [npRaw, v] of Object.entries(
    intervals.reduce((acc, k) => {
      const m = DATA.migration_by_np[k], y = fcMigYears(k);
      for (const [np, n] of Object.entries(m.arrived || {})) acc[np] = (acc[np] || 0) + n / y;
      for (const [np, n] of Object.entries(m.left || {})) acc[np] = (acc[np] || 0) - n / y;
      return acc;
    }, {}))) {
    migYear[pop0[npRaw] ? npRaw : REST] = (migYear[pop0[npRaw] ? npRaw : REST] || 0) + v / intervals.length;
  }
  return { pop0, mortRate, fertRate, migYear, mortYears: uy };
}

/* один когортный шаг: старение + смертность + рождаемость + миграция */
function fcStep(pop, base, p, years) {
  const nA = FC_AGES.length;
  const mortF = Math.exp(-FC_OPJ_RATE * p.opj);
  const out = {};
  for (const [np, pf] of Object.entries(pop)) {
    const m = new Array(nA).fill(0), f = new Array(nA).fill(0);
    for (let i = 0; i < nA; i++) {
      const surv = Math.exp(-base.mortRate[i] * mortF * years);
      const tm = pf.m[i] * surv, tf = pf.f[i] * surv;
      if (i < nA - 1) { m[i + 1] += tm; f[i + 1] += tf; }
      else { m[i] += tm; f[i] += tf; } // 75+ накапливает
    }
    let w = 0;
    for (const i of FC_FERT_AGES) w += f[i];
    const births = w * base.fertRate * p.skr * years;
    m[0] += births * 0.51;
    f[0] += births * 0.49;
    const net = (base.migYear[np] || 0) * p.mig * years;
    if (net !== 0) {
      let migPop = 0;
      for (const i of FC_MIG_AGES) migPop += m[i] + f[i];
      if (migPop > 0) {
        for (const i of FC_MIG_AGES) {
          const d = net * ((m[i] + f[i]) / migPop) / 2;
          m[i] = Math.max(0, m[i] + d);
          f[i] = Math.max(0, f[i] + d);
        }
      }
    }
    out[np] = { m, f };
  }
  return out;
}

/* прогон до 2040: точки по годам + состав по НП и возрастам на финал */
function fcRun(base, p) {
  let pop = base.pop0;
  let y = fcSliceYear(DATA.registry_slices[DATA.registry_slices.length - 1]);
  const years = [y], totals = [], share65 = [], byNp = [], ages = [], agesNp = {};
  const pushStat = () => {
    let t = 0, s65 = 0;
    const snap = {};
    const am = new Array(FC_AGES.length).fill(0), af = new Array(FC_AGES.length).fill(0);
    for (const [np, pf] of Object.entries(pop)) {
      t += fcTotal(pf);
      snap[np] = fcTotal(pf);
      for (let i = 12; i < FC_AGES.length; i++) s65 += pf.m[i] + pf.f[i];
      for (let i = 0; i < FC_AGES.length; i++) { am[i] += pf.m[i]; af[i] += pf.f[i]; }
      (agesNp[np] = agesNp[np] || []).push({ m: [...pf.m], f: [...pf.f] });
    }
    totals.push(t);
    share65.push(t > 0 ? (s65 / t) * 100 : 0);
    byNp.push(snap);
    ages.push({ m: am, f: af });
  };
  pushStat();
  for (const st of FC_STEPS) {
    pop = fcStep(pop, base, p, st);
    y += st;
    years.push(y);
    pushStat();
  }
  return { years, totals, share65, byNp, ages, agesNp };
}

function drawForecastChart(hist, cur, band) {
  const cont = $("#fc-chart");
  cont.innerHTML = "";
  const W = 620, H = 340, padL = 52, padB = 40, padT = 18;
  const all = hist.concat(cur);
  const minX = hist[0].x - 0.2, maxX = cur[cur.length - 1].x + 0.2;
  let maxY = Math.max(...all.map((p) => p.n), ...band.high.map((p) => p.n)) * 1.04;
  let minY = Math.min(...all.map((p) => p.n), ...band.low.map((p) => p.n)) * 0.92;
  const s = svgRoot(W, H);
  const sx = (x) => padL + ((x - minX) / (maxX - minX)) * (W - padL - 14);
  const sy = (v) => padT + ((maxY - v) / (maxY - minY)) * (H - padT - padB);
  const y0 = padT + H - padT - padB;
  s.appendChild(svgEl("line", { x1: padL, y1: y0, x2: W - 8, y2: y0, stroke: "#e2e8f0" }));
  const ticks = [2023, 2026, 2031, 2036, 2040];
  const tv = (maxY - minY) / 4;
  for (let k = 0; k <= 4; k++) {
    const v = minY + tv * k;
    s.appendChild(svgEl("line", { x1: padL, y1: sy(v), x2: W - 8, y2: sy(v), stroke: "#f1f5f9" }));
    text(s, padL - 6, sy(v) + 4, fmt(Math.round(v)), "end", 10);
  }
  ticks.forEach((t) => {
    if (t < minX || t > maxX) return;
    text(s, sx(t), y0 + 16, String(t), "middle", 10);
  });
  // вилка сценариев
  const bp = band.high.map((p) => sx(p.x) + "," + sy(p.n)).join(" ") + " " +
    band.low.slice().reverse().map((p) => sx(p.x) + "," + sy(p.n)).join(" ");
  s.appendChild(svgEl("polygon", { points: bp, fill: "#93c5fd", opacity: 0.28 }));
  const line = (pts, color, dash, width) => {
    const d = pts.map((p, i) => (i ? "L" : "M") + sx(p.x).toFixed(1) + " " + sy(p.n).toFixed(1)).join(" ");
    s.appendChild(svgEl("path", { d, fill: "none", stroke: color, "stroke-width": width, ...(dash ? { "stroke-dasharray": "5 4" } : {}) }));
    pts.forEach((p) => s.appendChild(svgEl("circle", { cx: sx(p.x), cy: sy(p.n), r: 3.5, fill: color })));
  };
  line(hist, "#2563eb", false, 2.5);
  line(cur, "#1e40af", true, 2.5);
  cur.forEach((p) => text(s, sx(p.x), sy(p.n) - 9, fmt(Math.round(p.n)), "middle", 10, "#1e40af"));
  cont.appendChild(s);
}

function renderForecast() {
  if (!FC_BASE) FC_BASE = fcBuildBase();
  const p = { skr: +$("#fc-skr").value, opj: +$("#fc-opj").value, mig: +$("#fc-mig").value };
  $("#fc-skr-v").textContent = p.skr.toFixed(2).replace(".", ",") + "×";
  $("#fc-opj-v").textContent = (p.opj > 0 ? "+" : "") + String(p.opj).replace(".", ",") + " лет";
  $("#fc-mig-v").textContent = p.mig.toFixed(1).replace(".", ",") + "×";
  const cur = fcRun(FC_BASE, p);
  const opt = fcRun(FC_BASE, FC_SCENARIOS.opt);
  const pes = fcRun(FC_BASE, FC_SCENARIOS.pes);
  const toPts = (years, totals) => years.map((y, i) => ({ x: y, n: totals[i] }));
  const hist = DATA.registry_slices.map((sl) => ({ x: fcSliceYear(sl), n: DATA.totals[sl].total }));
  drawForecastChart(hist, toPts(cur.years, cur.totals),
    { high: toPts(opt.years, opt.totals), low: toPts(pes.years, pes.totals) });
  const last = cur.totals.length - 1;
  const tNow = cur.totals[0], t2040 = cur.totals[last];
  const d = t2040 - tNow;
  $("#fc-kpis").innerHTML =
    kpi(fmt(Math.round(t2040)), "прогноз на 2040", (d > 0 ? "+" : "") + fmt(Math.round(d)) + " к 2026", d < 0 ? "снижение" : "рост", d < 0 ? "down" : "up") +
    kpi(cur.share65[last].toFixed(1) + "%", "доля 65+ в 2040", "сейчас " + cur.share65[0].toFixed(1) + "%") +
    kpi(fmt(Math.round(opt.totals[last])) + " … " + fmt(Math.round(pes.totals[last])), "вилка сценариев на 2040");
  // таблица динамики по НП: факт среза + каждый шаг + Δ
  const yrs = cur.years.map((yy) => Math.floor(yy));
  const first = cur.byNp[0], lastNp = cur.byNp[cur.byNp.length - 1];
  const rows = Object.keys(first)
    .filter((np) => cur.byNp.some((s) => s[np] > 0.5))
    .sort((a, b) => lastNp[b] - lastNp[a]);
  const th = ["<th>НП</th>", ...yrs.map((yy) => `<th class="num">${yy}</th>`), `<th class="num">Δ ${yrs[0]}→${yrs[yrs.length - 1]}</th>`].join("");
  const trs = rows.map((np) => {
    const cells = cur.byNp.map((s) => `<td class="num">${fmt(Math.round(s[np]))}</td>`).join("");
    const d = lastNp[np] - first[np];
    const dCls = d < -0.5 ? "neg" : d > 0.5 ? "pos" : "";
    const dTxt = (d > 0 ? "+" : "") + fmt(Math.round(d));
    return `<tr><td>${np}</td>${cells}<td class="num ${dCls}">${dTxt}</td></tr>`;
  }).join("");
  $("#fc-np").innerHTML =
    `<table class="fc-table"><thead><tr>${th}</tr></thead><tbody>${trs}</tbody></table>`;
  $("#fc-legend").innerHTML =
    `<span style="color:#2563eb">история (реестры)</span>` +
    `<span style="color:#1e40af">прогноз (текущие параметры)</span>` +
    `<span style="color:#93c5fd">вилка: оптимистичный…пессимистичный</span>`;
  FC_LAST = cur;
  renderFcPyramid();
}

let FC_LAST = null;

/* строки пирамиды для года y: интерполяция между шагами модели;
   np = null — вся раскладка, иначе конкретный НП (cur.agesNp) */
function fcPyramidRows(cur, np, y) {
  let i = 0;
  while (i < cur.years.length - 2 && y > cur.years[i + 1]) i++;
  const ya = cur.years[i], yb = cur.years[i + 1];
  const t = yb > ya ? Math.min(1, Math.max(0, (y - ya) / (yb - ya))) : 0;
  const src = np ? cur.agesNp[np] : cur.ages;
  const A = src[i], B = src[i + 1];
  const rows = [];
  FC_AGES.forEach((age, k) => {
    rows.push({ np: "", age, sex: "f", n: Math.round(A.f[k] * (1 - t) + B.f[k] * t) });
    rows.push({ np: "", age, sex: "m", n: Math.round(A.m[k] * (1 - t) + B.m[k] * t) });
  });
  return rows;
}

/* пирамида прогноза на вкладке «Прогноз»: ползунок года, вся раскладка */
function renderFcPyramid() {
  const cur = FC_LAST;
  if (!cur) return;
  const y0 = cur.years[0];
  const y = y0 + (+$("#fc-year").value);
  $("#fc-year-v").textContent = Math.round(y);
  drawPyramid($("#fc-pyramid"), fcPyramidRows(cur, null, y), "женщины", "мужчины", true);
}

/* пирамида прогноза для конкретного НП (профиль НП) */
let NP_FC_CURRENT = null;
function renderNpFcPyramid() {
  const cur = FC_LAST;
  if (!cur || !NP_FC_CURRENT) return;
  const ages = cur.agesNp[NP_FC_CURRENT];
  if (!ages) { $("#np-fc-pyramid").textContent = "нет данных"; return; }
  const y = cur.years[0] + (+$("#np-fc-year").value);
  $("#np-fc-year-v").textContent = Math.round(y);
  drawPyramid($("#np-fc-pyramid"), fcPyramidRows(cur, NP_FC_CURRENT, y),
    "женщины", "мужчины", true);
}

function fcSetScenario(name) {
  const s = FC_SCENARIOS[name];
  $("#fc-skr").value = s.skr;
  $("#fc-opj").value = s.opj;
  $("#fc-mig").value = s.mig;
  document.querySelectorAll(".fc-btn").forEach((b) => b.classList.remove("active"));
  $("#fc-" + name).classList.add("active");
  renderForecast();
  if ($("#tab-prikaz").classList.contains("active")) renderFapForecast();
}

/* ---------- вкладка «Приказ»: численность по участкам + прогноз ФАП ---------- */
let UCH = null;

function pkSums(nps, slice) {
  const t = DATA.totals[slice];
  const by = t.by_np, ch = t.children || {};
  const tot = nps.reduce((a, np) => a + (by[np] || 0), 0);
  const c = nps.reduce((a, np) => a + (ch[np] || 0), 0);
  return [tot, c, tot - c];
}

function renderPrikaz() {
  if (!UCH || !DATA) return;
  const slice = $("#pk-slice").value;
  const t = DATA.totals[slice];
  const covered = new Set(UCH.groups.flatMap((g) => g.rows.flatMap((r) => r.nps)));
  let html = "<table class='fc-table'><thead><tr><th>ФАП/ОВП</th><th class='num'>№</th>" +
    "<th>Населённый пункт</th><th class='num'>Всего</th><th class='num'>Дети</th><th class='num'>Взрослые</th>" +
    "</tr></thead><tbody>";
  const grand = [0, 0, 0];
  for (const g of UCH.groups) {
    const gt = [0, 0, 0];
    for (const r of g.rows) {
      const [tot, ch, ad] = pkSums(r.nps, slice);
      gt[0] += tot; gt[1] += ch; gt[2] += ad;
      html += `<tr><td>${r.fap || ""}</td><td class="num">${r.num}</td><td>${r.label}</td>` +
        `<td class="num">${fmt(tot)}</td><td class="num">${ch || ""}</td><td class="num">${ad || ""}</td></tr>`;
    }
    grand[0] += gt[0]; grand[1] += gt[1]; grand[2] += gt[2];
    html += `<tr><td colspan="3"><b>${g.label}</b></td><td class="num"><b>${fmt(gt[0])}</b></td>` +
      `<td class="num"><b>${fmt(gt[1])}</b></td><td class="num"><b>${fmt(gt[2])}</b></td></tr>`;
  }
  const rest = Object.entries(t.by_np).filter(([np]) => !covered.has(np));
  const rtot = rest.reduce((a, [, n]) => a + n, 0);
  if (rtot) {
    const rch = rest.reduce((a, [np]) => a + ((t.children || {})[np] || 0), 0);
    grand[0] += rtot; grand[1] += rch; grand[2] += rtot - rch;
    html += `<tr><td colspan="3">Прочие (вне перечня приказа)</td><td class="num">${fmt(rtot)}</td>` +
      `<td class="num">${rch || ""}</td><td class="num">${rtot - rch}</td></tr>`;
  }
  html += `<tr><td colspan="3"><b>Итого:</b></td><td class="num"><b>${fmt(grand[0])}</b></td>` +
    `<td class="num"><b>${fmt(grand[1])}</b></td><td class="num"><b>${fmt(grand[2])}</b></td></tr></tbody></table>`;
  $("#pk-table").innerHTML = html;
  renderFapForecast();
}

/* год пересечения порога: линейная интерполяция численности между шагами */
function fapCrossYear(cur, perStep, th) {
  for (let i = 0; i < perStep.length - 1; i++) {
    const a = perStep[i], b = perStep[i + 1];
    if (a >= th && b < th) {
      const k = (a - th) / (a - b || 1);
      return Math.round(cur.years[i] + k * (cur.years[i + 1] - cur.years[i]));
    }
  }
  return null;
}

function renderFapForecast() {
  if (!UCH || !DATA) return;
  const th = UCH.fap_closure_threshold ?? 100;
  $("#pk-threshold").textContent = th;
  if (!FC_BASE) FC_BASE = fcBuildBase();
  const p = { skr: +$("#fc-skr").value, opj: +$("#fc-opj").value, mig: +$("#fc-mig").value };
  const cur = fcRun(FC_BASE, p);
  const yrs = cur.years.map(Math.floor);
  // агрегируем по ФАП (один ФАП может обслуживать несколько пунктов)
  const byFap = new Map();
  for (const g of UCH.groups) {
    for (const r of g.rows) {
      if (!r.fap) continue;
      if (!byFap.has(r.fap)) byFap.set(r.fap, { label: [], perStep: cur.byNp.map(() => 0) });
      const e = byFap.get(r.fap);
      e.label.push(r.label);
      cur.byNp.forEach((s, i) => { e.perStep[i] += r.nps.reduce((a, np) => a + (s[np] || 0), 0); });
    }
  }
  const rows = [...byFap.entries()].map(([fap, e]) => [fap, e.label.join(", "), e.perStep]);
  rows.sort((a, b) => a[2][a[2].length - 1] - b[2][b[2].length - 1]);
  let html = "<table class='fc-table'><thead><tr><th>ФАП</th><th>Пункт(ы)</th>" +
    yrs.map((y) => `<th class="num">${y}</th>`).join("") +
    "<th class='num'>Год ниже порога</th></tr></thead><tbody>";
  for (const [fap, label, perStep] of rows) {
    const below = perStep[0] < th;
    const cross = below ? null : fapCrossYear(cur, perStep, th);
    const txt = below ? "уже ниже" : cross ? String(cross) : "—";
    const cls = below || cross ? "neg" : "";
    html += `<tr><td>${fap}</td><td>${label}</td>` +
      perStep.map((v) => `<td class="num">${fmt(Math.round(v))}</td>`).join("") +
      `<td class="num ${cls}"><b>${txt}</b></td></tr>`;
  }
  $("#pk-fap").innerHTML = html + "</tbody></table>";
}

/* ---------- загрузка ---------- */
Promise.all([
  fetch("data/aggregates.json").then((r) => r.json()),
  fetch("data/np_tiles.json").then((r) => {
    if (!r.ok) throw new Error("np_tiles.json " + r.status);
    return r.json();
  }),
  fetch("data/uchastki.json").then((r) => {
    if (!r.ok) throw new Error("uchastki.json " + r.status);
    return r.json();
  }),
])
  .then(([d, tiles, uch]) => {
    DATA = d;
    TILES = tiles;
    UCH = uch;
    const slices = d.registry_slices;
    $("#slices-label").textContent = "срезы: " + slices.join(", ");

    const sel = $("#ov-slice");
    slices.forEach((s) => sel.add(new Option(s, s)));
    sel.value = slices[slices.length - 1];
    sel.addEventListener("change", () => renderOverview(sel.value));
    $("#ov-map-toggle").addEventListener("change", (e) => $("#ov-map").classList.toggle("hidden", !e.target.checked));
    renderOverview(sel.value);

    const mapSlice = $("#map-slice");
    slices.forEach((s) => mapSlice.add(new Option(s, s)));
    mapSlice.value = slices[slices.length - 1];
    const mapInd = $("#map-indicator");
    MAP_INDICATORS.forEach((i) => mapInd.add(new Option(i.name, i.id)));
    // ноозологические группы для индикатора mkbshare: суммарно по годам с заполненным МКБ (2010–2018)
    const mkbGrp = {};
    for (const r of d.deaths.by_year_mkb) {
      if (r.mkb_group !== "не указана" && "2010" <= r.year && r.year <= "2018")
        mkbGrp[r.mkb_group] = (mkbGrp[r.mkb_group] || 0) + r.n;
    }
    const mkbSel = $("#map-mkb");
    Object.entries(mkbGrp).sort((a, b) => b[1] - a[1])
      .forEach(([g]) => mkbSel.add(new Option(g, g)));
    mkbSel.value = MAP_MKB;
    mkbSel.addEventListener("change", () => { MAP_MKB = mkbSel.value; renderTileMap(); });
    mapSlice.addEventListener("change", renderTileMap);
    mapInd.addEventListener("change", renderTileMap);
    $("#map-norm").addEventListener("change", renderTileMap);
    renderTileMap();

    ["fc-skr", "fc-opj", "fc-mig"].forEach((id) =>
      $("#" + id).addEventListener("input", () => {
        document.querySelectorAll(".fc-btn").forEach((b) => b.classList.remove("active"));
        renderForecast();
        if ($("#tab-prikaz").classList.contains("active")) renderFapForecast();
      }));
    $("#fc-year").addEventListener("input", renderFcPyramid);
    $("#np-fc-year").addEventListener("input", renderNpFcPyramid);

    // вкладка «Приказ»
    const pkSlice = $("#pk-slice");
    slices.forEach((s) => pkSlice.add(new Option(s, s)));
    pkSlice.value = slices.includes("2026-01") ? "2026-01" : slices[slices.length - 1];
    pkSlice.addEventListener("change", renderPrikaz);
    $("#pk-docx").addEventListener("click", () => {
      window.location = "/api/prikaz-doc?slice=" + pkSlice.value;
    });
    ["fc-base", "fc-opt", "fc-pes"].forEach((id) =>
      $("#" + id).addEventListener("click", () => fcSetScenario(id.slice(3))));
    renderForecast();

    const npSel = $("#np-select");
    const lastTotals = d.totals[slices[slices.length - 1]].by_np;
    Object.entries(lastTotals).sort((a, b) => b[1] - a[1]).forEach(([n]) => {
      if (!n.startsWith("(")) npSel.add(new Option(n, n));
    });
    npSel.addEventListener("change", () => renderNp(npSel.value));
    renderNp(npSel.value);

    renderCompare();
    renderDeaths("mkb");
    $("#dt-note").textContent = "Причина смерти (МКБ) заполнена в выгрузке ТФОМС только до 2018 года; с 2019 года записи попадают в группу «не указана». Всего записей о смертях: " + fmt(d.deaths.n_records) + ".";
    $("#dt-group").addEventListener("change", (e) => renderDeaths(e.target.value));
    renderMigration();
  })
  .catch((e) => {
    document.querySelector("main").innerHTML = `<div class="note">Не удалось загрузить данные: ${e}</div>`;
  });
