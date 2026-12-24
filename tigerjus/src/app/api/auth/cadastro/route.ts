// POST { nome, email, senha, telefone, ref } — cria a conta já pronta para entrar, sem confirmação por e-mail.
// Dois casos: (1) quem vem comprar (destino = /checkout...): entra, paga e confirma o e-mail depois; enquanto não
// pagar nem confirmar, a plataforma fica fechada (middleware). (2) todos, só se app_settings.cadastro_sem_confirmacao
// = 'true' (só admin altera). Fora disso, responde
// 'desligado' e a tela usa o cadastro normal, com link de confirmação.
// Limites contra robô: 5 contas por hora por endereço e 60 por hora no total.
import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { enviarConfirmacao } from '@/lib/confirmarEmail'

export const dynamic = 'force-dynamic'
const POR_IP = 5
const POR_HORA = 60
const erro = (codigo: string, status: number) => NextResponse.json({ error: codigo }, { status })

export async function POST(req: NextRequest) {
  const db = supabaseAdmin()
  const { data: cfg } = await db.from('app_settings').select('value').eq('key', 'cadastro_sem_confirmacao').eq('ativo', true).limit(1)
  const b = await req.json().catch(() => ({}))
  const destino = String(b?.destino || '')
  const compra = /^\/checkout\?[\w=&%.-]{1,200}$/.test(destino)
  if (!compra && cfg?.[0]?.value !== 'true') return erro('desligado', 409)

  const nome = String(b?.nome || '').trim().slice(0, 120)
  const email = String(b?.email || '').trim().toLowerCase()
  const senha = String(b?.senha || '')
  const telefone = String(b?.telefone || '')
  const ref = String(b?.ref || '')
  if (!nome || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || senha.length < 6 || senha.length > 72) return erro('dados', 400)

  // Guarda só um código derivado do endereço, não o IP em si.
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'sem-ip'
  const origem = crypto.createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY || '').update(`cadastro|${ip}`).digest('hex').slice(0, 24)
  const desde = new Date(Date.now() - 3600_000).toISOString()
  const contar = () => db.from('admin_audit_logs').select('id', { count: 'exact', head: true }).eq('action_type', 'cadastro_direto').gte('created_at', desde)
  const [doIp, total] = await Promise.all([contar().eq('ip_address', origem), contar()])
  if (doIp.error || total.error) return erro('falha', 500)
  if ((doIp.count || 0) >= POR_IP || (total.count || 0) >= POR_HORA) return erro('limite', 429)

  const { data, error } = await db.auth.admin.createUser({
    email, password: senha, email_confirm: true,
    ...(compra ? { app_metadata: { email_pendente: true, compra_pendente: true, compra_destino: destino } } : {}),
    user_metadata: {
      nome,
      ...(/^[0-9]{10,11}$/.test(telefone) ? { telefone } : {}),
      ...(/^TJ-[A-Z0-9]{6,12}$/.test(ref) ? { ref_code: ref } : {}),
    },
  })
  if (error || !data?.user) {
    const existe = error?.code === 'email_exists' || /already/i.test(error?.message || '')
    return existe ? erro('existe', 409) : erro('falha', 500)
  }
  await db.from('admin_audit_logs').insert({ user_id: data.user.id, action_type: 'cadastro_direto', target_type: 'user', target_id: data.user.id, ip_address: origem, metadata: {} })
  if (compra) await enviarConfirmacao({ id: data.user.id, email, nome }).catch(() => {})
  return NextResponse.json({ ok: true, id: data.user.id })
}
