// Legal page behavior (privacy.html). The page is prose — the only thing it
// needs is the shared chrome: solid-on-scroll nav and the mobile menu overlay.
// Deliberately does NOT import landing.ts: OS detection, the download rows and
// the gallery switcher have nothing to drive here, and pulling them in would
// ship the whole marketing bundle for a page that is text.

import "@fontsource-variable/bricolage-grotesque";
import "@fontsource/familjen-grotesk/400.css";
import "@fontsource/familjen-grotesk/500.css";
import "@fontsource/familjen-grotesk/600.css";
import "@fontsource/familjen-grotesk/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/700.css";
import "./landing.css";
import { wireMenu, wireNav } from "./chrome";
import { localizePage } from "./i18n";

localizePage();
wireNav();
wireMenu();
