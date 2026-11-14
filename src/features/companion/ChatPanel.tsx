import { useEffect, useRef, type FormEvent } from 'react'
import { Mic, RotateCcw, Send, ShieldAlert, Square, Volume2 } from 'lucide-react'
import { useLanguage } from '../../i18n/LanguageContext'
import { Button } from '../../components/ui/Button'
import { Banner } from '../../components/ui/Banner'
import type { ChatMessage } from '../../data/types'
import { LANGUAGE_NAMES } from '../../i18n/translations'

interface ChatPanelProps {
  messages: ChatMessage[]
  draft: string
  onDraftChange: (value: string) => void
  onSend: () => void
  onSpeak: () => void
  onRepeat: () => void
  onEndRequest: () => void
  onRestart: () => void
  listening: boolean
  ended: boolean
}

export function ChatPanel({
  messages,
  draft,
  onDraftChange,
  onSend,
  onSpeak,
  onRepeat,
  onEndRequest,
  onRestart,
  listening,
  ended,
}: ChatPanelProps) {
  const { t } = useLanguage()
  const logRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = logRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [messages, ended])

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (ended) return
    onSend()
  }

  return (
    <div className="flex flex-col gap-5">
      <div
        ref={logRef}
        role="log"
        aria-live="polite"
        aria-label={t('cp.title')}
        className="flex max-h-[24rem] min-h-64 flex-col gap-4 overflow-y-auto rounded-3xl border-2 border-line bg-canvas p-4 sm:max-h-[30rem] sm:p-5"
      >
        {ended ? (
          <p className="m-auto text-center text-[1.15rem] font-bold text-muted">
            {t('cp.endedNotice')}
          </p>
        ) : (
          messages.map((message) => {
            const isUser = message.author === 'user'
            return (
              <div key={message.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[92%] rounded-3xl border-2 px-4 py-3 sm:max-w-[80%] ${
                    message.safety
                      ? 'border-[#eaa9ab] bg-danger-soft'
                      : isUser
                        ? 'border-primary bg-primary-soft'
                        : 'border-line bg-surface'
                  }`}
                >
                  <p className="mb-1 flex flex-wrap items-center gap-2 text-[0.9rem] font-extrabold tracking-wide text-muted uppercase">
                    {message.safety && (
                      <span className="inline-flex items-center gap-1 text-danger">
                        <ShieldAlert className="size-4" aria-hidden="true" />
                        {t('cp.safetyTag')}
                      </span>
                    )}
                    <span>{isUser ? t('cp.youSaid') : t('cp.companionSays')}</span>
                    {!isUser && message.language && (
                      <span className="normal-case">{LANGUAGE_NAMES[message.language]}</span>
                    )}
                  </p>
                  <p
                    lang={message.language}
                    className="text-[1.15rem] leading-relaxed font-semibold text-ink"
                  >
                    {message.text}
                  </p>
                </div>
              </div>
            )
          })
        )}
        {listening && (
          <div className="flex items-center gap-3 rounded-3xl border-2 border-primary bg-primary-soft px-4 py-3">
            <span className="relative flex size-4">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60" />
              <span className="relative inline-flex size-4 rounded-full bg-primary" />
            </span>
            <p className="text-[1.1rem] font-bold text-primary-dark">{t('cp.listening')}</p>
          </div>
        )}
      </div>

      {ended ? (
        <Button variant="primary" size="xl" onClick={onRestart} className="w-full">
          <RotateCcw className="size-6" aria-hidden="true" />
          {t('cp.startAgain')}
        </Button>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
          <label htmlFor="chat-input" className="sr-only">
            {t('cp.placeholder')}
          </label>
          <input
            id="chat-input"
            type="text"
            value={draft}
            onChange={(event) => onDraftChange(event.target.value)}
            placeholder={t('cp.placeholder')}
            autoComplete="off"
            className="min-h-14 min-w-0 flex-1 rounded-2xl border-2 border-line bg-surface px-4 py-3 text-[1.12rem] text-ink placeholder:text-muted/70 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-primary"
          />
          <Button type="submit" variant="primary" size="lg" disabled={draft.trim() === ''}>
            <Send className="size-5" aria-hidden="true" />
            {t('cp.send')}
          </Button>
        </form>
      )}

      <section
        aria-labelledby="controls-heading"
        className="rounded-3xl border-2 border-line bg-surface p-4 sm:p-5"
      >
        <h3 id="controls-heading" className="mb-3 text-[1.15rem] font-extrabold text-ink">
          {t('cp.controlsTitle')}
        </h3>
        {/* Three columns only at ≥1280px — the labels need ~230px each to stay on one line. */}
        <div className="grid gap-3 xl:grid-cols-3">
          <Button
            variant="primary"
            size="lg"
            onClick={onSpeak}
            disabled={ended || listening}
            className="min-w-0 w-full"
            aria-label={t('cp.mic')}
          >
            {listening ? (
              <Square className="hidden size-6 sm:block" aria-hidden="true" />
            ) : (
              <Mic className="hidden size-6 sm:block" aria-hidden="true" />
            )}
            {listening ? t('cp.listening') : t('cp.mic')}
          </Button>
          <Button
            variant="secondary"
            size="lg"
            onClick={onRepeat}
            disabled={ended}
            className="min-w-0 w-full"
          >
            <Volume2 className="hidden size-6 sm:block" aria-hidden="true" />
            {t('cp.repeat')}
          </Button>
          <Button
            variant="danger"
            size="lg"
            onClick={onEndRequest}
            disabled={ended}
            className="min-w-0 w-full"
          >
            <Square className="hidden size-6 sm:block" aria-hidden="true" />
            {t('cp.end')}
          </Button>
        </div>
        <div className="mt-4">
          <Banner tone="neutral">{t('cp.speechNote')}</Banner>
        </div>
      </section>
    </div>
  )
}
