// src/pages/LoginPage.tsx
import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Eye, EyeOff, Sun, Moon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { LangProvider, useLang } from '../context/LangContext'
import { useTheme } from '../context/ThemeContext'
import styles from './LoginPage.module.css'

type Mode = 'login' | 'register'

const FEATURE_KEYS = ['todos', 'weather', 'stocks', 'bankRates', 'newsDigest'] as const

function LoginForm() {
  const { session } = useAuth()
  const { t } = useTranslation()
  const { lang, toggleLang } = useLang()
  const { theme, toggle: toggleTheme } = useTheme()
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [forgotMode, setForgotMode] = useState(false)

  function switchMode(next: Mode) {
    setMode(next)
    setError(null)
    setSuccess(null)
  }

  async function handleForgotPassword() {
    if (!email.trim()) { setError(t('login.enterEmailFirst')); return }
    setLoading(true)
    setError(null)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (error) setError(translateError(error.message))
    else setSuccess(t('login.resetEmailSent'))
    setLoading(false)
  }

  // Already logged in → redirect to dashboard
  if (session) return <Navigate to="/" replace />

  async function handleSubmit() {
    if (!email.trim() || !password.trim()) return
    setLoading(true)
    setError(null)
    setSuccess(null)

    const trimmedEmail = email.trim()
    if (mode === 'login') {
      const { error } = await supabase.auth.signInWithPassword({ email: trimmedEmail, password })
      if (error) setError(translateError(error.message))
    } else {
      const { error } = await supabase.auth.signUp({ email: trimmedEmail, password })
      if (error) setError(translateError(error.message))
      else setSuccess(t('login.confirmationSent'))
    }
    setLoading(false)
  }

  async function handleGoogle() {
    setLoading(true)
    setError(null)
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    })
    if (error) { setError(translateError(error.message)); setLoading(false) }
  }

  function translateError(msg: string): string {
    if (msg.includes('Invalid login')) return t('login.invalidCredentials')
    if (msg.includes('Email not confirmed')) return t('login.emailNotConfirmed')
    if (msg.includes('User already registered')) return t('login.userExists')
    if (msg.includes('Password should be')) return t('login.passwordTooShort')
    return msg
  }

  return (
    <div className={styles.page} dir={lang === 'he' ? 'rtl' : 'ltr'}>
      <div className={styles.formCol}>
        <div className={styles.topbar}>
          <button
            type="button"
            className={styles.chip}
            onClick={toggleLang}
            title={lang === 'he' ? 'Switch to English' : 'עבור לעברית'}
          >
            {lang === 'he' ? 'EN' : 'HE'}
          </button>
          <button
            type="button"
            className={`${styles.chip} ${styles.iconOnly}`}
            aria-label={theme === 'dark' ? t('theme.toLight') : t('theme.toDark')}
            onClick={toggleTheme}
            title={theme === 'dark' ? t('theme.toLight') : t('theme.toDark')}
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>

        <div className={styles.card}>
          <div className={styles.mark}><Sun size={34} aria-hidden /></div>
          <h1 className={styles.title}>{t('login.appTitle')}</h1>
          <p className={styles.subtitle}>{t(mode === 'login' || forgotMode ? 'login.tagline' : 'login.createAccount')}</p>

          {error && <div className={styles.error} role="alert">{error}</div>}
          {success && <div className={styles.successMsg} role="status">{success}</div>}

          <form className={styles.form} onSubmit={e => { e.preventDefault(); void (forgotMode ? handleForgotPassword() : handleSubmit()) }}>
            {forgotMode && <p>{t('login.forgotDesc')}</p>}
            <label className={styles.field}>
              <span>{t('login.email')}</span>
              <input
                className={styles.input}
                type="email"
                placeholder="your@email.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                dir="ltr"
                autoComplete="email"
                autoFocus
              />
            </label>

            {!forgotMode && (
              <div className={styles.field}>
                <label htmlFor="login-password">{t('login.password')}</label>
                <div className={styles.passwordRow}>
                  <input
                    id="login-password"
                    className={styles.input}
                    type={showPass ? 'text' : 'password'}
                    placeholder={mode === 'register' ? t('login.minChars') : '••••••••'}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    dir="ltr"
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  />
                  <button type="button" className={styles.eyeBtn} onClick={() => setShowPass(x => !x)} aria-label={t(showPass ? 'common.hide' : 'common.show')}>
                    {showPass ? <EyeOff size={20} /> : <Eye size={20} />}
                  </button>
                </div>
              </div>
            )}

            <button className={styles.submitBtn} type="submit" disabled={loading || !email.trim() || (!forgotMode && !password.trim())}>
              {loading ? '…' : t(forgotMode ? 'login.sendReset' : mode === 'login' ? 'login.signIn' : 'login.signUp')}
            </button>
            {!forgotMode && (
              <button className={styles.googleBtn} type="button" onClick={handleGoogle} disabled={loading}>
                <svg width="20" height="20" aria-hidden viewBox="0 0 48 48">
                  <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.1 8 3l5.7-5.7C34.6 6 29.6 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.7-.4-3.5z" />
                  <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.6 15.9 18.9 13 24 13c3.1 0 5.8 1.1 8 3l5.7-5.7C34.6 6 29.6 4 24 4c-7.7 0-14.4 4.3-17.7 10.7z" />
                  <path fill="#4CAF50" d="M24 44c5.4 0 10.4-1.9 14.1-5.4l-6.6-5.6C29.4 34.6 26.9 35.5 24 35.5c-5.3 0-9.6-3.3-11.2-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
                  <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.9 2.5-2.6 4.6-4.8 6.1l6.6 5.6C40.5 37.1 44 31.1 44 24c0-1.3-.1-2.7-.4-3.5z" />
                </svg>
                {t('login.continueGoogle')}
              </button>
            )}
          </form>

          <div className={styles.foot}>
            {forgotMode ? (
              <button type="button" onClick={() => { setForgotMode(false); setError(null); setSuccess(null) }}>{t('login.backToLogin')}</button>
            ) : (
              <>
                <button type="button" onClick={() => { setForgotMode(true); setError(null); setSuccess(null) }}>{t('login.forgotPassword')}</button>
                <button type="button" onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}>{t(mode === 'login' ? 'login.registerTab' : 'login.loginTab')}</button>
              </>
            )}
          </div>
        </div>
      </div>

      <div className={styles.side}>
        <div className={styles.sideContent}>
          <h2 className={styles.sideTitle}>{t('login.sideHeadline')}</h2>
          <p className={styles.sideSub}>{t('login.sideText')}</p>
          <div className={styles.sideChips}>
            {FEATURE_KEYS.map(key => (
              <span key={key} className={styles.sideChip}>
                {t(`widgets.${key}`)}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <LangProvider>
      <LoginForm />
    </LangProvider>
  )
}
