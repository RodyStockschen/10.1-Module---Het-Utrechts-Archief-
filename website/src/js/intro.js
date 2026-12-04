// Beginvenster bij elk bezoek (HTML: includes/intro.php, opmaak: intro.css).
//
// Twee keuzes:
// - "Uitleg": het venster "Zo werkt het" opent (help.js). De bezoeker heeft de
//   uitleg dan gehad, dus de hint bij de ?-knop en de hint bij het rode label
//   komen niet meer.
// - "Start": de film begint. Daarna verschijnen de hint bij de ?-knop en een
//   korte hint "Klik hier voor meer info" bij het eerste rode label.
// Esc sluit het venster ook, net als Start maar zonder de film te starten.
//
// Het venster komt met een genie-effect uit de ?-knop linksonder en wordt er
// bij het sluiten weer in gezogen (genie.js, net als het uitlegvenster).
//
// Zolang het venster open is, krijgt <body> de class intro-open: alles tussen
// header en footer wordt dan wazig (intro.css). Met inert kun je daar niet op
// klikken of naartoe tabben, maar scrollen kan wel, zodat je de footer ziet.
//
// Gebruik: initIntro({ help, player }) met wat initHelp() en initPlayer() teruggeven.

import { genie, prefersReducedMotion } from './genie.js'

const OPEN_DELAY_MS = 300 // even wachten tot de pagina staat, anders klopt de plek van de ?-knop nog niet

export function initIntro({ help, player } = {}) {
  const intro = document.querySelector('[data-intro]')
  if (!intro) return

  const panel = intro.querySelector('[data-intro-panel]')
  const fab = document.querySelector('[data-help-toggle]') // de ?-knop
  const main = intro.closest('main')
  // Alles in <main> behalve het venster zelf: dat wordt wazig en onbruikbaar
  const background = main ? [...main.children].filter((el) => el !== intro) : []
  let isOpen = false
  let busy = false // geen tweede klik tijdens een animatie

  // Genie alleen als er een ?-knop is en de bezoeker beweging niet heeft uitgezet
  const useGenie = () => fab && !prefersReducedMotion()

  async function open() {
    busy = true
    isOpen = true
    document.body.classList.add('intro-open')
    background.forEach((el) => { el.inert = true })

    if (useGenie()) panel.style.visibility = 'hidden' // anders flitst het venster één beeld
    intro.hidden = false
    if (useGenie()) await genie(panel, fab, 'out')
    else intro.classList.add('is-entering') // rustige fade (intro.css)

    // Focus op het venster zelf (niet op een knop, dan staat er geen kader omheen).
    // Met Tab kom je daarna bij de knoppen.
    panel.focus({ preventScroll: true })
    document.addEventListener('keydown', onKeydown)
    busy = false
  }

  async function close() {
    if (!isOpen || busy) return false
    busy = true
    document.removeEventListener('keydown', onKeydown)

    // De achtergrond wordt alvast weer scherp terwijl het venster de knop in gaat
    document.body.classList.remove('intro-open')
    background.forEach((el) => { el.inert = false })

    if (useGenie()) {
      await genie(panel, fab, 'in')
      // De ?-knop "vangt" het venster met een klein veertje (help.css)
      fab.classList.remove('is-receiving')
      void fab.offsetWidth
      fab.classList.add('is-receiving')
    }
    intro.hidden = true
    intro.classList.remove('is-entering')
    isOpen = false
    busy = false
    return true
  }

  function showHints() {
    help?.showHint()
    player?.showHotspotHint()
  }

  async function onKeydown(e) {
    if (e.key !== 'Escape') return
    e.preventDefault()
    if (await close()) showHints()
  }

  intro.querySelector('[data-intro-explain]')?.addEventListener('click', async () => {
    if (await close()) help?.open()
  })

  intro.querySelector('[data-intro-start]')?.addEventListener('click', () => {
    if (busy) return
    // Meteen afspelen (nog tijdens de klik): een browser staat afspelen alleen
    // toe direct na een klik. Weigert hij toch, dan drukt de bezoeker zelf op ▶.
    player?.video?.play().catch(() => {})
    close().then((gesloten) => { if (gesloten) showHints() })
  })

  setTimeout(open, OPEN_DELAY_MS)
}
