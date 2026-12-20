import { BrowserRouter, Navigate, Route, Routes, Link } from 'react-router-dom'
import { LanguageProvider } from './i18n/LanguageContext'
import { ToastProvider } from './state/ToastProvider'
import { AuthProvider } from './auth/AuthContext'
import { RedirectIfAuthenticated, RequireAuth } from './auth/RouteGuard'
import { AppStateProvider } from './state/AppState'
import { SetupDataProvider } from './state/SetupDataContext'
import { RoutineDataProvider } from './state/RoutineDataContext'
import { AppShell } from './components/layout/AppShell'
import { buttonStyles } from './components/ui/buttonStyles'
import { Card } from './components/ui/Card'
import { useLanguage } from './i18n/LanguageContext'
import { DashboardPage } from './features/dashboard/DashboardPage'
import { AppointmentsPage } from './features/appointments/AppointmentsPage'
import { AppointmentSetupPage } from './features/appointments/AppointmentSetupPage'
import { RoutinePage } from './features/routine/RoutinePage'
import { TaskManagerPage } from './features/routine/TaskManagerPage'
import { RoutineReportPage } from './features/routine/RoutineReportPage'
import { CompanionPage } from './features/companion/CompanionPage'
import { HelpModePage } from './features/companion/HelpModePage'
import { LoginPage } from './features/auth/LoginPage'
import { RegisterPage } from './features/auth/RegisterPage'
import { ProfilesPage } from './features/profiles/ProfilesPage'

function NotFoundPage() {
  const { t } = useLanguage()
  return (
    <Card className="flex flex-col items-start gap-4">
      <h1 className="text-[1.7rem] font-extrabold text-ink">{t('error.notFoundTitle')}</h1>
      <p className="text-[1.1rem] text-muted">{t('error.notFoundText')}</p>
      <Link to="/" className={buttonStyles('primary', 'lg')}>
        {t('nav.dashboard')}
      </Link>
    </Card>
  )
}

export default function App() {
  return (
    <LanguageProvider>
      <ToastProvider>
        <AuthProvider>
          <SetupDataProvider>
            {/* Routine data follows the selected profile (Stage 2, Q7). */}
            <RoutineDataProvider>
              <AppStateProvider>
                <BrowserRouter>
                  <Routes>
                    {/* Public: sign in / create account (redirect away when signed in). */}
                    <Route element={<RedirectIfAuthenticated />}>
                      <Route path="/login" element={<LoginPage />} />
                      <Route path="/register" element={<RegisterPage />} />
                    </Route>
                    {/* Protected: everything else requires a valid session. */}
                    <Route element={<RequireAuth />}>
                      <Route element={<AppShell />}>
                        <Route index element={<DashboardPage />} />
                        <Route path="profiles" element={<ProfilesPage />} />
                        <Route path="appointments" element={<AppointmentsPage />} />
                        <Route path="appointments/setup" element={<AppointmentSetupPage />} />
                        <Route path="routine" element={<RoutinePage />} />
                        <Route path="routine/tasks" element={<TaskManagerPage />} />
                        <Route path="routine/report" element={<RoutineReportPage />} />
                        <Route path="companion" element={<Navigate to="/companion/talk" replace />} />
                        <Route path="companion/talk" element={<CompanionPage />} />
                        <Route path="companion/help" element={<HelpModePage />} />
                        <Route path="*" element={<NotFoundPage />} />
                      </Route>
                    </Route>
                  </Routes>
                </BrowserRouter>
              </AppStateProvider>
            </RoutineDataProvider>
          </SetupDataProvider>
        </AuthProvider>
      </ToastProvider>
    </LanguageProvider>
  )
}
