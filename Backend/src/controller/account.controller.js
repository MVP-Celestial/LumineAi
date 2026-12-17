import userModel from "../models/user.model.js";
import chatModel from "../models/chat.model.js";
import messageModel from "../models/message.model.js";
import attachmentModel from "../models/attachment.model.js";
import imageModel from "../models/image.model.js";
import reportModel from "../models/report.model.js";
import { sendEmail } from "../services/mail.service.js";
import { SESSION_COOKIE, clearCookieOptions } from "../config/env.js";

// Settings > Account, Settings > Data and Help > Report a problem.

const publicUser = (user) => {
    const { password, __v, ...rest } = user.toObject();
    return rest;
};

const fieldError = (res, field, message) =>
    res.status(400).json({ success: false, message, errors: [{ field, message }] });

// PATCH /api/auth/me  { name?, username? }
export async function updateMe(req, res) {
    const user = await userModel.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found" });

    const { name, username } = req.body || {};
    if (name !== undefined) {
        const value = String(name).trim();
        if (value.length < 2 || value.length > 80) return fieldError(res, "name", "Name must be between 2 and 80 characters");
        user.name = value;
    }
    if (username !== undefined) {
        const value = String(username).trim();
        // same rules as sign-up
        if (value.length < 3 || value.length > 30) return fieldError(res, "username", "Username must be between 3 and 30 characters");
        if (!/^[a-z0-9_]+$/.test(value)) return fieldError(res, "username", "Username can only contain lowercase letters, numbers, and underscores");
        if (value !== user.username && (await userModel.exists({ username: value }))) {
            return fieldError(res, "username", "That username is taken");
        }
        user.username = value;
    }

    try {
        await user.save();
    } catch (error) {
        // two people saving the same username at once: the unique index decides
        if (error?.code === 11000) return fieldError(res, "username", "That username is taken");
        throw error;
    }
    res.json({ success: true, user: publicUser(user) });
}

// POST /api/auth/change-password  { currentPassword, newPassword }
export async function changePassword(req, res) {
    const { currentPassword, newPassword } = req.body || {};
    const user = await userModel.findById(req.user.id).select("+password");
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    if (user.provider !== "local") {
        return res.status(400).json({ success: false, message: "You sign in with Google, so there is no password to change" });
    }
    if (typeof newPassword !== "string" || newPassword.length < 6) {
        return fieldError(res, "newPassword", "Password must be at least 6 characters long");
    }
    if (!(await user.checkPassword(String(currentPassword || "")))) {
        return fieldError(res, "currentPassword", "That isn't your current password");
    }
    user.password = newPassword; // hashed by the model's pre-save hook
    await user.save();
    res.json({ success: true, message: "Password changed" });
}

// GET /api/auth/export  -> everything we hold about this account, as one JSON file
export async function exportMe(req, res) {
    const user = await userModel.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found" });

    const chats = await chatModel.find({ user: user._id }).sort({ createdAt: 1 }).lean();
    const messages = await messageModel.find({ chat: { $in: chats.map((c) => c._id) } }).sort({ createdAt: 1 }).lean();
    const images = await imageModel.find({ user: user._id }).sort({ createdAt: 1 }).lean();

    const byChat = new Map(chats.map((c) => [String(c._id), []]));
    for (const m of messages) {
        byChat.get(String(m.chat))?.push({
            sender: m.sender, content: m.content, files: m.attachments?.map((a) => a.name), citations: m.citations, model: m.sender === "assistant" ? m.model : undefined, createdAt: m.createdAt,
        });
    }

    res.setHeader("Content-Disposition", 'attachment; filename="lumine-export.json"');
    res.json({
        exportedAt: new Date(),
        account: { name: user.name, username: user.username, email: user.email, createdAt: user.createdAt },
        chats: chats.map((c) => ({ title: c.title, pinned: c.pinned, status: c.status, createdAt: c.createdAt, messages: byChat.get(String(c._id)) })),
        images: images.map((i) => ({ prompt: i.prompt, url: i.url, createdAt: i.createdAt })),
    });
}

async function removeChatsOf(userId) {
    const chats = await chatModel.find({ user: userId }).select("_id").lean();
    await messageModel.deleteMany({ chat: { $in: chats.map((c) => c._id) } });
    await attachmentModel.deleteMany({ user: userId });
    await chatModel.deleteMany({ user: userId });
    return chats.length;
}

// DELETE /api/chat/all
export async function deleteAllChats(req, res) {
    const deleted = await removeChatsOf(req.user.id);
    res.json({ message: "All chats deleted", deleted });
}

// DELETE /api/auth/me  { confirm }: the password, or the username for Google accounts
export async function deleteMe(req, res) {
    const confirm = String(req.body?.confirm || "");
    const user = await userModel.findById(req.user.id).select("+password");
    if (!user) return res.status(404).json({ success: false, message: "User not found" });

    if (user.provider === "local") {
        if (!(await user.checkPassword(confirm))) return fieldError(res, "confirm", "That isn't your password");
    } else if (confirm.trim() !== user.username) {
        return fieldError(res, "confirm", "That doesn't match your username");
    }

    await removeChatsOf(user._id);
    await imageModel.deleteMany({ user: user._id });
    await reportModel.deleteMany({ user: user._id });
    await userModel.deleteOne({ _id: user._id });
    res.clearCookie(SESSION_COOKIE, clearCookieOptions);
    res.json({ success: true, message: "Account deleted" });
}

// POST /api/reports  { message, page }
export async function createReport(req, res) {
    const message = String(req.body?.message || "").trim();
    if (message.length < 5) return fieldError(res, "message", "Describe the problem in a few words");
    if (message.length > 4000) return fieldError(res, "message", "Keep it under 4000 characters");

    await reportModel.create({
        user: req.user.id,
        message,
        page: String(req.body?.page || "").slice(0, 300),
        userAgent: String(req.headers["user-agent"] || "").slice(0, 400),
    });

    // optional: also send it to an inbox. The report is already saved, so a mail failure is only logged.
    if (process.env.SUPPORT_EMAIL) {
        sendEmail({ to: process.env.SUPPORT_EMAIL, subject: "Lumine: problem report", text: `From ${req.user.email}\n\n${message}` })
            .catch((e) => console.error("Report email failed:", e.message));
    }
    res.status(201).json({ success: true, message: "Report sent" });
}
