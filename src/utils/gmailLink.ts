import type {
  CombinedPlacement,
  GmailUrlAnalysis,
  MailRow,
  UrlSafety,
} from '../types/mail'

const EMAIL_PATTERN = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/
const ANGLE_EMAIL_PATTERN = /<([^\s@<>]+@[^\s@<>]+\.[^\s@<>]+)>/

export const SAFE_URL_LIMIT = 1800
export const MAX_PRACTICAL_URL_LIMIT = 4000

export interface ParsedEmailList {
  valid: string[]
  invalid: string[]
}

/**
 * Splits a cell containing one or more emails (comma, semicolon, or newline separated)
 * into validated email addresses and invalid tokens.
 */
export function parseEmailList(raw: string): ParsedEmailList {
  if (!raw || !raw.trim()) {
    return { valid: [], invalid: [] }
  }

  const tokens = raw
    .split(/[,;\n\r]+/)
    .map((t) => t.trim())
    .filter(Boolean)

  const valid: string[] = []
  const invalid: string[] = []
  const seen = new Set<string>()

  for (const token of tokens) {
    const angleMatch = token.match(ANGLE_EMAIL_PATTERN)
    const candidate = angleMatch ? angleMatch[1].trim() : token

    if (EMAIL_PATTERN.test(candidate)) {
      const key = candidate.toLowerCase()
      if (!seen.has(key)) {
        seen.add(key)
        valid.push(candidate)
      }
    } else {
      invalid.push(token)
    }
  }

  return { valid, invalid }
}

/**
 * Evaluates URL length safety for browser and Gmail query limits.
 */
export function getUrlSafety(length: number): UrlSafety {
  if (length <= SAFE_URL_LIMIT) return 'safe'
  if (length <= MAX_PRACTICAL_URL_LIMIT) return 'long'
  return 'too-long'
}

function buildGmailBaseAndAuthParam(accountHint?: string): {
  baseUrl: string
  authParam: string | null
} {
  const trimmed = accountHint?.trim() ?? ''
  if (!trimmed) {
    return {
      baseUrl: 'https://mail.google.com/mail/?view=cm&fs=1',
      authParam: null,
    }
  }

  if (/^\d+$/.test(trimmed)) {
    return {
      baseUrl: `https://mail.google.com/mail/u/${trimmed}/?view=cm&fs=1`,
      authParam: null,
    }
  }

  return {
    baseUrl: 'https://mail.google.com/mail/?view=cm&fs=1',
    authParam: `authuser=${encodeURIComponent(trimmed)}`,
  }
}

function normalizeNewlines(value: string): string {
  return value.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
}

export interface BuildGmailUrlInput {
  to: string
  cc?: string
  bcc?: string
  subject: string
  body: string
  accountHint?: string
}

/**
 * Builds a direct Gmail web compose URL that opens Gmail with To, CC, BCC, Subject,
 * and Body pre-drafted verbatim. Also builds a short fallback URL without body
 * in case the full URL exceeds browser limits.
 */
export function buildGmailComposeAnalysis(
  input: BuildGmailUrlInput,
): GmailUrlAnalysis {
  const parsedTo = parseEmailList(input.to)
  const parsedCc = parseEmailList(input.cc ?? '')
  const parsedBcc = parseEmailList(input.bcc ?? '')

  const { baseUrl, authParam } = buildGmailBaseAndAuthParam(input.accountHint)

  const sharedParams: string[] = []
  if (authParam) sharedParams.push(authParam)
  if (parsedTo.valid.length > 0) {
    sharedParams.push(`to=${encodeURIComponent(parsedTo.valid.join(','))}`)
  }
  if (parsedCc.valid.length > 0) {
    sharedParams.push(`cc=${encodeURIComponent(parsedCc.valid.join(','))}`)
  }
  if (parsedBcc.valid.length > 0) {
    sharedParams.push(`bcc=${encodeURIComponent(parsedBcc.valid.join(','))}`)
  }

  const normalizedSubject = normalizeNewlines(input.subject)
    .replace(/\n+/g, ' ')
    .trim()
  if (normalizedSubject) {
    sharedParams.push(`su=${encodeURIComponent(normalizedSubject)}`)
  }

  const prefix = sharedParams.length > 0 ? `&${sharedParams.join('&')}` : ''
  const fallbackCopyUrl = `${baseUrl}${prefix}`

  const normalizedBody = normalizeNewlines(input.body)
  const fullUrl = normalizedBody
    ? `${fallbackCopyUrl}&body=${encodeURIComponent(normalizedBody)}`
    : fallbackCopyUrl

  const allValid = [...parsedTo.valid, ...parsedCc.valid, ...parsedBcc.valid]
  const allInvalid = [
    ...parsedTo.invalid,
    ...parsedCc.invalid,
    ...parsedBcc.invalid,
  ]

  return {
    url: fullUrl,
    fallbackCopyUrl,
    length: fullUrl.length,
    safety: getUrlSafety(fullUrl.length),
    validRecipients: allValid,
    invalidRecipients: allInvalid,
    hasRecipients: allValid.length > 0,
  }
}

export interface CombinedLinkResult extends GmailUrlAnalysis {
  recipientCount: number
}

/**
 * Builds one consolidated Gmail compose link combining all unique valid recipients
 * from the supplied rows into BCC, To, or CC with a shared subject and body.
 */
export function buildCombinedGmailLink(
  rows: MailRow[],
  placement: CombinedPlacement,
  subject: string,
  body: string,
  accountHint?: string,
): CombinedLinkResult {
  const uniqueEmails: string[] = []
  const seen = new Set<string>()

  for (const row of rows) {
    const parsed = parseEmailList(row.to)
    for (const email of parsed.valid) {
      const key = email.toLowerCase()
      if (!seen.has(key)) {
        seen.add(key)
        uniqueEmails.push(email)
      }
    }
  }

  const joined = uniqueEmails.join(',')
  const analysis = buildGmailComposeAnalysis({
    to: placement === 'to' ? joined : '',
    cc: placement === 'cc' ? joined : '',
    bcc: placement === 'bcc' ? joined : '',
    subject,
    body,
    accountHint,
  })

  return {
    ...analysis,
    recipientCount: uniqueEmails.length,
  }
}
