import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLang } from '../context/LangContext'
import { disablePush, enablePush, loadPush, pushSupport, sendTestPush, setSummaryTime } from '../lib/push'
import type { PushState } from '../lib/push'
import { toast, toastError } from './ui/toast'
import styles from '../pages/SettingsPage.module.css'

const DEFAULT_TIME = '08:00'

/** Settings → reminders. Applies to this device only. */
export function ReminderSettings() {
  const { t } = useTranslation()
  const { lang } = useLang()
  const support = pushSupport()
  const [push, setPush] = useState<PushState | null>(null)
  const [busy, setBusy] = useState(support === 'ok')
  const [time, setTime] = useState(DEFAULT_TIME)

  useEffect(() => {
    if (support !== 'ok') return
    loadPush()
      .then(p => { setPush(p); if (p?.summaryTime) setTime(p.summaryTime) })
      .catch(e => toastError(e, 'errors.loadFailed'))
      .finally(() => setBusy(false))
  }, [support])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    try { await action() } catch (e) { toastError(e) } finally { setBusy(false) }
  }

  const togglePush = () => run(async () => {
    if (push) { await disablePush(); setPush(null); return }
    const next = await enablePush(lang)
    if (next) setPush(next)
    else toast(t('reminders.blocked'), 'error')
  })
  const saveSummary = (value: string | null) => run(async () => { setPush(await setSummaryTime(lang, value)) })

  return (
    <div className={styles.section}>
      <div className={styles.sectionLabel}>{t('reminders.title')}</div>
      <div className={styles.group}>
        <div className={styles.row}>
          <span className={styles.rowText}>
            <span className={styles.rowTitle}>{t('reminders.enable')}</span>
            <span className={styles.rowSub}>{t(support === 'ok' ? 'reminders.enableDesc' : support === 'install-first' ? 'reminders.installFirst' : 'reminders.unsupported')}</span>
          </span>
          {support === 'ok' && (
            <button role="switch" aria-checked={!!push} aria-label={t('reminders.enable')} disabled={busy} className={`${styles.switch} ${push ? styles.switchOn : ''}`} onClick={togglePush}>
              <span className={styles.switchThumb} />
            </button>
          )}
        </div>
        {push && (
          <>
            <div className={styles.row}>
              <span className={styles.rowText}>
                <span className={styles.rowTitle}>{t('reminders.summary')}</span>
                <span className={styles.rowSub}>{t('reminders.summaryDesc')}</span>
              </span>
              {push.summaryTime && (
                <input type="time" step={300} className={`${styles.input} ${styles.timeInput}`} value={time} aria-label={t('reminders.summary')}
                  onChange={e => setTime(e.target.value)} onBlur={() => { if (time && time !== push.summaryTime) saveSummary(time) }} />
              )}
              <button role="switch" aria-checked={!!push.summaryTime} aria-label={t('reminders.summary')} disabled={busy} className={`${styles.switch} ${push.summaryTime ? styles.switchOn : ''}`}
                onClick={() => saveSummary(push.summaryTime ? null : time || DEFAULT_TIME)}>
                <span className={styles.switchThumb} />
              </button>
            </div>
            <div className={styles.row}>
              <span className={styles.rowText}><span className={styles.rowTitle}>{t('reminders.test')}</span></span>
              <button className={styles.saveBtn} disabled={busy} onClick={() => run(async () => { await sendTestPush(push.endpoint); toast(t('reminders.testSent')) })}>{t('reminders.send')}</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
