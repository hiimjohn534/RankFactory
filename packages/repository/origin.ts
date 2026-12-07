export function configuredOrigin(
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  let origin = env.APP_ORIGIN?.trim();
  const placeholder = (value: string) => {
    try {
      return new URL(value).hostname.endsWith(".invalid");
    } catch {
      return false;
    }
  };
  if (!origin || placeholder(origin)) origin = env.RENDER_EXTERNAL_URL?.trim();
  if (!origin) return undefined;
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    throw Error("APP_ORIGIN must be a valid public origin");
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.origin !== origin ||
    url.username ||
    url.password ||
    placeholder(origin)
  )
    throw Error(
      "APP_ORIGIN must be a real origin without credentials, path, query or trailing slash",
    );
  if (env.NODE_ENV === "production" && url.protocol !== "https:")
    throw Error("APP_ORIGIN must use HTTPS in production");
  return origin;
}
export function requestOrigin(request: Request) {
  return (
    configuredOrigin() ??
    new URL(request.url).protocol +
      "//" +
      (request.headers.get("host") ?? new URL(request.url).host)
  );
}
