interface PdfTextItem {
  str: string;
  transform?: number[];
}

interface PositionedText {
  texto: string;
  x: number;
  y: number;
}

interface TextLine {
  y: number;
  itens: PositionedText[];
}

const TOLERANCIA_LINHA = 2;
const DIAS_SEMANA = [
  'segunda',
  'terça',
  'quarta',
  'quinta',
  'sexta',
  'sábado',
  'domingo',
];
const PADRAO_HORARIO = /^\d{1,2}:\d{2}\s*[-–]\s*\d{1,2}:\d{2}$/;

function normalizarEspacos(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim();
}

function agruparLinhas(itens: PositionedText[]): TextLine[] {
  const linhas: TextLine[] = [];

  for (const item of [...itens].sort((a, b) => b.y - a.y || a.x - b.x)) {
    let linha = linhas.find(
      (candidata) => Math.abs(candidata.y - item.y) <= TOLERANCIA_LINHA,
    );
    if (!linha) {
      linha = { y: item.y, itens: [] };
      linhas.push(linha);
    }
    linha.itens.push(item);
  }

  return linhas
    .map((linha) => ({
      ...linha,
      itens: linha.itens.sort((a, b) => a.x - b.x),
    }))
    .sort((a, b) => b.y - a.y);
}

function textoDaLinha(linha: TextLine): string {
  return normalizarEspacos(linha.itens.map((item) => item.texto).join(' '));
}

function formatarTextoCelula(itens: PositionedText[]): string {
  const linhas = agruparLinhas(itens);
  let resultado = '';
  let posicaoInicialAnterior: number | undefined;

  for (const linha of linhas) {
    const texto = textoDaLinha(linha);
    const primeiraPalavra = texto.split(' ', 1)[0];
    if (
      primeiraPalavra?.length === 1 &&
      resultado &&
      posicaoInicialAnterior !== undefined &&
      linha.itens[0].x <= posicaoInicialAnterior + 1 &&
      /[a-záàâãéêíóôõúüç]$/i.test(resultado)
    ) {
      const restante = texto.slice(primeiraPalavra.length).trimStart();
      resultado = `${resultado}${primeiraPalavra}${restante ? ` ${restante}` : ''}`;
    } else {
      resultado = [resultado, texto].filter(Boolean).join(' ');
    }
    posicaoInicialAnterior = linha.itens[0]?.x;
  }

  return resultado;
}

function diaDoItem(texto: string): string | undefined {
  const normalizado = normalizarEspacos(texto)
    .toLocaleLowerCase('pt-BR')
    .replace(/-feira$/, '');
  return DIAS_SEMANA.find((dia) => dia === normalizado);
}

function extrairTabelaDeHorarios(linhas: TextLine[]): string[] | undefined {
  const cabecalho = linhas.find((linha) => {
    const dias = linha.itens
      .map((item) => diaDoItem(item.texto))
      .filter((dia): dia is string => dia !== undefined);
    return dias.length >= 3;
  });
  if (!cabecalho) {
    return undefined;
  }

  const colunas = cabecalho.itens.flatMap((item) => {
    const dia = diaDoItem(item.texto);
    return dia ? [{ dia, x: item.x }] : [];
  });
  if (colunas.length < 3) {
    return undefined;
  }

  const linhasHorario = linhas.flatMap((linha) => {
    const itemHorario = linha.itens.find((item) =>
      PADRAO_HORARIO.test(normalizarEspacos(item.texto)),
    );
    return itemHorario
      ? [{ linha, horario: normalizarEspacos(itemHorario.texto) }]
      : [];
  });
  if (!linhasHorario.length) {
    return undefined;
  }

  const saida = ['Tabela de horários, organizada por dia da semana:'];
  const primeiroCabecalho = colunas[0];
  const penultimoCabecalho = colunas[colunas.length - 2];
  const ultimoCabecalho = colunas.at(-1);
  const itemHorario = linhasHorario[0].linha.itens.find((item) =>
    PADRAO_HORARIO.test(normalizarEspacos(item.texto)),
  );
  const limiteEsquerdo = itemHorario
    ? (itemHorario.x + primeiroCabecalho.x) / 2
    : Number.NEGATIVE_INFINITY;
  const limiteDireito =
    ultimoCabecalho && penultimoCabecalho
      ? ultimoCabecalho.x + (ultimoCabecalho.x - penultimoCabecalho.x) / 2
      : Number.POSITIVE_INFINITY;
  const espacamentoEntreUltimasLinhas =
    linhasHorario.length > 1
      ? linhasHorario.at(-2)!.linha.y - linhasHorario.at(-1)!.linha.y
      : 0;
  const limiteInferiorTabela =
    linhasHorario.at(-1)!.linha.y - espacamentoEntreUltimasLinhas / 2;

  for (let indice = 0; indice < linhasHorario.length; indice += 1) {
    const atual = linhasHorario[indice];
    const proxima = linhasHorario[indice + 1];
    const limiteInferior = proxima
      ? (atual.linha.y + proxima.linha.y) / 2
      : limiteInferiorTabela;
    const celulas = new Map<string, PositionedText[]>();

    for (const linha of linhas) {
      if (linha === cabecalho) {
        continue;
      }
      for (const item of linha.itens) {
        if (
          item.texto === atual.horario ||
          PADRAO_HORARIO.test(normalizarEspacos(item.texto)) ||
          item.y > atual.linha.y + TOLERANCIA_LINHA ||
          item.y <= limiteInferior ||
          item.x < limiteEsquerdo ||
          item.x > limiteDireito
        ) {
          continue;
        }

        const indiceColuna = colunas.findLastIndex(
          (coluna) => item.x >= coluna.x,
        );
        const colunaMaisProxima =
          colunas[Math.max(0, indiceColuna)] ?? colunas[0];
        if (!colunaMaisProxima) {
          continue;
        }
        const itensCelula = celulas.get(colunaMaisProxima.dia) ?? [];
        itensCelula.push(item);
        celulas.set(colunaMaisProxima.dia, itensCelula);
      }
    }

    const valores = [...celulas.entries()]
      .map(([dia, itens]) => ({
        dia,
        texto: formatarTextoCelula(itens),
      }))
      .filter((celula) => celula.texto)
      .map((celula) => `${celula.dia}: ${celula.texto}`);
    saida.push(`Horário ${atual.horario}: ${valores.join('; ')}.`);
  }

  return saida;
}

export function formatarPaginaPdf(itensPdf: PdfTextItem[]): string {
  const itens = itensPdf
    .map((item) => {
      const coordenadas = item.transform;
      const texto = normalizarEspacos(item.str);
      if (!texto || !coordenadas || coordenadas.length < 6) {
        return undefined;
      }
      return {
        texto,
        x: coordenadas[4],
        y: coordenadas[5],
      };
    })
    .filter((item): item is PositionedText => item !== undefined);

  const linhas = agruparLinhas(itens);
  const tabela = extrairTabelaDeHorarios(linhas);
  if (tabela) {
    const cabecalhoTabela = linhas.find(
      (linha) =>
        linha.itens.filter((item) => diaDoItem(item.texto)).length >= 3,
    );
    const linhasHorario = linhas.filter((linha) =>
      linha.itens.some((item) =>
        PADRAO_HORARIO.test(normalizarEspacos(item.texto)),
      ),
    );
    const distanciaUltimasLinhas =
      linhasHorario.length > 1
        ? linhasHorario.at(-2)!.y - linhasHorario.at(-1)!.y
        : 0;
    const limiteInferiorTabela =
      linhasHorario.at(-1)!.y - distanciaUltimasLinhas / 2;
    const linhasTexto = linhas
      .filter(
        (linha) =>
          !cabecalhoTabela ||
          linha.y > cabecalhoTabela.y ||
          linha.y < limiteInferiorTabela,
      )
      .map(textoDaLinha)
      .filter(Boolean);
    return [...tabela, ...linhasTexto].join('\n');
  }

  return linhas.map(textoDaLinha).filter(Boolean).join('\n');
}

export function normalizarTextoMaterial(texto: string): string {
  return texto
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((linha) => linha.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
    .trim();
}
