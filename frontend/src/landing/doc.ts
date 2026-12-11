// The rendered documents (doc.html: /guide, /requirements, /changelog,
// /license). Prose pages like privacy.html: shared chrome only, plus their own
// typography and a light variant.

import "@fontsource-variable/bricolage-grotesque";
import "@fontsource/familjen-grotesk/400.css";
import "@fontsource/familjen-grotesk/500.css";
import "@fontsource/familjen-grotesk/600.css";
import "@fontsource/familjen-grotesk/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/700.css";
import "./landing.css";
import "./doc.css";
import { wireMenu, wireNav } from "./chrome";
import { localizePage } from "./i18n";

localizePage();
wireNav();
wireMenu();
