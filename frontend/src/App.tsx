import { HashRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Shell } from "./components/Shell";
import { AppProvider, useApp } from "./state/AppContext";
import { AboutMe } from "./screens/AboutMe";
import { Dashboard } from "./screens/Dashboard";
import { History } from "./screens/History";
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
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AppProvider>
      <HashRouter>
        <Gate />
      </HashRouter>
    </AppProvider>
  );
}
