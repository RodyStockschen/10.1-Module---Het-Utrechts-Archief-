// CMS "Route" (cms/route.php): alle locaties op de kaart verslepen en hun
// tijden aanpassen. De nummers bij de stippen en in de tabel, en de rode lijn
// ertussen, volgen altijd de starttijd. Dat is dezelfde volgorde als de
// tijdlijn op de site, dus zo vaart de boot ook op de minikaart.
//
// Kaart: viewport (vast venster) > stage (de plattegrond, met transform
// verschoven en geschaald) > afbeelding + lijn + stippen. Posities in % van
// de plattegrond, net als in de database (map_x_pct, map_y_pct).

const ZOOM_STEP = 1.3
const MAX_ZOOM = 40        // maximaal 40× zo groot als "hele kaart in beeld"
const ROUTE_PADDING = 0.25 // bij "Hele route": 25% ruimte om de stippen heen

export function initRouteEditor() {
  const editor = document.querySelector('[data-route-editor]')
  if (!editor) return

  const viewport = editor.querySelector('[data-route-viewport]')
  const stage = editor.querySelector('[data-route-stage]')
  const image = editor.querySelector('[data-route-image]')
  const line = editor.querySelector('[data-route-line]')
  const coordsEl = editor.querySelector('[data-route-coords]')
  const tbody = editor.querySelector('[data-route-rows]')

  // Per locatie: de rij in de tabel, de stip op de kaart en de invoervelden
  const items = [...editor.querySelectorAll('[data-route-row]')].map((row) => {
    const id = row.dataset.routeRow
    const pin = stage.querySelector(`[data-route-pin="${id}"]`)
    return {
      id: +id,
      row,
      pin,
      name: pin.title,
      rowNr: row.querySelector('[data-route-row-nr]'),
      pinNr: pin.querySelector('[data-route-pin-nr]'),
      startInput: row.querySelector('[data-route-start]'),
      endInput: row.querySelector('[data-route-end]'),
      xInput: row.querySelector('[data-route-x]'),
      yInput: row.querySelector('[data-route-y]'),
    }
  })

  // "m:ss" → seconden (zelfde regels als parse_time() in includes/time.php)
  function parseTime(text) {
    const value = text.trim().replace(',', '.')
    let m = value.match(/^(\d{1,3}):([0-5]?\d(?:\.\d+)?)$/)
    if (m) return +m[1] * 60 + +m[2]
    m = value.match(/^\d+(?:\.\d+)?$/)
    return m ? +value : null
  }

  // nummers en lijn

  // Locaties gesorteerd op starttijd. Een locatie met een ongeldige tijd doet
  // even niet mee (krijgt "?"), tot de tijd weer klopt.
  function sortedItems() {
    return items
      .map((item) => ({ item, start: parseTime(item.startInput.value) }))
      .filter((entry) => entry.start !== null)
      .sort((a, b) => a.start - b.start || a.item.id - b.item.id)
      .map((entry) => entry.item)
  }

  function update() {
    items.forEach((item) => {
      const startOk = parseTime(item.startInput.value) !== null
      const endOk = parseTime(item.endInput.value) !== null
      item.startInput.classList.toggle('is-invalid', !startOk)
      item.endInput.classList.toggle('is-invalid', !endOk)
      item.rowNr.textContent = '?'
      item.pinNr.textContent = '?'
      item.pin.style.left = item.xInput.value + '%'
      item.pin.style.top = item.yInput.value + '%'
    })
    const sorted = sortedItems()
    sorted.forEach((item, index) => {
      item.rowNr.textContent = index + 1
      item.pinNr.textContent = index + 1
    })
    line.setAttribute('points', sorted.map((item) => `${item.xInput.value},${item.yInput.value}`).join(' '))
  }

  // De tabel pas herschikken als je klaar bent met typen (change = veld
  // verlaten). Tijdens het typen zou de rij anders onder je cursor wegspringen.
  function sortRows() {
    const sorted = sortedItems()
    const invalid = items.filter((item) => !sorted.includes(item))
    ;[...sorted, ...invalid].forEach((item) => tbody.appendChild(item.row))
  }

  items.forEach((item) => {
    ;[item.startInput, item.endInput].forEach((input) => {
      input.addEventListener('input', update)
      input.addEventListener('change', sortRows)
    })
    // Rij en stip lichten samen op, zodat je ziet welke stip bij welke rij hoort
    const select = (on) => {
      item.pin.classList.toggle('is-selected', on)
      item.row.classList.toggle('is-selected', on)
    }
    item.row.addEventListener('mouseenter', () => select(true))
    item.row.addEventListener('mouseleave', () => select(false))
    item.row.addEventListener('focusin', () => select(true))
    item.row.addEventListener('focusout', () => select(false))
    item.pin.addEventListener('mouseenter', () => select(true))
    item.pin.addEventListener('mouseleave', () => select(false))
  })

  // zoomen en verschuiven

  let scale = 1 // 1 = de plattegrond op ware grootte (in pixels)
  let tx = 0    // verschuiving van het midden, in pixels op het scherm
  let ty = 0
  let fitScale = 1 // schaal waarbij de hele kaart in het venster past

  function apply() {
    stage.style.transform = `translate(calc(-50% + ${tx}px), calc(-50% + ${ty}px)) scale(${scale})`
    // De stippen schalen terug (player.css doet hetzelfde op de site), zodat
    // ze op elk zoomniveau even groot blijven
    stage.style.setProperty('--route-scale', scale)
  }

  function clampScale(value) {
    return Math.max(fitScale, Math.min(fitScale * MAX_ZOOM, value))
  }

  // Inzoomen op alle stippen samen, met wat ruimte eromheen
  function fitRoute() {
    const vw = viewport.clientWidth
    const vh = viewport.clientHeight
    const iw = image.naturalWidth
    const ih = image.naturalHeight
    if (!vw || !vh || !iw || !ih) return
    stage.style.width = iw + 'px'
    stage.style.height = ih + 'px'
    fitScale = Math.min(vw / iw, vh / ih)

    const xs = items.map((item) => +item.xInput.value)
    const ys = items.map((item) => +item.yInput.value)
    const minX = Math.min(...xs), maxX = Math.max(...xs)
    const minY = Math.min(...ys), maxY = Math.max(...ys)
    // grootte van de route in pixels van de plattegrond (minstens 1px, ook bij één stip)
    const routeW = Math.max(((maxX - minX) / 100) * iw, 1) * (1 + ROUTE_PADDING * 2)
    const routeH = Math.max(((maxY - minY) / 100) * ih, 1) * (1 + ROUTE_PADDING * 2)
    scale = clampScale(Math.min(vw / routeW, vh / routeH))

    // Midden van de route in het midden van het venster zetten
    const centerX = (minX + maxX) / 2
    const centerY = (minY + maxY) / 2
    tx = ((50 - centerX) / 100) * iw * scale
    ty = ((50 - centerY) / 100) * ih * scale
    apply()
  }

  // Zoomen rond een punt op het scherm (de muis), of rond het midden
  function zoomBy(factor, clientX = null, clientY = null) {
    const previous = scale
    scale = clampScale(scale * factor)
    const rect = viewport.getBoundingClientRect()
    const ox = clientX === null ? 0 : clientX - rect.left - rect.width / 2
    const oy = clientY === null ? 0 : clientY - rect.top - rect.height / 2
    const ratio = scale / previous
    tx = ox - (ox - tx) * ratio
    ty = oy - (oy - ty) * ratio
    apply()
  }

  if (image.complete && image.naturalWidth) fitRoute()
  else image.addEventListener('load', fitRoute, { once: true })

  editor.querySelector('[data-route-in]').addEventListener('click', () => zoomBy(ZOOM_STEP))
  editor.querySelector('[data-route-out]').addEventListener('click', () => zoomBy(1 / ZOOM_STEP))
  editor.querySelector('[data-route-fit]').addEventListener('click', fitRoute)

  viewport.addEventListener('wheel', (e) => {
    e.preventDefault()
    zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX, e.clientY)
  }, { passive: false })

  // Slepen: op een stip = die stip verplaatsen, ergens anders = de kaart verschuiven
  let drag = null

  viewport.addEventListener('pointerdown', (e) => {
    const pin = e.target.closest('[data-route-pin]')
    const item = pin ? items.find((i) => i.pin === pin) : null
    drag = { item, lastX: e.clientX, lastY: e.clientY }
    viewport.setPointerCapture(e.pointerId)
    viewport.classList.add(item ? 'is-dragging-pin' : 'is-panning')
  })

  viewport.addEventListener('pointermove', (e) => {
    if (!drag) return
    if (drag.item) {
      // Muispositie → % van de plattegrond
      const rect = image.getBoundingClientRect()
      const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100))
      const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100))
      drag.item.xInput.value = x.toFixed(2)
      drag.item.yInput.value = y.toFixed(2)
      coordsEl.textContent = `${drag.item.name}: X ${x.toFixed(2)}%, Y ${y.toFixed(2)}%`
      update()
    } else {
      tx += e.clientX - drag.lastX
      ty += e.clientY - drag.lastY
      apply()
    }
    drag.lastX = e.clientX
    drag.lastY = e.clientY
  })

  function endDrag() {
    if (drag?.item) changed = true
    drag = null
    viewport.classList.remove('is-panning', 'is-dragging-pin')
  }
  viewport.addEventListener('pointerup', endDrag)
  viewport.addEventListener('pointercancel', endDrag)

  // Waarschuwen als je weggaat zonder op te slaan
  let changed = false
  editor.addEventListener('input', () => { changed = true })
  editor.addEventListener('submit', () => { changed = false })
  window.addEventListener('beforeunload', (e) => {
    if (changed) e.preventDefault()
  })

  update()
  sortRows()
}
