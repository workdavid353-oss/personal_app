import { useState, useEffect, useCallback, useRef } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { Pause, Play, RefreshCw, Square, Volume2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useWidgetSettings } from '../../context/WidgetSettingsContext'
import i18n from '../../i18n'
import { useMediaQuery } from '../../lib/useMediaQuery'
import { EmptyState } from '../ui/EmptyState'
import styles from './SpanishReader.module.css'

type TransLang  = 'en' | 'he'
type AudioState = 'idle' | 'playing' | 'paused'
type Difficulty = 'beginner' | 'intermediate' | 'advanced'

interface Article {
  title: string
  extract: string
}

/** The word whose translation is shown under the text. */
interface Picked {
  index: number
  word: string
  /** null = still loading */
  translation: string | null
}

// ── Curated A1-A2 texts ────────────────────────────────────────
const BEGINNER_TEXTS: Article[] = [
  { title: 'Mi familia', extract: 'Tengo una familia pequeña. Mi mamá se llama Ana y mi papá se llama Carlos. Tengo una hermana. Ella se llama María. Vivimos en una casa grande con un jardín.' },
  { title: 'El desayuno', extract: 'Cada mañana como el desayuno. Me gusta el pan con mantequilla. También tomo un vaso de leche o zumo de naranja. El desayuno es muy importante para empezar bien el día.' },
  { title: 'Mi perro', extract: 'Tengo un perro. Se llama Toby. Toby es pequeño y marrón. Le gusta jugar en el jardín y correr. Cada tarde salimos a caminar juntos por el parque.' },
  { title: 'El tiempo', extract: 'Hoy hace sol y calor. El cielo es azul y no hay nubes. En verano hace mucho calor en España. Me gusta el sol pero también me gusta la lluvia cuando estoy en casa.' },
  { title: 'La escuela', extract: 'Voy a la escuela todos los días. Tengo muchos amigos allí. Mi clase favorita es matemáticas. El profesor se llama señor García. Aprendo muchas cosas nuevas cada día.' },
  { title: 'La comida española', extract: 'Me gusta mucho la comida española. La paella es mi plato favorito. También me gustan las tapas y el gazpacho. Los domingos comemos todos juntos en familia.' },
  { title: 'Mi habitación', extract: 'Mi habitación es pequeña pero muy cómoda. Tengo una cama, un escritorio y una silla. En la pared hay un póster de mi cantante favorito. Por las noches leo un libro antes de dormir.' },
  { title: 'El mercado', extract: 'Los sábados voy al mercado con mi madre. Compramos frutas y verduras frescas. Hay tomates, cebollas, manzanas y naranjas. El mercado es muy animado y lleno de colores.' },
  { title: 'Los animales del campo', extract: 'En el campo hay muchos animales. Las vacas comen hierba verde. Los caballos corren muy rápido. Las gallinas ponen huevos por las mañanas. Me gustan mucho los animales.' },
  { title: 'Mi ciudad', extract: 'Vivo en una ciudad bonita. Hay muchas tiendas y restaurantes. En el centro hay una plaza grande con una fuente. Los domingos la gente pasea por el parque y toma el sol.' },
  { title: 'Las estaciones', extract: 'Hay cuatro estaciones en el año: primavera, verano, otoño e invierno. En primavera las flores son bonitas. En verano hace calor. En otoño las hojas caen. En invierno hace frío.' },
  { title: 'El fin de semana', extract: 'Los fines de semana descanso y me divierto. El sábado salgo con mis amigos al cine o a comer pizza. El domingo me quedo en casa, leo un libro y ayudo en casa.' },
  { title: 'El transporte', extract: 'Para ir al trabajo, mi padre toma el autobús. Mi madre prefiere caminar porque vive cerca. Yo voy a la escuela en bicicleta. El metro es muy rápido y puntual.' },
  { title: 'Los colores', extract: 'Me gustan mucho los colores. Mi color favorito es el azul. El cielo es azul y el mar también. Las manzanas son rojas o verdes. Los limones son amarillos y las naranjas son... naranjas.' },
  { title: 'La música', extract: 'Me gusta mucho escuchar música. Mi estilo favorito es el pop en español. Toco la guitarra un poco, pero no muy bien. La música me hace feliz cuando estoy triste.' },
]

// ── B1-B2 Wikipedia topics ─────────────────────────────────────
const INTERMEDIATE_TOPICS = [
  'España', 'México', 'Argentina', 'Colombia', 'Chile',
  'Fútbol', 'Tenis', 'Natación', 'Ciclismo', 'Atletismo',
  'Flamenco', 'Tango', 'Salsa', 'Guitarra', 'Ópera',
  'Océano_Atlántico', 'Mediterráneo', 'Amazonas', 'Andes', 'Sahara',
  'Café', 'Chocolate', 'Arroz', 'Tomate', 'Maíz',
  'Perro', 'Gato', 'Delfín', 'Águila', 'Jaguar',
]

function cleanWord(w: string): string {
  return w.replace(/[^a-záéíóúüñ]/gi, '').toLowerCase()
}

function randomFrom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  beginner:     'A1–A2',
  intermediate: 'B1–B2',
  advanced:     'C1–C2',
}

export default function SpanishReader({ tabs, active }: { tabs: ReactNode; active: boolean }): ReactElement {
  const { t } = useTranslation()
  const { widgetPrefs, prefsLoaded, updateWidgetPref } = useWidgetSettings()

  // Read saved prefs immediately so initial state is correct on first render
  const saved = widgetPrefs['spanishReader'] as { difficulty?: Difficulty; transLang?: TransLang } | undefined

  const [difficulty, setDifficulty]   = useState<Difficulty>(saved?.difficulty ?? 'intermediate')
  const [transLang, setTransLang]     = useState<TransLang>(saved?.transLang   ?? 'en')
  const [article, setArticle]         = useState<Article | null>(null)
  const [loading, setLoading]         = useState(false)
  const [error, setError]             = useState<string | null>(null)
  const [picked, setPicked]           = useState<Picked | null>(null)
  const [focusIdx, setFocusIdx]       = useState(0)
  const [audioState, setAudioState]   = useState<AudioState>('idle')
  const [speakingIdx, setSpeakingIdx] = useState<number | null>(null)

  const cache          = useRef<Map<string, string>>(new Map())
  const hoverTimer     = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isTouch        = useMediaQuery('(hover: none)')
  const chunksRef      = useRef<string[]>([])
  const offsetsRef     = useRef<number[]>([])
  const prefsApplied   = useRef(saved != null) // true if we got prefs on first render

  // ── Audio stop (defined before effects that call it) ──────────

  function stopAudio() {
    window.speechSynthesis.cancel()
    setAudioState('idle')
    setSpeakingIdx(null)
  }

  // Switched to the other tab: don't keep reading aloud in the background.
  useEffect(() => { if (!active) stopAudio() }, [active])

  // ── Precompute word offsets; stop audio on new article ────────

  useEffect(() => {
    if (!article) { chunksRef.current = []; offsetsRef.current = []; return }
    const parts = article.extract.split(/(\s+)/)
    chunksRef.current = parts
    let pos = 0
    offsetsRef.current = parts.map(p => { const s = pos; pos += p.length; return s })
    stopAudio()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [article])

  // ── Fetch ─────────────────────────────────────────────────────

  const fetchArticle = useCallback(async () => {
    setLoading(true)
    setError(null)
    setArticle(null)
    setPicked(null)
    setFocusIdx(0)

    if (difficulty === 'beginner') {
      await new Promise(r => setTimeout(r, 200))
      setArticle(randomFrom(BEGINNER_TEXTS))
      setLoading(false)
      return
    }

    try {
      const url = difficulty === 'intermediate'
        ? `https://es.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(randomFrom(INTERMEDIATE_TOPICS))}`
        : 'https://es.wikipedia.org/api/rest_v1/page/random/summary'

      const res = await fetch(url)
      if (!res.ok) throw new Error('fetch failed')
      const data = await res.json() as Article
      setArticle(data)
    } catch {
      setError(i18n.t('errors.loadFailed'))
    } finally {
      setLoading(false)
    }
  }, [difficulty])

  // Wait for prefs to load before fetching the first article
  useEffect(() => {
    if (!prefsLoaded) return
    fetchArticle()
  // fetchArticle changes when difficulty changes, so this also re-fetches on difficulty change
  }, [fetchArticle, prefsLoaded])

  // If prefs weren't ready on first render, apply them once they arrive
  useEffect(() => {
    if (prefsApplied.current || !prefsLoaded) return
    prefsApplied.current = true
    const late = widgetPrefs['spanishReader'] as { difficulty?: Difficulty; transLang?: TransLang } | undefined
    if (late?.difficulty) setDifficulty(late.difficulty)
    if (late?.transLang)  setTransLang(late.transLang)
  }, [prefsLoaded, widgetPrefs])

  useEffect(() => {
    return () => {
      if (hoverTimer.current) clearTimeout(hoverTimer.current)
      window.speechSynthesis.cancel()
    }
  }, [])

  useEffect(() => { cache.current.clear(); setPicked(null) }, [transLang])

  function savePref(d: Difficulty, tl: TransLang) {
    updateWidgetPref('spanishReader', { difficulty: d, transLang: tl })
  }

  // ── Audio ─────────────────────────────────────────────────────

  function speakWord(word: string) {
    const clean = cleanWord(word)
    if (!clean) return
    window.speechSynthesis.cancel()
    setSpeakingIdx(null)
    const u = new SpeechSynthesisUtterance(clean)
    u.lang = 'es-ES'
    u.rate = 0.82
    window.speechSynthesis.speak(u)
  }

  function togglePlay() {
    if (!article) return
    if (audioState === 'playing') { window.speechSynthesis.pause(); setAudioState('paused'); return }
    if (audioState === 'paused')  { window.speechSynthesis.resume(); setAudioState('playing'); return }

    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(article.extract)
    u.lang  = 'es-ES'
    u.rate  = difficulty === 'beginner' ? 0.78 : difficulty === 'intermediate' ? 0.88 : 0.94
    u.pitch = 1

    u.onboundary = (e: SpeechSynthesisEvent) => {
      if (e.name !== 'word') return
      const offsets = offsetsRef.current
      const parts   = chunksRef.current
      for (let i = offsets.length - 1; i >= 0; i--) {
        if (offsets[i] <= e.charIndex && !/^\s+$/.test(parts[i] ?? '')) {
          setSpeakingIdx(i)
          return
        }
      }
    }
    u.onend   = () => { setAudioState('idle'); setSpeakingIdx(null) }
    u.onerror = () => { setAudioState('idle'); setSpeakingIdx(null) }

    window.speechSynthesis.speak(u)
    setAudioState('playing')
  }

  // ── Translation ───────────────────────────────────────────────

  async function translateWord(index: number, word: string) {
    const key = `${transLang}:${word}`
    const known = cache.current.get(key)
    setPicked({ index, word, translation: known ?? null })
    if (known) return
    let translation = '–'
    try {
      const res = await fetch(
        `https://api.mymemory.translated.net/get?q=${encodeURIComponent(word)}&langpair=es|${transLang}`
      )
      const data = await res.json() as { responseData: { translatedText: string } }
      translation = data.responseData.translatedText
      cache.current.set(key, translation)
    } catch { /* shows a dash */ }
    // Another word may have been picked meanwhile.
    setPicked(prev => prev?.index === index && prev.word === word ? { ...prev, translation } : prev)
  }

  function pick(index: number, chunk: string) {
    const word = cleanWord(chunk)
    if (word.length >= 2 && picked?.index !== index) void translateWord(index, word)
  }

  // Mouse: resting on a word translates it, a click also reads it aloud. Touch: a tap does both.
  function handleWordEnter(index: number, chunk: string) {
    if (hoverTimer.current) clearTimeout(hoverTimer.current)
    hoverTimer.current = setTimeout(() => pick(index, chunk), 260)
  }

  function handleWordLeave() {
    if (hoverTimer.current) { clearTimeout(hoverTimer.current); hoverTimer.current = null }
  }

  function handleWordClick(index: number, chunk: string) {
    handleWordLeave()
    setFocusIdx(index)
    speakWord(chunk)
    pick(index, chunk)
  }

  // One Tab stop for the whole text; the arrows walk between the words.
  function handleTextKey(e: React.KeyboardEvent<HTMLParagraphElement>) {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    const words = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-word]')]
    const at = words.indexOf(e.target as HTMLElement)
    if (at < 0) return
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); words[at].click(); return }
    const next = step ? words[at + step] : undefined
    if (!next) return
    e.preventDefault()
    setFocusIdx(Number(next.dataset.word))
    next.focus()
  }

  function switchDifficulty(d: Difficulty) {
    if (d === difficulty) return
    setDifficulty(d)
    savePref(d, transLang)
  }

  function switchTransLang(tl: TransLang) {
    if (tl === transLang) return
    setTransLang(tl)
    savePref(difficulty, tl)
  }

  const chunks = chunksRef.current.length ? chunksRef.current : (article?.extract.split(/(\s+)/) ?? [])

  const choice = (key: string, label: string, on: boolean, onClick: () => void) => (
    <button key={key} type="button" className={styles.choice} aria-pressed={on} onClick={onClick}><bdi>{label}</bdi></button>
  )

  return (
    <div className="card bare">
      <div className="card-head">
        <h2 className="card-title">{t('reading.title')}</h2>
        <span className="card-subtitle">{t('reading.spanish')} · <bdi>{DIFFICULTY_LABELS[difficulty]}</bdi></span>
      </div>

      {tabs}

      <div className={styles.text}>
        {loading && <EmptyState>{t('common.loading')}</EmptyState>}
        {error && <EmptyState tone="error" action={{ label: t('ui.retry'), onClick: fetchArticle }}>{error}</EmptyState>}
        {article && !error && (
          <div dir="ltr" lang="es">
            <h2 className={styles.title}>{article.title}</h2>
            <p className={styles.paragraph} onKeyDown={handleTextKey}>
              {chunks.map((chunk, i) => {
                if (/^\s*$/.test(chunk)) return <span key={i}>{chunk}</span>
                return (
                  <span
                    key={i}
                    data-word={i}
                    role="button"
                    tabIndex={focusIdx === i ? 0 : -1}
                    className={styles.word}
                    data-picked={picked?.index === i || undefined}
                    data-speaking={speakingIdx === i || undefined}
                    onMouseEnter={isTouch ? undefined : () => handleWordEnter(i, chunk)}
                    onMouseLeave={isTouch ? undefined : handleWordLeave}
                    onClick={() => handleWordClick(i, chunk)}
                  >
                    {chunk}
                  </span>
                )
              })}
            </p>
          </div>
        )}
      </div>

      {article && !picked && <p className={styles.hint}>{t('reading.tapWord')}</p>}
      {picked && (
        <div className={styles.translation} role="status">
          <div>
            <div className={styles.translated} dir={transLang === 'he' ? 'rtl' : 'ltr'}>{picked.translation ?? '…'}</div>
            <bdi dir="ltr" lang="es">{picked.word}</bdi>
          </div>
          <button type="button" onClick={() => speakWord(picked.word)} aria-label={t('reading.hearWord')}><Volume2 size={20} /></button>
        </div>
      )}

      <div className={styles.options}>
        <h3 className={styles.optionTitle}>{t('reading.level')}</h3>
        <div className={styles.choices}>
          {(['beginner', 'intermediate', 'advanced'] as Difficulty[]).map(d => choice(d, DIFFICULTY_LABELS[d], difficulty === d, () => switchDifficulty(d)))}
        </div>
        <div className={styles.language}>
          <span>{t('reading.translateTo')}</span>
          <div className={styles.choices}>
            {choice('he', 'עברית', transLang === 'he', () => switchTransLang('he'))}
            {choice('en', 'English', transLang === 'en', () => switchTransLang('en'))}
          </div>
        </div>
      </div>

      <div className={styles.listen}>
        <button type="button" className={styles.listenBtn} onClick={togglePlay} disabled={!article || loading}>
          {audioState === 'playing' ? <Pause size={20} aria-hidden /> : <Play size={20} aria-hidden />}
          {t(audioState === 'playing' ? 'reading.pause' : audioState === 'paused' ? 'reading.resume' : 'reading.listen')}
        </button>
        {audioState !== 'idle' && (
          <button type="button" className={styles.squareBtn} onClick={stopAudio} aria-label={t('reading.stop')} title={t('reading.stop')}><Square size={18} /></button>
        )}
        <button type="button" className={styles.squareBtn} onClick={fetchArticle} disabled={loading} aria-label={t('reading.another')} title={t('reading.another')}>
          <RefreshCw size={20} className={loading ? 'spin' : ''} />
        </button>
      </div>
    </div>
  )
}
