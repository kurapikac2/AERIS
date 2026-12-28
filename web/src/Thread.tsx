import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  Check,
  CheckCheck,
  ChevronDown,
  Ellipsis,
  Flag,
  Info,
  Languages,
  Paperclip,
  Pin,
  Search,
  Send,
  ThumbsUp,
  X,
} from 'lucide-react'
import {
  api,
  normalize,
  personName,
  time,
  title,
  type Note,
  type Payload,
  type Room,
} from './api'
import { Avatar, Clock, Copy, Dialog, Icon, Pick, langList } from './parts'
import type { Ops } from './Workspace'

type Props = Ops & {
  r: Room
  send: (id: string, p: Payload) => Promise<void>
  queue: { payload: Payload; status: string }[]
  drafts: Record<string, string>
}
function Bubble(o: Props & { n: Note; answer: () => void }) {
  const { p, t, h, r, n, answer, run, open } = o
  const [expanded, show] = useState(false),
    [menu, more] = useState(false),
    [from, source] = useState<string>(n.locale)
  const self = n.author === h.me.id,
    trans = !n.fileName && !self && r.options.mode !== 'off'
  const tr = n.translation
  const translated = trans && (n.phrase || tr?.text)
  const mark = (kind: string) => n.marks.filter((m) => m.kind === kind)
  const seen = r.members.filter(
    (m) => m.person !== h.me.id && m.seen >= n.seq,
  ).length
  const got = r.members.filter(
    (m) => m.person !== h.me.id && m.delivered >= n.seq,
  ).length
  const quoted = o.notes.find((x) => x.id === n.reply),
    task = h.tasks.find((x) => x.source === n.id)
  function act(kind: string) {
    more(false)
    void run('notes/' + n.id, { kind, revision: n.revision, source: from })
  }
  const name = personName(h, n.author)
  const verify =
    n.important || (!n.phrase && (n.locale === 'uz' || p.target === 'uz'))
  const extra = expanded || verify
  return (
    <article className={'post ' + (self ? 'self' : '')} id={n.id} tabIndex={-1}>
      {!self && <Avatar name={name} />}
      <div className="bubble">
        <div className="topline">
          <strong>{self ? t('you') : name}</strong>
          {n.pinned && <Pin />}
          {n.important && !n.removed && <Flag />}
          <time>{time(n.created, p.zone)}</time>
          {self && (
            <span
              title={t(seen ? 'read' : got ? 'received' : 'sent')}
              aria-label={t(seen ? 'read' : got ? 'received' : 'sent')}
              className={seen ? 'seen' : ''}
            >
              {got ? <CheckCheck /> : <Check />}
              {r.members.length > 2 ? seen + '/' + (r.members.length - 1) : ''}
            </span>
          )}
          {!n.removed && (
            <Icon label={t('more')} onClick={() => more(true)}>
              <Ellipsis />
            </Icon>
          )}
        </div>
        {quoted && !n.removed && (
          <button
            className="quote"
            onClick={() => document.getElementById(quoted.id)?.focus()}
          >
            {quoted.removed ? t('removed') : quoted.body.slice(0, 90)}
          </button>
        )}
        {n.important && !n.removed && (
          <strong className="important">{t('important')}</strong>
        )}
        <div className="body" lang={translated ? p.target : n.locale}>
          {n.removed ? t('removed') : translated || n.body}
        </div>
        {n.fileName && (
          <div className="file">
            {n.scan === 'clean' ? (
              <a download href={'/api/files/' + n.id}>
                <Paperclip />
                {t('clean')}
              </a>
            ) : (
              t(n.scan || 'blocked')
            )}
          </div>
        )}
        {n.revision > 1 && !n.removed && <small>{t('edited')}</small>}
        {translated && (
          <>
            <button
              className="translated"
              onClick={() => !verify && show(!expanded)}
              aria-expanded={extra}
              disabled={verify}
            >
              <Languages />
              {t(n.phrase ? 'phrase' : 'translation')} ·{' '}
              {n.locale.toUpperCase()} {verify && <span>{t('verify')}</span>}
              {!verify && (
                <>
                  <span>
                    {t(expanded ? 'hide' : 'original')} <ChevronDown />
                  </span>
                </>
              )}
            </button>
            {extra && (
              <div className="body origin" lang={n.locale}>
                {n.body}
              </div>
            )}
          </>
        )}
        {!n.removed && trans && !translated && n.locale !== p.target && (
          <button
            className="translated"
            disabled={!h.translation || tr?.status === 'waiting'}
            onClick={() => act('translate')}
          >
            <Languages />
            {t(
              !h.translation
                ? 'unavailable'
                : tr?.status === 'failed'
                  ? 'unavailable'
                  : tr?.status === 'waiting'
                    ? 'waiting'
                    : 'translate',
            )}
            {tr?.status === 'failed' && h.translation ? ' · ' + t('retry') : ''}
          </button>
        )}
        <div className="tags">
          {mark('like').length > 0 && (
            <button onClick={() => act('like')}>
              <ThumbsUp />
              {mark('like').length}
            </button>
          )}
          {n.important && !n.removed && (
            <button
              disabled={self || mark('ack').some((x) => x.person === h.me.id)}
              onClick={() => act('ack')}
            >
              {t('ack')} · {mark('ack').length}
            </button>
          )}
          {task && (
            <button onClick={() => open({ kind: 'tasks', task })}>
              {t('tasks')} · {t(task.status)}
            </button>
          )}
        </div>
      </div>
      {menu && (
        <Dialog title={t('more')} t={t} close={() => more(false)}>
          <div className="actions">
            <button
              onClick={() => {
                answer()
                more(false)
              }}
            >
              {t('reply')}
            </button>
            <button onClick={() => act('like')}>
              {t('like')}{' '}
              {mark('like').some((x) => x.person === h.me.id) && '✓'}
            </button>
            {!task && (
              <button
                onClick={() => {
                  more(false)
                  open({ kind: 'addTask', n })
                }}
              >
                {t('addTask')}
              </button>
            )}
            {(r.owner === h.me.id || r.kind === 'direct') && (
              <button onClick={() => act('pin')}>
                {t(n.pinned ? 'unpin' : 'pin')}
              </button>
            )}
            {self && (
              <>
                {!n.fileName && (
                  <button
                    onClick={() => {
                      more(false)
                      open({ kind: 'edit', n })
                    }}
                  >
                    {t('edit')}
                  </button>
                )}
                <button onClick={() => confirm(t('confirm')) && act('remove')}>
                  {t('remove')}
                </button>
              </>
            )}
            <div className="row">
              {t('source')}
              <Copy text={n.body} t={t} />
            </div>
            {translated && (
              <div className="row">
                {t('value')}
                <Copy text={translated} t={t} />
              </div>
            )}
            {trans && h.translation && (
              <>
                <Pick
                  label={t('source')}
                  list={langList}
                  value={from}
                  change={source}
                />
                <button
                  className="soft"
                  disabled={from === p.target}
                  onClick={() => act('translate')}
                >
                  {t('translate')}
                </button>
              </>
            )}
          </div>
        </Dialog>
      )}
    </article>
  )
}
export function Thread(o: Props) {
  const { h, p, r, t, notes, open, send, queue, drafts } = o
  const [text, write] = useState(drafts[r.id] || ''),
    [reply, quote] = useState<Note>(),
    [flag, mark] = useState(false),
    [query, search] = useState<string | null>(null),
    [down, away] = useState(false)
  const log = useRef<HTMLDivElement>(null),
    box = useRef<HTMLTextAreaElement>(null),
    bottom = useRef(true),
    lastRead = useRef(0),
    requested = useRef(new Set<string>()),
    start = useRef(r.options.seen),
    init = useRef(true)
  const label = title(h, r),
    canPost = r.kind !== 'channel' || r.owner === h.me.id
  const visible = query
    ? notes.filter(
        (n) =>
          normalize(n.body).includes(normalize(query)) ||
          normalize(n.translation?.text || '').includes(normalize(query)),
      )
    : notes
  const last = notes.at(-1)?.seq || 0
  function read() {
    if (
      last > lastRead.current &&
      r.options.seen < last &&
      !query &&
      bottom.current &&
      document.visibilityState === 'visible' &&
      document.hasFocus()
    ) {
      lastRead.current = last
      void api('rooms/' + r.id + '/receipt', { seq: last, read: true }).catch(
        () => {
          lastRead.current = 0
        },
      )
    }
  }
  useLayoutEffect(() => {
    const el = log.current!
    if (
      notes.length &&
      init.current &&
      start.current > 0 &&
      last > start.current
    ) {
      el.querySelector('.unread')?.scrollIntoView({ block: 'start' })
      bottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 30
    } else if (bottom.current && !query) el.scrollTop = el.scrollHeight
    if (notes.length) init.current = false
    read()
  }, [notes, queue.length, query])
  useEffect(() => {
    window.addEventListener('focus', read)
    document.addEventListener('visibilitychange', read)
    return () => {
      window.removeEventListener('focus', read)
      document.removeEventListener('visibilitychange', read)
    }
  })
  useEffect(() => {
    if (!h.translation || r.options.mode !== 'auto') return
    const pending = notes.filter(
      (n) =>
        n.author !== h.me.id &&
        !n.fileName &&
        !n.removed &&
        n.locale !== p.target &&
        !n.phrase &&
        !n.translation &&
        n.body.length >= 3,
    )
    for (const n of pending.slice(-8)) {
      const key = n.id + n.revision + p.target
      if (requested.current.has(key)) continue
      requested.current.add(key)
      void api('notes/' + n.id, {
        kind: 'translate',
        revision: n.revision,
      }).catch(() => requested.current.delete(key))
    }
  }, [notes, h.translation, p.target, r.options.mode])
  useLayoutEffect(() => {
    if (box.current) {
      box.current.style.height = 'auto'
      box.current.style.height = box.current.scrollHeight + 'px'
    }
  }, [text])
  function transmit() {
    if (!text.trim()) return
    bottom.current = true
    search(null)
    void send(r.id, {
      key: crypto.randomUUID(),
      text,
      reply: reply?.id,
      important: flag,
    })
    write('')
    drafts[r.id] = ''
    mark(false)
    quote(undefined)
    box.current?.focus()
  }
  const uploadRef = useRef<HTMLInputElement>(null)
  const [transfer, progress] = useState<number>(),
    [uploadFail, failed] = useState<{ file: File; key: string }>()
  const xhr = useRef<XMLHttpRequest | null>(null)
  useEffect(() => () => xhr.current?.abort(), [])
  function upload(file: File, key = crypto.randomUUID().toString()) {
    if (
      file.size > 20 * 1024 * 1024 ||
      !['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)
    ) {
      o.fail('format')
      return
    }
    const data = new FormData()
    data.append('file', file)
    data.append('key', key)
    const req = new XMLHttpRequest()
    xhr.current = req
    req.open('POST', '/api/rooms/' + r.id + '/upload')
    req.setRequestHeader('X-Aeris', '1')
    req.upload.onprogress = (e) =>
      progress(e.lengthComputable ? Math.round((e.loaded / e.total) * 100) : 0)
    req.onload = () => {
      if (req.status === 200) {
        bottom.current = true
        void o.refresh()
      } else {
        o.fail(req.status === 400 ? 'format' : 'notSaved')
        failed({ file, key })
      }
    }
    req.onerror = () => failed({ file, key })
    req.onloadend = () => progress(undefined)
    progress(0)
    failed(undefined)
    req.send(data)
  }
  const pinned = notes.findLast((n) => n.pinned)
  return (
    <section className="conversation">
      <header className="row glass roomHeader">
        <Icon
          className="mobileBack"
          label={t('back')}
          onClick={() => o.select('')}
        >
          <ArrowLeft />
        </Icon>
        <button className="who" onClick={() => open({ kind: 'details' })}>
          <Avatar name={label} />
          <div>
            <h2>{label}</h2>
            <Clock t={t} />
          </div>
        </button>
        <Icon
          label={t('search')}
          onClick={() => search(query === null ? '' : null)}
        >
          <Search />
        </Icon>
        <Icon label={t('details')} onClick={() => open({ kind: 'details' })}>
          <Info />
        </Icon>
      </header>
      {query !== null ? (
        <div className="field search">
          <input
            aria-label={t('search')}
            placeholder={t('search')}
            autoFocus
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <Icon label={t('close')} onClick={() => search(null)}>
            <X />
          </Icon>
        </div>
      ) : (
        pinned && (
          <button
            className="banner"
            onClick={() => document.getElementById(pinned.id)?.focus()}
          >
            <Pin />
            {pinned.body.slice(0, 50)}
          </button>
        )
      )}
      <div
        className="log"
        ref={log}
        role="log"
        aria-live="polite"
        onScroll={(e) => {
          const el = e.currentTarget
          bottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24
          away(!bottom.current)
          read()
        }}
      >
        {!visible.length && !queue.length ? (
          <div className="empty">
            <Send />
            {t(query ? 'none' : 'first')}
          </div>
        ) : null}
        {visible.map((n, i) => {
          const date = time(n.created, p.zone, true).slice(0, 10)
          return (
            <div className="line" key={n.id}>
              {(!i ||
                time(visible[i - 1].created, p.zone, true).slice(0, 10) !==
                  date) && (
                <div className="date">
                  {date === time(new Date(), p.zone, true).slice(0, 10)
                    ? t('today')
                    : date}
                </div>
              )}
              {start.current > 0 &&
                n.seq === start.current + 1 &&
                n.author !== h.me.id && (
                  <div className="unread">{t('unread')}</div>
                )}
              <Bubble
                {...o}
                n={n}
                answer={() => {
                  quote(n)
                  setTimeout(() => box.current?.focus(), 0)
                }}
              />
            </div>
          )
        })}
        {queue.map((x) => (
          <div key={x.payload.key} className="post self">
            <div className="bubble">
              <div>{x.payload.text}</div>
              <small>{t(x.status === 'network' ? 'pending' : x.status)}</small>
              {x.status !== 'pending' && (
                <button onClick={() => send(r.id, x.payload)}>
                  {t('retry')}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      {down && (
        <button
          className="down"
          onClick={() => (log.current!.scrollTop = log.current!.scrollHeight)}
        >
          <ArrowDown />
          {Math.max(0, last - r.options.seen) || ''}
        </button>
      )}
      {canPost ? (
        <div className="glass composer">
          {reply && (
            <div className="row reply">
              <span>
                {notes.find((n) => n.id === reply.id)?.body.slice(0, 70) ||
                  t('removed')}
              </span>
              <Icon label={t('close')} onClick={() => quote(undefined)}>
                <X />
              </Icon>
            </div>
          )}
          {transfer !== undefined && (
            <div className="row">
              <progress max="100" value={transfer} />
              <Icon label={t('close')} onClick={() => xhr.current?.abort()}>
                <X />
              </Icon>
            </div>
          )}
          {uploadFail && (
            <div className="row">
              <button onClick={() => upload(uploadFail.file, uploadFail.key)}>
                {t('retry')}
              </button>
              <Icon label={t('close')} onClick={() => failed(undefined)}>
                <X />
              </Icon>
            </div>
          )}
          {flag && <strong className="important">{t('important')}</strong>}
          <div className="row">
            <input
              type="file"
              hidden
              ref={uploadRef}
              accept="image/png,image/jpeg,application/pdf"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) upload(f)
                e.target.value = ''
              }}
            />
            <Icon
              label={t('attach')}
              disabled={transfer !== undefined}
              onClick={() => uploadRef.current?.click()}
            >
              <Paperclip />
            </Icon>
            <Icon
              label={t('important')}
              aria-pressed={flag}
              onClick={() => mark(!flag)}
            >
              <Flag />
            </Icon>
            <textarea
              ref={box}
              rows={1}
              aria-label={t('message')}
              placeholder={t('message')}
              value={text}
              onChange={(e) => {
                write(e.target.value)
                drafts[r.id] = e.target.value
              }}
              onKeyDown={(e) => {
                if (
                  e.key === 'Enter' &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing &&
                  e.nativeEvent.keyCode !== 229 &&
                  matchMedia('(pointer:fine)').matches
                ) {
                  e.preventDefault()
                  transmit()
                }
              }}
            />
            <Icon
              className="primary"
              label={t('send')}
              disabled={!text.trim()}
              onClick={transmit}
            >
              <Send />
            </Icon>
          </div>
        </div>
      ) : (
        <p className="banner">{t('readonly')}</p>
      )}
    </section>
  )
}
