import { useCallback, useEffect, useSyncExternalStore } from 'react'
import type { Settings } from './settings'
import { settingsStore, tokenStore } from './store'

export function useSettings(): [Settings, (patch: Partial<Settings>) => void] {
  const settings = useSyncExternalStore(settingsStore.subscribe, settingsStore.get)
  const update = useCallback((patch: Partial<Settings>) => {
    settingsStore.set({ ...settingsStore.get(), ...patch })
  }, [])
  return [settings, update]
}

export function useToken(): [string | null, (token: string | null) => void] {
  const token = useSyncExternalStore(tokenStore.subscribe, tokenStore.get)
  return [token, tokenStore.set]
}

/** Keep <html data-theme> in step with the chosen theme and, for "system", the OS. */
export function useApplyTheme(): void {
  const [{ theme }] = useSettings()
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const resolved = theme === 'system' ? (media.matches ? 'dark' : 'light') : theme
      document.documentElement.dataset.theme = resolved
      document.documentElement.style.colorScheme = resolved
    }
    apply()
    if (theme !== 'system') return
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme])
}
