import { Routes } from "@/routes";

const NOT_RETURNABLE: string[] = [Routes.SignIn, Routes.ForceSignout];

/** Where to go after signing in: the page in `target` if it's one of Tim's own, otherwise Home. */
export function getReturnPath(target: unknown): string {
  const origin = process.env.FRONTEND_URL;
  if (typeof target !== "string" || !target || !origin) return Routes.Home;

  let url: URL;
  try {
    url = new URL(target, origin);
  } catch {
    return Routes.Home;
  }

  if (
    url.origin !== new URL(origin).origin ||
    // "/.//evil.com" parses as our origin, but its path alone would send the browser to evil.com.
    url.pathname.startsWith("//") ||
    url.pathname.startsWith("/api/") ||
    NOT_RETURNABLE.includes(url.pathname)
  ) {
    return Routes.Home;
  }

  return `${url.pathname}${url.search}${url.hash}`;
}
