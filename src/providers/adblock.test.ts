import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { expect, it } from 'vitest'

const script = readFileSync('src-tauri/src/adblock.js', 'utf8')

/** Runs the blocker in a bare stand-in for a frame and reports what it replaced. */
function run(href: string, name = '') {
  const real = () => 'a real window'
  const head: unknown[] = []
  class Element {
    click() {}
  }
  class Form {
    submit() {}
  }
  const window = { name, open: real }
  const context = {
    window,
    location: new URL(href),
    addEventListener: () => {},
    document: { documentElement: {}, head: { prepend: (node: unknown) => head.push(node) }, createElement: () => ({}) },
    HTMLElement: Element,
    HTMLAnchorElement: class extends Element {},
    HTMLFormElement: Form,
  }
  runInNewContext(script, context)
  return { window, blocked: window.open !== real, policy: head[0] as { content: string } | undefined }
}

it('gives player frames a window that goes nowhere, and limits their scripts', () => {
  const { window, blocked, policy } = run('https://embed.vidrift.net/embed/movie/1')
  expect(blocked).toBe(true)
  const popup = window.open() as unknown as { closed: boolean; close: () => void }
  popup.close()
  expect(popup.closed).toBe(true)
  expect(policy?.content).toContain("script-src 'self'")
})

it('blocks pop-ups in other frames without restricting their scripts', () => {
  const { blocked, policy } = run('https://www.youtube-nocookie.com/embed/x')
  expect([blocked, policy]).toEqual([true, undefined])
})

it('leaves the app alone, and the players when the setting is off', () => {
  for (const href of ['http://tauri.localhost/', 'tauri://localhost/', 'http://localhost:1420/']) {
    expect(run(href).blocked).toBe(false)
  }
  expect(run('https://embed.vidrift.net/embed/movie/1', 'ciraflix-allow-ads').blocked).toBe(false)
})
