// Volledig scherm voor de video, MÉT het rode label en de pop-up erbij.
// Ook: één klik op de film = pauze/afspelen, dubbelklik = volledig scherm.
//
// Waarom een eigen knop? De volledig-scherm-knop van de browser maakt alléén
// het <video>-element groot. Alles wat eroverheen ligt (onze stip) en de
// pop-up vallen dan weg. Daarom maken we de hele omlijsting
// (.player__video-wrap) groot. In Chrome/Edge is de browserknop verborgen met
// controlsList="nofullscreen" (index.php). Firefox/Safari tonen hem nog wel;
// die maakt dan alleen de video groot, zonder stip.
export function initVideoFullscreen() {
  const wrap = document.querySelector('.player__video-wrap')
  const btn = wrap?.querySelector('[data-fullscreen-toggle]')
  if (!wrap || !btn) return

  // Sommige apparaten (zoals de iPhone) kunnen alleen de video zelf groot maken.
  // Dan tonen we onze knop niet; de normale videoknop werkt daar nog wel.
  if (!document.fullscreenEnabled && !document.webkitFullscreenEnabled) {
    btn.hidden = true
    return
  }

  // De pop-up staat normaal ergens anders op de pagina. We onthouden waar,
  // zodat we hem na volledig scherm weer terug kunnen zetten.
  const modal = document.querySelector('[data-modal]')
  const modalHome = modal ? { parent: modal.parentNode, next: modal.nextSibling } : null

  // "webkit"-varianten zijn voor oudere Safari-versies
  const fullscreenElement = () => document.fullscreenElement || document.webkitFullscreenElement
  const enter = () => (wrap.requestFullscreen ? wrap.requestFullscreen() : wrap.webkitRequestFullscreen())
  const exit = () => (document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen())

  function toggle() {
    const result = fullscreenElement() === wrap ? exit() : enter()
    result?.catch?.(() => {}) // geweigerd door de browser? Dan gebeurt er gewoon niets.
  }

  btn.addEventListener('click', toggle)

  // Dubbelklik op de film zelf = volledig scherm aan/uit (zoals bij YouTube).
  // Alleen op het <video>-element: een dubbelklik op een knop of het rode
  // label telt niet. preventDefault: anders maakt de browser zelf alleen de
  // video groot, zonder label en pop-up.
  const video = wrap.querySelector('video')
  video?.addEventListener('dblclick', (e) => {
    e.preventDefault()
    clearTimeout(clickTimer) // de eerste klik van de dubbelklik telt niet als pauze
    toggle()
  })

  // Eén klik op de film = pauze/afspelen (ook zoals bij YouTube).
  // - We wachten even (CLICK_DELAY_MS): komt er nog een klik, dan is het een
  //   dubbelklik (volledig scherm) en pauzeren we niet.
  // - Alleen met de muis. Op een telefoon of tablet laat een tik de
  //   videoknoppen zien; daar zou pauzeren juist storen.
  // - Niet op de knoppenbalk onderin de video (afspelen, tijdbalk, volume):
  //   die doet zelf al wat je aanklikt.
  // - Sommige browsers (Firefox) pauzeren zelf al bij een klik. Is de film na
  //   het wachten al veranderd, dan doen we niets, anders zou hij terugspringen.
  const CLICK_DELAY_MS = 250
  const CONTROLS_HEIGHT_PX = 56 // ongeveer de hoogte van de knoppenbalk van de browser
  let clickTimer = null
  let pausedAtPress = null

  video?.addEventListener('pointerdown', (e) => {
    pausedAtPress = e.pointerType === 'mouse' ? video.paused : null
  })

  video?.addEventListener('click', (e) => {
    if (pausedAtPress === null) return                                // geen muis
    if (e.offsetY > video.clientHeight - CONTROLS_HEIGHT_PX) return   // knoppenbalk
    if (e.detail > 1) return                                          // tweede klik van een dubbelklik

    const pausedBefore = pausedAtPress
    clearTimeout(clickTimer)
    clickTimer = setTimeout(() => {
      if (video.paused !== pausedBefore) return // de browser deed het al
      if (video.paused) video.play().catch(() => {})
      else video.pause()
    }, CLICK_DELAY_MS)
  })

  // Wordt ook aangeroepen als je met Esc uit volledig scherm gaat.
  function onFullscreenChange() {
    const isFull = fullscreenElement() === wrap
    wrap.classList.toggle('is-fullscreen', isFull)

    const label = isFull ? btn.dataset.labelExit : btn.dataset.labelEnter
    btn.setAttribute('aria-label', label)
    btn.title = label

    // In volledig scherm is alleen de omlijsting zichtbaar. De pop-up moet er
    // daarom tijdelijk ín staan, anders zie je hem niet als je op de stip klikt.
    if (!modal) return
    if (isFull) {
      wrap.appendChild(modal)
    } else if (modal.parentNode === wrap) {
      modalHome.parent.insertBefore(modal, modalHome.next)
    }
  }

  document.addEventListener('fullscreenchange', onFullscreenChange)
  document.addEventListener('webkitfullscreenchange', onFullscreenChange)
}
