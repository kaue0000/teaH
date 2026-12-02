exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE documentos
      ALTER COLUMN usuario_id DROP NOT NULL,
      ADD COLUMN escopo VARCHAR(20) NOT NULL DEFAULT 'privado';

    ALTER TABLE documentos
      ADD CONSTRAINT documentos_escopo_valido_check
        CHECK (escopo IN ('privado', 'compartilhado')),
      ADD CONSTRAINT documentos_escopo_proprietario_check
        CHECK (
          (escopo = 'privado' AND usuario_id IS NOT NULL)
          OR (escopo = 'compartilhado' AND usuario_id IS NULL)
        );

    CREATE INDEX documentos_escopo_usuario_id_idx
      ON documentos(escopo, usuario_id);

    ALTER TABLE trechos_documento
      ADD COLUMN embedding_model VARCHAR(255);
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP INDEX documentos_escopo_usuario_id_idx;
    ALTER TABLE trechos_documento DROP COLUMN embedding_model;
    ALTER TABLE documentos
      DROP CONSTRAINT documentos_escopo_proprietario_check,
      DROP CONSTRAINT documentos_escopo_valido_check,
      DROP COLUMN escopo,
      ALTER COLUMN usuario_id SET NOT NULL;
  `);
};
