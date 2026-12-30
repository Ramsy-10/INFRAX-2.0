import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ChatbotWidget } from './components/ChatbotWidget';
import { CustomCursor } from './components/CustomCursor';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { LoadingScreen } from './components/LoadingScreen';
import { Navbar } from './components/Navbar';
import { SiteDataProvider } from './context/SiteDataContext';
import { AdminRoute } from './pages/admin/AdminRoute';
import { CompetitionDetailPage } from './pages/CompetitionDetailPage';
import { CompetitionsPage } from './pages/CompetitionsPage';
import { ContactPage } from './pages/ContactPage';
import { FrameforwardPage } from './pages/FrameforwardPage';
import { HomePage } from './pages/HomePage';
import { InterSchoolCompetitionsPage } from './pages/InterSchoolCompetitionsPage';
import { IntraSchoolCompetitionsPage } from './pages/IntraSchoolCompetitionsPage';
import { RegistrationPage } from './pages/RegistrationPage';
import { TimelinePage } from './pages/TimelinePage';
import { VotingPage } from './pages/VotingPage';
import { WorkshopsPage } from './pages/WorkshopsPage';

function AppLayout() {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin');
  const hidePublicChrome = isAdminRoute;

  return (
    <div className="flex min-h-screen flex-col bg-[#080A09] text-white">
      <LoadingScreen />
      <CustomCursor />
      {!hidePublicChrome && <Navbar />}
      <div className="flex-1">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/about" element={<Navigate to="/" replace />} />
          <Route path="/competitions" element={<CompetitionsPage />} />
          <Route path="/competitions/inter-school" element={<InterSchoolCompetitionsPage />} />
          <Route path="/competitions/intra-school" element={<IntraSchoolCompetitionsPage />} />
          <Route path="/competitions/:slug" element={<CompetitionDetailPage />} />
          <Route path="/workshops" element={<WorkshopsPage />} />
          <Route path="/frameforward" element={<FrameforwardPage />} />
          <Route path="/register" element={<RegistrationPage />} />
          <Route path="/timeline" element={<TimelinePage />} />
          <Route path="/vote" element={<VotingPage />} />
          <Route path="/voting" element={<VotingPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/admin" element={<AdminRoute />} />
          <Route path="/admin/*" element={<Navigate to="/admin" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
      {!hidePublicChrome && <Footer />}
      {!isAdminRoute && <ChatbotWidget />}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SiteDataProvider>
        <BrowserRouter>
          <AppLayout />
        </BrowserRouter>
      </SiteDataProvider>
    </ErrorBoundary>
  );
}
