import { registerSW } from 'virtual:pwa-register'

type DeferredInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}
type InstallPromptWindow = Window & {
  __tradrInstallPrompt?: DeferredInstallPromptEvent
  __tradrPwaUpdateAvailable?: boolean
}

// Capture Chrome's native install event before React mounts.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    ;(window as InstallPromptWindow).__tradrInstallPrompt = event as DeferredInstallPromptEvent
    window.dispatchEvent(new Event('tradr-install-ready'))
  })
  window.addEventListener('appinstalled', () => {
    ;(window as InstallPromptWindow).__tradrInstallPrompt = undefined
  })
}

// Register the worker independently on each app origin (marketplace, admin, Errand).
const updateSW = typeof window !== 'undefined' && 'serviceWorker' in navigator
  ? registerSW({
      immediate: true,
      onNeedRefresh() {
        ;(window as InstallPromptWindow).__tradrPwaUpdateAvailable = true
        window.dispatchEvent(new Event('tradr-pwa-update-available'))
      },
      onRegisterError(error) {
        console.error('[tradR PWA] Service worker registration failed:', error)
      },
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return
        const announceWaitingUpdate = () => {
          // Keep an explicit waiting-worker check so foreground PWAs do not
          // silently miss a release while the app is already open.
          if (!registration.waiting || !navigator.serviceWorker.controller) return
          ;(window as InstallPromptWindow).__tradrPwaUpdateAvailable = true
          window.dispatchEvent(new Event('tradr-pwa-update-available'))
        }
        const checkForUpdate = () => {
          void registration.update()
            .then(announceWaitingUpdate)
            .catch((error) => console.warn('[tradR PWA] Update check failed:', error))
        }
        registration.addEventListener('updatefound', () => {
          const installing = registration.installing
          installing?.addEventListener('statechange', announceWaitingUpdate)
        })
        announceWaitingUpdate()
        checkForUpdate()
        // A one-hour interval kept foreground PWAs on old UI for too long.
        window.setInterval(checkForUpdate, 60 * 1000)
        window.addEventListener('focus', checkForUpdate)
        window.addEventListener('pageshow', checkForUpdate)
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') checkForUpdate()
        })
      },
    })
  : null

function waitForWaitingWorker(registration: ServiceWorkerRegistration, timeoutMs = 12000) {
  if (registration.waiting) return Promise.resolve(registration.waiting)
  return new Promise<ServiceWorker>((resolve, reject) => {
    const started = Date.now()
    const inspect = () => {
      if (registration.waiting) return resolve(registration.waiting)
      if (Date.now() - started >= timeoutMs) return reject(new Error('The new version is not ready yet. Please close the app, reopen it, and try again.'))
      window.setTimeout(inspect, 250)
    }
    inspect()
  })
}

export async function applyPwaUpdate() {
  if (!updateSW || !('serviceWorker' in navigator)) throw new Error('Service worker updates are not supported in this browser.')

  // Refresh the registration first, then explicitly activate its waiting worker.
  const registration = await navigator.serviceWorker.getRegistration('/')
  if (!registration) throw new Error('This app is not registered for offline updates. Reopen it while connected to the internet.')
  await registration.update()
  const waitingWorker = await waitForWaitingWorker(registration)

  await new Promise<void>((resolve, reject) => {
    let settled = false
    const finish = (error?: Error) => {
      if (settled) return
      settled = true
      window.clearTimeout(timeout)
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange)
      if (error) reject(error)
      else resolve()
    }
    const onControllerChange = () => finish()
    const timeout = window.setTimeout(() => {
      if (waitingWorker.state === 'activated') finish()
      else finish(new Error('The update did not activate. Please try again with a stable internet connection.'))
    }, 15000)

    // Listen before SKIP_WAITING so a fast activation cannot be missed.
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange)
    waitingWorker.postMessage({ type: 'SKIP_WAITING' })
  })

  ;(window as InstallPromptWindow).__tradrPwaUpdateAvailable = false
  // A controller change normally reloads through the browser lifecycle. Force
  // one here as a deterministic fallback so the new HTML/assets are actually used.
  window.location.reload()
}
