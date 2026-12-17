import { inflateRawSync } from "node:zlib";

// Turns uploaded files into something a model can read. Images and PDFs are passed
// on as they are; Word and text files become plain text, which every model can read.

export const MAX_FILES = 5;
export const MAX_TOTAL_BYTES = 12 * 1024 * 1024; // Gemini takes 20 MB per request, counted as base64
export const UPLOAD_LIMIT = "18mb"; // the same, as the JSON body that carries it
const MAX_TEXT_CHARS = 200_000; // per file, about 50,000 tokens

export class FileError extends Error {}

// What a file is comes from its contents, never from the name or type the browser sent.
function sniffMedia(b) {
  const ascii = (from, to) => b.toString("latin1", from, to);
  if (b.length < 12) return null;
  if (b[0] === 0x89 && ascii(1, 4) === "PNG") return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (ascii(0, 1024).includes("%PDF-")) return "application/pdf";
  return null;
}

// One file out of a zip archive, or null. Enough of the format for .docx.
function readZipEntry(zip, wanted) {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0) return null;
  let at = zip.readUInt32LE(end + 16);
  for (let n = zip.readUInt16LE(end + 10); n > 0 && zip.readUInt32LE(at) === 0x02014b50; n--) {
    const nameLength = zip.readUInt16LE(at + 28);
    if (zip.toString("utf8", at + 46, at + 46 + nameLength) === wanted) {
      const method = zip.readUInt16LE(at + 10);
      const local = zip.readUInt32LE(at + 42);
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const raw = zip.subarray(start, start + zip.readUInt32LE(at + 20));
      // the cap stops a tiny file that unpacks to gigabytes
      return method === 0 ? raw : inflateRawSync(raw, { maxOutputLength: 40 * 1024 * 1024 });
    }
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return null;
}

function docxText(zip) {
  const xml = readZipEntry(zip, "word/document.xml")?.toString("utf8");
  if (!xml) return null;
  const entities = { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" };
  return xml
    .replace(/<w:tab\/>|<\/w:tc>/g, "\t")
    .replace(/<w:br[^>]*>|<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(lt|gt|quot|apos|amp);/g, (_, name) => entities[name])
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function plainText(bytes) {
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder("windows-1252").decode(bytes); // older Windows files
  }
  // control characters mean it is some other kind of file
  // eslint-disable-next-line no-control-regex
  return /[\x00-\x08\x0e-\x1a\x7f]/.test(text) ? null : text;
}

function readFile(file) {
  // the name ends up in the prompt and on the page: one short line, no markup
  // eslint-disable-next-line no-control-regex
  const name = String(file?.name || "file").replace(/[\x00-\x1f<>"]/g, "").trim().slice(0, 120) || "file";
  const bytes = Buffer.from(typeof file?.data === "string" ? file.data : "", "base64");
  if (!bytes.length) throw new FileError(`“${name}” is empty.`);

  const mimeType = sniffMedia(bytes);
  if (mimeType) return { name, kind: mimeType === "application/pdf" ? "pdf" : "image", mimeType, size: bytes.length, data: bytes };

  let text = null;
  if (bytes.toString("latin1", 0, 2) === "PK") {
    try { text = docxText(bytes); } catch { /* damaged, or not a document */ }
  } else {
    text = plainText(bytes);
  }
  if (text === null) throw new FileError(`“${name}” can’t be read. Use images, PDF, Word (.docx) or text files.`);
  if (!text.trim()) throw new FileError(`“${name}” has no text in it.`);
  if (text.length > MAX_TEXT_CHARS) text = `${text.slice(0, MAX_TEXT_CHARS)}\n[The file is longer; the rest was cut off here.]`;
  return { name, kind: "text", mimeType: "text/plain", size: bytes.length, text };
}

/** [{ name, data: base64 }] from the browser -> files for the model. Throws FileError. */
export function readFiles(list) {
  if (list === undefined || list === null) return [];
  if (!Array.isArray(list)) throw new FileError("Files are missing or damaged.");
  if (list.length > MAX_FILES) throw new FileError(`Attach up to ${MAX_FILES} files at a time.`);
  const files = list.map(readFile);
  if (files.reduce((sum, f) => sum + f.size, 0) > MAX_TOTAL_BYTES) throw new FileError("Those files are too big together. The limit is 12 MB.");
  return files;
}

/**
 * A question and its files as the content of one model message. `budget.chars` is how
 * much file text the whole request may still hold; what is used here is taken off.
 */
export function withFiles(question, files, { vision, budget }) {
  if (!files?.length) return question;
  const media = [];
  const parts = [];
  for (const f of files) {
    if (f.kind === "text") {
      const text = f.text.length > budget.chars ? `${f.text.slice(0, budget.chars)}\n[The rest of the file was cut off here.]` : f.text;
      budget.chars = Math.max(0, budget.chars - f.text.length);
      parts.push(`<file name="${f.name}">\n${text}\n</file>`);
    } else if (vision) {
      media.push({ type: "media", mimeType: f.mimeType, data: f.data.toString("base64") });
      parts.push(`Attached ${f.kind}: ${f.name}`);
    } else {
      parts.push(`[The user attached the ${f.kind} "${f.name}", which you can't see.]`);
    }
  }
  parts.push(question || "I attached this without a question. Say briefly what it is and what stands out.");
  const text = parts.join("\n\n");
  return media.length ? [...media, { type: "text", text }] : text;
}
