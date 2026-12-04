/**
 * "Vergroot kaart": de hele plattegrond + alle pins in een groot venster.
 * - Opent op hetzelfde ingezoomde stuk als de minikaart op de hoofdpagina.
 * - Zoomen met de zoombalk, met scrollen, of met de toetsen + / − / 0.
 *   Slepen schuift de kaart (horizontaal vegen op een trackpad ook);
 *   ↺ gaat terug naar het startbeeld.
 * - Rand om de kaart: je kunt hem nooit uit beeld slepen (clampPan).
 * De pins zitten in de stage en worden visueel genormaliseerd via
 * --map-zoom-scale (inverse scale), zodat ze niet mee-groeien met de zoom.
 */
import { lockScroll, unlockScroll } from './scroll-lock.js'

export function initMapZoom() {
  const modal   = document.querySelector('[data-map-zoom-modal]')
  const openBtn = document.querySelector('[data-map-zoom]')
  if (!modal || !openBtn) return

  const viewport = modal.querySelector('[data-map-zoom-viewport]')
  const stage    = modal.querySelector('[data-map-zoom-stage]')
  const image    = modal.querySelector('[data-map-zoom-image]')
  const slider   = modal.querySelector('[data-map-zoom-slider]')
  const btnReset = modal.querySelector('[data-map-zoom-reset]')
  const closers  = modal.querySelectorAll('[data-map-zoom-close]')
  const mini     = document.querySelector('[data-minimap]') // minikaart op de hoofdpagina

  let scale = 1, tx = 0, ty = 0, baseFit = 1
  const MIN = 1 // 1 = de hele kaart past precies in het venster

  // Hoe ver je mag inzoomen: tot één pixel van de kaart-scan (4949 × 6882
  // pixels) 2 pixels op je scherm is. Verder inzoomen heeft geen zin, dan
  // wordt het alleen nog wazig. Op een computer is dat ± 16× de hele kaart,
  // op een telefoon ± 25× (was overal 6×). Het hangt af van de grootte van
  // het venster, dus reset() rekent maxZoom uit; nooit minder dan de oude 6×.
  const MAX_PIXEL_SCALE = 2
  let maxZoom = 6

  // Het startbeeld zoomt niet verder in dan vroeger (6×), zodat de kaart
  // net zo opent als je gewend bent. Daarna kun je zelf verder.
  const START_MAX = 6

  // ── Zoombalk ───────────────────────────────────────────────────────────
  // De balk loopt van 0 (hele kaart) tot 100 (maxZoom: zo ver als het kan).
  // Hij werkt "logaritmisch": elk stukje balk zoomt met hetzelfde percentage.
  // Daardoor voelt het schuiven overal even snel aan (van 1× naar 2× is net
  // zo'n stuk als van 3× naar 6×).
  const logRange = () => Math.log(maxZoom / MIN)
  const sliderToZoom = (v) => MIN * Math.exp((v / 100) * logRange())
  const zoomToSlider = (z) => (Math.log(z / MIN) / logRange()) * 100

  // Balk bijwerken naar de huidige zoom (ook na scrollen, toetsen of ↺)
  function updateSlider() {
    if (!slider) return
    const zoom = scale / baseFit
    const v = zoomToSlider(zoom)
    slider.value = String(Math.round(v))
    slider.style.setProperty('--fill', String(v / 100)) // gekleurd stuk links van het bolletje
    slider.setAttribute('aria-valuetext', `${zoom.toLocaleString(document.documentElement.lang, { maximumFractionDigits: 1 })}×`)
  }

  // Balk verschoven → zoomen rond het midden van het venster
  slider?.addEventListener('input', () => {
    zoomBy((baseFit * sliderToZoom(Number(slider.value))) / scale)
  })

  // Rand om de kaart: de kaart mag niet verder schuiven dan zijn eigen rand.
  // Het midden van de kaart staat op (midden venster + tx, ty). Is de kaart
  // breder dan het venster, dan mag hij hooguit zoveel opzij als hij uitsteekt
  // (half links, half rechts); is hij smaller, dan blijft hij in het midden.
  function clampPan() {
    const maxX = Math.max(0, (stage.offsetWidth * scale - viewport.clientWidth) / 2)
    const maxY = Math.max(0, (stage.offsetHeight * scale - viewport.clientHeight) / 2)
    tx = Math.min(maxX, Math.max(-maxX, tx))
    ty = Math.min(maxY, Math.max(-maxY, ty))
  }

  function apply() {
    clampPan()
    stage.style.transform =
      `translate(calc(-50% + ${tx}px), calc(-50% + ${ty}px)) scale(${scale})`
    modal.style.setProperty('--map-zoom-scale', String(scale))
    updateLabels()
    updateSlider()
  }

  // ── Namen bij de punten ────────────────────────────────────────────────
  // Elke naam krijgt een plek naast zijn eigen stip waar hij niets raakt:
  // liefst rechts, anders links, rechts of links een stukje omhoog/omlaag,
  // eronder of erboven. De stippen langs de gracht liggen onder elkaar, dus
  // ernaast is meestal ruimte: vanaf het startbeeld (6×) zie je alle namen,
  // en vanaf ± 12× staan ze netjes allemaal rechts.
  // Zoom je ver uit, dan passen ze niet allemaal meer. Dan verbergen we álle
  // namen, zodat de kaart rustig blijft. Ze verschijnen weer zodra je zo ver
  // inzoomt dat ze allemaal passen. (Met de muis op een stip, of er met de
  // Tab-toets naartoe, zie je de naam van die ene stip toch.)
  // Werkt vanzelf ook als er via het CMS punten bijkomen.
  const pins = [...stage.querySelectorAll('.map-zoom__pin')]
  const SIDES = ['right', 'left', 'right-up', 'right-down', 'left-up', 'left-down', 'below', 'above'] // volgorde van voorkeur
  const GAP = 6          // ruimte tussen stip en naam in px (zelfde als in player.css)
  const LABEL_MARGIN = 2 // minimaal zoveel px lucht rond elke naam
  let labelsPlacedAt = null

  function updateLabels() {
    if (scale === labelsPlacedAt) return // alleen opnieuw rekenen als de zoom verandert
    labelsPlacedAt = scale
    placeLabels()
  }

  // Twee rechthoeken raken elkaar als ze zowel horizontaal als verticaal overlappen
  const hit = (a, b) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2

  // Rechthoek van de naam (plus wat lucht) als hij aan die kant van de stip staat.
  // x, y = midden van de stip; r = straal van de stip; w, h = maat van de naam.
  // x1, y1 = linkerbovenhoek van de naam.
  function labelBox({ x, y, r, w, h }, side) {
    let x1, y1
    // Horizontaal: rechts of links naast de stip, of in het midden (onder/boven)
    if (side.startsWith('right')) x1 = x + r + GAP
    else if (side.startsWith('left')) x1 = x - r - GAP - w
    else x1 = x - w / 2
    // Verticaal
    if (side === 'below') y1 = y + r + GAP
    else if (side === 'above') y1 = y - r - GAP - h
    else if (side.endsWith('-up')) y1 = y - h // stukje omhoog: onderkant op de hoogte van de stip
    else if (side.endsWith('-down')) y1 = y   // stukje omlaag: bovenkant op de hoogte van de stip
    else y1 = y - h / 2                       // precies naast de stip
    const m = LABEL_MARGIN
    return { x1: x1 - m, y1: y1 - m, x2: x1 + w + m, y2: y1 + h + m }
  }

  function placeLabels() {
    // We rekenen de posities uit in plaats van ze op het scherm te meten:
    // de kaart animeert bij het zoomen, de rekensom geeft meteen de eindstand.
    // Alles in schermpixels (stippen en namen worden niet groter met de zoom).
    const mapW = stage.offsetWidth * scale  // getekende breedte van de kaart (px)
    const mapH = stage.offsetHeight * scale

    const items = pins.map((pin) => {
      const label = pin.querySelector('.map-zoom__pin-label')
      const x = (parseFloat(pin.style.left) / 100) * mapW // midden van de stip
      const y = (parseFloat(pin.style.top) / 100) * mapH
      const r = pin.offsetWidth / 2                       // de knop is precies de stip
      return { pin, x, y, r, w: label.offsetWidth, h: label.offsetHeight,
               dot: { x1: x - r, y1: y - r, x2: x + r, y2: y + r } }
    })

    // Per stip: de kanten waar zijn naam geen ándere stip raakt
    items.forEach((item) => {
      item.options = SIDES.filter((side) =>
        !items.some((other) => other !== item && hit(labelBox(item, side), other.dot)))
    })

    // Passen álle namen? Dan staan ze er allemaal; anders (ver uitgezoomd)
    // geen enkele.
    const sides = placeAll(items)
    items.forEach((item, k) => {
      item.pin.dataset.label = sides ? sides[k] : 'hidden' // player.css zet de naam op die plek
    })
  }

  // Zoekt voor élke naam een plek zonder dat namen elkaar raken. De stip met
  // de minste keus mag eerst. Loopt een naam vast, dan stapt de zoektocht
  // terug en kiest bij de vorige naam een andere plek ("backtracking").
  // Geeft de kant per stip terug, of null als het niet lukt.
  function placeAll(items) {
    if (items.some((item) => item.options.length === 0)) return null // die naam past nergens
    const order = [...items].sort((a, b) => a.options.length - b.options.length)
    const chosen = new Map() // stip → gekozen kant
    const taken = []         // rechthoeken van namen die al een plek hebben
    let tries = 0

    function placeFrom(k) {
      if (k === order.length) return true // allemaal geplaatst
      const item = order[k]
      for (const side of item.options) {
        if (++tries > 5000) return false  // veiligheidsgrens: niet eindeloos zoeken
        const box = labelBox(item, side)
        if (taken.some((t) => hit(box, t))) continue
        taken.push(box)
        chosen.set(item, side)
        if (placeFrom(k + 1)) return true
        taken.pop()                       // terugstappen: deze kant werkte niet
        chosen.delete(item)
      }
      return false
    }

    return placeFrom(0) ? items.map((item) => chosen.get(item)) : null
  }

  // Startbeeld (bij openen en bij ↺): hetzelfde ingezoomde stuk als de
  // minikaart op de hoofdpagina. Dat hele stuk past in het grote venster, met
  // hetzelfde punt in het midden; door het bredere venster zie je links en
  // rechts nog wat extra. Geen minikaart in beeld? Dan de hele kaart.
  function reset() {
    const vw = viewport.clientWidth
    const vh = viewport.clientHeight
    const iw = image.naturalWidth  || 1
    const ih = image.naturalHeight || 1
    stage.style.width  = iw + 'px'
    stage.style.height = ih + 'px'
    baseFit = Math.min(vw / iw, vh / ih) // zo past de hele kaart in het venster
    maxZoom = Math.max(6, MAX_PIXEL_SCALE / baseFit) // zie bovenaan
    scale = baseFit
    tx = 0; ty = 0

    // minimap-view.js zet de zoom van de minikaart in --minimap-zoom
    const miniScale = parseFloat(mini?.style.getPropertyValue('--minimap-zoom'))
    if (mini && miniScale && mini.clientWidth && mini.clientHeight) {
      const areaW = mini.clientWidth / miniScale   // het stuk dat je in de minikaart
      const areaH = mini.clientHeight / miniScale  // ziet, in pixels van de kaart
      const fitArea = Math.min(vw / areaW, vh / areaH)
      scale = Math.max(baseFit * MIN, Math.min(baseFit * START_MAX, fitArea))
      // Focuspunt van de minikaart (in %) naar het midden van het venster
      tx = (0.5 - parseFloat(mini.dataset.focusX) / 100) * iw * scale
      ty = (0.5 - parseFloat(mini.dataset.focusY) / 100) * ih * scale
    }

    labelsPlacedAt = null // venster kan van grootte veranderd zijn: opnieuw rekenen
    apply()
  }

  // Zoomen rond een punt op het scherm (cx, cy): de muis bij scrollen, of het
  // midden van het venster (zoombalk, toetsen). Het stukje kaart onder dat
  // punt blijft op zijn plek staan.
  // Rekensom: ox/oy = afstand van het zoompunt tot het midden van het venster.
  // De afstand tussen dat punt en het midden van de kaart (tx - ox) wordt net
  // zoveel keer groter als de kaart zelf (k).
  function zoomBy(factor, cx = null, cy = null) {
    const prev = scale
    scale = Math.max(baseFit * MIN, Math.min(baseFit * maxZoom, scale * factor))
    const k = scale / prev
    let ox = 0, oy = 0
    if (cx !== null && cy !== null) {
      const rect = viewport.getBoundingClientRect()
      ox = cx - rect.left - rect.width / 2
      oy = cy - rect.top - rect.height / 2
    }
    tx = ox + (tx - ox) * k
    ty = oy + (ty - oy) * k
    apply()
  }

  function open() {
    modal.hidden = false
    modal.setAttribute('aria-hidden', 'false')
    lockScroll('map-zoom') // pagina erachter vast, zonder verspringen
    if (image.complete && image.naturalWidth) reset()
    else image.addEventListener('load', reset, { once: true })
  }

  function close() {
    modal.hidden = true
    modal.setAttribute('aria-hidden', 'true')
    unlockScroll('map-zoom')
  }

  // Staat de pop-up van een locatie boven de kaart (klik op een stip, zie
  // player.js)? Dan zijn de toetsen voor de pop-up: Escape sluit alleen die.
  const popupOpen = () => document.querySelector('[data-modal]')?.hidden === false

  openBtn.addEventListener('click', open)

  // Klik op de minikaart zelf opent ook de vergrote kaart. Behalve een klik
  // op een stip: die laat de film naar die plek springen (player.js).
  // closest('[data-pin]') = zat de klik op een stip (of op iets ín een stip)?
  mini?.addEventListener('click', (e) => {
    if (e.target.closest('[data-pin]')) return
    open()
  })

  closers.forEach((el) => el.addEventListener('click', close))
  document.addEventListener('keydown', (e) => {
    if (modal.hidden || popupOpen()) return
    if (e.key === 'Escape') close()
    if (e.key === '+' || e.key === '=') zoomBy(1.2)
    if (e.key === '-' || e.key === '_') zoomBy(1 / 1.2)
    if (e.key === '0') reset()
  })

  btnReset.addEventListener('click', reset)

  // Toggle pins + labels in de vergrote view.
  const togglePins = modal.querySelector('[data-map-zoom-toggle-pins]')
  const textOn     = togglePins?.querySelector('[data-toggle-text-on]')
  const textOff    = togglePins?.querySelector('[data-toggle-text-off]')
  togglePins?.addEventListener('click', () => {
    const hidden = stage.classList.toggle('pins-hidden')
    togglePins.setAttribute('aria-pressed', hidden ? 'false' : 'true')
    if (textOn)  textOn.hidden  = hidden
    if (textOff) textOff.hidden = !hidden
  })

  viewport.addEventListener('wheel', (e) => {
    e.preventDefault()
    // Trackpad: vooral opzij vegen = kaart opzij schuiven (binnen de rand),
    // niet uitzoomen.
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      tx -= e.deltaX
      apply()
      return
    }
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12
    zoomBy(factor, e.clientX, e.clientY)
  }, { passive: false })

  // drag pan — ignore if the pointerdown started on a pin button
  let dragging = false, lastX = 0, lastY = 0, startX = 0, startY = 0, moved = false
  viewport.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.map-zoom__pin')) return
    dragging = true; moved = false
    lastX = startX = e.clientX
    lastY = startY = e.clientY
    viewport.setPointerCapture(e.pointerId)
    viewport.classList.add('is-panning')
  })
  viewport.addEventListener('pointermove', (e) => {
    if (!dragging) return
    if (Math.abs(e.clientX - startX) > 3 || Math.abs(e.clientY - startY) > 3) moved = true
    tx += e.clientX - lastX
    ty += e.clientY - lastY
    lastX = e.clientX; lastY = e.clientY
    apply()
  })
  viewport.addEventListener('pointerup', (e) => {
    dragging = false
    viewport.classList.remove('is-panning')
    try { viewport.releasePointerCapture(e.pointerId) } catch {}
  })

  // Klik op een pin → pop-up van die locatie. Dat regelt player.js, want
  // daar zitten de pop-up en de gegevens van de locaties.
}
