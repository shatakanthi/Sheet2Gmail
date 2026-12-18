import * as XLSX from 'xlsx'
import type {
  ColumnMapping,
  MailRow,
  ParsedSheet,
  WorkbookData,
} from '../types/mail'
import { buildGmailComposeAnalysis, parseEmailList } from './gmailLink'

const EMAIL_ALIASES = [
  'gmail',
  'gmail id',
  'gmail address',
  'email',
  'e mail',
  'email address',
  'email id',
  'to',
  'recipient',
  'recipient email',
  'send to',
  'mail',
  'mail id',
]

const SUBJECT_ALIASES = [
  'subject',
  'mail subject',
  'email subject',
  'gmail subject',
  'title',
  'topic',
  'sub',
]

const BODY_ALIASES = [
  'context',
  'body',
  'message',
  'content',
  'email body',
  'mail body',
  'gmail body',
  'draft',
  'description',
  'details',
  'text',
  'note',
  'notes',
]

const CC_ALIASES = ['cc', 'carbon copy']
const BCC_ALIASES = ['bcc', 'blind carbon copy']

function normalizeHeader(value: string): string {
  return value.toLowerCase().trim().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ')
}

function makeUniqueHeaders(rawHeaders: unknown[]): string[] {
  const counts = new Map<string, number>()
  return rawHeaders.map((cell, idx) => {
    const base = String(cell ?? '').trim() || `Column ${idx + 1}`
    const prev = counts.get(base) ?? 0
    counts.set(base, prev + 1)
    return prev === 0 ? base : `${base} (${prev + 1})`
  })
}

function sheetToParsedSheet(
  sheetName: string,
  worksheet: XLSX.WorkSheet,
): ParsedSheet {
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    defval: '',
    raw: false,
  })

  const nonEmptyRows = matrix.filter((row) =>
    row.some((cell) => String(cell ?? '').trim() !== ''),
  )

  if (nonEmptyRows.length === 0) {
    return { sheetName, headers: [], rows: [] }
  }

  const maxCols = nonEmptyRows.reduce(
    (max, row) => Math.max(max, row.length),
    0,
  )
  const rawHeaderRow = Array.from({ length: maxCols }, (_, idx) => {
    return nonEmptyRows[0][idx] ?? ''
  })
  const headers = makeUniqueHeaders(rawHeaderRow)

  const rows: Record<string, string>[] = []
  for (let i = 1; i < nonEmptyRows.length; i++) {
    const rawRow = nonEmptyRows[i]
    const record: Record<string, string> = {}
    let hasValue = false

    for (let c = 0; c < headers.length; c++) {
      const value = String(rawRow[c] ?? '')
      if (value.trim() !== '') hasValue = true
      record[headers[c]] = value
    }

    if (hasValue) {
      rows.push(record)
    }
  }

  return { sheetName, headers, rows }
}

/**
 * Parses an uploaded Excel (.xlsx, .xls, .ods) or CSV file buffer into sheets.
 */
export function parseWorkbookBuffer(
  buffer: ArrayBuffer,
  fileName: string,
): WorkbookData {
  const workbook = XLSX.read(buffer, { type: 'array' })
  const sheets: Record<string, ParsedSheet> = {}

  for (const sheetName of workbook.SheetNames) {
    const worksheet = workbook.Sheets[sheetName]
    sheets[sheetName] = sheetToParsedSheet(sheetName, worksheet)
  }

  return {
    fileName,
    sheetNames: workbook.SheetNames,
    sheets,
    loadedAt: Date.now(),
  }
}

/**
 * Parses pasted TSV (directly from Excel/Google Sheets) or CSV text into a WorkbookData object.
 */
export function parsePastedSheetText(
  text: string,
  fileName = 'Pasted Sheet',
): WorkbookData {
  const workbook = XLSX.read(text, { type: 'string' })
  const firstSheetName = workbook.SheetNames[0] ?? 'Sheet1'
  const worksheet = workbook.Sheets[firstSheetName]
  const parsed = worksheet
    ? sheetToParsedSheet(firstSheetName, worksheet)
    : { sheetName: firstSheetName, headers: [], rows: [] }

  return {
    fileName,
    sheetNames: [firstSheetName],
    sheets: { [firstSheetName]: parsed },
    loadedAt: Date.now(),
  }
}

function findMatchingHeader(
  headers: string[],
  aliases: string[],
  excluded: Set<string>,
): string {
  const available = headers.filter((h) => !excluded.has(h))
  const normalizedMap = new Map(available.map((h) => [h, normalizeHeader(h)]))

  for (const alias of aliases) {
    for (const [header, norm] of normalizedMap.entries()) {
      if (norm === alias) return header
    }
  }

  for (const alias of aliases) {
    for (const [header, norm] of normalizedMap.entries()) {
      const words = norm.split(' ')
      if (words.includes(alias)) return header
    }
  }

  for (const alias of aliases) {
    if (alias.length < 4) continue
    for (const [header, norm] of normalizedMap.entries()) {
      if (norm.includes(alias)) return header
    }
  }

  return ''
}

function findEmailColumnByContent(
  headers: string[],
  rows: Record<string, string>[],
): string {
  let bestHeader = ''
  let bestHits = 0
  const sampleRows = rows.slice(0, 10)

  for (const header of headers) {
    let hits = 0
    for (const row of sampleRows) {
      if (parseEmailList(row[header] ?? '').valid.length > 0) {
        hits++
      }
    }
    if (hits > bestHits) {
      bestHits = hits
      bestHeader = header
    }
  }

  return bestHeader
}

/**
 * Auto-detects Gmail/To, Subject, Context/Body, CC, and BCC columns from sheet headers
 * and sample row values.
 */
export function detectColumnMapping(
  headers: string[],
  rows: Record<string, string>[],
): ColumnMapping {
  const used = new Set<string>()

  let emailCol = findMatchingHeader(headers, EMAIL_ALIASES, used)
  if (!emailCol && rows.length > 0) {
    emailCol = findEmailColumnByContent(headers, rows)
  }
  if (emailCol) used.add(emailCol)

  const subjectCol = findMatchingHeader(headers, SUBJECT_ALIASES, used)
  if (subjectCol) used.add(subjectCol)

  const bodyCol = findMatchingHeader(headers, BODY_ALIASES, used)
  if (bodyCol) used.add(bodyCol)

  const ccCol = findMatchingHeader(headers, CC_ALIASES, used)
  if (ccCol) used.add(ccCol)

  const bccCol = findMatchingHeader(headers, BCC_ALIASES, used)
  if (bccCol) used.add(bccCol)

  return { emailCol, subjectCol, bodyCol, ccCol, bccCol }
}

/**
 * Projects raw parsed sheet rows into MailRow records using the active ColumnMapping.
 */
export function applyColumnMapping(
  rows: Record<string, string>[],
  mapping: ColumnMapping,
): MailRow[] {
  return rows.map((rawRow, index) => ({
    id: `row-${index + 1}-${crypto.randomUUID?.() ?? `${Date.now()}-${index}`}`,
    rowIndex: index + 1,
    to: mapping.emailCol ? (rawRow[mapping.emailCol] ?? '') : '',
    cc: mapping.ccCol ? (rawRow[mapping.ccCol] ?? '') : '',
    bcc: mapping.bccCol ? (rawRow[mapping.bccCol] ?? '') : '',
    subject: mapping.subjectCol ? (rawRow[mapping.subjectCol] ?? '') : '',
    body: mapping.bodyCol ? (rawRow[mapping.bodyCol] ?? '') : '',
    status: 'pending',
    selected: true,
    rawRow,
  }))
}

export function createSampleWorkbookData(): WorkbookData {
  const headers = ['Gmail', 'Subject', 'Context', 'CC']
  const rows: Record<string, string>[] = [
    {
      Gmail: 'alex.rivera@gmail.com',
      Subject: 'Q4 Product Launch Sync — Agenda & Timeline',
      Context:
        'Hi Alex,\n\nSharing the finalized launch timeline ahead of Friday’s sync.\n\n1. Beta signoff: Wednesday 4 PM\n2. Final QA check: Thursday 11 AM\n3. Public rollout: Friday 9 AM\n\nPlease reply if any dates need adjustment.\n\nBest regards,',
      CC: '',
    },
    {
      Gmail: 'priya.sharma@gmail.com',
      Subject: 'Invoice #1042 — October Consulting Services',
      Context:
        'Hi Priya,\n\nPlease find the summary for October consulting hours (24 hrs total) attached on our shared folder.\n\nLet me know once processed.\n\nThanks!',
      CC: 'finance.team@gmail.com',
    },
    {
      Gmail: 'daniel.kim@gmail.com, sara.patel@gmail.com',
      Subject: 'Welcome to the Beta Partner Program',
      Context:
        'Hello Daniel & Sara,\n\nYour team has been approved for early access to our new workspace release.\n\nUse your existing Gmail accounts to sign in anytime this week and share any feedback directly on this thread.\n\nCheers!',
      CC: '',
    },
  ]

  return {
    fileName: 'sample-gmail-campaign.xlsx',
    sheetNames: ['Outreach'],
    sheets: {
      Outreach: {
        sheetName: 'Outreach',
        headers,
        rows,
      },
    },
    loadedAt: Date.now(),
  }
}

/**
 * Generates a downloadable sample .xlsx file buffer so users see the recommended format.
 */
export function buildSampleWorkbookBuffer(): ArrayBuffer {
  const sample = createSampleWorkbookData()
  const sheet = sample.sheets[sample.sheetNames[0]]
  const aoa = [
    sheet.headers,
    ...sheet.rows.map((r) => sheet.headers.map((h) => r[h] ?? '')),
  ]
  const worksheet = XLSX.utils.aoa_to_sheet(aoa)
  worksheet['!cols'] = [{ wch: 32 }, { wch: 40 }, { wch: 64 }, { wch: 24 }]

  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Outreach')
  return XLSX.write(workbook, { type: 'array', bookType: 'xlsx' })
}

/**
 * Exports current live rows (including edits, status, and generated Gmail links) back to .xlsx.
 */
export function buildExportWorkbookBuffer(
  rows: MailRow[],
  accountHint?: string,
): ArrayBuffer {
  const exportData = rows.map((row, idx) => {
    const analysis = buildGmailComposeAnalysis({
      to: row.to,
      cc: row.cc,
      bcc: row.bcc,
      subject: row.subject,
      body: row.body,
      accountHint,
    })

    return {
      '#': idx + 1,
      Gmail: row.to,
      CC: row.cc,
      BCC: row.bcc,
      Subject: row.subject,
      Context: row.body,
      Status: row.status,
      'Gmail Draft Link': analysis.url,
    }
  })

  const worksheet = XLSX.utils.json_to_sheet(exportData)
  worksheet['!cols'] = [
    { wch: 6 },
    { wch: 28 },
    { wch: 20 },
    { wch: 20 },
    { wch: 36 },
    { wch: 56 },
    { wch: 12 },
    { wch: 60 },
  ]

  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Gmail Drafts')
  return XLSX.write(workbook, { type: 'array', bookType: 'xlsx' })
}
