// Mounts a screen inside the real Shell, on a memory router — the same tree
// App.tsx builds, minus the onboarding Gate (fixtures are already onboarded).
// Screens are audited in the chrome they actually ship in: rail, top bar,
// toast region and landmarks all take part in the axe run.

import { render, type RenderResult } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { Shell } from "../components/Shell";
import { I18nProvider } from "../i18n";
import { AboutMe } from "../screens/AboutMe";
import { Dashboard } from "../screens/Dashboard";
import { History } from "../screens/History";
import { Ideas } from "../screens/Ideas";
import { NotFound } from "../screens/NotFound";
import { Onboarding } from "../screens/Onboarding";
import { Portfolio } from "../screens/Portfolio";
import { Projects } from "../screens/Projects";
import { Report } from "../screens/Report";
import { Run } from "../screens/Run";
import { Settings } from "../screens/Settings";
import { AppProvider } from "../state/AppContext";

export function renderScreen(route: string): RenderResult {
  return render(
    <I18nProvider>
    <AppProvider>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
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
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AppProvider>
    </I18nProvider>,
  );
}

/** Onboarding renders outside the Shell (App.tsx routes it before the Gate),
 *  so it gets its own mount rather than an Outlet. */
export function renderOnboarding(): RenderResult {
  return render(
    <I18nProvider>
    <AppProvider>
      <MemoryRouter initialEntries={["/welcome"]}>
        <Routes>
          <Route path="/welcome" element={<Onboarding />} />
        </Routes>
      </MemoryRouter>
    </AppProvider>
    </I18nProvider>,
  );
}
