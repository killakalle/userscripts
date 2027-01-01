// ==UserScript==
// @name         theCrag - Topo Enhancement
// @namespace    https://github.com/killakalle/userscripts
// @version      2.12.1
// @description  Show grades, tick icons and list indicators directly on topo. Draws topo lines, anchors and labels thinner/smaller, also in the topo editor.
// @author       killakalle
// @match        https://www.thecrag.com/es/escalar/*
// @match        https://www.thecrag.com/en/climbing/*
// @match        https://www.thecrag.com/climbing/*
// @icon         https://www.google.com/s2/favicons?domain=thecrag.com
// @run-at       document-end
// @grant        none
// @license MIT
// @downloadURL  https://update.greasyfork.org/scripts/555663/theCrag%20Topo%20Ticks%20%2B%20Grades%20Overlay%20%28Manual%20Bands%29.user.js
// @updateURL    https://update.greasyfork.org/scripts/555663/theCrag%20Topo%20Ticks%20%2B%20Grades%20Overlay%20%28Manual%20Bands%29.meta.js

// ==/UserScript==

;(function () {
  'use strict'

  const SHOW_LIST_ICON = true,
    SHOW_GRADES = true,
    SHOW_TICKS = true
  /* HIDE_BOLTS: don't draw the bolt / ring / hanger ('x') icons on topos.
     Lines, anchors and number labels stay. Not applied in the topo editor,
     so you can still see the points you are editing. */
  const HIDE_BOLTS = true
  const PURPLE_HIGHLIGHT = '#bb44ff',
    FALLBACK_BG = '#ccc'

  /*
   * Thin topos
   * theCrag draws each topo in an SVG whose coordinate system is the topo's
   * data-width x data-height, then stretches it to the shown size. Lines,
   * anchors and number boxes have fixed sizes in that coordinate system, so
   * a topo with a small data-width (typical on area pages) looks much thicker
   * than the same topo on a route page. We re-render every topo with a larger
   * coordinate system (via theCrag's own PhotoTopo renderer), which shrinks
   * everything uniformly while keeping it aligned to the photo.
   *
   * THIN_TOPO = false restores theCrag's original drawing.
   * TOPO_DISPLAY_SCALE: screen px per topo unit. theCrag route pages are
   *   typically ~0.6, area pages ~1.0. Lower = thinner/smaller. Topos that are
   *   already at or below this are left untouched (never drawn thicker).
   * OVERLAY_MIN_SCALE: grade/tick/list badges shrink with the topo, but never
   *   below this factor of their original size, so they stay readable.
   */
  const THIN_TOPO = true,
    TOPO_DISPLAY_SCALE = 0.6,
    OVERLAY_MIN_SCALE = 0.75

  /*
   * Grade box placement
   * On densely bolted walls the grade boxes under neighbouring route numbers
   * overlap. Each box (with its tick icon) is placed left to right: it tries
   * its normal spot under the route number first, then nudges sideways and
   * drops into lower rows until it overlaps little enough. A box that had to
   * drop is joined to its route number by a thin leader line.
   *
   * AVOID_OVERLAP = false keeps every box directly under its number.
   * OVERLAP_TOLERANCE: share of a box that may be covered without moving it.
   * MAX_ROWS: how many rows a box may drop below its normal spot.
   */
  const AVOID_OVERLAP = true,
    OVERLAP_TOLERANCE = 0.15,
    MAX_ROWS = 3

  /* Adjusted thresholds to ensure 4c (396) through 6a (579) are Yellow */
  const GRADE_BANDS = {
    beginner: { min: 0, max: 302, color: '#53b41c', textColor: '#000' },
    intermediate: { min: 303, max: 602, color: '#ffe100', textColor: '#000' }, // Ends before 6a+ (603)
    experienced: { min: 603, max: 902, color: '#e58329', textColor: '#000' }, // Starts at 6a+
    expert: { min: 903, max: 1202, color: '#c90909', textColor: '#fff' },
    elite: { min: 1203, max: 2000, color: '#b21882', textColor: '#fff' }
  }

  const GradeParser = {
    frenchMilestones: {
      '3a': 204,
      '3a+': 219,
      '3b': 237,
      '3b+': 252,
      '3c': 270,
      '3c+': 285,
      '4a': 303,
      '4a+': 327,
      '4b': 348,
      '4b+': 372,
      '4c': 396,
      '4c+': 417,
      '5a': 441,
      '5a+': 465,
      '5b': 489,
      '5b+': 510,
      '5c': 534,
      '5c+': 558,
      '6a': 579,
      '6a+': 603,
      '6b': 645,
      '6b+': 690,
      '6c': 732,
      '6c+': 774,
      '7a': 816,
      '7a+': 861,
      '7b': 903,
      '7b+': 942,
      '7c': 978,
      '7c+': 1017,
      '8a': 1053,
      '8a+': 1092,
      '8b': 1128,
      '8b+': 1167,
      '8c': 1203,
      '8c+': 1245,
      '9a': 1290,
      '9a+': 1332,
      '9b': 1374,
      '9b+': 1416,
      '9c': 1461,
      '10a': 1650
    },
    ydsMilestones: {
      5.5: 264,
      5.6: 303,
      5.7: 363,
      5.8: 423,
      5.9: 483,
      '5.10a': 543,
      '5.10b': 603,
      '5.10c': 642,
      '5.10d': 678,
      '5.11a': 717,
      '5.11b': 753,
      '5.11c': 792,
      '5.11d': 828,
      '5.12a': 867,
      '5.12b': 903,
      '5.13a': 1017,
      '5.14a': 1167,
      '5.14b': 1203,
      '5.15a': 1332
    },
    ewbankMilestones: {
      12: 279,
      13: 303,
      14: 354,
      15: 402,
      16: 453,
      17: 504,
      18: 552,
      19: 603,
      20: 654,
      21: 702,
      22: 753,
      23: 804,
      24: 852,
      25: 903,
      27: 978,
      30: 1092,
      33: 1203
    },
    uiaaMilestones: {
      3: 195,
      '3+': 222,
      '4-': 249,
      4: 276,
      '4+': 303,
      '5-': 345,
      5: 390,
      '5+': 432,
      '6-': 474,
      6: 516,
      '6+': 561,
      '7-': 603,
      7: 657,
      '7+': 711,
      '8-': 765,
      8: 819,
      '8+': 873,
      '9-': 927,
      9: 972,
      '9+': 1020,
      '10-': 1065,
      10: 1110,
      '10+': 1158,
      '11-': 1203,
      11: 1254,
      '11+': 1302
    },

    getScore: function (str) {
      if (!str) return -1
      let clean = str.toString().trim().toLowerCase().replace(/\s+/g, '')
      if (clean.startsWith('5.')) return this.ydsMilestones[clean] || -1
      if (/^\d+[+-]?$/.test(clean)) {
        if (this.uiaaMilestones[clean]) return this.uiaaMilestones[clean]
        return this.ewbankMilestones[clean] || -1
      }
      if (this.frenchMilestones[clean]) return this.frenchMilestones[clean]
      if (clean.includes('/')) {
        let parts = clean.split('/')
        let s1 = this.getScore(parts[0])
        if (
          parts[1].length <= 2 &&
          !/\d/.test(parts[1]) &&
          this.frenchMilestones[parts[0]]
        ) {
          parts[1] = parts[0].replace(/[abc]\+?$/, '') + parts[1]
        }
        let s2 = this.getScore(parts[1])
        // a split grade takes the colour of its harder end (7a+/b -> 7b)
        return s1 > 0 && s2 > 0 ? Math.max(s1, s2) : s1 || s2 || -1
      }
      return -1
    },

    /* Boulder grades follow theCrag's own band table (not the sport scores):
       Font 1A-3C+ beginner, 4A-4C+ intermediate, 5A-6B+ experienced,
       6C-7C+ expert, 8A+ elite; V-scale VB beginner, V0 intermediate,
       V1-V4 experienced, V5-V10 expert, V11+ elite.
       Returns a GRADE_BANDS key, or null for scales we don't map (the
       caller then falls back to the sport scoring). A split grade takes the
       band of its harder end. */
    getBoulderBand: function (str) {
      if (!str) return null
      const clean = str.toString().trim().toLowerCase().replace(/\s+/g, '')
      const parts = clean.split('/')
      let best = null
      for (let i = 0; i < parts.length; i++) {
        let p = parts[i]
        // "7a/+" and "6b/c": the short half borrows the first half's digit
        if (i > 0 && /^[abc+]\+?$/.test(p)) {
          const m = parts[0].match(/^\d+/)
          if (!m) return null
          p = /^\+$/.test(p) ? parts[0].replace(/\+?$/, '') + '+' : m[0] + p
        }
        let rank = null
        let m
        if ((m = p.match(/^v(b|\d+)[+-]?$/))) {
          const v = m[1] === 'b' ? -1 : parseInt(m[1], 10)
          rank = v < 0 ? 0 : v === 0 ? 1 : v <= 4 ? 2 : v <= 10 ? 3 : 4
        } else if ((m = p.match(/^(\d)([abc])(\+)?$/))) {
          const d = parseInt(m[1], 10)
          const key = d * 100 + 'abc'.indexOf(m[2]) * 10 + (m[3] ? 5 : 0)
          rank = key < 400 ? 0 : key < 500 ? 1 : key <= 615 ? 2 : key < 800 ? 3 : 4
        }
        if (rank === null) return null
        if (best === null || rank > best) best = rank
      }
      return ['beginner', 'intermediate', 'experienced', 'expert', 'elite'][best]
    },

    getLabel: function (str) {
      return str
        .toString()
        .trim()
        .replace(/(\d[abc])\/([abc])\+/, '$1/+')
    }
  }

  const style = document.createElement('style')
  style.textContent = `
    .topo-tick { position: absolute; width: calc(11px * var(--tm-s, 1)); height: calc(11px * var(--tm-s, 1)); background-size: contain; background-repeat: no-repeat; transform: translate(-50%, 0); pointer-events: none; z-index: 5; }
    .topo-tick.is-non-lead { box-shadow: 0 0 0 1.2px ${PURPLE_HIGHLIGHT}, 0 0 2px ${PURPLE_HIGHLIGHT} !important; border-radius: 2px; background-color: rgba(255,255,255,0.8); }
    .topo-tick.tick_dog { background-color: #c09b7a; border: 1px solid rgba(0,0,0,0.25); border-radius: 50%; padding: 1px; box-shadow: 0 0 2px rgba(0,0,0,0.25); box-sizing: content-box; transform: translate(-50%, 0) scale(0.75); transform-origin: center top; }
    .topo-grade { position: absolute; font-size: calc(6.5px * var(--tm-s, 1)); line-height: calc(7.5px * var(--tm-s, 1)); border-radius: 2px; text-align: center; transform: translate(-50%, 0); pointer-events: none; z-index: 5; white-space: nowrap; border: calc(0.7px * var(--tm-p, 1)) solid #000 !important; font-weight: 600; padding: 0 calc(1px * var(--tm-s, 1)); }
    ${
      HIDE_BOLTS && !/\/topo\/?$/.test(location.pathname)
        ? '.phototopo svg.topooverlay g.draw { display: none !important; }'
        : ''
    }
    .topo-listicon { position: absolute; width: calc(5px * var(--tm-s, 1)); height: calc(5px * var(--tm-s, 1)); border-radius: 50%; background: #419496; border: 1px solid #000; transform: translate(-50%, 0); pointer-events: none; z-index: 6; }
    .phototopo { margin-bottom: 20px !important; position: relative; }
    .topo-leaders { position: absolute; left: 0; top: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; z-index: 4; }
    .topo-leaders line { stroke-linecap: round; }
    .topo-leaders line.halo { stroke: #fff; stroke-opacity: 0.7; }
    .topo-leaders line.core { stroke: #000; }
    /* follow theCrag's route highlight: hovered / selected route */
    .topo-grade.tm-hover, .topo-grade.tm-selected,
    .topo-tick.tm-hover, .topo-tick.tm-selected { z-index: 8; }
    .topo-grade.tm-selected { box-shadow: 0 0 0 1px #fff, 0 0 0 2.5px #0a7fd0; }
    .topo-grade.tm-hover { box-shadow: 0 0 0 1px #fff, 0 0 0 2.5px #4cb8ff, 0 0 6px 2px rgba(76,184,255,0.8); transform: translate(-50%, 0) scale(1.15); transform-origin: center top; }
    .topo-leaders line.core.tm-selected { stroke: #0a7fd0; }
    .topo-leaders line.core.tm-hover { stroke: #4cb8ff; }
    .phototopo svg.topooverlay[style*="display: none"] ~ .topo-grade,
    .phototopo svg.topooverlay[style*="display: none"] ~ .topo-leaders,
    .phototopo svg.topooverlay.hide ~ .topo-grade,
    .phototopo svg.topooverlay.hide ~ .topo-leaders { display: none !important; }
  `
  document.head.appendChild(style)
  const viewerStyle = document.createElement('style')
  viewerStyle.textContent = `
    .tm-viewer { position: fixed; inset: 0; z-index: 2147483000; background: #000; overflow: hidden; touch-action: none; user-select: none; -webkit-user-select: none; }
    .tm-viewer-stage { position: absolute; overflow: hidden; transform-origin: 0 0; }
    .tm-viewer-pan { position: absolute; left: 0; top: 0; transform-origin: 0 0; will-change: transform; }
    .tm-viewer .phototopo { margin: 0 !important; }
    .tm-viewer .canvas img { max-width: none !important; width: 100% !important; height: 100% !important; }
    .tm-viewer-close { position: absolute; top: 10px; right: 10px; width: 44px; height: 44px; border: 0; border-radius: 50%; background: rgba(0,0,0,0.6); color: #fff; font-size: 22px; line-height: 44px; padding: 0; z-index: 2; }
  `
  document.head.appendChild(viewerStyle)

  let styleMap = {},
    tickMap = {},
    gradeMap = {},
    listMap = {}

  function collectData () {
    listMap = {}
    tickMap = {}
    gradeMap = {}
    styleMap = {}

    document.querySelectorAll('.route[data-nid]').forEach(route => {
      const nid = route.dataset.nid
      styleMap[nid] = route.querySelector('.tags.boulder') ? 'boulder' : 'sport'
      if (SHOW_LIST_ICON && route.querySelector('.title i.icon-circle'))
        listMap[nid] = true
    })

    if (SHOW_TICKS) {
      document.querySelectorAll('.route .tick').forEach(tickContainer => {
        const nid = tickContainer.closest('.route')?.dataset.nid
        const tickIcon = tickContainer.querySelector('[class^="tick_"]')
        if (!nid || !tickIcon || tickIcon.classList.contains('tick_unticked'))
          return
        const isNonLead = !!tickIcon.querySelector(
          '.tag-tr, .tag-sd, .tags.second, .tags.toprope'
        )
        const computed = window.getComputedStyle(tickIcon)
        if (
          computed.backgroundImage === 'none' &&
          !tickIcon.classList.contains('tick_dog')
        )
          return
        const typeMatch = tickIcon.className.match(/tick_[a-z]+/)
        if (typeMatch)
          tickMap[nid] = {
            className: typeMatch[0],
            isNonLead,
            bgImage: computed.backgroundImage
          }
      })
    }

    if (SHOW_GRADES) {
      document.querySelectorAll('.sticky-header').forEach(header => {
        const nid = header
          .querySelector('input[name="D:AscentNodeID"]')
          ?.value?.trim()
        const gradeSpan =
          header.querySelector('.grade-base-sys') ||
          header.querySelector('.r-grade span[class*="gb"]')
        if (nid && gradeSpan) gradeMap[nid] = gradeSpan.textContent.trim()
      })
    }

    document.querySelectorAll('.phototopo[data-topodata]').forEach(topoDiv => {
      try {
        const data = JSON.parse(topoDiv.dataset.topodata)
        data.forEach(item => {
          if (item.type === 'route' && item.id && item.grade) {
            const nid = item.id.toString()
            if (!gradeMap[nid]) gradeMap[nid] = item.grade
            if (!styleMap[nid])
              styleMap[nid] =
                item.style && item.style.toLowerCase() === 'boulder'
                  ? 'boulder'
                  : 'sport'
          }
        })
      } catch (e) {}
    })
  }

  /* Re-render every theCrag topo with a coordinate system large enough that
     it is shown at TOPO_DISPLAY_SCALE screen px per unit. Idempotent: the
     original size is remembered on the PhotoTopo instance and only changed
     when the shown size changes (e.g. window resize). */
  // topo editor pages (…/area/<id>/topo): only thin the drawing there, no
  // grade/tick badges on top of the editing handles
  const IS_TOPO_EDITOR = /\/topo\/?$/.test(location.pathname)

  function thinTopo (topo) {
    try {
      const o = topo.options,
        el = topo.$element?.[0],
        svg = topo.$svg?.[0]
      if (!o || !el || !svg || !el.isConnected) return
      // leave overview photos that only outline sub-areas alone, so the
      // area names stay readable
      if (!Object.keys(topo.cache?.routes || {}).length) return
      // While editing, theCrag's drag handles remember the scale they were
      // created with, so never rescale a topo that is already being edited
      // a second time (e.g. on window resize).
      if (o.editable && topo.tmK) return
      if (!topo.tmBase)
        topo.tmBase = {
          width: +o.width,
          height: +o.height,
          viewScale: +o.viewScale
        }
      const base = topo.tmBase
      const shownWidth = el.getBoundingClientRect().width
      if (!shownWidth || !base.width) return // hidden/not laid out yet
      const k = Math.max(1, shownWidth / base.width / TOPO_DISPLAY_SCALE)
      if (Math.abs(k - (topo.tmK || 1)) < 0.02) return
      // Mouse positions and saved points are converted with the same
      // width/viewScale we change here, so editing stays exact.
      o.width = base.width * k
      o.height = base.height * k
      o.viewScale = base.viewScale * k
      svg.setAttribute('viewBox', `0 0 ${o.width} ${o.height}`)
      topo.tmK = k
      if (o.editable && topo.rerender && topo.focus) {
        topo.rerender()
        topo.focus('select') // rebuild the editing handles at the new scale
      } else {
        topo.calcPaths()
        topo.render(true)
      }
    } catch (e) {
      console.warn('[Topo Enhancement] thinTopo failed', e)
    }
  }

  function thinTopos () {
    const PT = window.PhotoTopo
    if (!THIN_TOPO || !PT?.prototype?.shared?.topos) return
    PT.prototype.shared.topos.forEach(thinTopo)
  }

  /* In the topo editor, thin a topo right before editing starts, so the
     editing handles are created at the final scale. */
  function hookEdit () {
    const proto = window.PhotoTopo?.prototype
    if (!THIN_TOPO || !proto?.edit || proto.tmEditHooked) return
    const origEdit = proto.edit
    proto.edit = function () {
      if (!this.options.editable) thinTopo(this)
      return origEdit.apply(this, arguments)
    }
    proto.tmEditHooked = true
  }

  /* Fix theCrag's mouse -> topo position conversion while zoomed in.
     PhotoTopo.getEventPos adds the zoom offset in screen pixels but forgets
     to convert it to topo units (topo width / shown width). On plain theCrag
     that factor is ~1, so the error is tiny; on topos we rescaled it is ~1.7
     and new points land left/above the click. Add the missing part. */
  function hookEventPos () {
    const proto = window.PhotoTopo?.prototype
    if (!proto?.getEventPos || proto.tmPosHooked) return
    const origPos = proto.getEventPos
    proto.getEventPos = function () {
      const pos = origPos.apply(this, arguments)
      try {
        const z = this.zoomScale,
          o = this.options,
          $el = this.$element
        if (pos && z && z !== 1 && $el?.width() && $el.height()) {
          const sc = o.viewScale
          const rx = o.width / $el.width(),
            ry = o.height / $el.height()
          pos.x += (this.zoomOrigX * $el.width() * 0.01 * (z - 1) * (rx - 1)) / sc / z
          pos.y += (this.zoomOrigY * $el.height() * 0.01 * (z - 1) * (ry - 1)) / sc / z
        }
      } catch (e) {}
      return pos
    }
    proto.tmPosHooked = true
  }

  /*
   * Touch topo viewer
   * theCrag's tap-to-zoom scales the topo in place (no pan, stuck in the top
   * part of a portrait screen). On touch devices a tap on the topo now opens a
   * full screen viewer instead: pinch to zoom, drag to pan, double tap to
   * zoom in / out, X to close. For a wide topo it asks the phone to go
   * landscape; where that is not allowed (iOS, or a locked rotation) the topo
   * is turned 90° so it still fills the screen. Upright and roughly square
   * topos are not rotated. MOBILE_VIEWER = false restores theCrag's zoom.
   */
  const MOBILE_VIEWER = true

  function openTopoViewer (topo) {
    if (document.querySelector('.tm-viewer')) return
    const canvas = topo.$element?.[0]?.querySelector('.canvas')
    if (!canvas) return
    const w0 = canvas.offsetWidth,
      h0 = canvas.offsetHeight
    if (!w0 || !h0) return
    // only wide topos gain from landscape; upright phone photos do not
    const wide = w0 > h0 * 1.1

    // static copy of the topo, including our grade / tick badges
    const shell = document.createElement('div')
    shell.className = 'phototopo'
    shell.style.cssText = `position:relative;margin:0 !important;max-width:none;width:${w0}px;height:${h0}px`
    const copy = canvas.cloneNode(true)
    copy.removeAttribute('id')
    copy.classList.remove('autozoom', 'zoomed', 'animate')
    copy.style.transform = 'none'
    copy.style.zIndex = 'auto'
    // keep the photo, the drawing and our badges; drop buttons and palettes
    ;[...copy.children].forEach(c => {
      if (
        !c.matches(
          'img, svg.topooverlay, .topo-grade, .topo-tick, .topo-listicon, svg.topo-leaders'
        )
      )
        c.remove()
    })
    copy.querySelectorAll('img[data-big]').forEach(i => {
      i.src = i.getAttribute('data-big')
    })
    shell.appendChild(copy)

    const root = document.createElement('div')
    root.className = 'tm-viewer'
    const stage = document.createElement('div')
    stage.className = 'tm-viewer-stage'
    const pan = document.createElement('div')
    pan.className = 'tm-viewer-pan'
    pan.appendChild(shell)
    stage.appendChild(pan)
    const close = document.createElement('button')
    close.className = 'tm-viewer-close'
    close.type = 'button'
    close.textContent = '✕'
    root.append(stage, close)
    document.body.appendChild(root)
    const prevOverflow = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'

    let W = 0,
      H = 0,
      rotated = false,
      s = 1,
      tx = 0,
      ty = 0,
      fitS = 1
    const MAX_ZOOM = 6 // times the fitted size

    const clamp = () => {
      const cw = w0 * s,
        ch = h0 * s
      tx = cw <= W ? (W - cw) / 2 : Math.min(0, Math.max(W - cw, tx))
      ty = ch <= H ? (H - ch) / 2 : Math.min(0, Math.max(H - ch, ty))
    }
    const apply = () => {
      clamp()
      pan.style.transform = `translate(${tx}px,${ty}px) scale(${s})`
    }
    const layout = () => {
      const vw = window.innerWidth,
        vh = window.innerHeight
      // a wide topo on a portrait screen is turned sideways
      rotated = vh > vw && wide
      W = rotated ? vh : vw
      H = rotated ? vw : vh
      stage.style.cssText = `width:${W}px;height:${H}px;${
        rotated ? `left:${vw}px;top:0;transform:rotate(90deg)` : 'left:0;top:0'
      }`
      fitS = Math.min(W / w0, H / h0)
      s = fitS
      tx = ty = 0
      apply()
    }
    // screen point -> stage point
    const local = e =>
      rotated
        ? { x: e.clientY, y: window.innerWidth - e.clientX }
        : { x: e.clientX, y: e.clientY }
    const zoomAt = (p, ns) => {
      ns = Math.min(fitS * MAX_ZOOM, Math.max(fitS, ns))
      tx = p.x - ((p.x - tx) * ns) / s
      ty = p.y - ((p.y - ty) * ns) / s
      s = ns
    }

    const ptrs = new Map()
    let lastTap = 0,
      lastTapPt = null,
      moved = false
    stage.style.touchAction = 'none'
    root.addEventListener('pointerdown', e => {
      if (e.target === close) return
      try {
        root.setPointerCapture(e.pointerId)
      } catch (err) {}
      ptrs.set(e.pointerId, local(e))
      moved = false
    })
    root.addEventListener('pointermove', e => {
      const prev = ptrs.get(e.pointerId)
      if (!prev) return
      const cur = local(e)
      if (ptrs.size === 1) {
        tx += cur.x - prev.x
        ty += cur.y - prev.y
        if (Math.hypot(cur.x - prev.x, cur.y - prev.y) > 0.5) moved = true
      } else if (ptrs.size === 2) {
        const other = [...ptrs.entries()].find(([id]) => id !== e.pointerId)[1]
        const prevMid = { x: (prev.x + other.x) / 2, y: (prev.y + other.y) / 2 }
        const curMid = { x: (cur.x + other.x) / 2, y: (cur.y + other.y) / 2 }
        const prevD = Math.hypot(prev.x - other.x, prev.y - other.y) || 1
        const curD = Math.hypot(cur.x - other.x, cur.y - other.y) || 1
        zoomAt(prevMid, (s * curD) / prevD)
        tx += curMid.x - prevMid.x
        ty += curMid.y - prevMid.y
        moved = true
      }
      ptrs.set(e.pointerId, cur)
      apply()
    })
    const up = e => {
      if (!ptrs.has(e.pointerId)) return
      const pt = ptrs.get(e.pointerId)
      const single = ptrs.size === 1
      ptrs.delete(e.pointerId)
      if (!single || moved || e.type === 'pointercancel') return
      // double tap: zoom in on the spot, or back to fit
      const now = Date.now()
      if (
        now - lastTap < 350 &&
        lastTapPt &&
        Math.hypot(pt.x - lastTapPt.x, pt.y - lastTapPt.y) < 30
      ) {
        zoomAt(pt, s > fitS * 1.05 ? fitS : fitS * 3)
        apply()
        lastTap = 0
      } else {
        lastTap = now
        lastTapPt = pt
      }
    }
    root.addEventListener('pointerup', up)
    root.addEventListener('pointercancel', up)
    root.addEventListener(
      'wheel',
      e => {
        e.preventDefault()
        zoomAt(local(e), s * Math.exp(-e.deltaY * 0.002))
        apply()
      },
      { passive: false }
    )

    const shut = () => {
      window.removeEventListener('resize', layout)
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('fullscreenchange', onFs)
      document.documentElement.style.overflow = prevOverflow
      try {
        screen.orientation?.unlock?.()
      } catch (e) {}
      root.remove()
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
    }
    const onKey = e => e.key === 'Escape' && shut()
    // leaving fullscreen with the system gesture also closes the viewer
    let wasFs = false
    const onFs = () => {
      if (document.fullscreenElement) wasFs = true
      else if (wasFs) shut()
    }
    close.addEventListener('click', shut)
    document.addEventListener('keydown', onKey)
    document.addEventListener('fullscreenchange', onFs)
    window.addEventListener('resize', layout)
    layout()

    // best effort: real fullscreen, plus landscape for wide topos (Android
    // Chrome); the 90° turn above covers phones that refuse
    try {
      const req = root.requestFullscreen?.()
      if (wide)
        req?.then?.(() =>
          screen.orientation?.lock?.('landscape').catch(() => {})
        )
      req?.catch?.(() => {})
    } catch (e) {}
  }

  /* Touch devices: every way into theCrag's own zoom opens the viewer above.
     - tap on the topo background: handled here from raw touch events in the
       capture phase. theCrag cancels the touchend of a tap, so the click it
       relies on does not always arrive, which made the old zoom (or nothing)
       appear at random. Taps on a route are left alone: they select it.
     - theCrag's fullscreen button (also its autoZoom calls): redirected.
     Mouse users keep theCrag's own click zoom. */
  const hasTouch = () =>
    window.matchMedia('(any-pointer: coarse)').matches ||
    navigator.maxTouchPoints > 0

  function topoOf (el) {
    const div = el.closest?.('.phototopo')
    return div ? window.jQuery?.(div).data('phototopo') : null
  }

  function hookAutoZoom () {
    const proto = window.PhotoTopo?.prototype
    if (!MOBILE_VIEWER || !proto?.autoZoom || proto.tmZoomHooked) return
    const origZoom = proto.autoZoom
    proto.autoZoom = function () {
      if (this.options.editable || !hasTouch())
        return origZoom.apply(this, arguments)
      openTopoViewer(this)
    }
    proto.tmZoomHooked = true
  }

  function hookTouchTaps () {
    if (!MOBILE_VIEWER || window.tmTapHooked) return
    window.tmTapHooked = true
    let start = null
    document.addEventListener(
      'touchstart',
      e => {
        start = null
        if (e.touches.length !== 1 || IS_TOPO_EDITOR) return
        const t = e.target
        if (t.tagName?.toLowerCase() !== 'svg' || !t.classList.contains('topooverlay'))
          return
        const topo = topoOf(t)
        if (!topo || topo.options.editable || !topo.options.autoZoom) return
        start = {
          topo,
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
          time: Date.now()
        }
      },
      { capture: true, passive: true }
    )
    document.addEventListener(
      'touchend',
      e => {
        const s = start
        start = null
        if (!s || e.changedTouches.length !== 1) return
        const t = e.changedTouches[0]
        if (
          Math.hypot(t.clientX - s.x, t.clientY - s.y) > 10 ||
          Date.now() - s.time > 500
        )
          return
        e.preventDefault() // no click through to the page below
        openTopoViewer(s.topo)
      },
      { capture: true, passive: false }
    )
    document.addEventListener(
      'click',
      e => {
        const btn = e.target.closest?.('.fn-topo-fullscreen')
        if (!btn || !hasTouch()) return
        const topo = topoOf(btn.closest('.phototopo-fsc') || btn)
        const div = btn.closest('.phototopo-fsc')?.querySelector('.phototopo')
        const t = topo || (div && window.jQuery?.(div).data('phototopo'))
        if (!t || t.options.editable) return
        e.preventDefault()
        e.stopImmediatePropagation()
        openTopoViewer(t)
      },
      true
    )
  }

  const overlapArea = (a, b) =>
    Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) *
    Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t))

  // does the segment (x1,y1)-(x2,y2) pass through rectangle r?
  function segmentHitsRect (x1, y1, x2, y2, r) {
    let t0 = 0,
      t1 = 1
    const dx = x2 - x1,
      dy = y2 - y1
    const clip = (p, q) => {
      if (p === 0) return q >= 0
      const u = q / p
      if (p < 0) {
        if (u > t1) return false
        if (u > t0) t0 = u
      } else {
        if (u < t0) return false
        if (u < t1) t1 = u
      }
      return true
    }
    return (
      clip(-dx, x1 - r.l) &&
      clip(dx, r.r - x1) &&
      clip(-dy, y1 - r.t) &&
      clip(dy, r.b - y1) &&
      t1 - t0 > 1e-6
    )
  }

  function segmentsCross (a, b) {
    const side = (p, q, r) =>
      Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x))
    const p1 = { x: a.x1, y: a.y1 },
      p2 = { x: a.x2, y: a.y2 },
      q1 = { x: b.x1, y: b.y1 },
      q2 = { x: b.x2, y: b.y2 }
    return (
      side(p1, p2, q1) * side(p1, p2, q2) < 0 &&
      side(q1, q2, p1) * side(q1, q2, p2) < 0
    )
  }

  /* Choose a spot for every item (grade box + tick).
     Every item gets a list of candidate spots: its normal spot under the
     route number, small sideways nudges, and spots in lower rows that are
     connected by a leader line. Each spot has a cost:
       - overlapping other boxes or other routes' numbers (beyond tolerance)
       - being ambiguous: a box without leader that sits closer to another
         route's number than to its own, or a leader line hidden behind
         another box or number, or crossing another leader
       - distance from the normal spot
     Starting from the normal spots, every item is repeatedly moved to its
     cheapest spot given where all the others currently are, until nothing
     changes (a few passes). */
  function placeItems (items, labels, bounds) {
    const shrink = (r, d) => ({
      l: r.l + d,
      r: r.r - d,
      t: r.t + d,
      b: r.b - d
    })
    items.forEach(it => {
      const area = it.w * it.h || 1
      const gap = Math.max(1, it.h * 0.15)
      it.cands = []
      const rows = AVOID_OVERLAP ? MAX_ROWS : 0
      for (let row = 0; row <= rows; row++) {
        const shifts = !AVOID_OVERLAP
          ? [0]
          : row === 0
          ? [0, -0.5, 0.5]
          : [0, -0.5, 0.5, -1, 1, -1.5, 1.5]
        for (const f of shifts) {
          const cx = it.cx + f * it.w
          const t = it.label.b + row * (it.h + gap)
          const box = { l: cx - it.w / 2, r: cx + it.w / 2, t, b: t + it.h }
          const leader =
            row > 0 ? { x1: it.cx, y1: it.label.b, x2: cx, y2: t } : null
          let cost = 0.35 * row + 0.25 * Math.abs(f)
          if (box.l < 0 || box.r > bounds.w || box.b > bounds.h) cost += 1
          for (const L of labels) {
            if (L.nid === it.nid) continue
            cost +=
              2.5 * Math.max(0, overlapArea(box, L) / area - OVERLAP_TOLERANCE)
            if (leader && segmentHitsRect(leader.x1, leader.y1, leader.x2, leader.y2, shrink(L, 0.5)))
              cost += 1.5
          }
          if (!leader) {
            // without a leader the box must clearly be nearest to its own
            // number among the numbers just above it
            const boxCx = cx
            const own = Math.abs(it.cx - boxCx)
            for (const L of labels) {
              if (L.nid === it.nid) continue
              if (L.b < box.t - it.h * 1.5 || L.b > box.t + it.h * 0.5) continue
              if (Math.abs((L.l + L.r) / 2 - boxCx) < own - 0.5) {
                cost += 1
                break
              }
            }
          }
          it.cands.push({ box, row, leader, cost, area })
        }
      }
      it.cur = it.cands[0]
    })

    const pairCost = (a, b) => {
      let c = 0
      const ov = overlapArea(a.box, b.box)
      if (ov > 0)
        c += 4 * Math.max(0, ov / Math.min(a.area, b.area) - OVERLAP_TOLERANCE)
      if (a.leader && segmentHitsRect(a.leader.x1, a.leader.y1, a.leader.x2, a.leader.y2, shrink(b.box, 0.5)))
        c += 1.5
      if (b.leader && segmentHitsRect(b.leader.x1, b.leader.y1, b.leader.x2, b.leader.y2, shrink(a.box, 0.5)))
        c += 1.5
      if (a.leader && b.leader && segmentsCross(a.leader, b.leader)) c += 0.75
      return c
    }

    if (!AVOID_OVERLAP) return finish()
    const order = [...items].sort((a, b) => a.cx - b.cx)
    for (let pass = 0; pass < 10; pass++) {
      let changed = false
      for (const it of order) {
        // only items close by can interact
        const near = order.filter(
          o =>
            o !== it &&
            Math.abs(o.cx - it.cx) < (o.w + it.w) * 2.5 &&
            Math.abs(o.label.b - it.label.b) < (o.h + it.h) * (MAX_ROWS + 2)
        )
        let best = it.cur,
          bestCost = Infinity
        for (const c of it.cands) {
          let cost = c.cost
          for (const o of near) cost += pairCost(c, o.cur)
          if (cost < bestCost - 1e-9) {
            bestCost = cost
            best = c
          }
        }
        if (best !== it.cur) {
          it.cur = best
          changed = true
        }
      }
      if (!changed) break
    }
    return finish()

    function finish () {
      items.forEach(it => {
        it.box = it.cur.box
        it.row = it.cur.row
      })
    }
  }

  function renderOverlays () {
    document
      .querySelectorAll(
        '.topo-grade, .topo-tick, .topo-listicon, .topo-leaders'
      )
      .forEach(el => el.remove())
    if (IS_TOPO_EDITOR) return
    document.querySelectorAll('.phototopo svg.topooverlay').forEach(svg => {
      const img = svg
        .closest('.phototopo')
        ?.querySelector('img.fixedheightmedium')
      if (!img) return
      const vb = svg.viewBox.baseVal
      if (!vb.width || !img.clientWidth) return
      const canvas = svg.parentElement
      const sx = img.clientWidth / vb.width,
        sy = img.clientHeight / vb.height
      // screen px per topo unit, and the badge scale derived from it
      const pxPerUnit = sx
      const os = Math.min(1, Math.max(OVERLAY_MIN_SCALE, pxPerUnit))
      const lineW = Math.min(1, pxPerUnit)

      const add = (el, nid) => {
        el.dataset.nid = nid
        el.style.setProperty('--tm-s', os)
        // border follows the topo's own line width (1 topo unit), like
        // theCrag's number boxes
        el.style.setProperty('--tm-p', lineW)
        canvas.appendChild(el)
      }

      const items = [],
        labels = []
      canvas.querySelectorAll('rect.routelabel[data-nid]').forEach(rect => {
        const nid = rect.dataset.nid
        const rx = parseFloat(rect.getAttribute('x')),
          ry = parseFloat(rect.getAttribute('y'))
        const rw = parseFloat(rect.getAttribute('width')),
          rh = parseFloat(rect.getAttribute('height'))
        // rect.routelabel is the click area: the visible number box padded
        // by 5 units on every side
        const label = {
          nid,
          l: (rx + 5) * sx,
          t: (ry + 5) * sy,
          r: (rx + rw - 5) * sx,
          b: (ry + rh - 5) * sy
        }
        labels.push(label)
        const item = { nid, cx: (rx + rw / 2) * sx, label }

        if (SHOW_LIST_ICON && listMap[nid]) {
          const el = document.createElement('span')
          el.className = 'topo-listicon'
          el.style.left = `${item.cx}px`
          el.style.top = `${label.t - 7 * os}px`
          add(el, nid)
        }

        if (SHOW_GRADES && gradeMap[nid]) {
          const raw = gradeMap[nid]
          const score = GradeParser.getScore(raw)
          let band = {
            color: FALLBACK_BG,
            textColor: '#000',
            name: 'undefined'
          }
          const boulderKey =
            styleMap[nid] === 'boulder' ? GradeParser.getBoulderBand(raw) : null
          if (boulderKey) {
            band = GRADE_BANDS[boulderKey]
            band.name = boulderKey
          } else {
            for (const key in GRADE_BANDS) {
              if (
                score >= GRADE_BANDS[key].min &&
                score <= GRADE_BANDS[key].max
              ) {
                band = GRADE_BANDS[key]
                band.name = key
                break
              }
            }
          }
          const el = document.createElement('span')
          el.className = 'topo-grade'
          el.dataset.band = band.name
          el.textContent = GradeParser.getLabel(raw)
          el.style.backgroundColor = band.color
          el.style.color = band.textColor
          add(el, nid)
          item.grade = el
        }

        if (SHOW_TICKS && tickMap[nid]) {
          const data = tickMap[nid]
          const el = document.createElement('span')
          el.className = `topo-tick ${data.className}${
            data.isNonLead ? ' is-non-lead' : ''
          }`
          el.style.backgroundImage = data.bgImage
          add(el, nid)
          item.tick = el
        }

        if (item.grade || item.tick) items.push(item)
      })
      if (!items.length) return

      // measure all badges in one layout pass
      items.forEach(it => {
        it.gh = it.grade ? it.grade.offsetHeight : 0
        const gw = it.grade ? it.grade.offsetWidth : 0
        const th = it.tick ? it.tick.offsetHeight : 0
        const tw = it.tick ? it.tick.offsetWidth : 0
        it.w = Math.max(gw, tw)
        it.h = it.gh + th
      })

      placeItems(items, labels, {
        w: img.clientWidth,
        h: img.clientHeight
      })

      let halos = '',
        cores = ''
      items.forEach(it => {
        const cx = (it.box.l + it.box.r) / 2
        if (it.grade) {
          it.grade.style.left = `${cx}px`
          it.grade.style.top = `${it.box.t}px`
        }
        if (it.tick) {
          it.tick.style.left = `${cx}px`
          it.tick.style.top = `${it.box.t + it.gh}px`
        }
        if (it.row > 0) {
          const xy = `x1="${it.cx}" y1="${it.label.b}" x2="${cx}" y2="${it.box.t}" data-nid="${it.nid}"`
          halos += `<line class="halo" ${xy} stroke-width="${lineW * 3}" />`
          cores += `<line class="core" ${xy} stroke-width="${lineW}" />`
        }
      })
      if (cores) {
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
        g.setAttribute('class', 'topo-leaders')
        g.innerHTML = halos + cores
        canvas.insertBefore(g, canvas.querySelector('.topo-grade, .topo-tick'))
      }
      const topo = window.jQuery?.(svg.closest('.phototopo')).data('phototopo')
      if (topo) syncHighlight(topo)
    })
  }

  /* Mirror theCrag's hover/selected state of a route onto its grade box,
     tick and leader line. theCrag re-renders the topo on every hover and
     selection change, so hooking PhotoTopo.render catches all of them
     (hovering the topo as well as the route list). */
  function syncHighlight (topo) {
    const canvas = topo.$svg?.[0]?.parentElement
    if (!canvas) return
    canvas
      .querySelectorAll(
        '.topo-grade[data-nid], .topo-tick[data-nid], .topo-leaders line[data-nid]'
      )
      .forEach(el => {
        const nid = el.getAttribute('data-nid')
        el.classList.toggle('tm-hover', topo.hasClass(nid, 'hover'))
        el.classList.toggle('tm-selected', topo.hasClass(nid, 'selected'))
      })
  }

  function hookHighlight () {
    const proto = window.PhotoTopo?.prototype
    if (!proto || proto.tmHooked) return
    const origRender = proto.render
    proto.render = function () {
      const result = origRender.apply(this, arguments)
      try {
        syncHighlight(this)
      } catch (e) {}
      return result
    }
    proto.tmHooked = true
  }

  function render () {
    thinTopos()
    collectData()
    renderOverlays()
  }

  const isOwnNode = n =>
    n.nodeType === 1 &&
    (n.matches('.topo-grade, .topo-tick, .topo-listicon, .topo-leaders') ||
      n.closest?.('svg.topooverlay') ||
      n.matches('svg.topooverlay'))

  hookHighlight()
  hookEdit()
  hookEventPos()
  hookAutoZoom()
  hookTouchTaps()
  thinTopos() // topos are already built at document-end; thin them right away
  setTimeout(render, 1200)
  let t = null
  const schedule = () => {
    if (t) clearTimeout(t)
    t = setTimeout(render, 500)
  }
  // Ignore mutations caused by our own badges or by re-rendering the topo SVG,
  // otherwise every render would trigger the next one.
  const observer = new MutationObserver(mutations => {
    const relevant = mutations.some(m =>
      [...m.addedNodes, ...m.removedNodes].some(n => !isOwnNode(n)) &&
      !(m.target.nodeType === 1 && m.target.closest?.('svg.topooverlay'))
    )
    if (relevant) schedule()
  })
  observer.observe(document.body, { childList: true, subtree: true })
  window.addEventListener('resize', schedule)
})()
