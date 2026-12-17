import imageModel from "../models/image.model.js";
import chatModel from "../models/chat.model.js";
import messageModel from "../models/message.model.js";
import { getNews, NEWS_CATEGORIES } from "../services/news.service.js";

// ---- News (Discover) ------------------------------------------------------

export function listNewsCategories(req, res) {
    res.json({
        categories: Object.entries(NEWS_CATEGORIES).map(([id, c]) => ({ id, label: c.label })),
    });
}

export async function news(req, res) {
    const category = String(req.query.category || "top");
    try {
        const items = await getNews(category);
        res.json({ category, items });
    } catch (error) {
        console.error("News fetch failed:", error.message);
        res.status(error.status || 502).json({ message: error.status ? error.message : "Unable to load news" });
    }
}

// ---- Image generation (Pollinations: free, no key) ------------------------

const SIZES = {
    square: [1024, 1024],
    portrait: [832, 1216],
    landscape: [1216, 832],
};

const pollinationsUrl = (prompt, width, height, seed) =>
    `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}` +
    `?width=${width}&height=${height}&seed=${seed}&nologo=true`;

export async function generateImage(req, res) {
    const prompt = String(req.body?.prompt || "").trim();
    const aspect = SIZES[req.body?.aspect] ? req.body.aspect : "square";
    if (!prompt) return res.status(400).json({ message: "Prompt is required" });
    if (prompt.length > 1000) return res.status(400).json({ message: "Prompt is too long (max 1000 characters)" });

    const [width, height] = SIZES[aspect];
    const seed = Math.floor(Math.random() * 1_000_000_000);
    try {
        const image = await imageModel.create({
            user: req.user.id,
            prompt,
            url: pollinationsUrl(prompt, width, height, seed),
            width,
            height,
            seed,
        });
        res.status(201).json({ image });
    } catch (error) {
        console.error("Image create failed:", error.message);
        res.status(500).json({ message: "Unable to create image" });
    }
}

export async function listImages(req, res) {
    const images = await imageModel.find({ user: req.user.id }).sort({ createdAt: -1 }).limit(200);
    res.json({ images });
}

export async function deleteImage(req, res) {
    try {
        const image = await imageModel.findOneAndDelete({ _id: req.params.imageId, user: req.user.id });
        if (!image) return res.status(404).json({ message: "Image not found" });
        res.json({ message: "Image deleted" });
    } catch {
        res.status(400).json({ message: "Invalid image id" });
    }
}

// ---- Library: every image from your generations and your chats ------------

const MD_IMAGE = /!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g;

export async function library(req, res) {
    try {
        const [generated, chats] = await Promise.all([
            imageModel.find({ user: req.user.id }).sort({ createdAt: -1 }).limit(200).lean(),
            chatModel.find({ user: req.user.id }).select("_id title").lean(),
        ]);

        const titleOf = new Map(chats.map((c) => [String(c._id), c.title]));
        const messages = await messageModel
            .find({ chat: { $in: chats.map((c) => c._id) }, content: /!\[[^\]]*\]\(https?:/ })
            .select("chat content sender createdAt")
            .sort({ createdAt: -1 })
            .limit(500)
            .lean();

        const fromChats = [];
        for (const m of messages) {
            for (const [, alt, url] of m.content.matchAll(MD_IMAGE)) {
                fromChats.push({
                    id: `${m._id}-${fromChats.length}`,
                    url,
                    caption: alt || titleOf.get(String(m.chat)) || "",
                    source: m.sender === "user" ? "sent" : "response",
                    chatId: String(m.chat),
                    createdAt: m.createdAt,
                });
            }
        }

        const items = [
            ...generated.map((g) => ({
                id: String(g._id),
                url: g.url,
                caption: g.prompt,
                source: "generated",
                width: g.width,
                height: g.height,
                createdAt: g.createdAt,
            })),
            ...fromChats,
        ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        res.json({ items });
    } catch (error) {
        console.error("Library failed:", error.message);
        res.status(500).json({ message: "Unable to load library" });
    }
}
