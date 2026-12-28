import { useEffect, useState } from 'react'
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
import { Countries, Logo, Landscape, Tools, Icon, Clock, uz } from './parts'
import { Workspace } from './Workspace'
import './design.css'
import './chat.css'

const defaults: Pref = {
  theme: 'uz',
  tone: 'day',
  solid: matchMedia('(prefers-reduced-transparency: reduce)').matches,
  language: 'ru',
  target: 'ru',
  zone: uz,
}
const token = new URLSearchParams(location.hash.slice(1)).get('invite')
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
        if (token) history.replaceState(null, '', location.pathname)
        const h = await api<Home>('home')
        const { theme, tone, language, target, solid, zone } = h.me
        set({ theme, tone, language, target, solid, zone })
        choose('work')
      } else choose(token ? 'join' : s.first ? 'signup' : 'login')
    } catch {
      choose('retry')
    }
  }
  useEffect(() => {
    start()
  }, [])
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
            <button onClick={start} className="primary">
              {t('retry')}
            </button>
          ) : (
            <section className="glass auth">
              {mode === 'signup' && (
                <div className="steps">
                  {step === 2 && (
                    <Icon
                      label={t('back')}
                      onClick={() => {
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
                        type="email"
                        maxLength={200}
                        required={!first}
                        autoComplete="username"
                      />
                    </div>
                  </label>
                  <label>
                    {t('passwordLabel')}
                    <div className="field">
                      <LockKeyhole />
                      <input
                        type={show ? 'text' : 'password'}
                        name="password"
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
