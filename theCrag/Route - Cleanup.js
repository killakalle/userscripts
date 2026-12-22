// ==UserScript==
// @name         theCrag – Route - Cleanup
// @namespace    https://github.com/killakalle/userscripts
// @version      1.14.0
// @description  Hide unneeded sections on route detail pages
// @author       killakalle
// @match        https://www.thecrag.com/es/escalar/*/route/*
// @match        https://www.thecrag.com/en/climbing/*/route/*
// @match        https://www.thecrag.com/climbing/*/route/*
// @icon         https://www.google.com/s2/favicons?domain=thecrag.com
// @run-at       document-end
// @grant        none
// @license      MIT
// @downloadURL  https://update.greasyfork.org/scripts/566463/theCrag%20%E2%80%93%20Route%20detail%20page%20cleanup.user.js
// @updateURL    https://update.greasyfork.org/scripts/566463/theCrag%20%E2%80%93%20Route%20detail%20page%20cleanup.meta.js
// ==/UserScript==

;(function () {
  'use strict'

  /* ==================== CONFIG ==================== */

  const CONFIG = {
    addRouteNavigationArrows: true,
    removeBetaSection: true,
    hideBoltingTags: true,
    hideEmptyRouteHistory: true,
    removeWarningsSection: true,
    hideLocation: true, // multipitch routes keep it
    handleGradesAndMoveGraidToHeader: true,
    removeShareSection: true,
    moveRightColumnToAside: true,
    removeSeasonalitySection: true,
    removeChartSummarySentences: true,
    removeTicktypesSection: true,
    removeKeywordCloud: true,
    hideConvertWhenFrench: true,
    unlinkStyleBand: true
  }

  /* ==================== HELPERS ==================== */

  function $ (sel, root) {
    return (root || document).querySelector(sel)
  }

  function $all (sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel))
  }

  function removeAggregateRatingDiv () {
    const statsUl = document.querySelector('.headline__guts ul.stats')
    if (!statsUl) return

    const div = statsUl.querySelector('div[itemprop="aggregateRating"]')
    if (div) div.remove()
  }

  /* ==================== REMOVE CONTEXTO DE GRADO ==================== */

  // The grade context line is removed below, so remember what it said first.
  let gradeContextIsFrench = false

  // With a French grade context the "Convertir" toggles (title + activity
  // header) have nothing to convert to.
  function hideConvertButtons () {
    if (!CONFIG.hideConvertWhenFrench || !gradeContextIsFrench) return
    document.querySelectorAll('.fn-toggle-grade-convert').forEach(el => {
      el.style.setProperty('display', 'none', 'important')
    })
  }

  function removeContextoDeGrado () {
    const statsUl = document.querySelector('.headline__guts ul.stats')
    if (!statsUl) return

    const items = Array.from(statsUl.querySelectorAll('li'))

    items.forEach(li => {
      const strong = li.querySelector('strong')
      if (!strong) return

      const label = strong.textContent.trim().toLowerCase()

      if (
        label.includes('contexto de grado') ||
        label.includes('grade context')
      ) {
        const code = (li.querySelector('a')?.textContent || '').trim()
        if (code.toUpperCase() === 'FR') gradeContextIsFrench = true
        li.remove()
      }
    })
  }

  /* ==================== ROUTE PREV/NEXT ARROWS ==================== */

  function addRouteNavigationArrows () {
    if (!CONFIG.addRouteNavigationArrows) return

    // prevent duplicates
    if (document.querySelector('.tc-route-nav-li')) return

    const prevLink = document.querySelector("a[rel='prev']")
    const nextLink = document.querySelector("a[rel='next']")
    if (!prevLink && !nextLink) return

    const statsUl = document.querySelector('.headline__guts ul.stats')
    if (!statsUl) return

    const li = document.createElement('li')
    li.className = 'tc-route-nav-li'

    function createArrow (href, symbol, title, className) {
      const a = document.createElement('a')
      a.href = href
      a.textContent = symbol
      a.title = title
      a.className = className // Added class for CSS targeting

      // Inline styles for base desktop look
      Object.assign(a.style, {
        fontWeight: 'bold',
        fontSize: '20px', // Increased base size
        textDecoration: 'none',
        padding: '10px', // Added padding to increase touch target area
        opacity: '0.75',
        color: 'inherit',
        transition: 'opacity 0.15s ease',
        display: 'inline-block'
      })

      a.addEventListener('mouseenter', () => {
        a.style.opacity = '1'
      })
      a.addEventListener('mouseleave', () => {
        a.style.opacity = '0.75'
      })

      return a
    }

    if (prevLink) {
      li.appendChild(
        createArrow(prevLink.href, '←', 'Previous route', 'tc-nav-prev')
      )
    }

    if (nextLink) {
      li.appendChild(
        createArrow(nextLink.href, '→', 'Next route', 'tc-nav-next')
      )
    }

    statsUl.insertBefore(li, statsUl.firstElementChild)
  }

  /* ==================== TAGS (HEADER ROW) ==================== */

  // Compact tag row under the stats line, so tags are not lost at the end
  // of the description.
  function getTagRow () {
    let row = document.getElementById('tc-route-tags')
    if (row) return row
    const statsUl = document.querySelector('.headline__guts ul.stats')
    if (!statsUl) return null
    row = document.createElement('div')
    row.id = 'tc-route-tags'
    statsUl.insertAdjacentElement('afterend', row)
    return row
  }

  /* ==================== BETA (Ethics) SECTION ==================== */

  function removeBetaSection () {
    if (!CONFIG.removeBetaSection) return

    const blocks = $all('.description.node-beta')

    // Own tags may sit in a non-description block (e.g. ethics); rescue them
    // into the description's tag list before that block is removed.
    const isDesc = b => {
      const h = b.querySelector('h3 .offset > a[id]')
      const id = h ? h.id.trim().toLowerCase() : ''
      return ['descripción', 'descripcion', 'description'].includes(id)
    }
    const descBlock = blocks.find(isDesc)
    const descTags = descBlock && descBlock.querySelector('a[rel="tag"]')
    const tagHost = descTags ? descTags.parentElement : null
    if (tagHost) {
      blocks.filter(b => !isDesc(b)).forEach(b => {
        b.querySelectorAll('a[rel="tag"]:not([title])').forEach(a => tagHost.appendChild(a))
      })
    }

    blocks.forEach(block => {
      const h = block.querySelector('h3 .offset > a[id]')
      if (!h) return

      // keep only description
      if (isDesc(block)) {
        // keep tags set on the route itself, drop those inherited from
        // the sector/crag (theCrag marks them with a "heredado de ..." title).
        // Own tags move into a compact row in the header.
        const row = getTagRow()
        block.querySelectorAll('a[rel="tag"]').forEach(a => {
          if (a.hasAttribute('title')) {
            a.remove()
            return
          }
          // icon tags: show only the icon, label moves to the hover text
          if (a.classList.contains('icontag')) {
            const label = (a.textContent || '').trim()
            Array.prototype.slice.call(a.childNodes).forEach(n => {
              if (n.nodeType === Node.TEXT_NODE) n.remove()
            })
            if (label) a.title = label
          }
          if (row) row.appendChild(a)
        })

        // also remove empty wrappers that held the tags
        block.querySelectorAll('div:empty').forEach(d => d.remove())
        return
      }

      // remove ethics, tags section, or any other node-beta blocks
      block.remove()
    })
  }

  /* ==================== BOLTING TAGS ==================== */

  // Hashtags typed into descriptions, e.g. #double_anchors #bolt_diameter_12mm
  function hideBoltingTags () {
    if (!CONFIG.hideBoltingTags) return

    $all('a.tags').forEach(a => {
      if (!/^#(double_anchors|bolt_\w+)$/i.test(a.textContent.trim())) return
      const parent = a.parentElement
      a.remove()
      // drop the paragraph if it held nothing but these tags
      if (parent.tagName === 'P' && !parent.textContent.trim() && !parent.children.length) {
        parent.remove()
      }
    })
  }

  /* ==================== ROUTE HISTORY ==================== */

  function hideEmptyRouteHistory () {
    if (!CONFIG.hideEmptyRouteHistory) return

    const anchor = $('#history')
    if (!anchor) return
    const heading = anchor.closest('h3')
    if (!heading) return

    const next = heading.nextElementSibling
    if (!next) {
      heading.remove()
      return
    }

    const text = (next.textContent || '').trim()
    const isEmptyHistory =
      next.tagName === 'P' &&
      (text.includes('No hay un histórico conocido de la vía') ||
        text.includes('No route history known'))

    if (isEmptyHistory) {
      next.remove()
      heading.remove()
    }
  }

  /* ==================== ADVERTENCIAS SECTION ==================== */

  function removeWarningsSection () {
    if (!CONFIG.removeWarningsSection) return

    const anchor = $('#warnings')
    if (!anchor) return
    const heading = anchor.closest('h3')
    if (!heading) return

    let el = heading.nextElementSibling
    while (el && !/^H[1-6]$/.test(el.tagName)) {
      const nxt = el.nextElementSibling
      el.remove()
      el = nxt
    }
    heading.remove()
  }

  /* ==================== UBICACIÓN SECTION ==================== */

  // The stats line has "Largos: 7" / "Pitches: 7" on multipitch routes
  function isMultipitch () {
    return $all('.headline__guts ul.stats li > strong').some(strong => {
      if (!/^(largos|pitches):$/i.test(strong.textContent.trim())) return false
      return parseInt(strong.parentElement.textContent.replace(/\D/g, ''), 10) > 1
    })
  }

  function hideLocationSection () {
    if (!CONFIG.hideLocation || isMultipitch()) return

    const anchor = $('#location')
    if (!anchor) return
    const heading = anchor.closest('h3')
    if (!heading) return

    const next = heading.nextElementSibling
    if (next && next.matches('dl.areaInfo')) next.remove()
    heading.remove()
  }

  /* ==================== GRADES / grAId HANDLING ==================== */

  function getGbClass (grade) {
    const map = {
      3: 'gb1',
      4: 'gb2',
      5: 'gb2',
      '5a': 'gb2',
      '5a+': 'gb2',
      '5b': 'gb2',
      '5b+': 'gb2',
      '5c': 'gb2',
      '5c+': 'gb2',
      '6a': 'gb2',
      '6a+': 'gb3',
      '6b': 'gb3',
      '6b+': 'gb3',
      '6c': 'gb3',
      '6c+': 'gb3',
      '7a': 'gb3',
      '7a+': 'gb3',
      '7b': 'gb4',
      '7b+': 'gb4',
      '7c': 'gb4',
      '7c+': 'gb4',
      '8a': 'gb4',
      '8a+': 'gb4',
      '8b': 'gb4',
      '8b+': 'gb4',
      '8c': 'gb5',
      '8c+': 'gb5',
      '9a': 'gb5'
    }

    return map[grade.toLowerCase()] || 'gb3'
  }

  function insertGraidStat (graidValue) {
    if (!graidValue) return

    const statsUl = document.querySelector('.headline__guts ul.stats')
    if (!statsUl) return

    // 1. Get the "Official" grade from the header
    // The snippet shows it's inside .heading__t .grade
    const officialGradeEl = document.querySelector('.heading__t .grade')
    const officialGrade = officialGradeEl
      ? officialGradeEl.textContent.trim()
      : null

    // 2. Extract first AI grade (e.g. 6c from "6c [6b+ - 6c]")
    const match = graidValue.match(/^([0-9][abc]?\+?)/i)
    if (!match) return
    const aiGrade = match[1]

    // 3. Comparison Logic
    const getGradeRank = g => {
      if (!g) return -1
      const ranks = [
        '1',
        '2',
        '3',
        '4',
        '5',
        '5a',
        '5a+',
        '5b',
        '5b+',
        '5c',
        '5c+',
        '6a',
        '6a+',
        '6b',
        '6b+',
        '6c',
        '6c+',
        '7a',
        '7a+',
        '7b',
        '7b+',
        '7c',
        '7c+',
        '8a',
        '8a+',
        '8b',
        '8b+',
        '8c',
        '8c+',
        '9a'
      ]
      return ranks.indexOf(g.toLowerCase())
    }

    let tagHtml = ''
    const aiRank = getGradeRank(aiGrade)
    const offRank = getGradeRank(officialGrade)

    if (aiRank !== -1 && offRank !== -1) {
      const diff = aiRank - offRank
      if (diff <= -2) tagHtml = '<span class="ai-tag tag-gift">Giveaway</span>'
      else if (diff === -1)
        tagHtml = '<span class="ai-tag tag-soft">Easy</span>'
      else if (diff === 0)
        tagHtml = '<span class="ai-tag tag-solid">Alright</span>'
      else if (diff === 1)
        tagHtml = '<span class="ai-tag tag-stiff">Stiff</span>'
      else if (diff >= 2)
        tagHtml = '<span class="ai-tag tag-sandbag">Sandbag</span>'
    }

    // 4. Create LI
    const li = document.createElement('li')
    li.className = 'graid-stat-item' // Good for debugging

    // Create colored grade span
    const gradeSpan = document.createElement('span')
    gradeSpan.textContent = aiGrade
    gradeSpan.className = getGbClass(aiGrade)

    li.innerHTML = `<strong>grAId:</strong> `
    li.appendChild(gradeSpan)

    // Append the calculated tag
    if (tagHtml) {
      li.insertAdjacentHTML('beforeend', tagHtml)
    }

    statsUl.appendChild(li)
  }

  function handleGradesSection () {
    if (!CONFIG.handleGradesAndMoveGraidToHeader) return

    const anchor = $('#grades')
    if (!anchor) return
    const heading = anchor.closest('h3')
    if (!heading) return

    let table = heading.nextElementSibling
    let graidValue = null

    if (table && table.matches('table.compacttable')) {
      const rows = Array.from(table.querySelectorAll('tr'))
      for (const row of rows) {
        const txt = (row.textContent || '').toLowerCase()
        const hasGraidText = txt.includes('graid')
        const hasGraidLink = !!row.querySelector('a[href*="/articulo/graid"]')
        if (hasGraidText || hasGraidLink) {
          const firstCell = row.querySelector('td')
          if (firstCell) graidValue = firstCell.textContent.trim()
          break
        }
      }
    }

    if (table && table.matches('table.compacttable')) {
      table.remove()
    }

    let el = heading.nextElementSibling
    while (el && !/^H[1-6]$/.test(el.tagName)) {
      const nxt = el.nextElementSibling
      el.remove()
      el = nxt
    }

    heading.remove()

    if (graidValue) {
      insertGraidStat(graidValue)
    }
  }

  /* ==================== SHARE / SOCIAL SECTION ==================== */

  function removeShareSection () {
    if (!CONFIG.removeShareSection) return

    const asideInner = $('.regions__aside .regions__inner')
    if (!asideInner) return

    $all(
      '.sponsor-slot--side-panel, .sponsor-slot--advocacy',
      asideInner
    ).forEach(el => el.remove())

    const shareAnchor = asideInner.querySelector('#share')
    if (shareAnchor) {
      const shareHeading = shareAnchor.closest('h4')
      if (shareHeading) shareHeading.remove()
    }

    $all('.social-share', asideInner).forEach(el => el.remove())

    $all('script', asideInner).forEach(script => {
      const txt = script.textContent || ''
      if (txt.includes('share_content') || txt.includes('social_share_')) {
        script.remove()
      }
    })
  }

  /* ==================== MOVE RIGHT COLUMN TO ASIDE ==================== */

  function moveRightColumnToAside () {
    if (!CONFIG.moveRightColumnToAside) return

    const rightCol = $('.row-fluid .span4')
    const asideInner = $('.regions__aside .regions__inner')
    if (!rightCol || !asideInner) return

    const photosAnchor = asideInner.querySelector('#photos')
    const photosBox = photosAnchor ? photosAnchor.closest('.box') : null

    if (photosBox) {
      asideInner.insertBefore(rightCol, photosBox)
    } else {
      asideInner.appendChild(rightCol)
    }

    if (!document.getElementById('tc-rightcol-style')) {
      const style = document.createElement('style')
      style.id = 'tc-rightcol-style'
      style.textContent = `
        .regions__aside .span4 {
          width: 100% !important;
          max-width: 100% !important;
          float: none !important;
          margin: 0 0 16px 0 !important;
        }
        .regions__aside .span4 .barchart-h table,
        .regions__aside .span4 .barchart-v table {
          width: 100% !important;
          max-width: 100% !important;
        }
      `
      document.head.appendChild(style)
    }
  }

  /* ==================== SEASONALITY SECTION ==================== */

  function removeSeasonalitySection () {
    if (!CONFIG.removeSeasonalitySection) return

    const anchor = $('#seasonality')
    if (!anchor) return
    const heading = anchor.closest('h3')
    if (!heading) return

    let el = heading.nextElementSibling
    while (el && !/^H[1-6]$/.test(el.tagName)) {
      const nxt = el.nextElementSibling
      el.remove()
      el = nxt
    }
    heading.remove()
  }

  /* ==================== CHART SUMMARY SENTENCES ==================== */

  function removeChartSummarySentences () {
    if (!CONFIG.removeChartSummarySentences) return

    $all('.span4 p').forEach(p => {
      const t = p.textContent.trim()
      if (/calidad general|basado en (\d+ )?valoraciones|overall quality|based on (\d+ )?ratings/i.test(t)) {
        p.remove()
      }
    })
  }

  /* ==================== TICK TYPES SECTION ==================== */

  function removeTicktypesSection () {
    if (!CONFIG.removeTicktypesSection) return

    const anchor = $('#ticktypes')
    if (!anchor) return
    const heading = anchor.closest('h3')
    if (!heading) return

    let el = heading.nextElementSibling
    while (el && !/^H[1-6]$/.test(el.tagName)) {
      const nxt = el.nextElementSibling
      el.remove()
      el = nxt
    }
    heading.remove()
  }

  /* ==================== KEYWORD CLOUD SECTION ==================== */

  function removeKeywordCloudSection () {
    if (!CONFIG.removeKeywordCloud) return

    const anchor = $('#tagcloud')
    if (!anchor) return

    const heading = anchor.closest('h3')
    if (!heading) return

    // Remove everything after the heading until the next heading
    let el = heading.nextElementSibling
    while (el && !/^H[1-6]$/.test(el.tagName)) {
      const nxt = el.nextElementSibling
      el.remove()
      el = nxt
    }

    // Finally remove the heading itself
    heading.remove()
  }

  /* ==================== STYLE BAND (DEPORTIVA) ==================== */

  // The big coloured style banner links to a filtered route list, which only
  // causes accidental navigation. Keep the look, drop the link.
  function unlinkStyleBand () {
    if (!CONFIG.unlinkStyleBand) return
    $all('.style-band a[href]').forEach(a => {
      a.removeAttribute('href')
      a.removeAttribute('title')
      a.style.setProperty('pointer-events', 'none', 'important')
      a.style.setProperty('cursor', 'default', 'important')
    })
  }

  /* ==================== STAT ICONS ==================== */

  // Inline SVG (24x24 grid, currentColor) so they follow the theme.
  const SVG_ATTRS =
    'class="tc-stat-ico" viewBox="0 0 24 24" aria-hidden="true"'
  const STAT_ICONS = {
    length:
      '<svg ' + SVG_ATTRS + '><rect x="4" y="3" width="6" height="18" rx="1.500"/>' +
      '<path d="M10 7H7.500M10 11H8.500M10 15H7.500M10 19H8.500"/>' +
      '<path d="M17 3v18M14.500 5.500L17 3l2.500 2.500M14.500 18.500L17 21l2.500-2.500"/></svg>',
    bolts:
      '<svg ' + SVG_ATTRS + '><g transform="rotate(-45 12 12)"><path d="M2 10.8l1.5-.8H11v4H3.5L2 13.2z"/><path d="M7 10v4"/><path d="M11 11h5.5M11 13h5.5"/><path d="M15 8.5v7"/><rect x="16.5" y="9" width="3" height="6" rx=".5"/><path d="M19.5 11h2v2h-2"/></g></svg>',
    ascents:
      '<svg ' + SVG_ATTRS + '><circle cx="9" cy="4.5" r="2"/>' +
      '<path d="M9 7.500l-3.500 3 1 2.500M9 7.500l3.500 3.500 2-4M8 12l3 3-1 6M5.5 21l2.500-5"/>' +
      '<path d="M16 20c3-2 4.5-6 3.500-10M17.500 11.5l2-2 2 2"/></svg>'
  }

  const STAT_LABELS = {
    'longitud:': 'length',
    'length:': 'length',
    'parabolts:': 'bolts',
    'bolts:': 'bolts',
    'ascensiones:': 'ascents',
    'ascents:': 'ascents'
  }

  // Desktop: icon + label. Mobile: icon only (label hidden via CSS).
  function addStatIcons () {
    $all('.headline__guts ul.stats li > strong').forEach(strong => {
      if (strong.dataset.tcIcon) return
      const label = strong.textContent.trim()
      const key = STAT_LABELS[label.toLowerCase()]
      if (!key) return
      // No value (nothing but the label, or "-"/"?" placeholders): hide it all
      const li = strong.parentElement
      const value = li.textContent.replace(label, '').replace(/[\s\-–?]/g, '')
      if (!value) {
        li.style.setProperty('display', 'none', 'important')
        return
      }
      strong.dataset.tcIcon = key
      strong.title = label.replace(/:$/, '')
      strong.innerHTML =
        STAT_ICONS[key] + '<span class="tc-stat-lbl">' + label + '</span>'
    })
  }

  /* ==================== STYLES ==================== */

  function injectMobileStyles () {
    if (document.getElementById('tc-mobile-nav-styles')) return
    const style = document.createElement('style')
    style.id = 'tc-mobile-nav-styles'
    style.textContent = `
      /* Desktop: keep them inline with the list */
      .tc-route-nav-li { display: inline-flex; align-items: center; }
      
      /* Mobile: narrow arrows hugging the left/right edge of the stats block */
      @media (max-width: 767px) {
        .headline__guts ul.stats { position: relative; padding-left: 38px !important; padding-right: 38px !important; }
        .tc-route-nav-li { display: contents !important; }
        .tc-route-nav-li a {
          position: absolute; top: 0; bottom: 0; width: 30px;
          display: flex !important; align-items: center; justify-content: center;
          padding: 0 !important; font-size: 22px !important; line-height: 1;
          background: rgba(127, 127, 127, 0.15); border-radius: 4px;
        }
        .tc-route-nav-li a.tc-nav-prev { left: 0; }
        .tc-route-nav-li a.tc-nav-next { right: 0; }
      }

      /* Ascent links: pill matching the .ai-tag height (18px).
         An invisible ::after extends the tap target beyond the pill. */
      .headline__guts ul.stats a[href$="/ascents"],
      .headline__guts ul.stats a[href*="/ascents/by/"] {
        position: relative;
        display: inline-block;
        box-sizing: border-box;
        height: 18px;
        line-height: 16px;
        padding: 0 8px;
        margin: 0 2px;
        font-weight: 700;
        vertical-align: middle;
        border-radius: 10px;
        background: rgba(127, 127, 127, 0.15);
        border: 1px solid rgba(127, 127, 127, 0.35);
        touch-action: manipulation;
      }
      .headline__guts ul.stats a[href$="/ascents"]::after,
      .headline__guts ul.stats a[href*="/ascents/by/"]::after {
        content: '';
        position: absolute;
        top: -9px;
        bottom: -9px;
        left: -6px;
        right: -6px;
      }

      /* Header tag row */
      #tc-route-tags {
        display: flex; flex-wrap: wrap; gap: 6px; align-items: center;
        margin: 8px 0;
      }
      #tc-route-tags:empty { display: none; }
      #tc-route-tags a { margin: 0 !important; }
      /* theCrag's tag icons are full-colour rounded squares: show as-is */
      #tc-route-tags a.icontag {
        display: inline-flex; line-height: 0; border-radius: 4px;
        box-shadow: 0 0 0 1px rgba(127, 127, 127, 0.35);
      }
      #tc-route-tags a.icontag span {
        width: 24px !important; height: 24px !important; display: block;
        background-size: contain; border-radius: 4px;
      }
      @media (max-width: 767px) {
        #tc-route-tags { justify-content: center; }
        .headline__guts ul.stats { text-align: center; }
        .headline__guts ul.stats li:not(.tc-route-nav-li) { text-align: left; }
      }

      /* Stat icons */
      .tc-stat-ico {
        width: 1.2em; height: 1.2em; vertical-align: -0.22em; margin-right: 4px;
        fill: none; stroke: currentColor; stroke-width: 1.75;
        stroke-linecap: round; stroke-linejoin: round;
      }
      @media (max-width: 767px) {
        .tc-stat-lbl { display: none; }
        .tc-stat-ico { width: 1.35em; height: 1.35em; margin-right: 2px; }
      }

      /* Grade Comparison Tags - Cerulean Tide Integration */
      .ai-tag {
          display: inline-block;
          padding: 2px 8px;
          border-radius: 10px;
          font-size: 10px;
          font-weight: bold;
          text-transform: uppercase;
          margin-left: 8px;
          vertical-align: middle;
          line-height: 1.2;
          border: 1px solid rgba(255,255,255,0.1);
      }
      
      /* Giveaway: Teal/Green hues from your --text4 */
      .tag-gift    { background-color: #1a4d43; color: var(--text4); border-color: var(--text4); }
      
      /* Easy: Subtle Mint */
      .tag-soft    { background-color: var(--bg4); color: var(--text2); border-color: var(--bg2); }
      
      /* Alright: Neutral Gray/Blue */
      .tag-solid   { background-color: var(--bg9); color: var(--text3); border-color: var(--bg10); }
      
      /* Sandbag: Warning Orange */
      .tag-stiff   { background-color: #5c3b1a; color: #ffb366; border-color: #ffb366; }
      
      /* Total Sandbag: Danger Red */
      .tag-sandbag { background-color: #611111; color: #ff9999; border-color: #ef4444; }

      /* Keep every stat on one baseline: centre items vertically */
      .headline__guts ul.stats li:not(.tc-route-nav-li) {
        display: inline-flex !important;
        align-items: center;
        vertical-align: middle;
        margin-top: 0 !important;
        margin-bottom: 0 !important;
      }
      .headline__guts ul.stats li > strong {
        display: inline-flex;
        align-items: center;
        margin-right: 4px;
      }
      .headline__guts ul.stats li > strong .tc-stat-ico { vertical-align: middle; }
    `
    document.head.appendChild(style)
  }

  /* ==================== RUN ==================== */

  function init () {
    injectMobileStyles() // Now this works because the function is defined
    removeContextoDeGrado()
    hideConvertButtons()
    removeAggregateRatingDiv()
    addRouteNavigationArrows()
    addStatIcons()
    unlinkStyleBand()
    removeBetaSection()
    hideBoltingTags()
    hideEmptyRouteHistory()
    removeWarningsSection()
    hideLocationSection()
    handleGradesSection()
    removeShareSection()
    moveRightColumnToAside()
    removeSeasonalitySection()
    removeChartSummarySentences()
    removeTicktypesSection()
    removeKeywordCloudSection()
  }

  init()
  setTimeout(init, 1000)
})()
