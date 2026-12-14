// Legal page behavior (terms.html). Same shape as privacy.ts: the page is
// prose, so all it needs is the shared chrome — solid-on-scroll nav and the
// mobile menu overlay. Deliberately does NOT import landing.ts.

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
