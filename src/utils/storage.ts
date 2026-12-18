import type {
  ColumnMapping,
  CombinedPlacement,
  MailRow,
  WorkbookData,
} from '../types/mail'

const STORAGE_KEY = 'sheet2gmail.workspace.v1'

export interface PersistedWorkspace {
  workbook: WorkbookData | null
  activeSheet: string
  mapping: ColumnMapping
  rows: MailRow[]
  accountHint: string
  combinedPlacement: CombinedPlacement
  combinedSubject: string
  combinedBody: string
}

export function loadWorkspace(): PersistedWorkspace | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PersistedWorkspace
    if (!parsed || !Array.isArray(parsed.rows)) return null
    return parsed
  } catch {
    return null
  }
}

export function saveWorkspace(data: PersistedWorkspace): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch {
    // Ignore storage quota or private browsing errors cleanly
  }
}

export function clearWorkspaceStorage(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Ignore cleanly
  }
}
