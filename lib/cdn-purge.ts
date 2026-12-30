import crypto from "crypto";
import { getAlibabaCredentials } from "@/lib/alibaba-credentials";
import { insightPurgeUrls } from "./insights-cdn-urls.js";

export { insightPurgeUrls };

function percentEncode(value: string): string {
  return encodeURIComponent(value).replace(/\+/g, "%20").replace(/\*/g, "%2A").replace(/%7E/g, "~");
}

async function refreshObjectCaches(urls: string[]): Promise<void> {
  if (!urls.length) return;
  const creds = await getAlibabaCredentials();
  const params: Record<string, string> = {
    Action: "RefreshObjectCaches",
    Format: "JSON",
    Version: "2018-05-10",
    AccessKeyId: creds.accessKeyId,
    SignatureMethod: "HMAC-SHA1",
    SignatureVersion: "1.0",
    SignatureNonce: crypto.randomUUID(),
    Timestamp: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    ObjectPath: urls.join("\n"),
    ObjectType: "File",
  };
  if (creds.securityToken) params.SecurityToken = creds.securityToken;

  const canonicalized = Object.keys(params)
    .sort()
    .map((key) => `${percentEncode(key)}=${percentEncode(params[key])}`)
    .join("&");
  const stringToSign = `GET&${percentEncode("/")}&${percentEncode(canonicalized)}`;
  const signature = crypto.createHmac("sha1", `${creds.accessKeySecret}&`).update(stringToSign).digest("base64");
  const url = `https://cdn.aliyuncs.com/?${canonicalized}&Signature=${percentEncode(signature)}`;
  const res = await fetch(url, { method: "GET" });
  const body = (await res.json().catch(() => ({}))) as { Code?: string; Message?: string };
  if (!res.ok) {
    throw new Error(body.Message || body.Code || `CDN purge failed (HTTP ${res.status})`);
  }
}

/** Best-effort CDN purge. Never throws — a 1-day stale cache is acceptable. */
export async function purgeInsightUrls(slug?: string): Promise<void> {
  const urls = insightPurgeUrls(slug);
  if (!urls.length) return;
  try {
    await refreshObjectCaches(urls);
  } catch (err) {
    console.error("CDN purge failed (stale cache up to 1 day is acceptable)", err);
  }
}
