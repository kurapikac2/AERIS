import { useEffect, useRef, useState } from 'react'
import {
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
} from '@microsoft/signalr'
import {
  CheckSquare2,
  ChevronRight,
  MessagesSquare,
  Plane,
  Plus,
  Search,
  Settings2,
  SquarePen,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import {
  api,
  normalize,
  flightTime,
  type Cursor,
  type HistoryPage,
  personName,
  time,
  title,
  type Home,
  type Note,
  type Room,
  type Task,
  type Payload,
} from './api'
import { Avatar, Clock, Icon, Logo, type ThemeProps } from './parts'
import { Panel } from './Panel'
import { Thread } from './Thread'

export type Popup = { kind: string; n?: Note; task?: Task; person?: string }
export type Ops = ThemeProps & {
  h: Home
  room?: Room
  notes: Note[]
  pins: HistoryPage['pins']
  history: HistoryPage
  resetQuery: number
  navigate: (cursor: Cursor) => void
  loading: boolean
  refresh: () => Promise<void>
  open: (x: Popup) => void
  close: () => void
  select: (id: string, target?: string) => void
  run: (path: string, b?: object) => Promise<void>
  fail: (key: string) => void
}
type Queue = { room: string; payload: Payload; status: string }
const tabs = [
  ['chats', MessagesSquare],
  ['flights', Plane],
  ['tasks', CheckSquare2],
  ['people', Users],
] as const
const emptyHistory: HistoryPage = {
  notes: [],
  pins: [],
  older: false,
  newer: false,
  version: '',
}
export function Workspace(props: ThemeProps) {
  const { p, t } = props
  const [h, home] = useState<Home>(),
    [history, showHistory] = useState(emptyHistory),
    [loading, setLoading] = useState(false),
    [active, change] = useState(''),
    [tab, page] = useState('chats'),
    [q, search] = useState(''),
    [unread, filter] = useState(false),
    [popup, modal] = useState<Popup>(),
    [err, fail] = useState(''),
    [away, offline] = useState(false)
  const [resetQuery, resetThread] = useState(0)
  const [queue, update] = useState<Queue[]>([])
  const [notice, notify] = useState<string>()
  const previous = useRef<Home | undefined>(undefined)
  const key = useRef(''),
    running = useRef(false),
    again = useRef(false),
    target = useRef(''),
    drafts = useRef<Record<string, string>>({})
  const inflight = useRef(new Set<string>())
  const notes = history.notes
  const request = useRef<Cursor & { version?: string }>({})
  const trigger = useRef<HTMLElement | null>(null)
  function navigate(cursor: Cursor) {
    request.current = { ...cursor }
    setLoading(true)
    void refresh()
  }
  function select(id: string, anchor = '') {
    const prior = key.current
    const room = previous.current?.rooms.find((x) => x.id === id)
    const seen = room?.options.seen ?? 0
    const fromUnread = room && room.last - seen > 48
    request.current = anchor
      ? { anchor }
      : fromUnread
        ? { after: Math.max(0, seen - 3) }
        : {}
    if (prior !== id) showHistory(emptyHistory)
    setLoading(!!id)
    if (!prior && id) trigger.current = document.activeElement as HTMLElement
    if (!id && prior)
      requestAnimationFrame(() => {
        const el = trigger.current
        const fallback =
          document.querySelector<HTMLElement>('.items .item') ??
          document.querySelector<HTMLElement>('.inbox input')
        ;(el?.isConnected && el.offsetWidth ? el : fallback)?.focus({
          preventScroll: true,
        })
      })
    key.current = id
    target.current = anchor
    if (id && prior === id) resetThread((count) => count + 1)
    change(id)
    modal(undefined)
    void refresh()
  }
  async function refresh() {
    if (running.current) {
      again.current = true
      return
    }
    running.current = true
    try {
      do {
        again.current = false
        const id = key.current,
          data = await api<Home>('home')
        const prior = previous.current
        if (prior && prior.me.id !== data.me.id) {
          location.reload()
          return
        }
        if (prior) {
          const changed = data.rooms.find(
            (r) =>
              r.id !== id &&
              !r.options.muted &&
              r.latest &&
              r.latest.author !== data.me.id &&
              r.last > (prior.rooms.find((x) => x.id === r.id)?.last ?? 0),
          )
          if (changed) notify(changed.id)
        }
        previous.current = data
        home(data)
        offline(false)
        if (id && id === key.current) {
          if (!data.rooms.some((r) => r.id === id)) {
            select('')
            continue
          }
          const cursor = request.current
          const latest = await api<HistoryPage | undefined>(
            'rooms/' + id + '/window',
            cursor,
          )
          if (id === key.current && cursor === request.current) {
            if (latest) {
              cursor.version = latest.version
              // Rejoin the live tail after navigating through an older window.
              if (
                !latest.newer &&
                !cursor.query &&
                latest.notes.length === 48
              ) {
                request.current = { version: latest.version }
              }
              showHistory(latest)
            }
            setLoading(false)
          }
        }
      } while (again.current)
    } catch (e) {
      const msg = (e as Error).message
      if (msg === 'denied') {
        showHistory(emptyHistory)
        modal(undefined)
        change('')
        key.current = ''
      }
      if (msg === 'network') offline(true)
      else fail(msg)
    } finally {
      running.current = false
      if (again.current) void refresh()
      else setLoading(false)
    }
  }
  async function run(path: string, b: object = {}) {
    try {
      await api(path, b)
      await refresh()
    } catch (e) {
      fail((e as Error).message)
      await refresh()
    }
  }
  async function send(id: string, payload: Payload) {
    if (inflight.current.has(payload.key)) return
    inflight.current.add(payload.key)
    update((list) => [
      ...list.filter((x) => x.payload.key !== payload.key),
      { room: id, payload, status: 'pending' },
    ])
    try {
      await api('rooms/' + id + '/messages', payload)
      update((list) => list.filter((x) => x.payload.key !== payload.key))
      await refresh()
    } catch (e) {
      const msg = (e as Error).message
      if (msg !== 'network') fail(msg)
      update((list) =>
        list.map((x) =>
          x.payload.key === payload.key
            ? { ...x, status: msg === 'network' ? 'network' : 'failed' }
            : x,
        ),
      )
    } finally {
      inflight.current.delete(payload.key)
    }
  }
  useEffect(() => {
    const conn = new HubConnectionBuilder()
      .withUrl('/live')
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Error)
      .build()
    conn.on('sync', refresh)
    conn.onreconnected(refresh)
    conn.onclose(() => void refresh())
    conn.start().catch(() => void refresh())
    void refresh()
    const timer = setInterval(() => {
      if (conn.state === HubConnectionState.Disconnected) {
        void conn.start().catch(() => offline(true))
      }
      void refresh()
    }, 12000)
    window.addEventListener('online', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('online', refresh)
      window.removeEventListener('focus', refresh)
      void conn.stop()
    }
  }, [])
  useEffect(() => {
    const retry = () =>
      queue
        .filter((x) => x.status === 'network')
        .forEach((x) => send(x.room, x.payload))
    const before = (e: BeforeUnloadEvent) => {
      if (queue.length || Object.values(drafts.current).some(Boolean))
        e.preventDefault()
    }
    const id = setInterval(retry, 5000)
    window.addEventListener('online', retry)
    window.addEventListener('beforeunload', before)
    return () => {
      clearInterval(id)
      window.removeEventListener('online', retry)
      window.removeEventListener('beforeunload', before)
    }
  }, [queue])
  useEffect(() => {
    if (!h) return
    for (const r of h.rooms) {
      if (
        r.last > (r.members.find((m) => m.person === h.me.id)?.delivered || 0)
      )
        void api('rooms/' + r.id + '/receipt', {
          seq: r.last,
          read: false,
        }).catch(() => {})
    }
  }, [h])
  function jump(anchor: string) {
    const el = document.getElementById(anchor)
    if (el) {
      el.scrollIntoView({ block: 'center' })
      el.focus({ preventScroll: true })
      target.current = ''
    }
  }
  useEffect(() => {
    if (!loading && target.current) jump(target.current)
  }, [notes, loading])
  if (!h)
    return (
      <main className="loading">
        {err || away ? (
          <button onClick={refresh}>{t('retry')}</button>
        ) : (
          <span className="spinner" />
        )}
      </main>
    )
  const room = h.rooms.find((r) => r.id === active)
  const alertRoom = h.rooms.find(
    (r) => r.id === notice && r.id !== active && !r.options.muted,
  )
  const open = (x: Popup) => modal(x),
    close = () => modal(undefined)
  const ops: Ops = {
    ...props,
    h,
    room,
    notes,
    history,
    pins: history.pins,
    navigate,
    loading,
    resetQuery,
    refresh,
    open,
    close,
    select,
    run,
    fail,
  }
  const matches = (s: string) => normalize(s).includes(normalize(q.trim()))
  const roomMatches = (r: Room) => {
    if (!q.trim()) return true
    const fields = [title(h, r), r.route, r.latest?.body]
    if (r.departure) {
      const numeric = time(r.departure, p.zone, true).slice(0, 10)
      fields.push(
        numeric,
        flightTime(r.departure, p.zone, p.language),
        numeric.replaceAll('/', '.'),
        numeric.split('/').reverse().join('-'),
      )
    }
    return matches(fields.join(' '))
  }
  const rooms = h.rooms
    .filter(
      (r) =>
        (tab !== 'flights' || r.kind === 'flight') &&
        (!unread || r.last > r.options.seen) &&
        roomMatches(r),
    )
    .sort(
      (a, b) =>
        Number(b.options.pinned) - Number(a.options.pinned) ||
        (b.latest?.created || b.created).localeCompare(
          a.latest?.created || a.created,
        ),
    )
  const people = h.people.filter((a) => a.active && a.id !== h.me.id)
  const canInvite = h.me.role === 'admin',
    canCreate =
      tab === 'flights'
        ? h.me.role !== 'staff'
        : tab !== 'tasks' && (tab !== 'people' || canInvite)
  const needsInvite = !people.length && canInvite
  const createKind =
    tab === 'people' || needsInvite
      ? 'inviteBtn'
      : tab === 'flights'
        ? 'flight'
        : 'new'
  const create = () => open({ kind: createKind })
  const primary = createKind === 'flight' ? 'newFlight' : createKind
  const hasFlights = h.rooms.some((x) => x.kind === 'flight')
  const heading =
    tab === 'flights'
      ? hasFlights
        ? 'pickFlight'
        : 'noFlights'
      : tab === 'chats'
        ? needsInvite
          ? 'welcome'
          : 'choose'
        : tab
  const hint =
    tab === 'flights'
      ? needsInvite
        ? 'welcomeText'
        : hasFlights || canCreate
          ? 'flightHint'
          : 'waitFlight'
      : tab === 'tasks'
        ? 'taskHint'
        : tab === 'people'
          ? 'peopleHint'
          : needsInvite
            ? 'welcomeText'
            : ''
  const HeroIcon = tabs.find(([k]) => k === tab)![1]
  const showAction = canCreate && (people.length > 0 || canInvite)
  const mainAction = showAction && (
    <button className="primary" onClick={create}>
      {createKind === 'inviteBtn' ? <UserPlus /> : <Plus />}
      {t(primary)}
    </button>
  )
  const choose = (x: string) => {
    page(x)
    filter(false)
    search('')
    if (innerWidth < 680) select('')
  }
  const items =
    tab === 'people'
      ? h.people
          .filter((a) => a.active && matches(a.name))
          .map((a) => (
            <button
              className="item"
              key={a.id}
              onClick={() =>
                a.id === h.me.id
                  ? open({ kind: 'prefs' })
                  : open({ kind: 'person', person: a.id })
              }
            >
              <Avatar name={a.name} />
              <span>
                <strong>{a.name}</strong>
                <small>
                  {t(a.office)} · {t(a.role)}
                </small>
              </span>
              <ChevronRight />
            </button>
          ))
      : tab === 'tasks'
        ? h.tasks
            .filter((a) => matches(a.title))
            .map((a) => (
              <button
                className="item"
                key={a.id}
                onClick={() => open({ kind: 'tasks', task: a })}
              >
                <CheckSquare2 />
                <span>
                  <strong>{a.title}</strong>
                  <small>
                    {t(a.status)} · {time(a.due, p.zone, true)}
                  </small>
                </span>
              </button>
            ))
        : rooms.map((r) => {
            const count = r.last - r.options.seen,
              name = title(h, r)
            const depart = r.departure
            return (
              <button
                className={depart ? 'item flightRow' : 'item'}
                key={r.id}
                aria-current={r.id === active}
                onClick={() => select(r.id)}
              >
                {depart ? (
                  <div className="flightDate" aria-hidden="true">
                    <small>
                      {new Intl.DateTimeFormat(p.language, {
                        timeZone: p.zone,
                        month: 'short',
                      }).format(new Date(depart))}
                    </small>
                    {time(depart, p.zone, true).slice(0, 2)}
                  </div>
                ) : (
                  <Avatar name={name} />
                )}
                <span>
                  <strong>
                    {name}
                    {depart && (
                      <span className="route">
                        {' '}
                        · {r.route?.replace('-', ' → ')}
                      </span>
                    )}
                  </strong>
                  {depart ? (
                    <small>{flightTime(depart, p.zone, p.language)}</small>
                  ) : (
                    <small>
                      {r.latest
                        ? r.latest.removed
                          ? t('removed')
                          : r.latest.body
                        : t(r.kind)}
                    </small>
                  )}
                </span>
                <div className="meta">
                  {!depart && time(r.latest?.created || r.created, p.zone)}
                  {count > 0 && r.latest?.author !== h.me.id ? (
                    <b>{count}</b>
                  ) : r.options.pinned ? (
                    '•'
                  ) : (
                    ''
                  )}
                </div>
              </button>
            )
          })
  return (
    <main className={'desk ' + (active ? 'active' : '')}>
      <nav className="glass rail" aria-label="AERIS">
        <Logo />
        {tabs.map(([k, I]) => (
          <button
            key={k}
            title={t(k)}
            aria-current={tab === k}
            onClick={() => choose(k)}
          >
            <I />
            <span>{t(k)}</span>
          </button>
        ))}
        <Icon
          className="prefs"
          label={t('prefs')}
          onClick={() => open({ kind: 'prefs' })}
        >
          <Settings2 />
        </Icon>
      </nav>
      <section className="glass inbox">
        <div className="row">
          <div className="org">
            <small>{h.company}</small>
            <h1>{t(tab)}</h1>
          </div>
          {showAction && (
            <Icon label={t(createKind)} className="soft" onClick={create}>
              {createKind === 'inviteBtn' ? <UserPlus /> : <SquarePen />}
            </Icon>
          )}
        </div>
        <div className="field">
          <Search />
          <input
            aria-label={t('search')}
            placeholder={t('search')}
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          {q && (
            <Icon label={t('close')} onClick={() => search('')}>
              <X />
            </Icon>
          )}
        </div>
        {tab === 'chats' && (
          <div className="filters">
            {[false, true].map((flag) => (
              <button
                key={String(flag)}
                aria-pressed={unread === flag}
                onClick={() => filter(flag)}
              >
                {t(flag ? 'unread' : 'all')}
              </button>
            ))}
          </div>
        )}
        <div className="items">
          {tab === 'tasks' &&
            h.shifts.map((s) => (
              <button
                className="item"
                key={s.id}
                onClick={() => {
                  select(s.roomId)
                  open({ kind: 'shifts' })
                }}
              >
                <CheckSquare2 />
                <span>
                  <strong>{t(s.accepted ? 'accepted' : 'shifts')}</strong>
                  <small>{s.comment}</small>
                </span>
              </button>
            ))}
          {items.length ? (
            items
          ) : tab === 'tasks' && h.shifts.length ? null : (
            <div className="empty">
              <HeroIcon />
              <strong>
                {t(
                  q
                    ? 'none'
                    : unread
                      ? 'allRead'
                      : tab === 'flights'
                        ? 'noFlights'
                        : 'empty',
                )}
              </strong>
              {q ? (
                <button className="soft" onClick={() => search('')}>
                  {t('clearSearch')}
                </button>
              ) : unread ? (
                <button className="soft" onClick={() => filter(false)}>
                  {t('allChats')}
                </button>
              ) : (
                <div className="smallPrompt">
                  {hint && <p>{t(hint)}</p>}
                  {mainAction}
                </div>
              )}
            </div>
          )}
        </div>
        <button className="account" onClick={() => open({ kind: 'prefs' })}>
          <Avatar name={h.me.name} />
          <strong>{h.me.name}</strong>
          <ChevronRight />
        </button>
      </section>
      {room ? (
        <Thread
          key={room.id}
          {...ops}
          r={room}
          send={send}
          queue={queue.filter((x) => x.room === room.id)}
          drafts={drafts.current}
        />
      ) : (
        <section className="glass welcome">
          <div className="row">
            <Logo />
            <Clock t={t} />
          </div>
          <div className="hub">
            <div className="routeMark" aria-hidden="true">
              <i />
              <HeroIcon />
              <i />
            </div>
            <h1>{t(heading)}</h1>
            <p>{hint ? t(hint) : h.company}</p>
            {mainAction}
          </div>
          <span />
        </section>
      )}
      {alertRoom && !err && !away && (
        <div className="notice row" role="status">
          <button
            onClick={() => {
              notify(undefined)
              select(alertRoom.id)
            }}
          >
            <MessagesSquare />
            {title(h, alertRoom)}{' '}
            {alertRoom.departure &&
              flightTime(alertRoom.departure, p.zone, p.language)}
          </button>
          <Icon label={t('close')} onClick={() => notify(undefined)}>
            <X />
          </Icon>
        </div>
      )}
      {(err || away) && (
        <button
          role="alert"
          className="notice"
          onClick={() => {
            fail('')
            void refresh()
          }}
        >
          {t(err || 'network')}
          <X />
        </button>
      )}
      {popup && <Panel key={popup.kind} {...ops} popup={popup} />}
    </main>
  )
}
