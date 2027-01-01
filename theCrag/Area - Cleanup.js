// ==UserScript==
// @name         theCrag – Area - Cleanup
// @namespace    https://github.com/killakalle/userscripts
// @version      1.8.0
// @description  Hide unneeded sections, internal tags, auto-expand descriptions on crag/area overview pages, definitively fix mobile overflow, show the number of areas next to the route count, and show the main sun/shade switch time on the sun/shade bar, with 24-hour times in the Sun Shade modal
// @author       killakalle
// @match        https://www.thecrag.com/es/escalar/*
// @match        https://www.thecrag.com/en/climbing/*
// @match        https://www.thecrag.com/climbing/*
// @exclude      https://www.thecrag.com/es/escalar/*/route/*
// @exclude      https://www.thecrag.com/en/climbing/*/route/*
// @exclude      https://www.thecrag.com/climbing/*/route/*
// @run-at       document-end
// @grant        none
// @license      MIT
// @icon         https://www.google.com/s2/favicons?domain=thecrag.com
// @downloadURL      https://update.greasyfork.org/scripts/568094/theCrag%20%E2%80%93%20Area%20-%20Cleanup.user.js
// @updateURL      https://update.greasyfork.org/scripts/568094/theCrag%20%E2%80%93%20Area%20-%20Cleanup.meta.js
// ==/UserScript==

;(function () {
  'use strict'

  /* ==================== CONFIG ==================== */

  const CONFIG = {
    removePlanYourTrip: true,
    removeShareSection: true,
    removeSponsors: true,
    autoExpandDescription: true,
    collapseEthic: true,
    hideInternalTags: true,
    hideUntickedIcons: true,
    hideSportTag: true,
    addHtmlGuideLink: true,
    fixMobileOverflow: true,
    addNavigationArrows: true,
    sunShadeMarker: true,
    sunShade24h: true,
    routeListIcons: true,
    streamlineHeader: true,
    addAreaCount: true
  }

  /* ==================== HELPERS ==================== */

  function $ (sel, root) {
    return (root || document).querySelector(sel)
  }

  function $all (sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel))
  }

  /* ==================== FIX MOBILE OVERFLOW ==================== */

  function fixMobileOverflow () {
    if (!CONFIG.fixMobileOverflow) return

    if ($('#custom-overflow-fix')) return

    const style = document.createElement('style')
    style.id = 'custom-overflow-fix'
    style.textContent = `
      /* 1. Prevent root level horizontal scrolling */
      html, body {
        max-width: 100vw !important;
        overflow-x: hidden !important;
      }

      /* 2. Constrain the route containers */
      .route, .topo-row {
        max-width: 100vw !important;
        box-sizing: border-box !important;
      }

      /* 3. Convert margin to padding on the description container so
            it doesn't push its 100% width out of bounds */
      .route .markdown.desc {
        margin-left: 0 !important;
        margin-right: 0 !important;
        padding-left: 20px !important; /* Keeps the visual indent */
        padding-right: 8px !important;
        width: 100% !important;
        max-width: 100% !important;
        box-sizing: border-box !important;
      }

      /* 4. Aggressive wrap on the text elements inside */
      .route .markdown.desc p,
      .route .markdown.desc div {
        width: 100% !important;
        max-width: 100% !important;
        margin-left: 0 !important;
        margin-right: 0 !important;
        box-sizing: border-box !important;
        white-space: normal !important;
        overflow-wrap: anywhere !important;
        word-break: break-word !important;
      }

      /* 5. Keep the equip/bolter info constrained */
      .route .text-right,
      .route [style*="float: right"],
      .route [style*="text-align: right"] {
        float: none !important;
        display: block !important;
        text-align: right !important;
        width: 100% !important;
        padding-right: 15px !important;
        box-sizing: border-box !important;
      }
    `
    document.head.appendChild(style)
  }

  /* ==================== SUN/SHADE SWITCH MARKER ==================== */

  // The sun/shade bar (supporter feature) only shows coloured slices and the
  // "08 AM / 06 PM" range. Replace the range labels with a small triangle and
  // the time of the main sun<->shade switch of the day. Exact times come from
  // the (pre-rendered) Sun Shade modal's summary list.
  const SUNSHADE_IGNORE_LAST_MIN = 90 // switches this close to the end of the bar are irrelevant (sun is going down)
  const SUNSHADE_IGNORE_FIRST_MIN = 30 // same at the start of the bar (sun just came up)

  // "02:16 PM", "14:16", "08 AM", "18" -> minutes since midnight
  function parseClock (str) {
    const m = /(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?/i.exec(str || '')
    if (!m) return null
    let h = parseInt(m[1], 10)
    const min = m[2] ? parseInt(m[2], 10) : 0
    if (m[3]) h = (h % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0)
    return h * 60 + min
  }

  function fmt24 (min) {
    const h = Math.floor(min / 60)
    const m = Math.round(min % 60)
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0')
  }

  function addSunShadeMarker () {
    if (!CONFIG.sunShadeMarker) return

    const target = $('#sun-shade-chart-target')
    if (!target || $('.tc-sunshade-marker', target)) return

    const labels = $all('.day_times span', target)
    const modal = $('#sun-shade-chart_modal')
    if (labels.length < 2 || !modal) return

    const barStart = parseClock(labels[0].textContent)
    const barEnd = parseClock(labels[labels.length - 1].textContent)
    if (barStart === null || barEnd === null || barEnd <= barStart) return

    // Intervals: [{ sunny, start, end }]
    const intervals = $all('li.shady, li.sunny', modal)
      .filter(li => $('.marker', li))
      .map(li => {
        const times = li.textContent.match(/\d{1,2}:\d{2}\s*(?:AM|PM)?/gi) || []
        return {
          sunny: li.classList.contains('sunny'),
          start: parseClock(times[0]),
          end: parseClock(times[1])
        }
      })
      .filter(i => i.start !== null && i.end !== null)
    if (intervals.length < 2) return

    // Candidate switches: boundary between two intervals, not right at the start or end of the bar
    const candidates = []
    for (let i = 1; i < intervals.length; i++) {
      const prev = intervals[i - 1]
      const next = intervals[i]
      if (prev.sunny === next.sunny) continue
      if (next.start > barEnd - SUNSHADE_IGNORE_LAST_MIN) continue
      if (next.start < barStart + SUNSHADE_IGNORE_FIRST_MIN) continue
      candidates.push({
        time: next.start,
        toSun: next.sunny,
        weight: Math.max(prev.end - prev.start, next.end - next.start)
      })
    }
    if (!candidates.length) return
    candidates.sort((a, b) => b.weight - a.weight)
    const sw = candidates[0]

    if (!$('#tc-sunshade-styles')) {
      const style = document.createElement('style')
      style.id = 'tc-sunshade-styles'
      style.textContent = `
        .day_times.tc-sunshade-has-marker { position: relative; }
        .day_times.tc-sunshade-has-marker > span { visibility: hidden; }
        .tc-sunshade-marker {
          position: absolute; top: 2px; left: 0; right: 0; height: 24px;
          font-size: 12px; line-height: 1.2; pointer-events: none;
        }
        .tc-sunshade-marker::before {
          content: ''; position: absolute; top: 0; left: var(--tc-pos);
          transform: translateX(-50%); width: 0; height: 0;
          border-left: 5px solid transparent; border-right: 5px solid transparent;
          border-bottom: 6px solid currentColor;
        }
        .tc-sunshade-marker > span {
          position: absolute; top: 8px; white-space: nowrap;
          transform: translateX(-50%);
          /* centred under the triangle, but kept inside the bar (label is ~34px wide) */
          left: clamp(17px, var(--tc-pos), calc(100% - 17px));
        }
      `
      document.head.appendChild(style)
    }

    const pct = Math.min(100, Math.max(0, ((sw.time - barStart) / (barEnd - barStart)) * 100))
    const dayTimes = labels[0].parentElement
    dayTimes.classList.add('tc-sunshade-has-marker')
    dayTimes.title = fmt24(barStart) + '–' + fmt24(barEnd)

    const marker = document.createElement('div')
    marker.className = 'tc-sunshade-marker'
    marker.style.setProperty('--tc-pos', pct + '%')
    marker.title = (sw.toSun ? 'Sun from ' : 'Shade from ') + fmt24(sw.time)
    const label = document.createElement('span')
    label.textContent = fmt24(sw.time)
    marker.appendChild(label)
    dayTimes.appendChild(marker)
  }

  /* ==================== SUN/SHADE MODAL 24H TIMES ==================== */

  // Rewrite the modal's "02:16 PM" times to "14:16". The site re-renders the
  // slider output, summary and table on every interaction, so keep observing.
  const TIME_12H_RE = /\b(\d{1,2}):(\d{2})\s*(?:AM|PM)\b/gi
  let sunShadeTimesWatched = false

  function rewriteTimes (root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    let node
    while ((node = walker.nextNode())) {
      const next = node.nodeValue.replace(TIME_12H_RE, t => fmt24(parseClock(t)))
      if (next !== node.nodeValue) node.nodeValue = next
    }
  }

  function convertSunShadeTimes () {
    if (!CONFIG.sunShade24h || sunShadeTimesWatched) return
    sunShadeTimesWatched = true

    function watchModal () {
      const modal = $('#sun-shade-chart_modal')
      if (!modal || modal.dataset.tc24hWatched) return
      modal.dataset.tc24hWatched = '1'
      rewriteTimes(modal)
      new MutationObserver(() => rewriteTimes(modal)).observe(modal, {
        childList: true,
        subtree: true,
        characterData: true
      })
    }

    watchModal()
    // The modal can be injected lazily when it is first opened
    new MutationObserver(watchModal).observe(document.body, { childList: true, subtree: true })
  }

  /* ==================== PREV/NEXT ARROWS ==================== */

  // Same arrows as on route pages (see Route - Cleanup), for crags/sectors.
  function addNavigationArrows () {
    if (!CONFIG.addNavigationArrows) return
    if ($('.tc-route-nav-li')) return

    const prevLink = $("a[rel='prev']")
    const nextLink = $("a[rel='next']")
    if (!prevLink && !nextLink) return

    const statsUl = $('.headline__guts ul.stats')
    if (!statsUl) return

    if (!$('#tc-nav-styles')) {
      const style = document.createElement('style')
      style.id = 'tc-nav-styles'
      style.textContent = `
        .tc-route-nav-li { display: inline-flex; align-items: center; }
        .tc-route-nav-li a {
          font-weight: bold; font-size: 20px; text-decoration: none;
          padding: 10px; opacity: 0.75; color: inherit;
          transition: opacity 0.15s ease; display: inline-block;
        }
        .tc-route-nav-li a:hover { opacity: 1; }
        @media (max-width: 767px) {
          .headline__guts ul.stats { position: relative; padding-left: 38px !important; padding-right: 38px !important; }
          .tc-route-nav-li { display: contents !important; }
          .tc-route-nav-li a {
            position: absolute; top: 0; bottom: 0; width: 30px;
            display: flex; align-items: center; justify-content: center;
            padding: 0 !important; font-size: 22px !important; line-height: 1;
            background: rgba(127, 127, 127, 0.15); border-radius: 4px;
          }
          .tc-route-nav-li a.tc-nav-prev { left: 0; }
          .tc-route-nav-li a.tc-nav-next { right: 0; }
        }
      `
      document.head.appendChild(style)
    }

    const li = document.createElement('li')
    li.className = 'tc-route-nav-li'

    function arrow (link, symbol, label) {
      const a = document.createElement('a')
      a.href = link.href
      a.textContent = symbol
      a.title = label + ': ' + link.textContent.trim()
      a.className = label === 'Previous' ? 'tc-nav-prev' : 'tc-nav-next'
      return a
    }

    if (prevLink) li.appendChild(arrow(prevLink, '←', 'Previous'))
    if (nextLink) li.appendChild(arrow(nextLink, '→', 'Next'))

    statsUl.insertBefore(li, statsUl.firstElementChild)
  }

  /* ==================== ADD HTML GUIDE LINK ==================== */

  function addHtmlGuideLink () {
    if (!CONFIG.addHtmlGuideLink) return

    if ($('.custom-html-guide-link')) return

    const elements = $all('.info.iblock')
    elements.forEach(el => {
      const a = document.createElement('a')
      a.textContent = 'HTML Guide'
      a.href = window.location.href.replace(/\/$/, '') + '/guide'
      a.className = 'custom-html-guide-link'
      a.style.marginLeft = '10px'
      el.appendChild(a)
    })
  }

  /* ==================== HIDE INTERNAL ROUTE TAGS ==================== */

  function hideInternalTags () {
    if (!CONFIG.hideInternalTags) return

    const TAGS_TO_HIDE = [
      '#double_anchors',
      '#bolt_diameter_10mm',
      '#bolt_diameter_12mm',
      '#bolt_type_expansion',
      '#bolt_type_glue_in',
      '#bolt_material_bi_chrome',
      '#bolt_material_inox'
    ]

    $all('a.tags').forEach(tag => {
      const text = tag.textContent.trim()
      if (TAGS_TO_HIDE.includes(text)) {
        tag.remove()
      }
    })
  }

  /* ==================== HIDE SPECIFIC SPORT TAGS ==================== */

  function hideSportTags () {
    const sportTags = $all('span.tags.sport').filter(t => !t.closest('form#facets, .facet'))

    sportTags.forEach(tag => {
      const text = tag.textContent.trim()
      if (text === 'Deportiva' || text === 'Sport') {
        tag.remove()
      }
    })
  }

  /* ==================== PLANIFICA TU VIAJE SECTION ==================== */

  function removePlanYourTrip () {
    if (!CONFIG.removePlanYourTrip) return

    const nodeInfos = $all('.node-info')

    nodeInfos.forEach(div => {
      const h2 = div.querySelector('h2')
      if (!h2) return

      const text = h2.textContent.trim().toLowerCase()

      if (
        text.includes('planifica tu viaje') ||
        text.includes('plan your trip')
      ) {
        div.remove()
      }
    })
  }

  /* ==================== EXPAND DESCRIPTION ==================== */

  function autoExpandDescription () {
    if (!CONFIG.autoExpandDescription) return

    const expandableDiv = $('.node-info.description.expandable')

    if (expandableDiv) {
      expandableDiv.classList.remove('expandable')

      const moreBtn = expandableDiv.querySelector('.comment-more')
      if (moreBtn) {
        moreBtn.remove()
      }
    }
  }

  /* ==================== COLLAPSE ETHIC SECTION ==================== */

  // Pure CSS so there is no flash of content: the section is shown as just its
  // header while theCrag has it as `.expandable`; clicking the header still
  // toggles it (theCrag swaps the class to `.contractable`, which shows it).
  function collapseEthic () {
    if (!CONFIG.collapseEthic) return
    if (document.getElementById('tc-collapse-ethic')) return

    const style = document.createElement('style')
    style.id = 'tc-collapse-ethic'
    style.textContent = `
      .node-info.ethic.expandable > .content,
      .node-info.ethic.expandable > .comment-more { display: none !important; }
    `
    document.head.appendChild(style)
  }

  /* ==================== SHARE / SOCIAL SECTION ==================== */

  function removeShareSection () {
    if (!CONFIG.removeShareSection) return

    const shareAnchor = $('#share')
    if (shareAnchor) {
      const heading = shareAnchor.closest('h1, h2, h3, h4, h5, h6')
      if (heading) {
        let next = heading.nextElementSibling
        while (
          next &&
          (next.classList.contains('social-share') || next.tagName === 'DIV')
        ) {
          if (
            next.querySelector('.btn-social') ||
            next.classList.contains('social-share')
          ) {
            const toRemove = next
            next = next.nextElementSibling
            toRemove.remove()
          } else {
            break
          }
        }
        heading.remove()
      }
    }

    const aside = $('.regions__aside')
    if (aside) {
      $all('.social-share', aside).forEach(el => el.remove())
    }

    $all('h4, h3').forEach(h => {
      if (['compartir contenido', 'share content'].includes(h.textContent.trim().toLowerCase())) {
        h.remove()
      }
    })
  }

  /* ==================== SPONSORS ==================== */

  function removeSponsors () {
    if (!CONFIG.removeSponsors) return

    const aside = $('.regions__aside')
    if (!aside) return

    $all('.sponsor-slot, .sponsor-slot--side-panel', aside).forEach(el =>
      el.remove()
    )
  }

  /* ==================== HIDE UNTICKED ICONS ==================== */

  function hideUntickedIcons () {
    const untickedIcons = $all('.tick .tick_unticked')
    untickedIcons.forEach(icon => {
      icon.closest('.tick').innerHTML = ''
    })
  }

  /* ==================== ROUTE LIST ICONS (LENGTH / BOLTS) ==================== */

  // theCrag draws the bolt count with a black carabiner image that vanishes
  // on dark themes. Replace it, and prefix the length, with inline SVG icons
  // (currentColor) identical to the ones on the route page (Route - Cleanup).
  const SVG_ATTRS = 'class="tc-stat-ico" viewBox="0 0 24 24" aria-hidden="true"'
  const ICON_LENGTH =
    '<svg ' + SVG_ATTRS + '><rect x="4" y="3" width="6" height="18" rx="1.5"/>' +
    '<path d="M10 7H7.5M10 11H8.5M10 15H7.5M10 19H8.5"/>' +
    '<path d="M17 3v18M14.5 5.5L17 3l2.5 2.5M14.5 18.5L17 21l2.5-2.5"/></svg>'
  const ICON_BOLTS =
    '<svg ' + SVG_ATTRS + '><g transform="rotate(-45 12 12)"><path d="M2 10.8l1.5-.8H11v4H3.5L2 13.2z"/><path d="M7 10v4"/><path d="M11 11h5.5M11 13h5.5"/><path d="M15 8.5v7"/><rect x="16.5" y="9" width="3" height="6" rx=".5"/><path d="M19.5 11h2v2h-2"/></g></svg>'

  function addRouteListIcons () {
    if (!CONFIG.routeListIcons) return
    $all('span.attr').forEach(attr => {
      if (attr.dataset.tcIcons) return
      const bolts = attr.querySelector(':scope > .bolts')
      // length is the bare text before the bolts, e.g. " 25m, "
      const textNode = Array.from(attr.childNodes).find(
        n => n.nodeType === Node.TEXT_NODE && /\d\s*m\b/.test(n.textContent)
      )
      if (!bolts && !textNode) return
      attr.dataset.tcIcons = '1'

      if (bolts) {
        const clip = bolts.querySelector('.clip')
        if (clip) clip.outerHTML = ICON_BOLTS
      }
      if (textNode) {
        const m = textNode.textContent.match(/\d+(?:[.,]\d+)?\s*m\b/)
        const span = document.createElement('span')
        span.className = 'tc-stat-len'
        span.innerHTML = ICON_LENGTH + m[0].replace(/\s+/g, '')
        textNode.replaceWith(span, document.createTextNode(bolts ? ' ' : ''))
      }
    })
  }

  function injectListIconStyles () {
    if (document.getElementById('tc-list-icon-styles')) return
    const style = document.createElement('style')
    style.id = 'tc-list-icon-styles'
    style.textContent = `
      .tc-stat-ico {
        width: 1.2em; height: 1.2em; vertical-align: -0.22em; margin-right: 2px;
        fill: none; stroke: currentColor; stroke-width: 1.75;
        stroke-linecap: round; stroke-linejoin: round;
      }
      .tc-stat-len { margin-right: 6px; white-space: nowrap; }
    `
    document.head.appendChild(style)
  }

  /* ==================== STREAMLINE HEADER ==================== */

  // Heading byline: keep only "N routes" (+ HTML Guide); drop "All Sport climbing"
  // and "in sector". Stats: drop grade context, ascents get icon + pill like
  // on route pages.
  const ASCENT_ICON =
    '<svg class="tc-stat-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="4.5" r="2"/>' +
    '<path d="M9 7.500l-3.500 3 1 2.500M9 7.500l3.500 3.500 2-4M8 12l3 3-1 6M5.5 21l2.500-5"/>' +
    '<path d="M16 20c3-2 4.5-6 3.500-10M17.500 11.5l2-2 2 2"/></svg>'

  function streamlineHeader () {
    if (!CONFIG.streamlineHeader) return

    if (!$('#tc-area-header-styles')) {
      const style = document.createElement('style')
      style.id = 'tc-area-header-styles'
      style.textContent = `
        .headline__guts ul.stats a[href$="/ascents"],
        .headline__guts ul.stats a[href*="/ascents/by/"] {
          position: relative; display: inline-block; box-sizing: border-box;
          height: 18px; line-height: 16px; padding: 0 8px; margin: 0 2px;
          font-weight: 700; vertical-align: middle; border-radius: 10px;
          background: rgba(127, 127, 127, 0.15);
          border: 1px solid rgba(127, 127, 127, 0.35);
          touch-action: manipulation;
        }
        .headline__guts ul.stats a[href$="/ascents"]::after,
        .headline__guts ul.stats a[href*="/ascents/by/"]::after {
          content: ''; position: absolute; top: -9px; bottom: -9px; left: -6px; right: -6px;
        }
        .headline__guts ul.stats li:not(.tc-route-nav-li) {
          display: inline-flex !important; align-items: center; vertical-align: middle;
          margin-top: 0 !important; margin-bottom: 0 !important;
        }
        .headline__guts ul.stats li > strong {
          display: inline-flex; align-items: center; margin-right: 4px;
        }
        .headline__guts ul.stats li > strong .tc-stat-ico { vertical-align: middle; margin-right: 4px; }
        @media (max-width: 767px) {
          .headline__guts ul.stats li > strong .tc-stat-lbl { display: none; }
        }
      `
      document.head.appendChild(style)
    }

    // Byline: remove loose text ("Todos Escalada deportiva", "en") and the type link
    const byline = $('h1 .heading__byline')
    if (byline) {
      const info = $('.info', byline)
      ;[byline, info].forEach(el => {
        if (!el) return
        Array.prototype.slice.call(el.childNodes).forEach(n => {
          if (n.nodeType === 3 && n.textContent.trim()) n.remove()
        })
      })
      $all('a[href*="/areatypes"]', byline).forEach(a => a.remove())
    }

    const statsUl = $('.headline__guts ul.stats')
    if (!statsUl) return
    $all('li', statsUl).forEach(li => {
      const strong = $('strong', li)
      if (!strong || strong.dataset.tcIcon) return
      const label = strong.textContent.trim().toLowerCase()
      if (label.includes('contexto de grado') || label.includes('grade context')) {
        li.style.setProperty('display', 'none', 'important')
      } else if (label === 'ascensiones:' || label === 'ascents:') {
        strong.dataset.tcIcon = 'ascents'
        strong.title = strong.textContent.trim().replace(/:$/, '')
        strong.innerHTML = ASCENT_ICON + '<span class="tc-stat-lbl">' + strong.textContent.trim() + '</span>'
      }
    })
  }

  /* ==================== AREA COUNT ==================== */

  // "606 routes  36 areas" in the heading. The count comes from the areas list
  // itself, so it includes nested sectors and matches the page it links to.
  let areaCountRequested = false

  function addAreaCount () {
    if (!CONFIG.addAreaCount || areaCountRequested) return

    const routesLink = $('h1 .heading__byline .info a[href$="/routes"]')
    const nid = document.body.dataset.nid
    if (!routesLink || !nid) return
    // the side menu shows whether there are sub areas at all; skip the
    // request for single crags
    const current = $('li.selected > a[data-nid="' + nid + '"]')
    if (!current || !$(':scope > ul > li > a[data-nid]', current.parentElement)) return
    areaCountRequested = true

    const href = routesLink.getAttribute('href').replace(/\/routes$/, '/areas')
    fetch(href)
      .then(res => (res.ok ? res.text() : ''))
      .then(html => {
        // "Mostrando los 16 zonas", "Showing 1 - 30 out of 36 areas",
        // "Mostrando 1 - 30 de más de 10,000 zonas"
        const text = new DOMParser()
          .parseFromString(html, 'text/html')
          .body.textContent.replace(/\s+/g, ' ')
        const sentence = /(?:Mostrando|Showing) [^:!?]{0,50}?\d (zonas?|areas?)\b/.exec(text)
        if (!sentence) return
        const count = sentence[0].match(/\d[\d.,]*(?= (?:zonas?|areas?)$)/)[0]
        const more = /más de|more than/.test(sentence[0]) ? '+' : ''

        const link = document.createElement('a')
        link.href = href
        link.style.marginLeft = '10px'
        link.innerHTML = '<i class="icon-sitemap"></i> '
        link.append(count + more + ' ' + sentence[1])
        routesLink.after(link)
      })
      .catch(() => {})
  }

  /* ==================== RUN ==================== */

  function init () {
    injectListIconStyles()
    fixMobileOverflow()
    hideInternalTags()
    hideSportTags()
    removePlanYourTrip()
    autoExpandDescription()
    collapseEthic()
    removeShareSection()
    removeSponsors()
    hideUntickedIcons()
    addHtmlGuideLink()
    addNavigationArrows()
    addSunShadeMarker()
    convertSunShadeTimes()
    addRouteListIcons()
    streamlineHeader()
    addAreaCount()
  }

  init()
  // Re-run after 1s for elements loaded via AJAX
  setTimeout(init, 1000)
})()