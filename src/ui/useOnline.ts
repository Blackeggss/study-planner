import { useEffect, useState } from 'react'

export function useOnline() {
  const [online, set] = useState(navigator.onLine)
  useEffect(() => {
    const on = () => set(true)
    const off = () => set(false)
    addEventListener('online', on)
    addEventListener('offline', off)
    return () => {
      removeEventListener('online', on)
      removeEventListener('offline', off)
    }
  }, [])
  return online
}
