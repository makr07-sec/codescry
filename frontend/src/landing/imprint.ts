// Legal page behavior (imprint.html). Like privacy.ts: the page is static prose,
// so it takes only the shared chrome — solid-on-scroll nav and the mobile menu
// overlay. No form, no submit handler, nothing to wire beyond that.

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
