"use client";

import { useRef, useState } from "react";
import { Card } from "@/app/components/Card";
import { estimarCustoUsd, type PlanoDoPdf } from "@/lib/dividir-pdf";

type Anexo = { nome: string; tipo: "pdf" | "texto"; dados: string };
type Turno = { papel: "usuario" | "auditor"; texto: string; anexo?: Anexo; codigoExecutado?: boolean };

const LIMITE_BYTES = 3 * 1024 * 1024;
const LIMITE_PDF_GRANDE = 150 * 1024 * 1024;
const CABECALHO_CSV = "pagina;data;descricao;valor;saldo";
const DOLAR_APROX = 6; // só para a estimativa na tela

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
  const [preparando, setPreparando] = useState<string | null>(null);
  const [plano, setPlano] = useState<(PlanoDoPdf & { nome: string }) | null>(null);
  const [lendo, setLendo] = useState<{ feitas: number; total: number } | null>(null);
  const lidas = useRef<Map<number, { csv: string; avisos: string[] }>>(new Map());
  const cancelado = useRef(false);
  const [jaTentou, setJaTentou] = useState(false);

  async function escolher(f: File | undefined) {
    setErro(null);
    if (!f) return;
    if (!/\.(pdf|csv|txt|ofx)$/i.test(f.name)) return setErro("Envie PDF, CSV, TXT ou OFX.");
    const ehPdf = /\.pdf$/i.test(f.name);
    if (f.size > LIMITE_BYTES && !ehPdf) {
      return setErro("CSV, TXT ou OFX acima de 3 MB: divida por mês (um arquivo por mês) e envie um de cada vez.");
    }
    if (f.size > LIMITE_PDF_GRANDE) return setErro("PDF acima de 150 MB. Divida o arquivo em partes menores.");

    if (ehPdf && f.size > LIMITE_BYTES) {
      // PDF grande: divide no navegador e pede confirmação antes de gastar com a leitura.
      try {
        setPreparando("Abrindo o arquivo…");
        const { dividirPdf } = await import("@/lib/dividir-pdf");
        const p = await dividirPdf(await f.arrayBuffer(), (a, t) => setPreparando(`Analisando as páginas: ${a} de ${t}…`));
        lidas.current = new Map();
        setJaTentou(false);
        setAnexo(null);
        setPlano({ ...p, nome: f.name });
      } catch (e) {
        setErro(e instanceof Error ? e.message : "Não consegui abrir este PDF. Ele pode estar protegido por senha ou corrompido.");
      } finally {
        setPreparando(null);
      }
      return;
    }
    try {
      setPlano(null);
      setAnexo(await lerArquivo(f));
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não consegui ler o arquivo.");
    }
  }

  async function lerParte(parte: PlanoDoPdf["partes"][number]) {
    let ultimoErro = "Falha ao ler.";
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      const res = await fetch("/api/auditor/extrair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dados: parte.dados, paginaInicial: parte.paginaInicial, paginaFinal: parte.paginaFinal }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) return d as { csv: string; avisos: string[] };
      ultimoErro = d.error ?? ultimoErro;
      if (res.status === 400 || res.status === 401) break;
      await new Promise((r) => setTimeout(r, 2500 * (tentativa + 1)));
    }
    throw new Error(`Parte das páginas ${parte.paginaInicial} a ${parte.paginaFinal}: ${ultimoErro}`);
  }

  async function confirmarLeitura() {
    if (!plano) return;
    setErro(null);
    cancelado.current = false;
    setJaTentou(true);
    const pendentes = plano.partes.filter((p) => !lidas.current.has(p.numero));
    setLendo({ feitas: plano.partes.length - pendentes.length, total: plano.partes.length });
    let proxima = 0;
    let falha: string | null = null;
    const trabalhador = async () => {
      while (!falha && !cancelado.current && proxima < pendentes.length) {
        const parte = pendentes[proxima++];
        try {
          lidas.current.set(parte.numero, await lerParte(parte));
          setLendo((l) => (l ? { ...l, feitas: l.feitas + 1 } : l));
        } catch (e) {
          falha = e instanceof Error ? e.message : "Falha ao ler.";
        }
      }
    };
    await Promise.all([trabalhador(), trabalhador(), trabalhador()]);
    setLendo(null);
    if (cancelado.current) return;
    if (falha) return setErro(`${falha} O que já foi lido ficou guardado: clique em "Tentar de novo".`);

    const linhas = plano.partes.flatMap((p) => lidas.current.get(p.numero)!.csv.split("\n").filter(Boolean));
    const avisos = plano.partes.flatMap((p) => lidas.current.get(p.numero)!.avisos);
    const csv = [CABECALHO_CSV, ...linhas].join("\n");
    if (csv.length > 3_500_000) return setErro("Os lançamentos extraídos ficaram grandes demais para uma auditoria só. Envie um período menor.");
    const ilegiveis = linhas.filter((l) => l.includes("ILEGIVEL")).length;
    const nota =
      `Os lançamentos abaixo foram extraídos automaticamente de um PDF de ${plano.paginas} páginas (${plano.nome}). ` +
      (ilegiveis ? `${ilegiveis} linha(s) têm células ILEGIVEL. ` : "") +
      (avisos.length ? `Avisos da leitura: ${avisos.slice(0, 5).join(" | ")}. ` : "");
    const pedido = `${nota}\n\n${texto.trim() || "Audite este extrato: entradas, saídas, tarifas, duplicidades e divergências de saldo."}`;
    const novoAnexo: Anexo = { nome: `${plano.nome} (${plano.paginas} páginas lidas)`, tipo: "texto", dados: csv };
    setPlano(null);
    await enviarComAnexo(pedido, novoAnexo);
  }

  function cancelarPlano() {
    cancelado.current = true;
    lidas.current = new Map();
    setPlano(null);
    setLendo(null);
  }

  async function enviar() {
    if (loading || (!texto.trim() && !anexo)) return;
    await enviarComAnexo(texto.trim(), anexo);
  }

  async function enviarComAnexo(textoEnviado: string, anexoEnviado: Anexo | null) {
    const novo: Turno = { papel: "usuario", texto: textoEnviado, ...(anexoEnviado ? { anexo: anexoEnviado } : {}) };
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
        Antes de enviar, apague ou tape CPF, número da conta, cartão e senha. Em texto e CSV o sistema mascara CPF e cartão sozinho. PDF pequeno vai como está; PDF grande tem CPF e conta removidos durante a leitura. Nada fica salvo no JuriTech.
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

      {preparando && (
        <p className="text-sm" style={{ color: "var(--text-muted)" }}>{preparando}</p>
      )}

      {plano && (
        <Card className="space-y-3">
          <div className="text-sm font-medium">Arquivo grande: vou ler por partes</div>
          <div className="text-sm space-y-1" style={{ color: "var(--text-secondary)" }}>
            <div>📎 {plano.nome} ({(plano.bytesTotal / 1e6).toFixed(1)} MB, {plano.paginas} páginas)</div>
            <div>Será dividido em <strong>{plano.partes.length} partes</strong>. Cada uma é lida por um ajudante, 3 ao mesmo tempo, e depois o auditor confere tudo junto.</div>
            <div>
              Custo estimado: <strong>cerca de R$ {Math.max(1, Math.round(estimarCustoUsd(plano.paginas) * DOLAR_APROX))}</strong> na sua conta da Anthropic.
              É uma estimativa e pode variar. Escaneado e borrado custa mais.
            </div>
            <div className="text-xs" style={{ color: "var(--text-muted)" }}>
              Se um número não estiver legível, ele é marcado como ILEGIVEL e não é chutado. CPF e conta são removidos na leitura.
            </div>
          </div>
          {lendo ? (
            <div className="space-y-1">
              <div className="h-2 rounded-full overflow-hidden" style={{ background: "var(--surface-card-hover)" }}>
                <div className="h-full" style={{ width: `${(lendo.feitas / lendo.total) * 100}%`, background: "var(--brand)" }} />
              </div>
              <div className="text-xs" style={{ color: "var(--text-muted)" }}>Lendo: parte {Math.min(lendo.feitas + 1, lendo.total)} de {lendo.total}…</div>
              <button className="text-sm" style={{ color: "var(--text-secondary)" }} onClick={() => { cancelado.current = true; }}>Cancelar</button>
            </div>
          ) : (
            <div className="flex gap-2 items-center">
              <button className="px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "var(--brand)", color: "var(--brand-ink)" }} onClick={confirmarLeitura}>
                {jaTentou ? "Tentar de novo" : "Ler e auditar"}
              </button>
              <button className="text-sm" style={{ color: "var(--text-secondary)" }} onClick={cancelarPlano}>Cancelar</button>
            </div>
          )}
        </Card>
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
          disabled={loading || !!lendo}
        />
        <div className="flex gap-2">
          <input ref={inputArquivo} type="file" accept=".pdf,.csv,.txt,.ofx" className="hidden" onChange={(e) => { escolher(e.target.files?.[0]); e.target.value = ""; }} />
          <button className="px-4 py-2 rounded-lg text-sm" style={{ border: "1px solid var(--border-hairline)", color: "var(--text-secondary)" }} onClick={() => inputArquivo.current?.click()} disabled={loading || !!lendo || !!preparando}>
            Anexar extrato
          </button>
          <button className="px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-50" style={{ background: "var(--brand)", color: "var(--brand-ink)" }} onClick={enviar} disabled={loading || !!lendo || !!plano || (!texto.trim() && !anexo)}>
            {loading ? "Auditando…" : "Auditar"}
          </button>
        </div>
      </div>
    </main>
  );
}
