import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { game } from './game/engine'
import { bgm } from './game/bgm'
import { audio, audioConfig, setAudioConfig, sfx } from './game/audio'

// debug handle used by the automated checks (and handy on a phone's console)
;(window as unknown as { __catStudio?: unknown }).__catStudio = game
;(window as unknown as { __catStudioAudio?: unknown }).__catStudioAudio = { bgm, audio, sfx, audioConfig, setAudioConfig }

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
