const app = require("./server");

module.exports = (req, res) => {
  const requestUrl = new URL(req.url, "http://localhost");
  const originalPath = requestUrl.searchParams.get("__vercel_path");

  if (originalPath) {
    if (!originalPath.startsWith("/api/")) {
      res.statusCode = 400;
      res.setHeader("content-type", "application/json");
      return res.end(JSON.stringify({ error: "Path API tidak valid" }));
    }
    requestUrl.searchParams.delete("__vercel_path");
    req.url = `${originalPath}${requestUrl.search}`;
  }

  return app(req, res);
};
