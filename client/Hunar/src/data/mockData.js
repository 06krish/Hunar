const unsplash = id => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1200&q=85`

export const artisans = [
  {
    id: 'a1', name: 'Meera Devi', craft: 'Madhubani painting', region: 'Mithila, Bihar',
    state: 'Bihar', village: 'Ranti village', stars: 284, verified: true,
    headline: ['Stories in', 'every line'],
    intro: 'A world of pattern, nature and memory, painted by hand in the Mithila tradition.',
    portrait: unsplash('photo-1598971861713-54ad16a7e72e'),
    cover: unsplash('photo-1577083552431-6e5fd01aa342'),
  },
  {
    id: 'a2', name: 'Iqbal Hussain', craft: 'Jaipur blue pottery', region: 'Jaipur, Rajasthan',
    state: 'Rajasthan', village: 'Sanganer', stars: 219, verified: true,
    headline: ['Blue, shaped', 'by hand'],
    intro: 'Cobalt motifs and a luminous glaze bring Jaipur’s blue pottery tradition into the everyday.',
    portrait: unsplash('photo-1552058544-f2b08422138a'),
    cover: unsplash('photo-1610701596007-11502861dcfa'),
  },
  {
    id: 'a3', name: 'Lakshmi Reddy', craft: 'Kalamkari', region: 'Srikalahasti, Andhra Pradesh',
    state: 'Andhra Pradesh', village: 'Srikalahasti', stars: 196, verified: true,
    headline: ['A story', 'in every thread'],
    intro: 'Drawn and dyed in patient stages, each textile carries the rhythm of its making.',
    portrait: unsplash('photo-1534528741775-53994a69daeb'),
    cover: unsplash('photo-1558769132-cb1aea458c5e'),
  },
  {
    id: 'a4', name: 'Jivya Bhil', craft: 'Warli painting', region: 'Palghar, Maharashtra',
    state: 'Maharashtra', village: 'Ganjad', stars: 173, verified: true,
    headline: ['A world', 'in simple lines'],
    intro: 'A visual language of land, harvest and community, carried forward through generations.',
    portrait: unsplash('photo-1500648767791-00dcc994a43e'),
    cover: unsplash('photo-1545987796-200677ee1011'),
  },
]

export const products = [
  {
    id: 'p1', title: 'Sun & Earth Madhubani', artisanId: 'a1', artisan: 'Meera Devi',
    craft: 'Madhubani painting', region: 'Bihar', price: 4200, popularity: 284, newest: 12,
    image: unsplash('photo-1577083552431-6e5fd01aa342'),
    images: [unsplash('photo-1577083552431-6e5fd01aa342'), unsplash('photo-1545987796-200677ee1011')],
    materials: 'Natural pigment, handmade paper', dimensions: '18 × 24 in',
    description: 'A lyrical composition of sun, tree and earth rendered in fine hand-drawn lines. Small variations distinguish every handmade piece.',
  },
  {
    id: 'p2', title: 'Blue Floral Prayer Bowl', artisanId: 'a2', artisan: 'Iqbal Hussain',
    craft: 'Blue pottery', region: 'Rajasthan', price: 1800, popularity: 219, newest: 10,
    image: unsplash('photo-1610701596007-11502861dcfa'),
    images: [unsplash('photo-1610701596007-11502861dcfa'), unsplash('photo-1523779917675-b6ed3a42a561')],
    materials: 'Quartz, glaze, cobalt', dimensions: '8 × 8 × 3 in',
    description: 'A Jaipur bowl hand-painted with a repeating floral rhythm and finished with a cobalt-blue glaze.',
  },
  {
    id: 'p3', title: 'Forest Chronicle Kalamkari', artisanId: 'a3', artisan: 'Lakshmi Reddy',
    craft: 'Kalamkari', region: 'Andhra Pradesh', price: 6800, popularity: 196, newest: 9,
    image: unsplash('photo-1558769132-cb1aea458c5e'),
    images: [unsplash('photo-1558769132-cb1aea458c5e'), unsplash('photo-1586023492125-27b2c045efd7')],
    materials: 'Cotton, natural dyes', dimensions: '40 × 60 in',
    description: 'A narrative textile shaped by hand drawing, block printing and patient dyeing stages.',
  },
  {
    id: 'p4', title: 'Harvest Circle', artisanId: 'a4', artisan: 'Jivya Bhil',
    craft: 'Warli painting', region: 'Maharashtra', price: 2600, popularity: 173, newest: 8,
    image: unsplash('photo-1545987796-200677ee1011'),
    images: [unsplash('photo-1545987796-200677ee1011'), unsplash('photo-1577083552431-6e5fd01aa342')],
    materials: 'Natural pigment, canvas', dimensions: '16 × 20 in',
    description: 'A restrained, symbolic gathering scene inspired by the shared life of a village.',
  },
  {
    id: 'p5', title: 'Indigo Loom Textile', artisanId: 'a3', artisan: 'Lakshmi Reddy',
    craft: 'Kalamkari', region: 'Andhra Pradesh', price: 3900, popularity: 137, newest: 5,
    image: unsplash('photo-1523779917675-b6ed3a42a561'),
    images: [unsplash('photo-1523779917675-b6ed3a42a561')],
    materials: 'Handloom cotton, natural dye', dimensions: '60 × 90 in',
    description: 'A softly dyed cotton textile finished with a hand-printed botanical border.',
  },
]

export const regions = [
  { name: 'Rajasthan', count: 42, position: [26.9124, 75.7873], craft: 'Blue pottery', image: unsplash('photo-1610701596007-11502861dcfa') },
  { name: 'Bihar', count: 31, position: [26.1542, 85.8918], craft: 'Madhubani', image: unsplash('photo-1577083552431-6e5fd01aa342') },
  { name: 'Maharashtra', count: 28, position: [19.076, 72.8777], craft: 'Warli', image: unsplash('photo-1545987796-200677ee1011') },
  { name: 'Andhra Pradesh', count: 36, position: [13.6288, 79.4192], craft: 'Kalamkari', image: unsplash('photo-1558769132-cb1aea458c5e') },
]

export const stories = [
  { id: 's1', title: 'The Forest Remembers', category: 'Artisan interview', excerpt: 'Meera Devi on the inheritance of a line, and the patience of natural colour.', image: unsplash('photo-1577083552431-6e5fd01aa342') },
  { id: 's2', title: 'A River of Blue', category: 'Craft documentary', excerpt: 'Inside Jaipur’s pottery workshops, where earth becomes a lasting surface.', image: unsplash('photo-1610701596007-11502861dcfa') },
  { id: 's3', title: 'Drawing the Living World', category: 'Tradition', excerpt: 'The visual language and storytelling forms of Maharashtra’s Warli painting.', image: unsplash('photo-1545987796-200677ee1011') },
]
