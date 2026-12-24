const fs = require("fs");
const http = require("http");
const path = require("path");

const ROOT = path.join(__dirname, "../compiled/source");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };

const server = http.createServer((request, response) => {
  let file = path.join(ROOT, decodeURIComponent(new URL(request.url, "http://localhost").pathname));
  if (file.endsWith(path.sep)) {
    file += "index.html";
  }
  if (file.endsWith("favicon.ico")) {
    response.writeHead(204).end();
    return;
  }
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(response);
});

/**
 * Serves the compiled application on a free port.
 *
 * @return {Promise<{server: http.Server, url: String}>}
 */
exports.startServer = async () => {
  await new Promise(resolve => server.listen(0, resolve));
  return { server, url: `http://localhost:${server.address().port}/nativewindow/` };
};
