# CotaNexo

Aplicativo pessoal para registro e conferência de comprovantes já adquiridos. Não realiza apostas.

## Desenvolvimento

Node.js 24 LTS. `npm ci`, `npm run dev`; `npm test` e `npm run build`.
Acesse /loteria/ no servidor de desenvolvimento.

## Arquitetura

React + TypeScript + Vite; store configurada com Redux Toolkit, hooks tipados, entidades normalizadas com createEntityAdapter, persistência versionada via listener middleware e RTK Query para resultados. Zod valida dados persistidos, resultados e backups. O domínio de conferência tem testes unitários. PDF.js e Tesseract são importados sob demanda. Os documentos são processados localmente; modelos OCR são obtidos pela rede quando necessário.

## Funcionalidades

Cadastro manual em lote, OCR de prints e PDF (até 15 MB, 10 páginas), revisão obrigatória, edição, exclusão, filtros, paginação, histórico de resultados, conferência, premiações e backup JSON. O valor de compra é informado por jogo. Arquivos originais não são armazenados: conserve os comprovantes.

A conferência automática simples cobre Mega-Sena, Quina, Lotofácil, Lotomania e Super Sete de uma dezena por coluna. Para as modalidades com regras adicionais, múltiplos sorteios ou rateios específicos, use a conferência manual. Os valores são registrados apenas se houver rateio correspondente. O aplicativo não valida autenticidade ou elegibilidade de um bilhete. Confirme tudo no portal oficial.

A API do portal da Caixa não é documentada para terceiros. Há fallback Guidi e registro manual quando a consulta não funciona (inclusive CORS, limites e disponibilidade). Nenhum serviço recebe as dezenas registradas. localStorage é específico ao navegador e domínio e pode ser apagado; exporte backups.

## GitHub Pages

Crie um repositório público `cotanexo` e envie o conteúdo para a branch `main`. Em Settings → Pages → Build and deployment → Source, escolha GitHub Actions. Execute o workflow GitHub Pages se necessário. A base do Vite é determinada pelo nome do repositório no GitHub Actions. O armazenamento local legado é preservado. Não envie comprovantes nem backups ao repositório.

Referências:

- https://vite.dev/guide/static-deploy.html
- https://redux-toolkit.js.org/api/configureStore
- https://redux-toolkit.js.org/api/createEntityAdapter
- https://redux-toolkit.js.org/api/createListenerMiddleware
- https://redux-toolkit.js.org/rtk-query/overview
- https://react-redux.js.org/using-react-redux/usage-with-typescript

## Calendário de concursos

O cadastro sugere o próximo concurso informado pela API (`numeroConcursoProximo`, `dataProximoConcurso`), sem estimar datas não divulgadas. A lista de concursos realizados consulta cinco por página, reutilizando o cache RTK Query e os resultados já salvos. A data de compra e a data prevista do sorteio são campos separados; backups antigos continuam compatíveis. Concursos futuros além do próximo divulgado podem ser registrados manualmente com a data do cronograma oficial.

## Bolões

Registre bolões de comprovantes já adquiridos, o total de cotas do comprovante, participantes e cotas de cada pessoa. Vincule jogos existentes ou registre comprovantes no bolão. O vínculo é exclusivo e a exclusão do bolão preserva os jogos. O valor de cada jogo deve corresponder ao valor integral da aposta registrada; o prêmio é o integral da combinação conferida pelo motor de resultados. O rateio de valores conhecidos usa aritmética em centavos e maiores restos, sem redistribuir cotas de terceiros não cadastrados. Enquanto houver resultado, rateio ou modalidade a conferir, os prêmios conhecidos são parciais. A contribuição é calculada proporcionalmente ao custo integral, e o status "recebido" é anotado manualmente, sem transações. Os dados e backups incluem bolões e participantes, mantendo compatibilidade com backups anteriores.

## Conta e nuvem (Supabase)
A conta é opcional. A sessão do Supabase não apaga nem isola os dados locais: antes de usar um navegador compartilhado, exporte os registros e faça a limpeza local quando necessário. A seção Conta e nuvem permite salvar ou importar o backup privado com confirmação explícita, além de transferir os comprovantes vinculados. O controle de revisão rejeita sobrescritas concorrentes. O armazenamento e as tabelas usam políticas RLS por usuário; não use a chave de serviço no frontend.

O projeto está no plano gratuito e usa a migração registrada em `supabase/migrations`. Configure Authentication > URL Configuration para o endereço final do GitHub Pages, incluindo-o nas URLs de redirecionamento; para cadastro e recuperação públicos, configure um serviço SMTP próprio. Não publique credenciais secretas. O backup manual local continua disponível.

### Amigos, convites e e-mail

As migrations de amizade e compatibilidade dos convites criam a tabela privada
`cotanexo_internal.cotanexo_friends` e as RPCs autenticadas. A lista de amigos
distingue contas ainda não confirmadas, solicitações pendentes, aceitas e
recusadas. Somente amigos aceitos são selecionáveis como participantes.
O proprietário pode revogar o compartilhamento e marcar o pagamento. Excluir um
registro revoga seus convites ativos; cópias anteriormente baixadas não podem
ser revogadas.

A aplicação mantém os redirecionamentos de links antigos e também aceita códigos
de uso único na confirmação e recuperação. Os modelos opcionais
`supabase/templates/confirmation.html` (assunto: **Confirme seu e-mail**)
e `supabase/templates/recovery.html` (assunto: **Redefina sua senha**) podem
ser publicados em Authentication > Email Templates. Publique os modelos de código
**somente após** a versão da aplicação com validação OTP estar disponível.
Eles não contêm links de uso único, que podem ser consumidos por scanners de e-mail.
No SMTP do provedor transacional, desative a reescrita/rastreamento dos links de
autenticação. Use um remetente verificado e, quando houver domínio próprio,
configure DKIM, DMARC e SPF conforme a documentação do provedor.
A validação de domínio e a reputação de envio são externas ao projeto; não
desative a confirmação de e-mail para contornar filtros de spam.
