// ==UserScript==
// @name          theCrag - Dashboard - Cleanup
// @author        killakalle
// @namespace     https://github.com/killakalle/userscripts
// @version       1.9.3
// @description   Removes unnecessary stuff from the dashboard, hides "favorite" and list events, cleans up tick items, collects "con X, Y" mentions at the end of each log, moves the comment buttons into their menus, shortens ascent and edit headlines ("Name escaló en Crag", "Name actualizó Crag"), and highlights classic routes.
// @match         https://www.thecrag.com/
// @match         https://www.thecrag.com/dashboard
// @match         https://www.thecrag.com/es/escalar/*
// @match         https://www.thecrag.com/climbing/*
// @match         https://www.thecrag.com/en/climbing/*
// @exclude       https://www.thecrag.com/es/escalar/*route*
// @exclude       https://www.thecrag.com/climbing/*route*
// @exclude       https://www.thecrag.com/en/climbing/*route*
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
    sortByLogOrder: true,
    gradeSuggestionTags: true,
    collectWithMentions: true,
    hideCommentButtons: true,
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
      item.querySelectorAll('span[class*="sport"], span.tags.boulder').forEach(tag => {
        tag.style.setProperty('display', 'none', 'important')
      })

      item.querySelectorAll('span.bolts').forEach(bolt => {
        bolt.style.setProperty('display', 'none', 'important')
        trimCommaBeforeHidden(bolt)
      })

      // .attr (length, bolts) floats right; mid-line it drops below the
      // route name when the line wraps (mobile), so float it from the start
      item.querySelectorAll('p > span.attr').forEach(attr => {
        if (!attr.textContent.trim() || !attr.parentElement) return
        const p = attr.parentElement
        if (p.firstElementChild !== attr) p.prepend(attr)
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


  /* ==================== 2-. LOG ORDER ==================== */
  /* theCrag lists a session's ticks strongest first. Ascent ids grow with
     creation time, so ascending id = the order they were logged/climbed. */
  const sortByLogOrder = () => {
    if (!CONFIG.sortByLogOrder) return
    document.querySelectorAll('.event-details').forEach(details => {
      if (details.dataset.logSorted) return
      const items = [...details.querySelectorAll(':scope > .event-item[data-ascent-id]')]
      if (items.length < 2) return
      details.dataset.logSorted = 'true'
      const sorted = [...items].sort((a, b) => {
        const x = BigInt(a.dataset.ascentId)
        const y = BigInt(b.dataset.ascentId)
        return x < y ? -1 : x > y ? 1 : 0
      })
      const anchor = document.createComment('')
      items[items.length - 1].after(anchor)
      sorted.forEach(i => anchor.before(i))
      anchor.remove()
    })
  }

  /* ==================== 2a. COLLECT "con X, Y" MENTIONS ==================== */
  /* Every ticked route repeats "— con Tina, Javi." (or "— with ..." inside
     the comment). Strip it from each route and list the distinct partners
     once at the end of the whole log. */
  const WITH_RE = /^\s*[—–-]\s*(con|with)\s+/i

  // split a "con ..." node list into comma-separated items (links stay links)
  const parseWithItems = nodes => {
    const items = []
    let cur = []
    const flush = () => {
      if (cur.some(n => n.textContent.trim())) items.push(cur)
      cur = []
    }
    nodes.forEach(n => {
      if (n.nodeType === Node.TEXT_NODE) {
        n.textContent.split(',').forEach((part, i) => {
          if (i > 0) flush()
          if (part) cur.push(document.createTextNode(part))
        })
      } else cur.push(n.cloneNode(true))
    })
    flush()
    return items
  }

  const takeWith = span => {
    // drop the leading "— con " from the first text node
    const nodes = [...span.childNodes].map(n => n.cloneNode(true))
    if (nodes[0] && nodes[0].nodeType === Node.TEXT_NODE)
      nodes[0].textContent = nodes[0].textContent.replace(WITH_RE, '')
    const last = nodes[nodes.length - 1]
    if (last && last.nodeType === Node.TEXT_NODE)
      last.textContent = last.textContent.replace(/[.\s]+$/, '')
    return parseWithItems(nodes)
  }

  const collectWithMentions = () => {
    if (!CONFIG.collectWithMentions) return
    const word = document.documentElement.lang === 'es' ? 'con' : 'with'

    document.querySelectorAll('.event').forEach(event => {
      if (event.dataset.withCollected) return
      const details = event.querySelector('.event-details')
      if (!details || !event.querySelector('.tick-item')) return

      const found = []
      // in the tick line: <span class="iblock"> — con <a>..</a>, x.</span>
      event.querySelectorAll('.tick-item p span.iblock').forEach(span => {
        if (!WITH_RE.test(span.textContent)) return
        found.push(...takeWith(span))
        span.remove()
      })
      // in the comment: <p>Text <span> — with <a>..</a>, x</span></p>
      event.querySelectorAll('.event-inset p > span').forEach(span => {
        if (!WITH_RE.test(span.textContent)) return
        found.push(...takeWith(span))
        const p = span.parentElement
        span.remove()
        if (!p.textContent.trim()) {
          const inset = p.closest('.event-inset')
          if (inset) inset.remove()
        } else {
          // the text before it ended with a dangling "—"-free sentence; trim spaces
          const t = p.lastChild
          if (t && t.nodeType === Node.TEXT_NODE)
            t.textContent = t.textContent.replace(/\s+$/, '')
        }
      })
      event.dataset.withCollected = 'true'
      if (!found.length) return

      const seen = new Set()
      const unique = found.filter(nodes => {
        const key = nodes.map(n => n.textContent).join('').trim().toLowerCase()
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })

      const inset = document.createElement('div')
      inset.className = 'event-inset'
      const p = document.createElement('p')
      p.append(word + ' ')
      unique.forEach((nodes, i) => {
        if (i > 0) p.append(', ')
        nodes.forEach((n, j) => {
          if (n.nodeType === Node.TEXT_NODE)
            n.textContent = j === 0 ? n.textContent.trimStart() : n.textContent
          p.append(n)
        })
      })
      p.append('.')
      inset.append(p)
      details.append(inset)
    })
  }

  /* ==================== 2c. COMMENT BUTTONS -> MENU ==================== */
  /* The standalone comment buttons are redundant: every dropdown already has
     "Comentar esta ascensión" / "Comentar este evento". */
  const injectCommentButtonCss = () => {
    if (!CONFIG.hideCommentButtons || document.getElementById('dc-hide-comment-btns'))
      return
    const style = document.createElement('style')
    style.id = 'dc-hide-comment-btns'
    style.textContent = `
      .tick-menu .btn-group > a.btn.fn-comment,
      .event-why .btn-group > a.btn.fn-comment { display: none !important; }
      .tick-menu .btn-group > a.btn-toggle,
      .event-why .btn-group > a.btn-toggle { border-radius: 3px !important; }
    `
    document.head.appendChild(style)
  }

  /* ==================== 2d. UPGRADE / DOWNGRADE TAGS ==================== */
  /* "— Grado sugerido 7a+" -> a coloured "▲ 7a+" (harder than the grade
     shown) or "▼ 6b" (easier) pill, tinted to match Cerulean Tide. */
  const gradeKey = g => {
    const m = /^(\d{1,2})([abc])?(\+)?$/i.exec(g.trim())
    if (!m) return null
    return +m[1] * 100 + (m[2] ? 'abc'.indexOf(m[2].toLowerCase()) * 10 : 0) + (m[3] ? 5 : 0)
  }

  const SUGGEST_RE = /^\s*[—–-]\s*(grado sugerido|suggested grade)/i

  const injectGradeTagCss = () => {
    if (!CONFIG.gradeSuggestionTags || document.getElementById('dc-grade-tags')) return
    const style = document.createElement('style')
    style.id = 'dc-grade-tags'
    style.textContent = `
      .dc-gradetag {
        display: inline-block;
        margin-left: 6px;
        padding: 1px 7px;
        border-radius: 3px;
        font-size: 0.8em;
        font-weight: 700;
        line-height: 1.3;
        letter-spacing: 0.02em;
        color: #00111c;
        vertical-align: 1px;
        cursor: help;
      }
      .dc-gradetag--up { background: #e8825a; }
      .dc-gradetag--down { background: #409496; }
    `
    document.head.appendChild(style)
  }

  const tagGradeSuggestions = () => {
    if (!CONFIG.gradeSuggestionTags) return
    document.querySelectorAll('.tick-item p').forEach(p => {
      if (p.dataset.gradeTagged) return
      const block = [...p.querySelectorAll(':scope > span.iblock')].find(b =>
        SUGGEST_RE.test(b.textContent)
      )
      if (!block) return
      p.dataset.gradeTagged = 'true'
      const sugEl = block.querySelector('span[class*="gb"]')
      const ownEl = p.querySelector(':scope > span[class*="gb"]')
      if (!sugEl || !ownEl) return
      const a = gradeKey(ownEl.textContent)
      const b = gradeKey(sugEl.textContent)
      if (a === null || b === null || a === b) return

      const up = b > a
      const tag = document.createElement('span')
      tag.className = 'dc-gradetag ' + (up ? 'dc-gradetag--up' : 'dc-gradetag--down')
      tag.textContent = (up ? '▲ ' : '▼ ') + sugEl.textContent.trim()
      const es = document.documentElement.lang === 'es'
      tag.title = es
        ? `Grado sugerido: ${sugEl.textContent.trim()} (${up ? 'más duro' : 'más fácil'})`
        : `Suggested grade: ${sugEl.textContent.trim()} (${up ? 'harder' : 'easier'})`
      block.replaceWith(tag)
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
    es: { climb: 'escaló en', edit: 'actualizó', editRe: /^\s*(editó|actualizó)(?=\s|$)/ },
    en: { climb: 'climbed at', edit: 'updated', editRe: /^\s*(edited|updated)(?=\s|$)/ }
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

      // edit events: no "discutió" in the tail (the change list stays)
      if (verb === verbs.edit) {
        const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT)
        for (let t = walker.nextNode(); t; t = walker.nextNode())
          t.textContent = t.textContent.replace(/\b(discutió|discussed)\s*/, '')
      }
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
    sortByLogOrder()
    collectWithMentions()
    injectCommentButtonCss()
    injectGradeTagCss()
    tagGradeSuggestions()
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
      sortByLogOrder()
      collectWithMentions()
      tagGradeSuggestions()
      shortenAscentHeadlines()
    }
  })

  observer.observe(document.body, {
    childList: true,
    subtree: true
  })
})()
