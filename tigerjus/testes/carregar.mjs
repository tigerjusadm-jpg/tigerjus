// Deixa o Node abrir o código do site direto: resolve '@/...' e importações sem extensão.
import { registerHooks } from 'node:module'
import { existsSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
registerHooks({
  resolve(alvo, ctx, segue) {
    let base = null
    if (alvo.startsWith('@/')) base = path.join(raiz, alvo.slice(2))
    else if (alvo.startsWith('.') && ctx.parentURL?.startsWith('file:') && !ctx.parentURL.includes('node_modules')) base = path.resolve(path.dirname(fileURLToPath(ctx.parentURL)), alvo)
    if (base) for (const f of [base, base + '.ts', base + '.tsx', base + '.mjs']) if (existsSync(f) && path.extname(f)) return segue(pathToFileURL(f).href, ctx)
    if (alvo === 'next/server' || alvo === 'next/cache') return segue(alvo + '.js', ctx)
    return segue(alvo, ctx)
  },
})
