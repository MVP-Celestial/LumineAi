import "dotenv/config";

/*
 * Deployment settings in one place.
 *
 *   NODE_ENV     "production" on Render
 *   CLIENT_URL   the frontend's public URL(s), comma-separated
 *                (e.g. https://lumine.vercel.app). Used for CORS, the socket,
 *                redirects after Google sign-in and links in emails.
 *
 * On Vercel the frontend proxies /api/* to this server (see Frontend/vercel.json),
 * so the browser sees one site and the login cookie is first-party.
 */
export const isProd = process.env.NODE_ENV === "production";

export const CLIENT_URLS = (process.env.CLIENT_URL || "http://localhost:5173")
    .split(",")
    .map((s) => s.trim().replace(/\/$/, ""))
    .filter(Boolean);

// where users land (first entry)
export const CLIENT_URL = CLIENT_URLS[0];

// public base of the API as the browser sees it: the frontend's own /api in
// production (proxied), the local server in development
export const PUBLIC_API_URL =
    (process.env.PUBLIC_API_URL || (isProd ? `${CLIENT_URL}/api` : `http://localhost:${process.env.PORT || 3000}/api`)).replace(/\/$/, "");

// the session cookie: unreadable by page scripts, HTTPS-only in production
export const SESSION_COOKIE = "token";
export const sessionCookieOptions = {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000, // matches the JWT's 7d expiry
};
export const clearCookieOptions = { httpOnly: true, secure: isProd, sameSite: "lax", path: "/" };
