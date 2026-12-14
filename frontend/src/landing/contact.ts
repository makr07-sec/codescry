// Contact page behavior (contact.html). Like privacy.ts it takes the shared
// chrome — solid-on-scroll nav and the mobile menu — plus the one thing this
// page adds: the composer, which builds a GitHub issue URL or a mailto instead
// of POSTing anywhere. Deliberately does NOT import landing.ts: OS detection,
// the download rows and the gallery switcher have nothing to drive here.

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
import { wireContactForm } from "./contactForm";
import { localizePage } from "./i18n";

localizePage();
wireNav();
wireMenu();
wireContactForm();
