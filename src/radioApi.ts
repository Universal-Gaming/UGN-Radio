export type Station = {
  stationuuid: string
  name: string
  url: string
  url_resolved?: string
  homepage?: string
  favicon?: string
  country?: string
  countrycode?: string
  language?: string
  tags?: string
  codec?: string
  bitrate?: number
  lastcheckok?: number
  votes?: number
  geo_lat?: number | null
  geo_long?: number | null
}

export const RADIO_MIRRORS = ['de1.api.radio-browser.info', 'nl1.api.radio-browser.info', 'fi1.api.radio-browser.info']

export function safeStreamUrl(value?: string) {
  if (!value) return null
  try {
    const url = new URL(value)
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null
    if (typeof window !== 'undefined' && window.location.protocol === 'https:' && url.protocol === 'http:') url.protocol = 'https:'
    return url.href
  } catch { return null }
}

export async function searchStations(params: URLSearchParams, signal?: AbortSignal) {
  let lastError: unknown
  for (const host of RADIO_MIRRORS) {
    try {
      const response = await fetch(`https://${host}/json/stations/search?${params}`, { signal })
      if (!response.ok) throw new Error(`Radio Browser returned ${response.status}`)
      const data = await response.json()
      if (!Array.isArray(data)) throw new Error('Invalid station response')
      const unique = new Map<string, Station>()
      for (const station of data as Station[]) {
        if (!station.stationuuid) continue
        if (!unique.has(station.stationuuid)) unique.set(station.stationuuid, station)
      }
      return [...unique.values()]
    } catch (error) {
      if (signal?.aborted) throw error
      lastError = error
    }
  }
  throw lastError ?? new Error('Station directory unavailable')
}
