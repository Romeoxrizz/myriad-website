import { site } from "../data/site";
import { venomifyButton } from "./effects";

const MAX_MESSAGE = 5000;
const MIN_MESSAGE = 20;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function modeTag(mode: string) {
  return mode === "order" ? "order" : mode === "research" ? "research" : "contact";
}

type FieldErrors = Record<string, string>;

function field(form: HTMLFormElement, name: string) {
  return form.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
    `[name="${name}"]`,
  );
}

function setError(form: HTMLFormElement, name: string, message: string) {
  const el = field(form, name);
  const err = form.querySelector<HTMLElement>(`[data-err-for="${name}"]`);
  if (err) err.textContent = message;
  if (el) el.setAttribute("aria-invalid", message ? "true" : "false");
}

function showStatus(form: HTMLFormElement, kind: "ok" | "bad" | "info", text: string) {
  const box = form.querySelector<HTMLElement>("[data-status]");
  if (!box) return;
  box.className = `status ${kind}`;
  box.textContent = text;
}

function validate(form: HTMLFormElement): FieldErrors {
  const errors: FieldErrors = {};
  const name = field(form, "name") as HTMLInputElement | null;
  const email = field(form, "email") as HTMLInputElement | null;
  const inquiry = field(form, "inquiry") as HTMLSelectElement | null;
  const subject = field(form, "subject") as HTMLInputElement | null;
  const message = field(form, "message") as HTMLTextAreaElement | null;
  const privacy = field(form, "privacy") as HTMLInputElement | null;

  if (!name?.value.trim()) errors.name = "Please enter your name.";
  else if (name.value.trim().length < 2) errors.name = "Please enter your full name.";

  if (!email?.value.trim()) errors.email = "Please enter your email.";
  else if (!EMAIL_RE.test(email.value.trim())) errors.email = "Please enter a valid email address.";

  if (!inquiry?.value) errors.inquiry = "Please choose a type.";

  if (!subject?.value.trim()) errors.subject = "Please enter a subject.";
  else if (subject.value.trim().length < 3) errors.subject = "Please enter a more specific subject.";

  const text = message?.value.trim() ?? "";
  if (!text) errors.message = "Please write a message.";
  else if (text.length < MIN_MESSAGE) errors.message = "Please write a little more so we understand the request.";
  else if (text.length > MAX_MESSAGE) errors.message = "That message is too long. Please shorten it.";

  if (!privacy?.checked) errors.privacy = "Please accept the privacy policy.";

  return errors;
}

function payload(form: HTMLFormElement, mode: string) {
  const data = new FormData(form);
  const get = (k: string) => String(data.get(k) ?? "").trim();
  const subject = get("subject");
  return {
    access_key: site.emailKey,
    subject: `[MYRIAD ${modeTag(mode)}] ${subject}`,
    from_name: "MYRIAD website",
    name: get("name"),
    email: get("email"),
    company: get("company") || "—",
    inquiry_type: get("inquiry"),
    budget: get("budget") || "—",
    timeline: get("timeline") || "—",
    already_looked: get("tried") || "—",
    message: get("message"),
    page: window.location.pathname,
    botcheck: get("botcheck"),
  };
}

function mailtoLink(form: HTMLFormElement, mode: string) {
  const data = new FormData(form);
  const get = (k: string) => String(data.get(k) ?? "").trim();
  const subject = `[MYRIAD ${modeTag(mode)}] ${get("subject")}`;
  const body = [
    `Name: ${get("name")}`,
    `Email: ${get("email")}`,
    get("company") ? `Company: ${get("company")}` : "",
    `Type: ${get("inquiry")}`,
    get("tried") ? `Already looked: ${get("tried")}` : "",
    get("budget") ? `Budget: ${get("budget")}` : "",
    get("timeline") ? `Deadline: ${get("timeline")}` : "",
    "",
    get("message"),
  ]
    .filter(Boolean)
    .join("\n");
  return `mailto:${site.emailAddress}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function initForms() {
  document.querySelectorAll<HTMLFormElement>("[data-myriad-form]").forEach((form) => {
    // Resolved on each use: the effects step may swap the plain button for a
    // venom stage (same [data-submit] marker) after this runs.
    const getSubmitBtn = () => form.querySelector<HTMLButtonElement>("[data-submit]");
    const mode = form.dataset.mode ?? "contact";
    let sending = false;

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (sending) return;

      const errors = validate(form);
      ["name", "email", "inquiry", "subject", "message", "privacy"].forEach((key) =>
        setError(form, key, errors[key] ?? ""),
      );

      if (Object.keys(errors).length) {
        showStatus(form, "bad", "Please check the marked fields and try again.");
        const first = form.querySelector<HTMLElement>('[aria-invalid="true"]');
        first?.focus();
        return;
      }

      const data = payload(form, mode);

      // Bot trap: behave like success without sending anything.
      if (data.botcheck) {
        showStatus(form, "ok", "Message received.");
        form.reset();
        return;
      }

      sending = true;
      const submitBtn = getSubmitBtn();
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.dataset.label = submitBtn.textContent ?? "";
        submitBtn.textContent = "Sending…";
      }
      showStatus(form, "info", "Sending your message…");

      const done = (kind: "ok" | "bad" | "info", text: string) => {
        showStatus(form, kind, text);
        sending = false;
        const sb = getSubmitBtn();
        if (sb) {
          sb.disabled = false;
          sb.textContent = sb.dataset.label || "Send";
        }
      };

      // 1. Web3Forms, when an access key is configured.
      if (site.emailKey) {
        // Do not leave the button stuck on "Sending…" when the network hangs.
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 20000);
        try {
          const res = await fetch("https://api.web3forms.com/submit", {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify(data),
            signal: controller.signal,
          });
          window.clearTimeout(timer);
          const json = (await res.json().catch(() => ({}))) as { success?: boolean; message?: string };
          if (res.ok && json.success) {
            done("ok", "Message sent. We have it in our inbox and will reply to the address you gave.");
            form.reset();
            ["name", "email", "inquiry", "subject", "message", "privacy"].forEach((k) => setError(form, k, ""));
            return;
          }
          if (site.emailAddress) {
            const link = mailtoLink(form, mode);
            done(
              "bad",
              "The email service did not accept the message, so nothing was sent. Your text is still in the form. Open your email app below or try again in a minute.",
            );
            addMailtoFallback(form, link, mailtoBody(form, mode), site.emailAddress);
            return;
          }
          done("bad", "The email service did not accept the message. Nothing was sent. Please try again later.");
          return;
        } catch {
          window.clearTimeout(timer);
          const link = site.emailAddress ? mailtoLink(form, mode) : "";
          done(
            "bad",
            controller.signal.aborted
              ? "The email service did not answer in time. Nothing was sent. Your text is still in the form. Try again, or use the direct email button below."
              : "We could not reach the email service. Nothing was sent. Your text is still in the form. Open your email app below to send it directly.",
          );
          if (link) addMailtoFallback(form, link, mailtoBody(form, mode), site.emailAddress);
          return;
        }
      }

      // 2. No key yet: prepare the email in the visitor's mail app. Keep the
      //    form on screen with an explicit button and a copy option, so a
      //    visitor without a mail app can still send the message by hand.
      //    An unconfigured form never claims a send.
      if (site.emailAddress) {
        const link = mailtoLink(form, mode);
        done(
          "info",
          `Almost there. Nothing has been sent yet. Open your mail app below, or copy the message and email it to ${site.emailAddress}.`,
        );
        addMailtoFallback(form, link, mailtoBody(form, mode), site.emailAddress);
        return;
      }

      // 3. Nothing configured: say so. Never fake a delivery.
      done(
        "bad",
        "The mail form is not connected yet. Nothing was sent. Please try again later.",
      );
    });
  });
}

function mailtoBody(form: HTMLFormElement, mode: string) {
  const data = new FormData(form);
  const get = (k: string) => String(data.get(k) ?? "").trim();
  const subject = `[MYRIAD ${modeTag(mode)}] ${get("subject")}`;
  return [
    `Subject: ${subject}`,
    "",
    `Name: ${get("name")}`,
    `Email: ${get("email")}`,
    get("company") ? `Company: ${get("company")}` : "",
    `Type: ${get("inquiry")}`,
    get("tried") ? `Already looked: ${get("tried")}` : "",
    get("budget") ? `Budget: ${get("budget")}` : "",
    get("timeline") ? `Deadline: ${get("timeline")}` : "",
    "",
    get("message"),
  ]
    .filter((line, i) => i < 2 || line !== "")
    .join("\n");
}

function addMailtoFallback(
  form: HTMLFormElement,
  href: string,
  body: string,
  emailAddress: string,
) {
  let actions = form.querySelector<HTMLElement>("[data-mailto-actions]");
  if (!actions) {
    actions = document.createElement("div");
    actions.dataset.mailtoActions = "1";
    actions.className = "mailto-actions";

    const open = document.createElement("a");
    open.dataset.mailto = "1";
    open.className = "btn btn-primary";
    open.textContent = "Open email app";
    actions.append(open);

    const copy = document.createElement("button");
    copy.type = "button";
    copy.dataset.copyMessage = "1";
    copy.className = "btn btn-ghost";
    copy.textContent = "Copy message";
    actions.append(copy);

    const note = document.createElement("p");
    note.className = "form-note mailto-note";
    note.dataset.copyNote = "1";
    note.textContent = `Or email it to ${emailAddress}.`;
    actions.append(note);

    form.querySelector("[data-status]")?.after(actions);
  }

  const open = actions.querySelector<HTMLAnchorElement>("[data-mailto]");
  if (open) {
    open.href = href;
    // These controls appear after page load, so give this one the goo here.
    // The href must be attached first: the effect reads it when it builds.
    venomifyButton(open);
  }
  const copy = actions.querySelector<HTMLButtonElement>("[data-copy-message]");
  const note = actions.querySelector<HTMLElement>("[data-copy-note]");
  if (note) note.textContent = `Or email it to ${emailAddress}.`;
  if (copy) {
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(body);
        copy.textContent = "Copied";
      } catch {
        // Clipboard blocked (older browser or denied permission): select the
        // message so the visitor can copy it with the keyboard.
        const textarea = field(form, "message") as HTMLTextAreaElement | null;
        textarea?.focus();
        textarea?.select();
        copy.textContent = "Selected — copy it";
      }
      window.setTimeout(() => (copy.textContent = "Copy message"), 2400);
    };
  }
}
