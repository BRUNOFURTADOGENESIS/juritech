// Cadastro inicial dos tipos de caso do piloto (Escritório Eduardo Corte):
// trabalhista, bancário, agro e ambiental.
//
// Uso:  DATABASE_URL=... node prisma/seed-tipos.mjs
//
// Seguro pra rodar mais de uma vez: tipo que já existe (pelo nome) é PULADO, nunca
// sobrescrito — então qualquer ajuste feito depois no dashboard não se perde.
//
// ⚠ VALORES A CONFIRMAR: `honorarioInicialPadrao` e `percentualExitoPadrao` abaixo são
// valores provisórios de partida, definidos pelo modelo de cobrança combinado
// (trabalhista = só êxito, R$ 0 de entrada; demais = entrada recebível + êxito).
// Confirme com o Dr. Eduardo ANTES de gerar o primeiro contrato.
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const TIPOS = [
  // ───────── TRABALHISTA — só êxito ─────────
  {
    nome: "Reconhecimento de Vínculo e Verbas Trabalhistas",
    nicho: "trabalhista",
    honorarioInicialPadrao: 0,
    percentualExitoPadrao: 0.3,
    requisitos: [
      "Você trabalhou sem carteira assinada, ou foi dispensado(a) sem receber todas as verbas rescisórias?",
      "Por quanto tempo trabalhou nessa empresa, e quando saiu (ou ainda está lá)?",
      "Sua saída ou o último dia de trabalho foi há menos de 2 anos? (o prazo para entrar com a ação é de 2 anos após o fim do contrato)",
      "Você tem algum documento, mensagem, testemunha ou comprovante de pagamento que mostre que trabalhou lá?",
    ],
  },
  {
    nome: "Horas Extras e Desvio de Função",
    nicho: "trabalhista",
    honorarioInicialPadrao: 0,
    percentualExitoPadrao: 0.3,
    requisitos: [
      "Você fazia horas extras, trabalhava em feriados/fins de semana ou exercia função diferente da registrada, sem receber corretamente por isso?",
      "Seu contrato terminou há menos de 2 anos, ou ainda está em vigor?",
      "Existe algum registro (ponto, mensagens, escalas, testemunhas) que comprove os horários ou a função exercida?",
    ],
  },
  {
    nome: "Acidente ou Doença do Trabalho",
    nicho: "trabalhista",
    honorarioInicialPadrao: 0,
    percentualExitoPadrao: 0.3,
    requisitos: [
      "Você sofreu um acidente ou desenvolveu uma doença que tenha relação com o trabalho?",
      "Foi emitida a CAT (Comunicação de Acidente de Trabalho) ou há laudo/atestado médico ligando o problema ao trabalho?",
      "Ficou com alguma sequela, ou precisou se afastar do trabalho?",
      "O acidente ou a descoberta da doença foi há menos de 2 anos?",
    ],
  },

  // ───────── BANCÁRIO — entrada recebível + êxito ─────────
  {
    nome: "Revisão de Contrato Bancário (juros abusivos)",
    nicho: "bancario",
    honorarioInicialPadrao: 1500,
    percentualExitoPadrao: 0.2,
    requisitos: [
      "Qual o tipo de contrato: financiamento, empréstimo, cartão, cheque especial ou outro? Com qual banco?",
      "Você tem uma cópia do contrato e/ou os extratos ou boletos das parcelas?",
      "Você acha que os juros ou tarifas cobrados são maiores do que o combinado ou do que o mercado pratica?",
      "O contrato ainda está em andamento, ou está em atraso/cobrança?",
    ],
  },
  {
    nome: "Descontos ou Empréstimo Não Reconhecido (fraude bancária)",
    nicho: "bancario",
    honorarioInicialPadrao: 1500,
    percentualExitoPadrao: 0.2,
    requisitos: [
      "Aconteceram descontos, empréstimos ou transações na sua conta ou benefício que você não reconhece ou não autorizou?",
      "Desde quando isso acontece e qual o valor total aproximado?",
      "Você já reclamou ao banco (protocolo, e-mail, ouvidoria) e teve negativa ou ficou sem resposta?",
      "Você tem extratos, protocolos ou prints que mostrem os descontos?",
    ],
  },

  // ───────── AGRO — entrada recebível + êxito ─────────
  {
    nome: "Dívida Rural e Crédito Rural (renegociação/prorrogação)",
    nicho: "agro",
    honorarioInicialPadrao: 3000,
    percentualExitoPadrao: 0.2,
    requisitos: [
      "Você é produtor rural (pessoa física ou jurídica) com dívida de crédito rural, CPR, cédula rural ou financiamento da atividade?",
      "Qual o valor aproximado da dívida e com qual banco ou credor?",
      "O que causou a dificuldade de pagar: seca, geada, quebra de safra, queda de preço, outro?",
      "Você tem o contrato/cédula e documentos da propriedade ou da atividade rural?",
      "Já recebeu cobrança, protesto, execução ou ameaça de perder a terra ou a safra?",
    ],
  },

  // ───────── AMBIENTAL — entrada recebível + êxito ─────────
  {
    nome: "Defesa em Auto de Infração Ambiental",
    nicho: "ambiental",
    honorarioInicialPadrao: 3000,
    percentualExitoPadrao: 0.15,
    requisitos: [
      "Você recebeu um auto de infração, embargo ou multa ambiental (IBAMA, órgão estadual ou municipal)?",
      "Qual a data do recebimento? (o prazo de defesa administrativa costuma ser curto, então precisamos saber)",
      "Você tem uma cópia do auto de infração e dos documentos da área (matrícula, CAR, licenças)?",
      "Qual o valor da multa e se houve embargo ou apreensão?",
    ],
  },
  {
    nome: "Regularização Ambiental Rural (CAR, Reserva Legal, APP)",
    nicho: "ambiental",
    honorarioInicialPadrao: 3000,
    percentualExitoPadrao: 0.15,
    requisitos: [
      "Você é proprietário ou possuidor de imóvel rural com pendência ambiental (CAR, Reserva Legal, APP, licença)?",
      "Qual a pendência: CAR com inconsistência, passivo de Reserva Legal/APP, falta de licença, notificação do órgão?",
      "Você tem a matrícula do imóvel e o recibo do CAR?",
      "Existe notificação, autuação ou processo em andamento relacionado a isso?",
    ],
  },
];

async function main() {
  let criados = 0;
  let pulados = 0;
  for (const t of TIPOS) {
    const existe = await prisma.tipoCaso.findUnique({ where: { nome: t.nome } });
    if (existe) {
      pulados++;
      console.log(`= já existe, mantido: ${t.nome}`);
      continue;
    }
    await prisma.tipoCaso.create({
      data: {
        nome: t.nome,
        nicho: t.nicho,
        honorarioInicialPadrao: t.honorarioInicialPadrao,
        percentualExitoPadrao: t.percentualExitoPadrao,
        requisitos: {
          create: t.requisitos.map((pergunta, i) => ({ ordem: i + 1, pergunta, obrigatorio: true })),
        },
      },
    });
    criados++;
    console.log(`+ criado: ${t.nome} (${t.nicho})`);
  }
  console.log(`\nFeito: ${criados} criado(s), ${pulados} já existia(m).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
