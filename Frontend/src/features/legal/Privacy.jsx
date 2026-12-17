import React, { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Brand } from '../shared/Brand'
import { useDark } from '../shared/preferences'
import { CONTACT_EMAIL } from '../../app/config'

/*
 * The public privacy page (/privacy). Google asks for it on the sign-in consent screen.
 * It describes what the code does today: when that changes (a new service, a new kind of
 * saved data), change the text and the date with it.
 */
const UPDATED = 'December 17, 2026'

const SERVICES = [
  ['Google Gemini', 'Your question, the recent messages in that chat and any files you attach, to write the answer.'],
  ['Groq', 'The same, when you pick one of the models it runs (Llama or GPT-OSS).'],
  ['Tavily', 'The search words, when an answer needs the web. The AI model writes them from your question.'],
  ['Pollinations', 'Your description, when you make an image. Your browser loads the picture straight from them.'],
  ['Yahoo Finance', 'The stock names and symbols you look up. They are sent by our server, without your name or address.'],
  ['Google sign-in and Gmail', 'Signing you in if you choose Google, and delivering our emails to you.'],
  ['Google Fonts', 'Your browser loads our typefaces from Google, which shows Google your IP address.'],
  ['MongoDB Atlas, Render and Vercel', 'They store the database and run the site, so your data passes through them.'],
]

const muted = 'text-[#5B554F] dark:text-[#A9AFB5]'
const linkCls = 'rounded-sm underline decoration-current/40 underline-offset-4 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8E7BBE]'

const Section = ({ title, children }) => (
  <section className="mt-11">
    <h2 className="text-[20px] font-semibold leading-snug tracking-[-0.015em]">{title}</h2>
    <div className={`mt-3 space-y-3 ${muted}`}>{children}</div>
  </section>
)
const List = ({ children }) => <ul className="list-disc space-y-2 pl-5 marker:text-[#B5AEA3] dark:marker:text-[#5F6368]">{children}</ul>

export default function Privacy() {
  const dark = useDark()
  useEffect(() => {
    const before = document.title
    document.title = 'Privacy · Lumine'
    return () => { document.title = before }
  }, [])

  return (
    <div className={dark ? 'dark' : ''}>
      <div className={`min-h-dvh bg-[#FAF8F4] text-[#1B1B1B] antialiased dark:bg-[#131314] dark:text-[#E8E6E3] font-['Inter'] ${dark ? '[color-scheme:dark]' : ''}`}>
        <div className="mx-auto max-w-[680px] px-6 pb-24 pt-8 text-[16px] leading-[1.65]">
          <Link to="/" aria-label="Lumine home" className="inline-flex rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#8E7BBE]">
            <Brand size={17} />
          </Link>

          <main>
            <h1 className="mt-16 text-[34px] font-semibold leading-[1.15] tracking-[-0.025em] sm:text-[40px]">Privacy at Lumine</h1>
            <p className={`mt-4 ${muted}`}>
              Lumine answers questions with AI. To do that it saves your chats to your account and sends your
              questions to the services listed below. We don’t sell your data, show ads or use tracking tools.
            </p>
            <p className={`mt-2 text-[14px] ${muted}`}>Last updated {UPDATED}</p>

            <Section title="What we save">
              <List>
                <li><strong className="font-medium text-[#1B1B1B] dark:text-[#E8E6E3]">Your account:</strong> name, username, email address, when you joined, and a scrambled (hashed) form of your password that we can’t read.</li>
                <li><strong className="font-medium text-[#1B1B1B] dark:text-[#E8E6E3]">Your chats:</strong> questions, answers, their sources, files you attach, and any thumbs up or down.</li>
                <li><strong className="font-medium text-[#1B1B1B] dark:text-[#E8E6E3]">Your images:</strong> the description you typed and the address of the picture.</li>
                <li><strong className="font-medium text-[#1B1B1B] dark:text-[#E8E6E3]">Problem reports:</strong> your message, the page you were on and your browser version.</li>
                <li><strong className="font-medium text-[#1B1B1B] dark:text-[#E8E6E3]">Server logs:</strong> IP address, browser and the pages requested, kept for a limited time to run the site and stop abuse.</li>
              </List>
              <p>Incognito chats aren’t saved to your account. The questions still go to the AI model, and to web search when it’s used.</p>
            </Section>

            <Section title="If you sign in with Google">
              <p>
                Google gives us your name, email address and profile picture. We use them only to create your account
                and sign you in. We can’t see your Gmail, contacts, files or Google password, and we don’t pass this
                information to the AI models.
              </p>
            </Section>

            <Section title="Who else receives data">
              <p>Each service gets only what it needs for its part, and handles it under its own privacy policy.</p>
              <dl className="divide-y divide-[#E4DED2] border-y border-[#E4DED2] dark:divide-[#2E3033] dark:border-[#2E3033]">
                {SERVICES.map(([name, what]) => (
                  <div key={name} className="gap-6 py-3.5 sm:grid sm:grid-cols-[190px_1fr]">
                    <dt className="font-medium text-[#1B1B1B] dark:text-[#E8E6E3]">{name}</dt>
                    <dd className="mt-0.5 sm:mt-0">{what}</dd>
                  </div>
                ))}
              </dl>
              <p>
                AI providers may keep what they receive for a while and, depending on their terms, use it to improve
                their products. Please don’t put passwords, health details or other sensitive information in a question or file.
              </p>
              <p>Dictation uses your browser’s own speech recognition. Some browsers send the audio to their maker, such as Google or Apple. Lumine only receives the text.</p>
            </Section>

            <Section title="Cookies and browser storage">
              <p>
                One cookie keeps you signed in for up to 7 days. A second one lasts 10 minutes at most while you sign in with Google.
                Your theme, language, chosen model, watchlist and similar settings stay in your browser.
              </p>
            </Section>

            <Section title="Your choices">
              <p>We keep your data until you delete it. When you’re signed in, open Settings to:</p>
              <List>
                <li>download your profile, chats and image descriptions as a file;</li>
                <li>change your name or username;</li>
                <li>delete all your chats, or your whole account with its chats, files, images and reports.</li>
              </List>
              <p>
                Deleting removes the data from our database and can’t be undone. Copies that the services above
                already received, including generated pictures, follow their own rules.
              </p>
            </Section>

            <Section title="Changes and questions">
              <p>If this page changes, we’ll update the date at the top.</p>
              <p>
                {CONTACT_EMAIL
                  ? <>Questions about your data? Write to <a href={`mailto:${CONTACT_EMAIL}`} className={`${linkCls} break-all text-[#1B1B1B] dark:text-[#E8E6E3]`}>{CONTACT_EMAIL}</a>.</>
                  : 'Questions about your data? Sign in and choose Help, then Report a problem.'}
              </p>
            </Section>
          </main>
        </div>
      </div>
    </div>
  )
}
