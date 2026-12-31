// First, so the styles of a component can override the shared ones.
import './index.css'
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import './i18n/index'
import { reloadForNewVersion } from './components/ui/ErrorBoundary'

// A lazy page/widget file is gone because a new version was deployed while this tab was open:
// reload once to get the new files (guarded so a real outage can't loop).
window.addEventListener('vite:preloadError', event => {
  if (reloadForNewVersion()) event.preventDefault()
})

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
