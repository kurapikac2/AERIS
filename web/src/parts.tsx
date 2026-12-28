import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type ButtonHTMLAttributes,
} from 'react'
import { Check, ChevronDown, Globe2, Layers, Moon, Sun, X } from 'lucide-react'
import { languages, type T } from './locale'
import { time, type Pref } from './api'
import land from './land.html?raw'
export const sky = 'Asia/Shanghai',
  uz = 'Asia/Tashkent'
export const langList = Object.entries(languages)
export function Icon({
  label,
  children,
  ...p
}: {
  label: string
  children: ReactNode
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...p}
      className={'icon ' + (p.className || '')}
      aria-label={label}
      title={label}
    >
      {children}
    </button>
  )
}
export function Logo() {
  return (
    <div className="logo">
      <svg viewBox="0 0 46 38" aria-hidden>
        <path d="M1 35 26 2h8L19 25h12l6-15 8 25H29l2-5H15l-4 5Z" />
      </svg>
      <span>AERIS</span>
    </div>
  )
}
export function Landscape() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    function fit() {
      ref.current
        ?.querySelectorAll('svg')
        .forEach((el) =>
          el.setAttribute(
            'preserveAspectRatio',
            innerWidth <= 730 && !document.querySelector('.desk')
              ? 'xMaxYMid slice'
              : innerWidth / innerHeight > 1.9
                ? 'none'
                : innerWidth / innerHeight < 1.4
                  ? 'xMaxYMid slice'
                  : 'xMidYMid slice',
          ),
        )
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])
  return (
    <div
      className="landscape"
      ref={ref}
      aria-hidden
      dangerouslySetInnerHTML={{ __html: land }}
    />
  )
}
export function Clock({ t }: { t: T }) {
  const [d, set] = useState(new Date())
  useEffect(() => {
    const n = setInterval(() => set(new Date()), 10000)
    return () => clearInterval(n)
  }, [])
  const next =
    time(d, sky, true).slice(0, 10) !== time(d, uz, true).slice(0, 10)
  return (
    <div className="clock">
      {[uz, sky].map((z) => (
        <span key={z}>
          {t(z === uz ? 'tas' : 'pek')} <b>{time(d, z)}</b>
          {next && z === sky && <sup aria-label={t('nextDay')}> +1</sup>}
        </span>
      ))}
    </div>
  )
}
export type ThemeProps = { p: Pref; set: (p: Pref) => void; t: T }
export function Countries({ p, set, t }: ThemeProps) {
  return (
    <div className="choices" role="group" aria-label={t('country')}>
      {['uz', 'cn', 'sky'].map((k) => (
        <button
          type="button"
          key={k}
          aria-pressed={p.theme === k}
          onClick={() => set({ ...p, theme: k })}
        >
          <svg viewBox="0 0 24 24">
            <path
              d={
                k === 'uz'
                  ? 'M2 21h20M5 21v-6h14v6M6 15C0 8 10 8 12 4c2 4 12 4 6 11m-6-11V1m-3 20v-3m6 3v-3'
                  : k === 'cn'
                    ? 'M12 2v2m-8 5q4 0 8-5 4 5 8 5ZM7 9v3l-4 3h18l-4-3V9M6 15v6m12-6v6M3 21h18m-9-5v5'
                    : 'M6 18a4.5 4.5 0 0 1 0-9 6 6 0 0 1 11.6 1 4 4 0 0 1 .4 8Z'
              }
            />
          </svg>
          {t(k)}
        </button>
      ))}
    </div>
  )
}
export function Tools({ p, set, t, auth }: ThemeProps & { auth?: boolean }) {
  return (
    <div className="tools">
      {auth && (
        <label className="switchLang">
          <Globe2 />
          {p.language.toUpperCase()}
          <ChevronDown />
          <select
            aria-label={t('ui')}
            value={p.language}
            onChange={(e) =>
              set({
                ...p,
                language: e.target.value as Pref['language'],
                target: e.target.value as Pref['language'],
              })
            }
          >
            {langList.map(([k, s]) => (
              <option key={k} value={k}>
                {s}
              </option>
            ))}
          </select>
        </label>
      )}
      <Icon
        label={t(p.tone === 'day' ? 'night' : 'day')}
        onClick={() =>
          set({ ...p, tone: p.tone === 'night' ? 'day' : 'night' })
        }
      >
        {p.tone === 'day' ? <Moon /> : <Sun />}
      </Icon>
      <Icon
        label={t('solid')}
        aria-pressed={p.solid}
        onClick={() => set({ ...p, solid: !p.solid })}
      >
        <Layers />
      </Icon>
    </div>
  )
}
export function Dialog({
  title,
  close,
  t,
  children,
}: {
  title: string
  close: () => void
  t: T
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const d = ref.current!
    const trigger = document.activeElement
    d.showModal()
    return () => {
      d.close()
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div className="row">
        <h2>{title}</h2>
        <Icon label={t('close')} onClick={close}>
          <X />
        </Icon>
      </div>
      {children}
    </dialog>
  )
}
export function Avatar({ name }: { name: string }) {
  return (
    <span className={'avatar a' + (name.charCodeAt(0) % 4)}>
      {name
        .split(/\s+/)
        .slice(0, 2)
        .map((n) => Array.from(n)[0])
        .join('')
        .toUpperCase()}
    </span>
  )
}
export function Pick({
  label,
  list,
  value,
  change,
}: {
  label: string
  list: string[][]
  value: string
  change: (v: string) => void
}) {
  return (
    <label>
      {label}
      <select
        aria-label={label}
        value={value}
        onChange={(e) => change(e.target.value)}
      >
        {list.map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Copy({ text, t }: { text: string; t: T }) {
  const [ok, set] = useState(false)
  return (
    <button
      className="soft"
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          set(true)
        } catch {
          window.prompt(t('copy'), text)
        }
      }}
    >
      {ok && <Check />}
      {t(ok ? 'copied' : 'copy')}
    </button>
  )
}
