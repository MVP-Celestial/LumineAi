import nodemailer from "nodemailer"

/*
 * Email, sent from the Gmail address in GOOGLE_USER. Two ways, tried in this order:
 *
 * 1) Gmail's web API: GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_REFRESH_TOKEN
 *    Plain HTTPS, so it works everywhere, Render's free plan included. Needs the Gmail
 *    API enabled in the Google Cloud project, and the OAuth consent screen set to
 *    "In production": while it is in "Testing", Google expires the token after 7 days.
 *
 * 2) SMTP with a Google "App password": GMAIL_APP_PASSWORD
 *    Never expires, but Render's free plan blocks SMTP, so there it can't work.
 */
const { GOOGLE_USER, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN } = process.env
const appPassword = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "")
const TIMEOUT = 15_000

const NEW_TOKEN = "Set the OAuth consent screen to \"In production\", then put a new GOOGLE_REFRESH_TOKEN in the environment."

// ---- Gmail's web API
let access = null // { token, until }

async function accessToken() {
    if (access && Date.now() < access.until) return access.token
    const res = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        body: new URLSearchParams({
            client_id: GOOGLE_CLIENT_ID,
            client_secret: GOOGLE_CLIENT_SECRET,
            refresh_token: GOOGLE_REFRESH_TOKEN,
            grant_type: "refresh_token",
        }),
        signal: AbortSignal.timeout(TIMEOUT),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
        throw new Error(data.error === "invalid_grant"
            ? `the Google refresh token expired or was revoked. ${NEW_TOKEN}`
            : `Google refused the login: ${data.error_description || data.error || res.status}`)
    }
    if (data.scope && !/mail\.google\.com|gmail\.(send|compose|modify)/.test(data.scope)) {
        throw new Error("the Google refresh token isn't allowed to send email. Create it with the scope https://mail.google.com/")
    }
    access = { token: data.access_token, until: Date.now() + (data.expires_in - 120) * 1000 }
    return access.token
}

// builds the message (headers, text and HTML parts) without sending it
const composer = nodemailer.createTransport({ streamTransport: true, buffer: true })

const api = {
    name: "Gmail API",
    check: accessToken,
    async send(mail) {
        const { message } = await composer.sendMail(mail)
        const token = await accessToken()
        const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
            method: "POST",
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
            body: JSON.stringify({ raw: message.toString("base64url") }),
            signal: AbortSignal.timeout(TIMEOUT),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
            if (res.status === 401) access = null
            throw new Error(data.error?.message || `Gmail answered ${res.status}`)
        }
        return { messageId: data.id }
    },
}

// ---- SMTP
const transporter = appPassword && nodemailer.createTransport({
    service: "gmail",
    auth: { user: GOOGLE_USER, pass: appPassword },
    connectionTimeout: TIMEOUT,
    greetingTimeout: TIMEOUT,
    socketTimeout: TIMEOUT,
})
const smtp = {
    name: "SMTP with app password",
    check: () => transporter.verify(),
    send: (mail) => transporter.sendMail(mail),
}

const ways = [GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET && GOOGLE_REFRESH_TOKEN && api, appPassword && smtp].filter(Boolean)

// say at startup whether email works, not when the first person signs up
async function checkMail() {
    if (!GOOGLE_USER || !ways.length) return console.log("email is not set up: see the Gmail section of .env.example")
    for (const way of ways) {
        try {
            await way.check()
            console.log(`email is ready (${way.name})`)
            return
        } catch (error) {
            console.log(`email check failed (${way.name}): ${error.message}`)
        }
    }
}
checkMail()

export async function sendEmail({to, subject, html, text}) {
    const mail = { from: { name: "Lumine", address: GOOGLE_USER }, to, subject, html, text }
    let failure = new Error("email is not set up")

    for (const way of ways) {
        try {
            const info = await way.send(mail)
            console.log(`Email sent (${way.name}):`, info.messageId)
            return info
        } catch (error) {
            console.error(`Email failed (${way.name}):`, error.message)
            failure = error
        }
    }
    throw failure
}
