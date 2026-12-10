import { Link, NavLink, Outlet } from 'react-router-dom'
import { Heart, Menu, Search, ShoppingBag, UserRound, X } from 'lucide-react'
import { useState } from 'react'
import { useStore } from '../../context/store'
import { getRoleDashboard } from '../../context/user'

export default function Layout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const { cart, wishlist, user, toast, notify } = useStore()
  const dashboard = user ? getRoleDashboard(user.role) : null
  const links = [
    ['Discover', '/discover'], ['Artists', '/artists'], ['Crafts & Regions', '/crafts'],
    ['Stories', '/stories'], ['About Hunar', '/story/about'],
  ]
  return (
    <div className="site-shell">
      <header className="site-header">
        <Link className="site-wordmark" to="/" aria-label="Hunar home">hunar.</Link>
        <nav className="desktop-nav" aria-label="Main navigation">
          {links.map(([label, path]) => <NavLink key={path} to={path}>{label}</NavLink>)}
          {dashboard && <NavLink className="role-nav-link" to={dashboard.path}>{dashboard.label}</NavLink>}
        </nav>
        <div className="header-actions">
          <Link to="/discover" aria-label="Search"><Search size={18} /></Link>
          <Link to="/wishlist" className="icon-count" aria-label="Wishlist"><Heart size={18} />{wishlist.length > 0 && <b>{wishlist.length}</b>}</Link>
          <Link to="/cart" className="icon-count" aria-label="Cart"><ShoppingBag size={18} />{cart.length > 0 && <b>{cart.length}</b>}</Link>
          <Link to="/account" aria-label="Account"><UserRound size={18} /></Link>
          <button className="menu-toggle" onClick={() => setMenuOpen(value => !value)} aria-label="Toggle navigation">
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
        {menuOpen && <nav className="mobile-nav">
          {links.map(([label, path]) => <NavLink key={path} onClick={() => setMenuOpen(false)} to={path}>{label}</NavLink>)}
          {dashboard && <NavLink onClick={() => setMenuOpen(false)} to={dashboard.path}>{dashboard.label}</NavLink>}
        </nav>}
      </header>
      <main><Outlet /></main>
      <footer className="site-footer">
        <div><Link className="site-wordmark" to="/">hunar.</Link><p>Objects made slowly. Stories carried forward.</p></div>
        <div><h3>Explore</h3><Link to="/discover">Marketplace</Link><Link to="/artists">Artisans</Link><Link to="/crafts">Regions</Link><Link to="/stories">Stories</Link></div>
        <div><h3>Hunar</h3><Link to="/story/about">Our mission</Link><Link to="/artisan-dashboard">For artisans</Link><Link to="/admin">Reviewer access</Link></div>
        <form onSubmit={event => { event.preventDefault(); event.currentTarget.reset(); notify('Thank you for joining the Hunar journal') }}>
          <h3>Letters from the makers</h3>
          <div className="newsletter-row"><input type="email" placeholder="Email address" aria-label="Email address" required /><button>Join</button></div>
        </form>
      </footer>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}
