import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Pause, Play } from 'lucide-react'
import { Link } from 'react-router-dom'
import { apiRequest, selectCarouselArtisans } from '../../api'

export default function FeaturedCarousel() {
  const [artisans, setArtisans] = useState(() => selectCarouselArtisans([]))
  const [activeIndex, setActiveIndex] = useState(0)
  const [isPlaying, setIsPlaying] = useState(true)
  const touchStart = useRef(null)
  const artisan = artisans[activeIndex]

  useEffect(() => {
    let active = true
    const loadArtisans = async () => {
      try {
        let rows = (await apiRequest('/artisans/featured?limit=12&offset=0')).artisans || []
        if (!rows.length) {
          rows = (await apiRequest('/artisans?limit=12&offset=0')).artisans || []
        }
        if (active) setArtisans(selectCarouselArtisans(rows))
      } catch (error) {
        console.error('Unable to load featured artisans; keeping the editorial carousel.', error)
      }
    }
    loadArtisans()
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!isPlaying || artisans.length === 0) return undefined
    const timer = window.setTimeout(
      () => setActiveIndex(index => (index + 1) % artisans.length),
      5000,
    )
    return () => window.clearTimeout(timer)
  }, [activeIndex, isPlaying, artisans.length])

  if (!artisan) return null

  const goTo = index => setActiveIndex((index + artisans.length) % artisans.length)
  const previous = () => goTo(activeIndex - 1)
  const next = () => goTo(activeIndex + 1)

  return (
    <section
      className="showreel"
      aria-label="Featured artisans"
      aria-roledescription="carousel"
      tabIndex="0"
      onKeyDown={event => {
        if (event.key === 'ArrowRight') next()
        if (event.key === 'ArrowLeft') previous()
      }}
      onTouchStart={event => { touchStart.current = event.touches[0].clientX }}
      onTouchEnd={event => {
        if (touchStart.current === null) return
        const distance = event.changedTouches[0].clientX - touchStart.current
        if (Math.abs(distance) > 48) {
          if (distance < 0) next()
          else previous()
        }
        touchStart.current = null
      }}
    >
      <img key={`image-${artisan.id}`} className="showreel-image fade-in" src={artisan.cover}
        alt={`${artisan.craft}, by ${artisan.name}`} fetchPriority="high" />
      <div className="image-wash" />
      <div className="side-index" aria-hidden="true">
        <span>{String(activeIndex + 1).padStart(2, '0')}</span><i />
        <span>{String(artisans.length).padStart(2, '0')}</span>
      </div>
      <article className="slide-copy fade-in" key={`copy-${artisan.id}`} aria-live="polite">
        <div className="slide-kicker">
          <span>Featured artisan</span><span className="kicker-line" /><span>{artisan.region}</span>
        </div>
        <h1>{(artisan.headline || [artisan.craft, artisan.name]).map((line, index) =>
          <span className={index === 1 ? 'headline-emphasis' : ''} key={line}>{line}</span>)}</h1>
        <p className="craft-name">{artisan.craft}</p>
        <p className="slide-intro">{artisan.intro || artisan.bio}</p>
        <Link className="maker-link" to={artisan.isVisualFallback ? '/artists' : `/artisan/${artisan.slug || artisan.id}`}>
          Meet {artisan.name.split(' ')[0]}<span><ArrowUpRight size={17} /></span>
        </Link>
      </article>
      <div className="slide-footer">
        <div className="maker-credit">
          <span className="micro-label">The hands behind the work</span>
          <strong>{artisan.name}</strong>
          <span>{artisan.craft} <b>·</b> {artisan.region}</span>
        </div>
        <a className="scroll-cue" href="#featured-artisan-collection">
          <span>Scroll to discover</span><ArrowDown size={16} />
        </a>
        <div className="reel-controls" aria-label="Carousel controls">
          <div className="reel-counter">
            <span>{String(activeIndex + 1).padStart(2, '0')}</span>
            <span className="counter-divider">/</span>
            <span>{String(artisans.length).padStart(2, '0')}</span>
          </div>
          <div className="progress-track" aria-hidden="true">
            <span key={`progress-${artisan.id}`} className={`progress-fill${isPlaying ? '' : ' is-paused'}`} />
          </div>
          <button className="play-toggle" onClick={() => setIsPlaying(value => !value)}
            aria-label={isPlaying ? 'Pause carousel' : 'Play carousel'} aria-pressed={!isPlaying}>
            {isPlaying ? <Pause size={15} /> : <Play size={15} />}
          </button>
          <button className="arrow-control" onClick={previous} aria-label="Previous artisan"><ArrowLeft size={17} /></button>
          <button className="arrow-control next-control" onClick={next} aria-label="Next artisan"><ArrowRight size={17} /></button>
        </div>
      </div>
    </section>
  )
}
