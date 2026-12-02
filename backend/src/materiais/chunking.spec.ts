import { describe, expect, it } from '@jest/globals';
import { dividirEmTrechos } from './chunking';

describe('dividirEmTrechos', () => {
  it('normalizes whitespace and returns no empty chunks', () => {
    expect(
      dividirEmTrechos('  primeiro  trecho \n\n segundo trecho  '),
    ).toEqual(['primeiro trecho\nsegundo trecho']);
  });

  it('splits long documents with overlap and bounded chunk sizes', () => {
    const texto = 'a'.repeat(2500);
    const trechos = dividirEmTrechos(texto);

    expect(trechos.length).toBeGreaterThan(1);
    expect(trechos.every((trecho) => trecho.length <= 1200)).toBe(true);
    expect(trechos[0]?.slice(-200)).toBe(trechos[1]?.slice(0, 200));
    expect(trechos.join('').length).toBeGreaterThan(texto.length);
  });
});
