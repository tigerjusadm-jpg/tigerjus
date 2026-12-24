import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options as never)
          )
        },
      },
    }
  )

  // CRÍTICO: não escreva NADA entre createServerClient e getUser().
  // getUser() força o refresh do JWT — sem isso, sessões expiradas
  // viram logouts silenciosos. Não remover.
  const { data: { user } } = await supabase.auth.getUser()

  // Conta criada a caminho do checkout, sem pagamento e sem e-mail confirmado: plataforma fechada por enquanto.
  if (user?.app_metadata?.compra_pendente && /^\/(plataforma|dashboard)(\/|$)/.test(request.nextUrl.pathname)) {
    const ir = NextResponse.redirect(new URL('/confirmar-email', request.url))
    supabaseResponse.cookies.getAll().forEach(c => ir.cookies.set(c))
    return ir
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
