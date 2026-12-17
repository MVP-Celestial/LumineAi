import express from "express";
import cookieParser from "cookie-parser";
import dotenv from "dotenv";
import helmet from "helmet";
import { CLIENT_URLS, isProd } from "./config/env.js";
import { apiLimiter, authLimiter, chatLimiter, imageLimiter } from "./middleware/rateLimit.middleware.js";
import authRouter from "./routes/auth.routes.js";
import morgan from "morgan";
import cors from "cors";
import chatRouter from "./routes/chat.routes.js";
import exploreRouter from "./routes/explore.routes.js";
import financeRouter from "./routes/finance.routes.js";

dotenv.config();

const app = express();

// Render (and Vercel's proxy) sit in front of us: trust one hop so req.ip and
// secure cookies use the real client/protocol
app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(helmet());

// Questions can carry files, so their body is read by the chat route, after the sign-in check.
const smallJson = express.json({ limit: "400kb" });
app.use((req, res, next) => (req.path === "/api/chat/message" ? next() : smallJson(req, res, next)));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(morgan(isProd ? "combined" : "dev"));
app.use(cors({
  origin: CLIENT_URLS, // CLIENT_URL env (comma-separated)
  credentials: true, // Allow cookies to be sent
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"], // Allowed HTTP methods
})
);

// rate limits (before the routers)
app.use("/api", apiLimiter);
app.use(["/api/auth/login", "/api/auth/register", "/api/auth/google", "/api/auth/change-password", "/api/auth/forgot-password", "/api/auth/resend-verification", "/api/auth/reset-password"], authLimiter);
app.delete("/api/auth/me", authLimiter); // also checks a password
app.use("/api/chat/message", chatLimiter);
app.post("/api/images", imageLimiter);
app.post("/api/reports", imageLimiter);

app.use("/api/chat", chatRouter);
app.use("/api/auth", authRouter);
app.use("/api/finance", financeRouter);
app.use("/api", exploreRouter); // news, images, library

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Perplexity backend server is running",
  });
});

// a body that is too large or not valid JSON: answer in the shape the app understands
app.use((err, req, res, next) => {
  if (!err.type?.startsWith("entity.")) return next(err);
  const message = err.type === "entity.too.large" ? "That's too big to send. The limit is 12 MB of files." : "The request couldn't be read.";
  res.status(err.status || 400).json({ success: false, message });
});

export default app;