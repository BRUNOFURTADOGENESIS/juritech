import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";
import { extrairLancamentos, mascararSensiveis } from "@/lib/auditor";

// Ajudante de leitura: recebe UMA parte (até ~2,7 MB) de um PDF grande e devolve os lançamentos em CSV.
// Protegida pelo proxy.ts (exige sessão). Nada é gravado.
export const maxDuration = 300;

const schema = z.object({
  dados: z.string().max(4_000_000),
  paginaInicial: z.number().int().min(1).max(100_000),
  paginaFinal: z.number().int().min(1).max(100_000),
});

export async function POST(req: NextRequest) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || parsed.data.paginaFinal < parsed.data.paginaInicial) {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  }

  try {
    const r = await extrairLancamentos(parsed.data);
    // Segunda camada: mesmo que a IA deixe passar CPF ou cartão, a máscara tira antes de voltar.
    return NextResponse.json({ ...r, csv: mascararSensiveis(r.csv) });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) {
      return NextResponse.json({ error: "A chave da Anthropic não está configurada ou é inválida." }, { status: 502 });
    }
    if (e instanceof Anthropic.RateLimitError) {
      return NextResponse.json({ error: "Muitos pedidos agora. Tente de novo em um minuto." }, { status: 429 });
    }
    if (e instanceof Anthropic.APIError) {
      console.error("[auditor/extrair] erro da API", e.status, e.name);
      return NextResponse.json({ error: "A IA não respondeu agora." }, { status: 502 });
    }
    return NextResponse.json({ error: e instanceof Error ? e.message : "Erro ao ler esta parte." }, { status: 500 });
  }
}
