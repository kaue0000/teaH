# teaH — Frontend

Aplicação Angular para alunos e professores, integrada à API NestJS do teaH.

## Executar

Na raiz do projeto, `docker compose up` inicia o frontend em
`http://localhost:4200` e o backend em `http://localhost:3001`. O frontend usa
por padrão o backend na mesma máquina, na porta `3001`.

Para executar o Angular fora do Docker:

```bash
npm ci
npm start
```

O servidor Angular fica disponível em `http://localhost:4200`.

Para apontar o navegador a uma API em outro endereço, defina
`window.__TEAH_API_URL__` antes de iniciar a aplicação, por exemplo:

```html
<script>
  window.__TEAH_API_URL__ = 'https://api.exemplo.com';
</script>
```

## Fluxos disponíveis

- Cadastro de aluno e login pelo Firebase, autenticados pela API.
- Envio de chamados com texto ou anexo PDF/TXT, seleção de professor e histórico
  das respostas.
- Revisão de chamados pelo professor: aprovar, editar e concluir, rejeitar a
  sugestão ou gerar uma nova.
- Biblioteca de materiais privados do professor, usados como contexto nas
  sugestões da IA.

O token é mantido somente na sessão do navegador e enviado como Bearer token
para as rotas protegidas. A autorização de cada operação continua sendo
validada pelo backend.

## Verificar

```bash
npm run build
npm test -- --watch=false
```
