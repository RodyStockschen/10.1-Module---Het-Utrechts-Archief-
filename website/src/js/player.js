import { createModal } from './modal.js'
import { prefersReducedMotion } from './genie.js'

export function initPlayer() {
  const root = document.querySelector('[data-player]')
  if (!root) return

  const video       = root.querySelector('[data-video]')
  const marker      = root.querySelector('[data-marker]')
  const pins        = root.querySelectorAll('[data-pin]')
  const points      = root.querySelectorAll('[data-point]')   // bolletjes met naam in de tijdlijn
  const track       = root.querySelector('[data-timeline]')
  const bar         = root.querySelector('[data-timeline-bar]')
  // De blokken van de balk, in de volgorde van de film (index.php sorteert ze)
  const blocks      = [...root.querySelectorAll('[data-block]')].map((el) => ({
    el,
    id:    +el.dataset.block,
    start: +el.dataset.start,
    end:   +el.dataset.end,
  }))
  // Stippen op de vergrote kaart. Die kaart staat buiten de speler in de
  // HTML, daarom document.querySelectorAll in plaats van root.
  const zoomPins    = document.querySelectorAll('.map-zoom__pin[data-location-id]')
  const hotspot     = root.querySelector('[data-hotspot]')
  const hotspotBtn  = root.querySelector('[data-hotspot-btn]')
  const hotspotLabel= root.querySelector('[data-hotspot-label]')
  const hotspotHint = root.querySelector('[data-hotspot-hint]')
  const routeEls    = document.querySelectorAll('[data-route-progress]')

  const duration    = parseFloat(root.dataset.videoDuration || '183')
  const locationsRaw= JSON.parse(root.dataset.locations || '[]')
  const lang        = root.dataset.lang || 'nl'
  const closeLabel  = root.dataset.closeLabel || 'Close'
  const archiveHead = root.dataset.archiveHeading || 'Archive'
  const yearLabel   = root.dataset.yearLabel || 'Year'
  const sourceLabel = root.dataset.sourceLabel || 'View source' // link naar de foto in het archief

  // Volgorde = chronologisch (start_sec). Fallback: database sort.
  const route = [...locationsRaw].sort((a, b) => a.start - b.start)

  const modal = createModal({ closeLabel, archiveHead, yearLabel, sourceLabel })

  let activeId = null
  let hotspotLocation = null

  // ---- Hint "Klik hier voor meer info" boven het rode label ---------------
  // Alleen na "Start" in het beginvenster (intro.js roept showHotspotHint aan).
  // Staat er op dat moment nog geen label (de film is nog niet begonnen), dan
  // wacht de hint tot het eerste label verschijnt. Hij verdwijnt na 6 seconden,
  // zodra de volgende plek in beeld komt of als je op het label klikt.
  const HOTSPOT_HINT_MS = 6000
  let hintWaiting = false
  let hintTimer = null

  function showHotspotHint() {
    if (!hotspotHint) return
    if (hotspot.hidden) {
      hintWaiting = true
      return
    }
    hintWaiting = false
    hotspotHint.hidden = false
    void hotspotHint.offsetWidth // begintoestand tekenen, zodat de fade-in start
    hotspotHint.classList.add('is-visible')
    hintTimer = setTimeout(hideHotspotHint, HOTSPOT_HINT_MS)
  }

  function hideHotspotHint() {
    hintWaiting = false
    clearTimeout(hintTimer)
    hotspotHint?.classList.remove('is-visible')
  }

  function findLocationAt(t) {
    return locationsRaw.find((l) => t >= l.start && t < l.end) || null
  }

  // Nieuwe plek in beeld: het label snel laten infaden (0,25 s), iets van
  // onderen omhoog. element.animate() = een CSS-animatie, maar vanuit
  // JavaScript, zodat hij bij elke nieuwe plek opnieuw start.
  function fadeInHotspot() {
    if (prefersReducedMotion()) return
    hotspot.animate(
      [
        { opacity: 0, transform: 'translateY(8px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 250, easing: 'ease-out' }
    )
  }

  function setActive(loc) {
    const id = loc ? loc.id : null
    if (id === activeId) return
    // Een nieuwe plek: de hint hoorde bij de vorige, dus weg ermee
    if (activeId !== null && hotspotHint?.classList.contains('is-visible')) hideHotspotHint()
    activeId = id

    // is-active = de plek van nu: donkerrood op beide kaarten en in de tijdlijn
    pins.forEach((p) => p.classList.toggle('is-active', +p.dataset.pin === id))
    zoomPins.forEach((p) => p.classList.toggle('is-active', +p.dataset.locationId === id))
    points.forEach((p) => p.classList.toggle('is-active', +p.dataset.point === id))
    blocks.forEach((b) => b.el.classList.toggle('is-active', b.id === id))

    // Rood label in de video: alleen de naam van de plek (of verbergen).
    // Dat de knop een venster opent, vertelt aria-haspopup="dialog" (index.php)
    // aan schermlezers.
    if (loc) {
      hotspotLocation = loc
      hotspotLabel.textContent = loc.name
      hotspot.hidden = false
      fadeInHotspot()
      if (hintWaiting) showHotspotHint()
    } else {
      hotspotLocation = null
      hotspot.hidden = true
    }
  }

  function routePosAt(t) {
    if (route.length === 0) return null
    if (t <= route[0].start) return { segIdx: 0, x: route[0].x, y: route[0].y }
    for (let i = 0; i < route.length - 1; i++) {
      const a = route[i], b = route[i + 1]
      if (t >= a.start && t < b.start) {
        const span = b.start - a.start
        const r = span > 0 ? (t - a.start) / span : 0
        return { segIdx: i, x: a.x + (b.x - a.x) * r, y: a.y + (b.y - a.y) * r }
      }
    }
    const last = route[route.length - 1]
    return { segIdx: route.length - 1, x: last.x, y: last.y }
  }

  // Plekken waar de boot al langs is geweest (of nu is): donkerrood op beide
  // kaarten, en dat blijft zo. Net als de rode lijn: alles tot waar de film
  // nu is. Spoel je terug, dan worden de plekken daarna weer gewoon rood.
  function markVisited(t) {
    pins.forEach((p) => p.classList.toggle('is-visited', +p.dataset.start <= t))
    zoomPins.forEach((p) => p.classList.toggle('is-visited', +p.dataset.start <= t))
  }

  function updateRoute(t) {
    markVisited(t)
    if (routeEls.length === 0) return
    const pos = routePosAt(t)
    if (!pos) return
    // Progress polyline: alle vertices tot nu + huidige gelerp'te positie
    const pts = route.slice(0, pos.segIdx + 1).map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`)
    pts.push(`${pos.x.toFixed(2)},${pos.y.toFixed(2)}`)
    const pointsAttr = pts.join(' ')
    routeEls.forEach((el) => el.setAttribute('points', pointsAttr))

    if (marker) {
      marker.style.left = pos.x + '%'
      marker.style.top  = pos.y + '%'
      marker.classList.add('is-visible')
    }
  }

  // ---- Tijdlijn: van tijd naar plek op de balk, en terug --------------------
  // Elke plek heeft een even groot blok op de balk, ook als hij maar 7
  // seconden duurt. De balk is dus geen liniaal: binnen een blok loopt de tijd
  // van het begin tot het eind van die plek.
  // "pos" = plek op de balk: 0 = helemaal aan het begin, 1 = helemaal aan het eind.

  function posAtTime(t) {
    const n = blocks.length
    if (n === 0) return Math.min(t / duration, 1)
    const i = blocks.findLastIndex((b) => t >= b.start) // laatste plek die al begonnen is
    if (i === -1) return 0                              // nog vóór de eerste plek
    const b = blocks[i]
    const length = b.end - b.start
    // Hoe ver in dit blok (0–1). Na het eind van de plek (een gat tussen twee
    // plekken) blijft het lijntje aan het eind van het blok staan.
    const inBlock = length > 0 ? Math.min((t - b.start) / length, 1) : 1
    return (i + inBlock) / n
  }

  function timeAtPos(pos) {
    const n = blocks.length
    if (n === 0) return pos * duration
    const i = Math.min(Math.floor(pos * n), n - 1) // welk blok
    const inBlock = pos * n - i                    // hoe ver in dat blok (0–1)
    const b = blocks[i]
    return b.start + inBlock * (b.end - b.start)
  }

  // Wit lijntje verplaatsen. We geven alleen het getal --pos door; player.css
  // rekent dat om naar links (balk liggend) of naar boven (balk rechtop).
  function setPlayhead(pos) {
    bar?.style.setProperty('--pos', pos.toFixed(4))
  }

  video.addEventListener('timeupdate', () => {
    const t = video.currentTime
    setPlayhead(posAtTime(t)) // wit lijntje: precies waar de film nu is
    setActive(findLocationAt(t))
    followActive()            // telefoon: tijdlijn-venster scrolt mee (zie onderaan)
    updateRoute(t)
  })

  // Initiële positie direct zetten (zodat de marker zichtbaar is voor play)
  video.addEventListener('loadedmetadata', () => updateRoute(video.currentTime || 0))
  updateRoute(0)

  // Let op: de video heeft loop (index.php), dus 'ended' komt nu niet: aan
  // het eind springt de film zelf terug naar 0:00 en speelt verder. De
  // tijd-update hierboven zet dan alles terug naar het begin. Dit blok blijft
  // staan voor als je loop ooit weghaalt.
  video.addEventListener('ended', () => {
    setActive(null)
    updateRoute(duration)
  })

  // Minikaart: welke stip bedoel je? Op de telefoon liggen sommige stippen zo
  // dicht bij elkaar dat hun klikvlakken (30 × 30 px) over elkaar vallen. Dan
  // krijgt de bovenste knop de klik, ook als je midden op de stip eronder
  // tikt. Daarom nemen we de stip die het dichtst bij je vinger of muis ligt.
  // Met het toetsenbord (Enter) is er geen plek op het scherm (e.detail = 0):
  // dan gewoon de knop zelf.
  function nearestPin(pin, e) {
    if (e.detail === 0) return pin
    let nearest = pin
    let nearestDist = Infinity
    pins.forEach((p) => {
      const r = p.getBoundingClientRect() // midden van de knop = midden van de stip
      const dist = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2))
      if (dist < nearestDist) {
        nearest = p
        nearestDist = dist
      }
    })
    return nearest
  }

  // Klik op een stip → de film springt naar het begin van die plek
  pins.forEach((pin) => {
    pin.addEventListener('click', (e) => {
      const target = nearestPin(pin, e)
      video.currentTime = parseFloat(target.dataset.start)
      video.play().catch(() => {})
    })
  })

  // Klik op een bolletje of naam in de tijdlijn → naar het begin van die plek
  points.forEach((point) => {
    point.addEventListener('click', () => {
      video.currentTime = parseFloat(point.dataset.start)
      video.play().catch(() => {})
      resumeFollow() // telefoon: na het springen die plek in het midden van het venster
    })
  })

  // Plek op de balk (0–1) onder de muis of vinger. Op de telefoon staat de
  // balk rechtop (hoger dan breed): dan telt de hoogte in plaats van de breedte.
  function posAtPointer(e) {
    const rect = bar.getBoundingClientRect()
    const upright = rect.height > rect.width
    const ratio = upright
      ? (e.clientY - rect.top) / rect.height
      : (e.clientX - rect.left) / rect.width
    return Math.min(Math.max(ratio, 0), 1)
  }

  // Klik op de balk zelf → naar precies dat moment
  track?.addEventListener('click', (e) => {
    if (!e.target.closest('[data-timeline-bar]')) return
    video.currentTime = timeAtPos(posAtPointer(e))
    video.play().catch(() => {})
  })

  // Slepen over de balk: de film en het witte lijntje lopen mee met je muis
  // of vinger; loslaten = verder afspelen vanaf daar. Je begint op de balk of
  // op een bolletje. Pas na een paar pixels beweging telt het als slepen;
  // anders blijft het een gewone klik (zie hierboven).
  const DRAG_START_PX = 4
  let drag = null             // { startX, startY, active } zolang de muis/vinger ingedrukt is
  let ignoreNextClick = false

  function endDrag() {
    if (drag?.active) {
      ignoreNextClick = true // de klik die de browser na het loslaten stuurt
      track.classList.remove('is-dragging')
      video.play().catch(() => {})
      resumeFollow() // telefoon: de plek waar je losliet in het midden zetten
      followActive()
    }
    drag = null
  }

  track?.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return // alleen linkermuisknop, vinger of pen
    if (!e.target.closest('[data-timeline-bar], .timeline__dot')) return
    drag = { startX: e.clientX, startY: e.clientY, active: false }
    ignoreNextClick = false
  })

  track?.addEventListener('pointermove', (e) => {
    if (!drag) return
    if (e.buttons === 0) return endDrag() // buiten de balk losgelaten
    if (!drag.active) {
      // Math.hypot = afstand in een rechte lijn (opzij én omhoog/omlaag tellen mee)
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < DRAG_START_PX) return
      drag.active = true
      track.setPointerCapture(e.pointerId) // blijven volgen, ook buiten de balk
      track.classList.add('is-dragging')
      video.pause()
    }
    const pos = posAtPointer(e)
    setPlayhead(pos) // lijntje meteen mee
    video.currentTime = timeAtPos(pos)
  })

  track?.addEventListener('pointerup', endDrag)
  track?.addEventListener('pointercancel', endDrag)

  // Na het slepen stuurt de browser nog een klik. Die vangen we hier af:
  // capture (true) = deze luisteraar komt vóór die van de locatieknoppen,
  // anders zou je na het slepen naar het begin van een locatie springen.
  track?.addEventListener('click', (e) => {
    if (!ignoreNextClick) return
    ignoreNextClick = false
    e.stopPropagation()
  }, true)

  // ---- Telefoon: een klein venster op de tijdlijn dat meescrolt -------------
  // Op de telefoon laat player.css maar 3 rijen van de tijdlijn zien. Hier
  // scrollen we dat venster zo, dat de plek waar de film nu is in het midden
  // staat. Bij de eerste en de laatste plek kan dat niet (verder dan het
  // begin of eind scrollt het venster niet): die staan bovenaan of onderaan.
  // Scrol je zelf door de tijdlijn (vegen of muiswiel), dan wachten we
  // 4 seconden; daarna schuift hij terug naar de plek van nu.
  const timelineWindow = root.querySelector('[data-timeline-window]')
  const FOLLOW_PAUSE_MS = 4000
  let pauseFollowUntil = 0  // tot wanneer niet meescrollen (tijd in ms)
  let centeredId = null     // welke plek staat nu in het midden?

  function followActive(smooth = true) {
    if (!timelineWindow) return
    // Past de hele tijdlijn al (computer, tablet)? Dan valt er niets te scrollen.
    if (timelineWindow.scrollHeight <= timelineWindow.clientHeight) {
      centeredId = null
      return
    }
    if (activeId === null || activeId === centeredId) return // niets nieuws
    if (Date.now() < pauseFollowUntil) return                // je scrolt zelf
    if (track.classList.contains('is-dragging')) return      // je sleept over de balk
    if (timelineWindow.querySelector(':focus-visible')) return // je gebruikt de Tab-toets

    const point = [...points].find((p) => +p.dataset.point === activeId)
    if (!point) return
    // Hoe ver moet het venster scrollen, zodat het midden van die rij in het
    // midden van het venster komt?
    const win = timelineWindow.getBoundingClientRect()
    const row = point.getBoundingClientRect()
    const shift = (row.top + row.height / 2) - (win.top + win.height / 2)
    // scrollTo op het venster zelf: alleen de tijdlijn scrolt, niet de pagina
    timelineWindow.scrollTo({
      top: timelineWindow.scrollTop + shift,
      behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto',
    })
    centeredId = activeId
  }

  // Na een klik op een plek of na het slepen: niet wachten, gewoon weer
  // meescrollen. (De volgende tijd-update van de video doet het scrollen.)
  function resumeFollow() {
    pauseFollowUntil = 0
    centeredId = null
  }

  // Zelf scrollen in de tijdlijn → even niet meescrollen. touchmove (en niet
  // touchstart): een gewone tik op een plek telt dus niet als scrollen.
  ;['wheel', 'touchmove'].forEach((type) => {
    timelineWindow?.addEventListener(type, () => {
      pauseFollowUntil = Date.now() + FOLLOW_PAUSE_MS
      centeredId = null // na de pauze weer terug naar de plek van nu
    }, { passive: true })
  })

  // Scherm gedraaid of breder/smaller gemaakt: direct (zonder animatie) goed zetten
  window.addEventListener('resize', () => {
    centeredId = null
    followActive(false)
  })

  // Klik op het rode label: film pauzeren en de pop-up met een genie-effect
  // uit het label laten komen. Bij sluiten gaat hij er weer in en speelt de
  // film verder. Stond de film al op pauze, dan blijft hij op pauze.
  hotspotBtn?.addEventListener('click', async () => {
    if (!hotspotLocation) return
    hideHotspotHint() // de bezoeker heeft het label gevonden
    const wasPlaying = !video.paused
    video.pause()
    await modal.openForLocation(hotspotLocation, lang, {
      origin: hotspotBtn,
      onClosed: () => { if (wasPlaying) video.play().catch(() => {}) },
    })
  })

  // Knop linksboven in de video: de info (rode labels) verbergen of weer
  // tonen, voor wie de film zonder labels wil kijken. We zetten alleen een class op
  // de omlijsting; player.css verbergt dan de stip en wisselt het icoon.
  const videoWrap    = root.querySelector('.player__video-wrap')
  const waypointsBtn = root.querySelector('[data-waypoints-toggle]')
  waypointsBtn?.addEventListener('click', () => {
    const hide = !videoWrap.classList.contains('waypoints-hidden')
    videoWrap.classList.toggle('waypoints-hidden', hide)
    // Tooltip en voorleestekst zeggen wat een klik nu gaat doen
    const label = hide ? waypointsBtn.dataset.labelShow : waypointsBtn.dataset.labelHide
    waypointsBtn.setAttribute('aria-label', label)
    waypointsBtn.title = label
  })

  // Vergrote kaart ("Vergroot kaart"): klik op een locatie → dezelfde pop-up
  // als bij het label in de video, met het genie-effect uit die stip.
  // De kaart blijft open: sluit je de pop-up, dan ben je weer op de kaart.
  zoomPins.forEach((pin) => {
    pin.addEventListener('click', async () => {
      const loc = locationsRaw.find((l) => l.id === +pin.dataset.locationId)
      if (!loc) return
      video.pause()
      await modal.openForLocation(loc, lang, { origin: pin })
    })
  })

  // Minikaart naast de video: dubbelklik op een stip → ook de pop-up, met het
  // genie-effect uit die stip.
  pins.forEach((pin) => {
    pin.addEventListener('dblclick', async (e) => {
      e.preventDefault()
      const target = nearestPin(pin, e) // zie hierboven: de stip die je echt bedoelt
      const loc = locationsRaw.find((l) => l.id === +target.dataset.pin)
      if (loc) {
        video.pause()
        await modal.openForLocation(loc, lang, { origin: target })
      }
    })
  })

  // Voor het beginvenster (intro.js): de film starten en de hint tonen
  return { video, showHotspotHint }
}
