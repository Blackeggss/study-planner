import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { App } from './ui/App'
import './styles.css'
import { seedIfEmpty } from './db/seed'
import { expandUpcoming } from './db/expandUpcoming'

import { runRollover } from './db/runRollover'
import { dateKey } from './model/time'

void seedIfEmpty()
  .then(() => expandUpcoming())
  .then(() => runRollover())

// 0時をまたいだら（開きっぱなしでも）展開と繰り越しをやり直す
let lastDay = dateKey(new Date())
setInterval(() => {
  const today = dateKey(new Date())
  if (today === lastDay) return
  lastDay = today
  void expandUpcoming().then(() => runRollover())
}, 30_000)

registerSW({ immediate: true })
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
