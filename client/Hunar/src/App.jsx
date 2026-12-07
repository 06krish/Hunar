import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { StoreProvider } from './context/StoreContext'
import Layout from './components/Layout'
import HomePage from './pages/HomePage'
import MarketplacePage from './pages/MarketplacePage'
import ProductPage from './pages/ProductPage'
import ArtisanPage from './pages/ArtisanPage'
import CraftsPage from './pages/CraftsPage'
import { StoriesPage, StoryPage } from './pages/StoriesPage'
import AccountPage from './pages/AccountPage'
import { CartPage, CheckoutPage, OrderConfirmationPage } from './pages/CartPage'
import { AdminPage, ArtisanDashboardPage, Concierge } from './pages/CommunityPages'
import './App.css'
import './site.css'

function App() {
  return (
    <StoreProvider><BrowserRouter><Routes>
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
        <Route path="/account" element={<AccountPage />} />
        <Route path="/cart" element={<CartPage />} />
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route path="/order-confirmation" element={<OrderConfirmationPage />} />
        <Route path="/artisan-dashboard" element={<ArtisanDashboardPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<section className="empty-state"><h1>We could not find that page</h1><Link className="button dark" to="/">Return home</Link></section>} />
      </Route>
    </Routes><Concierge /></BrowserRouter></StoreProvider>
  )
}

export default App
