import { Routes, Route, Navigate } from 'react-router-dom';
import { SessionProvider } from './context/SessionContext';
import OnboardingPage from './pages/OnboardingPage';
import TestimonialTypePage from './pages/TestimonialTypePage';
import SessionLinkPage from './pages/SessionLinkPage';
import CustomerInterviewPage from './pages/CustomerInterviewPage';
import MeetingPage from './pages/MeetingPage';
import ReviewPage from './pages/ReviewPage';
import ReelGenerationPage from './pages/ReelGenerationPage';
import BusinessLoginPage from './pages/BusinessLoginPage';
import BusinessDashboard from './pages/BusinessDashboard';
import ThankYouPage from './pages/ThankYouPage';
import './App.css';

function App() {
  return (
    <SessionProvider>
      <div className="app-container">
        <Routes>
          {/* Business Portal Routes */}
          <Route path="/business/login" element={<BusinessLoginPage />} />
          <Route path="/business/dashboard" element={<BusinessDashboard />} />

          {/* Step 1: Business description prompt (Business Only) */}
          <Route path="/" element={<OnboardingPage />} />

          {/* Step 2: Select testimonial type (video/audio) (Business Only) */}
          <Route path="/select-type" element={<TestimonialTypePage />} />

          {/* Step 3: Generate and share session link (Business Only) */}
          <Route path="/session-link" element={<SessionLinkPage />} />

          {/* Customer entry point: Access interview via shared link */}
          <Route path="/interview/:sessionId" element={<CustomerInterviewPage />} />

          {/* Step 4: Recording session with AI interview */}
          <Route path="/recording" element={<MeetingPage />} />

          {/* Customer completion page */}
          <Route path="/thank-you" element={<ThankYouPage />} />

          {/* Step 5: Review recording & select reel style (Business Only) */}
          <Route path="/review" element={<ReviewPage />} />

          {/* Step 6: Reel generation pipeline */}
          <Route path="/reel-generation" element={<ReelGenerationPage />} />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </SessionProvider>
  );
}

export default App;
