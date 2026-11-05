import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESSAO, sessaoValida } from "@/lib/auth";

// Porta de entrada única: tudo exige sessão, EXCETO a lista abaixo, que é o
// que o lead (cliente do escritório) e os provedores externos precisam acessar.
// Qualquer rota nova nasce protegida — pra liberar, tem que ser adicionada aqui.
function ehPublica(metodo: string, path: string, params: URLSearchParams): boolean {
  // Páginas voltadas ao lead
  if (path === "/login" || path === "/chat" || path.startsWith("/agendar/")) return true;

  // Provedores externos (cada rota valida o próprio segredo)
  if (path.startsWith("/api/webhooks/") || path.startsWith("/api/cron/")) return true;

  // Login
  if (path === "/api/auth/login" && metodo === "POST") return true;

  // Fluxo do lead: criar lead, conversar com a Bia, ver horários livres e agendar
  if (path === "/api/leads" && metodo === "POST") return true;
  if (path === "/api/atendimento" && metodo === "POST") return true;
  if (path === "/api/slots" && metodo === "GET" && params.get("disponiveis") === "true") return true;
  if (/^\/api\/casos\/[^/]+\/agendar$/.test(path) && metodo === "POST") return true;

  return false;
}

export async function proxy(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;

  if (ehPublica(req.method, pathname, searchParams)) return NextResponse.next();

  if (await sessaoValida(req.cookies.get(COOKIE_SESSAO)?.value)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const login = new URL("/login", req.url);
  if (pathname !== "/") login.searchParams.set("next", pathname);
  return NextResponse.redirect(login);
}

// Ignora arquivos estáticos (qualquer caminho com ponto) e internos do Next.
export const config = {
  matcher: ["/((?!_next/|.*\\..*).*)"],
};
