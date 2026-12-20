import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { App } from './ui/App'
import './styles.css'
import { seedIfEmpty } from './db/seed'
import { expandUpcoming } from './db/expandUpcoming'

void seedIfEmpty().then(() => expandUpcoming())

registerSW({ immediate: true })
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
