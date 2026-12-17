import mongoose from "mongoose";

// A problem someone reported from Help > Report a problem.
const reportSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    message: { type: String, required: true, trim: true, maxlength: 4000 },
    page: { type: String, default: "", maxlength: 300 },
    userAgent: { type: String, default: "", maxlength: 400 },
    status: { type: String, enum: ["open", "closed"], default: "open" },
  },
  { timestamps: true }
);

const Report = mongoose.models.Report || mongoose.model("Report", reportSchema);
export default Report;
