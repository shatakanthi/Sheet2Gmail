import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Link2,
  RefreshCw,
  Users,
} from 'lucide-react'
import type { CombinedPlacement, MailRow } from '../types/mail'
import { buildCombinedGmailLink } from '../utils/gmailLink'

interface CombinedLinkCardProps {
  rows: MailRow[]
  placement: CombinedPlacement
  onPlacementChange: (placement: CombinedPlacement) => void
  subject: string
  onSubjectChange: (value: string) => void
  body: string
  onBodyChange: (value: string) => void
  onSyncFromFirstRow: () => void
  accountHint: string
}

export function CombinedLinkCard({
  rows,
  placement,
  onPlacementChange,
  subject,
  onSubjectChange,
  body,
  onBodyChange,
  onSyncFromFirstRow,
  accountHint,
}: CombinedLinkCardProps) {
  const [expanded, setExpanded] = useState(false)
  const [copiedUrl, setCopiedUrl] = useState(false)
  const [copiedBodyFallback, setCopiedBodyFallback] = useState(false)

  const selectedRows = useMemo(() => {
    const picked = rows.filter((r) => r.selected)
    return picked.length > 0 ? picked : rows
  }, [rows])

  const combined = useMemo(
    () =>
      buildCombinedGmailLink(
        selectedRows,
        placement,
        subject,
        body,
        accountHint,
      ),
    [selectedRows, placement, subject, body, accountHint],
  )

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(combined.url)
      setCopiedUrl(true)
      setTimeout(() => setCopiedUrl(false), 1800)
    } catch {
      // Clipboard blocked fallback
    }
  }

  const handleCopyBodyAndOpen = async (e: React.MouseEvent) => {
    e.preventDefault()
    try {
      await navigator.clipboard.writeText(body)
      setCopiedBodyFallback(true)
      setTimeout(() => setCopiedBodyFallback(false), 2500)
    } catch {
      // Still open Gmail even if clipboard fails
    }
    window.open(combined.fallbackCopyUrl, '_blank', 'noopener,noreferrer')
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-gradient-to-r from-slate-50 to-blue-50/50">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
            <Users className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-semibold text-slate-900">
                Single Combined Gmail Link
              </h3>
              <span className="inline-flex items-center rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800">
                {combined.recipientCount}{' '}
                {combined.recipientCount === 1 ? 'recipient' : 'recipients'} (
                {placement.toUpperCase()})
              </span>
              {combined.safety === 'too-long' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
                  <AlertTriangle className="h-3 w-3" />
                  {combined.length} chars (use Copy Body fallback)
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 truncate">
              One clickable link combining all selected recipients into a single
              Gmail compose draft
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-medium">
            {(['bcc', 'to', 'cc'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onPlacementChange(mode)}
                className={`rounded-md px-2.5 py-1 uppercase transition-colors cursor-pointer ${
                  placement === mode
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleCopyUrl}
            disabled={!combined.hasRecipients}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            {copiedUrl ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                Copied Link
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Single Link
              </>
            )}
          </button>

          {combined.hasRecipients ? (
            combined.safety === 'too-long' ? (
              <button
                type="button"
                onClick={handleCopyBodyAndOpen}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {copiedBodyFallback
                  ? 'Copied Body! Opening Gmail...'
                  : 'Copy Body & Open All in Gmail'}
              </button>
            ) : (
              <a
                href={combined.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Draft All in Gmail
              </a>
            )
          ) : (
            <span className="inline-flex items-center rounded-xl bg-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-500">
              No valid emails
            </span>
          )}

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            aria-expanded={expanded}
          >
            {expanded ? (
              <>
                Hide <ChevronUp className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                Customize <ChevronDown className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-slate-200 p-4 space-y-3 bg-white">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600">
              Edit the shared Subject & Context used by the single combined link
            </span>
            <button
              type="button"
              onClick={onSyncFromFirstRow}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" />
              Pull from Row 1
            </button>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Combined Subject
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => onSubjectChange(e.target.value)}
                placeholder="Subject for combined Gmail draft..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Combined Link Preview ({combined.length} chars)
              </label>
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-600">
                <Link2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="truncate">{combined.url}</span>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Combined Context / Body
            </label>
            <textarea
              rows={3}
              value={body}
              onChange={(e) => onBodyChange(e.target.value)}
              placeholder="Body text for the combined Gmail draft..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
        </div>
      )}
    </div>
  )
}
