import { useState } from 'react';
import { registerApi } from '../../api/auth.api';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/store';
import { getRoleHomePath, normalizeUser } from '../../context/user';
import FormFeedback from '../forms/FormFeedback';
import FormField from '../forms/FormField';
import SubmitButton from '../forms/SubmitButton';

export default function SignUp({ navigate }) {
  const { setUser } = useAuth();
  const { setUser: setStoreUser } = useStore();
  const [values, setValues] = useState({ full_name: '', email: '', password: '', confirmPassword: '' });
  const [role, setRole] = useState('buyer');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const update = (key) => (event) => setValues((current) => ({ ...current, [key]: event.target.value }));

  async function handleSubmit(event) {
    event.preventDefault(); setError('');
    if (values.password.length < 6) return setError('Password must be at least 6 characters.');
    if (values.password !== values.confirmPassword) return setError('Passwords do not match.');
    if (!acceptedTerms) return setError('Please accept the Terms of Service and Privacy Policy.');
    setLoading(true);
    try {
      const { data } = await registerApi({ email: values.email, password: values.password, full_name: values.full_name, role });
      const currentUser = normalizeUser(data.user);
      setUser(data.user);
      setStoreUser(currentUser);
      navigate(getRoleHomePath(currentUser.role));
    } catch (requestError) { setError(requestError.response?.data?.error || 'Could not create your account.'); }
    finally { setLoading(false); }
  }

  return <>
    <FormFeedback error={error} />
    <form className="account-form" onSubmit={handleSubmit}>
      <FormField label="Full name" id="full_name" autoComplete="name" placeholder="Your name" required value={values.full_name} onChange={update('full_name')} />
      <FormField label="Email address" id="signup-email" type="email" autoComplete="email" placeholder="you@example.com" required value={values.email} onChange={update('email')} />
      <FormField label="Password" id="signup-password" type="password" autoComplete="new-password" minLength={6} placeholder="At least 6 characters" required value={values.password} onChange={update('password')} />
      <FormField label="Confirm password" id="confirm-password" type="password" autoComplete="new-password" placeholder="Enter it again" required value={values.confirmPassword} onChange={update('confirmPassword')} />
      <fieldset className="role-picker"><legend>I am joining as a</legend><div className="role-options">{[{ value: 'buyer', title: 'A craft lover', detail: 'I want to discover handmade pieces' }, { value: 'artisan', title: 'An artisan', detail: 'I want to share my work' }].map((option) => <button key={option.value} className={role === option.value ? 'role-option selected' : 'role-option'} type="button" aria-pressed={role === option.value} onClick={() => setRole(option.value)}><span>{option.title}</span><small>{option.detail}</small></button>)}</div></fieldset>
      <label className="terms-check"><input type="checkbox" checked={acceptedTerms} onChange={(e) => setAcceptedTerms(e.target.checked)} /><span>I agree to Hunar&apos;s Terms of Service and Privacy Policy.</span></label>
      <SubmitButton loading={loading} loadingLabel="Creating account…">Create account</SubmitButton>
    </form>
    <p className="auth-switch">Already have an account? <a href="/signin" onClick={(e) => { e.preventDefault(); navigate('/signin'); }}>Sign in</a></p>
  </>;
}
