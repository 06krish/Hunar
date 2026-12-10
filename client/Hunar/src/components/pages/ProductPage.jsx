import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { Heart, RotateCcw, Share2, ShieldCheck, Star } from 'lucide-react'
import { useStore } from '../../context/store'
import { apiRequest, normalizeArtisan, normalizeProduct } from '../../api'
import ProductCard from '../cards/ProductCard'

export default function ProductPage() {
  const { id } = useParams()
  const [product, setProduct] = useState(null)
  const [artisan, setArtisan] = useState(null)
  const [related, setRelated] = useState([])
  const [imageIndex, setImageIndex] = useState(0)
  const [spinning, setSpinning] = useState(false)
  useEffect(() => {
    let active = true
    apiRequest('/artisans?limit=24&offset=0')
      .then(async data => {
        const artisans = (data.artisans || []).map(normalizeArtisan).filter(item => item?.slug)
        for (const candidate of artisans) {
          try {
            const collection = await apiRequest(`/artisans/${encodeURIComponent(candidate.slug)}/products?limit=24&offset=0`)
            const products = (collection.products || []).map(item => normalizeProduct(item, candidate)).filter(Boolean)
            const match = products.find(item => item.id === id)
            if (match && active) {
              setProduct(match)
              setArtisan(candidate)
              setRelated(products.filter(item => item.id !== id).slice(0, 3))
              return
            }
          } catch {
            // Continue across existing artisan storefronts.
          }
        }
      })
      .catch(() => {})
    return () => { active = false }
  }, [id])
  const { wishlist, toggleWishlist, addToCart, appreciated, toggleAppreciation, notify } = useStore()
  const saved = product ? wishlist.includes(product.id) : false
  const starred = artisan ? appreciated.includes(artisan.id) : false

  useEffect(() => {
    if (!spinning || !product?.images?.length) return undefined
    const timer = window.setInterval(() => setImageIndex(index => (index + 1) % product.images.length), 700)
    return () => window.clearInterval(timer)
  }, [spinning, product?.images?.length])

  if (!product || !artisan) return <section className="empty-state"><h1>Product not found</h1></section>

  return (
    <div className="product-detail">
      <section className="detail-gallery">
        <div className="thumbs">{product.images.map((image, index) => <button key={image + index}
          onClick={() => { setImageIndex(index); setSpinning(false) }} aria-label={`View image ${index + 1}`}>
          <img src={image} alt="" /></button>)}</div>
        <div className="main-image"><img src={product.images[imageIndex]} alt={product.title} />
          <button className="spin-button" onClick={() => setSpinning(value => !value)}><RotateCcw size={16} />{spinning ? 'Stop rotation' : 'Image spin'}</button>
        </div>
      </section>
      <aside className="detail-info">
        <p className="eyebrow">{product.craft} · {product.region}</p><h1>{product.title}</h1>
        <strong className="detail-price">₹{product.price.toLocaleString('en-IN')}</strong>
        <p className="detail-description">{product.description}</p>
        <dl><div><dt>Artisan</dt><dd><Link to={`/artisan/${artisan.slug || artisan.id}`}>{artisan.name}</Link></dd></div>
          <div><dt>Materials</dt><dd>{product.materials}</dd></div><div><dt>Dimensions</dt><dd>{product.dimensions}</dd></div></dl>
        <div className="detail-actions"><button className="button dark" onClick={() => addToCart(product)}>Add to cart</button>
          <button className={saved ? 'icon-button active' : 'icon-button'} onClick={() => toggleWishlist(product.id)} aria-label="Toggle wishlist"><Heart fill={saved ? 'currentColor' : 'none'} /></button>
          <button className="icon-button" onClick={() => {
            if (navigator.share) navigator.share({ title: product.title, url: location.href })
            else notify('Share this link with someone')
          }} aria-label="Share product"><Share2 /></button></div>
        <button className={starred ? 'appreciation active' : 'appreciation'} onClick={() => toggleAppreciation(artisan.id)}>
          <Star fill={starred ? 'currentColor' : 'none'} size={18} /> Appreciate {artisan.name}<span>{Number(artisan.stars || 0) + Number(starred)}</span>
        </button>
      </aside>
      <section className="passport"><div className="passport-mark"><ShieldCheck /><span>Verified</span></div>
        <div><p className="eyebrow">Digital Craft Passport</p><h2>Provenance, confirmed</h2>
          <p>{artisan.name} · {product.craft} · {product.region}</p>
          <p>Maker attribution and verification are shown from the artisan profile.</p></div>
        <div className="qr" aria-label="Mock craft passport QR">▦</div></section>
      <section className="section related"><div className="section-heading"><div><p className="eyebrow">More to discover</p><h2>Related works</h2></div></div>
        <div className="product-grid">{related.map(item => <ProductCard key={item.id} product={item} />)}</div></section>
    </div>
  )
}
