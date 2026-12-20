import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  completeTask as apiCompleteTask,
  createTask as apiCreateTask,
  deleteTask as apiDeleteTask,
  fetchChecklist,
  undoCompletion as apiUndoCompletion,
  updateTask as apiUpdateTask,
} from '../api/routines'
import { sortChecklistTasks } from '../api/mappers'
import type { Checklist, ChecklistTask, TaskCreateInput, TaskUpdateInput } from '../api/types'
import { useSetupData } from './SetupDataContext'

/**
 * API-backed daily checklist (Phase 3 Stage 2, Q7).
 *
 * Mounted inside `SetupDataProvider` — it follows the explicitly selected
 * profile (`selectedProfileId`), so caregivers with several linked profiles
 * always see the checklist of the profile they chose on the Profiles page
 * (never a silent first-row pick), and elderly accounts see their own.
 *
 * Explicit states:
 * - `status` → idle (signed out / no profile selected) / loading / error / ready
 *
 * The loaded checklist is tagged with the profile id it belongs to, so a
 * slow response can never surface data for a previously selected profile,
 * and effects never reset state synchronously.
 *
 * Mutations are server-confirmed (Q8): the local list is patched only from
 * what the API actually returned — never optimistically. Failures are
 * thrown to the caller, which shows them; this context never toasts.
 */

export type RoutineStatus = 'idle' | 'loading' | 'error' | 'ready'

/** A fetched checklist plus the profile it belongs to. */
interface TaggedChecklist {
  id: number
  value: Checklist
}

interface RoutineDataValue {
  /** Loading state of the checklist for the selected profile. */
  status: RoutineStatus
  /** Why the checklist failed to load (null when fine / not attempted). */
  loadError: unknown
  /** The selected profile's checklist (null until first successful load). */
  checklist: Checklist | null
  /** Re-fetch the checklist (retry buttons; clears a previous failure). */
  reload: () => void
  /** Create a task on the selected profile's checklist (throws on failure). */
  createTask: (input: TaskCreateInput) => Promise<void>
  /** Update a task (throws on failure). */
  updateTask: (taskId: number, input: TaskUpdateInput) => Promise<void>
  /** Hard-delete a task with its completion history (throws on failure). */
  deleteTask: (taskId: number) => Promise<void>
  /** Self-report a task complete for the elder's local day (throws on failure). */
  completeTask: (taskId: number) => Promise<void>
  /** Undo today's completion of a task (throws on failure). */
  undoCompletion: (taskId: number) => Promise<void>
}

const RoutineDataContext = createContext<RoutineDataValue | null>(null)

/** Both backend counts are derivable from the active-task list we hold. */
function recount(tasks: ChecklistTask[]): Pick<Checklist, 'completedCount' | 'activeCount'> {
  return {
    completedCount: tasks.filter((task) => task.completed).length,
    activeCount: tasks.length,
  }
}

export function RoutineDataProvider({ children }: { children: ReactNode }) {
  const { selectedProfileId } = useSetupData()

  // --- checklist (tagged with the profile it was fetched for) --------------
  const [checklistData, setChecklistData] = useState<TaggedChecklist | null>(null)
  const [checklistFailure, setChecklistFailure] = useState<{ id: number; value: unknown } | null>(
    null,
  )
  const [loadKey, setLoadKey] = useState(0)

  useEffect(() => {
    if (selectedProfileId === null) return
    const forProfile = selectedProfileId
    let cancelled = false
    // No `day` parameter: the backend resolves the elderly person's local
    // date and echoes it back as `date` (never the browser's clock).
    fetchChecklist(forProfile)
      .then((checklist) => {
        if (!cancelled) {
          setChecklistData({ id: forProfile, value: checklist })
          setChecklistFailure(null)
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) setChecklistFailure({ id: forProfile, value: error })
      })
    return () => {
      cancelled = true
    }
  }, [selectedProfileId, loadKey])

  const checklistLoaded =
    checklistData !== null && selectedProfileId !== null && checklistData.id === selectedProfileId
  const checklistFailed =
    checklistFailure !== null &&
    selectedProfileId !== null &&
    checklistFailure.id === selectedProfileId

  const status: RoutineStatus =
    selectedProfileId === null
      ? 'idle'
      : checklistLoaded
        ? 'ready'
        : checklistFailed
          ? 'error'
          : 'loading'
  const loadError = checklistFailed ? checklistFailure.value : null

  const reload = useCallback(() => {
    // Clearing the failure in the event handler gives retry buttons
    // immediate "loading" feedback before the refetch resolves.
    setChecklistFailure(null)
    setLoadKey((key) => key + 1)
  }, [])

  // --- server-confirmed mutations -----------------------------------------

  /**
   * Apply a patch only to the checklist of the profile the action ran for;
   * if the user has since switched profiles the response is discarded (the
   * freshly selected profile's own fetch owns the state).
   */
  const patchForProfile = useCallback(
    (forProfile: number, updater: (current: Checklist) => Checklist) => {
      setChecklistData((current) =>
        current !== null && current.id === forProfile
          ? { id: forProfile, value: updater(current.value) }
          : current,
      )
    },
    [],
  )

  const createTask = useCallback(
    async (input: TaskCreateInput) => {
      if (selectedProfileId === null) throw new Error('No elderly profile is selected')
      const forProfile = selectedProfileId
      const created = await apiCreateTask(forProfile, input)
      patchForProfile(forProfile, (current) => {
        const tasks = sortChecklistTasks([...current.tasks, created])
        return { ...current, tasks, ...recount(tasks) }
      })
    },
    [selectedProfileId, patchForProfile],
  )

  const updateTask = useCallback(
    async (taskId: number, input: TaskUpdateInput) => {
      if (selectedProfileId === null) throw new Error('No elderly profile is selected')
      const forProfile = selectedProfileId
      const updated = await apiUpdateTask(taskId, input)
      patchForProfile(forProfile, (current) => {
        const tasks = sortChecklistTasks(
          current.tasks.map((task) => (task.id === updated.id ? updated : task)),
        )
        return { ...current, tasks, ...recount(tasks) }
      })
    },
    [selectedProfileId, patchForProfile],
  )

  const deleteTask = useCallback(
    async (taskId: number) => {
      if (selectedProfileId === null) throw new Error('No elderly profile is selected')
      const forProfile = selectedProfileId
      await apiDeleteTask(taskId)
      patchForProfile(forProfile, (current) => {
        const tasks = current.tasks.filter((task) => task.id !== taskId)
        return { ...current, tasks, ...recount(tasks) }
      })
    },
    [selectedProfileId, patchForProfile],
  )

  const completeTask = useCallback(
    async (taskId: number) => {
      if (selectedProfileId === null) throw new Error('No elderly profile is selected')
      const forProfile = selectedProfileId
      const result = await apiCompleteTask(taskId)
      const completion = result.completion
      if (completion === null) {
        // Defensive: the server accepted the tap but sent no record back —
        // refetch rather than guess at state (still not optimistic).
        reload()
        return
      }
      patchForProfile(forProfile, (current) => {
        const tasks = current.tasks.map((task) =>
          task.id === result.taskId ? { ...task, completed: true, completion } : task,
        )
        return { ...current, tasks, ...recount(tasks) }
      })
    },
    [selectedProfileId, patchForProfile, reload],
  )

  const undoCompletion = useCallback(
    async (taskId: number) => {
      if (selectedProfileId === null) throw new Error('No elderly profile is selected')
      const forProfile = selectedProfileId
      const result = await apiUndoCompletion(taskId)
      patchForProfile(forProfile, (current) => {
        const tasks = current.tasks.map((task) =>
          task.id === result.taskId ? { ...task, completed: false, completion: null } : task,
        )
        return { ...current, tasks, ...recount(tasks) }
      })
    },
    [selectedProfileId, patchForProfile],
  )

  const value = useMemo<RoutineDataValue>(
    () => ({
      status,
      loadError,
      checklist: checklistLoaded ? checklistData.value : null,
      reload,
      createTask,
      updateTask,
      deleteTask,
      completeTask,
      undoCompletion,
    }),
    [
      status,
      loadError,
      checklistLoaded,
      checklistData,
      reload,
      createTask,
      updateTask,
      deleteTask,
      completeTask,
      undoCompletion,
    ],
  )

  return <RoutineDataContext.Provider value={value}>{children}</RoutineDataContext.Provider>
}

// oxlint-disable-next-line react/only-export-components -- context hook belongs with its provider
export function useRoutineData(): RoutineDataValue {
  const ctx = useContext(RoutineDataContext)
  if (!ctx) throw new Error('useRoutineData must be used inside <RoutineDataProvider>')
  return ctx
}
