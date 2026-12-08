import type { RouteLocationNormalized } from 'vue-router'

// Пошукові теги сторінки: title, description, robots, canonical.
// Боти соцмереж JavaScript не виконують і беруть теги з index.html;
// цей модуль потрібен Google та іншим пошуковикам, які рендерять сторінку.

declare module 'vue-router' {
  interface RouteMeta {
    title?: string
    description?: string
    noindex?: boolean
    // шлях канонічної сторінки, якщо ця — її дублікат (/page/leaderboard -> /leaderboard)
    canonical?: string
  }
}

export const SITE_ORIGIN = 'https://valor.in.ua'
export const DEFAULT_TITLE = 'Valor - український сервер'
export const DEFAULT_DESCRIPTION =
  'Valor — український сервер 1.3.6+. Івенти та події, 3 раси та 6 класів, PvP турніри, власна база знань'

const DESCRIPTION_MAX = 160

function setMetaTag(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

function setCanonical(href: string | null) {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (!href) {
    el?.remove()
    return
  }
  if (!el) {
    el = document.createElement('link')
    el.rel = 'canonical'
    document.head.appendChild(el)
  }
  el.href = href
}

export function setPageTitle(title?: string, description?: string) {
  const fullTitle = title ? `${title} — Valor` : DEFAULT_TITLE
  const desc = description || DEFAULT_DESCRIPTION
  document.title = fullTitle
  setMetaTag('name', 'description', desc)
  setMetaTag('property', 'og:title', fullTitle)
  setMetaTag('property', 'og:description', desc)
  setMetaTag('name', 'twitter:title', fullTitle)
  setMetaTag('name', 'twitter:description', desc)
}

// Текст із HTML новини чи теми: без тегів, пробіли стиснуті, до 160 символів.
export function textSnippet(html: string | undefined | null, max = DESCRIPTION_MAX): string {
  if (!html) return ''
  // пробіл після кінця абзацу чи рядка, щоб текст сусідніх блоків не злипався
  const spaced = html.replace(/<br\s*\/?>|<\/(p|div|li|h[1-6])>/gi, '$& ')
  const doc = new DOMParser().parseFromString(spaced, 'text/html')
  const text = (doc.body.textContent || '').replace(/\s+/g, ' ').trim()
  if (text.length <= max) return text
  const cut = text.slice(0, max - 1)
  const lastSpace = cut.lastIndexOf(' ')
  return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut) + '…'
}

export function applyRouteSeo(to: RouteLocationNormalized) {
  // тестовий сайт і локальна розробка не повинні потрапляти в пошук
  const isProdHost = window.location.hostname === 'valor.in.ua' || window.location.hostname === 'www.valor.in.ua'
  const noindex = !isProdHost || !!(to.meta.noindex || to.meta.requiresAuth)
  setMetaTag('name', 'robots', noindex ? 'noindex, follow' : 'index, follow')
  setCanonical(noindex ? null : SITE_ORIGIN + (to.meta.canonical ?? to.path))
  setPageTitle(to.meta.title, to.meta.description)
}
