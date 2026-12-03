/**
 * Address visitors use to reach the app. Behind a reverse proxy (the owner's Nginx)
 * the app itself is reached over plain http, so the public scheme comes from
 * X-Forwarded-Proto; without that header the request URL is used unchanged.
 */
export function publicOrigin(request: Request): string {
  const url = new URL(request.url);
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (forwarded === "https" || forwarded === "http") url.protocol = `${forwarded}:`;
  return url.origin;
}
