import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export function localizeShopPilot(root, dist) {
  const source = join(root, 'assets/shop-pilot')
  const target = join(dist, 'assets/shop-pilot')
  mkdirSync(target, { recursive: true })
  for (const name of ['door', 'step', 'adult', 'sd']) {
    copyFileSync(join(source, name + '.svg'), join(target, name + '.svg'))
  }
  const template = readFileSync(join(source, 'review.template'), 'utf8')
  const copy = JSON.parse(readFileSync(join(source, 'copy.json'), 'utf8'))
  for (const [lang, words] of Object.entries(copy)) {
    const page = template.replace(/{{(\w+)}}/g, (_, key) => {
      const value = key === 'lang' ? lang : words[key]
      if (!value) throw new Error('Missing shop pilot text for ' + lang + '/' + key)
      return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
    })
    writeFileSync(join(target, lang === 'en' ? 'review.html' : 'review.' + lang + '.html'), page)
  }
}
