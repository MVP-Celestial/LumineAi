import mongoose from "mongoose";

// A file someone attached to a question. Kept apart from the message so that
// loading a chat doesn't load its files; the message holds the name and this id.
const attachmentSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    chat: { type: mongoose.Schema.Types.ObjectId, ref: "Chat", required: true, index: true },
    name: { type: String, required: true },
    kind: { type: String, enum: ["image", "pdf", "text"], required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, default: 0 },
    data: Buffer, // images and PDFs
    text: String, // everything else: what the file says
  },
  { timestamps: true }
);

const Attachment = mongoose.models.Attachment || mongoose.model("Attachment", attachmentSchema);

export default Attachment;
