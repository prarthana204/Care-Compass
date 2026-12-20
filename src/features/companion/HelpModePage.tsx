import { useRef, useState } from 'react'
import { PhoneCall, ShieldAlert } from 'lucide-react'
import { useLanguage } from '../../i18n/LanguageContext'
import { useSetupData } from '../../state/SetupDataContext'
import { useToast } from '../../state/ToastProvider'
import { Badge } from '../../components/ui/Badge'
import { Banner } from '../../components/ui/Banner'
import { Button } from '../../components/ui/Button'
import { Card, PageHeader } from '../../components/ui/Card'
import { Modal, ModalConfirmActions } from '../../components/ui/Modal'
import { ModeSwitch } from './ModeSwitch'
import { ChatPanel } from './ChatPanel'
import type { ChatMessage } from '../../data/types'

type TopicKey = 'hp.optMedical' | 'hp.optUnwell' | 'hp.optLonely'
type ReplyKey = 'hp.replyMedical' | 'hp.replyUnwell' | 'hp.replyLonely'

const TOPICS: { option: TopicKey; reply: ReplyKey }[] = [
  { option: 'hp.optMedical', reply: 'hp.replyMedical' },
  { option: 'hp.optUnwell', reply: 'hp.replyUnwell' },
  { option: 'hp.optLonely', reply: 'hp.replyLonely' },
]

function detectHelpIntent(text: string): ReplyKey | null {
  const lower = text.toLowerCase()
  const medical = [
    'medicine',
    'tablet',
    'pain',
    'fever',
    'doctor',
    'bp',
    'sugar',
    'दवा',
    'दर्द',
    'बुखार',
    'ডাক্তার',
    'ব্যথা',
    'জ্বর',
  ]
  const unwell = ['fell', 'fall', 'chest', 'breathe', 'dizzy', 'unwell', 'sick', 'गिर', 'सीना', 'सांस', 'पড়', 'বুক', 'শ্বাস']
  const lonely = ['lonely', 'alone', 'talk', 'scared', 'अकेला', 'डर', 'একা', 'ভয়']
  if (medical.some((word) => lower.includes(word))) return 'hp.replyMedical'
  if (unwell.some((word) => lower.includes(word))) return 'hp.replyUnwell'
  if (lonely.some((word) => lower.includes(word))) return 'hp.replyLonely'
  return null
}

let helpCounter = 0
function helpId(prefix: string): string {
  helpCounter += 1
  return `${prefix}-${helpCounter}`
}

export function HelpModePage() {
  const { t, lang } = useLanguage()
  const { notify } = useToast()
  const { profile } = useSetupData()
  const caregiver = profile?.caregivers[0] ?? null

  const welcomeText = t('hp.notice')
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: helpId('help'),
      author: 'companion',
      text: welcomeText,
      language: lang,
      safety: true,
    },
  ])
  const [draft, setDraft] = useState('')
  const [listening, setListening] = useState(false)
  const [ended, setEnded] = useState(false)
  const [endRequested, setEndRequested] = useState(false)
  const timerRef = useRef<number | null>(null)

  function append(userText: string, reply: ReplyKey, safety = true) {
    setMessages((current) => [
      ...current,
      { id: helpId('help'), author: 'user', text: userText, language: lang },
      { id: helpId('help'), author: 'companion', text: t(reply), language: lang, safety },
    ])
  }

  function handleSend() {
    const text = draft.trim()
    if (!text || ended) return
    setDraft('')
    const intent = detectHelpIntent(text)
    if (intent) {
      append(text, intent)
    } else {
      setMessages((current) => [
        ...current,
        { id: helpId('help'), author: 'user', text, language: lang },
        {
          id: helpId('help'),
          author: 'companion',
          text: t('cp.reply.fallback'),
          language: lang,
        },
      ])
    }
  }

  function handleSpeak() {
    if (listening || ended) return
    setListening(true)
    notify(t('cp.listeningToast'))
    if (timerRef.current) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => {
      const topic = TOPICS[Math.floor(Math.random() * TOPICS.length)]
      append(t(topic.option), topic.reply)
      setListening(false)
    }, 1600)
  }

  function confirmEnd() {
    setEndRequested(false)
    setEnded(true)
    setDraft('')
    if (timerRef.current) window.clearTimeout(timerRef.current)
    setListening(false)
  }

  function restart() {
    setMessages([
      { id: helpId('help'), author: 'companion', text: t('hp.notice'), language: lang, safety: true },
    ])
    setEnded(false)
  }

  return (
    <div>
      <PageHeader title={t('hp.title')} subtitle={t('hp.subtitle')}>
        <Badge tone="danger">
          <ShieldAlert className="size-4" aria-hidden="true" />
          {t('cp.modeHelp')}
        </Badge>
      </PageHeader>
      <ModeSwitch active="help" />

      <div className="flex flex-col gap-6">
        <Banner tone="danger" title={t('hp.emergencyTitle')}>
          {t('hp.emergencyText')}
        </Banner>

        <Card>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-3">
              <p className="text-[1.15rem] font-extrabold text-ink">{t('hp.emergencyTitle')}</p>
              <Button variant="danger" size="xl" disabled className="w-full" aria-disabled="true">
                <PhoneCall className="size-6" aria-hidden="true" />
                {t('hp.callEmergency')}
              </Button>
              <p className="text-[1rem] font-bold text-danger">{t('hp.disabledInDemo')}</p>
            </div>
            <div className="flex flex-col gap-3">
              <p className="text-[1.15rem] font-extrabold text-ink">{t('dash.caregiverLabel')}</p>
              <p className="text-[1.1rem] text-ink">
                {caregiver !== null
                  ? `${caregiver.name} — ${caregiver.phone}`
                  : t('dash.emptyCaregiver')}
              </p>
              <Button
                variant="primary"
                size="xl"
                className="w-full"
                onClick={() => notify(t('hp.callCaregiverToast'))}
              >
                <PhoneCall className="size-6" aria-hidden="true" />
                {t('hp.callCaregiver')}
              </Button>
            </div>
          </div>
        </Card>

        <section aria-labelledby="help-choose-heading">
          <h2 id="help-choose-heading" className="mb-3 text-[1.35rem] font-extrabold text-ink">
            {t('hp.chooseTitle')}
          </h2>
          <div className="grid gap-3 md:grid-cols-3">
            {TOPICS.map((topic) => (
              <Button
                key={topic.option}
                variant="secondary"
                size="xl"
                className="h-full w-full whitespace-normal text-center"
                disabled={ended}
                onClick={() => append(t(topic.option), topic.reply)}
              >
                {t(topic.option)}
              </Button>
            ))}
          </div>
        </section>

        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[1.35rem] font-extrabold text-ink">{t('hp.talkTitle')}</h2>
              <Badge tone="warning">{t('common.simulated')}</Badge>
            </div>
            <ChatPanel
              messages={messages}
              draft={draft}
              onDraftChange={setDraft}
              onSend={handleSend}
              onSpeak={handleSpeak}
              onRepeat={() => notify(t('cp.repeatToast'))}
              onEndRequest={() => setEndRequested(true)}
              onRestart={restart}
              listening={listening}
              ended={ended}
            />
          </Card>

          <Banner tone="danger" title={t('cp.modeHelp')}>
            {t('hp.notice')}
          </Banner>
        </div>
      </div>

      <Modal
        open={endRequested}
        title={t('cp.endConfirmTitle')}
        onClose={() => setEndRequested(false)}
        footer={
          <ModalConfirmActions
            variant="danger"
            onCancel={() => setEndRequested(false)}
            onConfirm={confirmEnd}
            confirmLabel={t('cp.end')}
          />
        }
      >
        <p className="text-[1.12rem] leading-relaxed text-ink">{t('cp.endConfirmText')}</p>
      </Modal>
    </div>
  )
}
