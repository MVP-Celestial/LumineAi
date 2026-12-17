import rateLimit from "express-rate-limit";

const limiter = (windowMs, limit, message, options) =>
    rateLimit({
        windowMs,
        limit,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        message: { success: false, message },
        ...options,
    });

// everything under /api: a generous ceiling against floods
export const apiLimiter = limiter(15 * 60 * 1000, 600, "Too many requests. Please slow down and try again shortly.");

// login / register / google: stops password guessing and sign-up spam
export const authLimiter = limiter(15 * 60 * 1000, 20, "Too many sign-in attempts. Please wait a few minutes and try again.");

// emails anyone can ask us to send: counted per address, so nobody's inbox gets flooded
export const accountMailLimiter = limiter(15 * 60 * 1000, 4, "We've sent several emails to this address already. Please wait a few minutes.", {
    keyGenerator: (req) => `${req.path}:${req.body.email}`,
});

// AI answers (each one spends Gemini/Groq/Tavily quota)
export const chatLimiter = limiter(60 * 1000, 15, "You're sending messages very quickly. Please wait a moment.");

// image generation
export const imageLimiter = limiter(60 * 1000, 8, "Too many images at once. Please wait a moment.");
