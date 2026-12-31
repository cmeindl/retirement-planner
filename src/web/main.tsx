import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { createAuth, type Config } from './auth.ts'
import './styles.css'

const root = createRoot(document.getElementById('root')!)
fetch('/config.json')
  .then((r) => r.json() as Promise<Config>)
  .then((config) =>
    root.render(
      <StrictMode>
        <App auth={createAuth(config)} config={config} />
      </StrictMode>,
    ),
  )
  .catch(() => root.render(<p>Could not load the app settings.</p>))
