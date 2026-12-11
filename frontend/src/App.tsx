import { HashRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Shell } from "./components/Shell";
import { I18nProvider, useI18n } from "./i18n";
import { AppProvider, useApp } from "./state/AppContext";
import { AboutMe } from "./screens/AboutMe";
import { Dashboard } from "./screens/Dashboard";
import { History } from "./screens/History";
import { NotFound } from "./screens/NotFound";
import { Ideas } from "./screens/Ideas";
import { Onboarding } from "./screens/Onboarding";
import { Portfolio } from "./screens/Portfolio";
import { Projects } from "./screens/Projects";
import { Report } from "./screens/Report";
import { Run } from "./screens/Run";
import { Settings } from "./screens/Settings";

function Gate() {
  const { ready, settings } = useApp();
  const location = useLocation();
  // A language switch re-renders everything below: the screens are created here.
  useI18n();
  if (!ready) return null;
  // First run → onboarding (re-runnable from Settings).
  if (!settings.onboarded && location.pathname !== "/welcome") {
    return <Navigate to="/welcome" replace />;
  }
  return (
    <Routes>
      <Route path="/welcome" element={<Onboarding />} />
      <Route element={<Shell />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/projects" element={<Projects />} />
        <Route path="/projects/:id" element={<Report />} />
        <Route path="/projects/:id/history" element={<History />} />
        <Route path="/portfolio" element={<Portfolio />} />
        <Route path="/run" element={<Run />} />
        <Route path="/about-me" element={<AboutMe />} />
        <Route path="/ideas" element={<Ideas />} />
        <Route path="/settings" element={<Settings />} />
        {/* Unknown route keeps the shell so the user can see where they are. */}
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  // Inside AppProvider so the crash screen still gets the theme and density the
  // provider stamps on <html>, and so app state survives the "back to
  // dashboard" recovery; inside the router so that recovery can change route.
  // The trade-off: a throw from AppProvider or HashRouter itself is above the
  // boundary and still white-screens (it is logged by the window handlers).
  return (
    <I18nProvider>
      <AppProvider>
        <HashRouter>
          <ErrorBoundary>
            <Gate />
          </ErrorBoundary>
        </HashRouter>
      </AppProvider>
    </I18nProvider>
  );
}
