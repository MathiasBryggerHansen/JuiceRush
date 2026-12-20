import './dialog.css'

// Long reading views can grow with the run or with expanded questions.
// Page whole sections, leaving the title, close button and paytable tabs in place.
function paginate(dlg: HTMLDialogElement, body: HTMLElement, limit: number, target: Element | null) {
  const section = body.querySelector('.previous[open], [data-pane]:not([hidden])') ?? body
  const blocks = [...section.children].flatMap(node =>
    node.matches('summary') ? [] : getComputedStyle(node).display === 'contents' ? [...node.children] : [node],
  )
  if (blocks.length < 2) return
  const bar = document.createElement('div')
  bar.className = 'dialog-pages'
  bar.innerHTML = '<button>‹ Previous</button><span aria-live="polite"></span><button>Next ›</button>'
  dlg.append(bar)
  const [prev, next] = bar.querySelectorAll('button')
  const label = bar.querySelector('span')!
  const rects = blocks.map(block => block.getBoundingClientRect())
  const space = limit - dlg.offsetHeight + rects.at(-1)!.bottom - rects[0].top
  // Allow the same small amount of compression for sections that almost fit.
  const starts = [0]
  for (let i = 1; i < blocks.length; i++) {
    // Don't leave a section heading at the bottom of a page.
    const end = blocks[i].matches('h3, h4') && rects[i + 1] ? i + 1 : i
    if (rects[end].bottom - rects[starts.at(-1)!].top > space * 1.06) starts.push(i)
  }
  if (starts.length === 1) {
    bar.remove()
    return
  }
  function show(page: number) {
    const start = starts[page]
    const end = starts[page + 1] ?? blocks.length
    blocks.forEach((block, i) => block.toggleAttribute('data-off-page', i < start || i >= end))
    body.querySelector('[data-page-start]')?.removeAttribute('data-page-start')
    blocks[start].setAttribute('data-page-start', '')
    prev.disabled = page === 0
    next.disabled = page === starts.length - 1
    label.textContent = `${page + 1} / ${starts.length}`
    prev.onclick = () => show(page - 1)
    next.onclick = () => show(page + 1)
    fitBody(dlg, body, limit)
  }
  const index = blocks.findIndex(block => block.contains(target))
  show(starts.filter(start => start <= Math.max(index, 0)).length - 1)
  return true
}

function fitBody(dlg: HTMLDialogElement, body: HTMLElement, limit: number) {
  body.style.zoom = ''
  // Scale only the contents if a single group of controls still needs more room.
  for (let pass = 0; pass < 3 && dlg.offsetHeight > limit; pass++) {
    const height = body.getBoundingClientRect().height
    const available = limit - dlg.offsetHeight + height
    body.style.zoom = String(Number(body.style.zoom || 1) * (available - 2) / height)
  }
}

export function watchDialog(dlg: HTMLDialogElement, anchor?: HTMLElement) {
  const body = dlg.querySelector<HTMLElement>('.body')!
  function layout() {
    if (!dlg.open || !body.isConnected) return
    const limit = innerHeight - 22
    const target = body.contains(document.activeElement)
      ? document.activeElement
      : body.querySelector('[data-page-start]')
    dlg.querySelector('.dialog-pages')?.remove()
    body.querySelectorAll('[data-off-page], [data-page-start]').forEach(node => {
      node.removeAttribute('data-off-page')
      node.removeAttribute('data-page-start')
    })
    body.style.zoom = ''
    dlg.removeAttribute('data-compact')
    if (dlg.offsetHeight > limit && !dlg.matches('.reel-map')) dlg.setAttribute('data-compact', '')
    const keepTogether = dlg.matches('.inspector, .confirm, .reel-map, .draft:not(:has(.previous[open]))')
    if (!keepTogether && dlg.offsetHeight > limit * 1.12 && paginate(dlg, body, limit, target)) return
    if (dlg.offsetHeight > limit) fitBody(dlg, body, limit)
    if (anchor) {
      dlg.style.left = dlg.style.top = ''
      if (innerWidth > 730) {
        const b = anchor.getBoundingClientRect()
        const { width, height } = dlg.getBoundingClientRect()
        const x = b.right + width + 18 > innerWidth ? b.left - width - 12 : b.right + 12
        dlg.style.left = Math.max(10, Math.min(innerWidth - width - 10, x)) + 'px'
        dlg.style.top = Math.max(10, Math.min(innerHeight - height - 10, b.top - 15)) + 'px'
      }
    }
  }
  layout()
  const observer = new MutationObserver(layout)
  observer.observe(body, { subtree: true, childList: true, attributeFilter: ['open', 'hidden'] })
  window.addEventListener('resize', layout)
  function onClose() {
    if (!dlg.open) stop()
  }
  function stop() {
    observer.disconnect()
    window.removeEventListener('resize', layout)
    dlg.removeEventListener('close', onClose)
  }
  dlg.addEventListener('close', onClose)
  return stop
}
