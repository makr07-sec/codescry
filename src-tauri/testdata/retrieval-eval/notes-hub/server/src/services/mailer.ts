import nodemailer from "nodemailer";
import { config } from "../config";

const transport = nodemailer.createTransport({
  host: config.smtpHost,
  port: config.smtpPort,
});

export async function sendWelcomeEmail(to: string): Promise<void> {
  await transport.sendMail({
    from: "notes-hub <hello@notes-hub.local>",
    to,
    subject: "Welcome to notes-hub",
    text: "Your account is ready. Start writing!",
  });
}

export async function sendPasswordReset(to: string, token: string): Promise<void> {
  const link = `${config.publicUrl}/reset?token=${token}`;
  await transport.sendMail({
    from: "notes-hub <hello@notes-hub.local>",
    to,
    subject: "Reset your notes-hub password",
    text: `Open this link to choose a new password: ${link}`,
  });
}
