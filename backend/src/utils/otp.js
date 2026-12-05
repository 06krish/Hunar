import crypto from 'node:crypto';
import { authConfig } from '../config/auth.config.js';
import { sendEmail } from './mailer.js';

export function generateOtp() {
  return authConfig.otp.useMock ? authConfig.otp.mockCode : String(crypto.randomInt(100000, 1000000));
}

export function hashOtp(code) {
  return crypto.createHash('sha256').update(String(code)).digest('hex');
}

export async function dispatchOtp(email, code) {
  if (authConfig.otp.useMock) return { delivered: true, devOtp: code };
  await sendEmail({
    to: email,
    subject: 'Your Hunar Login OTP',
    text: `Your Hunar verification code is ${code}. It expires in ${authConfig.otp.ttlMinutes} minutes.`,
    html: `<div style="font-family: Arial, sans-serif; padding: 16px"><h2>Hunar Verification Code</h2><p>Use this code to log in to your Hunar account:</p><h1 style="letter-spacing: 6px">${code}</h1><p>This code expires in ${authConfig.otp.ttlMinutes} minutes. Do not share it with anyone.</p></div>`,
  });
  return { delivered: true };
}
