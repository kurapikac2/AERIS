import { useEffect, useRef, useState } from 'react'
import {
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
} from '@microsoft/signalr'
import {
  ArrowRight,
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
export function Workspace(props: ThemeProps) {
  const { p, t } = props
  const [h, home] = useState<Home>(),
    [notes, setNotes] = useState<Note[]>([]),
    [active, change] = useState(''),
    [tab, page] = useState('chats'),
    [q, search] = useState(''),
    [unread, filter] = useState(false),
    [popup, modal] = useState<Popup>(),
    [err, fail] = useState(''),
    [away, offline] = useState(false)
  const [queue, update] = useState<Queue[]>([])
  const [notice, notify] = useState<string>()
  const previous = useRef<Home | undefined>(undefined)
  const key = useRef(''),
    running = useRef(false),
    again = useRef(false),
    target = useRef(''),
    drafts = useRef<Record<string, string>>({})
  const inflight = useRef(new Set<string>())
  function select(id: string, anchor = '') {
    if (key.current !== id) setNotes([])
    key.current = id
    target.current = anchor
    change(id)
    modal(undefined)
    void refresh()
    if (anchor && document.getElementById(anchor)) jump(anchor)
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
          const latest = await api<Note[]>('rooms/' + id)
          if (id === key.current) setNotes(latest)
        }
      } while (again.current)
    } catch (e) {
      const msg = (e as Error).message
      if (msg === 'denied') {
        setNotes([])
        modal(undefined)
        change('')
        key.current = ''
      }
      if (msg === 'network') offline(true)
      else fail(msg)
    } finally {
      running.current = false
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
    if (target.current) jump(target.current)
  }, [notes])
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
    refresh,
    open,
    close,
    select,
    run,
    fail,
  }
  const matches = (s: string) => normalize(s).includes(normalize(q.trim()))
  const rooms = h.rooms
    .filter(
      (r) =>
        (tab !== 'flights' || r.kind === 'flight') &&
        (!unread || r.last > r.options.seen) &&
        matches(
          title(h, r) + ' ' + (r.route || '') + ' ' + (r.latest?.body || ''),
        ),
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
  const create = () =>
    open({
      kind:
        tab === 'people' || (!people.length && canInvite)
          ? 'inviteBtn'
          : tab === 'flights'
            ? 'flight'
            : 'new',
    })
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
            return (
              <button
                className="item"
                key={r.id}
                aria-current={r.id === active}
                onClick={() => select(r.id)}
              >
                <Avatar name={name} />
                <span>
                  <strong>{name}</strong>
                  <small>
                    {r.route ? r.route + ' · ' : ''}
                    {r.latest
                      ? r.latest.removed
                        ? t('removed')
                        : r.latest.body
                      : t(r.kind)}
                  </small>
                </span>
                <div className="meta">
                  {time(r.latest?.created || r.created, p.zone)}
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
          {canCreate && (
            <Icon
              label={t(
                tab === 'people'
                  ? 'inviteBtn'
                  : tab === 'flights'
                    ? 'flight'
                    : 'new',
              )}
              className="soft"
              onClick={create}
            >
              {tab === 'people' ? <UserPlus /> : <SquarePen />}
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
                  change(s.roomId)
                  key.current = s.roomId
                  setNotes([])
                  void refresh()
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
              <MessagesSquare />
              {t(q ? 'none' : 'empty')}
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
            <span className="seal">
              <Plane />
            </span>
            <h1>{t(people.length ? 'choose' : 'welcome')}</h1>
            <p>{!people.length && canInvite ? t('welcomeText') : h.company}</p>
            {(people.length > 0 || canInvite) && (
              <button
                className="primary"
                onClick={() =>
                  open({ kind: people.length ? 'new' : 'inviteBtn' })
                }
              >
                {people.length ? <Plus /> : <UserPlus />}
                {t(people.length ? 'new' : 'inviteBtn')}
                <ArrowRight />
              </button>
            )}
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
            {title(h, alertRoom)}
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
