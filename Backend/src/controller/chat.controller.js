import { generateResponse, toHistory, listModels, isValidModel, canSee, DEFAULT_MODEL_ID, classifyModelError } from "../services/ai.service.js";
import chatModel from "../models/chat.model.js";
import messageModel from "../models/message.model.js";
import attachmentModel from "../models/attachment.model.js";
import { readFiles, FileError, MAX_TOTAL_BYTES } from "../services/attachment.service.js";
import { getIO } from "../sockets/server.socket.js";
import { marketContext } from "../services/market.service.js";

// Puts the files of earlier questions back, so follow-ups can still be about them.
// Newest first, for as long as everything fits in one request to the model.
async function restoreFiles(history, userId, used) {
    let room = MAX_TOTAL_BYTES - used;
    for (const turn of [...history].reverse()) {
        const wanted = (turn.attachments || []).filter((a) => a._id && a.size <= room);
        if (!wanted.length) continue;
        const files = await attachmentModel.find({ _id: { $in: wanted.map((a) => a._id) }, user: userId });
        turn.files = files;
        room -= files.reduce((sum, f) => sum + f.size, 0);
    }
}

// In incognito the browser sends earlier files itself. One that can't be read is left out.
function incognitoFiles(history) {
    for (const turn of history) {
        try { turn.files = readFiles(turn.attachments); } catch { turn.files = []; }
    }
}

export async function sendMessage(req, res) {
    try {
        const { chatId, socketId, requestId, language } = req.body || {};
        const message = String(req.body?.message ?? "").trim();
        const files = readFiles(req.body?.files);
        const incognito = req.body?.incognito === true; // nothing about this chat is stored
        const model = req.body?.model || DEFAULT_MODEL_ID;

        if (!message && !files.length) {
            return res.status(400).json({ message: "Message is required" });
        }
        if (!isValidModel(model)) {
            return res.status(400).json({ message: `Unknown model: ${model}` });
        }
        if (files.some((f) => f.kind !== "text") && !canSee(model)) {
            return res.status(400).json({ message: "This model can't read images or PDFs. Pick a Gemini model." });
        }

        let chat = null;
        let history = [];
        if (incognito) {
            // not in the database, so the browser sends the conversation so far
            history = toHistory(Array.isArray(req.body.history) ? req.body.history.slice(-40) : []);
            incognitoFiles(history);
        } else if (chatId) {
            chat = await chatModel.findOne({ _id: chatId, user: req.user.id });
            if (!chat) {
                return res.status(404).json({ message: "Chat not found" });
            }
            const recent = await messageModel.find({ chat: chat._id }).sort({ createdAt: -1 }).limit(40).lean();
            history = toHistory(recent.reverse());
            await restoreFiles(history, req.user.id, files.reduce((sum, f) => sum + f.size, 0));
        } else {
            const title = (message || files[0].name).split(/\s+/).slice(0, 6).join(" ");
            chat = await chatModel.create({
                user: req.user.id,
                title: title.slice(0, 160),
            });
        }

        const userMessage = incognito ? null : await messageModel.create({
            chat: chat._id,
            content: message,
            attachments: files.map(({ name, kind, size }) => ({ name, kind, size })),
            sender: "user",
        });

        // Live progress for the client's thinking indicator (optional).
        const onStatus = socketId && requestId
            ? (state) => getIO().to(socketId).emit("chat:status", { requestId, state })
            : undefined;

        // Questions asked from the Finance page get the live market numbers as context.
        // The stored user message stays exactly what they typed.
        let prompt = message;
        const financeRegion = /^finance:(IN|US|CRYPTO)$/.exec(String(req.body.context || ""))?.[1];
        if (financeRegion) {
            try {
                prompt = `${await marketContext(financeRegion)}

Question: ${prompt}`;
            } catch (e) {
                console.error("Market context failed:", e.message); // answer without it
            }
        }

        const { content, citations } = await generateResponse(
            [...history, { role: "user", content: prompt, files }],
            { onStatus, model, language }
        );
        if (incognito) {
            return res.json({ chat: null, userMsg: null, aiMsg: { content, citations } });
        }
        const aiMsg = await messageModel.create({
            chat: chat._id,
            content,
            citations,
            sender: "assistant",
            model,
        });

        chat.lastMessageAt = new Date();
        await chat.save();

        // Kept for follow-ups and to show the pictures again. Only once there is an answer:
        // retrying a failed question sends its files again. Losing them must not lose the answer.
        await Promise.all(files.map((f, i) => attachmentModel.create({
            ...f, _id: userMessage.attachments[i]._id, user: req.user.id, chat: chat._id,
        }))).catch((e) => console.error("Saving attachments failed:", e.message));

        return res.json({
            chat,
            userMsg: userMessage,
            aiMsg,
        });
    } catch (error) {
        if (error instanceof FileError) return res.status(400).json({ message: error.message });
        console.error("Send message failed:", error);
        const reasons = {
            rate_limit: [429, "The AI model is rate-limited right now. Wait a few seconds and retry, or switch models."],
            overloaded: [503, "The AI model is overloaded right now. Please retry in a moment."],
            network: [502, "Couldn't reach the AI provider. Check your internet connection and retry."],
            auth: [500, "The AI provider rejected the API key. Check GEMINI_API_KEY / GROQ_API_KEY in Backend/.env."],
            model: [500, "This model isn't available for your API key. Pick another model."],
            empty: [502, "The model returned an empty answer. Please retry."],
        };
        const [status, message] = reasons[classifyModelError(error)] || [500, "Something went wrong while answering. Please retry."];
        return res.status(status).json({ message });
    }
}

export async function getChats(req, res) {
    const user = req.user;

    const chats = await chatModel.find({ user: user.id }).sort({ pinned: -1, createdAt: -1 });



    res.status(200).json({ 
        message: "Chats retrieved successfully",
        chats
    });


}


export async function getMessages(req, res) {
    const {chatId} = req.params;

    const chat = await chatModel.findOne({
        _id: chatId,
        user: req.user.id
    })

    if (!chat) {
        return res.status(404).json({

            message: "Chat not found"
        })
    }

    const messages = await messageModel.find({ chat: chat._id }).sort({ createdAt: 1 });

    return res.status(200).json({
        message: "Messages retrieved successfully",
        messages
    })
}



export async function updateChat(req, res) {
    const { chatId } = req.params;
    const { title, pinned, status } = req.body || {};
    const updates = {};

    if (title !== undefined) {
        if (typeof title !== "string" || !title.trim() || title.trim().length > 160) {
            return res.status(400).json({ message: "Title must be 1-160 characters" });
        }
        updates.title = title.trim();
    }
    if (pinned !== undefined) {
        if (typeof pinned !== "boolean") {
            return res.status(400).json({ message: "pinned must be true or false" });
        }
        updates.pinned = pinned;
    }
    if (status !== undefined) {
        if (!["active", "archived"].includes(status)) {
            return res.status(400).json({ message: "Invalid status" });
        }
        updates.status = status;
    }
    if (!Object.keys(updates).length) {
        return res.status(400).json({ message: "Nothing to update" });
    }

    try {
        const chat = await chatModel.findOneAndUpdate(
            { _id: chatId, user: req.user.id },
            updates,
            { returnDocument: "after" }
        );
        if (!chat) {
            return res.status(404).json({ message: "Chat not found" });
        }
        return res.status(200).json({ message: "Chat updated successfully", chat });
    } catch (error) {
        console.error("Update chat failed:", error.message);
        return res.status(500).json({ message: "Unable to update chat" });
    }
}

export async function deleteChat(req, res) {
    const { chatId } = req.params;

    try {
        const chat = await chatModel.findOneAndDelete({ _id: chatId, user: req.user.id });
        if (!chat) {
            return res.status(404).json({ message: "Chat not found" });
        }
        await messageModel.deleteMany({ chat: chat._id }); //delete all messages associated with the chat
        await attachmentModel.deleteMany({ chat: chat._id });
        return res.status(200).json({ message: "Chat deleted successfully" });
    } catch (error) {
        console.error("Delete chat failed:", error.message);
        return res.status(500).json({ message: "Unable to delete chat" });
    }
}

// A file from one of your own questions, used to show pictures in a saved chat.
export async function getAttachment(req, res) {
    const file = await attachmentModel.findOne({ _id: req.params.id, user: req.user.id }).catch(() => null);
    if (!file) return res.status(404).json({ message: "File not found" });
    res.set({
        "Content-Type": file.kind === "text" ? "text/plain; charset=utf-8" : file.mimeType,
        "Content-Disposition": `${file.kind === "image" ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Cache-Control": "private, max-age=86400",
    });
    res.send(file.kind === "text" ? file.text : file.data);
}

export function getModels(req, res) {
    res.status(200).json({ models: listModels(), defaultModel: DEFAULT_MODEL_ID });
}


// Like / dislike an assistant message. feedback: "up" | "down" | null (clear)
export async function setMessageFeedback(req, res) {
    const { messageId } = req.params;
    const { feedback } = req.body || {};

    if (![ "up", "down", null ].includes(feedback)) {
        return res.status(400).json({ message: 'feedback must be "up", "down" or null' });
    }

    try {
        const msg = await messageModel.findOne({ _id: messageId, sender: "assistant" });
        if (!msg) return res.status(404).json({ message: "Message not found" });

        // only the owner of the chat may rate its messages
        const chat = await chatModel.findOne({ _id: msg.chat, user: req.user.id });
        if (!chat) return res.status(404).json({ message: "Message not found" });

        msg.feedback = feedback;
        await msg.save();
        return res.status(200).json({ message: "Feedback saved", feedback: msg.feedback });
    } catch (error) {
        console.error("Set feedback failed:", error.message);
        return res.status(500).json({ message: "Unable to save feedback" });
    }
}
