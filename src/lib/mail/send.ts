import { Resend } from "resend";

export type MailMessage = { to: string[]; subject: string; html: string; text: string };
export type SendMail = (msg: MailMessage) => Promise<void>;

/** Email turns on once both a Resend key and a sender address are set in Vercel. */
export const isMailConfigured = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

export const sendMail: SendMail = async (msg) => {
  if (msg.to.length === 0) return;
  if (!isMailConfigured()) throw new Error("RESEND_API_KEY and EMAIL_FROM must be set to send mail");
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({ from: process.env.EMAIL_FROM!, ...msg });
  if (error) throw new Error(`Resend: ${error.message}`);
};
