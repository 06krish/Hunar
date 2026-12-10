import { Link } from 'react-router-dom'
import { Star } from 'lucide-react'
import { useStore } from '../../context/store'

export default function ArtisanCard({ artisan }) {
  const { appreciated, toggleAppreciation } = useStore()
  const active = appreciated.includes(artisan.id)
  return (
    <article className="artisan-card">
      <Link to={`/artisan/${artisan.slug || artisan.id}`} className="artisan-image">
        <img src={artisan.portrait} alt={artisan.name} loading="lazy" />
        {artisan.verified && <span>Verified artisan</span>}
      </Link>
      <div className="artisan-card-info">
        <div>
          <Link to={`/artisan/${artisan.slug || artisan.id}`}><h3>{artisan.name}</h3></Link>
          <p>{artisan.craft} · {artisan.region}</p>
        </div>
        <button className={active ? 'star-button active' : 'star-button'}
          onClick={() => toggleAppreciation(artisan.id)} aria-label={`Appreciate ${artisan.name}`}>
          <Star size={16} fill={active ? 'currentColor' : 'none'} /> {artisan.stars + Number(active)}
        </button>
      </div>
    </article>
  )
}
