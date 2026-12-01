import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { game } from './game/engine'
import { bgm } from './game/bgm'
import { audio, audioConfig, setAudioConfig, sfx } from './game/audio'
import { COMMON_LINES, FEVER_LINES, SPECIES_LINES, dialogueStats, spotLine } from './game/dialogues'
import { bubbleLayout, drawBubble } from './game/scene'
import { MAX_PHOTOS, POLAROID_H, POLAROID_W, gallery, paintPolaroid, renderPolaroid, setAccessoryPainter } from './game/gallery'
import { drawCatAccessory, type AccessoryId } from './game/costumes'

// 사진 속 소품을 게임 화면과 똑같이 — 코스튬 팩의 그리기를 그대로 쓴다
setAccessoryPainter((ctx, id, headY, { t, headR }) =>
  drawCatAccessory(ctx, { id: id as AccessoryId, headY, headR, t }),
)

// debug handle used by the automated checks (and handy on a phone's console)
;(window as unknown as { __catStudio?: unknown }).__catStudio = game
;(window as unknown as { __catStudioAudio?: unknown }).__catStudioAudio = { bgm, audio, sfx, audioConfig, setAudioConfig }
// 말풍선 상자 계산·그리기 — 검사가 오프스크린에 같은 함수로 그려 넘침을 잰다
;(window as unknown as { __catStudioBubble?: unknown }).__catStudioBubble = { bubbleLayout, drawBubble }
;(window as unknown as { __catStudioGallery?: unknown }).__catStudioGallery = gallery
;(window as unknown as { __catStudioGalleryArt?: unknown }).__catStudioGalleryArt = { renderPolaroid, paintPolaroid, POLAROID_W, POLAROID_H, MAX_PHOTOS }
;(window as unknown as { __catStudioDialogues?: unknown }).__catStudioDialogues = {
  dialogueStats,
  spotLine,
  SPECIES_LINES,
  COMMON_LINES,
  FEVER_LINES,
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
