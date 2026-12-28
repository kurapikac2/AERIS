import { useEffect, useState } from 'react'
import { ArrowRight, LogOut, ShieldCheck, UserRoundX } from 'lucide-react'
import { api, iso, localDate, personName, time, title, type Pref } from './api'
import {
  Avatar,
  Copy,
  Countries,
  Dialog,
  langList,
  Pick,
  sky,
  Tools,
  uz,
} from './parts'
import { type Ops, type Popup } from './Workspace'
import { type Lang } from './locale'

export function Panel(o: Ops & { popup: Popup }) {
  const {
    popup: { kind, n, person, task },
    h,
    p,
    t,
    room: r,
    set,
    open,
    close,
    select,
    refresh,
  } = o
  const [before] = useState(p),
    [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [link, show] = useState('')
  const [type, choose] = useState(kind === 'flight' ? 'flight' : 'direct'),
    [office, site] = useState('uz'),
    [role, appoint] = useState('staff'),
    [date, when] = useState(''),
    [zone, zoneSet] = useState(p.zone)
  const [sessions, devices] = useState<
      { id: string; device: string; current: boolean; created: string }[]
    >([]),
    [secret, key] = useState(''),
    [codes, recovery] = useState<string[]>([])
  const [audit, events] = useState<
    { actor: string; kind: string; created: string }[]
  >([])
  const [source, from] = useState<Lang>('zh'),
    [target, to] = useState<Lang>('ru')
  const opts = (keys: string[]) => keys.map((k) => [k, t(k)])
  const peer = h.people.find((a) => a.id === person),
    eligible = h.people.filter((a) => a.id !== h.me.id && a.active)
  const live = o.notes.find((note) => note.id === n?.id)
  const stale =
    kind === 'addTask' &&
    (!live || live.removed || live.revision !== n?.revision)
  const translation = n?.phrase || n?.translation?.text
  const [customTitle, editTitle] = useState<string>()
  const [useTranslation, translateTitle] = useState(
    Boolean(translation && r?.options.mode !== 'off'),
  )
  const initialTitle = ((useTranslation && translation) || n?.body || '').slice(
    0,
    140,
  )
  function cancel() {
    if (kind === 'prefs') set(before)
    close()
  }
  const getSessions = () =>
    api<typeof sessions>('sessions')
      .then(devices)
      .catch((e) => fail(e.message))
  useEffect(() => {
    if (kind === 'security') void getSessions()
    if (kind === 'audit')
      void api<typeof audit>('audit')
        .then(events)
        .catch((e) => fail(e.message))
    if (peer) appoint(peer.role)
  }, [])
  async function action(fn: () => Promise<void>) {
    if (busy) return
    wait(true)
    fail('')
    try {
      await fn()
    } catch (e) {
      fail((e as Error).message)
    } finally {
      wait(false)
    }
  }
  async function create(body: object) {
    const res = await api<{ id: string }>('rooms', body)
    select(res.id)
  }
  const logOut = (id: string) =>
    action(async () => {
      await api('logout/' + id, {})
      if (id === 'self') location.reload()
      else await getSessions()
    })
  const submit = (data: FormData) =>
    action(async () => {
      const fields = Object.fromEntries(data)
      if (kind === 'inviteBtn') {
        const result = await api<{ token: string }>('invites', {
          ...fields,
          role,
          office,
        })
        show(location.origin + '/#invite=' + result.token)
        return
      }
      if (kind === 'prefs') await api('preferences', p)
      if (kind === 'new' || kind === 'flight') {
        await create({
          ...fields,
          kind: type,
          people: data.getAll('people'),
          departure: date ? iso(date, zone) : null,
        })
        return
      }
      if (kind === 'edit')
        await api('notes/' + n!.id, {
          kind: 'edit',
          text: fields.text,
          revision: n!.revision,
        })
      if (kind === 'addTask') {
        if (stale) return
        await api('tasks', {
          ...fields,
          due: iso(date, zone),
          source: n!.id,
          revision: n!.revision,
        })
      }
      if (kind === 'shift' && r)
        await api('rooms/' + r.id + '/handover', {
          ...fields,
          items: data.getAll('items'),
        })
      if (kind === 'phrase') await api('phrases', { ...fields, source, target })
      if (kind === 'security') {
        const res = await api<{ codes: string[] }>('mfa/confirm', fields)
        recovery(res.codes)
        key('')
        await refresh()
        return
      }
      await refresh()
      close()
    })
  const zones = [
    [uz, t('tas')],
    [sky, t('pek')],
    ['UTC', 'UTC'],
  ]
  const slot = (
    <>
      <label>
        {t(kind === 'flight' ? 'depart' : 'due')}
        <input
          type="datetime-local"
          required
          value={date}
          onChange={(e) => when(e.target.value)}
        />
      </label>
      <Pick label={t('zone')} value={zone} list={zones} change={zoneSet} />
      {date && (
        <div className="timePair" aria-live="polite">
          {[uz, sky].map((z) => {
            const instant = iso(date, zone)
            const day = (tz: string) =>
              new Intl.DateTimeFormat('sv-SE', { timeZone: tz }).format(
                new Date(instant),
              )
            return (
              <div key={z}>
                <span>{t(z === uz ? 'tas' : 'pek')}</span>
                <strong>
                  {localDate(instant, z, p.language)} · {time(instant, z)}
                </strong>
                {day(zone) !== day(z) && (
                  <small>{t(day(zone) < day(z) ? 'nextDay' : 'prevDay')}</small>
                )}
              </div>
            )
          })}
        </div>
      )}
    </>
  )
  const btn = (
    <button disabled={busy || stale} className="primary">
      {t(
        kind === 'new' || kind === 'flight'
          ? 'create'
          : kind === 'inviteBtn'
            ? 'inviteBtn'
            : 'save',
      )}
      <ArrowRight />
    </button>
  )
  const option = (k: string) =>
    action(async () => {
      await api('rooms/' + r!.id + '/option/' + k, {})
      await refresh()
    })
  return (
    <Dialog title={peer?.name || t(kind)} close={cancel} t={t}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void submit(new FormData(e.currentTarget))
        }}
      >
        {kind === 'prefs' && (
          <>
            <div className="row">
              <strong>{h.me.name}</strong>
              <Tools {...{ p, set, t }} />
            </div>
            <Countries {...{ p, set, t }} />
            <Pick
              label={t('ui')}
              list={langList}
              value={p.language}
              change={(v) => set({ ...p, language: v as Lang })}
            />
            <Pick
              label={t('target')}
              list={langList}
              value={p.target}
              change={(v) => set({ ...p, target: v as Lang })}
            />
            <Pick
              label={t('zone')}
              list={zones}
              value={p.zone}
              change={(zone) => set({ ...p, zone })}
            />
            {btn}
            <div className="row links">
              {[
                'security',
                ...(h.me.role === 'admin'
                  ? ['inviteBtn', 'phrase', 'audit']
                  : []),
              ].map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    set(before)
                    open({ kind: k })
                  }}
                >
                  {t(k)}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => logOut('self')}>
              <LogOut />
              {t('logout')}
            </button>
          </>
        )}
        {kind === 'security' && (
          <>
            {codes.length > 0 ? (
              <>
                <p>{t('recovery')}</p>
                <pre>{codes.join('\n')}</pre>
                <Copy t={t} text={codes.join('\n')} />
              </>
            ) : h.me.twoFactorEnabled ? (
              <strong>✓ {t('mfa')}</strong>
            ) : secret ? (
              <>
                <p>{t('secret')}</p>
                <code>{secret}</code>
                <label>
                  {t('factor')}
                  <input
                    name="code"
                    required
                    inputMode="numeric"
                    autoComplete="one-time-code"
                  />
                </label>
                {btn}
              </>
            ) : (
              <button
                className="soft"
                type="button"
                onClick={() =>
                  action(async () =>
                    key((await api<{ key: string }>('mfa/key', {})).key),
                  )
                }
              >
                <ShieldCheck />
                {t('mfa')}
              </button>
            )}
            <h3>{t('sessions')}</h3>
            {sessions.map((s) => (
              <div className="row" key={s.id}>
                <small>
                  {time(s.created, p.zone, true)}
                  <br />
                  {s.device}
                </small>
                {s.current ? (
                  t('you')
                ) : (
                  <button type="button" onClick={() => logOut(s.id)}>
                    {t('logout')}
                  </button>
                )}
              </div>
            ))}
          </>
        )}
        {kind === 'phrase' && (
          <>
            <Pick
              label={t('source')}
              list={langList}
              value={source}
              change={(v) => from(v as Lang)}
            />
            <input
              aria-label={t('source')}
              name="original"
              required
              maxLength={450}
            />
            <Pick
              label={t('value')}
              list={langList}
              value={target}
              change={(v) => to(v as Lang)}
            />
            <input
              aria-label={t('value')}
              name="value"
              required
              maxLength={450}
            />
            {btn}
          </>
        )}
        {kind === 'inviteBtn' &&
          (link ? (
            <>
              <p>{t('link')}</p>
              <input
                readOnly
                aria-label={t('link')}
                value={link}
                onFocus={(e) => e.target.select()}
              />
              <Copy text={link} t={t} />
            </>
          ) : (
            <>
              <label>
                {t('email')}
                <input required type="email" name="email" />
              </label>
              <Pick
                list={opts(['uz', 'cn'])}
                label={t('office')}
                value={office}
                change={site}
              />
              <Pick
                list={opts(['staff', 'coordinator', 'admin'])}
                label={t('role')}
                value={role}
                change={appoint}
              />
              {btn}
            </>
          ))}
        {kind === 'audit' &&
          audit.map((x, i) => (
            <div className="row" key={i}>
              <small>
                {personName(h, x.actor)} · {time(x.created, p.zone, true)}
              </small>
              <strong>{t(x.kind === 'invite' ? 'inviteBtn' : x.kind)}</strong>
            </div>
          ))}
        {peer && (
          <>
            <p>
              {t(peer.office)} · {t(peer.role)}
            </p>
            <button
              type="button"
              className="primary"
              onClick={() =>
                action(() => create({ kind: 'direct', people: [peer.id] }))
              }
            >
              {t('new')}
            </button>
            {h.me.role === 'admin' && (
              <>
                <Pick
                  label={t('role')}
                  list={opts(['staff', 'coordinator', 'admin'])}
                  value={role}
                  change={appoint}
                />
                <button
                  type="button"
                  className="soft"
                  disabled={role === peer.role}
                  onClick={() =>
                    confirm(t('confirm')) &&
                    action(async () => {
                      await api('roles/' + peer.id, { role })
                      close()
                      await refresh()
                    })
                  }
                >
                  {t('roleChange')}
                </button>
              </>
            )}
            {h.me.role === 'admin' && (
              <button
                type="button"
                onClick={() =>
                  confirm(t('confirm')) &&
                  action(async () => {
                    await api('disable/' + peer.id, {})
                    close()
                    await refresh()
                  })
                }
              >
                <UserRoundX />
                {t('disable')}
              </button>
            )}
          </>
        )}
        {(kind === 'new' || kind === 'flight') && (
          <>
            {kind === 'new' && (
              <Pick
                label={t('type')}
                list={opts(['direct', 'group', 'channel'])}
                value={type}
                change={choose}
              />
            )}
            {type !== 'direct' && (
              <label>
                {t(kind === 'flight' ? 'flight' : 'title')}
                <input name="title" maxLength={80} required />
              </label>
            )}
            {kind === 'flight' && (
              <>
                <label>
                  {t('route')}
                  <input
                    name="route"
                    placeholder="TAS-PEK"
                    pattern="[A-Z]{3}-[A-Z]{3}"
                    required
                  />
                </label>
                {slot}
              </>
            )}
            <strong>{t('members')}</strong>
            {eligible.map((a) => (
              <label className="member" key={a.id}>
                <input
                  type={type === 'direct' ? 'radio' : 'checkbox'}
                  name="people"
                  value={a.id}
                  required={type === 'direct'}
                />
                <Avatar name={a.name} />
                {a.name}
              </label>
            ))}
            {eligible.length ? btn : <p>{t('empty')}</p>}
          </>
        )}
        {kind === 'edit' && n && (
          <>
            <textarea
              name="text"
              required
              aria-label={t('message')}
              defaultValue={n.body}
            />
            {btn}
          </>
        )}
        {kind === 'addTask' && n && r && (
          <>
            <label>
              {t('title')}
              <input
                required
                name="title"
                value={customTitle ?? (stale ? '' : initialTitle)}
                onChange={(e) => editTitle(e.target.value)}
                maxLength={160}
              />
            </label>
            {stale ? (
              <p role="alert">
                {t(live?.removed ? 'deletedSource' : 'changedSource')}
              </p>
            ) : (
              translation && (
                <div className="filters">
                  {[false, true].map((use) => (
                    <button
                      key={String(use)}
                      type="button"
                      aria-pressed={
                        customTitle === undefined && use === useTranslation
                      }
                      onClick={() => {
                        editTitle(undefined)
                        translateTitle(use)
                      }}
                    >
                      {t(use ? 'useTranslation' : 'useOriginal')}
                    </button>
                  ))}
                </div>
              )
            )}
            <label>
              {t('owner')}
              <select name="owner" required defaultValue="">
                <option disabled value="">
                  {t('chooseOwner')}
                </option>
                {r.members
                  .filter((m) =>
                    h.people.some(
                      (person) => person.id === m.person && person.active,
                    ),
                  )
                  .map((m) => (
                    <option key={m.person} value={m.person}>
                      {personName(h, m.person)}
                    </option>
                  ))}
              </select>
            </label>
            {slot}
            {btn}
          </>
        )}
        {kind === 'tasks' && task && (
          <>
            <h3>{task.title}</h3>
            <p>
              {personName(h, task.owner)} · {t(task.status)}
            </p>
            {[uz, sky].map((z) => (
              <span key={z}>
                {t(z === uz ? 'tas' : 'pek')} · {time(task.due, z, true)}
              </span>
            ))}
            {[task.creator, task.owner].includes(h.me.id) &&
              ['open', 'doing', 'done']
                .filter((k) => task.status !== k)
                .map((k) => (
                  <button
                    key={k}
                    type="button"
                    className="soft"
                    onClick={() =>
                      action(async () => {
                        await api('tasks/' + task.id, {
                          status: k,
                          revision: task.revision,
                        })
                        close()
                        await refresh()
                      })
                    }
                  >
                    {t(k)}
                  </button>
                ))}
            <button
              type="button"
              onClick={() => select(task.roomId, task.source)}
            >
              {t('source')}
              <ArrowRight />
            </button>
            {task.history.split('\n').map((line) => {
              const [s, id, date] = line.split('|')
              return (
                <small key={line}>
                  {personName(h, id)} · {t(s)} · {time(date, p.zone, true)}
                </small>
              )
            })}
          </>
        )}
        {kind === 'shifts' && r && (
          <>
            {h.me.role !== 'staff' &&
              h.tasks.some((a) => a.roomId === r.id && a.status !== 'done') && (
                <button
                  className="primary"
                  type="button"
                  onClick={() => open({ kind: 'shift' })}
                >
                  {t('shift')}
                </button>
              )}
            {!h.shifts.some((s) => s.roomId === r.id) && <p>{t('empty')}</p>}
            {h.shifts
              .filter((s) => s.roomId === r.id)
              .map((s) => (
                <div className="actions" key={s.id}>
                  <strong>
                    {personName(h, s.author)} → {personName(h, s.recipient)}
                  </strong>
                  <p>{s.comment}</p>
                  {h.tasks
                    .filter((a) => s.items.includes(a.id))
                    .map((a) => (
                      <button
                        className="soft"
                        key={a.id}
                        type="button"
                        onClick={() => open({ kind: 'tasks', task: a })}
                      >
                        {t(a.status)} · {a.title}
                      </button>
                    ))}
                  {s.accepted ? (
                    <small>
                      {t('accepted')} · {time(s.accepted, p.zone, true)}
                    </small>
                  ) : (
                    s.recipient === h.me.id && (
                      <button
                        type="button"
                        className="primary"
                        onClick={() =>
                          action(async () => {
                            await api('handover/' + s.id + '/accept', {})
                            await refresh()
                          })
                        }
                      >
                        {t('accept')}
                      </button>
                    )
                  )}
                </div>
              ))}
          </>
        )}
        {kind === 'shift' && r && (
          <>
            <label>
              {t('owner')}
              <select name="recipient" required>
                {eligible
                  .filter((a) => r.members.some((m) => m.person === a.id))
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </label>
            {h.tasks
              .filter((a) => a.roomId === r.id && a.status !== 'done')
              .map((a) => (
                <label key={a.id} className="member">
                  <input
                    type="checkbox"
                    name="items"
                    defaultChecked
                    value={a.id}
                  />
                  {a.title}
                </label>
              ))}
            <label>
              {t('comment')}
              <textarea required maxLength={500} name="comment" />
            </label>
            {btn}
          </>
        )}
        {kind === 'details' && r && (
          <>
            <h3>{title(h, r)}</h3>
            {r.route && (
              <p>
                {t('manualEntry')} · {r.route} ·{' '}
                {time(r.departure!, p.zone, true)} · {p.zone}
              </p>
            )}
            <Pick
              label={t('value')}
              list={opts(['auto', 'manual', 'off'])}
              value={r.options.mode}
              change={option}
            />
            <div className="row">
              <button
                className="soft"
                type="button"
                onClick={() => option('pin')}
              >
                {t(r.options.pinned ? 'unpin' : 'pin')}
              </button>
              <button
                className="soft"
                type="button"
                onClick={() => option('mute')}
              >
                {r.options.muted ? '✓ ' : ''}
                {t('mute')}
              </button>
            </div>
            <button
              type="button"
              className="soft"
              onClick={() => open({ kind: 'shifts' })}
            >
              {t('shifts')}
            </button>
            <strong>{t('members')}</strong>
            {r.members.map((m) => (
              <div className="row" key={m.person}>
                <span>{personName(h, m.person)}</span>
                {r.owner === h.me.id &&
                  m.person !== h.me.id &&
                  r.kind !== 'direct' && (
                    <button
                      type="button"
                      onClick={() =>
                        confirm(t('confirm')) &&
                        action(async () => {
                          await api('rooms/' + r.id + '/remove/' + m.person, {})
                          await refresh()
                        })
                      }
                    >
                      {t('remove')}
                    </button>
                  )}
              </div>
            ))}
            {r.owner !== h.me.id && r.kind !== 'direct' && (
              <button
                type="button"
                onClick={() =>
                  confirm(t('confirm')) &&
                  action(async () => {
                    await api('rooms/' + r.id + '/remove/' + h.me.id, {})
                    select('')
                  })
                }
              >
                {t('leave')}
              </button>
            )}
            {o.pins.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => select(r.id, n.id)}
              >
                {t('pinned')} · {n.body.slice(0, 40)}
              </button>
            ))}
          </>
        )}
        {error && <div role="alert">{t(error)}</div>}
      </form>
    </Dialog>
  )
}
