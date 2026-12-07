import { useCallback, useEffect, useState } from 'react'
import { StoreContext } from './store'
import { apiRequest, normalizeCart } from '../api'
import { authUiConfig } from '../config/auth'

function readStorage(key, fallback) {
  return JSON.parse(localStorage.getItem(key)) ?? fallback
}

export function StoreProvider({ children }) {
  const [cart, setCart] = useState(() => readStorage('hunar_cart', []))
  const [wishlist, setWishlist] = useState(() => readStorage('hunar_wishlist', []))
  const [appreciated, setAppreciated] = useState(() => readStorage('hunar_appreciated', []))
  const [user, setUser] = useState(() => readStorage('hunar_user', null))
  const [toast, setToast] = useState('')

  useEffect(() => localStorage.setItem('hunar_cart', JSON.stringify(cart)), [cart])
  useEffect(() => localStorage.setItem('hunar_wishlist', JSON.stringify(wishlist)), [wishlist])
  useEffect(() => localStorage.setItem('hunar_appreciated', JSON.stringify(appreciated)), [appreciated])
  useEffect(() => localStorage.setItem('hunar_user', JSON.stringify(user)), [user])
  useEffect(() => {
    if (!toast) return undefined
    const timer = window.setTimeout(() => setToast(''), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

  const notify = useCallback(message => setToast(message), [])

  const refreshCart = useCallback(async () => {
    try {
      const data = await apiRequest('/cart')
      setCart(normalizeCart(data).items)
    } catch (error) {
      if (error.status === 401) setCart([])
      else notify(error.message)
    }
  }, [notify])

  useEffect(() => {
    let active = true
    apiRequest(authUiConfig.endpoints.currentUser)
      .then(data => {
        if (!active) return
        const current = data.user
        setUser({
          id: current.id,
          name: current.full_name || current.email || '',
          email: current.email || '',
          role: current.role,
          artisanProfile: current.artisan_profile || null,
        })
      })
      .catch(error => {
        if (error.status !== 401) notify(error.message)
        setUser(null)
        setCart([])
      })
    return () => { active = false }
  }, [notify])

  useEffect(() => {
    if (user?.id) refreshCart()
  }, [user?.id, refreshCart])

  const addToCart = async product => {
    if (!user) {
      notify('Sign in to add items to your cart')
      return false
    }
    try {
      await apiRequest('/cart/items', {
        method: 'POST',
        body: JSON.stringify({ product_id: product.id, quantity: 1 }),
      })
      await refreshCart()
      notify('Added to cart')
      return true
    } catch (error) {
      notify(error.message)
      return false
    }
  }
  const updateQuantity = async (id, quantity) => {
    if (!user) return false
    try {
      await apiRequest(`/cart/items/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ quantity }),
      })
      await refreshCart()
      return true
    } catch (error) {
      notify(error.message)
      return false
    }
  }
  const clearCart = async () => {
    if (!user) {
      setCart([])
      return true
    }
    try {
      await apiRequest('/cart', { method: 'DELETE' })
      setCart([])
      return true
    } catch (error) {
      notify(error.message)
      return false
    }
  }
  const toggleWishlist = id => setWishlist(items =>
    items.includes(id) ? items.filter(item => item !== id) : [...items, id])
  const toggleAppreciation = id => {
    if (!user) {
      notify('Sign in to appreciate this artisan')
      return
    }
    setAppreciated(items => items.includes(id) ? items.filter(item => item !== id) : [...items, id])
  }

  return (
    <StoreContext.Provider value={{
      cart, wishlist, appreciated, user, setUser, toast, notify,
      addToCart, updateQuantity, clearCart, refreshCart, toggleWishlist, toggleAppreciation,
    }}>
      {children}
    </StoreContext.Provider>
  )
}
