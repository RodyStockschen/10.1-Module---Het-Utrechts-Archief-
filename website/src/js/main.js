import '../css/main.css'
import { initDropdowns } from './dropdowns.js'
import { initSearchToggle } from './search-toggle.js'
import { initMobileMenu } from './mobile-menu.js'
import { initHeaderScroll } from './header-scroll.js'
import { initHelp } from './help.js'
import { initPlayer } from './player.js'
import { initVideoFullscreen } from './video-fullscreen.js'
import { initMinimapView } from './minimap-view.js'
import { initMapZoom } from './map-zoom.js'
import { initIntro } from './intro.js'

document.addEventListener('DOMContentLoaded', () => {
  initDropdowns()
  initSearchToggle()   // vóór het menu: de zoekknop opent eerst de zoekbalk, daarna sluit het menu
  initMobileMenu()
  initHeaderScroll()
  const help = initHelp()
  const player = initPlayer()
  initVideoFullscreen()
  initMinimapView()
  initMapZoom()
  initIntro({ help, player }) // als laatste: het beginvenster gebruikt de uitleg en de speler
})
