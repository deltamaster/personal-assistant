const test = require("node:test");
const assert = require("node:assert/strict");
const { parseRequest, jsonResponse, htmlResponse, xmlResponse } = require("./http");

test("parseRequest reads method, path, and query from an FC HTTP event", () => {
  const parsed = parseRequest({
    rawPath: "/insights/hello-world/",
    rawQueryString: "lang=en",
    requestContext: { http: { method: "GET", path: "/insights/hello-world/" } },
  });
  assert.equal(parsed.method, "GET");
  assert.equal(parsed.path, "/insights/hello-world/");
  assert.equal(parsed.query.lang, "en");
});

test("parseRequest accepts a JSON string payload", () => {
  const parsed = parseRequest(
    JSON.stringify({ requestContext: { http: { method: "HEAD", path: "/api/insights" } } })
  );
  assert.equal(parsed.method, "HEAD");
  assert.equal(parsed.path, "/api/insights");
});

test("htmlResponse is inline HTML so browsers render instead of download", () => {
  const ok = htmlResponse(200, "<html>list</html>", "public, max-age=86400");
  const missing = htmlResponse(404, "<html>not found</html>", "public, max-age=180");
  const failed = htmlResponse(500, "<html>unavailable</html>", "no-store");
  for (const response of [ok, missing, failed]) {
    assert.equal(response.headers["content-type"], "text/html; charset=utf-8");
    assert.equal(response.headers["content-disposition"], "inline");
  }
});

test("jsonResponse and xmlResponse are also inline", () => {
  const json = jsonResponse(200, { insights: [] });
  const xml = xmlResponse(200, "<urlset />", "public, max-age=300");
  assert.equal(json.headers["content-disposition"], "inline");
  assert.equal(xml.headers["content-disposition"], "inline");
});
