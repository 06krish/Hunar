import { useState } from 'react';
import { loginApi } from '../../api/auth.api';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/store';
import { getRoleHomePath, normalizeUser } from '../../context/user';
import FormFeedback from '../forms/FormFeedback';
import FormField from '../forms/FormField';
import SubmitButton from '../forms/SubmitButton';

export default function SignIn({ navigate }) {
  const { setUser } = useAuth();
  const { setUser: setStoreUser } = useStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event) {
    event.preventDefault(); setError(''); setLoading(true);
    try {
      const { data } = await loginApi({ email, password });
      const currentUser = normalizeUser(data.user);
      setUser(data.user);
      setStoreUser(currentUser);
      navigate(getRoleHomePath(currentUser.role));
    }
    catch (requestError) { setError(requestError.response?.data?.error || 'Could not sign in. Please try again.'); }
    finally { setLoading(false); }
  }

  return <>
    <FormFeedback error={error} />
    <form className="account-form" onSubmit={handleSubmit}>
      <FormField label="Email address" id="email" type="email" autoComplete="email" placeholder="you@example.com" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <div className="password-label"><label htmlFor="password">Password</label><a href="/forgot-password" onClick={(e) => { e.preventDefault(); navigate('/forgot-password'); }}>Forgot password?</a></div>
      <div className="password-input"><input id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" required value={password} onChange={(e) => setPassword(e.target.value)} /><button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button></div>
      <SubmitButton loading={loading} loadingLabel="Signing in…">Sign in</SubmitButton>
    </form>
    <p className="auth-switch">New to Hunar? <a href="/signup" onClick={(e) => { e.preventDefault(); navigate('/signup'); }}>Create an account</a></p>
  </>;
}
