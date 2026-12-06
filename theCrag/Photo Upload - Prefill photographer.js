// ==UserScript==
// @name          theCrag - Photo Upload - Prefill photographer
// @author        killakalle
// @namespace     https://github.com/killakalle/userscripts
// @version       0.2.0
// @description   Pre-fills the photographer with @killakalle on the Configure Photo step of the photo upload.
// @match         https://www.thecrag.com/CIDS/cgi-bin/cids.cgi*
// @icon          https://www.google.com/s2/favicons?domain=thecrag.com
// @grant         none
// @license       MIT
// ==/UserScript==

;(function () {
  'use strict'

  // The field is a select2 widget that theCrag initialises on
  // input[name="D:PhotographerText"]. We set its data directly, the same
  // {id, name} shape theCrag itself uses for an initial value. Typing into
  // the search box instead would hit /api/lookup/climber, which can fail.
  const PHOTOGRAPHER = '@killakalle'
  let done = false

  const fill = () => {
    if (done) return
    const $ = window.jQuery
    const input = document.querySelector('input[name="D:PhotographerText"]')
    if (!$ || !input) return
    const $input = $(input)
    if (!$input.data('select2')) return // widget not initialised yet

    // Already filled (by the user or by theCrag): leave it alone
    if (input.value.trim() || $input.select2('data').length) {
      done = true
      return
    }
    $input.select2('data', [{ id: PHOTOGRAPHER, name: PHOTOGRAPHER }], true)
    done = true
  }

  fill()
  const timer = setInterval(() => {
    fill()
    if (done) clearInterval(timer)
  }, 300)
})()
