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
function drawPyramid(container, rows, titleF = "женщины", titleM = "мужчины") {
  container.innerHTML = "";
  const byAge = {};
  for (const r of rows) {
    byAge[r.age] = byAge[r.age] || { m: 0, f: 0 };
    byAge[r.age][r.sex] += r.n;
  }
  const ages = AGE_ORDER.filter((a) => byAge[a]);
  if (!ages.length) { container.textContent = "нет данных"; return; }
  const maxV = Math.max(...ages.map((a) => Math.max(byAge[a].m, byAge[a].f)), 1);
  const W = 560, rowH = 22, gap = 4, H = ages.length * (rowH + gap) + 34, cx = W / 2;
  const half = (W - 140) / 2, scale = half / maxV;
  const s = svgRoot(W, H);
  text(s, cx - half / 2, 14, titleF, "middle", 12, SEX_F);
  text(s, cx + half / 2, 14, titleM, "middle", 12, SEX_M);
  ages.forEach((age, i) => {
    const y = 22 + i * (rowH + gap);
    const wf = byAge[age].f * scale, wm = byAge[age].m * scale;
    s.appendChild(svgEl("rect", { x: cx - wf, y, width: wf, height: rowH, fill: SEX_F, rx: 2 }));
    s.appendChild(svgEl("rect", { x: cx, y, width: wm, height: rowH, fill: SEX_M, rx: 2 }));
    text(s, cx - wf - 6, y + rowH / 2 + 4, fmt(byAge[age].f), "end", 10, SEX_F);
    text(s, cx + wm + 6, y + rowH / 2 + 4, fmt(byAge[age].m), "start", 10, SEX_M);
    text(s, cx, y + rowH / 2 + 4, age, "middle", 10);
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
];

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

/* ---------- загрузка ---------- */
Promise.all([
  fetch("data/aggregates.json").then((r) => r.json()),
  fetch("data/np_tiles.json").then((r) => {
    if (!r.ok) throw new Error("np_tiles.json " + r.status);
    return r.json();
  }),
])
  .then(([d, tiles]) => {
    DATA = d;
    TILES = tiles;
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
    mapSlice.addEventListener("change", renderTileMap);
    mapInd.addEventListener("change", renderTileMap);
    $("#map-norm").addEventListener("change", renderTileMap);
    renderTileMap();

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
