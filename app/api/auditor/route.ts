import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";
import { auditar } from "@/lib/auditor";

// Protegida pelo proxy.ts (exige sessão). Nada é gravado no banco: o extrato
// passa pelo servidor, vai pra API e a conversa fica só no navegador.
export const maxDuration = 300;

const schema = z.object({
  turnos: z
    .array(
      z.object({
        papel: z.enum(["usuario", "auditor"]),
        texto: z.string().max(400_000),
        anexo: z
          .object({
            nome: z.string().max(300),
            tipo: z.enum(["pdf", "texto"]),
            dados: z.string().max(4_300_000),
          })
          .optional(),
      })
    )
    .min(1)
    .max(40),
});

export async function POST(req: NextRequest) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || parsed.data.turnos.at(-1)?.papel !== "usuario") {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  }

  try {
    return NextResponse.json(await auditar(parsed.data.turnos));
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) {
      return NextResponse.json({ error: "A chave da Anthropic não está configurada ou é inválida." }, { status: 502 });
    }
    if (e instanceof Anthropic.RateLimitError) {
      return NextResponse.json({ error: "Muitos pedidos agora. Tente de novo em um minuto." }, { status: 429 });
    }
    if (e instanceof Anthropic.APIError) {
      // Só status e tipo no log: a mensagem pode conter trecho do extrato.
      console.error("[auditor] erro da API", e.status, e.name);
      return NextResponse.json({ error: "A IA não respondeu agora. Tente de novo." }, { status: 502 });
    }
    console.error("[auditor] erro", e instanceof Error ? e.name : "desconhecido");
    return NextResponse.json({ error: "Erro ao auditar. Confira se a chave da Anthropic está configurada." }, { status: 500 });
  }
}
