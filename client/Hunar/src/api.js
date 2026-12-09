import { artisans as curatedArtisans, products as curatedProducts, regions as curatedRegions } from './data/mockData.js'
import { authUiConfig } from './config/auth.js'

export const API_BASE_URL = (import.meta.env?.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '')

export async function apiRequest(path, options = {}) {
  let response = await sendRequest(path, options)
  if (response.status === 401 && shouldRefreshSession(path)) {
    const refreshed = await sendRequest(authUiConfig.endpoints.refresh, { method: 'POST' })
    if (refreshed.ok) response = await sendRequest(path, options)
  }
  const text = await response.text()
  const data = text ? JSON.parse(text) : null
  if (!response.ok) {
    const error = new Error(data?.error || data?.message || 'API request failed')
    error.status = response.status
    error.data = data
    throw error
  }
  return data
}

function shouldRefreshSession(path) {
  return path === authUiConfig.endpoints.currentUser || !path.startsWith('/auth/')
}

function sendRequest(path, options) {
  return fetch(`${API_BASE_URL}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  })
}

export function normalizeArtisan(artisan) {
  if (!artisan) return null
  const searchText = [
    artisan.crafts?.name,
    artisan.display_name,
    artisan.bio,
    artisan.regions?.name,
    artisan.regions?.state,
  ].filter(Boolean).join(' ').toLowerCase()
  const visual = curatedArtisans.find(item =>
    searchText.includes(item.craft.toLowerCase()) ||
    searchText.includes(item.state.toLowerCase()),
  ) || (searchText.includes('ajrakh') ? curatedArtisans[2] : curatedArtisans[0])
  const craft = artisan.crafts?.name || inferCraft(searchText) || ''
  const region = artisan.regions?.name || ''
  return {
    id: artisan.id,
    slug: artisan.slug,
    name: artisan.display_name,
    craft,
    region,
    state: artisan.regions?.state || '',
    village: artisan.village_name || '',
    verified: artisan.verification_status === 'verified',
    portrait: artisan.profile_photo_url || visual.portrait,
    cover: artisan.profile_photo_url || visual.cover,
    bio: artisan.bio || '',
    headline: artisan.headline || visual.headline,
    intro: artisan.bio || visual.intro,
    stars: 0,
  }
}

export function selectCarouselArtisans(rows) {
  const backendArtisans = (Array.isArray(rows) ? rows : [])
    .map(normalizeArtisan)
    .filter(item => item && (item.craft || item.region || item.bio))
  return backendArtisans.length >= 2
    ? backendArtisans
    : curatedArtisans.map(item => ({ ...item, isVisualFallback: true }))
}

export function normalizeProduct(product, artisan) {
  if (!product) return null
  const productText = [
    product.title,
    product.description,
    product.category,
  ].filter(Boolean).join(' ').toLowerCase()
  const searchText = `${productText} ${artisan?.craft || ''} ${artisan?.region || ''}`.toLowerCase()
  const visual = findProductVisual(productText || searchText)
  const images = (product.product_images || []).map(image => image.public_url).filter(Boolean)
  const image = images[0] || visual.image
  const region = inferRegion(productText) || artisan?.region || inferRegion(searchText) || visual.region
  return {
    id: product.id,
    title: product.title || '',
    artisanId: artisan?.id || '',
    artisanSlug: artisan?.slug || '',
    artisan: artisan?.name || '',
    craft: inferCraft(productText) || artisan?.craft || inferCraft(searchText) || product.category || '',
    region,
    price: Number(product.price_inr ?? 0),
    popularity: 0,
    newest: product.created_at ? new Date(product.created_at).getTime() : 0,
    image,
    images: images.length ? images : visual.images,
    materials: '',
    dimensions: '',
    description: product.description || '',
  }
}

export function normalizeRegion(region, index = 0) {
  if (!region) return null
  const searchText = `${region.name || ''} ${region.state || ''}`.toLowerCase()
  const matchedRegion = curatedRegions.find(item =>
    searchText.includes(item.name.toLowerCase()) ||
    searchText.includes(item.craft.toLowerCase()),
  )
  const visual = matchedRegion ||
    curatedRegions[index % curatedRegions.length]
  const textileRegion = searchText.includes('kutch') ||
    searchText.includes('gujarat') ||
    searchText.includes('varanasi') ||
    searchText.includes('uttar pradesh')
  const hasBackendPosition = region.centroid_lat != null && region.centroid_lng != null
  return {
    ...region,
    image: matchedRegion?.image || (textileRegion ? curatedProducts[4].image : visual.image),
    position: hasBackendPosition || matchedRegion
      ? [
          region.centroid_lat ?? visual.position[0],
          region.centroid_lng ?? visual.position[1],
        ].map(Number)
      : null,
  }
}

function inferCraft(searchText) {
  if (searchText.includes('blue pottery')) return 'Jaipur blue pottery'
  if (searchText.includes('ajrakh')) return 'Ajrakh block print'
  if (searchText.includes('banarasi')) return 'Banarasi handloom'
  return curatedArtisans.find(item => searchText.includes(item.craft.toLowerCase()))?.craft || ''
}

function inferRegion(searchText) {
  if (searchText.includes('kutch') || searchText.includes('gujarat')) return 'Kutch'
  if (searchText.includes('varanasi') || searchText.includes('uttar pradesh')) return 'Varanasi'
  return curatedRegions.find(item =>
    searchText.includes(item.name.toLowerCase()) ||
    searchText.includes(item.craft.toLowerCase()),
  )?.name || ''
}

function findProductVisual(searchText) {
  if (searchText.includes('madhubani')) return curatedProducts[0]
  if (searchText.includes('blue pottery')) return curatedProducts[1]
  if (searchText.includes('warli')) return curatedProducts[3]
  if (searchText.includes('ajrakh') || searchText.includes('banarasi') ||
      searchText.includes('handloom') || searchText.includes('textile')) {
    return curatedProducts[4]
  }
  if (searchText.includes('kalamkari')) return curatedProducts[2]
  return curatedProducts[0]
}

export function normalizeCart(data) {
  return {
    id: data?.id,
    items: (data?.items || []).map(item => ({
      id: item.id,
      productId: item.product_id,
      quantity: item.quantity,
      title: item.product?.title || '',
      price: Number(item.product?.price_inr ?? 0),
      image: item.product?.primary_image || findProductVisual(item.product?.title?.toLowerCase() || '').image,
      craft: inferCraft(item.product?.title?.toLowerCase() || ''),
      lineTotal: Number(item.line_total_inr ?? 0),
    })),
    subtotal: Number(data?.subtotal_inr ?? 0),
  }
}

export function normalizeOrder(order) {
  if (!order) return null
  return {
    id: order.id,
    status: order.status,
    total: Number(order.total_inr ?? 0),
    createdAt: order.created_at || null,
    items: (order.order_items || []).map(item => ({
      id: item.id,
      productId: item.product_id,
      title: item.product?.title || '',
      image: item.product?.primary_image || '',
      quantity: item.quantity,
      unitPrice: Number(item.unit_price_inr ?? 0),
    })),
  }
}

export function normalizeArtisanOrderItem(item) {
  if (!item) return null
  return {
    id: item.id,
    productId: item.product_id,
    title: item.products?.title || '',
    quantity: item.quantity,
    unitPrice: Number(item.unit_price_inr ?? 0),
    orderId: item.orders?.id || '',
    orderStatus: item.orders?.status || '',
    orderedAt: item.orders?.created_at || null,
  }
}
