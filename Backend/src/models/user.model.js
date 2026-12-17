import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },

    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      minlength: 3,
      maxlength: 30,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      required: true,
      minlength: 6,
      select: false,
    },

    avatar: {
      type: String,
      default: "",
    },

    role: {
      type: String,
      enum: ["user", "admin"],
      default: "user",
    },

    isVerified: {
      type: Boolean,
      default: false,
    },

    provider: {
      type: String,
      enum: ["local", "google", "github"],
      default: "local",
    },

    lastActiveAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// Passwords are stored as bcrypt hashes, never as typed.
export const isHashed = (value) => /^\$2[aby]\$\d{2}\$/.test(String(value || ""));

userSchema.pre("save", async function () {
  if (!this.isModified("password") || isHashed(this.password)) return;
  this.password = await bcrypt.hash(this.password, 12);
});

userSchema.methods.checkPassword = async function (candidate) {
  if (isHashed(this.password)) return bcrypt.compare(String(candidate || ""), this.password);
  // legacy account saved before hashing: compare once, then upgrade it to a hash
  if (this.password !== candidate) return false;
  this.password = candidate;
  this.markModified("password");
  await this.save();
  return true;
};

const User =
  mongoose.models.User || mongoose.model("User", userSchema);

export default User;