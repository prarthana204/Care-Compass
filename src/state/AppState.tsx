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
import { isValidTransition } from '../data/cycleTransitions'
import { DEMO_VISIT_DATE_LABEL, DEMO_VISIT_TIME } from '../config/app'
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

const REPLY_TEXT = `Dear Anita, thank you for the request. Ramesh Patel can be seen on ${DEMO_VISIT_DATE_LABEL} at ${DEMO_VISIT_TIME} am. Please bring the last blood-pressure readings. — City Heart Clinic (demo reply)`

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
      // Same stage = nothing to do; anything not allowed by the rules is ignored.
      if (current.stage === stage) return current
      if (!isValidTransition(current.stage, stage)) {
        if (import.meta.env.DEV) {
          console.warn(
            `[appointment agent] blocked invalid transition: ${current.stage} -> ${stage}`,
          )
        }
        return current
      }

      let next: AppointmentCycle = { ...current, stage }

      if (stage === 'day3Question' && current.stage === 'day1Reminder') {
        next = appendLog(next, {
          dayKey: 'ap.log.day3Now',
          titleKey: 'ap.log.title3NoBooking',
          detailKey: 'ap.log.detail3NoBooking',
          tone: 'warning',
        })
      }
      if (stage === 'requestSent' && !current.elderlyAnswered) {
        next.elderlyAnswered = true
        next = appendLog(next, {
          dayKey: 'ap.log.day3Now',
          titleKey: 'ap.log.titleYes',
          detailKey: 'ap.log.detailYes',
          vars: { doctor: current.draft.to },
          tone: 'info',
        })
      }
      if (stage === 'requestDeclined' && !current.elderlyAnswered) {
        next.elderlyAnswered = true
        next = appendLog(next, {
          dayKey: 'ap.log.day3Now',
          titleKey: 'ap.log.titleNo',
          detailKey: 'ap.log.detailNo',
          tone: 'warning',
        })
      }
      if (stage === 'elderlyNoResponse') {
        next = appendLog(next, {
          dayKey: 'ap.log.day3Later',
          titleKey: 'ap.log.titleElderlyNoResponse',
          detailKey: 'ap.log.detailElderlyNoResponse',
          tone: 'danger',
        })
      }
      if (stage === 'awaitingDoctorReply') {
        next = appendLog(next, {
          dayKey: 'ap.log.day3Later',
          titleKey: 'ap.log.titleNoDoctorReply',
          detailKey: 'ap.log.detailNoDoctorReply',
          tone: 'warning',
        })
      }
      if (stage === 'confirmed') {
        next.doctorReply = REPLY_TEXT
        next = appendLog(next, {
          dayKey: 'ap.log.day4',
          titleKey: 'ap.log.titleConfirmed',
          detailKey: 'ap.log.detailConfirmed',
          tone: 'success',
        })
      }
      if (stage === 'bookedDirectly') {
        next.elderlyAnswered = true
        next = appendLog(next, {
          dayKey: 'ap.log.day2',
          titleKey: 'ap.log.titleBookedDirectly',
          detailKey: 'ap.log.detailBookedDirectly',
          tone: 'success',
        })
      }
      if (stage === 'day1Reminder' && current.stage !== 'day1Reminder') {
        next.elderlyAnswered = false
        next.doctorReply = undefined
        next.log = [
          {
            id: `log-reset-${Date.now()}`,
            dayKey: 'ap.log.day1Now',
            titleKey: 'ap.log.titleNewCycle',
            detailKey: 'ap.log.detailNewCycle',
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
        dayKey: 'ap.log.today',
        titleKey: 'ap.log.titleNudge',
        detailKey: 'ap.log.detailNudge',
        tone: 'info',
      }),
    )
  }, [])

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
