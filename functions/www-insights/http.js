function asObject(event) {
  let payload = event;
  if (typeof Buffer !== "undefined" && Buffer.isBuffer(event)) {
    payload = event.toString("utf8");
  }
  if (typeof payload === "string") {
    if (!payload.trim()) payload = {};
    else {
      try {
        payload = JSON.parse(payload);
      } catch {
        payload = {};
      }
    }
  }
  if (!payload || typeof payload !== "object") payload = {};
  return payload;
}

function parseQuery(payload, pathAndQuery) {
  const fromEvent = payload.queryParameters || payload.queryStringParameters || {};
  const query = { ...fromEvent };
  const qIndex = String(pathAndQuery || "").indexOf("?");
  if (qIndex >= 0) {
    const search = String(pathAndQuery).slice(qIndex + 1);
    for (const part of search.split("&")) {
      if (!part) continue;
      const [key, ...rest] = part.split("=");
      if (!key) continue;
      query[decodeURIComponent(key)] = decodeURIComponent(rest.join("=") || "");
    }
  }
  if (payload.rawQueryString && typeof payload.rawQueryString === "string") {
    for (const part of payload.rawQueryString.split("&")) {
      if (!part) continue;
      const [key, ...rest] = part.split("=");
      if (!key) continue;
      query[decodeURIComponent(key)] = decodeURIComponent(rest.join("=") || "");
    }
  }
  return query;
}

function parseRequest(event) {
  const payload = asObject(event);
  const method = String(
    payload.requestContext?.http?.method || payload.httpMethod || payload.method || "GET"
  ).toUpperCase();
  const rawPath = String(
    payload.rawPath ||
      payload.path ||
      payload.requestContext?.http?.path ||
      payload.requestContext?.path ||
      ""
  );
  const path = rawPath.split("?")[0] || "/";
  const query = parseQuery(payload, rawPath);
  return { method, path, query };
}

function responseHeaders(contentType, cacheControl) {
  return {
    "content-type": contentType,
    "cache-control": cacheControl,
    // Intent: browsers should render HTML. FC 3.0 still forces
    // Content-Disposition: attachment on *.fcapp.run and ignores this
    // reserved header. CDN rewrites it to inline (www_insights_inline_header).
    "content-disposition": "inline",
  };
}

function jsonResponse(statusCode, body, cacheControl = "public, max-age=300") {
  return {
    statusCode,
    headers: responseHeaders("application/json; charset=utf-8", cacheControl),
    body: typeof body === "string" ? body : JSON.stringify(body),
  };
}

function htmlResponse(statusCode, body, cacheControl) {
  return {
    statusCode,
    headers: responseHeaders("text/html; charset=utf-8", cacheControl),
    body,
  };
}

function xmlResponse(statusCode, body, cacheControl) {
  return {
    statusCode,
    headers: responseHeaders("application/xml; charset=utf-8", cacheControl),
    body,
  };
}

module.exports = { parseRequest, jsonResponse, htmlResponse, xmlResponse };
