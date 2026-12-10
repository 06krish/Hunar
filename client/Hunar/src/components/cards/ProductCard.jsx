import { Heart, Star } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useStore } from '../../context/store'

export default function ProductCard({ product }) {
  const { wishlist, toggleWishlist, appreciated, toggleAppreciation } = useStore()
  const wished = wishlist.includes(product.id)
  const starred = appreciated.includes(product.artisanId)
  return (
    <article className="product-card">
      <div className="product-image">
        <Link to={`/product/${product.id}`}><img src={product.image} alt={product.title} loading="lazy" /></Link>
        <button className={wished ? 'heart active' : 'heart'} onClick={() => toggleWishlist(product.id)}
          aria-label={wished ? 'Remove from wishlist' : 'Add to wishlist'}>
          <Heart size={18} fill={wished ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className="product-meta">
        <p>{product.craft} · {product.region}</p>
        <Link to={`/product/${product.id}`}><h3>{product.title}</h3></Link>
        <div>
          <Link to={`/artisan/${product.artisanSlug || product.artisanId}`}>by {product.artisan}</Link>
          <button className={starred ? 'star-button active' : 'star-button'}
            onClick={() => toggleAppreciation(product.artisanId)} aria-label={`Appreciate ${product.artisan}`}>
            <Star size={14} fill={starred ? 'currentColor' : 'none'} />
            {Number(product.artisanStars || 0) + Number(starred)}
          </button>
        </div>
        <strong>₹{product.price.toLocaleString('en-IN')}</strong>
      </div>
    </article>
  )
}
