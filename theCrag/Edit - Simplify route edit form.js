// ==UserScript==
// @name         theCrag – Edit - Simplify route edit form
// @namespace    https://github.com/killakalle/userscripts
// @version      1.0.0
// @description  Simplify the route edit / bulk edit form: hide rarely used fields (alias, gear style, grade context, your rating/grade, pitches, flags, lat/long, history, structured tags) behind an "All fields" toggle, tighten the layout, and move rock type tags to the end of the character tag dropdown
// @author       killakalle
// @match        https://www.thecrag.com/CIDS/cgi-bin/cids.cgi*
// @run-at       document-end
// @grant        none
// @license      MIT
// @icon         https://www.google.com/s2/favicons?domain=thecrag.com
// @downloadURL  https://update.greasyfork.org/scripts/611475/theCrag%20%E2%80%93%20Edit%20-%20Simplify%20route%20edit%20form.user.js
// @updateURL    https://update.greasyfork.org/scripts/611475/theCrag%20%E2%80%93%20Edit%20-%20Simplify%20route%20edit%20form.meta.js
// ==/UserScript==

;(function () {
  'use strict'

  /* ==================== CONFIG ==================== */

  const CONFIG = {
    hideRareFields: true,
    compactLayout: true,
    moveRockTagsLast: true,
    // Tag ids of the root rock type tags (first option of each "Rock type - …" group).
    // Language independent; the label regex below is only a fallback.
    rockRootTagIds: ['198052699', '198052741', '198052771', '1213252032', '703863795'],
    rockGroupLabelRegex: /tipo de roca|rock type|gesteinsart|type de roche|tipo di roccia|tipo de rocha|bergart|steensoort|rodzaj skały|тип породы/i
  }

  // Elements to hide, as [selector, how to get from the match to the element to hide].
  // Per-route fields are found by their (language independent) input names.
  const CLOSEST = (sel) => (el) => el.closest(sel)
  const SELF = (el) => el
  const HIDE_RULES = [
    ['.input-akalist', (el) => [el.previousElementSibling, el]],
    ['[name^="D:GearStyle-"]', CLOSEST('.bulkedit-row')],
    ['[name^="D:Context-"]', CLOSEST('.bulkedit-control')],
    ['[name^="D:Stars-"]', CLOSEST('.bulkedit-control')],
    ['[name^="D:GradeText-"]', CLOSEST('.bulkedit-control')],
    ['[name^="D:Pitches-"]', CLOSEST('.bulkedit-control')],
    ['.update-route .input-flags', CLOSEST('.bulkedit-control')],
    ['[name^="D:Lat-"]', CLOSEST('.iblock:not(.bulkedit-control)')],
    ['.update-route .history-wrapper', SELF],
    ['.update-route select.taggable', CLOSEST('tr')],
    // "common values for all routes" panel: no input names, so use its structure
    ['.bulkedit-common__fields > .bulkedit-control:nth-child(1)', SELF], // gear style
    ['.bulkedit-common__fields > .bulkedit-control:nth-child(2)', SELF], // grade context
    ['.bulkedit-common__fields > .bulkedit-control:nth-child(4)', SELF], // pitches
    ['.bulkedit-common .input-flags', CLOSEST('.bulkedit-control')],
    ['.bulkedit-common__history', SELF],
    ['.bulkedit-common__tags', SELF]
  ]

  const TEXT = document.documentElement.lang.startsWith('es')
    ? { toggle: 'Todos los campos' }
    : { toggle: 'All fields' }

  const EXTRA = 'ef-extra'
  const SHOW_ALL = 'ef-show-all'
  const DONE = 'efDone'
  const ROCK_DONE = 'rockTagsLast'

  /* ==================== HELPERS ==================== */

  const $ = (sel, root = document) => root.querySelector(sel)
  const $all = (sel, root = document) => Array.from(root.querySelectorAll(sel))

  /* ==================== STYLES ==================== */

  const css = `
    html:not(.${SHOW_ALL}) .${EXTRA} { display: none !important; }
    #ef-bar { margin: 4px 0 8px; }
    #ef-bar .ef-toggle { white-space: nowrap; }
    #ef-bar .ef-toggle .caret { margin-left: 4px; vertical-align: middle; }
    ${
      CONFIG.compactLayout
        ? `
    /* Compact route block: name + grade on the left, length / bolts on the right */
    html:not(.${SHOW_ALL}) .update-route h3:first-of-type { display: none; }
    html:not(.${SHOW_ALL}) .update-route table td.left-column { width: auto; min-width: 0; padding-right: 12px; }
    html:not(.${SHOW_ALL}) .update-route .bulkedit-row { margin-bottom: 2px; }
    html:not(.${SHOW_ALL}) .update-route .bulkedit-control { margin: 0 10px 0 0; }
    html:not(.${SHOW_ALL}) .bulkedit-common__fields .bulkedit-control { margin-right: 10px; }
    html:not(.${SHOW_ALL}) .update-route .input-nodename input[type="text"] { margin-bottom: 4px; }
    html:not(.${SHOW_ALL}) .update-route .update-path { margin-bottom: 2px; }
    html:not(.${SHOW_ALL}) .update-route .beta-cell { margin-top: 4px; }
    `
        : ''
    }
  `
  const style = document.createElement('style')
  style.textContent = css
  document.head.appendChild(style)

  /* ==================== HIDE RARE FIELDS ==================== */

  function markExtras (root = document) {
    HIDE_RULES.forEach(([selector, pick]) => {
      $all(selector, root).forEach((el) => {
        if (el.dataset[DONE]) return
        el.dataset[DONE] = '1'
        ;[].concat(pick(el)).forEach((target) => target && target.classList.add(EXTRA))
      })
    })
  }

  /* ==================== TOGGLE ==================== */

  function addToggle () {
    if ($('#ef-bar')) return
    const anchor = $('#bulkedit-common') || $('.update-element')
    if (!anchor) return
    const bar = document.createElement('div')
    bar.id = 'ef-bar'
    const toggle = document.createElement('button')
    toggle.type = 'button'
    toggle.className = 'btn ef-toggle'
    toggle.innerHTML = `<i class="icon-filter"></i> ${TEXT.toggle}<span class="caret"></span>`
    const set = (show) => {
      document.documentElement.classList.toggle(SHOW_ALL, show)
      toggle.setAttribute('aria-expanded', String(show))
      toggle.classList.toggle('active', show)
    }
    set(false) // hidden by default
    toggle.addEventListener('click', () => set(!document.documentElement.classList.contains(SHOW_ALL)))
    bar.appendChild(toggle)
    anchor.parentNode.insertBefore(bar, anchor)
  }

  /* ==================== ROCK TAGS LAST ==================== */

  const isRockGroup = (group) => {
    const first = group.querySelector('option')
    if (first && CONFIG.rockRootTagIds.includes(first.value)) return true
    return CONFIG.rockGroupLabelRegex.test(group.label || '')
  }

  function reorderRockTags (select) {
    // direct optgroup children only; selected state lives on the <option>s and moves with them
    const groups = Array.from(select.children).filter((el) => el.tagName === 'OPTGROUP')
    const rock = groups.filter(isRockGroup)
    if (!rock.length) return
    select.dataset[ROCK_DONE] = '1'
    if (rock.every((g, i) => g === groups[groups.length - rock.length + i])) return // already at the end
    // appendChild keeps relative order of the moved groups and of everything left behind
    rock.forEach((g) => select.appendChild(g))
    // the select2 widget reads the <select> children each time it opens, no refresh needed
  }

  /* ==================== INIT ==================== */

  function run () {
    if (CONFIG.hideRareFields) {
      markExtras()
      addToggle()
    }
    if (CONFIG.moveRockTagsLast) {
      $all('select[multiple]').forEach((s) => {
        if (!s.dataset[ROCK_DONE]) reorderRockTags(s)
      })
    }
  }

  run()

  // new route rows / re-rendered widgets
  let scheduled = false
  new MutationObserver(() => {
    if (scheduled) return
    scheduled = true
    setTimeout(() => {
      scheduled = false
      run()
    }, 100)
  }).observe(document.body, { childList: true, subtree: true })
})()
