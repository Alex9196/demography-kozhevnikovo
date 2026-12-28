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

/* ---------- загрузка ---------- */
fetch("data/aggregates.json")
  .then((r) => r.json())
  .then((d) => {
    DATA = d;
    const slices = d.registry_slices;
    $("#slices-label").textContent = "срезы: " + slices.join(", ");

    const sel = $("#ov-slice");
    slices.forEach((s) => sel.add(new Option(s, s)));
    sel.value = slices[slices.length - 1];
    sel.addEventListener("change", () => renderOverview(sel.value));
    $("#ov-map-toggle").addEventListener("change", (e) => $("#ov-map").classList.toggle("hidden", !e.target.checked));
    renderOverview(sel.value);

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
    document.querySelector("main").innerHTML = `<div class="note">Не удалось загрузить data/aggregates.json: ${e}</div>`;
  });
