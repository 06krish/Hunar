import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Play, Share2, Star, Volume2 } from 'lucide-react'
import { useStore } from '../../context/store'
import { apiRequest, normalizeArtisan, normalizeProduct } from '../../api'
import ProductCard from '../cards/ProductCard'

export default function ArtisanPage() {
  const { id } = useParams()
  const [artisan, setArtisan] = useState(null)
  const [collection, setCollection] = useState([])
  const { appreciated, toggleAppreciation, notify } = useStore()
  const [playing, setPlaying] = useState(false)
  const starred = artisan ? appreciated.includes(artisan.id) : false
  useEffect(() => {
    let active = true
    apiRequest(`/artisans/${encodeURIComponent(id)}`)
      .then(data => {
        if (!active) return
        const normalized = normalizeArtisan(data.artisan)
        setArtisan(normalized)
        setCollection((data.artisan.products || [])
          .map(product => normalizeProduct(product, normalized))
          .filter(Boolean))
      })
      .catch(() => {
        if (active) {
          setArtisan(null)
          setCollection([])
        }
      })
    return () => { active = false }
  }, [id])
  if (!artisan) return <section className="empty-state"><h1>Artisan not found</h1></section>
  return (
    <div className="artisan-profile">
      <header className="profile-cover"><img src={artisan.cover} alt="" /><div><p className="eyebrow">Artisan profile · {artisan.state}</p><h1>{artisan.name}</h1></div></header>
      <section className="profile-intro"><img className="profile-portrait" src={artisan.portrait} alt={artisan.name} />
        <div>{artisan.verified && <span className="verified">Verified artisan</span>}<h2>{artisan.craft}</h2><p>{[artisan.village, artisan.region].filter(Boolean).join(', ')}</p>
          <p className="bio">{artisan.bio}</p>
          <div className="profile-actions"><button className="button dark" onClick={() => toggleAppreciation(artisan.id)}>
            <Star size={16} fill={starred ? 'currentColor' : 'none'} /> {artisan.stars + Number(starred)} appreciations</button>
            <button className="icon-button" onClick={() => {
              if (navigator.share) navigator.share({ title: artisan.name, url: location.href })
              else notify('Share this artisan profile')
            }} aria-label="Share profile"><Share2 /></button></div>
        </div>
      </section>
      <section className="maker-story"><div><p className="eyebrow">Voice of the maker</p><h2>In {artisan.name.split(' ')[0]}’s words</h2>
        <p>“The pattern begins long before the hand touches the surface. It begins in remembering.”</p></div>
        <div className="audio-player"><button onClick={() => setPlaying(value => !value)} aria-label={playing ? 'Pause maker story' : 'Play maker story'}><Play size={18} fill="currentColor" /></button>
          <Volume2 size={18} /><div className={playing ? 'track playing' : 'track'}><span /></div><small>{playing ? 'Mock audio preview' : 'Audio sample unavailable'}</small></div>
        <div className="transcript"><b>Story transcript</b><p>{artisan.bio}</p></div>
      </section>
      <section className="section"><div className="section-heading"><div><p className="eyebrow">Collection</p><h2>Works by {artisan.name}</h2></div></div>
        <div className="product-grid">{collection.map(product => <ProductCard key={product.id} product={product} />)}</div>
      </section>
    </div>
  )
}
