exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE documentos
      ADD COLUMN ativo BOOLEAN NOT NULL DEFAULT TRUE;

    CREATE INDEX documentos_ativos_escopo_nome_idx
      ON documentos(escopo, nome)
      WHERE ativo = TRUE;
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP INDEX documentos_ativos_escopo_nome_idx;
    ALTER TABLE documentos DROP COLUMN ativo;
  `);
};
