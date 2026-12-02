const TAMANHO_TRECHO = 1200;
const SOBREPOSICAO_TRECHO = 200;

export function dividirEmTrechos(texto: string): string[] {
  const normalizado = texto
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((linha) => linha.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
    .trim();
  const trechos: string[] = [];
  let inicio = 0;

  while (inicio < normalizado.length) {
    let fim = Math.min(inicio + TAMANHO_TRECHO, normalizado.length);

    if (fim < normalizado.length) {
      const limiteBusca = inicio + Math.floor(TAMANHO_TRECHO * 0.7);
      const pontoDeCorte = Math.max(
        normalizado.lastIndexOf('. ', fim),
        normalizado.lastIndexOf(' ', fim),
        normalizado.lastIndexOf('\n', fim),
      );
      if (pontoDeCorte > limiteBusca) {
        fim = pontoDeCorte + 1;
      }
    }

    const trecho = normalizado.slice(inicio, fim).trim();
    if (trecho) {
      trechos.push(trecho);
    }

    if (fim === normalizado.length) {
      break;
    }

    inicio = Math.max(fim - SOBREPOSICAO_TRECHO, inicio + 1);
  }

  return trechos;
}
