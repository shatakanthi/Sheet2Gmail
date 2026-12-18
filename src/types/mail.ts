export type MailStatus = 'pending' | 'drafted' | 'sent'

export interface ColumnMapping {
  emailCol: string
  subjectCol: string
  bodyCol: string
  ccCol: string
  bccCol: string
}

export interface ParsedSheet {
  sheetName: string
  headers: string[]
  rows: Record<string, string>[]
}

export interface WorkbookData {
  fileName: string
  sheetNames: string[]
  sheets: Record<string, ParsedSheet>
  loadedAt: number
}

export interface MailRow {
  id: string
  rowIndex: number
  to: string
  cc: string
  bcc: string
  subject: string
  body: string
  status: MailStatus
  selected: boolean
  rawRow: Record<string, string>
}

export type CombinedPlacement = 'bcc' | 'to' | 'cc'

export type UrlSafety = 'safe' | 'long' | 'too-long'

export interface GmailUrlAnalysis {
  url: string
  fallbackCopyUrl: string
  length: number
  safety: UrlSafety
  validRecipients: string[]
  invalidRecipients: string[]
  hasRecipients: boolean
}
