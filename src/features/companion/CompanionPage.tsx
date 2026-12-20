import { useCallback, useRef, useState } from 'react'
import { useLanguage } from '../../i18n/LanguageContext'
import { useSetupData } from '../../state/SetupDataContext'
import { useAuth } from '../../auth/AuthContext'
import { useToast } from '../../state/ToastProvider'
import { Banner } from '../../components/ui/Banner'
import { SimulatedPill } from '../../components/ui/Badge'
import { Card, PageHeader } from '../../components/ui/Card'
import { Modal, ModalConfirmActions } from '../../components/ui/Modal'
import { LanguageSwitcher } from '../../components/layout/LanguageSwitcher'
import { ModeSwitch } from './ModeSwitch'
import { ChatPanel } from './ChatPanel'
import type { ChatMessage } from '../../data/types'
import type { TranslationKey } from '../../i18n/translations'

type Intent = 'greeting' | 'medication' | 'appointment' | 'company' | 'fallback'

const KEYWORDS: Record<Intent, string[]> = {
  medication: [
    'medicine',
    'tablet',
    'pill',
    'dawai',
    'blood pressure',
    'sugar',
    'दवा',
    'ओषुध',
    'गोली',
    'ওষুধ',
    'রক্তচাপ',
  ],
  appointment: ['appointment', 'doctor', 'visit', 'check', 'clinic', 'डॉक्टर', 'अपॉइंट', 'ডাক্তার', 'ক্লিনিক'],
  greeting: ['hello', 'hi', 'good morning', 'good evening', 'namaste', 'namaskar', 'नमस्ते', 'नमस्कार', 'কেমন', 'নমস্কার'],
  company: ['lonely', 'bored', 'talk', 'walk', 'music', 'friend', 'बात', 'अकेल', 'अच्छा', 'কথা', 'একা', 'হাঁটা'],
  fallback: [],
}

const INTENT_KEY: Record<Intent, TranslationKey> = {
  greeting: 'cp.reply.greeting',
  medication: 'cp.reply.medication',
  appointment: 'cp.reply.appointment',
  company: 'cp.reply.company',
  fallback: 'cp.reply.fallback',
}

const SPOKEN_KEYS: TranslationKey[] = ['cp.spoken.1', 'cp.spoken.2', 'cp.spoken.3']

function detectIntent(text: string): Intent {
  const lower = text.toLowerCase()
  const order: Intent[] = ['medication', 'appointment', 'greeting', 'company']
  for (const intent of order) {
    if (KEYWORDS[intent].some((word) => lower.includes(word))) return intent
  }
  return 'fallback'
}

let messageCounter = 0
function nextId(prefix: string): string {
  messageCounter += 1
  return `${prefix}-${messageCounter}`
}

export function CompanionPage() {
  const { t, lang } = useLanguage()
  const { notify } = useToast()
  const { user } = useAuth()
  const { profile } = useSetupData()

  // Real names when the setup data is loaded, honest fallbacks when not
  // (the companion itself remains demo behaviour — Stage 1 scope).
  const fullName = profile?.name ?? user?.name ?? ''
  const firstName = fullName.split(' ')[0] || fullName
  const caregiverName = profile?.caregivers[0]?.name ?? t('cp.fallbackCaregiver')
  const doctorName = profile?.doctors[0]?.name ?? t('cp.fallbackDoctor')

  const initialGreeting = t('cp.reply.greeting', {
    name: firstName,
  })

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: nextId('msg'),
      author: 'companion',
      text: initialGreeting,
      language: lang,
    },
  ])
  const [draft, setDraft] = useState('')
  const [listening, setListening] = useState(false)
  const [ended, setEnded] = useState(false)
  const [endRequested, setEndRequested] = useState(false)
  const listeningTimer = useRef<number | null>(null)

  const companionReply = useCallback(
    (text: string) => {
      const intent = detectIntent(text)
      return t(INTENT_KEY[intent], {
        name: firstName,
        caregiver: caregiverName,
        doctor: doctorName,
      })
    },
    [t, firstName, caregiverName, doctorName],
  )

  function appendPair(userText: string, replyText: string) {
    setMessages((current) => [
      ...current,
      { id: nextId('msg'), author: 'user', text: userText, language: lang },
      { id: nextId('msg'), author: 'companion', text: replyText, language: lang },
    ])
  }

  function handleSend() {
    const text = draft.trim()
    if (!text || ended) return
    setDraft('')
    appendPair(text, companionReply(text))
  }

  function handleSpeak() {
    if (listening || ended) return
    setListening(true)
    notify(t('cp.listeningToast'))
    if (listeningTimer.current) window.clearTimeout(listeningTimer.current)
    listeningTimer.current = window.setTimeout(() => {
      const phrase = t(SPOKEN_KEYS[Math.floor(Math.random() * SPOKEN_KEYS.length)])
      appendPair(phrase, companionReply(phrase))
      setListening(false)
    }, 1600)
  }

  function handleRepeat() {
    notify(t('cp.repeatToast'))
  }

  function confirmEnd() {
    setEndRequested(false)
    setEnded(true)
    setDraft('')
    if (listeningTimer.current) window.clearTimeout(listeningTimer.current)
    setListening(false)
  }

  function restart() {
    setMessages([
      {
        id: nextId('msg'),
        author: 'companion',
        text: t('cp.reply.greeting', { name: firstName }),
        language: lang,
      },
    ])
    setEnded(false)
  }

  return (
    <div>
      <PageHeader title={t('cp.title')} subtitle={t('cp.subtitle')} />
      <ModeSwitch active="talk" />

      <div className="flex flex-col gap-6">
        <Banner tone="warning">{t('common.demoBanner')}</Banner>

        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[1.35rem] font-extrabold text-ink">{t('cp.modeTalk')}</h2>
              <SimulatedPill />
            </div>
            <ChatPanel
              messages={messages}
              draft={draft}
              onDraftChange={setDraft}
              onSend={handleSend}
              onSpeak={handleSpeak}
              onRepeat={handleRepeat}
              onEndRequest={() => setEndRequested(true)}
              onRestart={restart}
              listening={listening}
              ended={ended}
            />
          </Card>

          <div className="flex flex-col gap-5">
            <Card>
              <h2 className="mb-3 text-[1.2rem] font-extrabold text-ink">
                {t('cp.languageLabel')}
              </h2>
              <LanguageSwitcher />
              <p className="mt-3 text-[1rem] leading-relaxed text-muted">
                English · हिन्दी · বাংলা
              </p>
            </Card>

            <Banner tone="info">{t('cp.disclaimer')}</Banner>
          </div>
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
