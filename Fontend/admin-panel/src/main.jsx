import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { store } from './app/store'
import AppLayout from './components/layout/AppLayout'
import LoginPage from './features/auth/LoginPage'
import RegisterPage from './features/auth/RegisterPage'
import RequireAuth from './features/auth/RequireAuth'
import DashboardPage from './features/dashboard/DashboardPage'
import CurrentActionsPage from './features/current-actions/CurrentActionsPage'
import RequestsPage from './features/requests/RequestsPage'
import RequestDetailPage from './features/requests/RequestDetailPage'
import TasksPage from './features/tasks/TasksPage'
import TaskDetailPage from './features/tasks/TaskDetailPage'
import WorkLogsPage from './features/worklogs/WorkLogsPage'
import ReportsPage from './features/reports/ReportsPage'
import PositionsPage from './features/positions/PositionsPage'
import OrgUnitsPage from './features/org-units/OrgUnitsPage'
import SkillsPage from './features/skills/SkillsPage'
import UsersPage from './features/users/UsersPage'
import UserDetailPage from './features/users/UserDetailPage'
import TeamsPage from './features/teams/TeamsPage'
import ServiceCatalogPage from './features/catalog/ServiceCatalogPage'
import RolesPage from './features/roles/RolesPage'
import './styles/fonts.css'
import './styles/main.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Provider store={store}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route
            element={
              <RequireAuth>
                <AppLayout />
              </RequireAuth>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="current-actions" element={<CurrentActionsPage />} />
            <Route path="requests" element={<RequestsPage />} />
            <Route path="requests/:id" element={<RequestDetailPage />} />
            <Route path="tasks" element={<TasksPage />} />
            <Route path="tasks/:id" element={<TaskDetailPage />} />
            <Route path="work-logs" element={<WorkLogsPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="positions" element={<PositionsPage />} />
            <Route path="org-units" element={<OrgUnitsPage />} />
            <Route path="skills" element={<SkillsPage />} />
            <Route path="users" element={<UsersPage />} />
            <Route path="users/:id" element={<UserDetailPage />} />
            <Route path="roles" element={<RolesPage />} />
            <Route path="teams" element={<TeamsPage />} />
            <Route path="service-catalog" element={<ServiceCatalogPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </Provider>
  </StrictMode>,
)
