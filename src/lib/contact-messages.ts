import { getPool } from "./db.ts";

// Server-only storage for messages sent through the contact and custom order forms.
export type ContactMessageMode = "contact" | "order";

export type ContactMessageInput = {
  mode?: ContactMessageMode;
  name: string;
  email: string;
  company?: string | null;
  inquiry: string;
  budget?: string | null;
  timeline?: string | null;
  subject: string;
  message: string;
  page?: string | null;
};

export type ContactMessage = {
  id: number;
  mode: ContactMessageMode;
  name: string;
  email: string;
  company: string | null;
  inquiry: string;
  budget: string | null;
  timeline: string | null;
  subject: string;
  message: string;
  page: string | null;
  createdAt: Date;
};

export type ContactMessageErrors = Partial<Record<
  "name" | "email" | "inquiry" | "subject" | "message",
  string
>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MIN_MESSAGE = 20;
const MAX_MESSAGE = 5000;

type ContactMessageRow = {
  id: number;
  mode: ContactMessageMode;
  name: string;
  email: string;
  company: string | null;
  inquiry: string;
  budget: string | null;
  timeline: string | null;
  subject: string;
  message: string;
  page: string | null;
  created_at: Date;
};

const COLUMNS =
  "id, mode, name, email, company, inquiry, budget, timeline, subject, message, page, created_at";

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function optional(value: unknown): string | null {
  const trimmed = text(value);
  return trimmed ? trimmed : null;
}

/** Same rules the form uses in the browser. */
export function validateContactMessage(input: ContactMessageInput): ContactMessageErrors {
  const errors: ContactMessageErrors = {};
  const name = text(input.name);
  const email = text(input.email);
  const subject = text(input.subject);
  const message = text(input.message);

  if (!name) errors.name = "Please enter your name.";
  else if (name.length < 2) errors.name = "Please enter at least 2 characters.";

  if (!email) errors.email = "Please enter your email.";
  else if (!EMAIL_RE.test(email)) errors.email = "Please enter a valid email address.";

  if (!text(input.inquiry)) errors.inquiry = "Please choose a type.";

  if (!subject) errors.subject = "Please enter a subject.";
  else if (subject.length < 3) errors.subject = "Please enter at least 3 characters.";

  if (!message) errors.message = "Please write a message.";
  else if (message.length < MIN_MESSAGE) errors.message = `Write at least ${MIN_MESSAGE} characters.`;
  else if (message.length > MAX_MESSAGE) errors.message = `Keep it under ${MAX_MESSAGE} characters.`;

  return errors;
}

function toContactMessage(row: ContactMessageRow): ContactMessage {
  return {
    id: row.id,
    mode: row.mode,
    name: row.name,
    email: row.email,
    company: row.company,
    inquiry: row.inquiry,
    budget: row.budget,
    timeline: row.timeline,
    subject: row.subject,
    message: row.message,
    page: row.page,
    createdAt: row.created_at,
  };
}

/** Save one contact or custom order message. */
export async function saveContactMessage(input: ContactMessageInput): Promise<ContactMessage> {
  const errors = validateContactMessage(input);
  const invalid = Object.keys(errors);
  if (invalid.length) {
    throw new Error(`Invalid contact message: ${invalid.join(", ")}`);
  }

  const values = [
    input.mode === "order" ? "order" : "contact",
    text(input.name),
    text(input.email),
    optional(input.company),
    text(input.inquiry),
    optional(input.budget),
    optional(input.timeline),
    text(input.subject),
    text(input.message),
    optional(input.page),
  ];

  const { rows } = await getPool().query<ContactMessageRow>(
    `INSERT INTO contact_messages
       (mode, name, email, company, inquiry, budget, timeline, subject, message, page)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING ${COLUMNS}`,
    values,
  );
  return toContactMessage(rows[0]);
}

/** Load the newest contact messages, newest first. */
export async function listContactMessages(limit = 50): Promise<ContactMessage[]> {
  const max = Math.min(Math.max(Math.trunc(limit) || 50, 1), 200);
  const { rows } = await getPool().query<ContactMessageRow>(
    `SELECT ${COLUMNS}
     FROM contact_messages
     ORDER BY created_at DESC, id DESC
     LIMIT $1`,
    [max],
  );
  return rows.map(toContactMessage);
}
