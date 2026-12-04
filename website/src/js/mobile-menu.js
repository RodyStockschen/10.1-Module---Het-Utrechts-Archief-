import { lockScroll, unlockScroll } from './scroll-lock.js'

// Menu op tablet en telefoon, net als hetutrechtsarchief.nl: de knop ☰ "Menu"
// opent het menu als een wit paneel over de pagina; dezelfde knop wordt dan
// ✕ "Sluiten". JS zet alleen de class .is-menu-open op <body> en past de
// knop aan; de opmaak staat in header.css.
export function initMobileMenu() {
  const btn = document.querySelector('[data-menu-toggle]')
  const label = btn?.querySelector('[data-menu-label]')
  if (!btn || !label) return

  const searchBtn = document.querySelector('[data-search-toggle]')
  // Zelfde breedte als in header.css: alleen dan bestaat de Menu-knop
  const smallScreen = window.matchMedia('(max-width: 959px)')
  // De pagina achter het paneel: zolang het menu open is "inert" = niet
  // bereikbaar met de Tab-toets en onzichtbaar voor schermlezers.
  const behind = document.querySelectorAll('.site-main, .site-footer')

  const isOpen = () => document.body.classList.contains('is-menu-open')

  function setOpen(open) {
    if (open === isOpen()) return
    document.body.classList.toggle('is-menu-open', open)
    btn.setAttribute('aria-expanded', open ? 'true' : 'false')
    label.textContent = open ? btn.dataset.labelClose : btn.dataset.labelOpen
    behind.forEach((el) => { el.inert = open })
    if (open) lockScroll('menu') // pagina erachter staat stil (scroll-lock.js)
    else unlockScroll('menu')
  }

  btn.addEventListener('click', () => {
    // Staat de zoekbalk open? Die eerst dicht, anders valt hij onder het menu.
    if (!isOpen() && searchBtn?.getAttribute('aria-expanded') === 'true') searchBtn.click()
    setOpen(!isOpen())
  })

  // Zoekknop in het open menu (telefoon, rechtsboven): het menu gaat dicht
  // en de zoekbalk open (dat laatste doet search-toggle.js).
  searchBtn?.addEventListener('click', () => {
    if (isOpen()) setOpen(false)
  })

  // Escape = menu dicht, en de focus terug op de knop
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !isOpen()) return
    setOpen(false)
    btn.focus()
  })

  // Scherm breder gemaakt (bv. tablet gedraaid)? Dan is er geen paneel meer,
  // dus menu dicht (en de pagina weer scrollbaar).
  smallScreen.addEventListener('change', (e) => {
    if (!e.matches) setOpen(false)
  })
}
