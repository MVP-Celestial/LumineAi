/*
 * Where the frontend finds the backend.
 *
 * Production (Vercel): VITE_API_URL=/api  -> requests go to this same site and
 *   vercel.json forwards them to Render, so the login cookie is first-party.
 *   VITE_SOCKET_URL=https://<your-service>.onrender.com  (sockets connect directly;
 *   they don't use the cookie).
 * Development: falls back to the local backend on :3000.
 */
export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3000/api').replace(/\/$/, '')

// Optional: the address shown on the public privacy page, VITE_CONTACT_EMAIL.
export const CONTACT_EMAIL = import.meta.env.VITE_CONTACT_EMAIL || ''

export const SOCKET_URL = (import.meta.env.VITE_SOCKET_URL || 'http://localhost:3000').replace(/\/$/, '')
