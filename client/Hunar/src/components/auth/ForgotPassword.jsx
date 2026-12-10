import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { requestOtpApi, resetPasswordApi } from '../../api/auth.api';
import AuthShell from './AuthShell';
import FormFeedback from '../forms/FormFeedback';
import FormField from '../forms/FormField';
import SubmitButton from '../forms/SubmitButton';

export default function ForgotPassword() {
  const navigate = useNavigate();
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (resendTimer <= 0) return undefined;
    const timer = window.setTimeout(() => setResendTimer((time) => time - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendTimer]);

  async function sendCode(event) {
    event?.preventDefault(); setError(''); setInfo(''); setLoading(true);
    try {
      const { data } = await requestOtpApi(email);
      setStep('reset'); setResendTimer(30);
      setInfo(data.devOtp ? `Development code: ${data.devOtp}` : 'A reset code has been sent to your email.');
    } catch (requestError) {
      setError(requestError.response?.data?.error || (
        requestError.response
          ? 'Could not send a reset code.'
          : 'Could not reach the Hunar API. Make sure the backend is running, then try again.'
      ));
    }
    finally { setLoading(false); }
  }

  async function resetPassword(event) {
    event.preventDefault(); setError('');
    if (password.length < 6) return setError('Password must be at least 6 characters.');
    if (password !== confirmPassword) return setError('Passwords do not match.');
    setLoading(true);
    try { await resetPasswordApi({ email, code, new_password: password }); navigate('/signin'); }
    catch (requestError) { setError(requestError.response?.data?.error || 'Could not reset your password.'); }
    finally { setLoading(false); }
  }

  return <AuthShell
    eyebrow="Account support"
    title="Reset your password."
    description={step === 'email' ? 'We will email you a one-time code to get you back in.' : `Enter the code sent to ${email} and choose a new password.`}
  >
    <FormFeedback error={error} info={info} />
    {step === 'email' ? <form className="account-form" onSubmit={sendCode}>
      <FormField label="Email address" id="reset-email" type="email" autoComplete="email" placeholder="you@example.com" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <SubmitButton loading={loading} loadingLabel="Sending code…">Send reset code</SubmitButton>
    </form> : <form className="account-form" onSubmit={resetPassword}>
      <FormField label="6-digit code" id="otp-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" placeholder="000000" required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
      <FormField label="New password" id="new-password" type="password" autoComplete="new-password" minLength={6} placeholder="At least 6 characters" required value={password} onChange={(e) => setPassword(e.target.value)} />
      <FormField label="Confirm new password" id="confirm-new-password" type="password" autoComplete="new-password" placeholder="Enter it again" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
      <SubmitButton loading={loading} loadingLabel="Updating password…">Update password</SubmitButton>
      <div className="reset-actions"><button type="button" onClick={() => { setStep('email'); setCode(''); setError(''); setInfo(''); }}>Change email</button><button type="button" disabled={resendTimer > 0 || loading} onClick={sendCode}>{resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend code'}</button></div>
    </form>}
    <p className="auth-switch">Remembered your password? <a href="/signin" onClick={(e) => { e.preventDefault(); navigate('/signin'); }}>Back to sign in</a></p>
  </AuthShell>;
}
