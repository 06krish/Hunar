import { useEffect, useState } from 'react';
import AuthShell from './components/AuthShell';
import ForgotPassword from './components/ForgotPassword';
import SignIn from './components/SignIn';
import SignUp from './components/SignUp';
import { AuthProvider, useAuth } from './context/AuthContext';
import { logoutApi, refreshSessionApi } from './api/auth.api';

function AppRoutes() {
  const [path, setPath] = useState(window.location.pathname);
  const { user, setUser } = useAuth();
  useEffect(() => {
    refreshSessionApi().then(({ data }) => setUser(data.user)).catch(() => {});
  }, [setUser]);
  useEffect(() => {
    const onPopState = () => setPath(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  function navigate(nextPath) {
    window.history.pushState({}, '', nextPath);
    setPath(nextPath);
    window.scrollTo(0, 0);
  }

  if (path === '/signup') return <SignUp navigate={navigate} />;
  if (path === '/forgot-password') return <ForgotPassword navigate={navigate} />;
  if (path === '/signin') return <SignIn navigate={navigate} />;
  return <AuthShell title={user ? `Hello, ${user.full_name || user.email}` : 'Handmade has a home here'} description={user ? 'You are signed in to Hunar.' : 'Discover thoughtful work, made by artisans across India.'}>
    <div className="home-actions">{user ? <><p className="signed-in-note">Signed in as <strong>{user.email}</strong></p><button className="submit-button" onClick={async () => { try { await logoutApi(); } catch { /* Clear the local session even when the API is unavailable. */ } setUser(null); navigate('/signin'); }}>Sign out <span aria-hidden="true">→</span></button></> : <><button className="submit-button" onClick={() => navigate('/signup')}>Create your account <span aria-hidden="true">→</span></button><p className="auth-switch">Already with us? <a href="/signin" onClick={(event) => { event.preventDefault(); navigate('/signin'); }}>Sign in</a></p></>}</div>
  </AuthShell>;
}

export default function App() {
  return <AuthProvider><AppRoutes /></AuthProvider>;
}
