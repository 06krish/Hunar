export function normalizeUser(user) {
  if (!user) return null
  return {
    id: user.id,
    name: user.full_name || user.name || user.email || '',
    email: user.email || '',
    role: user.role || 'buyer',
    artisanProfile: user.artisan_profile || user.artisanProfile || null,
  }
}

export function getRoleHomePath(role) {
  if (role === 'admin') return '/admin'
  if (role === 'artisan') return '/artisan-dashboard'
  return '/discover'
}

export function getRoleDashboard(role) {
  if (role === 'admin') return { label: 'Reviewer dashboard', path: '/admin' }
  if (role === 'artisan') return { label: 'Artisan dashboard', path: '/artisan-dashboard' }
  return null
}
