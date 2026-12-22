# Lumine AI

An AI search assistant that looks things up on the live web, answers in plain language and shows its sources.

**[Try it live](https://lumine-ai-mu.vercel.app)** (the server runs on a free plan, so the first visit can take up to a minute to wake up)

![Lumine's home screen in dark mode, with the solar system behind the question box](docs/home-dark.webp)

## Features

- **Live answers with sources.** The assistant decides when a question needs a web search, then lists the pages its search returned.
- **A choice of models.** Gemini 3.5 Flash-Lite by default, plus Llama 3.3 70B, GPT-OSS 120B and GPT-OSS 20B.
- **Files.** Attach up to five images, PDFs, Word documents or text files to a question. Images and PDFs need the Gemini model.
- **Voice.** Dictate a question, or have an answer read aloud.
- **Discover and Finance.** News by topic, and market data with a watchlist and an AI summary of the day.
- **Images.** Generate images from a prompt and find them again in your library.
- **Accounts.** Email or Google sign-in, password reset, and the option to export or delete all your data.

### A sky that keeps time

The background is calculated, not a loop. In dark mode the planets sit where they really are today, using NASA JPL's orbital data, and you can drag to change the date. In light mode the sky follows sunrise and sunset in your time zone.

![Lumine's home screen in light mode, with a dithered evening sky](docs/home-light.webp)

## Built with

- **Frontend:** React, Redux Toolkit, React Router, Tailwind CSS, Framer Motion, Vite
- **Backend:** Node.js, Express, MongoDB with Mongoose, Socket.IO
- **AI and data:** LangChain, Gemini, Groq, Tavily search

## How it works

1. The question goes to a LangChain agent that has a web search tool.
2. If the answer depends on current information, the agent searches with Tavily. Socket.IO tells the page when it is searching and when it is writing.
3. The answer and its sources are saved with the chat, so follow-up questions keep their context.

Sessions use an HTTP-only cookie, and sign-in, chat and image requests are all rate limited.

## Run it locally

You need Node.js 22.12 or newer, a MongoDB database, and API keys from [Google AI Studio](https://aistudio.google.com/apikey) and [Tavily](https://app.tavily.com).

```bash
git clone https://github.com/MVP-Celestial/LumineAi.git
cd LumineAi
npm install --prefix Backend
npm install --prefix Frontend
```

Create `Backend/.env`:

```ini
PORT=3000
CLIENT_URL=http://localhost:5173
MONGODB_URI=your-mongodb-connection-string
JWT_SECRET=a-long-random-string
GEMINI_API_KEY=your-key
TAVILY_API_KEY=your-key

# Optional: adds the Llama and GPT-OSS models
GROQ_API_KEY=your-key
```

To sign in, you also need either Gmail sending (new accounts must confirm their email) or Google sign-in. [`Backend/.env.example`](Backend/.env.example) explains the settings for both.

Then start each half in its own terminal:

```bash
npm run dev --prefix Backend
```

```bash
npm run dev --prefix Frontend
```

Open http://localhost:5173.

## Project structure

```text
Backend/
  src/services/     AI agent, web search, news, markets, files, email
  src/controller/   Request handling for each feature
  src/models/       MongoDB schemas
Frontend/
  src/features/     auth, chat, explore, finance
```

Market data comes from Yahoo Finance's public endpoints, which are unofficial and meant here for learning only.

Made by [Dhairya Patel](https://github.com/MVP-Celestial).
