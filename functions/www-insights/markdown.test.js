const test = require("node:test");
const assert = require("node:assert/strict");
const { renderInsightMarkdown } = require("./markdown");

test("renderInsightMarkdown supports basic syntax and highlights code", () => {
  const html = renderInsightMarkdown(
    "# Title\n\nA **bold** [link](https://example.com) and `code`.\n\n```javascript\nconst ok = 1;\n```\n"
  );
  assert.match(html, /<h1>/);
  assert.match(html, /<strong>bold<\/strong>/);
  assert.match(html, /href="https:\/\/example.com"/);
  assert.match(html, /language-javascript/);
  assert.match(html, /hljs/);
});

test("renderInsightMarkdown strips raw HTML, images, and javascript URLs", () => {
  const html = renderInsightMarkdown(
    `<script>alert(1)</script>\n<img src="https://evil.test/x.png" alt="x">\n[xss](javascript:alert(1))\n![nope](https://evil.test/x.png)\n`
  );
  assert.doesNotMatch(html, /<script/i);
  assert.doesNotMatch(html, /<img/i);
  assert.doesNotMatch(html, /javascript:/i);
  assert.doesNotMatch(html, /evil\.test/);
});

test("renderInsightMarkdown leaves an empty string empty", () => {
  assert.equal(renderInsightMarkdown(""), "");
  assert.equal(renderInsightMarkdown("   "), "");
});
