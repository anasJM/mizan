import { NextResponse, type NextRequest } from "next/server";

// Next 16's "proxy" (formerly middleware) runs before every page.
// It only checks that the auth cookie exists; the backend verifies it on each API call.
const AUTH_COOKIE = "mizan_token"; // same name as backend/src/modules/auth/auth.constants.ts
const PUBLIC_PATHS = ["/login"];

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const signedIn = request.cookies.has(AUTH_COOKIE);
  const isPublic = PUBLIC_PATHS.includes(pathname);

  if (!signedIn && !isPublic) {
    const url = new URL("/login", request.url);
    if (pathname !== "/") url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }

  if (signedIn && isPublic) {
    return NextResponse.redirect(new URL("/tableau-de-bord", request.url));
  }

  return NextResponse.next();
}

export const config = {
  // Every page except the API rewrite, Next internals and files with an extension.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
