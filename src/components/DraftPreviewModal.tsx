import { useState } from 'react'
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Mail,
  X,
} from 'lucide-react'
import type { MailRow } from '../types/mail'
import { buildGmailComposeAnalysis } from '../utils/gmailLink'

interface DraftPreviewModalProps {
  row: MailRow | null
  accountHint: string
  onClose: () => void
  onMarkDrafted: (id: string) => void
}

export function DraftPreviewModal({
  row,
  accountHint,
  onClose,
  onMarkDrafted,
}: DraftPreviewModalProps) {
  const [copiedUrl, setCopiedUrl] = useState(false)
  const [copiedBody, setCopiedBody] = useState(false)

  if (!row) return null

  const analysis = buildGmailComposeAnalysis({
    to: row.to,
    cc: row.cc,
    bcc: row.bcc,
    subject: row.subject,
    body: row.body,
    accountHint,
  })

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(analysis.url)
      setCopiedUrl(true)
      setTimeout(() => setCopiedUrl(false), 1800)
    } catch {
      // Ignore clipboard failure
    }
  }

  const handleCopyBodyAndOpen = async () => {
    try {
      await navigator.clipboard.writeText(row.body)
      setCopiedBody(true)
      setTimeout(() => setCopiedBody(false), 2500)
    } catch {
      // Ignore
    }
    onMarkDrafted(row.id)
    window.open(analysis.fallbackCopyUrl, '_blank', 'noopener,noreferrer')
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <Mail className="h-4 w-4 text-blue-400" />
            <span className="text-sm font-semibold">
              Gmail Draft Preview — Row #{row.rowIndex}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
            aria-label="Close preview"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 text-sm">
            {accountHint.trim() && (
              <div className="flex gap-3 px-4 py-2.5">
                <span className="w-16 shrink-0 text-xs font-semibold uppercase text-slate-400 pt-0.5">
                  Account
                </span>
                <span className="text-slate-700 font-medium">
                  {accountHint}
                </span>
              </div>
            )}
            <div className="flex gap-3 px-4 py-2.5">
              <span className="w-16 shrink-0 text-xs font-semibold uppercase text-slate-400 pt-0.5">
                To
              </span>
              <span className="text-slate-900 font-medium break-all">
                {row.to || (
                  <span className="italic text-red-500">Missing recipient</span>
                )}
              </span>
            </div>
            {row.cc.trim() && (
              <div className="flex gap-3 px-4 py-2.5">
                <span className="w-16 shrink-0 text-xs font-semibold uppercase text-slate-400 pt-0.5">
                  CC
                </span>
                <span className="text-slate-700 break-all">{row.cc}</span>
              </div>
            )}
            {row.bcc.trim() && (
              <div className="flex gap-3 px-4 py-2.5">
                <span className="w-16 shrink-0 text-xs font-semibold uppercase text-slate-400 pt-0.5">
                  BCC
                </span>
                <span className="text-slate-700 break-all">{row.bcc}</span>
              </div>
            )}
            <div className="flex gap-3 px-4 py-2.5">
              <span className="w-16 shrink-0 text-xs font-semibold uppercase text-slate-400 pt-0.5">
                Subject
              </span>
              <span className="text-slate-900 font-semibold">
                {row.subject || (
                  <span className="italic font-normal text-slate-400">
                    (No subject)
                  </span>
                )}
              </span>
            </div>
            <div className="px-4 py-3.5 bg-slate-50/60">
              <div className="text-xs font-semibold uppercase text-slate-400 mb-2">
                Body / Context
              </div>
              <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-800">
                {row.body || '(Empty message body)'}
              </pre>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">
                Generated Single Gmail Redirect URL
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  analysis.safety === 'safe'
                    ? 'bg-emerald-100 text-emerald-700'
                    : analysis.safety === 'long'
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-red-100 text-red-700'
                }`}
              >
                {analysis.length} chars ·{' '}
                {analysis.safety === 'safe'
                  ? 'Safe'
                  : analysis.safety === 'long'
                    ? 'Long URL'
                    : 'Exceeds Safe Limit'}
              </span>
            </div>
            <p className="font-mono text-xs text-slate-600 break-all bg-white rounded-lg border border-slate-200 p-2.5 max-h-24 overflow-y-auto">
              {analysis.url}
            </p>
            {analysis.safety === 'too-long' && (
              <div className="flex items-start gap-2 text-xs text-red-700 pt-1">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  This email body makes the URL very long. Some browsers or
                  Gmail proxies truncate URLs over ~4,000 characters. Use{' '}
                  <strong>Copy Body & Open Gmail</strong> below if Gmail omits
                  part of the text.
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            {copiedUrl ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                Copied URL
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Link
              </>
            )}
          </button>

          {analysis.safety === 'too-long' && (
            <button
              type="button"
              onClick={handleCopyBodyAndOpen}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {copiedBody
                ? 'Body Copied — Paste in Gmail!'
                : 'Copy Body & Open Gmail'}
            </button>
          )}

          {analysis.hasRecipients && (
            <a
              href={analysis.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onMarkDrafted(row.id)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-700"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open Draft in Gmail
            </a>
          )}
        </div>
      </div>
    </div>
  )
}
