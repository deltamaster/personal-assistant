const test = require("node:test");
const assert = require("node:assert/strict");
const { parseRequest } = require("./http");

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
