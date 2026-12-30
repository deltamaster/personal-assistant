const markedModule = require("marked");
const Marked = markedModule.Marked;
const sanitizeHtml = require("sanitize-html");
const hljs = require("highlight.js/lib/core");
const javascript = require("highlight.js/lib/languages/javascript");
const typescript = require("highlight.js/lib/languages/typescript");
const python = require("highlight.js/lib/languages/python");
const bash = require("highlight.js/lib/languages/bash");
const json = require("highlight.js/lib/languages/json");
const yaml = require("highlight.js/lib/languages/yaml");
const xml = require("highlight.js/lib/languages/xml");
const css = require("highlight.js/lib/languages/css");
const sql = require("highlight.js/lib/languages/sql");
const go = require("highlight.js/lib/languages/go");
const rust = require("highlight.js/lib/languages/rust");
const java = require("highlight.js/lib/languages/java");
const c = require("highlight.js/lib/languages/c");
const cpp = require("highlight.js/lib/languages/cpp");
const plaintext = require("highlight.js/lib/languages/plaintext");

hljs.registerLanguage("javascript", javascript);
hljs.registerLanguage("js", javascript);
hljs.registerLanguage("typescript", typescript);
hljs.registerLanguage("ts", typescript);
hljs.registerLanguage("python", python);
hljs.registerLanguage("py", python);
hljs.registerLanguage("bash", bash);
hljs.registerLanguage("sh", bash);
hljs.registerLanguage("json", json);
hljs.registerLanguage("yaml", yaml);
hljs.registerLanguage("yml", yaml);
hljs.registerLanguage("xml", xml);
hljs.registerLanguage("html", xml);
hljs.registerLanguage("css", css);
hljs.registerLanguage("sql", sql);
hljs.registerLanguage("go", go);
hljs.registerLanguage("rust", rust);
hljs.registerLanguage("java", java);
hljs.registerLanguage("c", c);
hljs.registerLanguage("cpp", cpp);
hljs.registerLanguage("plaintext", plaintext);

const ALLOWED_TAGS = [
  "p",
  "br",
  "em",
  "strong",
  "a",
  "ul",
  "ol",
  "li",
  "code",
  "pre",
  "blockquote",
  "h1",
  "h2",
  "h3",
  "hr",
  "span",
];

const SANITIZE = {
  allowedTags: ALLOWED_TAGS,
  allowedAttributes: {
    a: ["href", "title", "rel", "target"],
    code: ["class"],
    pre: ["class"],
    span: ["class"],
  },
  allowedSchemes: ["http", "https", "mailto"],
  allowedSchemesByTag: {
    a: ["http", "https", "mailto"],
  },
  allowProtocolRelative: false,
  transformTags: {
    a: sanitizeHtml.simpleTransform("a", { rel: "noopener noreferrer" }),
  },
  exclusiveFilter(frame) {
    return frame.tag === "img";
  },
};

function highlightCode(code, lang) {
  const language = lang && hljs.getLanguage(lang) ? lang : "plaintext";
  try {
    return hljs.highlight(code, { language, ignoreIllegals: true }).value;
  } catch {
    return sanitizeHtml(code, { allowedTags: [], allowedAttributes: {} });
  }
}

function codeToHtml(code, lang) {
  const language = lang && hljs.getLanguage(lang) ? lang : "plaintext";
  const highlighted = highlightCode(code, language);
  return `<pre><code class="hljs language-${language}">${highlighted}</code></pre>`;
}

function createRenderer() {
  const renderer = {
    html() {
      return "";
    },
    image() {
      return "";
    },
    code(token) {
      if (token && typeof token === "object") {
        const lang = String(token.lang || "").trim().split(/\s+/)[0];
        return codeToHtml(String(token.text ?? ""), lang);
      }
      return codeToHtml(String(token ?? ""), "");
    },
  };
  return renderer;
}

function parseMarkdown(raw) {
  if (typeof Marked === "function") {
    const marked = new Marked({
      gfm: true,
      breaks: true,
      renderer: createRenderer(),
    });
    return marked.parse(raw, { async: false });
  }
  const parse = markedModule.parse || markedModule;
  return parse(raw, { gfm: true, breaks: true, async: false });
}

function renderInsightMarkdown(source) {
  const raw = String(source ?? "");
  if (!raw.trim()) return "";
  const parsed = parseMarkdown(raw);
  const html = typeof parsed === "string" ? parsed : "";
  return sanitizeHtml(html, SANITIZE);
}

module.exports = { renderInsightMarkdown, highlightCode, ALLOWED_TAGS };
