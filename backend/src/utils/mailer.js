import nodemailer from 'nodemailer';
import { authConfig } from '../config/auth.config.js';

let transporter;

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: authConfig.mail.host,
      port: authConfig.mail.port,
      secure: authConfig.mail.port === 465,
      auth: { user: authConfig.mail.user, pass: authConfig.mail.pass },
    });
  }
  return transporter;
}

export async function sendEmail({ to, subject, text, html }) {
  return getTransporter().sendMail({ from: authConfig.mail.from, to, subject, text, html });
}
