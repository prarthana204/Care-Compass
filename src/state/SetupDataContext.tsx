import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { fetchProfiles } from '../api/profiles'
import { fetchSchedules } from '../api/schedules'
import type { ElderlyProfileDetail, ScheduleDetail } from '../api/types'
import { useAuth } from '../auth/AuthContext'

/**
 * API-backed setup data (Phase 3 Stage 1, D4 — Option A).
 *
 * A dedicated context for the *real* profile / schedule data served by the
 * backend. It deliberately does NOT share state with the mock `AppState`
 * (cycles, tasks and completions stay demo data until their own stages).
 *
 * Profile selection (multi-profile requirement):
 * - elderly accounts always use their own profile (the API only ever
 *   returns that one profile),
 * - caregiver accounts may have several linked profiles, so the selected
 *   id must be chosen explicitly on the Profiles page; it is persisted in
 *   localStorage (`care-selected-profile`) and re-validated against the
 *   freshly fetched list on every load — a stale/foreign id simply means
 *   "nothing selected" rather than silently falling back to the first row.
 *
 * Explicit states:
 * - `status`          → profiles: idle (signed out) / loading / error / ready
 * - `schedulesStatus` → schedules for the selected profile: idle (no
 *   selection) / loading / error / ready
 *
 * Loaded results are tagged with the account (profiles) or profile
 * (schedules) they belong to, so a slow response can never surface data
 * for the wrong account or the previously selected profile, and effects
 * never need to reset state synchronously.
 */

const SELECTED_PROFILE_KEY = 'care-selected-profile'

export type SetupStatus = 'idle' | 'loading' | 'error' | 'ready'
export type SchedulesStatus = 'idle' | 'loading' | 'error' | 'ready'

/** A fetched result plus the id it belongs to (account for profiles). */
interface Tagged<Result> {
  id: number
  value: Result
}

interface SetupDataValue {
  /** Loading state of the profiles list (the foundation of setup data). */
  status: SetupStatus
  /** Why the profiles list failed to load (null when fine / not attempted). */
  loadError: unknown
  /** Every elderly profile the signed-in account may access ([] before load). */
  profiles: ElderlyProfileDetail[]
  /** Explicitly selected profile id (null = none selected / not loaded). */
  selectedProfileId: number | null
  /** The selected profile, or null when there is no valid selection. */
  profile: ElderlyProfileDetail | null
  /** Recurring schedules of the selected profile ([] when none / not loaded). */
  schedules: ScheduleDetail[]
  /** Loading state of the schedules list. */
  schedulesStatus: SchedulesStatus
  /** Why the schedules list failed to load (null when fine / not attempted). */
  schedulesError: unknown
  /** Re-fetch profiles and schedules (used by retry buttons and after saves). */
  reload: () => void
  /** Explicitly choose which linked profile the app should use (caregivers). */
  selectProfile: (profileId: number) => void
}

const SetupDataContext = createContext<SetupDataValue | null>(null)

function readStoredSelection(): number | null {
  try {
    const raw = window.localStorage.getItem(SELECTED_PROFILE_KEY)
    if (raw === null) return null
    const id = Number(raw)
    return Number.isInteger(id) ? id : null
  } catch {
    return null // storage unavailable — selection simply does not persist
  }
}

function writeStoredSelection(profileId: number): void {
  try {
    window.localStorage.setItem(SELECTED_PROFILE_KEY, String(profileId))
  } catch {
    /* ignore — the choice then only lives for this session */
  }
}

export function SetupDataProvider({ children }: { children: ReactNode }) {
  const { status: authStatus, user } = useAuth()
  const userId = user?.id ?? null

  // --- profiles (tagged with the account they were fetched for) ------------
  const [profilesData, setProfilesData] = useState<Tagged<ElderlyProfileDetail[]> | null>(null)
  const [profilesFailure, setProfilesFailure] = useState<Tagged<unknown> | null>(null)
  const [loadKey, setLoadKey] = useState(0)

  useEffect(() => {
    if (authStatus !== 'authenticated' || userId === null) return
    const forUser = userId
    let cancelled = false
    fetchProfiles()
      .then((list) => {
        if (!cancelled) {
          setProfilesData({ id: forUser, value: list })
          setProfilesFailure(null)
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) setProfilesFailure({ id: forUser, value: error })
      })
    return () => {
      cancelled = true
    }
  }, [authStatus, userId, loadKey])

  const profilesLoaded = profilesData !== null && userId !== null && profilesData.id === userId
  const profilesFailed = profilesFailure !== null && userId !== null && profilesFailure.id === userId
  // Stable identity (empty array is cached) so consumers do not re-render.
  const loadedProfiles = useMemo(
    () => (profilesLoaded ? profilesData.value : []),
    [profilesLoaded, profilesData],
  )

  const status: SetupStatus =
    authStatus !== 'authenticated' || userId === null
      ? 'idle'
      : profilesLoaded
        ? 'ready'
        : profilesFailed
          ? 'error'
          : 'loading'
  const loadError = profilesFailed ? profilesFailure.value : null

  // --- explicit profile selection -----------------------------------------
  const [storedSelection, setStoredSelection] = useState<number | null>(() => readStoredSelection())

  const selectedProfileId = useMemo(() => {
    if (user === null || !profilesLoaded) return null
    // Elderly users only ever have their own profile — always use it.
    if (user.role === 'elderly') return loadedProfiles[0]?.id ?? null
    // Caregivers: honour only an explicit choice that is still accessible.
    if (storedSelection !== null && loadedProfiles.some((item) => item.id === storedSelection)) {
      return storedSelection
    }
    return null
  }, [user, profilesLoaded, loadedProfiles, storedSelection])

  const profile = useMemo(
    () =>
      selectedProfileId !== null
        ? (loadedProfiles.find((item) => item.id === selectedProfileId) ?? null)
        : null,
    [loadedProfiles, selectedProfileId],
  )

  const selectProfile = useCallback((profileId: number) => {
    setStoredSelection(profileId)
    writeStoredSelection(profileId)
  }, [])

  // --- schedules of the selected profile (tagged with their profile id) ----
  const [schedulesData, setSchedulesData] = useState<Tagged<ScheduleDetail[]> | null>(null)
  const [schedulesFailure, setSchedulesFailure] = useState<Tagged<unknown> | null>(null)
  const [schedulesKey, setSchedulesKey] = useState(0)

  useEffect(() => {
    if (selectedProfileId === null) return
    const forProfile = selectedProfileId
    let cancelled = false
    fetchSchedules(forProfile)
      .then((list) => {
        if (!cancelled) {
          setSchedulesData({ id: forProfile, value: list })
          setSchedulesFailure(null)
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) setSchedulesFailure({ id: forProfile, value: error })
      })
    return () => {
      cancelled = true
    }
  }, [selectedProfileId, schedulesKey])

  const schedulesLoaded =
    schedulesData !== null && selectedProfileId !== null && schedulesData.id === selectedProfileId
  const schedulesFailed =
    schedulesFailure !== null &&
    selectedProfileId !== null &&
    schedulesFailure.id === selectedProfileId

  const schedulesStatus: SchedulesStatus =
    selectedProfileId === null
      ? 'idle'
      : schedulesLoaded
        ? 'ready'
        : schedulesFailed
          ? 'error'
          : 'loading'
  const schedulesError = schedulesFailed ? schedulesFailure.value : null

  const reload = useCallback(() => {
    // Clearing failures here (an event handler) gives retry buttons
    // immediate "loading" feedback before the refetch resolves.
    setProfilesFailure(null)
    setSchedulesFailure(null)
    setLoadKey((key) => key + 1)
    setSchedulesKey((key) => key + 1)
  }, [])

  const value = useMemo<SetupDataValue>(
    () => ({
      status,
      loadError,
      profiles: loadedProfiles,
      selectedProfileId,
      profile,
      schedules: schedulesLoaded ? schedulesData.value : [],
      schedulesStatus,
      schedulesError,
      reload,
      selectProfile,
    }),
    [
      status,
      loadError,
      loadedProfiles,
      selectedProfileId,
      profile,
      schedulesLoaded,
      schedulesData,
      schedulesStatus,
      schedulesError,
      reload,
      selectProfile,
    ],
  )

  return <SetupDataContext.Provider value={value}>{children}</SetupDataContext.Provider>
}

// oxlint-disable-next-line react/only-export-components -- context hook belongs with its provider
export function useSetupData(): SetupDataValue {
  const ctx = useContext(SetupDataContext)
  if (!ctx) throw new Error('useSetupData must be used inside <SetupDataProvider>')
  return ctx
}
