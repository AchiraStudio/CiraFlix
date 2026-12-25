// Runs before the app, in plain old JavaScript: TV boxes often ship a WebView
// from years ago, on which the app would otherwise be a blank or unstyled screen.
;(function () {
  if (window.CSS && CSS.supports && CSS.supports('color', 'color-mix(in srgb, red, blue)')) return
  var found = /Chrome\/(\d+)/.exec(navigator.userAgent)
  var note = document.createElement('div')
  note.setAttribute('role', 'alert')
  note.style.cssText =
    'position:fixed;top:0;left:0;right:0;bottom:0;z-index:2147483647;background:#090e15;color:#f2f6fc;font:22px/1.5 sans-serif;padding:8% 10%'
  note.textContent =
    'CiraFlix needs a newer Android System WebView (version 111 or later' +
    (found ? '; this device has ' + found[1] : '') +
    '). Update "Android System WebView" or Chrome on this device, then open CiraFlix again.'
  document.body.appendChild(note)
})()
