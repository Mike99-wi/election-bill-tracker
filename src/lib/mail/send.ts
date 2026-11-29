import { Resend } from "resend";

export type MailMessage = { to: string[]; subject: string; html: string; text: string };
export type SendMail = (msg: MailMessage) => Promise<void>;

export const sendMail: SendMail = async (msg) => {
  if (msg.to.length === 0) return;
  const key = process.env.AUTH_RESEND_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) throw new Error("AUTH_RESEND_KEY and EMAIL_FROM must be set to send mail");
  const { error } = await new Resend(key).emails.send({ from, ...msg });
  if (error) throw new Error(`Resend: ${error.message}`);
};
