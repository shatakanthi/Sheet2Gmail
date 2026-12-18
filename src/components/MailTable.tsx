import { useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Eye,
  Trash2,
} from 'lucide-react'
import type { MailRow, MailStatus } from '../types/mail'
import { buildGmailComposeAnalysis } from '../utils/gmailLink'

interface MailTableProps {
  rows: MailRow[]
  accountHint: string
  allSelected: boolean
  onToggleSelectAll: () => void
  onToggleSelectRow: (id: string) => void
  onUpdateRow: (
    id: string,
    field: 'to' | 'cc' | 'bcc' | 'subject' | 'body',
    value: string,
  ) => void
  onCycleStatus: (id: string) => void
  onMarkDrafted: (id: string) => void
  onDeleteRow: (id: string) => void
  onPreviewRow: (row: MailRow) => void
}

const STATUS_STYLES: Record<
  MailStatus,
  { label: string; className: string }
> = {
  pending: {
    label: 'Pending',
    className: 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200',
  },
  drafted: {
    label: 'Drafted',
    className: 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100',
  },
  sent: {
    label: 'Sent',
    className:
      'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100',
  },
}

export function MailTable({
  rows,
  accountHint,
  allSelected,
  onToggleSelectAll,
  onToggleSelectRow,
  onUpdateRow,
  onCycleStatus,
  onMarkDrafted,
  onDeleteRow,
  onPreviewRow,
}: MailTableProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [expandedCcId, setExpandedCcId] = useState<string | null>(null)

  const handleCopyLink = async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      setCopiedId(id)
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600)
    } catch {
      // Clipboard blocked
    }
  }

  const handleCopyBodyAndOpen = async (
    row: MailRow,
    fallbackUrl: string,
  ) => {
    try {
      await navigator.clipboard.writeText(row.body)
    } catch {
      // Clipboard fallback ignored
    }
    onMarkDrafted(row.id)
    window.open(fallbackUrl, '_blank', 'noopener,noreferrer')
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        No rows match the current filter. Try clearing the search filter or
        click <strong>+ Add Row</strong> to create one.
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="w-10 px-3 py-3 text-center">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={onToggleSelectAll}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                  aria-label="Select all visible rows"
                />
              </th>
              <th className="w-10 px-2 py-3">#</th>
              <th className="min-w-[190px] px-3 py-3">Gmail / To</th>
              <th className="min-w-[180px] px-3 py-3">Subject</th>
              <th className="min-w-[230px] px-3 py-3">Context / Body</th>
              <th className="min-w-[235px] px-3 py-3">Single Gmail Link</th>
              <th className="w-28 px-3 py-3 text-right">Status & Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-sm">
            {rows.map((row) => {
              const analysis = buildGmailComposeAnalysis({
                to: row.to,
                cc: row.cc,
                bcc: row.bcc,
                subject: row.subject,
                body: row.body,
                accountHint,
              })
              const hasInvalid = analysis.invalidRecipients.length > 0
              const missingTo = !row.to.trim()
              const statusMeta = STATUS_STYLES[row.status]
              const showCcBcc =
                expandedCcId === row.id ||
                row.cc.trim() !== '' ||
                row.bcc.trim() !== ''

              return (
                <tr
                  key={row.id}
                  className={`align-top transition-colors ${
                    row.selected ? 'bg-blue-50/20' : 'hover:bg-slate-50/60'
                  }`}
                >
                  <td className="px-3 py-3.5 text-center">
                    <input
                      type="checkbox"
                      checked={row.selected}
                      onChange={() => onToggleSelectRow(row.id)}
                      className="mt-1.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      aria-label={`Select row ${row.rowIndex}`}
                    />
                  </td>

                  <td className="px-2 py-4 text-xs font-mono text-slate-400">
                    {row.rowIndex}
                  </td>

                  <td className="px-3 py-3 space-y-1.5">
                    <input
                      type="text"
                      value={row.to}
                      onChange={(e) => onUpdateRow(row.id, 'to', e.target.value)}
                      placeholder="recipient@gmail.com"
                      aria-label={`Row ${row.rowIndex} Gmail recipient`}
                      className={`w-full rounded-lg border px-2.5 py-1.5 text-sm transition-colors focus:outline-none focus:ring-2 ${
                        missingTo || hasInvalid
                          ? 'border-amber-300 bg-amber-50/40 text-slate-900 focus:border-amber-500 focus:ring-amber-500/20'
                          : 'border-slate-200 bg-white text-slate-900 focus:border-blue-500 focus:ring-blue-500/20'
                      }`}
                    />

                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      {hasInvalid ? (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                          <AlertCircle className="h-3 w-3 shrink-0" />
                          Invalid: {analysis.invalidRecipients.join(', ')}
                        </span>
                      ) : missingTo ? (
                        <span className="text-slate-400">
                          Enter recipient Gmail
                        </span>
                      ) : (
                        <span className="text-emerald-700 font-medium">
                          {analysis.validRecipients.length > 1
                            ? `${analysis.validRecipients.length} recipients`
                            : 'Valid email'}
                        </span>
                      )}

                      {!showCcBcc && (
                        <button
                          type="button"
                          onClick={() => setExpandedCcId(row.id)}
                          className="text-slate-400 hover:text-slate-700 font-medium cursor-pointer"
                        >
                          +CC/BCC
                        </button>
                      )}
                    </div>

                    {showCcBcc && (
                      <div className="grid grid-cols-2 gap-1.5 pt-1">
                        <input
                          type="text"
                          value={row.cc}
                          onChange={(e) =>
                            onUpdateRow(row.id, 'cc', e.target.value)
                          }
                          placeholder="CC..."
                          className="w-full rounded-md border border-slate-200 bg-slate-50/70 px-2 py-1 text-xs text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none"
                        />
                        <input
                          type="text"
                          value={row.bcc}
                          onChange={(e) =>
                            onUpdateRow(row.id, 'bcc', e.target.value)
                          }
                          placeholder="BCC..."
                          className="w-full rounded-md border border-slate-200 bg-slate-50/70 px-2 py-1 text-xs text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none"
                        />
                      </div>
                    )}
                  </td>

                  <td className="px-3 py-3">
                    <input
                      type="text"
                      value={row.subject}
                      onChange={(e) =>
                        onUpdateRow(row.id, 'subject', e.target.value)
                      }
                      placeholder="Email subject..."
                      aria-label={`Row ${row.rowIndex} subject`}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </td>

                  <td className="px-3 py-3">
                    <textarea
                      rows={3}
                      value={row.body}
                      onChange={(e) =>
                        onUpdateRow(row.id, 'body', e.target.value)
                      }
                      placeholder="Exact email context / body..."
                      aria-label={`Row ${row.rowIndex} context or body`}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs leading-relaxed text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 resize-y"
                    />
                  </td>

                  <td className="px-3 py-3 space-y-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {analysis.hasRecipients ? (
                        <a
                          href={analysis.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => onMarkDrafted(row.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 active:bg-blue-800 transition-colors"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Open in Gmail
                        </a>
                      ) : (
                        <span className="inline-flex items-center rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-400">
                          Need valid email
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => handleCopyLink(row.id, analysis.url)}
                        disabled={!analysis.hasRecipients}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                        title="Copy Gmail draft link"
                      >
                        {copiedId === row.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copy
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onPreviewRow(row)}
                        className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
                        title="Preview drafted email & full URL"
                        aria-label={`Preview row ${row.rowIndex}`}
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200/80 px-2 py-1">
                      <span className="truncate font-mono text-[11px] text-slate-500 max-w-[180px]">
                        {analysis.url}
                      </span>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          analysis.safety === 'safe'
                            ? 'bg-emerald-100 text-emerald-700'
                            : analysis.safety === 'long'
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {analysis.length}c
                      </span>
                    </div>

                    {analysis.safety === 'too-long' && analysis.hasRecipients && (
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyBodyAndOpen(row, analysis.fallbackCopyUrl)
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 hover:text-amber-900 cursor-pointer"
                      >
                        <AlertTriangle className="h-3 w-3 shrink-0" />
                        URL long — Copy body & open Gmail
                      </button>
                    )}
                  </td>

                  <td className="px-3 py-3.5 text-right">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => onCycleStatus(row.id)}
                        className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${statusMeta.className}`}
                        title="Click to cycle status (Pending → Drafted → Sent)"
                      >
                        {statusMeta.label}
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteRow(row.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                        title="Delete row"
                        aria-label={`Delete row ${row.rowIndex}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
