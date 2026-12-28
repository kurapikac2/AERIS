import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Mail,
  LockKeyhole,
  Building2,
  UserRound,
  Check,
} from 'lucide-react'
import '@fontsource-variable/inter'
import { api, type Pref, type Home } from './api'
import { localize } from './locale'
import {
  Countries,
  Logo,
  Landscape,
  Tools,
  Icon,
  Clock,
  uz,
  sky,
  Pick,
} from './parts'
import { Workspace } from './Workspace'
import './design.css'
import './chat.css'
import './finish.css'

const defaults: Pref = {
  theme: 'uz',
  tone: 'day',
  solid: matchMedia('(prefers-reduced-transparency: reduce)').matches,
  language: 'ru',
  target: 'ru',
  zone: uz,
}
const invitation = () =>
  new URLSearchParams(location.hash.slice(1)).get('invite')

function App() {
  const [p, set] = useState<Pref>(
    () => JSON.parse(localStorage.getItem('aeris.look') || 'null') || defaults,
  )
  const [mode, choose] = useState('loading'),
    [step, go] = useState(1),
    [busy, wait] = useState(false),
    [err, error] = useState(''),
    [show, see] = useState(false),
    [mfa, ask] = useState(false)
  const [account, setAccount] = useState('')
  const [invalidMail, mailError] = useState(false)
  const navigating = useRef(false)
  const token = invitation()
  const t = localize(p.language)
  useEffect(() => {
    const el = document.documentElement
    el.lang = p.language === 'zh' ? 'zh-Hans' : p.language
    el.dataset.theme = p.theme
    el.dataset.tone = p.tone
    el.dataset.solid = String(p.solid)
    localStorage.setItem(
      'aeris.look',
      JSON.stringify({
        theme: p.theme,
        tone: p.tone,
        zone: p.zone,
        solid: p.solid,
        target: p.target,
        language: p.language,
      }),
    )
  }, [p])
  async function start() {
    try {
      const s = await api<{ signed: boolean; first: boolean }>('start')
      if (s.signed) {
        const h = await api<Home>('home')
        const { theme, tone, language, target, solid, zone } = h.me
        set({ theme, tone, language, target, solid, zone })
        setAccount(h.me.email)
        choose(invitation() ? 'switchUser' : 'work')
      } else if (invitation()) {
        const { office } = await api<{ office: string }>('auth/office', {
          token: invitation(),
        })
        set((prev) => ({ ...prev, zone: office === 'cn' ? sky : uz }))
        choose('join')
      } else choose(s.first ? 'signup' : 'login')
    } catch (e) {
      error((e as Error).message)
      choose('retry')
    }
  }
  useEffect(() => {
    void start()
    const navigate = () => {
      if (invitation()) location.reload()
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  useEffect(() => {
    if (mode === 'signup' && navigating.current) {
      const field = step === 2 ? '[name=email]' : '[name=company]'
      document.querySelector<HTMLInputElement>(field)?.focus()
      navigating.current = false
    }
    if (mfa) document.querySelector<HTMLInputElement>('[name=code]')?.focus()
  }, [step, mode, mfa])
  const first = mode === 'signup' && step === 1,
    register = mode !== 'login'
  return (
    <>
      <Landscape />
      {mode === 'work' ? (
        <Workspace {...{ p, set, t }} />
      ) : (
        <main className="entry">
          <header className="row">
            <Logo />
            <div className="glass toolWrap">
              <Tools auth {...{ p, set, t }} />
            </div>
          </header>
          {mode === 'loading' ? (
            <div className="spinner" role="status" />
          ) : mode === 'retry' ? (
            <section className="glass auth">
              <p role="alert">{t(err)}</p>
              <button onClick={start} className="primary">
                {t('retry')}
              </button>
              {token && (
                <button
                  onClick={() => {
                    history.replaceState(null, '', location.pathname)
                    location.reload()
                  }}
                >
                  {t('back')}
                </button>
              )}
            </section>
          ) : mode === 'switchUser' ? (
            <section className="glass auth switchUser">
              <h1>{t('join')}</h1>
              <p>
                {t('signedAs')} <strong>{account}</strong>
              </p>
              <p>{t('switchHint')}</p>
              <button
                className="primary"
                disabled={busy}
                onClick={() => {
                  history.replaceState(null, '', location.pathname)
                  choose('work')
                }}
              >
                {t('stay')}
              </button>
              <button
                className="soft"
                disabled={busy}
                onClick={async () => {
                  wait(true)
                  try {
                    await api('logout/self', {})
                    await start()
                  } catch (e) {
                    error((e as Error).message)
                  } finally {
                    wait(false)
                  }
                }}
              >
                {t('switchUser')}
              </button>
              {err && <p role="alert">{t(err)}</p>}
            </section>
          ) : (
            <section className="glass auth">
              {mode === 'signup' && (
                <div className="steps">
                  {step === 2 && (
                    <Icon
                      label={t('back')}
                      onClick={() => {
                        navigating.current = true
                        go(1)
                        error('')
                      }}
                    >
                      <ArrowLeft />
                    </Icon>
                  )}
                  <span>0{step} / 02</span>
                  <i />
                  <i className={first ? 'idle' : ''} />
                </div>
              )}
              <h1>{t(mode)}</h1>
              {mode !== 'join' && (
                <p>
                  {t(mode === 'login' ? 'again' : first ? 'start' : 'password')}
                </p>
              )}
              <form
                onSubmit={async (e) => {
                  e.preventDefault()
                  if (busy) return
                  error('')
                  if (first) {
                    navigating.current = true
                    go(2)
                    return
                  }
                  const body = Object.fromEntries(new FormData(e.currentTarget))
                  wait(true)
                  try {
                    await api(register ? 'auth/register' : 'auth/login', {
                      ...body,
                      token,
                      settings: p,
                    })
                    history.replaceState(null, '', location.pathname)
                    await start()
                  } catch (e) {
                    const msg = (e as Error).message
                    if (msg === 'factor') ask(true)
                    else error(msg)
                  } finally {
                    wait(false)
                  }
                }}
              >
                <div hidden={!first} className="fields">
                  <label>
                    {t('org')}
                    <div className="field">
                      <Building2 />
                      <input
                        name="company"
                        required={first}
                        maxLength={80}
                        autoComplete="organization"
                      />
                    </div>
                  </label>
                </div>
                <div hidden={!first && mode !== 'join'} className="fields">
                  <label>
                    {t('name')}
                    <div className="field">
                      <UserRound />
                      <input
                        name="name"
                        required={first || mode === 'join'}
                        maxLength={60}
                        autoComplete="name"
                      />
                    </div>
                  </label>
                </div>
                <div hidden={first} className="fields">
                  <label>
                    {t('email')}
                    <div className="field">
                      <Mail />
                      <input
                        name="email"
                        disabled={first}
                        onInvalid={() => mailError(true)}
                        onInput={() => mailError(false)}
                        aria-invalid={invalidMail}
                        aria-describedby={invalidMail ? 'mailError' : undefined}
                        type="email"
                        maxLength={200}
                        required={!first}
                        autoComplete="username"
                      />
                    </div>
                    {invalidMail && (
                      <span id="mailError" role="alert">
                        {t('checkMail')}
                      </span>
                    )}
                  </label>
                  <label>
                    {t('passwordLabel')}
                    <div className="field">
                      <LockKeyhole />
                      <input
                        type={show ? 'text' : 'password'}
                        name="password"
                        disabled={first}
                        maxLength={200}
                        required={!first}
                        minLength={register ? 12 : 1}
                        autoComplete={
                          register ? 'new-password' : 'current-password'
                        }
                      />
                      <Icon
                        label={t('show')}
                        aria-pressed={show}
                        onClick={() => see(!show)}
                      >
                        {show ? <EyeOff /> : <Eye />}
                      </Icon>
                    </div>
                  </label>
                  {register && (
                    <Pick
                      label={t('zone')}
                      value={p.zone}
                      change={(zone) => set({ ...p, zone })}
                      list={[
                        [uz, t('tas') + ' · UTC+5'],
                        [sky, t('pek') + ' · UTC+8'],
                        ['UTC', 'UTC'],
                      ]}
                    />
                  )}
                  {mfa && (
                    <label>
                      {t('factor')}
                      <input
                        name="code"
                        autoComplete="one-time-code"
                        required
                      />
                    </label>
                  )}
                </div>
                {err && <div role="alert">{t(err)}</div>}
                <button className="primary" disabled={busy}>
                  {t(first ? 'continue' : mode === 'signup' ? 'create' : mode)}
                  {busy ? (
                    <span className="spinner" />
                  ) : first ? (
                    <ArrowRight />
                  ) : (
                    <Check />
                  )}
                </button>
              </form>
            </section>
          )}
          <footer className="row">
            <div className="glass countries">
              <Countries {...{ p, set, t }} />
            </div>
            <Clock t={t} />
          </footer>
        </main>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
