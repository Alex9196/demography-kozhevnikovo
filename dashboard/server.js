// Минимальный статический сервер для дашборда (без зависимостей).
// Поддерживает аргументы --host / --port (или PORT из окружения).
// Маршруты:
//   /data/uchastki.json  -> ../ref/uchastki.json (справочник участков, без копии)
//   /api/prikaz-doc?slice=ГГГГ-ММ -> tools/make_prikaz.py -> docx приложения приказа
const http = require("http");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const args = process.argv.slice(2);
function arg(name, dflt) {
  const i = args.indexOf("--" + name);
  return i >= 0 ? args[i + 1] : dflt;
}
const HOST = arg("host", process.env.HOST || "127.0.0.1");
const PORT = parseInt(arg("port", process.env.PORT || "7100"), 10);
const ROOT = __dirname;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

http.createServer((req, res) => {
  const q = req.url.split("?")[1] || "";
  const query = Object.fromEntries(new URLSearchParams(q));
  let urlPath = decodeURIComponent(req.url.split("?")[0]);

  // docx приложения приказа
  if (urlPath === "/api/prikaz-doc") {
    const slice = /^\d{4}-\d{2}$/.test(query.slice || "") ? query.slice : null;
    if (!slice) { res.writeHead(400); return res.end("нужен параметр ?slice=ГГГГ-ММ"); }
    try {
      const out = execFileSync(
        process.env.PYTHON || "python",
        [path.join(__dirname, "..", "tools", "make_prikaz.py"), slice],
        { encoding: "utf-8" }).trim();
      const docx = fs.readFileSync(out);
      res.writeHead(200, {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${path.basename(out)}"`,
      });
      return res.end(docx);
    } catch (e) {
      res.writeHead(500);
      return res.end("ошибка генерации: " + e.message);
    }
  }

  // справочник участков — из репозитория, без дублирования
  if (urlPath === "/data/uchastki.json") {
    const f = path.join(__dirname, "..", "ref", "uchastki.json");
    return fs.readFile(f, (err, data) => {
      if (err) { res.writeHead(404); return res.end("not found"); }
      res.writeHead(200, { "Content-Type": MIME[".json"], "Cache-Control": "no-cache" });
      res.end(data);
    });
  }

  if (urlPath === "/") urlPath = "/index.html";
  const file = path.normalize(path.join(ROOT, urlPath));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end("not found"); }
    res.writeHead(200, {
      "Content-Type": MIME[path.extname(file)] || "application/octet-stream",
      "Cache-Control": "no-cache",
    });
    res.end(data);
  });
}).listen(PORT, HOST, () => {
  console.log(`демография-дашборд: http://${HOST}:${PORT}/`);
});
