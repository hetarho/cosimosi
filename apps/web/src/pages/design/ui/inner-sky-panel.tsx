import { flightCopy as copy } from '../lib/flight-copy.ts'
import {
  useCallback,
  useMemo,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { useReducedMotion } from '@cosimosi/ui'
import { FlightScene } from '@cosimosi/universe-render'
import {
  createFlight,
  cross,
  flyTo,
  flightGroups as groups,
  flightMemories as stars,
  RADIUS,
  SCALE,
  stopFlight,
  type FlightPhase,
  type SkyFlight,
} from '@cosimosi/universe/showcase'
import { ShowcaseCanvas } from './ShowcaseCanvas.tsx'
import { attachControls } from './flight-controls.ts'
import { Icon, Mark } from './flight-icons.tsx'
import './flight.css'

const spectrum = false
const perGroup = stars.length / groups.length
const hues = ['금빛', '하늘빛', '분홍빛', '보랏빛', '민트빛']
const title = spectrum ? '빛의 군도' : '기억의 은하'
const layerNames = ['외곽', '나선 안쪽', '나선 건너편', '바깥 궤도']
const origin = [0, 0, 4200] as const
const number = (n: number) => String(n).padStart(2, '0')
type Sheet = 'guide' | 'atlas' | 'nearby' | 'quote' | 'read' | null

function place(el: HTMLElement, x: number, y: number) {
  el.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)'
}
function nameStar(el: HTMLElement, flight: SkyFlight, id: number) {
  const p = flight.projected,
    i = id * 3,
    x = p[i],
    y = p[i + 1]
  if (id < 0 || p[i + 2] < 0.3 || x < 0 || y < 0 || x > flight.width || y > flight.height) {
    el.hidden = true
    return
  }
  el.hidden = false
  place(el, x, y)
  el.dataset.side = x + 170 > flight.width ? 'left' : 'right'
  if (el.textContent !== stars[id].title) el.textContent = stars[id].title
}

function travelButton(f: SkyFlight, direction: 1 | -1) {
  function start() {
    f.leg = null
    f.thrust = direction
  }
  function end() {
    f.thrust = 0
  }
  return {
    onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId)
      start()
    },
    onLostPointerCapture: end,
    onPointerCancel: end,
    onPointerUp: end,
    onClick: (event: ReactPointerEvent<HTMLButtonElement> | { detail: number }) => {
      if (!event.detail) {
        f.leg = null
        f.wheel += direction * 3
      }
    },
  }
}

export function InnerSkyPanel() {
  const reduced = useReducedMotion()
  const flight = useMemo(() => createFlight(), [])
  const [phase, setPhase] = useState<FlightPhase>('outside')
  const [sheet, setSheet] = useState<Sheet>(null)
  const [index, setIndex] = useState(0)
  const [search, setSearch] = useState('')
  const [nearby, setNearby] = useState<number[]>([])
  const [group, setGroup] = useState(-1)
  const [hue, setHue] = useState(-1)
  const [full, setFull] = useState(false)
  const [found, setFound] = useState(-1)
  const focusId = useRef(-1)
  const [twin] = useState(() =>
    typeof document === 'undefined' ? '' : (document.documentElement.dataset.twin ?? ''),
  )
  const root = useRef<HTMLDivElement>(null)
  const pad = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const label = useRef<HTMLDivElement>(null)
  const cursor = useRef<HTMLDivElement>(null)
  const marker = useRef<HTMLButtonElement>(null)
  const distance = useRef<HTMLOutputElement>(null)
  const zoom = useRef<HTMLSpanElement>(null)
  const current = useRef<FlightPhase>('outside')
  const previousGroup = useRef(-1)
  const inside = phase === 'inside',
    outside = phase === 'outside'
  const star = stars[index]
  const show = useCallback(
    (next: Sheet) => {
      stopFlight(flight)
      flight.setPaused(next !== null)
      setSheet(next)
      if (dialog.current) dialog.current.scrollTop = 0
      if (cursor.current) cursor.current.hidden = true
    },
    [flight],
  )
  const open = useCallback(
    (ids: number[]) => {
      setIndex(ids[0])
      setNearby(ids)
      show(ids.length === 1 ? 'quote' : 'nearby')
    },
    [show],
  )
  function syncPhase() {
    if (current.current === flight.phase) return
    current.current = flight.phase
    setPhase(flight.phase)
    if (flight.phase === 'inside') pad.current?.focus({ preventScroll: true })
  }
  const outsideView = useCallback(() => {
    cross(flight, false)
    setFound(-1)
    focusId.current = -1
    setHue(-1)
    setGroup(-1)
    previousGroup.current = -1
    current.current = flight.phase
    setPhase(flight.phase)
    if (cursor.current) cursor.current.hidden = true
    if (label.current) label.current.hidden = true
  }, [flight])
  useEffect(() => {
    const node = pad.current!
    const fullscreen = () => setFull(document.fullscreenElement === root.current)
    document.addEventListener('fullscreenchange', fullscreen)
    const detach = attachControls(node, flight, open, outsideView)
    return () => {
      detach()
      document.removeEventListener('fullscreenchange', fullscreen)
    }
  }, [flight, open, outsideView])
  useEffect(() => {
    flight.setReduced(reduced)
  }, [flight, reduced])
  useEffect(() => {
    if (sheet) {
      if (!dialog.current?.open) dialog.current?.showModal()
      dialog.current?.querySelector<HTMLElement>('[data-first]')?.focus()
    } else {
      if (dialog.current?.open) dialog.current.close()
      if (flight.phase === 'inside') pad.current?.focus({ preventScroll: true })
    }
  }, [sheet, flight])
  function goGroup(id: number) {
    const next = (id + groups.length) % groups.length
    flight.filterHue(-1)
    setHue(-1)
    flyTo(flight, next, true)
    setGroup(next)
    previousGroup.current = next
    show(null)
  }
  function go(id: number) {
    flight.filterHue(-1)
    setHue(-1)
    flyTo(flight, id)
    show(null)
  }
  function selectHue(i: number) {
    const next = hue === i ? -1 : i
    flight.filterHue(next)
    setHue(next)
    if (next !== -1) {
      const p = flight.map.centres,
        e = flight.eye
      let best = -1,
        shortest = Infinity
      for (let j = next; j < groups.length; j += hues.length) {
        const d = Math.hypot(p[j * 3] - e.x, p[j * 3 + 1] - e.y, p[j * 3 + 2] - e.z)
        if (d < shortest) {
          best = j
          shortest = d
        }
      }
      flyTo(flight, best, true)
    }
    pad.current?.focus({ preventScroll: true })
  }
  function frame() {
    syncPhase()
    const f = flight
    if (f.phase !== 'inside') {
      if (zoom.current) {
        const t = f.progress ** 2 * (3 - 2 * f.progress)
        const scale = String(Math.round(SCALE ** t))
        if (zoom.current.textContent !== scale) zoom.current.textContent = scale
      }
      return
    }
    const { width: w, height: h, previews: p, eye } = f
    const focused = f.leg ? -1 : f.focus
    if (focusId.current !== focused) {
      focusId.current = focused
      setFound(focused)
    }
    if (cursor.current && !cursor.current.hidden)
      nameStar(cursor.current, f, Number(cursor.current.dataset.id))
    if (label.current) nameStar(label.current, f, f.leg ? -1 : f.focus)
    // Only one group label, chosen in screen space. Its leader stays clear of the middle.
    let best = -1,
      score = Infinity
    if (!f.leg && f.focus < 0)
      for (let i = 0; i < groups.length; i++) {
        const k = i * 3,
          x = p[k],
          y = p[k + 1]
        if (f.selectedHue >= 0 && i % 5 !== f.selectedHue) continue
        if (p[k + 2] < 4 || x < 44 || x > w - 44 || y < 105 || y > h - 115) continue
        const s =
          Math.hypot(x - w * 0.5, y - h * 0.5) +
          p[k + 2] * 1.5 -
          (previousGroup.current === i ? 29 : 0)
        if (s < score) {
          score = s
          best = i
        }
      }
    const pin = marker.current
    if (pin) {
      pin.hidden = best < 0
      if (best >= 0) {
        if (previousGroup.current !== best) {
          previousGroup.current = best
          setGroup(best)
        }
        const x = p[best * 3],
          y = p[best * 3 + 1]
        place(pin, Math.min(w - 148, Math.max(12, x - 65)), y - 63)
      }
    }
    const r = Math.hypot(eye.x, eye.y, eye.z)
    if (distance.current) {
      const text =
        r > RADIUS - 1 ? '항해 경계' : Math.round(r).toString().padStart(2, '0') + ' / ' + RADIUS
      if (distance.current.textContent !== text) distance.current.textContent = text
      distance.current.style.setProperty('--range', String(r / RADIUS))
    }
  }
  const filtered =
    sheet !== 'atlas'
      ? []
      : stars
          .map((_, i) => i)
          .filter((i) =>
            [stars[i].title, groups[stars[i].group], ...stars[i].cues, hues[stars[i].hue]]
              .join(' ')
              .includes(search.trim()),
          )
  const course = group < 0 ? 0 : group
  const sequence = spectrum ? groups.map((_, i) => i) : [10, 8, 6, 4, 2, 0, 1, 3, 5, 7, 9, 11]
  const nextGroup = (dir: number) =>
    sequence[(sequence.indexOf(course) + dir + sequence.length) % sequence.length]
  const activeGroup = groups[course]
  const neighbourCues = stars[course * perGroup].cues.slice(0, 2).join(' · ')
  const heading =
    sheet === 'guide'
      ? '비행 안내'
      : sheet === 'atlas'
        ? '기억 지도'
        : sheet === 'nearby'
          ? '겹쳐 보이는 별'
          : star.title
  return (
    <div ref={root} className={'fo ' + (spectrum ? 'fo-c' : 'fo-b')} data-phase={phase}>
      <div className="fo-space">
        <ShowcaseCanvas
          cameraPosition={origin}
          dpr={[1, 1.6]}
          fov={62}
          far={22000}
          toneMapping="none"
          clearColor={0x070918}
        >
          <FlightScene flight={flight} spectrum={spectrum} onFrame={frame} />
        </ShowcaseCanvas>
      </div>
      <div className="fo-shade" />
      <div
        ref={pad}
        className="fo-pad"
        tabIndex={inside ? 0 : -1}
        role="group"
        aria-label={copy.pad}
      >
        <div ref={cursor} className="fo-cursor" hidden />
        {inside && <div className="fo-target" />}
      </div>
      {(outside || inside) && (
        <header className="fo-top">
          {outside ? (
            <div className="fo-brand">
              <Mark />
              <span>{copy.brand}</span>
            </div>
          ) : (
            <button className="fo-tool fo-exit" onClick={outsideView} aria-label={copy.exit}>
              <Icon name="back" />
              <span>{copy.exit}</span>
            </button>
          )}
          {twin && outside && (
            <nav className="fo-tabs" aria-label={copy.compare}>
              {[false, true].map((c, i) => (
                <a
                  key={i}
                  href={c === spectrum ? undefined : twin}
                  aria-current={c === spectrum ? 'page' : undefined}
                >
                  <Icon name={c ? 'spectrum' : 'spiral'} />
                  {c ? 'C' : 'B'}
                  <span>{c ? '색의 항로' : '나선 항로'}</span>
                </a>
              ))}
            </nav>
          )}
          {inside && (
            <div className="fo-position">
              <i /> {copy.flying} <b>1 / 100</b>
            </div>
          )}
          <div className="fo-tools">
            <button
              className="fo-tool"
              onClick={() => show('guide')}
              title={copy.guide}
              aria-label={copy.guide}
            >
              <Icon name="help" />
            </button>
            <button
              className="fo-tool fo-screen"
              onClick={async () => {
                if (document.fullscreenElement) await document.exitFullscreen()
                else
                  try {
                    await root.current!.requestFullscreen()
                  } catch {
                    window.open(location.href, '_blank', 'noopener')
                  }
              }}
              aria-label={full ? '전체 화면 닫기' : '전체 화면'}
              title={copy.full}
            >
              <Icon name={full ? 'shrink' : 'expand'} />
            </button>
          </div>
        </header>
      )}
      {outside && (
        <>
          <button
            className="fo-portal"
            aria-label={copy.enterLabel}
            onClick={() => {
              cross(flight, true)
              syncPhase()
            }}
          >
            <span />
            <span />
            <span />
          </button>
          <section className="fo-intro">
            <div className="fo-kicker">
              <i />
              {spectrum ? 'SPECTRUM' : 'DEPTH'}
              <i />
            </div>
            <h1>{title}</h1>
            <p>
              {spectrum
                ? '빛깔을 따라 기억의 섬 사이를 날아보세요.'
                : '나선을 따라 기억의 중심으로 날아보세요.'}
            </p>
            <button
              className="fo-launch"
              onClick={() => {
                cross(flight, true)
                syncPhase()
              }}
            >
              {copy.launch} <Icon name="next" />
            </button>
          </section>
          <div className="fo-foot">
            <span>
              <b>{stars.length}</b> {copy.star} <em /> <b>{groups.length}</b> {copy.group}
            </span>
            <span>
              {copy.scale} <b>1 / {SCALE}</b>
            </span>
          </div>
        </>
      )}
      {!outside && !inside && (
        <div className="fo-cross">
          <span>{phase === 'entering' ? '기억 속으로' : '바깥으로'}</span>
          <strong>
            1 / <span ref={zoom} />
          </strong>
        </div>
      )}
      {inside && (
        <>
          <button
            hidden
            ref={marker}
            className="fo-marker"
            onClick={() => goGroup(course)}
            title={neighbourCues}
          >
            <span>{activeGroup}</span>
            <small>{neighbourCues}</small>
          </button>
          <div ref={label} className="fo-cursor fo-found" hidden />
          {found >= 0 && (
            <button className="fo-picked" onClick={() => open([found])}>
              {stars[found].title} {copy.select}
            </button>
          )}
          <div className="fo-compass">
            <span>{copy.distance}</span>
            <output ref={distance} />
          </div>
          <div className="fo-map">
            <button
              className="fo-tool"
              onClick={() => {
                setSearch('')
                show('atlas')
              }}
              aria-label={copy.atlasLabel}
            >
              <Icon name="search" />
              <span>{copy.atlas}</span>
            </button>
            <button
              className="fo-tool"
              aria-label={copy.home}
              title={copy.homeHint}
              onClick={() => {
                flyTo(flight, -1)
                setHue(-1)
                flight.filterHue(-1)
              }}
            >
              <Icon name="home" />
            </button>
          </div>
          <div className="fo-thrust">
            <button aria-label={copy.forward} title={copy.forwardHint} {...travelButton(flight, 1)}>
              <Icon name="up" />
              <span>{copy.ahead}</span>
            </button>
            <button
              aria-label={copy.reverse}
              title={copy.reverseHint}
              {...travelButton(flight, -1)}
            >
              <Icon name="down" />
              <span>{copy.behind}</span>
            </button>
          </div>
          <div className="fo-course">
            {spectrum ? (
              <div className="fo-filter" aria-label={copy.spectrum}>
                {hues.map((name, i) => (
                  <button
                    key={name}
                    title={name}
                    aria-label={name}
                    aria-pressed={hue === i}
                    onClick={() => selectHue(i)}
                  >
                    <i data-hue={i} />
                  </button>
                ))}
              </div>
            ) : (
              <div className="fo-steps">
                <button onClick={() => goGroup(nextGroup(-1))} aria-label={copy.previous}>
                  <Icon name="back" />
                </button>
                <button className="fo-depth" onClick={() => goGroup(course)}>
                  <small>
                    {layerNames[Math.floor(sequence.indexOf(course) / 3)]} ·{' '}
                    {number(sequence.indexOf(course) + 1)} / 12
                  </small>
                  {activeGroup}
                </button>
                <button onClick={() => goGroup(nextGroup(1))} aria-label={copy.next}>
                  <Icon name="next" />
                </button>
              </div>
            )}
            <p>
              {hue >= 0
                ? hues[hue] +
                  ' · ' +
                  stars.filter((s) => s.hue === hue).length +
                  '개 · 다시 눌러 해제'
                : '드래그로 시선 이동 · 휠로 앞뒤 이동'}
            </p>
          </div>
        </>
      )}
      <dialog
        ref={dialog}
        className="fo-sheet"
        aria-label={heading}
        onCancel={(e) => {
          e.preventDefault()
          show(null)
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) show(null)
        }}
      >
        {sheet && (
          <div className="fo-content">
            <header>
              <div>
                <small>
                  {sheet === 'guide'
                    ? 'FLIGHT GUIDE'
                    : sheet === 'atlas'
                      ? 'STAR ATLAS'
                      : sheet === 'nearby'
                        ? 'SELECT A STAR'
                        : groups[star.group]}
                </small>
                <h2>{heading}</h2>
              </div>
              <button className="fo-tool" aria-label={copy.close} onClick={() => show(null)}>
                <Icon name="close" />
              </button>
            </header>
            {sheet === 'guide' && (
              <>
                <p>{copy.intro}</p>
                <p>{copy.example}</p>
                <dl>
                  <dt>{copy.move}</dt>
                  <dd>{copy.moveKeys}</dd>
                  <dt>{copy.look}</dt>
                  <dd>{copy.lookKeys}</dd>
                  <dt>{copy.vertical}</dt>
                  <dd>{copy.verticalKeys}</dd>
                  <dt>{copy.pick}</dt>
                  <dd>{copy.pickKeys}</dd>
                  <dt>{copy.home}</dt>
                  <dd>{copy.homeKeys}</dd>
                </dl>
                <p>
                  {spectrum
                    ? '색을 고르면 그 빛깔이 많은 가까운 별무리로 이동해요. 같은 색을 다시 누르면 모든 별이 나타나요.'
                    : '아래 화살표로 나선 항로의 다음 별무리까지 날아갈 수 있어요.'}
                </p>
                <p className="fo-note">{copy.fiction}</p>
              </>
            )}
            {sheet === 'atlas' && (
              <>
                <label className="fo-search">
                  <Icon name="search" />
                  <input
                    data-first
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={copy.placeholder}
                    aria-label={copy.search}
                  />
                </label>
                {!search && (
                  <div className="fo-catalog">
                    {groups.map((name, i) => (
                      <button key={name} onClick={() => goGroup(i)}>
                        <b>{name}</b>
                        <small>{stars[i * perGroup].cues.slice(0, 2).join(' · ')}</small>
                      </button>
                    ))}
                  </div>
                )}
                <p>
                  {copy.star} {filtered.length}
                  {copy.results}
                </p>
              </>
            )}
            {(sheet === 'nearby' || sheet === 'atlas') && (
              <div className="fo-list">
                {(sheet === 'atlas' ? filtered : nearby).map((id) => (
                  <button
                    key={id}
                    onClick={() => {
                      if (sheet === 'atlas') go(id)
                      else {
                        setIndex(id)
                        show('quote')
                      }
                    }}
                  >
                    <i data-hue={stars[id].hue} />
                    <span>{stars[id].title}</span>
                    <small>{groups[stars[id].group]}</small>
                    <Icon name="next" />
                  </button>
                ))}
              </div>
            )}
            {(sheet === 'quote' || sheet === 'read') && (
              <>
                <div className="fo-cues">
                  {star.cues.map((cue, i) => (
                    <span key={i}>{cue}</span>
                  ))}
                </div>
                <p className="fo-words">
                  {sheet === 'quote'
                    ? '별가루 ' + star.price + '개로 이 별의 요지를 볼까요?'
                    : star.gist}
                </p>
                <p className="fo-note">
                  {sheet === 'quote'
                    ? '시안에서는 별가루가 줄지 않아요.'
                    : '가상 기억으로 만든 예시입니다.'}
                </p>
                <footer>
                  {sheet === 'quote' && (
                    <button className="fo-tool" onClick={() => show(null)}>
                      {copy.cancel}
                    </button>
                  )}
                  <button
                    className="fo-launch"
                    onClick={() => (sheet === 'quote' ? show('read') : show(null))}
                  >
                    {sheet === 'quote' ? '요지 보기' : '다시 둘러보기'}
                  </button>
                </footer>
              </>
            )}
          </div>
        )}
      </dialog>
    </div>
  )
}
