import type { Lang } from './locale'
export type Pref = {
  theme: string
  tone: string
  solid: boolean
  zone: string
  language: Lang
  target: Lang
}
export type Me = Pref & {
  id: string
  name: string
  email: string
  role: string
  twoFactorEnabled: boolean
}
export type Person = {
  id: string
  name: string
  office: string
  role: string
  active: boolean
}
export type Room = {
  id: string
  title: string
  kind: string
  owner: string
  last: number
  created: string
  route?: string
  departure?: string
  members: { person: string; seen: number; delivered: number }[]
  options: { seen: number; pinned: boolean; muted: boolean; mode: string }
  latest?: { created: string; body: string; author: string; removed: boolean }
}
export type Note = {
  fileName?: string
  scan?: string
  id: string
  seq: number
  author: string
  created: string
  body: string
  locale: Lang
  revision: number
  removed: boolean
  pinned: boolean
  important: boolean
  quoted?: { id: string; body: string; removed: boolean }
  reply?: string
  marks: { person: string; kind: string }[]
  phrase?: string
  translation?: { text: string; source: Lang; status: string }
}
export type Task = {
  id: string
  source: string
  owner: string
  creator: string
  title: string
  due: string
  status: string
  roomId: string
  revision: number
  history: string
}
export type Shift = {
  id: string
  author: string
  recipient: string
  roomId: string
  comment: string
  created: string
  accepted?: string
  items: string[]
}
export type Home = {
  shifts: Shift[]
  me: Me
  company: string
  rooms: Room[]
  people: Person[]
  tasks: Task[]
  translation: boolean
}
export type Payload = {
  key: string
  text: string
  reply?: string
  important: boolean
}
export async function api<T = unknown>(
  path: string,
  body?: object,
): Promise<T> {
  const response = await fetch(
    '/api/' + path,
    body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Aeris': '1' },
          body: JSON.stringify(body),
        }
      : {},
  ).catch(() => {
    throw new Error('network')
  })
  if (response.status === 401 && !path.startsWith('auth/')) {
    location.reload()
    throw new Error('login')
  }
  if (!response.ok) {
    const error = (await response.json().catch(() => null))?.error
    throw new Error(error || (response.status === 429 ? 'limit' : 'notSaved'))
  }
  return response.status === 204 ? (undefined as T) : response.json()
}
export const personName = (h: Home, id: string) =>
  h.people.find((p) => p.id === id)?.name || '—'
export const title = (h: Home, r: Room) =>
  r.kind === 'direct'
    ? personName(h, r.members.find((m) => m.person !== h.me.id)!.person)
    : r.title
const clocks = new Map<string, Intl.DateTimeFormat>()
export function time(date: Date | string, zone: string, withDate = false) {
  const key = zone + (withDate ? '/date' : '/time')
  let formatter = clocks.get(key)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      hour: '2-digit',
      minute: '2-digit',
      ...(withDate
        ? { day: '2-digit', month: '2-digit', year: 'numeric' }
        : {}),
    })
    clocks.set(key, formatter)
  }
  return formatter.format(new Date(date))
}
export const iso = (value: string, zone: string) =>
  new Date(
    value +
      ({ 'Asia/Tashkent': '+05:00', 'Asia/Shanghai': '+08:00', UTC: 'Z' }[
        zone
      ] || 'Z'),
  ).toISOString()
export function normalize(s: string) {
  return s.toLowerCase().replace(/[ʻ’‘ʼ']/g, "'")
}

export type Cursor = {
  before?: number
  after?: number
  anchor?: string
  query?: string
}
export type HistoryPage = {
  notes: Note[]
  pins: { id: string; body: string }[]
  older: boolean
  newer: boolean
  version: string
}
export const zoneCode = (zone: string) =>
  zone === 'Asia/Tashkent' ? 'TAS' : zone === 'Asia/Shanghai' ? 'PEK' : 'UTC'
export function localDate(date: string, zone: string, language: Lang) {
  return new Intl.DateTimeFormat(language, {
    timeZone: zone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(date))
}
export function flightTime(date: string, zone: string, language: Lang) {
  return (
    localDate(date, zone, language) +
    ' · ' +
    time(date, zone) +
    ' ' +
    zoneCode(zone)
  )
}
