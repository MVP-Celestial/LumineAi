/** Fades out the loading screen that index.html puts up. Safe to call more than once. */
export function endBoot() {
  const el = document.getElementById('boot')
  if (!el || el.dataset.ending) return
  el.dataset.ending = 'true'
  // two frames on, the page underneath has been drawn and the fade won't stutter
  requestAnimationFrame(() => requestAnimationFrame(() => {
    el.classList.add('done')
    setTimeout(() => el.remove(), 600)
  }))
}
