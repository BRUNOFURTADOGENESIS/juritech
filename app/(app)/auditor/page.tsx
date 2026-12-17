"use client";

import { useRef, useState } from "react";
import { Card } from "@/app/components/Card";

type Anexo = { nome: string; tipo: "pdf" | "texto"; dados: string };
type Turno = { papel: "usuario" | "auditor"; texto: string; anexo?: Anexo; codigoExecutado?: boolean };

const LIMITE_BYTES = 3 * 1024 * 1024;

const ATALHOS = [
  "Audite este extrato: entradas, saídas, tarifas, duplicidades e divergências de saldo.",
  "Calcule o custo efetivo total (CET) aproximado desta operação.",
  "Calcule as parcelas deste financiamento em Price e em SAC.",
  "Quanto fica a antecipação das parcelas em aberto?",
];

function negrito(linha: string) {
  return linha.split(/(\*\*[^*]+\*\*)/g).map((p, i) =>
    p.startsWith("**") && p.endsWith("**") ? <strong key={i}>{p.slice(2, -2)}</strong> : p
  );
}

// Render simples do que o auditor devolve: títulos, negrito e tabelas markdown.
function Resposta({ texto }: { texto: string }) {
  const linhas = texto.split("\n");
  const saida: React.ReactNode[] = [];
  for (let i = 0; i < linhas.length; i++) {
    if (linhas[i].trim().startsWith("|")) {
      const tabela: string[][] = [];
      const inicio = i;
      while (i < linhas.length && linhas[i].trim().startsWith("|")) {
        const celulas = linhas[i].trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
        if (!celulas.every((c) => /^:?-+:?$/.test(c))) tabela.push(celulas);
        i++;
      }
      i--;
      saida.push(
        <div key={inicio} className="overflow-x-auto my-2">
          <table className="text-xs tabular-nums border-collapse">
            <tbody>
              {tabela.map((linha, l) => (
                <tr key={l} style={{ fontWeight: l === 0 ? 600 : 400 }}>
                  {linha.map((c, k) => (
                    <td key={k} className="px-2 py-1 border" style={{ borderColor: "var(--border-hairline)" }}>
                      {negrito(c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    } else if (/^#{1,4}\s/.test(linhas[i])) {
      saida.push(<div key={i} className="font-semibold mt-3">{negrito(linhas[i].replace(/^#+\s/, ""))}</div>);
    } else {
      saida.push(<div key={i} className="min-h-[0.6em] whitespace-pre-wrap">{negrito(linhas[i])}</div>);
    }
  }
  return <div className="text-sm leading-relaxed">{saida}</div>;
}

function lerArquivo(f: File): Promise<Anexo> {
  const pdf = f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf");
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onerror = () => reject(new Error("Não consegui ler o arquivo."));
    leitor.onload = () => {
      const r = String(leitor.result);
      resolve({ nome: f.name, tipo: pdf ? "pdf" : "texto", dados: pdf ? r.slice(r.indexOf(",") + 1) : r });
    };
    if (pdf) leitor.readAsDataURL(f);
    else leitor.readAsText(f);
  });
}

export default function AuditorPage() {
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [texto, setTexto] = useState("");
  const [anexo, setAnexo] = useState<Anexo | null>(null);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const inputArquivo = useRef<HTMLInputElement>(null);

  async function escolher(f: File | undefined) {
    setErro(null);
    if (!f) return;
    if (!/\.(pdf|csv|txt|ofx)$/i.test(f.name)) return setErro("Envie PDF, CSV, TXT ou OFX.");
    if (f.size > LIMITE_BYTES) return setErro("Arquivo acima de 3 MB. Envie um período menor do extrato.");
    try {
      setAnexo(await lerArquivo(f));
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não consegui ler o arquivo.");
    }
  }

  async function enviar() {
    if (loading || (!texto.trim() && !anexo)) return;
    const novo: Turno = { papel: "usuario", texto: texto.trim(), ...(anexo ? { anexo } : {}) };
    const historico = [...turnos, novo];
    setTurnos(historico);
    setTexto("");
    setAnexo(null);
    setErro(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auditor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          turnos: historico.map(({ papel, texto, anexo }) => ({ papel, texto, ...(anexo ? { anexo } : {}) })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Erro ao auditar.");
      setTurnos([...historico, { papel: "auditor", texto: data.texto, codigoExecutado: data.codigoExecutado }]);
    } catch (e) {
      // Devolve o pedido pra caixa, pra pessoa não perder o que escreveu nem o arquivo.
      setTurnos(turnos);
      setTexto(novo.texto);
      setAnexo(novo.anexo ?? null);
      setErro(e instanceof Error ? e.message : "Erro ao auditar.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="max-w-3xl p-8 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold">Auditor bancário</h1>
          <p className="text-sm" style={{ color: "var(--text-muted)" }}>
            Confere extratos, encontra duplicidades e divergências e calcula juros, CET e parcelas. As contas são feitas por código.
          </p>
        </div>
        {turnos.length > 0 && !loading && (
          <button className="text-sm shrink-0" style={{ color: "var(--text-secondary)" }} onClick={() => { setTurnos([]); setErro(null); }}>
            Nova auditoria
          </button>
        )}
      </div>

      <div className="text-xs rounded-lg p-3" style={{ background: "rgba(250,178,25,0.1)", border: "1px solid rgba(250,178,25,0.3)", color: "var(--text-secondary)" }}>
        Antes de enviar, apague ou tape CPF, número da conta, cartão e senha. Em texto e CSV o sistema mascara CPF e cartão sozinho; <strong>em PDF, não</strong>. Nada fica salvo no JuriTech.
      </div>

      {turnos.length === 0 ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {ATALHOS.map((a) => (
            <button key={a} className="text-left text-sm rounded-xl border p-3" style={{ background: "var(--surface-card)", borderColor: "var(--border-hairline)", color: "var(--text-secondary)" }} onClick={() => setTexto(a)}>
              {a}
            </button>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {turnos.map((t, i) =>
            t.papel === "usuario" ? (
              <div key={i} className="text-right">
                <span className="inline-block text-left px-3 py-2 rounded-lg text-sm max-w-[85%] whitespace-pre-wrap" style={{ background: "var(--brand)", color: "var(--brand-ink)" }}>
                  {t.anexo && <span className="block text-xs opacity-80">📎 {t.anexo.nome}</span>}
                  {t.texto}
                </span>
              </div>
            ) : (
              <Card key={i}>
                <div className="text-xs mb-2 font-medium" style={{ color: t.codigoExecutado ? "var(--brand)" : "var(--status-warning)" }}>
                  {t.codigoExecutado ? "✓ Cálculo executado por código" : "Sem cálculo executado nesta resposta"}
                </div>
                <Resposta texto={t.texto} />
              </Card>
            )
          )}
        </div>
      )}

      {loading && (
        <p className="text-sm" style={{ color: "var(--text-muted)" }}>
          Conferindo os números… pode levar um ou dois minutos.
        </p>
      )}

      {erro && (
        <div className="text-sm rounded-lg p-3" style={{ color: "var(--status-warning)", background: "rgba(250,178,25,0.1)", border: "1px solid rgba(250,178,25,0.3)" }}>
          {erro}
        </div>
      )}

      <div className="space-y-2">
        {anexo && (
          <div className="text-xs flex items-center gap-2" style={{ color: "var(--text-secondary)" }}>
            📎 {anexo.nome}
            <button onClick={() => setAnexo(null)} aria-label="Remover arquivo">✕</button>
          </div>
        )}
        <textarea
          className="w-full rounded-lg px-3 py-2 text-sm outline-none min-h-[96px]"
          style={{ background: "var(--surface-card-hover)", border: "1px solid var(--border-hairline)", color: "var(--text-primary)" }}
          placeholder="Cole os lançamentos ou diga o que quer calcular…"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          disabled={loading}
        />
        <div className="flex gap-2">
          <input ref={inputArquivo} type="file" accept=".pdf,.csv,.txt,.ofx" className="hidden" onChange={(e) => { escolher(e.target.files?.[0]); e.target.value = ""; }} />
          <button className="px-4 py-2 rounded-lg text-sm" style={{ border: "1px solid var(--border-hairline)", color: "var(--text-secondary)" }} onClick={() => inputArquivo.current?.click()} disabled={loading}>
            Anexar extrato
          </button>
          <button className="px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-50" style={{ background: "var(--brand)", color: "var(--brand-ink)" }} onClick={enviar} disabled={loading || (!texto.trim() && !anexo)}>
            {loading ? "Auditando…" : "Auditar"}
          </button>
        </div>
      </div>
    </main>
  );
}
