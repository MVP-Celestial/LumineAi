import mongoose from "mongoose";

// An image the user generated on the Images page.
const imageSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    prompt: { type: String, required: true, trim: true, maxlength: 1000 },
    url: { type: String, required: true },
    width: { type: Number, default: 1024 },
    height: { type: Number, default: 1024 },
    seed: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const Image = mongoose.models.Image || mongoose.model("Image", imageSchema);
export default Image;
