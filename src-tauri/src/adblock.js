// CiraFlix ad blocker. Runs before any page script, in every frame (see lib.rs).
// The players are third-party pages that open ad pop-ups on click and load ad
// scripts from changing domains; this stops both and leaves the app alone.
;(() => {
  'use strict'
  const host = location.hostname
  // The app's own pages: tauri://localhost, http://tauri.localhost, the dev server.
  if (location.protocol === 'tauri:' || host === 'tauri.localhost' || host === 'localhost') return
  // "Block ads" is off: the app names its player frame to say so.
  if (window.name === 'ciraflix-allow-ads') return

  // 1. Pop-ups. The caller still gets a window back (VidRift refuses to play when
  // window.open fails), but nothing opens and nothing is requested.
  const nothing = () => {}
  window.open = () => ({
    closed: false,
    opener: null,
    name: '',
    location: { href: 'about:blank', assign: nothing, replace: nothing, reload: nothing },
    document: { open: nothing, write: nothing, writeln: nothing, close: nothing },
    focus: nothing,
    blur: nothing,
    postMessage: nothing,
    close() {
      this.closed = true
    },
  })

  // 2. Links and forms aimed at another window, or at the app around the player.
  const leaves = (element) => {
    const target = element.getAttribute('target') ?? document.querySelector('base[target]')?.getAttribute('target')
    return Boolean(target) && target !== '_self'
  }
  const onClick = (event) => {
    const link = event.target?.closest?.('a[href], area[href]')
    if (link && leaves(link)) event.preventDefault()
  }
  addEventListener('click', onClick, true)
  addEventListener('auxclick', onClick, true)
  addEventListener('submit', (event) => leaves(event.target) && event.preventDefault(), true)
  // A link or form that was never added to the page fires no event on the window.
  const { click } = HTMLElement.prototype
  HTMLAnchorElement.prototype.click = function () {
    if (!leaves(this)) click.call(this)
  }
  const { submit } = HTMLFormElement.prototype
  HTMLFormElement.prototype.submit = function () {
    if (!leaves(this)) submit.call(this)
  }

  // 3. Ad scripts. A player page may run its own scripts, Cloudflare's check and
  // Google's cast library, and nothing from anywhere else.
  if (host !== 'embed.vidrift.net' && host !== 'embed.cinelite.st') return
  const policy = document.createElement('meta')
  policy.httpEquiv = 'Content-Security-Policy'
  policy.content =
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: https://challenges.cloudflare.com https://www.gstatic.com"
  // The policy only counts inside <head>. It has to be there before the parser
  // reaches the page's first script, so the head is made now if it can be.
  const apply = () => {
    const root = document.documentElement
    if (!root) return false
    const head = document.head ?? root.appendChild(document.createElement('head'))
    head.prepend(policy)
    return true
  }
  if (!apply()) {
    const observer = new MutationObserver(() => apply() && observer.disconnect())
    observer.observe(document, { childList: true })
  }
})()
