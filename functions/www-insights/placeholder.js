exports.handler = async () => ({
  statusCode: 503,
  headers: {
    "content-type": "text/plain; charset=utf-8",
    "cache-control": "no-store",
  },
  body: "insights unavailable",
});
