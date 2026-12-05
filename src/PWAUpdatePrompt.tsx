import { useEffect, useState } from 'react'
import { applyPwaUpdate } from './pwaRegistration'

type UpdateWindow = Window & { __tradrPwaUpdateAvailable?: boolean }

export default function PWAUpdatePrompt() {
  const [updateAvailable, setUpdateAvailable] = useState(() =>
    typeof window !== 'undefined' && Boolean((window as UpdateWindow).__tradrPwaUpdateAvailable),
  )
  const [updating, setUpdating] = useState(false)
  const [updateError, setUpdateError] = useState('')

  useEffect(() => {
    const onUpdateAvailable = () => setUpdateAvailable(true)
    window.addEventListener('tradr-pwa-update-available', onUpdateAvailable)
    // Close the event-before-effect race during startup.
    if ((window as UpdateWindow).__tradrPwaUpdateAvailable) onUpdateAvailable()
    return () => window.removeEventListener('tradr-pwa-update-available', onUpdateAvailable)
  }, [])

  async function handleUpdate() {
    if (updating) return
    setUpdating(true)
    setUpdateError('')
    try {
      await applyPwaUpdate()
    } catch (error) {
      setUpdating(false)
      setUpdateError(error instanceof Error ? error.message : 'The update could not be installed. Please try again.')
    }
  }

  if (!updateAvailable) return null

  const path = window.location.pathname.endsWith('/') ? window.location.pathname.slice(0, -1) : window.location.pathname
  const host = window.location.hostname.toLowerCase()
  const appLabel = host === 'errand.tradrr.store' || path === '/errand'
    ? 'Errand'
    : host === 'admin.tradrr.store' || path === '/admin'
      ? 'tradR Admin'
      : 'tradR.'

  return (
    <aside className="pwa-update-banner" role="status" aria-live="polite">
      <span className="pwa-update-icon" aria-hidden="true">NEW</span>
      <span className="pwa-update-copy">
        <strong>{updateError ? 'Update needs another try' : 'A new version is ready'}</strong>
        <small>{updateError || `Update ${appLabel} to get the latest improvements.`}</small>
      </span>
      <button type="button" onClick={() => void handleUpdate()} disabled={updating}>{updating ? 'Installing…' : updateError ? 'Try again' : 'Update now'}</button>
    </aside>
  )
}
