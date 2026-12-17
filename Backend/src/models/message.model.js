import mongoose from "mongoose";

const citationSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    url: {
      type: String,
      default: "",
    },
    snippet: {
      type: String,
      default: "",
    },
  },
  {
    _id: false,
  }
);

// name and size only; the file itself is an Attachment with the same _id
const attachmentInfoSchema = new mongoose.Schema({
  name: { type: String, required: true },
  kind: { type: String, enum: ["image", "pdf", "text"], required: true },
  size: { type: Number, default: 0 },
});

const messageSchema = new mongoose.Schema(
  {
    chat: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Chat",
      required: true,
      index: true,
    },
    sender: {
      type: String,
      enum: ["user", "assistant"],
      required: true,
      index: true,
    },
    content: {
      type: String,
      // a question can be nothing but a file
      required() { return !this.attachments?.length; },
      default: "",
      trim: true,
    },
    attachments: [attachmentInfoSchema],
    replyTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
      default: null,
    },
    citations: [citationSchema],
    feedback: {
      type: String,
      enum: ["up", "down", null],
      default: null,
    },
    model: {
      type: String,
      default: "gemini-3.5-flash-lite",
    },
    tokensUsed: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ["pending", "sent", "failed"],
      default: "sent",
    },
  },
  {
    timestamps: true,
  }
);

messageSchema.index({ chat: 1, createdAt: -1 });
messageSchema.index({ content: "text" });

const Message = mongoose.models.Message || mongoose.model("Message", messageSchema);

export default Message;
