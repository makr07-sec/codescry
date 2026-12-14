// Composer on contact.html. Codescry has no server, so this form never POSTs
// anywhere: it builds a mailto: and hands it to the browser. Everything the user
// types stays in the page until they click — consistent with the rest of the
// product's "nothing leaves your machine" promise.
//
// Email-only by decision (TODO §4, 2026-09-19): the repository is private, so
// there is no public issue tracker to route anything to.

import { tr } from "./i18n";

const EMAIL = "support@codescry.app";

type Topic = "bug" | "idea" | "question" | "security";

// The label is the subject tag the maintainer sorts by: English in both languages.
const ROUTES: Record<Topic, { label: string; note: string }> = {
  bug: {
    label: "Bug report",
    note: tr(
      "Goes to support@codescry.app, tagged as a bug report.",
      "Geht an support@codescry.app, als Fehler gekennzeichnet.",
    ),
  },
  idea: {
    label: "Feature idea",
    note: tr(
      "Goes to support@codescry.app, tagged as a feature idea.",
      "Geht an support@codescry.app, als Idee gekennzeichnet.",
    ),
  },
  question: {
    label: "Question",
    note: tr(
      "Goes to support@codescry.app — ask anything about using Codescry.",
      "Geht an support@codescry.app — frag alles rund um Codescry.",
    ),
  },
  security: {
    label: "Security issue",
    note: tr(
      "Goes to support@codescry.app tagged [SECURITY]. Please report vulnerabilities privately.",
      "Geht an support@codescry.app mit dem Vermerk [SECURITY]. Bitte melde Schwachstellen vertraulich.",
    ),
  },
};

function mailUrl(topic: Topic, subject: string, message: string): string {
  const tag = topic === "security" ? "SECURITY" : ROUTES[topic].label;
  // encodeURIComponent, not URLSearchParams: mailto needs %20 for spaces, and
  // a "+" from form-encoding would show up literally in the mail client.
  const q = `subject=${encodeURIComponent(`[${tag}] ${subject}`)}&body=${encodeURIComponent(message)}`;
  return `mailto:${EMAIL}?${q}`;
}

export function wireContactForm(): void {
  const form = document.querySelector<HTMLFormElement>("[data-cform]");
  if (!form) return;

  const topicEl = form.querySelector<HTMLSelectElement>("#c-topic");
  const subjectEl = form.querySelector<HTMLInputElement>("#c-subject");
  const messageEl = form.querySelector<HTMLTextAreaElement>("#c-message");
  const mailBtn = form.querySelector<HTMLAnchorElement>("[data-c-mail]");
  const routeEl = form.querySelector<HTMLElement>("[data-c-route]");
  const errEl = form.querySelector<HTMLElement>("[data-c-err]");
  if (!topicEl || !subjectEl || !messageEl || !mailBtn) return;

  const topic = (): Topic => (topicEl.value as Topic) ?? "bug";

  // The button is a real mailto: anchor, so it works with middle-click, "copy
  // link address" and a keyboard alone. Keep its href in step with the draft;
  // the click handler only intercepts to block an empty one.
  const syncHref = (): void => {
    mailBtn.href = mailUrl(topic(), subjectEl.value.trim(), messageEl.value.trim());
  };

  const applyTopic = (): void => {
    if (routeEl) routeEl.textContent = ROUTES[topic()].note;
    syncHref();
  };

  // Returns the trimmed values, or null after showing why it can't proceed.
  const read = (): { subject: string; message: string } | null => {
    const subject = subjectEl.value.trim();
    const message = messageEl.value.trim();
    if (!subject || !message) {
      if (errEl) {
        errEl.textContent = tr(
          "Add a subject and a message first — both end up in the draft.",
          "Fülle zuerst Betreff und Nachricht aus — beides landet im Entwurf.",
        );
        errEl.hidden = false;
      }
      (subject ? messageEl : subjectEl).focus();
      return null;
    }
    if (errEl) errEl.hidden = true;
    return { subject, message };
  };

  mailBtn.addEventListener("click", (e) => {
    // Let the browser follow the href once there is something to send.
    if (!read()) e.preventDefault();
  });

  // The form has no action — a stray Enter must not navigate to a bare reload.
  form.addEventListener("submit", (e) => e.preventDefault());
  topicEl.addEventListener("change", applyTopic);
  subjectEl.addEventListener("input", syncHref);
  messageEl.addEventListener("input", syncHref);
  applyTopic();
}
