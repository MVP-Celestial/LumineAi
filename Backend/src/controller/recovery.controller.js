import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import userModel from "../models/user.model.js";
import { sendEmail } from "../services/mail.service.js";
import { CLIENT_URL, PUBLIC_API_URL } from "../config/env.js";

// Getting back into an account: the verification email and forgotten passwords.

const RESET_MINUTES = 60;

const escapeHtml = (text) =>
    String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// one layout for every account email: a greeting, a paragraph, a button, a footnote
function accountEmail({ name, intro, button, link, note }) {
    return {
        text: `Hi ${name},\n\n${intro}\n\n${button}: ${link}\n\n${note}`,
        html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#1b1b1b;max-width:480px">
<p>Hi ${escapeHtml(name)},</p>
<p>${escapeHtml(intro)}</p>
<p><a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#131314;color:#ffffff;text-decoration:none;font-weight:bold">${escapeHtml(button)}</a></p>
<p style="font-size:13px;color:#666666">${escapeHtml(note)}</p>
</div>`,
    };
}

export async function sendVerificationEmail(user) {
    const token = jwt.sign({ email: user.email }, process.env.JWT_SECRET);
    await sendEmail({
        to: user.email,
        subject: "Verify your email for Lumine",
        ...accountEmail({
            name: user.name,
            intro: "Thank you for registering. Confirm that this is your email address to finish setting up your account.",
            button: "Verify email",
            link: `${PUBLIC_API_URL}/auth/verify-email?token=${encodeURIComponent(token)}`,
            note: "If you didn't create a Lumine account, you can ignore this email.",
        }),
    });
}

/*
 * The reset link is signed with a key made from the current password hash, so it stops
 * working once the password has changed: each link can be used once, with nothing to
 * store. The key also differs from the session's, so a link can't pass for a login.
 */
const resetKey = (user) =>
    crypto.createHmac("sha256", process.env.JWT_SECRET).update(`password-reset:${user._id}:${user.password}`).digest("hex");

async function sendResetEmail(user) {
    // Google accounts have no password of their own to reset
    if (user.provider !== "local") {
        await sendEmail({
            to: user.email,
            subject: "Signing in to Lumine",
            ...accountEmail({
                name: user.name,
                intro: "Someone asked to reset the password of your Lumine account. You sign in with Google, so there is no password to reset. Use the \"Continue with Google\" button instead.",
                button: "Go to sign in",
                link: `${CLIENT_URL}/login`,
                note: "If this wasn't you, you can ignore this email.",
            }),
        });
        return;
    }
    const token = jwt.sign({ id: user._id }, resetKey(user), { expiresIn: `${RESET_MINUTES}m` });
    await sendEmail({
        to: user.email,
        subject: "Reset your Lumine password",
        ...accountEmail({
            name: user.name,
            intro: "Someone asked to reset the password of your Lumine account. Choose a new one here:",
            button: "Choose a new password",
            // after the #, so the token is never sent to a server or written to its logs
            link: `${CLIENT_URL}/reset-password#token=${encodeURIComponent(token)}`,
            note: `The link works once, for ${RESET_MINUTES} minutes. If this wasn't you, ignore this email and your password stays the same.`,
        }),
    });
}

// Both answers below are the same whether or not the account exists, and don't wait for
// the mail server, so neither the reply nor its timing tells who has an account.

// POST /api/auth/forgot-password  { email }
export async function forgotPassword(req, res) {
    const user = await userModel.findOne({ email: req.body.email }).select("+password");
    if (user) sendResetEmail(user).catch((e) => console.error("Password reset email failed:", e.message));
    res.json({ success: true, message: "If that email has an account, a link is on its way" });
}

// POST /api/auth/resend-verification  { email }
export async function resendVerification(req, res) {
    const user = await userModel.findOne({ email: req.body.email });
    if (user && !user.isVerified) sendVerificationEmail(user).catch((e) => console.error("Verification email failed:", e.message));
    res.json({ success: true, message: "If that email is waiting to be verified, a link is on its way" });
}

// POST /api/auth/reset-password  { token, password }
export async function resetPassword(req, res) {
    const { token, password } = req.body;
    const expired = () =>
        res.status(400).json({ success: false, code: "link", message: "This link has expired or was already used. Ask for a new one." });

    // who it claims to be for decides which key to check it with
    const id = jwt.decode(token)?.id;
    if (typeof id !== "string" || !/^[0-9a-f]{24}$/i.test(id)) return expired();
    const user = await userModel.findById(id).select("+password");
    if (!user || user.provider !== "local") return expired();
    try {
        jwt.verify(token, resetKey(user), { algorithms: ["HS256"] });
    } catch {
        return expired();
    }

    user.password = password; // hashed by the model's pre-save hook
    user.isVerified = true; // the link reached this inbox
    await user.save();
    res.json({ success: true, message: "Password changed" });
}
