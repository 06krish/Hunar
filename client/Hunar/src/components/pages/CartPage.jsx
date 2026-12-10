import { Link, useNavigate } from 'react-router-dom'
import { Minus, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useStore } from '../../context/store'
import { apiRequest } from '../../api'

export function CartPage() {
  const { cart, updateQuantity } = useStore()
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0)
  if (!cart.length) return <section className="empty-state cart-empty"><p className="eyebrow">Your basket</p><h1>A little room for something made by hand.</h1>
    <Link className="button dark" to="/discover">Explore the marketplace</Link></section>
  return <section className="cart-page"><p className="eyebrow">Your basket</p><h1>Objects with a story</h1>
    <div className="cart-layout"><div className="cart-items">{cart.map(item => <article key={item.id} className="cart-item">
      <Link to={`/product/${item.productId}`}><img src={item.image} alt={item.title} /></Link>
      <div><p className="eyebrow">{item.craft}</p><Link to={`/product/${item.productId}`}><h2>{item.title}</h2></Link><p>{item.artisan ? `by ${item.artisan}` : ''}</p>
        <div className="quantity"><button onClick={() => updateQuantity(item.id, item.quantity - 1)} aria-label="Decrease quantity"><Minus size={14} /></button>
          <span>{item.quantity}</span><button onClick={() => updateQuantity(item.id, item.quantity + 1)} aria-label="Increase quantity"><Plus size={14} /></button>
          <button className="remove-item" onClick={() => updateQuantity(item.id, 0)} aria-label="Remove item"><Trash2 size={15} /></button></div></div>
      <strong>₹{(item.price * item.quantity).toLocaleString('en-IN')}</strong>
    </article>)}</div>
    <aside className="order-summary"><h2>Order summary</h2><p><span>Subtotal</span><b>₹{subtotal.toLocaleString('en-IN')}</b></p>
      <p><span>Shipping</span><span>Calculated at checkout</span></p><p className="summary-total"><span>Total</span><b>₹{subtotal.toLocaleString('en-IN')}</b></p>
      <Link className="button dark full" to="/checkout">Continue to checkout</Link><p className="form-note">Secure payment prototype · no charge will be made.</p></aside></div>
  </section>
}

export function CheckoutPage() {
  const { cart, notify, refreshCart } = useStore()
  const navigate = useNavigate()
  const [submitting, setSubmitting] = useState(false)
  const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0)
  if (!cart.length) return <section className="empty-state"><h1>Your basket is empty</h1><Link className="button dark" to="/discover">Browse the marketplace</Link></section>
  return <section className="checkout-page"><p className="eyebrow">Almost yours</p><h1>Delivery details</h1>
    <div className="cart-layout"><form className="checkout-form" onSubmit={async event => {
      event.preventDefault()
      setSubmitting(true)
      try {
        const idempotencyKey = crypto.randomUUID()
        const result = await apiRequest('/orders', {
          method: 'POST',
          headers: { 'Idempotency-Key': idempotencyKey },
          body: JSON.stringify({}),
        })
        await apiRequest('/payments/verify', {
          method: 'POST',
          body: JSON.stringify({
            order_id: result.order.id,
            gateway: 'mock_razorpay',
            gateway_payment_id: `test-payment-${crypto.randomUUID()}`,
            outcome: 'succeeded',
          }),
        })
        await refreshCart()
        notify('Order placed')
        navigate('/order-confirmation', { state: { order: result.order } })
      } catch (error) {
        notify(error.message)
      } finally {
        setSubmitting(false)
      }
    }}>
      <label>Full name<input required autoComplete="name" /></label><label>Email address<input type="email" required autoComplete="email" /></label>
      <label>Address<input required autoComplete="street-address" /></label>
      <div className="split-fields"><label>City<input required autoComplete="address-level2" /></label><label>Postal code<input required autoComplete="postal-code" /></label></div>
      <button className="button dark" type="submit" disabled={submitting}>{submitting ? 'Placing order...' : `Place order · ₹${total.toLocaleString('en-IN')}`}</button>
    </form><aside className="order-summary"><h2>Your order</h2>{cart.map(item => <p key={item.id}><span>{item.title} × {item.quantity}</span><b>₹{(item.price * item.quantity).toLocaleString('en-IN')}</b></p>)}
      <p className="summary-total"><span>Total</span><b>₹{total.toLocaleString('en-IN')}</b></p></aside></div>
  </section>
}

export function OrderConfirmationPage() {
  return <section className="confirmation-page"><p className="eyebrow">Thank you</p><h1>Your order is part of a maker’s story.</h1>
    <p>Your order was created. Payment and shipment status are available through the order services.</p><Link className="button dark" to="/discover">Continue exploring</Link></section>
}
