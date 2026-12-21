import nodemailer from 'nodemailer';
import { config, smtpConfigured } from '../config.js';

let transport;
export async function sendMail(to, subject, text) {
  if (!smtpConfigured()) throw new Error('SMTP not configured');
  transport ||= nodemailer.createTransport({
    host: config.smtp.host, port: config.smtp.port, secure: config.smtp.port === 465,
    auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
  });
  await transport.sendMail({ from: config.smtp.from, to, subject, text });
}
