const TableStore = require("tablestore");
const { getCredentials } = require("./credentials");
const { parseRequest, jsonResponse, htmlResponse, xmlResponse } = require("./http");
const {
  PK,
  TABLE,
  rowToInsight,
  toPublicInsight,
  publishedInsights,
  findPublishedBySlug,
} = require("./insight-record");

const HTML_TTL = "public, max-age=86400";
const JSON_TTL = "public, max-age=300";
const NOT_FOUND_TTL = "public, max-age=180";

let clientCache = null;

function rowToObject(row) {
  const result = {};
  for (const pk of row.primaryKey ?? []) {
    result[pk.name] = pk.value;
  }
  for (const attr of row.attributes ?? []) {
    const name = attr.columnName || attr.name;
    const value = attr.columnValue !== undefined ? attr.columnValue : attr.value;
    if (name) result[name] = value;
  }
  return result;
}

function otsCall(client, method, params) {
  return new Promise((resolve, reject) => {
    client[method](params, (err, data) => (err ? reject(err) : resolve(data)));
  });
}

async function getClient() {
  const endpoint = process.env.OTS_ENDPOINT;
  const instancename = process.env.OTS_INSTANCE_NAME;
  if (!endpoint || !instancename) {
    throw new Error("Missing OTS_ENDPOINT or OTS_INSTANCE_NAME");
  }
  const creds = await getCredentials();
  const key = [creds.accessKeyId, creds.securityToken ?? "", endpoint, instancename].join("|");
  if (clientCache?.key === key) return clientCache.client;
  const client = new TableStore.Client({
    accessKeyId: creds.accessKeyId,
    secretAccessKey: creds.accessKeySecret,
    stsToken: creds.securityToken,
    endpoint,
    instancename,
  });
  clientCache = { key, client };
  return client;
}

async function loadInsights() {
  return listInsights(await getClient());
}

async function listInsights(client) {
  const tableName = process.env.INSIGHTS_TABLE || TABLE;
  const rows = [];
  let startKey = [{ [PK]: TableStore.INF_MIN }];
  let done = false;

  while (!done) {
    const result = await otsCall(client, "getRange", {
      tableName,
      direction: TableStore.Direction.FORWARD,
      inclusiveStartPrimaryKey: startKey,
      exclusiveEndPrimaryKey: [{ [PK]: TableStore.INF_MAX }],
      limit: 100,
    });

    for (const row of result.rows ?? []) {
      const insight = rowToInsight(rowToObject(row));
      if (insight) rows.push(insight);
    }

    const next = result.nextStartPrimaryKey;
    if (next?.length) {
      const key = {};
      for (const item of next) key[item.name] = item.value;
      startKey = [key];
    } else {
      done = true;
    }
  }

  return rows;
}

function normalizePath(path) {
  let p = String(path || "/").split("?")[0];
  if (!p.startsWith("/")) p = `/${p}`;
  p = p.replace(/\/index\.html$/i, "/");
  if (p.length > 1 && p.endsWith("/") && !p.endsWith("sitemap.xml/")) {
    /* keep trailing slash on HTML routes */
  }
  return p;
}

function routeInsightsPath(path) {
  const p = normalizePath(path);
  if (p === "/api/insights" || p === "/api/insights/") {
    return { kind: "json" };
  }
  if (p === "/insights/sitemap.xml" || p === "/sitemap-insights.xml") {
    return { kind: "sitemap" };
  }
  if (p === "/insights" || p === "/insights/") {
    return { kind: "list" };
  }
  const match = p.match(/^\/insights\/([^/]+)\/?$/);
  if (match) {
    const slug = decodeURIComponent(match[1]);
    if (slug === "sitemap.xml") return { kind: "sitemap" };
    return { kind: "article", slug };
  }
  return { kind: "unknown" };
}

function loadPages() {
  return require("./html");
}

function fallbackHtml(statusCode, cacheControl) {
  return htmlResponse(
    statusCode,
    "<!doctype html><html lang=\"zh-CN\"><head><meta charset=\"utf-8\"><title>Insights</title></head><body><p>Insights unavailable</p></body></html>",
    cacheControl
  );
}

function notFoundHtml() {
  try {
    return htmlResponse(404, loadPages().renderNotFoundPage(), NOT_FOUND_TTL);
  } catch (err) {
    console.error("insights html unavailable", err && err.message ? err.message : err);
    return fallbackHtml(404, NOT_FOUND_TTL);
  }
}

exports.handler = async (event) => {
  const { method, path } = parseRequest(event);
  if (method === "OPTIONS") return jsonResponse(204, "", "no-store");
  if (method !== "GET" && method !== "HEAD") {
    return jsonResponse(405, { error: "method not allowed" }, "no-store");
  }

  const route = routeInsightsPath(path);
  if (route.kind === "unknown") {
    return notFoundHtml();
  }

  try {
    const published = publishedInsights(await exports.loadInsights());
    if (route.kind === "json") {
      const pagesForJson = loadPages();
      const body = {
        insights: published.map((row) =>
          typeof pagesForJson.publicInsightPayload === "function"
            ? pagesForJson.publicInsightPayload(row)
            : toPublicInsight(row, { includeBody: true })
        ),
      };
      if (method === "HEAD") return jsonResponse(200, "", JSON_TTL);
      return jsonResponse(200, body, JSON_TTL);
    }
    const pages = loadPages();
    if (route.kind === "sitemap") {
      const xml = pages.renderSitemap(published);
      if (method === "HEAD") return xmlResponse(200, "", JSON_TTL);
      return xmlResponse(200, xml, JSON_TTL);
    }
    if (route.kind === "list") {
      if (method === "HEAD") return htmlResponse(200, "", HTML_TTL);
      return htmlResponse(200, pages.renderListPage(published), HTML_TTL);
    }
    const insight = findPublishedBySlug(published, route.slug);
    if (!insight) return notFoundHtml();
    if (method === "HEAD") return htmlResponse(200, "", HTML_TTL);
    return htmlResponse(200, pages.renderArticlePage(insight), HTML_TTL);
  } catch (err) {
    console.error("insights failed", err && err.message ? err.message : err);
    if (route.kind === "json") {
      return jsonResponse(500, { error: "insights unavailable" }, "no-store");
    }
    try {
      return htmlResponse(500, loadPages().renderNotFoundPage(), "no-store");
    } catch {
      return fallbackHtml(500, "no-store");
    }
  }
};

exports.listInsights = listInsights;
exports.loadInsights = loadInsights;
exports.rowToObject = rowToObject;
exports.routeInsightsPath = routeInsightsPath;
exports.normalizePath = normalizePath;
