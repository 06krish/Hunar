import { useEffect, useState } from 'react'
import { CircleMarker, MapContainer, Popup, TileLayer } from 'react-leaflet'
import { Link } from 'react-router-dom'
import { apiRequest, normalizeRegion } from '../../api'

export default function CraftsPage() {
  const [regions, setRegions] = useState([])
  const [crafts, setCrafts] = useState([])
  useEffect(() => {
    let active = true
    Promise.all([apiRequest('/regions'), apiRequest('/crafts')])
      .then(([regionData, craftData]) => {
        if (!active) return
        setRegions((regionData.regions || []).map(normalizeRegion).filter(Boolean))
        setCrafts(craftData.crafts || [])
      })
      .catch(() => {
        if (active) {
          setRegions([])
          setCrafts([])
        }
      })
    return () => { active = false }
  }, [])
  const craftsByRegion = regionId => crafts
    .filter(craft => craft.region_id === regionId)
    .map(craft => craft.name)
    .filter(Boolean)
  return (
    <section className="crafts-page">
      <div className="page-heading"><p className="eyebrow">A map of making</p><h1>Crafts grow from place</h1>
        <p>Explore the regional traditions, materials and makers that shape each practice.</p></div>
      <div className="map-layout">
        <MapContainer center={[21.2, 79.1]} zoom={4.5} scrollWheelZoom={false} className="craft-map">
          <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          {regions.filter(region => region.position).map(region => <CircleMarker key={region.id} center={region.position} radius={9}
            pathOptions={{ color: '#315f45', fillColor: '#c4a468', fillOpacity: 0.9 }}>
            <Popup><b>{region.name}</b><br />{craftsByRegion(region.id).join(', ')}</Popup>
          </CircleMarker>)}
        </MapContainer>
        <div className="region-list">{regions.map(region => <article key={region.id}>
          <img src={region.image} alt="" loading="lazy" /><div><p className="eyebrow">{craftsByRegion(region.id).join(', ')}</p>
            <h2>{region.name}</h2><p>{region.state || ''}</p></div>
          <Link to={`/discover?region=${encodeURIComponent(region.name)}`} aria-label={`Discover ${region.name} crafts`}>↗</Link>
        </article>)}</div>
      </div>
      <p className="map-note">Map markers are illustrative and point to representative craft regions.</p>
    </section>
  )
}
