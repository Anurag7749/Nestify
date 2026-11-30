import { Routes, Route, Navigate } from 'react-router-dom';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import RecoveryPage from './pages/RecoveryPage';
import { ProtectedRoute } from './components/ProtectedRoute';
import OnboardingPage from './pages/OnboardingPage';
import DiscoverPage from './pages/DiscoverPage';
import ConnectionsPage from './pages/ConnectionsPage';
import ChatPage from './pages/ChatPage';
import GroupsPage from './pages/GroupsPage';
import ReportPage from './pages/ReportPage';

/**
 * Root App component.
 * Protected routes will be expanded in later stages:
 *   Stage 3 — /onboarding, /profile
 *   Stage 4 — /discover
 *   Stage 5 — /connections, /messages/:id
 *   Stage 6 — /groups, /reports
 */
export default function App() {
  return (
    <Routes>
      {/* Public routes */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/recover" element={<RecoveryPage />} />

      {/* Protected routes — shell for now, expanded in Stage 3+ */}
      <Route element={<ProtectedRoute />}>
        <Route path="/onboarding" element={<OnboardingPage />} />
        <Route path="/discover" element={<DiscoverPage />} />
        <Route path="/connections" element={<ConnectionsPage />} />
        <Route path="/messages/:connectionId" element={<ChatPage />} />
        <Route path="/groups" element={<GroupsPage />} />
        <Route path="/report" element={<ReportPage />} />
      </Route>

      {/* Default redirect */}
      <Route path="/" element={<Navigate to="/discover" replace />} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
