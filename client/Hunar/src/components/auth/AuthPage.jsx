import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { logoutApi } from '../../api/auth.api'
import { useAuth } from '../../context/AuthContext'
import { useStore } from '../../context/store'
import { getRoleDashboard } from '../../context/user'
import AuthShell from './AuthShell'
import SignIn from './SignIn'
import SignUp from './SignUp'

export default function AuthPage() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { setUser: setAuthUser } = useAuth()
  const { user, setUser: setStoreUser, notify } = useStore()
  const [mode, setMode] = useState('login')

  useEffect(() => setMode(pathname === '/signup' ? 'signup' : 'login'), [pathname])

  const changeMode = nextMode => {
    setMode(nextMode)
    navigate(nextMode === 'signup' ? '/signup' : '/signin', { replace: true })
  }

  const signOut = async () => {
    try {
      await logoutApi()
      setAuthUser(null)
      setStoreUser(null)
      notify('You have signed out')
      navigate('/signin', { replace: true })
    } catch (error) {
      notify(error.response?.data?.error || 'Could not sign out. Please try again.')
    }
  }

  if (user) {
    const dashboard = getRoleDashboard(user.role)
    return <AuthShell
      eyebrow="Your Hunar account"
      title={`Namaste, ${user.name || 'maker'}.`}
      description="Your account is ready. Pick up where you left off."
    >
      <div className="auth-account-card">
        <span className="auth-role-pill">{user.role} account</span>
        <p>Signed in as</p>
        <strong>{user.email}</strong>
        <div className="auth-account-actions">
          <Link className="button dark" to={dashboard?.path || '/discover'}>
            {dashboard?.label || 'Explore the marketplace'}
          </Link>
          {user.role === 'buyer' && <Link className="button outline" to="/cart">View your basket</Link>}
          <button className="text-button" type="button" onClick={signOut}>Sign out</button>
        </div>
      </div>
    </AuthShell>
  }

  return <AuthShell
    eyebrow="Welcome to Hunar"
    title={mode === 'signup' ? 'Make room for handmade.' : 'Welcome back.'}
    description={mode === 'signup'
      ? 'Create an account to discover thoughtful objects or share the work you make.'
      : 'Sign in to keep your favourite makers and meaningful finds close.'}
  >
    <div className="auth-mode-tabs" role="tablist" aria-label="Account access">
      <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'selected' : ''}
        onClick={() => changeMode('login')}>Sign in</button>
      <button type="button" role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'selected' : ''}
        onClick={() => changeMode('signup')}>Create account</button>
    </div>
    {mode === 'signup' ? <SignUp navigate={navigate} /> : <SignIn navigate={navigate} />}
  </AuthShell>
}
