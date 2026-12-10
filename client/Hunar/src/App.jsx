import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { StoreProvider } from './context/StoreContext'
import { AuthProvider } from './context/AuthContext'
import Layout from './components/layout/Layout'
import HomePage from './components/pages/HomePage'
import MarketplacePage from './components/pages/MarketplacePage'
import ProductPage from './components/pages/ProductPage'
import ArtisanPage from './components/pages/ArtisanPage'
import CraftsPage from './components/pages/CraftsPage'
import { StoriesPage, StoryPage } from './components/pages/StoriesPage'
import AuthPage from './components/auth/AuthPage'
import ForgotPassword from './components/auth/ForgotPassword'
import { CartPage, CheckoutPage, OrderConfirmationPage } from './components/pages/CartPage'
import { AdminPage, ArtisanDashboardPage, Concierge } from './components/pages/CommunityPages'
import './App.css'
import './site.css'

function App() {
  return (
    <AuthProvider><StoreProvider><BrowserRouter><Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/discover" element={<MarketplacePage />} />
        <Route path="/artists" element={<MarketplacePage artistView />} />
        <Route path="/wishlist" element={<MarketplacePage wishlistView />} />
        <Route path="/product/:id" element={<ProductPage />} />
        <Route path="/artisan/:id" element={<ArtisanPage />} />
        <Route path="/crafts" element={<CraftsPage />} />
        <Route path="/stories" element={<StoriesPage />} />
        <Route path="/story/:id" element={<StoryPage />} />
        <Route path="/account" element={<AuthPage />} />
        <Route path="/signin" element={<AuthPage />} />
        <Route path="/signup" element={<AuthPage />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/cart" element={<CartPage />} />
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route path="/order-confirmation" element={<OrderConfirmationPage />} />
        <Route path="/artisan-dashboard" element={<ArtisanDashboardPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<section className="empty-state"><h1>We could not find that page</h1><Link className="button dark" to="/">Return home</Link></section>} />
      </Route>
    </Routes><Concierge /></BrowserRouter></StoreProvider></AuthProvider>
  )
}

export default App
