import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { game } from './game/engine'

// debug handle used by the automated checks (and handy on a phone's console)
;(window as unknown as { __catStudio?: unknown }).__catStudio = game

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
