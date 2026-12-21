// Divide um PDF grande em partes pequenas, no navegador (o arquivo não sobe inteiro).
// Motivo: a Vercel recusa envios acima de 4,5 MB, então cada parte precisa ficar bem abaixo disso.
import { PDFDocument } from "pdf-lib";

export type ParteDoPdf = { numero: number; paginaInicial: number; paginaFinal: number; bytes: number; dados: string };
export type PlanoDoPdf = { paginas: number; partes: ParteDoPdf[]; bytesTotal: number };

const MAX_BYTES_PARTE = 2_000_000; // ~2,7 MB depois de virar base64, longe do teto de 4,5 MB
const MAX_PAGINAS_PARTE = 15; // limita também o tamanho da resposta de cada ajudante
const MAX_BYTES_PAGINA = 3_000_000;

function paraBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

const respirar = () => new Promise<void>((r) => setTimeout(r, 0));

export async function dividirPdf(
  buffer: ArrayBuffer,
  aoProgredir?: (feito: number, total: number) => void
): Promise<PlanoDoPdf> {
  const origem = await PDFDocument.load(buffer, { updateMetadata: false });
  const n = origem.getPageCount();

  // 1) tamanho de cada página isolada (a soma superestima, o que é seguro)
  const tamanhos: number[] = [];
  for (let i = 0; i < n; i++) {
    const d = await PDFDocument.create();
    const [p] = await d.copyPages(origem, [i]);
    d.addPage(p);
    tamanhos.push((await d.save()).length);
    if (i % 4 === 3) {
      aoProgredir?.(i + 1, n);
      await respirar();
    }
  }
  const maior = Math.max(...tamanhos);
  if (maior > MAX_BYTES_PAGINA) {
    throw new Error(
      `Uma página sozinha tem ${(maior / 1e6).toFixed(1)} MB. Reduza a qualidade ou comprima o PDF antes de enviar.`
    );
  }

  // 2) agrupa páginas seguidas até o limite de bytes ou de páginas
  const grupos: [number, number][] = [];
  let ini = 0;
  let soma = 0;
  for (let i = 0; i < n; i++) {
    if (i > ini && (soma + tamanhos[i] > MAX_BYTES_PARTE || i - ini >= MAX_PAGINAS_PARTE)) {
      grupos.push([ini, i - 1]);
      ini = i;
      soma = 0;
    }
    soma += tamanhos[i];
  }
  grupos.push([ini, n - 1]);

  // 3) monta cada parte como um PDF próprio
  const partes: ParteDoPdf[] = [];
  for (let g = 0; g < grupos.length; g++) {
    const [a, b] = grupos[g];
    const d = await PDFDocument.create();
    const idx = Array.from({ length: b - a + 1 }, (_, k) => a + k);
    for (const p of await d.copyPages(origem, idx)) d.addPage(p);
    const bytes = await d.save();
    partes.push({ numero: g + 1, paginaInicial: a + 1, paginaFinal: b + 1, bytes: bytes.length, dados: paraBase64(bytes) });
    await respirar();
  }

  return { paginas: n, partes, bytesTotal: buffer.byteLength };
}

// Estimativa de custo (em dólares) das leituras + a auditoria final. É uma estimativa, não um valor garantido.
export function estimarCustoUsd(paginas: number): number {
  const leitura = paginas * (2500 * 2 + 1000 * 10) / 1e6; // ~2.500 tokens de entrada e ~1.000 de saída por página, a US$ 2 e US$ 10 por milhão
  const auditoria = 1.5;
  return leitura + auditoria;
}
