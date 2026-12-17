const mac = /Mac|iPhone|iPad/.test(navigator.platform)
export const MOD = mac ? '⌘' : 'Ctrl'

// The shortcuts handled in Dashboard.jsx and the composer. Keep the two in step.
export const SHORTCUTS = [
  { keys: ['/'], label: 'Jump to the question box' },
  { keys: ['Enter'], label: 'Send your question' },
  { keys: ['Shift', 'Enter'], label: 'New line' },
  { keys: [MOD, 'U'], label: 'Attach files' },
  { keys: [MOD, 'Shift', 'O'], label: 'New chat' },
  { keys: [MOD, ';'], label: 'Turn incognito on or off' },
  { keys: [MOD, 'Shift', ','], label: 'Open settings' },
  { keys: [MOD, '/'], label: 'Show these shortcuts' },
  { keys: ['Esc'], label: 'Close a menu or window' },
]
