// Sessão do dashboard: cookie assinado (HMAC-SHA256), sem dependência externa.
// Usa Web Crypto pra rodar tanto no proxy quanto nas rotas.
export const COOKIE_SESSAO = "jt_session";
export const DURACAO_SESSAO_S = 60 * 60 * 24 * 7;

async function hmac(dado: string, segredo: string): Promise<string> {
  const chave = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(segredo),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const assinatura = await crypto.subtle.sign("HMAC", chave, new TextEncoder().encode(dado));
  return Array.from(new Uint8Array(assinatura))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function iguaisConstante(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function autenticacaoConfigurada(): boolean {
  return Boolean(process.env.AUTH_SECRET && process.env.DASHBOARD_PASSWORD);
}

export async function criarSessao(): Promise<string> {
  const segredo = process.env.AUTH_SECRET;
  if (!segredo) throw new Error("AUTH_SECRET não configurado");
  const exp = Math.floor(Date.now() / 1000) + DURACAO_SESSAO_S;
  return `${exp}.${await hmac(String(exp), segredo)}`;
}

// Falha fechada: qualquer problema (sem segredo, token malformado, expirado) = inválido.
export async function sessaoValida(token: string | undefined): Promise<boolean> {
  const segredo = process.env.AUTH_SECRET;
  if (!token || !segredo) return false;
  const [exp, assinatura] = token.split(".");
  if (!exp || !assinatura) return false;
  if (!Number.isFinite(Number(exp)) || Number(exp) < Math.floor(Date.now() / 1000)) return false;
  return iguaisConstante(assinatura, await hmac(exp, segredo));
}
