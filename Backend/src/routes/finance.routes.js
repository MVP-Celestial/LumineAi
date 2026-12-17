import { Router } from "express";
import { authUser } from "../middleware/auth.middleware.js";
import { getOverview, getQuotes, searchSymbols, getSummary } from "../services/market.service.js";

const financeRouter = Router();

const handle = (fn) => async (req, res) => {
    try {
        res.json(await fn(req));
    } catch (error) {
        console.error(`Finance ${req.path} failed:`, error.message);
        res.status(error.status || 502).json({ message: error.status ? error.message : "Market data is unavailable right now" });
    }
};

// ?region=IN|US|CRYPTO → headline assets with intraday points, open/closed, sentiment
financeRouter.get("/overview", authUser, handle((req) => getOverview(String(req.query.region || "IN"))));

// ?symbols=RELIANCE.NS,INFY.NS → quotes (watchlist)
financeRouter.get("/quotes", authUser, handle(async (req) => {
    const symbols = String(req.query.symbols || "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 25);
    return { quotes: await getQuotes(symbols) };
}));

// ?q=tata → matching tickers
financeRouter.get("/search", authUser, handle(async (req) => {
    const q = String(req.query.q || "").trim();
    return { results: q ? await searchSymbols(q.slice(0, 50)) : [] };
}));

// ?region=IN → AI market summary built from live finance news
financeRouter.get("/summary", authUser, handle((req) => getSummary(String(req.query.region || "IN"))));

export default financeRouter;
