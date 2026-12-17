import { Router } from "express";
import { register, login, getMe, logout } from "../controller/auth.controller.js";
import {verifyEmail} from "../controller/auth.controller.js";
import {registerValidation, loginValidation, emailValidation, resetValidation} from "../validators/auth.validator.js";
import {authUser} from "../middleware/auth.middleware.js"
import { accountMailLimiter } from "../middleware/rateLimit.middleware.js"
import { googleStart, googleCallback } from "../controller/google.controller.js"
import { forgotPassword, resendVerification, resetPassword } from "../controller/recovery.controller.js"
import { updateMe, changePassword, exportMe, deleteMe } from "../controller/account.controller.js"

const authRouter = Router();

authRouter.post("/register", registerValidation, register);

authRouter.post("/login", loginValidation, login);

authRouter.get("/get-me", authUser, getMe);

authRouter.get("/verify-email", verifyEmail);

// Can't get in: no verification email, or a forgotten password
authRouter.post("/resend-verification", emailValidation, accountMailLimiter, resendVerification);
authRouter.post("/forgot-password", emailValidation, accountMailLimiter, forgotPassword);
authRouter.post("/reset-password", resetValidation, resetPassword);

// Settings: account and data
authRouter.patch("/me", authUser, updateMe);
authRouter.delete("/me", authUser, deleteMe);
authRouter.post("/change-password", authUser, changePassword);
authRouter.get("/export", authUser, exportMe);

authRouter.post("/logout", logout);

// Continue with Google (OAuth 2.0 code flow)
authRouter.get("/google", googleStart);
authRouter.get("/google/callback", googleCallback);

export default authRouter

