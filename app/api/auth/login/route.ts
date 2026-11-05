import { NextRequest, NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { COOKIE_SESSAO, DURACAO_SESSAO_S, autenticacaoConfigurada, criarSessao } from "@/lib/auth";

const schema = z.object({ senha: z.string().min(1) });

// Freio simples contra tentativa em massa (por instância; em serverless é parcial,
// por isso a senha precisa ser longa). 5 erros / 15 min por IP.
const tentativas = new Map<string, { n: number; desde: number }>();
const JANELA_MS = 15 * 60 * 1000;
const MAX_TENTATIVAS = 5;

function sha(s: string) {
  return createHash("sha256").update(s).digest();
}

export async function POST(req: NextRequest) {
  if (!autenticacaoConfigurada()) {
    return NextResponse.json(
      { error: "Login não configurado (defina DASHBOARD_PASSWORD e AUTH_SECRET)." },
      { status: 503 }
    );
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const agora = Date.now();
  const reg = tentativas.get(ip);
  if (reg && agora - reg.desde < JANELA_MS && reg.n >= MAX_TENTATIVAS) {
    return NextResponse.json({ error: "Muitas tentativas. Aguarde alguns minutos." }, { status: 429 });
  }

  const parsed = schema.safeParse(await req.json().catch(() => null));
  const correta =
    parsed.success &&
    timingSafeEqual(sha(parsed.data.senha), sha(process.env.DASHBOARD_PASSWORD as string));

  if (!correta) {
    const atual = reg && agora - reg.desde < JANELA_MS ? reg : { n: 0, desde: agora };
    tentativas.set(ip, { n: atual.n + 1, desde: atual.desde });
    await new Promise((r) => setTimeout(r, 500));
    return NextResponse.json({ error: "Senha incorreta." }, { status: 401 });
  }

  tentativas.delete(ip);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_SESSAO, await criarSessao(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DURACAO_SESSAO_S,
  });
  return res;
}
