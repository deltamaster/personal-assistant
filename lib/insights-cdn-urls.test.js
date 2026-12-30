const test = require("node:test");
const assert = require("node:assert/strict");
const { insightPurgeUrls } = require("./insights-cdn-urls");

test("insightPurgeUrls is empty without WWW_DOMAIN", () => {
  const previousOrigin = process.env.WWW_PUBLIC_ORIGIN;
  const previousDomain = process.env.WWW_DOMAIN;
  delete process.env.WWW_PUBLIC_ORIGIN;
  delete process.env.WWW_DOMAIN;
  try {
    assert.deepEqual(insightPurgeUrls("hello"), []);
  } finally {
    if (previousOrigin !== undefined) process.env.WWW_PUBLIC_ORIGIN = previousOrigin;
    if (previousDomain !== undefined) process.env.WWW_DOMAIN = previousDomain;
  }
});

test("insightPurgeUrls includes article, list, JSON, and sitemap", () => {
  const previous = process.env.WWW_PUBLIC_ORIGIN;
  process.env.WWW_PUBLIC_ORIGIN = "https://www.huhansen.cn";
  try {
    assert.deepEqual(insightPurgeUrls("hello-world"), [
      "https://www.huhansen.cn/insights/hello-world/",
      "https://www.huhansen.cn/insights/",
      "https://www.huhansen.cn/api/insights",
      "https://www.huhansen.cn/insights/sitemap.xml",
    ]);
  } finally {
    if (previous !== undefined) process.env.WWW_PUBLIC_ORIGIN = previous;
    else delete process.env.WWW_PUBLIC_ORIGIN;
  }
});
