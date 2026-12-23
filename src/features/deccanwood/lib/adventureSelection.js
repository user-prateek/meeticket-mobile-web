const SELECTION_KEY = 'mt_forest_adventure_selection'

/**
 * Persist destination + date selection for the next booking screen.
 * Uses sessionStorage so a refreshable next route can restore context.
 */
export function saveAdventureSelection(selection) {
  if (typeof sessionStorage === 'undefined' || !selection) return
  try {
    sessionStorage.setItem(SELECTION_KEY, JSON.stringify(selection))
  } catch {
    /* ignore quota / private mode */
  }
}

export function loadAdventureSelection() {
  if (typeof sessionStorage === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(SELECTION_KEY)
    if (!raw) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export function clearAdventureSelection() {
  if (typeof sessionStorage === 'undefined') return
  sessionStorage.removeItem(SELECTION_KEY)
}
