import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import userModel from "../models/user.model.js";
import { CLIENT_URL, PUBLIC_API_URL, isProd, SESSION_COOKIE, sessionCookieOptions } from "../config/env.js";

/*
 * "Continue with Google": the OAuth 2.0 authorization-code flow, no extra packages.
 *
 *   GET /api/auth/google            -> redirect to Google's consent screen
 *   GET /api/auth/google/callback   -> exchange the code, find/create the user,
 *                                      set our usual `token` cookie, back to the app
 *
 * Env:
 *   GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET  (optional; fall back to
 *   GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET already used by the mail service)
 *   GOOGLE_REDIRECT_URI  default http://localhost:3000/api/auth/google/callback
 *   CLIENT_URL           default http://localhost:5173
 * The redirect URI must be listed under "Authorized redirect URIs" of a
 * "Web application" OAuth client in Google Cloud Console.
 */

const cfg = () => ({
    clientId: process.env.GOOGLE_OAUTH_CLIENT_ID || process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_OAUTH_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET,
    redirectUri: process.env.GOOGLE_REDIRECT_URI || `${PUBLIC_API_URL}/auth/google/callback`,
    clientUrl: CLIENT_URL,
});

const STATE_COOKIE = "g_oauth_state";

const backToLogin = (res, reason) =>
    res.redirect(`${cfg().clientUrl}/login?oauth=${encodeURIComponent(reason)}`);

export function googleStart(req, res) {
    const { clientId, redirectUri } = cfg();
    if (!clientId) return backToLogin(res, "unavailable");

    // CSRF protection: random state, echoed back by Google and checked in the callback
    const state = crypto.randomBytes(24).toString("hex");
    res.cookie(STATE_COOKIE, state, { httpOnly: true, secure: isProd, sameSite: "lax", path: "/", maxAge: 10 * 60 * 1000 });

    const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: "code",
        scope: "openid email profile",
        state,
        prompt: "select_account",
    });
    res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
}

// a unique username from the email's local part, e.g. "ada.lovelace" -> "ada_lovelace" (+ suffix if taken)
async function uniqueUsername(email) {
    const base = (email.split("@")[0] || "user").toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 20).padEnd(3, "_");
    for (let i = 0; i < 6; i++) {
        const candidate = i === 0 ? base : `${base}_${crypto.randomBytes(2).toString("hex")}`;
        if (!(await userModel.exists({ username: candidate }))) return candidate;
    }
    return `${base}_${crypto.randomBytes(4).toString("hex")}`;
}

export async function googleCallback(req, res) {
    const { clientId, clientSecret, redirectUri, clientUrl } = cfg();
    const { code, state, error } = req.query;

    const expected = req.cookies?.[STATE_COOKIE];
    res.clearCookie(STATE_COOKIE, { httpOnly: true, secure: isProd, sameSite: "lax", path: "/" });
    if (error) return backToLogin(res, error === "access_denied" ? "cancelled" : "error");
    if (!code || !state || !expected || state !== expected) return backToLogin(res, "error");
    if (!clientId || !clientSecret) return backToLogin(res, "unavailable");

    try {
        // 1) code -> tokens
        const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
                code: String(code),
                client_id: clientId,
                client_secret: clientSecret,
                redirect_uri: redirectUri,
                grant_type: "authorization_code",
            }),
        });
        const tokens = await tokenRes.json();
        if (!tokenRes.ok || !tokens.access_token) {
            console.error("Google token exchange failed:", tokens.error, tokens.error_description);
            return backToLogin(res, "error");
        }

        // 2) who is this?
        const infoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
            headers: { Authorization: `Bearer ${tokens.access_token}` },
        });
        const profile = await infoRes.json();
        if (!infoRes.ok || !profile.email || profile.email_verified === false) {
            return backToLogin(res, "unverified");
        }
        const email = String(profile.email).toLowerCase();

        // 3) find or create the account (an existing email account is simply signed in)
        let user = await userModel.findOne({ email });
        if (!user) {
            user = await userModel.create({
                name: (() => { const n = String(profile.name || email.split("@")[0]).trim().slice(0, 80); return n.length >= 2 ? n : "Google user" })(),
                username: await uniqueUsername(email),
                email,
                // Google accounts sign in through Google; this random secret is never used to log in
                password: crypto.randomBytes(32).toString("hex"),
                provider: "google",
                avatar: profile.picture || "",
                isVerified: true,
            });
        } else {
            let changed = false;
            if (!user.isVerified) { user.isVerified = true; changed = true; }   // Google verified the email
            if (!user.avatar && profile.picture) { user.avatar = profile.picture; changed = true; }
            if (changed) await user.save();
        }

        // 4) same session cookie as the password login
        const token = jwt.sign(
            { id: user._id, email: user.email, username: user.username },
            process.env.JWT_SECRET,
            { expiresIn: "7d" }
        );
        res.cookie(SESSION_COOKIE, token, sessionCookieOptions);
        return res.redirect(`${clientUrl}/?oauth=google`);
    } catch (e) {
        console.error("Google sign-in failed:", e.message);
        return backToLogin(res, "error");
    }
}
