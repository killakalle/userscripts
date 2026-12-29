// ==UserScript==
// @name         theCrag - Area list - Group sectors under crags
// @namespace    https://github.com/killakalle/userscripts
// @version      0.7.0
// @description  In area lists and search results, shows a tile for every sector with routes, grouped under a heading for its parent area. Higher-level areas shrink to a small path in the heading. Tiles show one bar per grade colour, and single boulders are counted in their sector. Area lists can be filtered by orientation, kid suitability, approach time, climbing style and grade range
// @author       killakalle
// @match        https://www.thecrag.com/*/areas*
// @match        https://www.thecrag.com/*search*
// @icon         https://www.google.com/s2/favicons?domain=thecrag.com
// @grant        none
// @license      MIT
// @run-at       document-idle
// @downloadURL  https://update.greasyfork.org/scripts/612281/theCrag%20-%20Area%20list%20-%20Group%20sectors%20under%20crags.user.js
// @updateURL    https://update.greasyfork.org/scripts/612281/theCrag%20-%20Area%20list%20-%20Group%20sectors%20under%20crags.meta.js
// ==/UserScript==

// Every tile carries its full crumb trail, which is enough to rebuild the hierarchy:
// - area with routes of its own           -> tile
// - area that only contains other areas   -> heading above its sectors
// - anything further up                   -> small path inside the heading
// - area without any routes               -> hidden (can be shown again)

const ES = document.documentElement.lang.startsWith('es') // page language, not URL
const T = ES
  ? {
      routes: n => `${n} ${n === '1' ? 'vía' : 'vías'}`,
      own: n => `${n} ${n === 1 ? 'vía directa' : 'vías directas'}`,
      more: name => `Más en ${name}`,
      other: 'Otras zonas',
      show: n => `Mostrar ${n} ${n === 1 ? 'zona sin vías' : 'zonas sin vías'}`,
      hide: 'Ocultar zonas sin vías',
      orientation: 'Orient.', compass: ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'],
      kids: 'Niños', kidsAll: 'Todas', kidsYes: 'Apto', kidsNotNo: 'Ocultar «No apto»', kidsBadge: 'Apto niños',
      tagsTooBig: 'Región demasiado grande: la orientación y el filtro de niños NO se aplican. Abre una región más pequeña.',
      approach: 'Acceso', approachMin: 'Acceso más corto', approachMax: 'Acceso más largo',
      approachUnknown: 'Incluir zonas sin tiempo de acceso', noApproach: 'Acceso sin datos',
      preparing: 'Cargando zonas…', tagsFailed: 'La carga ha fallado. Pulsa un botón de orientación o niños para reintentar.',
      styles: { sport: 'Deportiva', trad: 'Clásica', boulder: 'Búlder', aid: 'Artificial', other: 'Otros' },
      style: 'Estilo', grade: 'Grado', reset: 'Quitar filtros', min: 'Grado mínimo', max: 'Grado máximo',
      inRange: (n, total) => `${n} de ${total} en el rango`,
      ofTotal: (n, total) => `${n} de ${total} vías en el rango`,
      unknown: 'grados desconocidos',
      noGrades: 'Sin grados',
      boulders: 'Mostrar bloques sueltos',
      folded: n => `${n} ${n === 1 ? 'bloque suelto incluido' : 'bloques sueltos incluidos'} en su sector`,
      loading: (n, total) => `Cargando zonas… página ${n} de ${total}`,
      found: n => `${n} ${n === 1 ? 'sector coincide' : 'sectores coinciden'}`,
      tooBig: 'Lista demasiado grande: solo se filtra esta página. Abre una región más pequeña para filtrarla entera.',
      failed: 'No se pudieron cargar algunas páginas, faltan resultados.'
    }
  : {
      routes: n => `${n} ${n === '1' ? 'route' : 'routes'}`,
      own: n => `${n} ${n === 1 ? 'route' : 'routes'} directly here`,
      more: name => `More in ${name}`,
      other: 'Other areas',
      show: n => `Show ${n} ${n === 1 ? 'area' : 'areas'} without routes`,
      hide: 'Hide areas without routes',
      orientation: 'Aspect', compass: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'],
      kids: 'Kids', kidsAll: 'All', kidsYes: 'Suitable', kidsNotNo: 'Hide unsuitable', kidsBadge: 'Kid-friendly',
      tagsTooBig: 'This region is too large: the aspect and kids filters are NOT applied. Open a smaller region.',
      approach: 'Approach', approachMin: 'Shortest approach', approachMax: 'Longest approach',
      approachUnknown: 'Include areas without approach time', noApproach: 'Approach unknown',
      preparing: 'Loading areas…', tagsFailed: 'Loading failed. Press an aspect or kids button to try again.',
      styles: { sport: 'Sport', trad: 'Trad', boulder: 'Boulder', aid: 'Aid', other: 'Other' },
      style: 'Style', grade: 'Grade', reset: 'Clear filters', min: 'Lowest grade', max: 'Highest grade',
      inRange: (n, total) => `${n} of ${total} in range`,
      ofTotal: (n, total) => `${n} of ${total} routes in range`,
      unknown: 'grades unknown',
      noGrades: 'No grades yet',
      boulders: 'Show single boulders',
      folded: n => `${n} single ${n === 1 ? 'boulder' : 'boulders'} counted in the surrounding sector`,
      loading: (n, total) => `Loading areas… page ${n} of ${total}`,
      found: n => `${n} ${n === 1 ? 'sector matches' : 'sectors match'}`,
      tooBig: 'This list is too large, so only this page is filtered. Open a smaller region to filter all of it.',
      failed: 'Some pages could not be loaded, so results are missing.'
    }

const style = document.createElement('style')
style.textContent = `
  .card-list > .tcg-group { display: grid; grid-template-columns: repeat(auto-fill, 300px); column-gap: 16px;
    justify-content: center; text-align: left; margin: 0 8px; padding-top: 16px; }
  .card-list--left > .tcg-group { justify-content: start; margin-left: 0; }
  .card-list > .tcg-group[hidden] { display: none; }
  .tcg-head { grid-column: 1 / -1; margin: 8px 0 10px; padding-bottom: 4px;
    border-bottom: 2px solid rgba(127,127,127,.35); }
  .tcg-head a { color: inherit; }
  .tcg-head__path { font-size: 12px; opacity: .7; }
  .tcg-head__line { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
  .tcg-head__name { font-size: 18px; line-height: 1.3; font-weight: 700; min-width: 0; overflow-wrap: anywhere; }
  .tcg-head__count { font-size: 12px; opacity: .7; white-space: nowrap; }
  .tcg-group--named .node-summary__crumb { display: none; }
  .tcg-badges { position: absolute; left: 6px; top: 6px; z-index: 2; display: flex; flex-wrap: wrap; gap: 4px;
    max-width: 230px; pointer-events: none; }
  .tcg-badge { font-size: 11px; line-height: 1; padding: 4px 7px; border-radius: 10px;
    background: rgba(0,0,0,.65); color: #fff; }
  .tcg-badge--match { background: #0077b3; }
  .tcg-body { display: flex; align-items: center; height: 80px; padding-right: 10px; }
  .tcg-body > * { flex: none; }
  .tcg-body > .tcg-chart-src { display: none; }
  .tcg-bars { flex: 1 1 0; min-width: 0; display: grid; grid-template-columns: 72px minmax(0, 1fr) minmax(34px, auto);
    align-items: center; gap: 4px 6px; font-size: 12px; line-height: 14px; }
  .tcg-bars__range { white-space: nowrap; opacity: .75; }
  .tcg-bars__track { position: relative; display: flex; height: 10px; border-radius: 3px; overflow: hidden;
    background: rgba(127,127,127,.18); }
  .tcg-bars__track i { display: block; height: 100%; background: var(--tcg-band); }
  .tcg-bars__track .tcg-bars__rest { opacity: .25; }
  .tcg-bars__track--more::after { content: ''; position: absolute; right: 7px; top: -2px; width: 3px; height: 14px;
    background: rgba(0,0,0,.65); transform: skewX(-20deg); }
  .tcg-bars__count { text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .tcg-bars__count small { font-size: 11px; font-weight: 400; opacity: .7; }
  .tcg-bars .tcg-off { opacity: .35; }
  .tcg-bars--none { display: block; opacity: .6; }
  .tcg-filter { margin: 8px 0; padding: 10px 14px; border: 1px solid rgba(127,127,127,.4); border-radius: 4px;
    text-align: left; font-size: 13px; }
  .tcg-filter__row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .tcg-filter__label { font-weight: 700; min-width: 48px; }
  .tcg-filter__row--tags { margin-bottom: 8px; }
  .tcg-filter__row--tags .tcg-chip { padding: 7px 10px; }
  .tcg-filter__row--compass { flex-wrap: nowrap; gap: 4px; }
  .tcg-filter__row--compass .tcg-chip { flex: 1; min-width: 0; max-width: 44px; padding: 7px 0; }
  .tcg-chip { padding: 5px 12px; border: 1px solid rgba(127,127,127,.6); border-radius: 14px; background: none;
    color: inherit; font-size: 13px; line-height: 1.2; cursor: pointer; }
  .tcg-chip[aria-pressed=true] { background: #0077b3; border-color: #0077b3; color: #fff; }
  .tcg-filter__check { display: inline-flex; align-items: center; gap: 5px; margin: 0 0 0 auto; font-size: 13px; cursor: pointer; }
  .tcg-filter__check[hidden] { display: none; }
  .tcg-filter__check input { margin: 0; }
  .tcg-note { padding: 16px; text-align: center; opacity: .75; }
  .tcg-slider { position: relative; height: 72px; margin: 6px 20px 0; }
  .tcg-slider__track, .tcg-slider__fill { position: absolute; top: 38px; height: 4px; border-radius: 2px; }
  .tcg-slider__track { left: 0; right: 0; background: rgba(127,127,127,.5); }
  .tcg-slider__fill { background: #0077b3; }
  .tcg-slider input[type=range] { position: absolute; left: -10px; top: 30px; width: calc(100% + 20px); height: 20px;
    margin: 0; padding: 0; border: 0; box-shadow: none; background: none; pointer-events: none;
    -webkit-appearance: none; appearance: none; }
  .tcg-slider input::-webkit-slider-runnable-track { background: none; height: 20px; }
  .tcg-slider input::-moz-range-track { background: none; }
  .tcg-slider input::-webkit-slider-thumb { -webkit-appearance: none; width: 20px; height: 20px; margin: 0; border: 0;
    border-radius: 50%; background: #0077b3; pointer-events: auto; cursor: grab; }
  .tcg-slider input::-moz-range-thumb { width: 20px; height: 20px; border: 0; border-radius: 50%;
    background: #0077b3; pointer-events: auto; cursor: grab; }
  .tcg-slider input:focus-visible { outline: 2px solid #0077b3; outline-offset: 2px; }
  .tcg-slider__bubble { position: absolute; top: 2px; transform: translateX(-50%); padding: 3px 8px;
    border-radius: 4px; background: #0077b3; color: #fff; font-size: 12px; line-height: 1.3; white-space: nowrap; }
  .tcg-slider__tick { position: absolute; top: 52px; transform: translateX(-50%); font-size: 11px; opacity: .75; }
  .tcg-filter__status { display: flex; justify-content: space-between; gap: 12px; margin-top: 4px; font-size: 12px; }
  .tcg-filter__status button { padding: 0; border: 0; background: none; color: inherit; font-size: 12px;
    text-decoration: underline; cursor: pointer; }
  .tcg-paged-out { display: none !important; }
  .card-list.tcg-pending > * { display: none !important; }
  .card-list.tcg-pending.tcg-busy::before { content: ''; display: block; width: 44px; height: 44px; margin: 40px auto; }
  .tcg-filter__status.tcg-busy [role=status]::before { content: ''; display: inline-block; width: 12px; height: 12px;
    margin-right: 7px; vertical-align: -2px; }
  .card-list.tcg-pending.tcg-busy::before, .tcg-filter__status.tcg-busy [role=status]::before {
    box-sizing: border-box; border: 2px solid rgba(127,127,127,.35); border-top-color: #0077b3; border-radius: 50%;
    animation: tcg-spin .8s linear infinite; }
  .card-list.tcg-pending.tcg-busy::before { border-width: 5px; }
  @keyframes tcg-spin { to { transform: rotate(360deg); } }
  .tcg-empties { display: block; margin: 4px auto 12px; padding: 6px 10px; border: 0; background: none;
    color: inherit; opacity: .7; font-size: 12px; cursor: pointer; text-decoration: underline; }
  .tcg-empties:hover { opacity: 1; }
`
document.head.appendChild(style)

const isAreaList = /\/areas(\/|$)/.test(location.pathname)
const isUnfiltered = /\/areas\/?$/.test(location.pathname) // theCrag's own filters extend the path
const CARD = 'a.card-crag'
const SEP = '\u0001'
const clean = s => (s || '').replace(/\s+/g, ' ').trim()
// ---- Style and grade data ----

// "+" grades only exist from 6a up; everything up to 3c is one step
const LADDER = ['≤3', '4a', '4b', '4c', '5a', '5b', '5c']
for (const n of [6, 7, 8, 9]) for (const l of 'abc') LADDER.push(n + l, n + l + '+')
LADDER.pop() // no 9c+
const LAST = LADDER.length - 1
const STYLES = ['sport', 'trad', 'boulder', 'aid', 'other']

function rankOf (label) {
  const m = label.toLowerCase().match(/^(\d)([abc]?)(\+?)$/)
  if (!m) return -1
  if (+m[1] <= 3) return 0
  const base = m[1] + (m[2] || 'a')
  return LADDER.indexOf(+m[1] >= 6 ? base + m[3] : base)
}

// The donut holds the share of each style
function stylesOf (card) {
  const out = {}
  card.querySelectorAll('svg.style-donut circle[stroke-dasharray]').forEach(c => {
    const cls = c.getAttribute('class')
    const style = STYLES.includes(cls) ? cls : 'other'
    // "0,<start>,<length>,100", drawn with a gap of 1 between the segments
    out[style] = (out[style] || 0) + parseFloat(c.getAttribute('stroke-dasharray').split(',')[2]) + 1
  })
  return out
}

// theCrag colours grades in five bands (gb1 green ... gb5 purple). Green and yellow are
// taken together, which leaves four bars. Ranges per grade system, as theCrag colours them:
const BANDS = [
  { color: '#f2cc0c', of: ['gb1', 'gb2'] },
  { color: '#ee8a1d', of: ['gb3'] },
  { color: '#d62f20', of: ['gb4'] },
  { color: '#b5309a', of: ['gb5'], optional: true }
]
const BAND_RANGES = {
  FR: ['≤6a', '6a+–7a+', '7b–8b+', '≥8c'],
  FB: ['≤4C+', '5A–6B+', '6C–7C+', '≥8A'],
  BLDV: ['≤V0+', 'V1–V4', 'V5–V10', '≥V11'],
  YDS: ['≤5.10a', '5.10b–5.12a', '5.12b–5.14a', '≥5.14b'],
  UIAA: ['≤6+', '7-–8+', '9-–10+', '≥11-'],
  AU: ['≤18', '19–24', '25–32', '≥33']
}

// All tiles share one scale, so long bars mean big sectors. About 95% of sectors have
// fewer routes per colour than this; longer bars are cut off and marked.
const FULL_BAR = 30

// The bar chart holds the number of routes per grade, in the area's main grade system only
function gradesOf (card) {
  const svg = card.querySelector('svg.grade-barchart')
  const system = clean(svg?.querySelector('.grade-barchart__system')?.textContent)
  const bars = [...(svg?.querySelectorAll('.grade-barchart__item') || [])].map(el => {
    const title = el.getAttribute('title') || ''
    const m = clean(title.replace(/<[^>]*>/g, ' ')).match(/^(\S+) (\d+)/)
    const band = BANDS.findIndex(b => b.of.includes(title.match(/\bgb\d\b/)?.[0]))
    return m && { band, name: m[1], label: m[1].toLowerCase(), count: +m[2], to: rankOf(m[1]) }
  }).filter(Boolean)
  // Some charts use a coarser scale (... 5b+, 5c+, 6a+, 6b ...), where "6a+" also holds the 6a routes
  const labels = new Set(bars.map(b => b.label))
  const coarse = [...labels].some(l => /^[45][abc]\+$/.test(l) && !labels.has(l.slice(0, -1)))
  bars.forEach(b => { b.from = coarse && b.label === '6a+' ? b.to - 1 : b.to })
  return { bars, system, isBoulder: system === 'FB', comparable: bars.length > 0 && /^(FR|FB)$/.test(system) }
}

let panel = null // filter controls; only area lists have them
const STORE = 'tcg-area-filter'
// theCrag's "approach time" tags, shortest first
const APPROACH = ['198053221', '198053227', '198053233', '198053239', '198053245', '198053251', '198053257',
  '198053263', '198053269']
const APPROACH_LABELS = ['<5', '5-10', '10-20', '20-30', '30-45', '45-60', '1-2h', '2-3h', '3h+']
const LONGEST = APPROACH.length - 1
const approachText = i => APPROACH_LABELS[i] + (i < 6 ? ' min' : '')

const filter = { styles: [], min: 0, max: LAST, boulders: false, aspects: [], kids: 'all',
  approachMin: 0, approachMax: LONGEST, approachUnknown: true }

// theCrag's structured tags: orientations in compass order, then "Family"
const ASPECTS = ['198052837', '198052843', '198052849', '198052855', '198052861', '198052867', '198052873', '198052879']
const KIDS_YES = '198053143'
const KIDS_NO = '3623310111'
const KIDS_MODES = ['all', 'yes', 'notNo']
const MANAGED = [...ASPECTS, KIDS_YES, KIDS_NO, ...APPROACH]
try {
  const saved = JSON.parse(sessionStorage.getItem(STORE)) || {}
  if (Array.isArray(saved.styles)) filter.styles = saved.styles.filter(x => STYLES.includes(x))
  filter.boulders = saved.boulders === true
  if (saved.min >= 0 && saved.min <= saved.max && saved.max <= LAST) Object.assign(filter, { min: saved.min, max: saved.max })
  if (Array.isArray(saved.aspects)) filter.aspects = saved.aspects.filter(x => ASPECTS.includes(x))
  if (KIDS_MODES.includes(saved.kids)) filter.kids = saved.kids
  filter.approachUnknown = saved.approachUnknown !== false
  if (saved.approachMin >= 0 && saved.approachMin <= saved.approachMax && saved.approachMax <= LONGEST) {
    Object.assign(filter, { approachMin: saved.approachMin, approachMax: saved.approachMax })
  }
} catch {}

// theCrag combines all tags with OR, so ours are taken out of its filter and applied here:
// orientations with OR, kid suitability with AND on top
const regionPath = location.pathname.match(/^.*?\/areas(?=\/|$)/)?.[0] || ''
const TAG_SEGMENT = /\/with-structured-tag\/([^/]+)/g
const urlTags = [...location.pathname.matchAll(TAG_SEGMENT)].at(-1)?.[1].split('+').filter(x => MANAGED.includes(x)) || []
if (urlTags.length) { // the address wins over what was chosen last
  filter.aspects = ASPECTS.filter(x => urlTags.includes(x))
  filter.kids = urlTags.includes(KIDS_YES) ? 'yes' : urlTags.includes(KIDS_NO) ? 'all' : filter.kids
  const times = APPROACH.flatMap((tag, i) => urlTags.includes(tag) ? [i] : [])
  if (times.length) Object.assign(filter, { approachMin: times[0], approachMax: times.at(-1) })
}
// theCrag's list without our tags; other filters of theCrag stay
const otherFilters = location.pathname.slice(regionPath.length).replace(TAG_SEGMENT, (match, list) => {
  const keep = list.split('+').filter(x => !MANAGED.includes(x))
  return keep.length ? `/with-structured-tag/${keep.join('+')}` : ''
}).replace(/\/+$/, '')

const byApproach = () => filter.approachMin > 0 || filter.approachMax < LONGEST || !filter.approachUnknown
const byTags = () => filter.aspects.length > 0 || filter.kids !== 'all' || byApproach()
// The tags needed to apply what is chosen
const neededTags = () => [
  ...(filter.aspects.length ? ASPECTS : []),
  ...(filter.kids !== 'all' ? [KIDS_YES, KIDS_NO] : []),
  ...(byApproach() ? APPROACH : [])
]
// Our own list replaces theCrag's when a tag is chosen, or theCrag's was filtered by one
const ownList = () => panel !== null && (byTags() || urlTags.length > 0)
const tags = { nodes: null, sets: new Map(), loading: false, tooBig: false }

const byGrade = () => filter.min > 0 || filter.max < LAST
const isFiltering = () => panel !== null && (byGrade() || filter.styles.length > 0 || ownList())

// Number of routes in the grade range, or null when the tile cannot tell
function inRange (n) {
  const { bars, isBoulder, comparable } = n.grades
  const wanted = !filter.styles.length || filter.styles.some(x => (x === 'boulder') === isBoulder && n.styles[x])
  if (!comparable || !wanted) return null
  const hits = bars.reduce((sum, b) => sum + (b.to >= filter.min && b.from <= filter.max ? b.count : 0), 0)
  return n.count === null ? hits : Math.min(hits, n.count) // the chart can add up to more than the route count
}

// Tags are not passed down by theCrag's search, so a sector takes them from the nearest
// area above it that has one
function levels (n) {
  return n.path.map((_, i) => ({ key: keyOf(n.path.slice(0, n.path.length - i)), id: i ? null : n.id }))
}
const tagged = (tag, level) => {
  const set = tags.sets.get(tag)
  return Boolean(set && (level.id ? set.ids.has(level.id) : set.keys.has(level.key)))
}
function aspectMatches (n) {
  for (const level of levels(n)) {
    const own = ASPECTS.filter(tag => tagged(tag, level))
    if (own.length) return own.some(tag => filter.aspects.includes(tag))
  }
  return false
}
function kidsOf (n) {
  for (const level of levels(n)) {
    if (tagged(KIDS_NO, level)) return 'no'
    if (tagged(KIDS_YES, level)) return 'yes'
  }
  return null
}
// With several times on one area, the longest counts
function approachOf (n) {
  for (const level of levels(n)) {
    const own = APPROACH.flatMap((tag, i) => tagged(tag, level) ? [i] : [])
    if (own.length) return own.at(-1)
  }
  return null
}
function approachMatches (n) {
  const time = approachOf(n)
  return time === null ? filter.approachUnknown : time >= filter.approachMin && time <= filter.approachMax
}
function tagsMatch (n) {
  if (!tagsReady() || !byTags()) return true
  if (filter.aspects.length && !aspectMatches(n)) return false
  if (byApproach() && !approachMatches(n)) return false
  if (filter.kids === 'yes') return kidsOf(n) === 'yes'
  return filter.kids !== 'notNo' || kidsOf(n) !== 'no'
}

function matches (n) {
  if (!tagsMatch(n)) return false
  if (filter.styles.length && !filter.styles.some(x => n.styles[x])) return false
  return !byGrade() || inRange(n) !== 0
}

const keyOf = path => path.join(SEP)
const isUnder = (key, ancestor) => ancestor === '' ? key !== '' : key.startsWith(ancestor + SEP)

function info (card) {
  if (card._tcg) return card._tcg
  const crumbEl = card.querySelector('.node-summary__crumb')
  // <b> holds the primary name (what crumbs use); <small> may add " / alias"
  const nameEl = card.querySelector('.node-summary__name')
  const name = clean((nameEl?.querySelector('b') || nameEl)?.textContent)
  if (!crumbEl || !name) return null

  // "Search - Full area path in tiles" may have rewritten the crumb; it keeps the original in data-crumbs
  const crumbs = crumbEl.dataset.crumbs
    ? JSON.parse(crumbEl.dataset.crumbs)
    : [...crumbEl.querySelectorAll('.crumbtrail-partial__crumb')].map(c => clean(c.textContent)).filter(Boolean)

  // Paths start below the country, because crumbs call it "Spain" or "ES" depending
  // on depth. That script also drops the continent when a country code follows.
  const top = /^[A-Z]{2}$/.test(crumbs[0] || '') ? 1 : 2
  const isTop = crumbs.length < top // world, continent or country itself
  const parentPath = crumbs.slice(top)
  const path = isTop ? [] : [...parentPath, name]

  const countText = clean(card.querySelector('svg.style-donut text')?.textContent) || '0'
  card._tcg = {
    card,
    id: card.dataset.nid,
    name,
    path,
    key: keyOf(path),
    parentPath,
    parentKey: keyOf(parentPath),
    country: crumbs[top - 1] || '',
    isTop,
    countText,
    count: /^[\d,]+$/.test(countText) ? Number(countText.replace(/,/g, '')) : null, // "1.3k" is not exact
    approx: /k$/.test(countText) ? parseFloat(countText) * 1000 : Number(countText.replace(/,/g, '')) || 0,
    styles: stylesOf(card),
    grades: gradesOf(card)
  }
  return card._tcg
}

const readNodes = root => [...root.querySelectorAll(CARD)].map(info).filter(Boolean)

// Unfiltered area lists are complete and depth-first: each area directly follows
// its parent or one of its parent's descendants
const isDepthFirst = nodes => nodes.every((n, i) => {
  if (!i || n.isTop) return true
  const prev = nodes[i - 1].key
  return n.parentKey === prev || n.parentKey === '' || isUnder(prev, n.parentKey)
})

// Decide what each area is. `nodes` includes the neighbouring pages, as a group can
// continue across a page break.
function classify (nodes, depthFirst, isWhole) {
  nodes.forEach((n, i) => {
    const below = n.isTop ? [] : nodes.filter(m => !m.isTop && isUnder(m.key, n.key))
    n.hasSectors = n.isTop
      ? nodes.some(m => !m.isTop && m.count !== 0)
      : below.some(m => m.count !== 0)
    n.own = 0
    if (n.hasSectors && !n.isTop && (depthFirst || isWhole) && n.count !== null) {
      const children = below.filter(m => m.parentKey === n.key)
      // Only trust the difference once the list has moved on past this area
      const complete = isWhole || nodes.slice(i + 1).some(m => !isUnder(m.key, n.key))
      if (complete && children.every(c => c.count !== null)) {
        n.own = Math.max(0, n.count - children.reduce((sum, c) => sum + c.count, 0))
      }
    }
    if (n.hasSectors) n.own = Math.max(n.own, n.folded || 0)
    n.isEmpty = n.count === 0
    n.isTile = !n.isEmpty && (!n.hasSectors || n.own > 0)
  })
}

// ---- Single boulders ----

// theCrag lets every boulder be an area of its own. Tiles do not show an area's type,
// but the list can be asked for areas of type "Boulder" only.
const BOULDER_TYPE = 'of-area-type/71505196'
const wantsBoulders = /\/of-area-type\/(71505196|boulder)(\/|$)/.test(location.pathname)
let boulderIds = null

// Take single boulders out of the tree, so that the area around them becomes the sector.
// Returns the ids that were folded.
function foldBoulders (nodes, context, unfiltered) {
  nodes.forEach(n => { n.folded = 0 })
  const folded = new Set()
  if (!boulderIds || filter.boulders || wantsBoulders) return folded
  const byKey = new Map(nodes.map(n => [n.key, n]))
  const isBoulder = n => boulderIds.has(n.id)
  for (const n of nodes) {
    if (n.isTop || !isBoulder(n)) continue
    // On a boulder field's own list the boulders are what there is to see
    if (context && n.parentPath.at(-1) === context) continue
    // Search hits must not vanish without the sector that stands in for them
    if (!unfiltered && !byKey.has(n.parentKey)) continue
    if (nodes.some(m => !m.isTop && isUnder(m.key, n.key) && !isBoulder(m))) continue
    folded.add(n)
  }
  for (const n of folded) {
    for (let i = n.parentPath.length; i > 0; i--) {
      const parent = byKey.get(keyOf(n.path.slice(0, i)))
      if (parent && !folded.has(parent)) { parent.folded += n.count || 0; break }
      if (parent) break // already counted by the boulder around it
    }
  }
  return folded
}

// Name of the area whose list this is: "Valencia" for "Areas in Valencia" / "Zonas en Valencia"
function pageArea (nodes) {
  const title = isAreaList ? clean(document.querySelector('h1')?.textContent) : ''
  return [...new Set(nodes.flatMap(n => n.path))]
    .filter(name => title.endsWith(' ' + name))
    .sort((a, b) => b.length - a.length)[0] || null
}

function linkTo (node, text) {
  const el = document.createElement(node ? 'a' : 'span')
  if (node) el.href = node.card.getAttribute('href')
  el.textContent = text
  return el
}

function heading (group, byKey, context) {
  const head = document.createElement('div')
  head.className = 'tcg-head'

  const { path } = group
  const ctx = context ? path.indexOf(context) : -1
  if (path.length) {
    const trail = document.createElement('div')
    trail.className = 'tcg-head__path'
    if (!context && group.country) trail.append(group.country, ' › ')
    // On an area's own list, the levels above that area are the same everywhere
    for (let i = ctx + 1; i < path.length - 1; i++) {
      trail.append(linkTo(byKey.get(keyOf(path.slice(0, i + 1))), path[i]), ' › ')
    }
    if (trail.textContent) head.append(trail)
  }

  const node = byKey.get(group.key)
  const line = document.createElement('div')
  line.className = 'tcg-head__line'
  const name = document.createElement('div')
  name.className = 'tcg-head__name'
  const label = path.at(-1) || node?.name || group.country
  // Sectors directly in the area being listed are what is left over next to its crags
  const isContext = ctx >= 0 && ctx === path.length - 1
  name.append(isContext ? T.more(label) : linkTo(node, label))
  line.append(name)
  if (node && !isContext) {
    const count = document.createElement('div')
    count.className = 'tcg-head__count'
    const hits = isFiltering() && byGrade() ? inRange(node) : null
    count.textContent = hits === null ? T.routes(node.countText) : T.ofTotal(hits, node.countText)
    line.append(count)
  }
  head.append(line)
  return head
}

function section (cards, head, named) {
  const el = document.createElement('div')
  el.className = 'tcg-group' + (named ? ' tcg-group--named' : '')
  if (head) el.append(head)
  el.append(...cards)
  return el
}

// Replace theCrag's grade chart by one bar per colour. With a grade filter, the part
// of each bar outside the range is faded.
function drawBars (n, filtered) {
  const src = n.card.querySelector('svg.grade-barchart')?.parentElement ||
    n.card.querySelector('svg.style-donut')?.parentElement.nextElementSibling
  const body = src?.parentElement
  if (!body) return
  body.classList.add('tcg-body')
  src.classList.add('tcg-chart-src')
  body.querySelector('.tcg-bars')?.remove()

  const make = (cls, parent, text = '', tag = 'span') => {
    const el = document.createElement(tag)
    el.className = cls
    el.textContent = text
    parent.append(el)
    return el
  }
  const { bars, system } = n.grades
  const rows = BANDS.map((band, i) => {
    const own = bars.filter(b => b.band === i && b.count)
    const total = own.reduce((sum, b) => sum + b.count, 0)
    const hits = filtered
      ? own.reduce((sum, b) => sum + (b.to >= filter.min && b.from <= filter.max ? b.count : 0), 0)
      : total
    return { ...band, total, hits, range: (BAND_RANGES[system]?.[i] || '').replace('–', '\u2009–\u2009'), detail: own.map(b => `${b.name}: ${b.count}`).join(', ') }
  }).filter(row => row.total || !row.optional)

  const box = make('tcg-bars', body, '', 'div')
  if (!rows.some(row => row.total)) {
    box.classList.add('tcg-bars--none')
    box.textContent = T.noGrades
    return
  }
  for (const row of rows) {
    const off = row.hits ? '' : ' tcg-off'
    const range = make('tcg-bars__range' + off, box, row.range)
    const track = make('tcg-bars__track' + off, box)
    track.style.setProperty('--tcg-band', row.color)
    const full = Math.max(FULL_BAR, row.total)
    if (row.total > FULL_BAR) track.classList.add('tcg-bars__track--more')
    for (const [cls, count] of [['', row.hits], ['tcg-bars__rest', row.total - row.hits]]) {
      if (!count) continue
      const part = make(cls, track, '', 'i')
      part.style.width = `${count / full * 100}%`
      part.style.minWidth = '3px' // keep a single route visible
    }
    const count = make('tcg-bars__count' + off, box, String(row.hits))
    if (row.hits !== row.total) make('', count, `/${row.total}`, 'small')
    for (const el of [range, track, count]) el.title = row.detail // exact grades on hover
  }
}

function decorate (n) {
  const active = isFiltering()
  const hits = active && byGrade() ? inRange(n) : null
  const badges = []
  if (hits !== null) {
    badges.push([T.inRange(hits, n.countText), true])
  } else if (active) {
    // Mixed areas: say how much of the chosen style there is
    const text = filter.styles.filter(x => n.styles[x] && n.styles[x] < 99)
      .map(x => `≈${Math.max(1, Math.round(n.approx * n.styles[x] / 100))} ${T.styles[x]}`)
    if (byGrade()) text.push(T.unknown)
    if (text.length) badges.push([text.join(' · '), !byGrade()])
  }
  if (tagsReady() && ownList() && filter.kids !== 'all' && kidsOf(n) === 'yes') badges.push([T.kidsBadge, false])
  if (tagsReady() && byApproach()) {
    const time = approachOf(n)
    badges.push([time === null ? T.noApproach : approachText(time), false])
  }
  if (n.own) badges.push([T.own(n.own), false])

  n.card.querySelector('.tcg-badges')?.remove()
  if (badges.length) {
    const box = document.createElement('div')
    box.className = 'tcg-badges'
    for (const [text, isMatch] of badges) {
      const b = document.createElement('span')
      b.className = 'tcg-badge' + (isMatch ? ' tcg-badge--match' : '')
      b.textContent = text
      box.append(b)
    }
    n.card.querySelector('.node-summary')?.append(box)
  }
  // The ring counts what the bars count; the badge keeps the full total
  const total = n.card.querySelector('svg.style-donut text')
  if (total) total.textContent = hits === null ? n.countText : hits
  drawBars(n, hits !== null)
}

// What we know about a list: the nodes of this page, its neighbours, or all pages.
// Cards that are not shown are taken out of the document and only live here.
const states = new WeakMap()
function stateOf (list) {
  if (!states.has(list)) states.set(list, { page: [], prev: [], next: [], all: null, showEmpty: false })
  const state = states.get(list)
  const known = new Set(state.page)
  if (state.all) state.all.forEach(n => known.add(n))
  if (tags.nodes) tags.nodes.forEach(n => known.add(n))
  state.page.push(...readNodes(list).filter(n => !known.has(n)))
  return state
}

function build (list) {
  const state = stateOf(list)
  const active = isFiltering()
  const own = list === mainList && ownList() && tagsReady() ? tags.nodes : null
  const whole = active && state.all
  const unfiltered = own ? !otherFilters : isUnfiltered
  let nodes = own || whole || state.page
  if (nodes.length < 2 && !active) {
    list.querySelectorAll(':scope > .tcg-group, :scope > .tcg-empties').forEach(el => el.remove())
    nodes.forEach(n => { n.own = 0; decorate(n); list.append(n.card) })
    return nodes.length
  }

  const depthFirst = isDepthFirst(nodes)
  let all = own || state.all || (depthFirst ? [...state.prev, ...nodes, ...state.next] : nodes)
  const context = pageArea(nodes)
  const folded = foldBoulders(all, context, unfiltered)
  all = all.filter(n => !folded.has(n))
  const foldedHere = nodes.filter(n => folded.has(n)).length
  nodes = nodes.filter(n => !folded.has(n))
  classify(all, depthFirst, unfiltered && Boolean(own || state.all))
  const byKey = new Map(all.map(n => [n.key, n]))

  const groups = new Map()
  const tiles = nodes.filter(n => n.isTile && (!active || matches(n)))
  for (const n of tiles) {
    decorate(n)
    // An area with both sectors and routes of its own sits among its sectors
    const path = n.own ? n.path : n.parentPath
    const key = keyOf(path)
    if (!groups.has(key)) groups.set(key, { key, path, country: n.country, tiles: [] })
    groups.get(key).tiles.push(n)
  }

  // Search hits and filtered lists: a lone hit does not need a heading of its own
  const out = []
  let loose = null
  for (const g of groups.values()) {
    if (depthFirst && isAreaList || g.tiles.length > 1 || byKey.has(g.key)) {
      out.push(g)
    } else {
      if (!loose) out.push(loose = { loose: true, tiles: [] })
      loose.tiles.push(...g.tiles)
    }
  }

  const sections = out.map(g => {
    let head = null
    if (!g.loose) {
      head = heading(g, byKey, context)
    } else if (out.length > 1) {
      head = document.createElement('div')
      head.className = 'tcg-head tcg-head__name'
      head.textContent = T.other
    }
    return section(g.tiles.map(n => n.card), head, !g.loose)
  })

  if (!tiles.length && foldedHere) {
    const note = document.createElement('div')
    note.className = 'tcg-note'
    note.textContent = T.folded(foldedHere)
    sections.push(note)
  }

  const empties = active ? [] : nodes.filter(n => n.isEmpty)
  if (empties.length) {
    empties.forEach(decorate)
    const box = section(empties.map(n => n.card), null, false)
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'tcg-empties'
    const set = open => {
      state.showEmpty = open
      box.hidden = !open
      btn.textContent = open ? T.hide : T.show(empties.length)
    }
    btn.addEventListener('click', () => set(box.hidden))
    set(state.showEmpty)
    sections.push(btn, box)
  }

  // Cards that are still needed have moved into the new sections by now
  list.querySelectorAll(`:scope > .tcg-group, :scope > .tcg-empties, :scope > .tcg-note, :scope > ${CARD}`).forEach(el => el.remove())
  list.append(...sections)
  return tiles.length
}

// ---- Other pages of the same list ----

const MAX_PAGES = 40
const PARALLEL = 3

async function fetchPage (href) {
  const res = await fetch(href, { signal: AbortSignal.timeout(30000) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return new DOMParser().parseFromString(await res.text(), 'text/html')
}
const fetchNodes = async href => readNodes(await fetchPage(href))

async function inParallel (items, fn) {
  const todo = [...items]
  const worker = async () => { while (todo.length) await fn(todo.shift()) }
  await Promise.all(Array.from({ length: PARALLEL }, worker))
}

const pageLink = rel => document.querySelector(`.pagination li.${rel}:not(.disabled) a[href]`)?.href

function pagination (doc = document) {
  const links = [...doc.querySelectorAll('.pagination a[href*="page="]')].map(a => new URL(a.href))
  if (!links.length) return { current: 1, last: 1 }
  const num = url => Number(url.searchParams.get('page')) || 1
  const active = doc.querySelector('.pagination li.active a')
  return {
    current: parseInt(active?.textContent, 10) || Number(new URLSearchParams(location.search).get('page')) || 1,
    last: Math.max(...links.map(num)),
    href: n => { const u = new URL(links[0]); u.searchParams.set('page', n); return u.href }
  }
}

// Without neighbours only the groups cut by the page break are affected, so failing is fine
async function loadNeighbours (list) {
  const state = stateOf(list)
  if (!isDepthFirst(state.page)) return
  const load = rel => pageLink(rel) ? fetchNodes(pageLink(rel)).catch(() => []) : []
  ;[state.prev, state.next] = await Promise.all([load('prev'), load('next')])
  if (state.prev.length || state.next.length) refresh()
}

async function loadAll (list, onProgress) {
  const state = stateOf(list)
  const { current, last, href } = pagination()
  const pages = { [current]: state.page }
  const todo = Array.from({ length: last }, (_, i) => i + 1).filter(n => n !== current)
  let done = 1
  let failed = false
  onProgress(done, last)
  await inParallel(todo, async n => {
    try { pages[n] = await fetchNodes(href(n)) } catch { failed = true }
    onProgress(++done, last)
  })
  const seen = new Set()
  state.all = Array.from({ length: last }, (_, i) => pages[i + 1] || []).flat().filter(n => {
    const href = n.card.getAttribute('href')
    return !seen.has(href) && seen.add(href)
  })
  return failed
}

// All pages of several lists, in theCrag's index order; null when one is too long.
// The first pages come first, so that the page total is right from the start.
const MAX_OWN_PAGES = 100
async function fetchLists (urls, onProgress) {
  const lists = []
  let done = 0
  let total = urls.length
  await inParallel(urls.map((url, i) => [url, i]), async ([url, i]) => {
    const first = await fetchPage(url)
    lists[i] = { url, last: pagination(first).last, pages: [readNodes(first)] }
    onProgress(++done, null)
  })
  if (lists.some(l => l.last > MAX_OWN_PAGES)) return null
  total = lists.reduce((sum, l) => sum + l.last, 0)
  const rest = lists.flatMap(l => Array.from({ length: l.last - 1 }, (_, i) => [l, i + 2]))
  onProgress(done, total)
  await inParallel(rest, async ([l, n]) => {
    l.pages[n - 1] = await fetchNodes(`${l.url}?page=${n}`)
    onProgress(++done, total)
  })
  return lists.map(({ pages }) => {
    const seen = new Set()
    return pages.flat().filter(n => !seen.has(n.id) && seen.add(n.id))
  })
}

// Fetches what the chosen tags need and is not there yet
async function loadTags () {
  if (tags.loading || tags.tooBig || !ownList()) return
  const wanted = neededTags().filter(tag => !tags.sets.has(tag))
  if (tags.nodes && !wanted.length) return

  tags.loading = true
  failed = false
  progress = null
  refresh()
  const onProgress = (done, total) => {
    progress = total ? [done, total] : null
    panel.status.textContent = total ? T.loading(done, total) : T.preparing
  }
  try {
    const urls = [
      ...(tags.nodes ? [] : [regionPath + otherFilters]),
      ...wanted.map(tag => `${regionPath}/with-structured-tag/${tag}`)
    ]
    const result = await fetchLists(urls, onProgress)
    if (!result) tags.tooBig = true
    else {
      if (!tags.nodes) tags.nodes = result.shift()
      wanted.forEach((tag, i) => tags.sets.set(tag,
        { ids: new Set(result[i].map(n => n.id)), keys: new Set(result[i].map(n => n.key)) }))
    }
  } catch {
    failed = true // the next click tries again
  }
  tags.loading = false
  if (tags.tooBig) tags.nodes = null
  refresh()
  if (!failed) loadTags() // the choice may have changed meanwhile
}

// Only complete data may be filtered: a missing "not suitable" list would let areas through
const tagsReady = () => Boolean(tags.nodes) && neededTags().every(tag => tags.sets.has(tag))

// The boulders of a region rarely change, so remember them for a week
const BOULDER_STORE = 'tcg-boulder-ids'
const WEEK = 7 * 24 * 3600 * 1000

async function loadBoulders () {
  const base = location.pathname.match(/^.*?\/areas(?=\/|$)/)[0]
  let cache = {}
  try { cache = JSON.parse(localStorage.getItem(BOULDER_STORE)) || {} } catch {}
  if (cache[base] && Date.now() - cache[base].time < WEEK) return new Set(cache[base].ids)

  const idsOf = doc => [...doc.querySelectorAll(CARD)].map(c => c.dataset.nid)
  const first = await fetchPage(`${base}/${BOULDER_TYPE}`)
  const ids = idsOf(first)
  const { last, href } = pagination(first)
  if (last > MAX_PAGES) return new Set() // too many to look up, show them as they are
  await inParallel(Array.from({ length: last - 1 }, (_, i) => i + 2), async n => {
    ids.push(...idsOf(await fetchPage(href(n))))
  })

  cache[base] = { time: Date.now(), ids }
  const recent = Object.entries(cache).sort((a, b) => b[1].time - a[1].time).slice(0, 20)
  try { localStorage.setItem(BOULDER_STORE, JSON.stringify(Object.fromEntries(recent))) } catch {}
  return new Set(ids)
}

let boulderRequest = null
function requestBoulders () {
  if (boulderRequest || !isAreaList || !mainList || wantsBoulders) return
  const state = stateOf(mainList)
  // Lists without bouldering do not need the lookup
  if (![...state.page, ...(state.all || []), ...(tags.nodes || [])].some(n => n.styles.boulder > 50)) return
  boulderRequest = loadBoulders().then(ids => { boulderIds = ids; refresh() }, () => {})
}

// ---- Filter panel ----

const lists = () => [...document.querySelectorAll('.card-list')].filter(l => states.has(l) || l.querySelector(CARD))
let mainList = null
let loading = null
let progress = null
let failed = false

function refresh () {
  requestBoulders()
  const counts = lists().map(build)
  if (!panel) return
  const active = isFiltering()
  const { all } = stateOf(mainList)
  const own = ownList()
  const complete = own || Boolean(all) || pagination().last === 1
  const tooBig = !all && pagination().last > MAX_PAGES
  panel.reset.hidden = !active
  panel.boulders.hidden = !boulderIds?.size
  panel.status.textContent = !active
    ? ''
    : own && !tagsReady()
      ? tags.tooBig ? T.tagsTooBig : failed ? T.tagsFailed : progress ? T.loading(...progress) : T.preparing
      : progress && !own && !all
        ? T.loading(...progress)
        : [T.found(counts[lists().indexOf(mainList)] || 0), !complete && tooBig && T.tooBig, failed && T.failed]
          .filter(Boolean).join(' · ')
  // theCrag's own, unfiltered results would pass for ours, so they stay hidden until ours are complete
  const pending = own && !tagsReady() && !tags.tooBig
  const busy = pending ? !failed : active && !own && !all && Boolean(progress) && !tooBig
  mainList.classList.toggle('tcg-pending', pending)
  mainList.classList.toggle('tcg-busy', busy)
  panel.status.parentElement.classList.toggle('tcg-busy', busy)
  // All pages are shown as one while filtering
  document.querySelectorAll('.page-chooser').forEach(el => el.classList.toggle('tcg-paged-out', active && (own ? !tags.tooBig : Boolean(all))))
}

function applyFilter () {
  try { sessionStorage.setItem(STORE, JSON.stringify(filter)) } catch {}
  refresh()
  if (ownList()) return loadTags()
  const { last } = pagination()
  if (!isFiltering() || loading || last === 1 || last > MAX_PAGES) return
  loading = loadAll(mainList, (n, total) => {
    progress = [n, total]
    if (isFiltering()) panel.status.textContent = T.loading(n, total)
  }).then(f => { failed = f; refresh() })
}

function addPanel () {
  const anchor = document.querySelector('form#facets')
  mainList = lists()[0]
  if (!isAreaList || !anchor || !mainList) return

  const make = (tag, cls, parent, text) => {
    const el = document.createElement(tag)
    if (cls) el.className = cls
    if (text) el.textContent = text
    parent?.append(el)
    return el
  }
  const root = make('div', 'tcg-filter')
  const chipRow = (label, choices, onClick) => {
    const el = make('div', 'tcg-filter__row tcg-filter__row--tags', root)
    make('span', 'tcg-filter__label', el, label)
    return choices.map(([value, text]) => {
      const chip = make('button', 'tcg-chip', el, text)
      chip.type = 'button'
      chip.addEventListener('click', () => {
        onClick(value)
        sync()
        applyFilter()
      })
      return chip
    })
  }
  const aspectChips = chipRow(T.orientation, ASPECTS.map((tag, i) => [tag, T.compass[i]]), tag => {
    filter.aspects = filter.aspects.includes(tag) ? filter.aspects.filter(x => x !== tag) : [...filter.aspects, tag]
  })
  const kidsChips = chipRow(T.kids, KIDS_MODES.map((mode, i) => [mode, [T.kidsAll, T.kidsYes, T.kidsNotNo][i]]), mode => {
    filter.kids = mode
  })
  aspectChips[0].parentElement.classList.add('tcg-filter__row--compass')
  const row = make('div', 'tcg-filter__row', root)
  make('span', 'tcg-filter__label', row, T.style)
  const chips = STYLES.map(style => {
    const chip = make('button', 'tcg-chip', row, T.styles[style])
    chip.type = 'button'
    chip.addEventListener('click', () => {
      filter.styles = filter.styles.includes(style) ? filter.styles.filter(x => x !== style) : [...filter.styles, style]
      sync()
      applyFilter()
    })
    return chip
  })

  const boulders = make('label', 'tcg-filter__check', row)
  const check = make('input', '', boulders)
  check.type = 'checkbox'
  check.checked = filter.boulders
  boulders.append(T.boulders)
  check.addEventListener('change', () => {
    filter.boulders = check.checked
    applyFilter()
  })

  // A range slider over the positions of `labels`, stored in filter[minKey] and filter[maxKey]
  const rangeSlider = ({ label, labels, ticks, text, minKey, maxKey, names }) => {
    const head = make('div', 'tcg-filter__row', root)
    head.style.marginTop = '10px'
    make('span', 'tcg-filter__label', head, label)
    const slider = make('div', 'tcg-slider', root)
    make('div', 'tcg-slider__track', slider)
    const fill = make('div', 'tcg-slider__fill', slider)
    const top = labels.length - 1
    const pos = i => `${i / top * 100}%`
    for (const tick of ticks) make('span', 'tcg-slider__tick', slider, tick).style.left = pos(labels.indexOf(tick))
    const [low, high] = [minKey, maxKey].map((key, end) => {
      const bubble = make('span', 'tcg-slider__bubble', slider)
      const input = make('input', '', slider)
      input.type = 'range'
      input.min = 0
      input.max = top
      input.step = 1
      input.setAttribute('aria-label', names[end])
      input.addEventListener('input', () => {
        filter[key] = end ? Math.max(+input.value, filter[minKey]) : Math.min(+input.value, filter[maxKey])
        sync()
      })
      input.addEventListener('change', applyFilter)
      return { key, input, bubble }
    })
    const update = () => {
      for (const { key, input, bubble } of [low, high]) {
        input.value = filter[key]
        input.setAttribute('aria-valuetext', text(filter[key]))
        bubble.textContent = text(filter[key])
        bubble.style.left = pos(filter[key])
      }
      // Close together: let the bubbles lean outwards instead of covering each other
      const close = filter[maxKey] - filter[minKey] < top / 6
      low.bubble.style.transform = close ? 'translateX(-90%)' : ''
      high.bubble.style.transform = close ? 'translateX(-10%)' : ''
      // Both handles at the top end: keep the lower one reachable
      low.input.style.zIndex = filter[minKey] > top / 2 ? 2 : 1
      high.input.style.zIndex = filter[minKey] > top / 2 ? 1 : 2
      fill.style.left = pos(filter[minKey])
      fill.style.right = `${100 - filter[maxKey] / top * 100}%`
    }
    return { head, update }
  }
  const approach = rangeSlider({ label: T.approach, labels: APPROACH_LABELS, ticks: APPROACH_LABELS, text: approachText,
    minKey: 'approachMin', maxKey: 'approachMax', names: [T.approachMin, T.approachMax] })
  const unknown = make('label', 'tcg-filter__check', approach.head)
  const unknownCheck = make('input', '', unknown)
  unknownCheck.type = 'checkbox'
  unknownCheck.checked = filter.approachUnknown
  unknown.append(T.approachUnknown)
  unknownCheck.addEventListener('change', () => {
    filter.approachUnknown = unknownCheck.checked
    applyFilter()
  })
  const grade = rangeSlider({ label: T.grade, labels: LADDER, ticks: ['≤3', '5a', '6a', '7a', '8a', '9a'],
    text: i => LADDER[i], minKey: 'min', maxKey: 'max', names: [T.min, T.max] })

  function sync () {
    aspectChips.forEach((chip, i) => chip.setAttribute('aria-pressed', filter.aspects.includes(ASPECTS[i])))
    kidsChips.forEach((chip, i) => chip.setAttribute('aria-pressed', filter.kids === KIDS_MODES[i]))
    chips.forEach((chip, i) => chip.setAttribute('aria-pressed', filter.styles.includes(STYLES[i])))
    approach.update()
    grade.update()
    unknownCheck.checked = filter.approachUnknown
  }

  const foot = make('div', 'tcg-filter__status', root)
  const status = make('span', '', foot)
  status.setAttribute('role', 'status')
  const reset = make('button', '', foot, T.reset)
  reset.type = 'button'
  reset.addEventListener('click', () => {
    Object.assign(filter, { styles: [], min: 0, max: LAST, aspects: [], kids: 'all',
      approachMin: 0, approachMax: LONGEST, approachUnknown: true })
    sync()
    applyFilter()
  })
  sync()
  anchor.after(root)
  panel = { status, reset, boulders }
}

addPanel()
if (isAreaList && mainList && !ownList() && !(isFiltering() && pagination().last <= MAX_PAGES)) loadNeighbours(mainList)
applyFilter()

// Re-group when more tiles arrive (filters, dynamically loaded results)
let timer
new MutationObserver(muts => {
  const fresh = muts.some(m => [...m.addedNodes].some(n =>
    n.nodeType === 1 && (n.matches(CARD) ? [n] : [...n.querySelectorAll(CARD)]).some(c => !c._tcg)))
  if (!fresh) return
  clearTimeout(timer)
  timer = setTimeout(refresh, 200)
}).observe(document.body, { childList: true, subtree: true })
