// ==UserScript==
// @name          theCrag - Dashboard - Cleanup
// @author        killakalle
// @namespace     https://github.com/killakalle/userscripts
// @version       1.5.2
// @description   Removes unnecessary stuff from the dashboard, hides "favorite" and list events, cleans up tick items, shortens ascent and edit headlines ("Name escaló en Crag", "Name actualizó Crag"), and highlights classic routes.
// @match         https://www.thecrag.com/
// @match         https://www.thecrag.com/dashboard
// @match         https://www.thecrag.com/es/escalar/*
// @match         https://www.thecrag.com/climbing/*
// @exclude       https://www.thecrag.com/es/escalar/*route*
// @license       MIT
// @icon          https://www.google.com/s2/favicons?domain=thecrag.com
// @downloadURL   https://update.greasyfork.org/scripts/569070/theCrag%20-%20Dashboard%20Cleanup.user.js
// @updateURL     https://update.greasyfork.org/scripts/569070/theCrag%20-%20Dashboard%20Cleanup.meta.js
// ==/UserScript==

;(function () {
  'use strict'

  /* ==================== CONFIG ==================== */
  const CONFIG = {
    hideStaticElements: true,
    hideFavoriteEvents: true,
    hideListEvents: true,
    cleanTickItems: true,
    shortenAscentHeadlines: true,
    highlightClassicTags: true
  }

  /* ==================== 1. STATIC UI & EVENTS ==================== */
  const hideElements = () => {
    if (CONFIG.hideStaticElements) {
      const staticSelectors = [
        '.regions__prominent',
        '.sponsor-media-container',
        "a[href='#sponsors']"
      ]
      staticSelectors.forEach(sel => {
        document
          .querySelectorAll(sel)
          .forEach(el => (el.style.display = 'none'))
      })

      // Target the specific grade-convert header text only
      const gc = document.querySelector('.grade-convert')
      if (gc) {
        if (gc.querySelector('h3'))
          gc.querySelector('h3').style.display = 'none'
        if (gc.querySelector('p')) gc.querySelector('p').style.display = 'none'
      }
    }

    // New logic to hide "Added to Favorites" events from the feed
    if (CONFIG.hideFavoriteEvents) {
      document.querySelectorAll('.event').forEach(event => {
        // Check if the event contains the heart icon container
        if (event.querySelector('.event-favorite')) {
          event.style.display = 'none'
        }
      })
    }

    // "X added an item to the list Y in Z" events: no interest
    if (CONFIG.hideListEvents) {
      document.querySelectorAll('.event').forEach(event => {
        if (
          event.querySelector(
            'p.event-tagline > a[href*="/lista/"], p.event-tagline > a[href*="/list/"]'
          ) &&
          !event.querySelector('.tick-item')
        ) {
          event.style.display = 'none'
        }
      })
    }
  }

  /* Hiding the bolts leaves the separator before it dangling ("15m,").
     If nothing visible follows the hidden element, strip that trailing comma. */
  const trimCommaBeforeHidden = el => {
    for (let n = el.nextSibling; n; n = n.nextSibling) {
      const hidden = n.nodeType === Node.ELEMENT_NODE && n.style.display === 'none'
      if (!hidden && n.textContent.trim()) return
    }
    // last non-empty text node before the element, searching backwards
    const lastText = node => {
      if (node.nodeType === Node.TEXT_NODE)
        return node.textContent.trim() ? node : null
      for (let c = node.lastChild; c; c = c.previousSibling) {
        const t = lastText(c)
        if (t) return t
      }
      return null
    }
    for (let p = el.previousSibling; p; p = p.previousSibling) {
      const t = lastText(p)
      if (!t) continue
      t.textContent = t.textContent.replace(/,\s*$/, '')
      return
    }
  }

  /* ==================== 2. TICK ITEM CLEANUP ==================== */
  const cleanTickItems = () => {
    if (!CONFIG.cleanTickItems) return

    const tickItems = document.querySelectorAll('.tick-item')

    tickItems.forEach(item => {
      item.querySelectorAll('span[class*="sport"]').forEach(tag => {
        tag.style.setProperty('display', 'none', 'important')
      })

      item.querySelectorAll('span.bolts').forEach(bolt => {
        bolt.style.setProperty('display', 'none', 'important')
        trimCommaBeforeHidden(bolt)
      })

      const mainP = item.querySelector('p')
      if (mainP && mainP.style.display === 'none') {
        mainP.style.display = 'block'
      }
    })

    document.querySelectorAll('.event-tagline').forEach(tagline => {
      if (tagline.style.display === 'none') {
        tagline.style.display = 'block'
      }
    })
  }

  /* ==================== 2b. SHORT ASCENT HEADLINES ==================== */
  /* "Mara encadenó una vía a vista y escaló 2 vías más en Algímia y ha
     mencionado Echedey." -> "Mara escaló en Algímia." The ticked routes
     below already say the rest. Edit events get the same treatment:
     "Dominik editó algunas zonas y una vía en Alto Mijares y ha mencionado
     Nicky y Mirko." -> "Dominik actualizó Alto Mijares." Everything else
     (list adds, "actualizó…") is left alone. */
  const VERBS_BY_LANG = {
    es: { climb: 'escaló en', edit: 'actualizó', editRe: /^\s*editó(?=\s|$)/ },
    en: { climb: 'climbed at', edit: 'updated', editRe: /^\s*edited(?=\s|$)/ }
  }

  const shortenAscentHeadlines = () => {
    if (!CONFIG.shortenAscentHeadlines) return
    const verbs = VERBS_BY_LANG[document.documentElement.lang] || VERBS_BY_LANG.en

    document.querySelectorAll('p.event-tagline').forEach(p => {
      if (p.dataset.shortened) return

      const climber = p.querySelector(':scope > .climber')
      if (!climber) return

      // ascent events list ticks next to the tagline; edit events say so
      const box = p.closest('.event')
      let verb = null
      if (box && box.querySelector('.tick-item')) verb = verbs.climb
      else if (
        climber.nextSibling &&
        verbs.editRe.test(climber.nextSibling.textContent)
      )
        verb = verbs.edit
      if (!verb) return

      // crag links carry a breadcrumb title ("World › Europe › Spain …")
      const crags = [...p.querySelectorAll(':scope > a')].filter(a =>
        (a.getAttribute('title') || '').includes('›')
      )
      if (!crags.length) return

      // keep: climber, crag link(s), and everything from the first "•" /
      // event-* element onwards (CPR, karma, time)
      const keep = new Set([climber, ...crags])
      let tailStart = null
      for (let n = crags[crags.length - 1].nextSibling; n; n = n.nextSibling) {
        const isEvent =
          n.nodeType === Node.ELEMENT_NODE && /\bevent-/.test(n.className)
        const hasBullet =
          n.nodeType === Node.TEXT_NODE && n.textContent.includes('•')
        if (isEvent || hasBullet) {
          tailStart = n
          break
        }
      }

      for (const n of [...p.childNodes]) {
        if (keep.has(n)) continue
        if (n === tailStart) break
        n.remove()
      }

      // rebuild the sentence around the kept nodes
      const sep = document.createTextNode(` ${verb} `)
      climber.after(sep)
      crags.forEach((a, i) => {
        if (i > 0) a.before(document.createTextNode(', '))
      })
      const last = crags[crags.length - 1]
      if (tailStart && tailStart.nodeType === Node.TEXT_NODE) {
        const t = tailStart.textContent
        tailStart.textContent = '. ' + t.slice(t.indexOf('•'))
      } else {
        last.after(document.createTextNode('. '))
      }
      p.dataset.shortened = 'true'
    })
  }

  /* ==================== 3. TAG HIGHLIGHTING ==================== */
  const highlightTags = node => {
    if (!CONFIG.highlightClassicTags) return

    const targets = node.classList?.contains('tick-item')
      ? [node]
      : node.querySelectorAll('.tick-item')

    targets.forEach(item => {
      const spans = item.querySelectorAll('.iblock span')
      spans.forEach(span => {
        const text = span.textContent.trim()

        if (text === 'Clásico' || text === 'Megaclásica') {
          if (span.dataset.clasicoProcessed) return
          span.dataset.clasicoProcessed = 'true'

          Object.assign(span.style, {
            padding: '1px 6px',
            borderRadius: '8px',
            fontWeight: '600',
            fontSize: '0.85em',
            display: 'inline-block',
            lineHeight: '1.2',
            color: '#155724',
            backgroundColor: text === 'Clásico' ? '#d4edda' : '#c3e6cb'
          })
        }
      })
    })
  }

  /* ==================== RUN & OBSERVE ==================== */

  const runAll = (root = document) => {
    hideElements()
    cleanTickItems()
    shortenAscentHeadlines()
    highlightTags(root)
  }

  runAll()

  const observer = new MutationObserver(mutations => {
    let shouldRunCleaners = false

    mutations.forEach(mutation => {
      mutation.addedNodes.forEach(node => {
        if (node.nodeType === 1) {
          shouldRunCleaners = true
          highlightTags(node)
        }
      })
    })

    if (shouldRunCleaners) {
      hideElements()
      cleanTickItems()
      shortenAscentHeadlines()
    }
  })

  observer.observe(document.body, {
    childList: true,
    subtree: true
  })
})()
