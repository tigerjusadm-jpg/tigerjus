// Entrada dos áudios do TigerCast, só com a chave do Supervisor. Nenhum passo pede login no banco.
//   {}                               diz se as tabelas e a pasta existem e quantas questões estão ativas
//   { enviar: ['46-66'] }            endereços temporários para subir <id>.m4a na pasta fechada
//   { gravar: [{ id, materia, duracao, resposta, letra, ativa }] }   só ativa se o áudio já estiver
//                                    na pasta e se a letra falada for a do gabarito do banco
import { NextRequest, NextResponse } from 'next/server'
import { supervisorAutorizado } from '@/lib/cronAuth'
import { supabaseAdmin } from '@/lib/supabase'
import { PASTA, letrasCertas } from '@/lib/tigercast'

export const dynamic = 'force-dynamic'
const ID = /^\d{1,3}-\d{1,3}$/
const responde = (corpo: object, status = 200) => NextResponse.json(corpo, { status, headers: { 'Cache-Control': 'no-store' } })
const questaoValida = (q: any) => typeof q?.id === 'string' && ID.test(q.id) && typeof q.materia === 'string' && !!q.materia.trim() && q.materia.length <= 60
  && typeof q.duracao === 'number' && typeof q.resposta === 'number' && q.resposta > 0 && q.duracao > q.resposta && q.duracao < 900 && /^[ABCD]$/.test(q.letra) && typeof q.ativa === 'boolean'

export async function POST(req: NextRequest) {
  if (!supervisorAutorizado(req)) return responde({ error: 'Não autorizado' }, 401)
  const b = await req.json().catch(() => null)
  const db = supabaseAdmin()
  try {
    if (b?.enviar !== undefined) {
      if (!Array.isArray(b.enviar) || !b.enviar.length || b.enviar.length > 50 || !b.enviar.every((x: unknown) => typeof x === 'string' && ID.test(x))) return responde({ error: 'pedido inválido' }, 400)
      const enderecos = await Promise.all(b.enviar.map(async (id: string) => {
        const { data, error } = await db.storage.from(PASTA).createSignedUploadUrl(`${id}.m4a`, { upsert: true })
        if (error || !data) throw new Error('endereço de envio: ' + error?.message)
        return { id, url: data.signedUrl }
      }))
      return responde({ enderecos })
    }
    if (b?.gravar !== undefined) {
      if (!Array.isArray(b.gravar) || !b.gravar.length || b.gravar.length > 50 || !b.gravar.every(questaoValida)) return responde({ error: 'pedido inválido' }, 400)
      const letras = await letrasCertas(db, b.gravar.map((q: any) => q.id))
      const outraLetra = b.gravar.filter((q: any) => letras.get(q.id) !== q.letra).map((q: any) => q.id)
      if (outraLetra.length) return responde({ error: 'letra diferente do gabarito', ids: outraLetra }, 409)
      const semAudio: string[] = []
      for (const q of b.gravar) if (q.ativa) {
        const { data, error } = await db.storage.from(PASTA).list('', { search: `${q.id}.m4a`, limit: 100 })
        if (error) throw new Error('pasta: ' + error.message)
        if (!data?.some(f => f.name === `${q.id}.m4a`)) semAudio.push(q.id)
      }
      if (semAudio.length) return responde({ error: 'sem áudio', ids: semAudio }, 409)
      const { error } = await db.from('tigercast_questoes').upsert(b.gravar.map((q: any) => ({ id: q.id, materia: q.materia.trim(), duracao: q.duracao, resposta: q.resposta, ativa: q.ativa })), { onConflict: 'id' })
      if (error) throw new Error(error.message)
      return responde({ gravadas: b.gravar.length })
    }
    const [questoes, pasta] = await Promise.all([db.from('tigercast_questoes').select('id, ativa'), db.storage.from(PASTA).list('', { limit: 1000 })])
    return responde({ tabelas: !questoes.error, pasta: !pasta.error, questoes: questoes.data?.length ?? 0, ativas: questoes.data?.filter(q => q.ativa).map(q => q.id) ?? [], audios: pasta.data?.map(f => f.name) ?? [] })
  } catch (e) {
    console.error('[central/tigercast]', e)
    return responde({ error: 'falha' }, 500)
  }
}
