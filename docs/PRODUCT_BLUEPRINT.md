# Novomec — blueprint do produto

Status: revisado pelo Muse com os ajustes registrados em [Decisões](DECISIONS.md). O sequenciamento está no [Roadmap](ROADMAP.md).

## Produto e público

A Novomec é uma plataforma gratuita para Limeira e região. Bares, restaurantes, buffets, eventos, casas noturnas e outros negócios de alimentação e entretenimento precisam preencher escalas rapidamente. Quem busca diária ou vaga fixa precisa entender o local, o horário e as condições e encontrar contratantes com histórico. A plataforma organiza vagas, indica perfis e registra compromissos aceitos pelos dois lados e relatos posteriores. A conversa pode continuar fora do site. Emprego, renda, contratação e segurança absoluta ficam sem garantia.

A conta entra pelo Google e usa exatamente um modo ativo, **Quero trabalhar** ou **Quero contratar**. A autorização vem do modo salvo, da titularidade dos registros e das condições da ação.

## Jornadas

- **Trabalhador:** entra, escolhe funções e experiência, informa disponibilidade e bairro, encontra vagas, consulta o histórico do contratante e demonstra interesse. Pode conversar internamente ou, mediante autorização, pelo WhatsApp. Recebe a seleção, aceita ou recusa o compromisso e depois registra pagamento, descrição, horário e condições.
- **Contratante:** completa nome, estabelecimento e localização, publica a vaga e já recebe indicações explicadas. Consulta interessados ou busca outros trabalhadores e os convida a se interessar. Seleciona um interessado, acompanha o aceite e, após o horário combinado, registra presença, pontualidade e cumprimento do combinado.
- **Ambos:** acompanham mensagens, seleção, eventual troca de códigos e avaliações pendentes na conta. Podem cancelar um compromisso ou informar um problema. Quem desistiu, o momento e a razão categorizada ficam no histórico.

## Telas

| Tela | Finalidade |
| --- | --- |
| Início público e lista de vagas | Explicar o serviço e encontrar vagas abertas por modalidade, função, cidade e bairro. |
| Detalhe público da vaga | Mostrar função, estabelecimento autorizado, bairro, período, remuneração ou condições e requisitos. Entrar para demonstrar interesse. |
| Login e primeiro acesso | Entrar com Google e preencher os campos do modo escolhido. |
| Início da conta | Mostrar próximos compromissos, mensagens e pendências com ação direta. |
| Perfil e configurações | Editar foto, nome, bairro, cidade, contato, disponibilidade, funções e preferências. Corrigir dados, desativar ou solicitar exclusão. |
| Perfil de trabalhador ou de contratante | Mostrar dados necessários ao encontro e evidência de confiabilidade da atuação correspondente. Acesso autenticado. |
| Minhas vagas e edição | Publicar, consultar, acompanhar interessados, selecionar, cancelar ou reabrir quando permitido. |
| Busca e indicações de trabalhadores | Filtrar função, disponibilidade, bairro e confiabilidade. Explicar cada indicação. |
| Meus interesses e compromissos | Acompanhar candidaturas, convites, seleção, aceite, desistência e histórico. |
| Caixa de entrada e conversa | Abrir conversa contextual, enviar mensagens, bloquear, denunciar e acompanhar avisos. |
| Contato e avaliação | Autorizar compartilhamento, trocar códigos, indicar a origem da confirmação e enviar avaliação em sigilo até a revelação prevista. |
| Apoiar a plataforma | Copiar uma chave Pix estática quando configurada e ler as condições da doação voluntária. |
| Administração | Revisar denúncias, contas, vagas, disputas de contato, exclusões e correções auditadas. |

Experiência mobile-first, com fundo off-white quente, verde-garrafa, âmbar discreto e texto grafite. Tipografia Inter, cartões claros, bordas suaves, fotos quando disponíveis e botões fáceis de acionar. Cada etapa tem poucos campos e estados vazios acionáveis. Verificar contraste, labels, foco, teclado, leitura por tecnologia assistiva e textos alternativos. A linha de perfil é composta com dados estruturados, por exemplo **Barman · intermediário · noites · Centro**. Um complemento curto é opcional. O catálogo começa com barman, garçom, atendente, auxiliar de cozinha, cozinheiro, caixa, segurança, limpeza, churrasqueiro e apoio de eventos. A seleção abrange qualquer quantidade de funções ativas, com nível iniciante, intermediário ou experiente para cada uma.

## Vaga e compromisso

A vaga contém modalidade diária ou fixa, função, estabelecimento, cidade e bairro, local conforme visibilidade, data, início e fim ou horário previsto, valor ou condições, descrição e requisitos essenciais. Recebe uma pessoa por publicação no desenho inicial. Horários são apresentados no fuso de Limeira e armazenados como instantes quando representam datas concretas. Para vaga fixa, a regra do primeiro período combinado está em D1.

| Vaga | Entrada e saída |
| --- | --- |
| Aberta | Publicação válida. Recebe interesses únicos por conta e pode ser fechada, cancelada ou expirar. |
| Fechada com alguém | O contratante selecionou um interessado elegível. Fecha imediatamente a entrada de interesses, cria compromisso aguardando aceite e avisa as partes. O painel mostra quem foi escolhido e se já aceitou. |
| Reaberta | Evento que retorna a vaga a aberta após encerrar o compromisso anterior. Exige prazo válido ou publicação com datas revisadas. Interessados anteriores consultam seu status e podem renovar interesse se ainda disponíveis. |
| Concluída | O prazo do período aceito terminou e o compromisso entrou na etapa de avaliação. A conclusão da vaga indica fim operacional e independe de presença ou de avaliação. |
| Cancelada | Encerramento explícito com motivo e aviso. O histórico da seleção permanece. |
| Expirada | A janela de candidatura terminou sem preenchimento válido. A expiração vale no servidor mesmo se a atualização em lote ainda estiver pendente. Pode reabrir com datas coerentes. |

O interesse pode ser ativo, retirado, selecionado ou encerrado. A conversa tem registro próprio ligado a uma candidatura, com solicitação, aceite, recusa e encerramento, cada evento com ator e data. Nesta etapa só o contratante dono da vaga ou o trabalhador daquela candidatura pode solicitar; a contraparte precisa aceitar explicitamente. Qualquer participante pode encerrar depois do aceite. Cada candidatura tem no máximo uma conversa nesta etapa; recusa e encerramento são terminais. Interesse, seleção e aceite do compromisso não concedem consentimento para conversar nem alteram candidatura ou compromisso. Mensagens são permitidas apenas depois do aceite e enquanto a conversa estiver aberta e sem bloqueio entre as contas. Conversa encerrada preserva o histórico em modo de leitura. O chat usa texto simples, limite de 2.000 caracteres e páginas de até 30 itens por cursor, sem anexos, formatação, contato ou canais externos. Um teto técnico provisório permite 20 envios por participante por conversa por minuto; o valor precisa ser revisto antes do piloto. Bloquear a dupla impede novos envios em todas as conversas entre as contas, preservando o histórico e os compromissos; a regra para desbloqueio ainda precisa de decisão. O compromisso começa **aguardando aceite**, com termos congelados (função, local, condições e horário). O aceite explícito do trabalhador leva a **confirmado** e gera recibo na conta dos dois. Alterações materiais exigem nova confirmação dos dois e nova versão dos termos. Recusa, desistência ou fim do prazo de aceite encerram a tentativa e oferecem ao contratante cancelar ou reabrir, sem apagar a seleção. Uma alteração de horário exige revalidar prazos e conflito de agenda. Depois do fim previsto, um compromisso aceito chega ao estado **encerrado**, com a avaliação em seu fluxo próprio. Cancelamentos antes do início ficam auditados e sem nota. Ausências e desistências após o início seguem para avaliação e contestação.

Vaga fixa pode ser anunciada sem data final de emprego. O compromisso cobre o primeiro período acordado, com início e fim ou data explícita de encerramento para avaliação antes do aceite. Presença, condições e pagamento referentes a esse período entram na avaliação. Outro período exige novo compromisso bilateral.

Fechar, aceitar, desistir e reabrir usam transações e chaves idempotentes nas ações sujeitas a nova tentativa. Fechamento e inserção de interesse coordenam pelo mesmo bloqueio da vaga e revalidam estado e prazo dentro da transação. O banco registra capacidade positiva com padrão 1, valor fixo na interface inicial. A transação limita compromissos ativos à capacidade e fecha a vaga quando preenchida. Um índice parcial impede dois compromissos ativos do mesmo trabalhador na vaga. Os eventos, avisos e alterações de estado entram na mesma transação. A vaga encerrada deixa de gerar indicações e avisos de candidatura, mantendo os avisos do compromisso.

## Contato, códigos e privacidade

1. A pessoa declara o número, normalizado no servidor em E.164. O perfil começa com **Contato declarado**. A primeira troca pode partir de uma conversa aceita pelas duas partes ou de compromisso selecionado ou aceito, em contexto autenticado com os dois participantes. Cada titular autoriza compartilhar seu próprio número naquele contexto (D3). Ocultar telefone de listagens, APIs públicas, prévias, logs, notificações, SEO e usuários alheios.
2. Cada lado solicita um código na própria conta e leva o código manualmente ao WhatsApp. O destinatário usa o número apresentado na plataforma para verificar de onde veio a resposta, digita o código da contraparte e confirma que o recebeu daquele número. Uma conversa interna pode seguir sem compartilhamento de telefone.
3. O servidor vincula o desafio à dupla, ao contexto, à direção e à versão dos dois contatos. Proposta: seis dígitos aleatórios, 10 minutos, cinco tentativas por desafio e limites persistentes por conta, contexto e origem. Mostrar em claro apenas na emissão para o titular, armazenar HMAC com segredo do servidor e comparar em tempo constante. Reemitir invalida o desafio da mesma direção. A expiração e o consumo único são verificados na transação. A primeira confirmação pode ficar pendente de reciprocidade por até 24 horas (D3). Bloqueio, mudança de número ou disputa invalida desafios ativos. O bloqueio impede novas mensagens e revoga a exibição futura de telefone entre as partes, preservando compromissos e avaliações.
4. Quando as duas direções são confirmadas, a transação vincula os números às respectivas contas com exclusividade. Mostrar **Confirmado pela contraparte** e a data. É uma declaração registrada entre participantes, sujeita a erro ou conluio. A plataforma carece de acesso ao WhatsApp e à identidade civil. Em novos contatos, propõe-se aproveitar o vínculo existente enquanto o número estiver válido, com autorização de exibição separada por contexto.
5. Se o número já estiver vinculado a outra conta, abrir disputa privada com resposta neutra. Suspender a reivindicação nova, preservar o vínculo anterior e ocultar contato se houver risco em revisão. A administração decide com evidência mínima e trilha de auditoria. Mudança legítima de número retira a confirmação do novo contato até nova troca e revoga compartilhamentos do anterior. A liberação de números reciclados passa por revisão (D6).

O número completo fica disponível ao titular e à contraparte com autorização específica enquanto o contexto permitir, inclusive antes da confirmação para viabilizar a conversa. Revogar autorização bloqueia exibições futuras. Dados já vistos podem ter sido copiados. Recomenda-se guardar telefone cifrado e usar HMAC distinto para comparar números, com segredos separados. Endereço preciso só entra no compromisso ou na conversa quando necessário. E-mail de login, códigos, conteúdo privado e critérios antifraude detalhados têm acesso restrito. Na desativação, revogar sessões, ocultar perfil e pausar anúncios. A exclusão passa por remoção ou anonimização de dados pessoais e retenção mínima justificada para integridade do histórico, disputas e auditoria, com prazos a aprovar em D6.

## Avaliações e confiabilidade

O aceite explícito das duas partes no compromisso é a evidência operacional que habilita avaliações, inclusive em um fluxo de chat interno (D2). A confirmação do telefone e o aceite do compromisso são eventos independentes. Um acordo apenas externo fica sem efeito no ranking. Após o horário final, cada lado recebe uma avaliação por direção e compromisso. Cada envio é selado. Revelar ao segundo envio ou após sete dias desde que ambos possam avaliar todos os campos aplicáveis. A parte de pagamento só pode ser registrada após o vencimento combinado. O silêncio não vira nota, e registro contestado pode ficar fora do cálculo durante a análise. Nenhum relato disponível também é um resultado válido.

- Contratante avalia **compareceu / avisou antes / faltou**, pontualidade e cumprimento do combinado.
- Trabalhador avalia pagamento conforme combinado, fidelidade da função anunciada e respeito ao horário e às condições. Oferecer **não se aplica** quando não houve serviço ou a obrigação ainda não venceu, com o tratamento definido em D2.
- Envio final sem edição livre. Correção ou invalidação administrativa requer justificativa, versão anterior preservada, aviso às partes e recomputação. Se houver comentário de denúncia, ele fica privado na moderação.

**Proposta inicial auditável (D4).** Para cada relato elegível, formar um resultado entre 0 e 1. No trabalhador, presença vale 60%, pontualidade 20% e cumprimento 20%. Presença recebe 1 para compareceu, 0,5 para aviso e 0 para falta. Campos inaplicáveis saem do denominador. Para contratantes, usar 50% pagamento, 25% descrição e 25% horário e condições, com respostas sim = 1 e não = 0. Um relato sem campo aplicável fica fora da nota. Calcular **(3 × 0,75 + soma de peso × resultado) / (3 + soma de pesos)**. O peso do avaliador fica congelado no aceite com base na sua experiência confirmada anterior no modo em uso e em contrapartes distintas. Proposta: 0,5 até dois pares elegíveis e 1 a partir de três, excluindo o par atual. Para reduzir inflação por pares recorrentes, considerar na nota até os três relatos elegíveis mais recentes do mesmo par, por direção e, no trabalhador, por função. No agregado geral do trabalhador, aplicar o limite por par sem dividir por função. Contadores exibidos continuam incluindo todos os registros elegíveis e identificam o que foi avaliado.

Exibir a confiabilidade do trabalhador por função e também o agregado quando útil. Exibir a do contratante separadamente. Exemplos: **18 serviços confirmados · 17 presenças · 1 aviso · 0 faltas** e **12 contratações confirmadas · 10 pagamentos como combinado de 11 avaliados**. Contar compromissos confirmados encerrados e discriminar os relatos efetivamente publicados. Mostrar **Sem histórico** sem nota pública quando não há relato elegível. Na ordenação, a base neutra permite que perfis novos concorram.

Na recomendação pós-publicação, a função é filtro obrigatório. Ordenar por compatibilidade de disponibilidade, bairro e confiabilidade por função, com pesos propostos de 40%, 25% e 35%. Disponibilidade exata recebe 1, desconhecida 0,5 e incompatibilidade explícita exclui. Proximidade inicial usa mesmo bairro, mesma cidade e demais cidades atendidas, com valores 1, 0,5 e 0. Ordenação por confiabilidade pode ser escolhida na busca. Na ordenação recomendada, reservar até uma posição a cada cinco para perfis novos compatíveis com o horário, se houver, com desempate estável e rotação diária entre empates. Na busca de vagas, exibir o histórico do contratante e permitir ordenar por recência ou confiabilidade. Cada resultado explica os sinais usados, por exemplo **mesmo bairro · disponível no horário · sem histórico nesta função**. A fórmula e seus pesos recebem versão.

## Modelo de dados

| Entidade | Relações, restrições e índices |
| --- | --- |
| Contas, identidades Google e sessões | Conta com um perfil e um modo ativo. Identidade única por emissor e identificador estável do Google. Sessões expiradas removíveis e revogáveis por conta. Papel administrativo separado e provisionado manualmente. |
| Perfis, estabelecimentos e localidades | Perfil único por conta, estabelecimentos do contratante, bairros vinculados à cidade. A vaga guarda referência e snapshot dos termos. Foto por chave de armazenamento. |
| Funções, competências e disponibilidade | Catálogo com slug único e inativação sem apagar relações. Uma competência por conta e função, nível validado. Índices por função e conta, localização e perfil ativo. Janelas recorrentes simples e exceções datadas para disponibilidade. |
| Vagas, interesses e compromissos | Vaga tem proprietário e função. Interesse único por vaga e conta. Índices de vagas abertas por cidade, função e data, e por proprietário e estado. Compromisso referencia a vaga e os dois participantes distintos. Índice único parcial por vaga e trabalhador para compromisso ativo e índices por participante, estado e horário. |
| Contatos, autorizações, desafios e disputas | Versões de contato por conta, impressão normalizada única para vínculo confirmado ativo. Autorizações direcionais por contexto e participante. Um desafio vigente por contexto, direção e versão. Índices de expiração, disputas abertas e contato vinculado. |
| Avaliações, revisões e agregados | Avaliação única por direção e compromisso. Respostas tipadas e versão da política. Agregado por conta, atuação e função quando aplicável, reconstruível a partir de eventos. Índices sobre avaliado, estado de revelação e data. |
| Conversas, mensagens, avisos e inscrições push | Estado de conversa em uma candidatura com chave única por interesse, dois participantes, autor e data para cada transição. Mensagens são registros futuros separados e indexados por conversa, data e ID; este recorte não armazena conteúdo. Avisos por destinatário e estado de leitura, inscrições únicas por endpoint com expiração/revogação. Saída de notificações persistida com chave de deduplicação, prazo e tentativas. |
| Denúncias, bloqueios, solicitações e auditoria | Denúncia com alvo tipado, autor e estado. Bloqueio único e direcional. Auditoria de mudanças com ator, entidade, ação, data e referência às versões, sem conteúdo secreto. Índices por fila de revisão, entidade e data. |

Aplicar chaves estrangeiras, restrições de domínio e índices compostos apoiados por consultas reais. Paginação por cursor e ID como desempate, com ordenação estável por sessão de consulta. Atualizações de confiabilidade transacionais ou reprocessáveis com deduplicação e sem dupla contagem. Consultar planos de execução com volume sintético representativo. A meta de 10 mil contas será verificada com cenários de concorrência documentados, pois população e carga simultânea são medidas diferentes.

## Permissões

| Pessoa | Acesso e ações |
| --- | --- |
| Visitante | Páginas e dados públicos de vagas publicadas. |
| Conta ativa | Configura seu perfil e modo. Lê perfis autenticados conforme visibilidade, e acessa apenas conversa em que participa por uma candidatura própria ou vaga de que é titular. Pode bloquear, denunciar e gerenciar sua privacidade quando esses recursos estiverem disponíveis. |
| Trabalhador | Cria e retira seus interesses, solicita conversa apenas em candidatura própria, responde às propostas de compromisso e avalia o contratante do próprio compromisso elegível. |
| Contratante | Gerencia vagas próprias, consulta a busca de trabalhadores, solicita conversa apenas em candidatura de vaga própria, seleciona interessados elegíveis e avalia o trabalhador do próprio compromisso. |
| Participante de candidatura | Qualquer uma das duas partes pode solicitar conversa. Somente a contraparte aceita ou recusa; ambos podem encerrar após o aceite. Nenhuma dessas ações libera contato ou cria compromisso. |
| Participante autorizado | Lê telefone autorizado pela contraparte e usa somente os desafios do seu contexto, na direção correta. |
| Administrador | Revisa casos e toma ações justificadas. Acesso a dados sensíveis limitado ao caso, com trilha específica. |

Em cada mutação e leitura privada, o servidor verifica sessão, estado da conta, modo, titularidade, participação e condições de negócio. Respostas e cache respeitam a visibilidade da rota. Validar esquema no servidor, proteger cookies e mutações de origem cruzada, limitar abuso em ações sensíveis e usar projeções explícitas para dados públicos.

## Arquitetura local

Monólito Next.js com TypeScript, React, Tailwind e componentes próprios. PostgreSQL com Drizzle desde a primeira migração. Uso local no Windows com PostgreSQL portátil verificado, em loopback e com dados fora do OneDrive (D5). Preparar a aplicação para execução futura na Vercel e banco PostgreSQL gerenciado, com provedor escolhido na etapa de publicação. A pasta de fotos local é exclusiva de desenvolvimento.

| Pasta proposta | Responsabilidade |
| --- | --- |
| `src/app/` | Rotas públicas, conta, administração e endpoints de autenticação, chat e push. Renderização no servidor nas páginas públicas. |
| `src/components/` | Componentes reutilizáveis, layout e formulários acessíveis. |
| `src/domain/` | Estados, políticas, regras de recomendação e reputação. |
| `src/server/` | Casos de uso, autorização, validação, transações e adaptadores de autenticação, fotos e notificações. |
| `src/db/`, `drizzle/` | Esquema, consultas, migrações e dados de demonstração separados. |
| `public/`, `tests/` | Manifesto, ícones e service worker sem dados privados em cache. Testes unitários, integração e navegação. |

- **Google e sessão.** Usar biblioteca madura compatível com Next.js e OIDC, identidade pelo emissor e identificador estável. Pedir apenas escopos básicos de login, validar o retorno com as proteções do cliente OIDC e emitir sessão revogável com cookie HttpOnly, SameSite e Secure em HTTPS. Contas Google diferentes não são fundidas pelo e-mail ou número. Uma conta humana única é a regra de produto. Contas repetidas precisam de revisão, pois Google sozinho não garante unicidade humana.
- **Demonstração.** Seed fictício em banco dedicado com contas dos dois modos, vagas e histórico rotulados. Sessões simuladas só em localhost, em ambiente de desenvolvimento explicitamente habilitado, com banco de demonstração. A rota deve ficar indisponível em produção. Integradores reais têm verificações separadas.
- **Fotos.** Adaptador grava arquivos locais fora da pasta pública e entrega por rota com política de acesso. Aceitar imagens permitidas após conferir tipo, tamanho e conteúdo, reprocessar e remover metadados. Em publicação futura, trocar por R2 ou equivalente sem mudar a modelagem.
- **Chat.** Persistir mensagens no PostgreSQL e consultar incrementalmente por cursor. A caixa de entrada é a fonte de verdade. Este recorte inicial não usa consulta periódica nem conexão persistente; mede-se latência e volume antes de avaliar atualizações mais frequentes. Texto simples, limite de 2.000 caracteres, páginas de 30 e teto temporário de 20 envios/minuto/participante/conversa. O envio exige sessão, modo ativo, participação na candidatura, conversa aceita e ausência de bloqueio. Fechamento preserva histórico somente leitura. Bloqueio fica registrado com ator/data e impede novos envios entre a dupla em outras conversas. Denúncia, moderação, push, anexos, rich text e política de desbloqueio permanecem pendentes.
- **PWA e Web Push.** Manifesto, instalação, service worker, inscrições por dispositivo e chaves VAPID. Pedir permissão após ação explícita. Gerar avisos internos e envio por fila persistida no mesmo banco, com processador explícito, deduplicação, tentativas limitadas e descarte de inscrições inválidas. O payload é fixo e genérico e o clique abre `/avisos`; não carregar título livre, texto, telefone, e-mail, endereço ou identificadores. Inscrição cifrada em repouso; endpoint é secreto e não pode aparecer em logs. Sem suporte, permissão ou envio bem-sucedido, o aviso continua na caixa de entrada. Teste em navegador ou aparelho compatível deve confirmar opt-in, revogação e entrega real.
- **Variáveis futuras.** `DATABASE_URL`, `APP_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`, `CONTACT_HMAC_SECRET`, `CONTACT_ENCRYPTION_KEY`, `CHALLENGE_HMAC_SECRET`, `PHOTO_STORAGE_DIR`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `DEMO_MODE` e `DONATION_PIX_KEY`. Nomes são propostos para documentação e configuração local nas fases correspondentes. Segredos ficam fora do Git. Pix vazio oculta a chave e mantém indisponível a ação de copiar. Doar é voluntário, sem efeito sobre ranking, destaque, acesso ou qualquer benefício.

## SEO

Início e listagem pública com títulos e descrições naturais sobre empregos e freelas em Limeira, bares, restaurantes e eventos. Slugs legíveis e estáveis. Páginas por cidade e função quando houver vagas reais suficientes e conteúdo útil (D7), com canônicas, sitemap e robots coerentes. Vaga encerrada sai do sitemap e perde marcação de vaga aberta. Avaliar a elegibilidade para dados estruturados por anúncio e usar somente dados verdadeiros, inclusive validade e local autorizado. Ambiente local/demo e áreas privadas ficam fora da indexação. A privacidade é garantida no servidor.

## Testes e riscos

- **Unitários:** transições e prazos, cálculo por função e atuação, pesos, empate e entrada de novos perfis, expiração e consumo de código, visibilidade, elegibilidade SEO e dados estruturados.
- **Integração com PostgreSQL:** migrações desde banco vazio, unicidade, integridade e reexecução do seed. Concorrência em fechamento versus interesse, aceite e desistência, códigos, disputa, publicação de avaliações e idempotência de avisos.
- **Navegação:** dois usuários fictícios em sessões isoladas, busca, solicitação/aceite/recusa/encerramento de conversa, mensagens, aceite de compromisso, simulação de troca manual de códigos, avaliações cegas e correção auditada. Quebrar tentativas de acesso a registros alheios por URL e por ação. Conferir mobile e teclado. Login Google e entrega real de push têm testes separados das simulações.
- **Carga:** dados sintéticos com 10 mil contas e cenários documentados para busca, chat e fechamento. Medir latência, taxa de erro e volume de consultas, inspecionar índices e planos antes de concluir que a capacidade foi atingida.
- **Conluio e contas repetidas:** pesos por contrapartes distintas, limite por par, flags por concentração ou velocidade, revisão humana e auditoria. Contato confirmado pela contraparte tem confiança limitada.
- **Spam, golpes e exposição:** denúncia, bloqueio, limites persistentes, textos sanitizados, contato sob autorização, endereço minimizado, notificações discretas e moderação por caso.
- **Retaliação e avaliações incompletas:** envio cego, prazo de revelação, evidências com denominadores, revisão de contestação e histórico de correções.
- **Baixa adesão:** pendências visíveis e busca útil já no primeiro acesso. Acompanhar perfis completos, vagas preenchidas e compromissos confirmados com contagens agregadas.

## Fora do MVP

Automação, API oficial ou não oficial do WhatsApp, Baileys, SMS, RCS, disparo de e-mail de validação e importação de membros ou telefones. Upload de CV, LLM, Jev/TypeSafe, OpenRouter, app nativo, microsserviços, pagamentos, checkout, split, escrow, cobrança ou comprovação de doação. Ficam para outra etapa tráfego pago, automação de convites, deploy, domínio/DNS e criação de contas externas.
