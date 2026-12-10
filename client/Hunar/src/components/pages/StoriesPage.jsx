import { ArrowRight } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { artisans, stories } from '../../data/mockData'

export function StoriesPage() {
  return <section className="stories-page">
    <div className="page-heading"><p className="eyebrow">The Hunar journal</p><h1>Notes on making</h1>
      <p>Conversations, places and practices from India’s living craft traditions.</p></div>
    <div className="journal-grid">{stories.map((story, index) => <Link className={`journal-card journal-${index + 1}`}
      key={story.id} to={`/story/${story.id}`}><img src={story.image} alt="" />
      <div><p className="eyebrow">{story.category}</p><h2>{story.title}</h2><p>{story.excerpt}</p><span>Read story <ArrowRight size={15} /></span></div>
    </Link>)}</div>
  </section>
}

export function StoryPage() {
  const { id } = useParams()
  const story = stories.find(item => item.id === id)
  if (id === 'about') return <article className="longform-page">
    <p className="eyebrow">A living language of craft</p><h1>Meet Hunar</h1>
    <p className="longform-lede">A considered marketplace for the people, places and knowledge behind Indian craft.</p>
    <div className="longform-image"><img src={artisans[0].cover} alt="A traditional Indian craft in the making" /></div>
    <h2>More than an object</h2><p>Hunar brings makers and thoughtful buyers together while foregrounding the cultural context of each practice. Every listing names its artisan, craft, region and materials—because provenance and dignity belong in the story of what we buy.</p>
    <h2>Living traditions, shared futures</h2><p>We believe craft traditions remain strong when knowledge is respected, makers are visible, and the next generation can see a future in the work. Hunar is a space for that exchange: grounded in place, open to discovery, and shaped by the people who make.</p>
  </article>
  const current = story || stories[0]
  return <article className="longform-page story-article">
    <p className="eyebrow">{current.category} · Hunar journal</p><h1>{current.title}</h1>
    <p className="longform-lede">{current.excerpt}</p><div className="longform-image"><img src={current.image} alt="" /></div>
    <p className="article-caption">A practice shaped by place, patience and generations of knowledge.</p>
    <h2>Making a tradition visible</h2><p>Every handmade object holds more than its material form. It carries a way of seeing, a vocabulary of marks and a body of knowledge learned through observation and practice. For the people who keep these traditions alive, each work is both a livelihood and a conversation across generations.</p>
    <p>Hunar’s journal makes room for those conversations. This editorial prototype is a starting point for stories told with and by the makers themselves.</p>
  </article>
}
