const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client'

export function loadGoogleIdentityScript(): Promise<void> {
  if (window.google?.accounts.id) {
    return Promise.resolve()
  }

  const existing = document.querySelector<HTMLScriptElement>(
    `script[src="${GIS_SCRIPT_SRC}"]`,
  )
  if (existing) {
    return waitForGoogleIdentity(existing)
  }

  const script = document.createElement('script')
  script.src = GIS_SCRIPT_SRC
  script.async = true
  script.defer = true
  document.head.appendChild(script)
  return waitForGoogleIdentity(script)
}

function waitForGoogleIdentity(script: HTMLScriptElement): Promise<void> {
  if (window.google?.accounts.id) {
    return Promise.resolve()
  }

  return new Promise((resolve, reject) => {
    const onLoad = () => {
      cleanup()
      if (window.google?.accounts.id) {
        resolve()
        return
      }
      reject(new Error('Google Sign-In is unavailable right now.'))
    }
    const onError = () => {
      cleanup()
      reject(new Error('Google Sign-In is unavailable right now.'))
    }
    const cleanup = () => {
      script.removeEventListener('load', onLoad)
      script.removeEventListener('error', onError)
    }
    script.addEventListener('load', onLoad)
    script.addEventListener('error', onError)
  })
}
