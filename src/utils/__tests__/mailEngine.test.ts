import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import {
  buildCombinedGmailLink,
  buildGmailComposeAnalysis,
  parseEmailList,
} from '../gmailLink'
import {
  applyColumnMapping,
  buildExportWorkbookBuffer,
  buildSampleWorkbookBuffer,
  detectColumnMapping,
  parsePastedSheetText,
  parseWorkbookBuffer,
} from '../excelParser'

describe('parseEmailList', () => {
  it('parses comma, semicolon, and newline separated emails and deduplicates', () => {
    const res = parseEmailList(
      'Alice@gmail.com; bob@gmail.com,\n"Carol" <carol@gmail.com>, alice@gmail.com, bad-token',
    )
    expect(res.valid).toEqual([
      'Alice@gmail.com',
      'bob@gmail.com',
      'carol@gmail.com',
    ])
    expect(res.invalid).toEqual(['bad-token'])
  })
})

describe('buildGmailComposeAnalysis', () => {
  it('builds exact Gmail compose URL preserving newlines and special characters', () => {
    const analysis = buildGmailComposeAnalysis({
      to: 'client@gmail.com',
      cc: 'manager@gmail.com',
      subject: 'Q4 Plan & Budget + Notes',
      body: 'Hi there,\n\nLine 1 & Line 2 = 100%\nThanks!',
    })

    expect(analysis.hasRecipients).toBe(true)
    expect(analysis.url.startsWith('https://mail.google.com/mail/?view=cm&fs=1')).toBe(true)

    const parsed = new URL(analysis.url)
    expect(parsed.searchParams.get('view')).toBe('cm')
    expect(parsed.searchParams.get('fs')).toBe('1')
    expect(parsed.searchParams.get('to')).toBe('client@gmail.com')
    expect(parsed.searchParams.get('cc')).toBe('manager@gmail.com')
    expect(parsed.searchParams.get('su')).toBe('Q4 Plan & Budget + Notes')
    expect(parsed.searchParams.get('body')).toBe(
      'Hi there,\n\nLine 1 & Line 2 = 100%\nThanks!',
    )
    expect(analysis.safety).toBe('safe')
  })

  it('supports numeric account index and email authuser hints', () => {
    const byIndex = buildGmailComposeAnalysis({
      to: 'a@gmail.com',
      subject: 'Hi',
      body: 'Hello',
      accountHint: '2',
    })
    expect(byIndex.url).toContain('https://mail.google.com/mail/u/2/?view=cm&fs=1')

    const byEmail = buildGmailComposeAnalysis({
      to: 'a@gmail.com',
      subject: 'Hi',
      body: 'Hello',
      accountHint: 'sender@gmail.com',
    })
    const parsed = new URL(byEmail.url)
    expect(parsed.searchParams.get('authuser')).toBe('sender@gmail.com')
  })

  it('flags oversized bodies as too-long and provides a short fallback URL', () => {
    const longBody = 'A'.repeat(4500)
    const analysis = buildGmailComposeAnalysis({
      to: 'a@gmail.com',
      subject: 'Long Draft',
      body: longBody,
    })

    expect(analysis.safety).toBe('too-long')
    expect(analysis.fallbackCopyUrl).not.toContain('body=')
    expect(analysis.fallbackCopyUrl).toContain('to=a%40gmail.com')
  })
})

describe('buildCombinedGmailLink', () => {
  it('deduplicates recipients across rows into BCC by default', () => {
    const rows = [
      {
        id: '1',
        rowIndex: 1,
        to: 'a@gmail.com, b@gmail.com',
        cc: '',
        bcc: '',
        subject: 'Sub',
        body: 'Body',
        status: 'pending' as const,
        selected: true,
        rawRow: {},
      },
      {
        id: '2',
        rowIndex: 2,
        to: 'B@gmail.com; c@gmail.com',
        cc: '',
        bcc: '',
        subject: 'Sub 2',
        body: 'Body 2',
        status: 'pending' as const,
        selected: true,
        rawRow: {},
      },
    ]

    const combined = buildCombinedGmailLink(rows, 'bcc', 'Shared', 'Hello all')
    expect(combined.recipientCount).toBe(3)
    const parsed = new URL(combined.url)
    expect(parsed.searchParams.get('bcc')).toBe(
      'a@gmail.com,b@gmail.com,c@gmail.com',
    )
    expect(parsed.searchParams.get('to')).toBeNull()
  })
})

describe('excelParser', () => {
  it('round-trips a sample .xlsx workbook and auto-detects columns', () => {
    const buffer = buildSampleWorkbookBuffer()
    const workbook = parseWorkbookBuffer(buffer, 'sample.xlsx')

    expect(workbook.sheetNames).toEqual(['Outreach'])
    const sheet = workbook.sheets.Outreach
    expect(sheet.headers).toEqual(['Gmail', 'Subject', 'Context', 'CC'])
    expect(sheet.rows.length).toBe(3)

    const mapping = detectColumnMapping(sheet.headers, sheet.rows)
    expect(mapping.emailCol).toBe('Gmail')
    expect(mapping.subjectCol).toBe('Subject')
    expect(mapping.bodyCol).toBe('Context')
    expect(mapping.ccCol).toBe('CC')

    const mailRows = applyColumnMapping(sheet.rows, mapping)
    expect(mailRows[0].to).toBe('alex.rivera@gmail.com')
    expect(mailRows[0].body).toContain('1. Beta signoff')
  })

  it('detects email column by content when header name is non-standard', () => {
    const headers = ['Contact', 'Topic', 'Notes', 'Submit Status']
    const rows = [
      {
        Contact: 'user1@gmail.com',
        Topic: 'Meeting',
        Notes: 'See you at 2pm',
        'Submit Status': 'Ready',
      },
    ]
    const mapping = detectColumnMapping(headers, rows)
    expect(mapping.emailCol).toBe('Contact')
    expect(mapping.subjectCol).toBe('Topic')
    expect(mapping.bodyCol).toBe('Notes')
  })

  it('parses pasted TSV from Excel/Google Sheets and exports workbook with links', () => {
    const tsv =
      'Email Address\tSubject\tContext\njane@gmail.com\tFollow up\tHi Jane, checking in!'
    const wb = parsePastedSheetText(tsv)
    const sheet = wb.sheets[wb.sheetNames[0]]
    const mapping = detectColumnMapping(sheet.headers, sheet.rows)
    const mailRows = applyColumnMapping(sheet.rows, mapping)

    expect(mailRows).toHaveLength(1)
    expect(mailRows[0].to).toBe('jane@gmail.com')
    expect(mailRows[0].subject).toBe('Follow up')
    expect(mailRows[0].body).toBe('Hi Jane, checking in!')

    const exportedBuffer = buildExportWorkbookBuffer(mailRows)
    const reRead = XLSX.read(exportedBuffer, { type: 'array' })
    const exportedJson = XLSX.utils.sheet_to_json<Record<string, string>>(
      reRead.Sheets[reRead.SheetNames[0]],
    )
    expect(exportedJson[0]['Gmail Draft Link']).toContain(
      'https://mail.google.com/mail/?view=cm&fs=1',
    )
    expect(exportedJson[0]['Gmail Draft Link']).toContain('to=jane%40gmail.com')
  })
})
