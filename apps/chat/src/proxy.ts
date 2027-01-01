import { getReturnPath } from "@/lib/return-path";
import { Routes } from "@/routes";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const headers = new Headers(req.headers);

  if (
    pathname.startsWith("/api/auth") ||
    (pathname.startsWith("/api/dev") &&
      process.env.NODE_ENV !== "production") ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/static") ||
    pathname.startsWith("/assets") ||
    pathname === "/favicon.ico" ||
    pathname === Routes.SignIn
  ) {
    return NextResponse.next();
  }

  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(process.env.NEXTAUTH_COOKIE_KEY ?? "");

  if (pathname.startsWith("/api/") && !sessionToken) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  if (!sessionToken) {
    const signInUrl = new URL(Routes.SignIn, process.env.FRONTEND_URL);
    const returnPath = getReturnPath(`${pathname}${req.nextUrl.search}`);
    if (returnPath !== Routes.Home) {
      signInUrl.searchParams.set("callbackUrl", returnPath);
    }
    return NextResponse.redirect(signInUrl);
  }

  headers.set("x-current-path", pathname);

  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/((?!api/auth|_next/static|favicon.ico).*)"],
};
