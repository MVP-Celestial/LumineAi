// Files picked, pasted or dropped into the question box, made ready to send.
// The server checks them again (Backend/src/services/attachment.service.js).

export const MAX_FILES = 5
const MAX_TOTAL_BYTES = 12 * 1024 * 1024
export const ACCEPT = 'image/*,.pdf,.docx,.txt,.md,.csv,.json,.log,.xml,.yml,.yaml,.html,.css,.js,.jsx,.ts,.tsx,.py,.java,.c,.cpp,.cs,.go,.rs,.rb,.php,.sql,.sh'

const MAX_SIDE = 2048 // more detail than this doesn't help the model read a picture

const toBase64 = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1))
  reader.onerror = () => reject(reader.error)
  reader.readAsDataURL(blob)
})

// Phone photos are many megabytes, and some formats the model doesn't know.
async function preparePicture(file) {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const known = ['image/png', 'image/jpeg', 'image/webp'].includes(file.type)
  if (known && scale === 1 && file.size < 1.5e6) { bitmap.close(); return file }

  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff' // JPEG has no transparency
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('empty'))), 'image/jpeg', 0.88))
}

async function prepare(file) {
  const id = `file-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const base = { id, name: file.name || 'Pasted picture' }
  if (file.type.startsWith('image/') && file.type !== 'image/svg+xml') {
    const blob = await preparePicture(file)
    return { ...base, kind: 'image', size: blob.size, data: await toBase64(blob), preview: URL.createObjectURL(blob) }
  }
  const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
  return { ...base, kind: pdf ? 'pdf' : 'text', size: file.size, data: await toBase64(file) }
}

const UNREADABLE = /\.(doc|xlsx?|pptx?|zip|rar|7z|exe|mp3|wav|m4a|mp4|mov|avi|mkv)$/i

/** Adds files to the ones already attached. Returns { files, problem }. */
export async function addFiles(current, picked) {
  const files = [...current]
  let problem = null
  for (const file of picked) {
    const size = files.reduce((sum, f) => sum + f.size, 0)
    const tooBig = `“${file.name}” is too big. The limit is 12 MB in total.`
    if (files.length >= MAX_FILES) { problem = `You can attach up to ${MAX_FILES} files.`; break }
    if (UNREADABLE.test(file.name)) {
      problem = `Lumine can’t read “${file.name}”. Use images, PDF, Word (.docx) or text files.`
      continue
    }
    if (!file.size) { problem = `“${file.name}” is empty.`; continue }
    // pictures are measured after they have been made smaller
    if (!file.type.startsWith('image/') && size + file.size > MAX_TOTAL_BYTES) { problem = tooBig; continue }
    try {
      const ready = await prepare(file)
      if (size + ready.size > MAX_TOTAL_BYTES) problem = tooBig
      else files.push(ready)
    } catch {
      problem = `“${file.name}” couldn’t be opened. It may be damaged.`
    }
  }
  return { files, problem }
}

/** What the server needs of a file. */
export const toUpload = (files = []) => files.filter((f) => f.data).map(({ name, data }) => ({ name, data }))

// An incognito chat lives only in this tab, so earlier files are sent again with
// each question: the newest ones first, for as long as they fit in one request.
export function incognitoHistory(messages, filesNow) {
  let room = MAX_TOTAL_BYTES - filesNow.reduce((sum, f) => sum + f.size, 0)
  return messages.slice(-20).reverse().map((m) => {
    const size = (m.files || []).reduce((sum, f) => sum + f.size, 0)
    const fits = size > 0 && size <= room
    if (fits) room -= size
    return { sender: m.sender, content: m.content.slice(0, 6000), ...(fits && { attachments: toUpload(m.files) }) }
  }).reverse()
}
