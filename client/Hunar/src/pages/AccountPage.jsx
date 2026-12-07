import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useStore } from '../context/store'
import { apiRequest } from '../api'
import { authUiConfig } from '../config/auth'
import { createOtpRequestPayload, createOtpVerifyPayload } from '../auth'

export default function AccountPage() {
  const { user, setUser, notify } = useStore()
  const [mode, setMode] = useState('login')
  const [step, setStep] = useState('email')
  const [name, setName] = useState(user?.name || '')
  const [email, setEmail] = useState(user?.email || '')
  const [role, setRole] = useState(authUiConfig.defaultSignupRole)
  const [code, setCode] = useState('')
  const [developmentOtp, setDevelopmentOtp] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const navigate = useNavigate()
  const requestOtp = async () => {
    const result = await apiRequest(authUiConfig.endpoints.requestOtp, {
      method: 'POST',
      body: JSON.stringify(createOtpRequestPayload(email)),
    })
    setDevelopmentOtp(result.devOtp || '')
    setCode('')
    setStep('verify')
    setErrorMessage('')
  }
  const submit = async event => {
    event.preventDefault()
    setSubmitting(true)
    setErrorMessage('')
    try {
      if (step === 'email') {
        await requestOtp()
        notify('Verification code sent')
      } else {
        const result = await apiRequest(authUiConfig.endpoints.verifyOtp, {
          method: 'POST',
          body: JSON.stringify(createOtpVerifyPayload({ mode, email, code, fullName: name, role })),
        })
        const current = result.user
        setUser({
          id: current.id,
          name: current.full_name || current.email || '',
          email: current.email || '',
          role: current.role,
          artisanProfile: current.artisan_profile || null,
        })
        notify(mode === 'signup' ? 'Your account is ready' : 'Welcome back')
        navigate('/', { replace: true })
      }
    } catch (error) {
      setErrorMessage(error.message)
      notify(error.message)
    } finally {
      setSubmitting(false)
    }
  }
  const changeMode = nextMode => {
    setMode(nextMode)
    setStep('email')
    setCode('')
    setDevelopmentOtp('')
    setErrorMessage('')
  }
  const changeEmail = () => {
    setStep('email')
    setCode('')
    setDevelopmentOtp('')
    setErrorMessage('')
  }
  const resendOtp = async () => {
    setSubmitting(true)
    setErrorMessage('')
    try {
      await requestOtp()
      notify('A new verification code was sent')
    } catch (error) {
      setErrorMessage(error.message)
      notify(error.message)
    } finally {
      setSubmitting(false)
    }
  }
  const signOut = async () => {
    try {
      await apiRequest(authUiConfig.endpoints.logout, { method: 'POST' })
      setUser(null)
      notify('You have signed out')
    } catch (error) {
      notify(error.message)
    }
  }
  if (user) return <section className="account-page">
    <p className="eyebrow">Your account</p><h1>Namaste, {user.name}</h1>
    <p>Signed in as {user.email}</p><div className="account-links">
      <Link to="/artisan-dashboard" className="button dark">Open dashboard</Link>
      <Link to="/cart" className="button outline">View your cart</Link>
      <button className="text-button" onClick={signOut}>Sign out</button>
    </div><p className="form-note">Signed in with email OTP.</p>
  </section>
  return <section className="account-page">
    <p className="eyebrow">Welcome to Hunar</p>
    <h1>{mode === 'signup' ? 'Create your account' : 'Sign in to Hunar'}</h1>
    <p>Save objects, appreciate artisans and follow the stories behind the work.</p>
    <div className="auth-mode-tabs" role="tablist" aria-label="Account access">
      <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'selected' : ''}
        onClick={() => changeMode('login')}>Sign in</button>
      <button type="button" role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'selected' : ''}
        onClick={() => changeMode('signup')}>Create account</button>
    </div>
    <form className="account-form" onSubmit={submit}>
      {mode === 'signup' && <label>Full name
        <input value={name} onChange={event => setName(event.target.value)} autoComplete="name"
          required disabled={step === 'verify'} />
      </label>}
      {mode === 'signup' && <label>Account type
        <select value={role} onChange={event => setRole(event.target.value)} disabled={step === 'verify'}>
          {authUiConfig.signupRoles.map(option => <option key={option} value={option}>
            {option.charAt(0).toUpperCase() + option.slice(1)}
          </option>)}
        </select>
      </label>}
      <label>Email address
        <input type="email" required value={email} onChange={event => setEmail(event.target.value)}
          autoComplete="email" readOnly={step === 'verify'} />
      </label>
      {step === 'verify' && <>
        <label>Verification code
          <input value={code} onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, authUiConfig.otpLength))}
            inputMode="numeric" autoComplete="one-time-code" minLength={authUiConfig.otpLength}
            maxLength={authUiConfig.otpLength} pattern={`[0-9]{${authUiConfig.otpLength}}`}
            aria-describedby="otp-help" required />
        </label>
        <p id="otp-help" className="form-note">
          Enter the {authUiConfig.otpLength}-digit code. It expires in {authUiConfig.otpTtlMinutes} minutes.
        </p>
        {developmentOtp && <p className="form-note" role="status">Development OTP: <strong>{developmentOtp}</strong></p>}
      </>}
      {errorMessage && <p className="auth-error" role="alert">{errorMessage}</p>}
      <button className="button dark" type="submit" disabled={submitting}>
        {submitting ? 'Please wait…' : step === 'email' ? 'Send verification code' : 'Verify and continue'}
      </button>
    </form>
    {step === 'verify' && <div className="auth-secondary-actions">
      <button type="button" className="text-button" onClick={resendOtp} disabled={submitting}>Resend code</button>
      <button type="button" className="text-button" onClick={changeEmail} disabled={submitting}>Change email</button>
    </div>}
    <p className="form-note">
      {mode === 'signup'
        ? 'We will email a one-time verification code to create your account.'
        : `New email addresses are registered as ${authUiConfig.defaultSignupRole} accounts. Choose Create account to select a role.`}
    </p>
  </section>
}
