import assert from 'node:assert/strict'

export async function checkDialog(page) {
  const issues = await page.locator('#modal[open]').evaluate(d => {
    const box = d.getBoundingClientRect()
    const failures = []
    if (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight)
      failures.push('outside viewport')
    for (const el of [d, ...d.querySelectorAll('.body, .paygrid, .dialog-pages, .decide button')]) {
      if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
        failures.push(el.className + ' overflows')
    }
    return failures.map(reason => [d.getAttribute('aria-label'), innerWidth, innerHeight, reason])
  })
  assert.deepEqual(issues, [])
}

export async function reveal(page, target) {
  await target.waitFor({ state: 'attached' })
  const prev = page.locator('.dialog-pages button:first-child:enabled')
  const next = page.locator('.dialog-pages button:last-child:enabled')
  while (!(await target.isVisible()) && await prev.isVisible()) await prev.click()
  while (!(await target.isVisible()) && await next.isVisible()) {
    await checkDialog(page)
    await next.click()
  }
  await checkDialog(page)
  assert(await target.isVisible(), 'Cannot reach ' + target)
}
