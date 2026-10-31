import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  mockCaregiver,
  mockCompletions,
  mockCycle,
  mockDoctor,
  mockProfile,
  mockSchedule,
  mockTasks,
} from '../data/mockData'
import type {
  AppointmentCycle,
  CaregiverContact,
  CycleStage,
  DailyTask,
  DoctorContact,
  ElderlyProfile,
  RecurringSchedule,
} from '../data/types'

/** Everything below is in-memory demo state. Nothing is persisted or sent anywhere. */

interface SetupValues {
  profile: ElderlyProfile
  caregiver: CaregiverContact
  doctor: DoctorContact
  schedule: RecurringSchedule
}

interface AppStateValue extends SetupValues {
  saveSetup: (values: SetupValues) => void
  cycle: AppointmentCycle
  setCycleStage: (stage: CycleStage) => void
  nudgeCaregiver: () => void
  simulateDoctorReply: () => void
  restartCycle: () => void
  tasks: DailyTask[]
  addTask: (task: Omit<DailyTask, 'id'>) => void
  updateTask: (id: string, task: Omit<DailyTask, 'id'>) => void
  removeTask: (id: string) => void
  completions: Record<string, string>
  toggleCompletion: (taskId: string) => void
  resetDay: () => void
}

const AppStateContext = createContext<AppStateValue | null>(null)

const REPLY_TEXT =
  'Dear Anita, thank you for the request. Ramesh Patel can be seen on Saturday, 5 December 2026 at 10:30 am. Please bring the last blood-pressure readings. — City Heart Clinic (demo reply)'

const clock = () => new Date().toISOString()

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [setup, setSetup] = useState<SetupValues>({
    profile: mockProfile,
    caregiver: mockCaregiver,
    doctor: mockDoctor,
    schedule: mockSchedule,
  })
  const [cycle, setCycle] = useState<AppointmentCycle>(mockCycle)
  const [tasks, setTasks] = useState<DailyTask[]>(mockTasks)
  const [completions, setCompletions] = useState<Record<string, string>>(mockCompletions)

  const saveSetup = useCallback((values: SetupValues) => {
    setSetup(values)
  }, [])

  const appendLog = (
    current: AppointmentCycle,
    entry: Omit<AppointmentCycle['log'][number], 'id'>,
  ): AppointmentCycle => ({
    ...current,
    log: [...current.log, { ...entry, id: `log-${current.log.length + 1}-${Date.now()}` }],
  })

  const setCycleStage = useCallback((stage: CycleStage) => {
    setCycle((current) => {
      let next: AppointmentCycle = { ...current, stage }

      if (stage === 'day3Question' && current.stage === 'day1Reminder') {
        next = appendLog(next, {
          day: 'Day 3 — today',
          title: 'No booking recorded yet (simulated)',
          detail: 'The elderly person is now asked one Yes / No question. Nothing is sent automatically.',
          tone: 'warning',
        })
      }
      if (stage === 'requestSent' && !current.elderlyAnswered) {
        next.elderlyAnswered = true
        next = appendLog(next, {
          day: 'Day 3 — today',
          title: 'Elderly person said Yes (simulated)',
          detail: `The prepared request email was sent to ${current.draft.to}. This is a REQUEST, not a confirmed appointment.`,
          tone: 'info',
        })
      }
      if (stage === 'requestDeclined' && !current.elderlyAnswered) {
        next.elderlyAnswered = true
        next = appendLog(next, {
          day: 'Day 3 — today',
          title: 'Elderly person said No (simulated)',
          detail: 'Nothing was sent to the doctor. The caregiver has been informed.',
          tone: 'warning',
        })
      }
      if (stage === 'elderlyNoResponse') {
        next = appendLog(next, {
          day: 'Day 3 — later',
          title: 'No answer from the elderly person (simulated)',
          detail: 'The caregiver was informed. The question stays open — nothing is sent without an answer.',
          tone: 'danger',
        })
      }
      if (stage === 'awaitingDoctorReply') {
        next = appendLog(next, {
          day: 'Day 3 — later',
          title: 'Doctor has not replied yet (simulated)',
          detail: 'The visit stays “awaiting reply”. The family is nudged; it is never marked as booked.',
          tone: 'warning',
        })
      }
      if (stage === 'confirmed') {
        next.doctorReply = REPLY_TEXT
        next = appendLog(next, {
          day: 'Day 4 — today',
          title: 'Doctor replied and confirmed (simulated)',
          detail: 'The family has been notified. Only now is the visit treated as confirmed.',
          tone: 'success',
        })
      }
      if (stage === 'bookedDirectly') {
        next.elderlyAnswered = true
        next = appendLog(next, {
          day: 'Day 2 — today',
          title: 'Caregiver recorded a booking (simulated)',
          detail: 'The request-email steps are skipped for this cycle.',
          tone: 'success',
        })
      }
      if (stage === 'day1Reminder' && current.stage !== 'day1Reminder') {
        next.elderlyAnswered = false
        next.doctorReply = undefined
        next.log = [
          {
            id: `log-reset-${Date.now()}`,
            day: 'Day 1 — today',
            title: 'New cycle started (simulated)',
            detail: 'Reminder sent to the caregiver and a fresh email draft prepared.',
            tone: 'info',
          },
        ]
      }
      return next
    })
  }, [])

  const nudgeCaregiver = useCallback(() => {
    setCycle((current) =>
      appendLog(current, {
        day: 'Today',
        title: 'Caregiver nudged about the missing reply (simulated)',
        detail: 'A reminder was prepared for the caregiver to follow up with the clinic.',
        tone: 'info',
      }),
    )
  }, [])

  const simulateDoctorReply = useCallback(() => {
    setCycleStage('confirmed')
  }, [setCycleStage])

  const restartCycle = useCallback(() => {
    setCycleStage('day1Reminder')
  }, [setCycleStage])

  const addTask = useCallback((task: Omit<DailyTask, 'id'>) => {
    setTasks((current) => [...current, { ...task, id: `task-${Date.now()}` }])
  }, [])

  const updateTask = useCallback((id: string, task: Omit<DailyTask, 'id'>) => {
    setTasks((current) => current.map((item) => (item.id === id ? { ...task, id } : item)))
  }, [])

  const removeTask = useCallback((id: string) => {
    setTasks((current) => current.filter((item) => item.id !== id))
    setCompletions((current) => {
      if (!(id in current)) return current
      const next = { ...current }
      delete next[id]
      return next
    })
  }, [])

  const toggleCompletion = useCallback((taskId: string) => {
    setCompletions((current) => {
      const next = { ...current }
      if (next[taskId]) delete next[taskId]
      else next[taskId] = clock()
      return next
    })
  }, [])

  const resetDay = useCallback(() => setCompletions({}), [])

  const value = useMemo<AppStateValue>(
    () => ({
      ...setup,
      saveSetup,
      cycle,
      setCycleStage,
      nudgeCaregiver,
      simulateDoctorReply,
      restartCycle,
      tasks,
      addTask,
      updateTask,
      removeTask,
      completions,
      toggleCompletion,
      resetDay,
    }),
    [
      setup,
      saveSetup,
      cycle,
      setCycleStage,
      nudgeCaregiver,
      simulateDoctorReply,
      restartCycle,
      tasks,
      addTask,
      updateTask,
      removeTask,
      completions,
      toggleCompletion,
      resetDay,
    ],
  )

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>
}

// oxlint-disable-next-line react/only-export-components -- context hook belongs with its provider
export function useAppState(): AppStateValue {
  const ctx = useContext(AppStateContext)
  if (!ctx) throw new Error('useAppState must be used inside <AppStateProvider>')
  return ctx
}
