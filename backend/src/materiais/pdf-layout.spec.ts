import { describe, expect, it } from '@jest/globals';
import { formatarPaginaPdf } from './pdf-layout';

function item(str: string, x: number, y: number) {
  return {
    str,
    transform: [1, 0, 0, 1, x, y],
  };
}

describe('formatarPaginaPdf', () => {
  it('preserves weekday-to-time associations from visual timetable columns', () => {
    const texto = formatarPaginaPdf([
      item('Segunda', 152, 739),
      item('Terça', 227, 739),
      item('Quarta', 302, 739),
      item('Quinta', 377, 739),
      item('Sexta', 452, 739),
      item('07:00-08:00', 77, 715),
      item('8º ano B', 152, 714),
      item('08:30-09:30', 77, 664),
      item('Atendiment', 152, 663),
      item('o', 152, 650),
      item('a', 162, 650),
      item('alunos', 172, 650),
      item('7º', 227, 663),
      item('ano', 242, 663),
      item('B', 265, 663),
      item('8º', 302, 663),
      item('ano', 317, 663),
      item('B', 340, 663),
      item('09:30-10:30', 77, 609),
      item('7º ano A', 152, 609),
      item('Atendiment', 377, 609),
      item('o', 377, 595),
      item('a', 387, 595),
      item('alunos', 397, 595),
      item('10:30-11:30', 77, 557),
      item('7º ano A', 227, 556),
      item('7º', 377, 556),
      item('ano', 392, 556),
      item('B', 415, 556),
      item('Atendimento a alunos: horários de orientação.', 72, 493),
    ]);

    expect(texto).toContain(
      'Horário 09:30-10:30: segunda: 7º ano A; quinta: Atendimento a alunos.',
    );
    expect(texto).toContain(
      'Horário 10:30-11:30: terça: 7º ano A; quinta: 7º ano B.',
    );
    expect(texto).not.toContain('sexta: Atendimento a alunos');
  });
});
