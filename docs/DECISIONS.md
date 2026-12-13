# Novomec — decisões

A solicitação da Fase 0 prevalece sobre o [brainstorm](../brainstorm.md). Este registro acompanha o [blueprint](PRODUCT_BLUEPRINT.md) e o [roadmap](ROADMAP.md).

## Decisões tomadas

- **SSD canônico.** `../SSD.md` é a fonte única atual de requisitos de produto e interface. As decisões anteriores permanecem como histórico; requisitos explícitos mais recentes do Giovani complementam o SSD, e divergências são registradas sem apagar decisões antigas.
- **Modo exclusivo por conta, decisão de 11/12/2026.** Vale um modo ativo, Trabalho ou Contratação. A escolha no login inicia a conta nova ou pendente. Alteração explícita no perfil preserva os dados salvos de ambos os tipos sem ativá-los juntos. Ficam pendentes o tratamento de vagas, candidaturas, conversas e compromissos em andamento após uma troca e a resolução individual de contas legadas com os dois modos.
- **Mapa Google.** Giovani aprovou os estados independentes “Vagas abertas agora” (status aberta e prazo vigente) e “Costumam contratar” (ao menos três vagas distintas publicadas nos 90 dias móveis anteriores, usando a data de publicação; limite de 90 dias inclusivo, datas futuras excluídas). Publicações canceladas ou expiradas continuam no histórico. Um lugar pode pertencer aos dois grupos. Lista e mapa sincronizados, rótulos além da cor e apenas localização comercial pública autorizada. Implementação local coleta coordenadas comerciais opcionais sob consentimento, valida o par e não solicita GPS nem usa geocodificação. O WALL-E autorizou e validou uma Demo Key sem custo em processo temporário isolado de loopback, depois encerrado; confirmou mapa Google, marcadores, sincronização e filtro recorrente em 360 px. Isso não configura chave/Map ID de produção nem autoriza cobrança; no processo normal sem configuração, carregar somente após clique e manter a lista útil.

- Plataforma gratuita para Limeira e região, voltada a alimentação e entretenimento, com foco em diárias e suporte a vagas fixas.
- Uma conta Google para trabalhar ou contratar, conforme a decisão de modo exclusivo acima. Perfil estruturado com funções pré-cadastradas, experiência por função, disponibilidade e localização.
- Seleção, aceite e avaliação registrados na plataforma. Contato por chat interno ou WhatsApp. Web Push complementa a caixa de entrada.
- WhatsApp declarado e confirmado pelas contrapartes com códigos de uso único. Nova reivindicação de número vinculado abre disputa.
- Avaliações cegas de compromissos confirmados. Evidências e reputação separadas por atuação e por função do trabalhador.
- Monólito Next.js, React e TypeScript com PostgreSQL, Drizzle, Tailwind e fotos por adaptador. Desenvolvimento local no Windows com dados fictícios.
- Pix estático voluntário e sem vantagem. SEO orgânico com conteúdo útil e vagas reais. Publicação, domínio e contas externas ficam para outra etapa.

## Hipóteses abandonadas

| Hipótese | Direção adotada |
| --- | --- |
| Currículo anexado ou perfil dependente de redação | Campos estruturados e complemento curto opcional. |
| Senha, link mágico ou leitura de telefone do Google/chip | Login Google básico e confirmação do contato pela contraparte. |
| Baileys apenas recebendo, API oficial, SMS ou RCS | Troca manual de códigos entre as pessoas. |
| Pré-cadastro ou acesso por lista de números do grupo | Cadastro voluntário sem importar a lista. |
| Papel permanente, tenant por modo ou confirmação unilateral | Uma conta, modo exclusivo e confirmações recíprocas. A decisão original de dois modos simultâneos foi substituída em 11/12/2026. |
| Jornada só pelo WhatsApp, avaliação unilateral ou nota solta | Chat interno, avaliações dos dois lados e evidência junto da confiabilidade. |
| Jev, OpenRouter, geração assistida ou dezenas de modelos | Linha composta pelos campos e ranking determinístico. |
| SQLite inicial ou banco remoto obrigatório | PostgreSQL local desde a primeira migração. |
| WebSocket próprio desde o início | Consulta incremental, caixa de entrada e Web Push. |
| Cobrança, vantagem por Pix ou divulgação automatizada | Gratuidade, apoio voluntário e aquisição fora do escopo técnico. |

## Decisões após revisão do Muse

- **D1.** Vaga fixa registra só o primeiro período acordado, delimitado antes do aceite.
- **D2.** Aceite bilateral habilita reputação. Qualquer participante pode cancelar até o início agendado; o servidor aplica esse limite, registra ator e horário, não altera reputação e não reabre a vaga automaticamente. Ocorrências após o início não são cancelamento pré-início; fluxo, evidência, prazos e contestação ainda exigem decisão. Pagamento fica elegível no vencimento. Revelar quando ambos enviarem ou sete dias após ambos estarem aptos a avaliar todos os campos aplicáveis.
- **D3.** Consentimento explícito e revogável do titular por contexto de conversa aceita ou compromisso selecionado ou aceito. Conservar as regras de código curto e confirmação bilateral do blueprint.
- **D9 — conversa contextual.** Uma conversa contextual fica ligada a uma candidatura. Qualquer uma das duas partes legítimas pode solicitar; apenas a contraparte aceita ou recusa; qualquer participante pode encerrar após o aceite. O interesse, a seleção ou o compromisso não iniciam conversa. Um registro único por candidatura; recusa e encerramento são terminais nesta etapa. Após o aceite, uma caixa de entrada e mensagens internas de texto simples ficam disponíveis somente às partes, enquanto a conversa estiver aberta e não houver bloqueio. Isso não concede contato: consentimento de telefone segue separado em D3.
- **D5.** Usar PostgreSQL portátil 17.12-3 no Windows, com SHA-256 oficial, dados fora do OneDrive e listener em loopback. Auth.js com adaptador Drizzle e sessão no PostgreSQL. Contêiner permanece como opção futura.
- **Modelagem futura.** Conversa com aceite explícito e capacidade de vaga com padrão 1. A Fase 1 cria apenas o esquema de conta, identidade, sessão e perfil mínimo.

## Atualização — mensagens internas em conversa aceita — 10/12/2026

- Migrações `0011_wet_morlocks.sql` e `0012_jittery_dakota_north.sql` criam `conversation_messages`, `participant_blocks` e índice de contexto para limpeza. O conteúdo é texto simples e não é escrito em eventos ou logs pela aplicação. A validação no servidor limita corpo a 2.000 caracteres, consulta por cursor de até 30 mensagens e limita a caixa de entrada a 50 conversas.
- O teto temporário de segurança é 20 mensagens por participante por conversa em 60 segundos; validar esse número no piloto. O desbloqueio ainda não tem regra de produto; esta etapa não apresenta ação de desbloquear.
- A conversa aceita preserva mensagens após encerramento, em modo somente leitura. Recusada ou pendente não admite mensagem. O bloqueio é entre as duas contas em todas as conversas: autor e hora ficam na tabela de bloqueio, não no conteúdo da mensagem. Candidatura e compromisso não são alterados.

## Atualização — PWA offline com cache público mínimo — 11/12/2026

- A página offline é neutra e não usa sessão nem dados privados. A tela que já estava aberta pode continuar na memória do navegador, mas o app não promete nem persiste conteúdo autenticado para leitura offline.
- O Cache Storage permite apenas a tela offline, o manifesto e os ícones públicos da aplicação. HTML de navegação (inclusive autenticado), APIs/RSC, cookies/sessão, avisos, conversas, contatos, perfis e fotos privadas nunca entram no cache.
- Cache versionado é removido somente dentro do prefixo pertencente ao Freela Limeira; caches de outras aplicações permanecem. Web Push não faz parte deste recorte.
- Regra aprovada por Giovani/WALL-E em 11/12/2026 e detalhada na seção Notificações e PWA do SSD canônico.

## Atualização — SEO local sem domínio presumido — 11/12/2026

- Títulos, descrições e Open Graph descrevem a prévia atual sem prometer pagamentos ou avaliações. Não configurar domínio canônico a partir de localhost, URL de autenticação, nome de projeto ou endereço do preview.
- A indexação pública exige `PUBLIC_SITE_URL` explicitamente configurada como origem HTTPS de produção. Sem ela, a landing é `noindex`, `robots.txt` bloqueia o rastreamento e o sitemap fica vazio.
- Com uma origem pública configurada, páginas privadas, busca de profissionais, rotas de demo/fixture e telas operacionais seguem fora do índice. Detalhes indexáveis limitam-se a vagas vigentes não demonstrativas e usam metadados estruturados sem dados de contato, endereço exato ou texto livre. O sitemap permanece limitado à landing até haver páginas úteis verificadas.

## Atualização — Web Push opt-in e seguro por padrão — 11/12/2026

- O opt-in é por dispositivo e começa desligado. A aplicação só chama o pedido de permissão após ação explícita do titular, mostra suporte/recusa/estado ativo e permite revogar a inscrição atual. Sem configuração completa, suporte ou permissão, a caixa interna `/avisos` continua disponível e nenhuma inscrição é criada.
- Inscrições pertencem à conta autenticada. O endpoint do provedor é validado contra hosts públicos conhecidos, guardado cifrado com chave dedicada e nunca aparece em URL, resposta, log ou auditoria; lookup usa SHA-256. A rota é same-origin e os dados são limitados. Revogação autentica o titular, desativa a inscrição e expira as entregas pendentes daquele dispositivo.
- Cada aviso existente elegível pode criar entregas deduplicadas na mesma transação somente quando o serviço está explicitamente ativo em produção. O payload tem título/corpo fixos, não carrega dados livres/privados/IDs e o service worker ignora conteúdo recebido, exibindo texto genérico. Clique sempre abre `/avisos`.
- A fila tem janela técnica de 24 horas, no máximo três tentativas e atrasos curtos limitados; a configuração local/padrão fica desligada. O dispatcher só roda por comando explícito, exige `NODE_ENV=production` mais VAPID, chave de cifragem e flag de ativação; nenhuma chave ou chamada real foi usada nesta rodada. O WALL-E retesta a interface e qualquer entrega somente depois de configuração aprovada.
- Justificativa da dependência: `web-push` realiza VAPID e criptografia do protocolo Web Push; não implementar esses padrões criptográficos manualmente. A biblioteca é instalada, mas não foi executada contra provedor nesta rodada. A instalação informou quatro alertas moderados agregados no audit de dependências; não foram auditados nem atribuídos aqui a um pacote específico.

## Clarificação de D3 — consentimento contextual de telefone — 10/12/2026

- A redação antiga de D3 mencionava compromisso “selecionado ou aceito”. Ela fica registrada acima como histórico e não define a elegibilidade atual. Prevalece o SSD canônico e a orientação mais recente: só uma conversa com estado `aceita` e ainda aberta, ou compromisso em estado `confirmado` pelos dois lados, pode exibir telefone. Candidatura selecionada e proposta `aguardando_aceite` não bastam.
- O titular concede consentimento explícito, independente, revogável e por contexto; o padrão inicial é desligado. O número guardado é normalizado no servidor e cifrado. Mudança do número revoga consentimentos existentes; bloqueio entre a dupla revoga as exibições futuras dos contextos atuais, sem criar política de desbloqueio.
- O recorte local não verifica o número por código, não confirma identidade, não chama nem abre WhatsApp e não cria fluxo de disputa. O telefone aparece como declarado, não verificado. Nenhuma regra para exibição depois do início do compromisso foi aprovada; a implementação não inventa corte temporal.
- Testes e fixture usam somente o sentinela impossível com DDD 00, aceito apenas em modo demo local. Para dados reais, a futura implantação depende de processo de verificação por código e configuração de uma chave de cifragem própria fora do repositório.

## Pendências e recomendações

A Fase 0 pode ser revisada com as propostas abaixo. A escrita de código depende de aprovação e autorização explícita.

| ID e prazo | Questão | Recomendação e impacto | Alternativa e impacto |
| --- | --- | --- | --- |
| D4 · antes da Fase 4 | Como iniciar pesos, destaque para novos e revelação? | Fórmula versionada, até uma posição por cinco para novos compatíveis, revelação bilateral ou após sete dias. Simular baixa amostra e conluio. | Revelar só quando ambos enviarem reduz exposição unilateral e permite que o silêncio bloqueie histórico. Remover a reserva simplifica e pode concentrar visibilidade. |
| D6 · antes da Fase 5 | Como moderar número disputado e definir retenção? | Acesso administrativo por caso, revisão manual de números reciclados e retenção curta por tipo de registro. Aprovar prazos e exclusão antes de usar dados reais. | Reter por mais tempo ajuda a investigar, com maior exposição. Bloquear o número indefinidamente impede recuperação legítima. |
| D7 · antes da Fase 5 | Quando indexar páginas por função e cidade? | Começar pela página geral e avaliar página específica com três vagas reais abertas e conteúdo próprio útil. Retirar da indexação se perder utilidade. | Curadoria manual evita um limiar fixo e exige manutenção contínua. |
| D8 · antes de piloto externo | Quem participa? | Cadastro fictício na demonstração e piloto futuro pequeno, com revisão manual de abusos. | Convites controlados reduzem a exposição e a variedade. Abertura ampla exige moderação operacional. |

## Preparação local de prévia privada Linux — 11/12/2026

- O checkout pode produzir um pacote fonte Linux reproduzível por allowlist, com manifestos SHA-256, build standalone e runbook. A preparação não é aceite de produto nem autorização para publicar.
- A futura execução depende de infraestrutura e configuração pelo proprietário: host, proteção de ingressos, hostname privado HTTPS, OAuth, segredos, digest das imagens e cópia de backup independente. Esta rodada não acessou AWS, DNS, credenciais, serviços pagos ou provedores externos.
- Para a prévia privada, demo/seeds, Maps, Web Push e indexação pública permanecem desligados; app só escuta no loopback do host, Postgres não publica porta, fotos e banco usam armazenamento persistente e a migração roda em serviço one-shot separado.
- O histórico Git local não tem commit-base confiável. O pacote é rastreado por hash de conteúdo, não por commit assinado; não criar commits automaticamente para suprir essa lacuna.

## Recorte T: confiança pós-turno (RENOVACAO_REV2 §13) — 13/12/2026

Fonte do aceite: o coordenador do projeto informou que Giovani aceitou as recomendações R1–R13 em 11/12/2026, às 20:09 UTC, quando respondeu “Siga com o plano” depois de receber a Rev. 2. Esta sessão registrou o aceite em 13/12/2026, sem ver a mensagem original. Valem para o recorte T:

- **R2.** A confiança pós-turno entra antes do piloto, com o fluxo do §6.4.
- **R3.** O relato abre 2 h depois do término congelado do compromisso confirmado e fica aberto por 7 dias.
- **R4.** Quem recebe “Faltou sem avisar” ou “Não pagou” pode contestar em até 7 dias após a revelação. O relato contestado sai do cálculo até uma decisão humana registrada.
- **R5 (altera a D2).** Cancelamento a menos de 12 h do início conta como “Avisou que não iria” para quem cancelou, nos dois lados. Com 12 h ou mais, segue sem efeito.
- **R6.** A nota D4 só entra na ordenação com pelo menos 3 relatos elegíveis de contrapartes diferentes. As contagens aparecem desde o primeiro relato.

## Recorte L: conta, privacidade, administração e Pix (RENOVACAO_REV2 §6.5) — 13/12/2026

Mesma fonte de aceite das R2–R6, mais a mensagem de Giovani de 13/12/2026, 01:21 UTC: “Login com o google vai ficar, quero assim. Continue com o resto. PIX meu é 59.410.058/0001-56”.

- **R10 (retenção).** Conta excluída: os dados pessoais são apagados na hora. Compromissos, relatos e mensagens ficam para a outra parte, como “Conta excluída”, sem nome nem texto da pessoa. A trilha de moderação fica 6 meses. Os backups expiram em 30 dias; isso depende da operação do servidor (recorte O).
- **R11 (Pix de apoio).** A chave é o CNPJ indicado pelo Giovani. Ela entra como configuração do servidor (`PIX_KEY`). O apoio é voluntário e não dá vantagem em ranking, destaque nem acesso.
- **Login com Google fica como está.** A troca do segredo do Google continua adiada, por decisão de Giovani.
- **Admin.** Só tem acesso quem está em `ADMIN_EMAILS`, na configuração do servidor, e também marcado no banco (`users.admin`). Nada no navegador decide permissão.
- **Pendências para Giovani, sem bloquear o código:**
  - Os textos de `/privacidade` e `/termos` são um rascunho e precisam de revisão jurídica antes do piloto.
  - Giovani indicou o canal do titular e a conta de administração em 12/12/2026. Configure `PRIVACY_CONTACT_EMAIL` e `ADMIN_EMAILS` no servidor, com permissão de administrador também no banco.
