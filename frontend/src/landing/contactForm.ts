// Composer on contact.html. Codescry has no server, so this form never POSTs
// anywhere: it builds a prefilled GitHub issue URL (the public channel) or a
// mailto: (the private one) and hands it to the browser. Everything the user
// types stays in the page until they click — consistent with the rest of the
// product's "nothing leaves your machine" promise.

const REPO = "https://github.com/makr07-sec/codescry";
const EMAIL = "support@codescry.app";

type Topic = "bug" | "idea" | "question" | "security";

// GitHub issue-form fields are prefilled by field id (bug_report.yml /
// feature_request.yml). Dropdowns are deliberately left alone — a query value
// that doesn't match an option label exactly is silently dropped anyway.
const ROUTES: Record<Topic, { label: string; note: string; issues: boolean }> = {
  bug: {
    label: "Bug report",
    note: "Goes to the public issue tracker on the bug-report template.",
    issues: true,
  },
  idea: {
    label: "Feature idea",
    note: "Goes to the public issue tracker on the feature-request template.",
    issues: true,
  },
  question: {
    label: "Question",
    note: "Goes to the public issue tracker as a plain question — or by email if you'd rather not post publicly.",
    issues: true,
  },
  security: {
    label: "Security issue",
    note: "Email only. Please don't open a public issue for a vulnerability — report it privately first.",
    issues: false,
  },
};

function issueUrl(topic: Topic, subject: string, message: string): string {
  const q = new URLSearchParams({ title: subject });
  if (topic === "bug") {
    q.set("template", "bug_report.yml");
    q.set("what-happened", message);
  } else if (topic === "idea") {
    q.set("template", "feature_request.yml");
    q.set("problem", message);
  } else {
    q.set("labels", "question");
    q.set("body", message);
  }
  return `${REPO}/issues/new?${q.toString()}`;
}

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
  const issueBtn = form.querySelector<HTMLButtonElement>("[data-c-issue]");
  const mailBtn = form.querySelector<HTMLButtonElement>("[data-c-mail]");
  const routeEl = form.querySelector<HTMLElement>("[data-c-route]");
  const errEl = form.querySelector<HTMLElement>("[data-c-err]");
  if (!topicEl || !subjectEl || !messageEl || !issueBtn || !mailBtn) return;

  const topic = (): Topic => (topicEl.value as Topic) ?? "bug";

  const applyTopic = (): void => {
    const route = ROUTES[topic()];
    if (routeEl) routeEl.textContent = route.note;
    issueBtn.disabled = !route.issues;
    issueBtn.title = route.issues ? "" : "Security reports go by email, not a public issue";
  };

  // Returns the trimmed values, or null after showing why it can't proceed.
  const read = (): { subject: string; message: string } | null => {
    const subject = subjectEl.value.trim();
    const message = messageEl.value.trim();
    if (!subject || !message) {
      if (errEl) {
        errEl.textContent = "Add a subject and a message first — both end up in the draft.";
        errEl.hidden = false;
      }
      (subject ? messageEl : subjectEl).focus();
      return null;
    }
    if (errEl) errEl.hidden = true;
    return { subject, message };
  };

  issueBtn.addEventListener("click", (e) => {
    e.preventDefault();
    const v = read();
    if (!v) return;
    window.open(issueUrl(topic(), v.subject, v.message), "_blank", "noopener");
  });

  mailBtn.addEventListener("click", (e) => {
    e.preventDefault();
    const v = read();
    if (!v) return;
    window.location.href = mailUrl(topic(), v.subject, v.message);
  });

  // The form has no action — a stray Enter must not navigate to a bare reload.
  form.addEventListener("submit", (e) => e.preventDefault());
  topicEl.addEventListener("change", applyTopic);
  applyTopic();
}
