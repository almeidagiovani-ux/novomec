# Renovação da Novomec

**Guia de produto, design e implementação para Claude Code · 11 de dezembro de 2026 · pt-BR**  
**Produto visível:** Freela Limeira · **Projeto:** Novomec · **Site atual:** https://novomec.com.br/  
**Entrega desta etapa:** proposta e plano executável. Não é autorização de deploy público, de mudança de regras de negócio ou de abertura do piloto.  
**Revisão 2 · 11/12/2026 · Claude (Opus 5.5):** revisado contra o código real da pasta, o `SSD.md`, `docs/DECISIONS.md`, `docs/SSD_GAPS.md` e o blueprint. Trechos novos ou alterados estão marcados com **[Rev. 2]**. Nada no código foi alterado; este arquivo continua sendo proposta até o Gio aprovar.

## [Rev. 2] O que mudei e por quê (leia antes do §0)

A versão 1 é boa em design, microcopy e cuidado com produção, e quase tudo dela continua valendo. Discordo em cinco pontos de fundo. O resumo é este: **para ser referência na categoria, o Novomec precisa primeiro ser seguro e confiável de verdade; a beleza vem logo depois, não antes.**

| # | Versão 1 dizia | Minha escolha | Por quê |
|---|---|---|---|
| 1 | Começar pelo recorte A (landing e sistema visual). | **Começar por uma Fase 0 de higiene, curta (1 a 2 dias de trabalho):** rotacionar o segredo Google, tirar segredos e arquivos pessoais da pasta do app, fazer o primeiro commit e ligar um repositório Git privado com CI. Só depois o recorte A. | O `SSD_GAPS.md` registra que um segredo Google foi exposto e ainda não foi rotacionado. A pasta está no OneDrive (sincronizada na nuvem da Microsoft) com `.env.local`, `client_secret_*.json`, planilhas, `.docx`, a pasta `Projetos` e três arquivos `LP*` de 2 MB. O `.git` existe mas não tem nenhum commit nem remoto: hoje não há histórico, revisão ou rollback de código. Dois agentes editando a mesma pasta sem Git é risco de perder trabalho. |
| 2 | Confiança pós-turno (compareceu/avisou/faltou, avaliações, ranking) ficava no recorte **E · Expansão, não incluída**, e o §6.2 proibia o botão “Marcar falta”. | **Confiança vira o núcleo do produto, recorte T, antes do piloto.** A frase do SSD, “Encontre quem comparece. Trabalhe para quem paga.”, é o único diferencial que um grupo de WhatsApp não consegue copiar. Proponho o fluxo concreto no novo §6.4 e as decisões que faltam no §13. | Sem histórico confirmado, o Novomec é um mural de vagas mais bonito. Concorrentes nacionais têm mais vagas; o que Limeira não tem é saber **quem aparece e quem paga**. O blueprint já tem a fórmula (D4) pronta; falta decidir prazos e contestação. |
| 3 | Privacidade, termos e exclusão de conta apareciam só como links do rodapé “se existirem”. | **LGPD mínima é portão obrigatório antes de qualquer usuário real** (recorte L): política de privacidade, termos de uso, exclusão de conta pelo próprio usuário, exportação dos dados, canal de contato e prazos de retenção. Junto vão administração e denúncias, e o Pix estático. | O app guarda nome, e-mail, foto, telefone cifrado, disponibilidade e mensagens. Abrir o piloto sem isso é o maior risco jurídico e de reputação do projeto. Não é aconselhamento jurídico: o texto final deve ser revisado por alguém da área. |
| 4 | Stack do SSD (shadcn, Radix, Motion, Sonner, Vaul, Zod, React Hook Form, Vitest, Playwright, Three.js) “sem instalar tudo de uma vez”, sem dizer o que fica. | **Decidir agora e registrar a divergência:** manter CSS Modules + tokens em variáveis CSS (o código já é assim; Tailwind está instalado mas quase não é usado); **não** migrar para shadcn/Tailwind; **adotar** Zod, Playwright e Lucide; **não** usar Three.js. Detalhes no §8.1. | Migrar o visual inteiro para outro framework de CSS custa semanas e não melhora nada para o usuário. Playwright é o que falta para o QA visual não depender só de revisão manual. |
| 5 | Mapa com Google Maps (decisão aprovada), sem chave de produção. Notificação só por caixa interna e Web Push. | **Propor trocar Google Maps por MapLibre + Protomaps (mapa OpenStreetMap servido pela própria VPS)** e **adicionar e-mail transacional (Amazon SES)** para os avisos urgentes. Ambos dependem de decisão do Gio (§13). | O mapa próprio não cobra por visualização, não precisa de chave nem de cartão e não envia dados de navegação ao Google. No iPhone, Web Push só funciona com o app instalado na tela inicial, então “você foi selecionado, confirme até 18h” pode não chegar; e-mail chega e custa centavos. |

**O que mantive da versão 1:** a aposta no “quadro de turnos”, a direção visual e os tokens, a landing, a navegação por modo, a microcopy, os critérios de aceite, as regras de produção (sem deploy, DNS ou segredos sem autorização) e o cuidado com o Conecta Escola.

**Hardware da VPS:** m7i-flex.large (2 vCPUs, 7,6 GiB) com disco de 20 GiB. **Decisão do Gio (11/12):** lançar primeiro, receber usuários e medir o uso real do servidor; backup estruturado e aumento de disco ficam para depois. O §14 separa o que vale agora do que fica para depois do lançamento.

**Nome da marca:** o `SSD.md` diz **Freelancer Limeira**; a landing atual e esta proposta usam **Freela Limeira**. Fica como decisão no §13; até lá, preservar o que está no código.

## 0. Leia isto primeiro, Claude

Você está reformando um produto em operação, não começando um marketplace do zero. Seu primeiro resultado deve ser um protótipo navegável no checkout, com a jornada pública e as duas experiências autenticadas preservadas. Trabalhe em **preview local com dados fictícios**. Entregue uma revisão que Gio consiga abrir, comparar com o site atual e aprovar. Não substitua a produção com o primeiro resultado.

1. Leia `AGENTS.md`, `SSD.md`, `docs/PRODUCT_BLUEPRINT.md`, `docs/DECISIONS.md`, `docs/ROADMAP.md` e `docs/ACEITE_FASES.md`. Use `brainstorm.md` como origem de ideias, não como autorização. A decisão posterior de Gio prevalece: uma conta usa **Trabalhar OU Contratar**, nunca os dois. Em conflito, anote a divergência e preserve o contrato atual.
2. Leia os guias da versão instalada em `node_modules/next/dist/docs/` antes de mudar roteamento, cache, imagens ou Server Actions. Confirme scripts e versões em `package.json` e `package-lock.json`, não em memória. Inspecione as rotas, ações e testes reais.
3. **[Rev. 2]** Comece pela **Fase 0 (higiene)** da seção 11 e só então pelo recorte A. Antes de editar, confirme que nenhum outro agente (por exemplo o WALL-E) está escrevendo na pasta: um escritor por vez, cada um no seu branch Git. Não precisa pedir autorização para cada ajuste visual reversível. Pare de verdade para decisões que alterem comportamento, armazenamento de dados, abertura a terceiros ou produção. Se um recurso não existir, apresente a alternativa que já funciona; não deixe botão decorativo dando a entender que existe.
4. Produza capturas comparáveis em 360 e 1440 px, evidência dos testes, lista de decisões e próximos passos. Sem commit/push, alterações de DNS, remoção de arquivos existentes ou deploy até autorização. Não envolva o Conecta Escola.
5. Se tiver acesso ao seletor de modelos, use o **Opus mais capaz disponível na sua sessão**, sem trocar de plano, contratar recurso ou adivinhar o nome de uma versão. Trabalhe por entregas pequenas e mantenha evidência após cada uma. Verifique a seleção com a [documentação do Claude Code](https://code.claude.com/docs/en/model-config) se necessário.

## 1. Minha recomendação: um quadro de turnos, não um portal de RH

**A aposta:** faça a Novomec ser a forma mais clara de combinar um turno em Limeira. Em menos de dez segundos, quem trabalha deve saber **o que é, quando, onde aproximadamente e quanto paga**. Quem contrata deve saber **o que está aberto, quem já demonstrou interesse e o que precisa da sua decisão**. O diferencial está em preservar o combinado, mostrar o estado real e dar um próximo passo sem ambiguidade.

A inspiração de alto nível vem da velocidade, do acabamento e do rigor de produto, não de copiar telas ou encher a home de efeitos. A marca local dá personalidade: verde-garrafa, fundo papel quente, foto documental, tipografia firme e números de horário e valor com a mesma hierarquia de um bom painel de partidas. Use a interface como um **quadro editorial de turnos**. Dê espaço à fotografia na home e aos dados nas telas operacionais.

**Escopo inicial:** bares, restaurantes, buffets e eventos em Limeira e região. A busca pode distinguir diária e vaga fixa conforme o contrato existente; não confunda remuneração da diária com salário/mês. Não venda pagamentos, seguro, verificação, emprego garantido ou cobertura automática que não existam. A frase de visão do SSD, “Encontre quem comparece. Trabalhe para quem paga.”, é uma direção de produto; não use como promessa literal de entrega enquanto histórico e comprovação ainda não estiverem disponíveis.

**Três resultados para medir:**
- Profissional encontra um turno plausível, entende as condições e demonstra interesse sem ter de adivinhar o que acontece depois.
- Contratante publica uma oportunidade completa e entende a diferença entre selecionar alguém e ter o compromisso confirmado.
- As duas partes conseguem voltar e ver termos, estado, próxima ação e o que fazer em caso de problema. Um turno confirmado não é prova de pagamento nem de comparecimento.

**Não fazer agora:** feed social, gamificação, currículos longos, negociações em dezenas de estados, chat aberto, mapa como visual inicial, onboarding de sete telas, assistente de IA obrigando uso, microserviços ou nova infraestrutura só para parecer moderno.

**[Rev. 2] Quarto resultado, o que torna o produto referência:** depois de um turno, os dois lados registram em menos de 30 segundos se a pessoa compareceu e se o pagamento saiu como combinado, e esse histórico aparece de forma honesta (“12 turnos confirmados · 12 presenças · 0 faltas”, ou “Sem histórico”) na próxima decisão. Isso é o que o SSD chama de “Encontre quem comparece. Trabalhe para quem paga.” e entra no plano antes do piloto (recorte T).

**[Rev. 2] O que “topo da categoria” significa, de forma medível:**
- **Liquidez local:** em Limeira, a maioria das vagas publicadas recebe interesse válido em até 24 h, e a maioria dos compromissos confirmados termina com os dois relatos registrados.
- **Confiança:** taxa de falta sem aviso visível e caindo; contestações resolvidas com prazo.
- **Qualidade técnica:** Web Vitals de campo no verde (LCP ≤ 2,5 s, INP ≤ 200 ms, CLS ≤ 0,1 no p75 mobile), WCAG 2.2 AA verificada por teste automático e manual, zero incidente de exposição de dado pessoal.
- **Operação:** deploy reversível em minutos, erro em produção percebido antes do usuário reclamar e, depois do lançamento, backup fora da VPS com restauração testada.

## 2. Raio-X honesto do ponto de partida

| Área | Base verificada em 11/12/2026 | Consequência para a reforma |
|---|---|---|
| Identidade | O site e o checkout usam **Freela Limeira** para o público; **Novomec** é domínio/projeto. A identidade já começa em Sora/Inter, verde e tons quentes. | Evolua a identidade em vez de rebatizar. Se quiser apresentar as duas marcas, faça opção lado a lado para aprovação. |
| Home | `src/app/page.tsx`: título “Diárias e vagas locais, com o combinado à vista.”, botão genérico, imagem com troca de cena, três passos, princípio de confiança e mensagem de prévia no fechamento. | Substitua a repetição por progressão: proposta → exemplo concreto → como funciona → limites → ação. Priorize uma imagem fixa. |
| Entrada | `/entrar` tem rádios “Quero trabalhar” e “Quero contratar”; só a conta Google de teste de Gio está autorizada. Primeiro login real confirmou uma sessão. | Não confunda site público com cadastro aberto. Preserve escolha única, conta de teste e modo salvo no retorno. |
| Conta | `/conta` é entrada autenticada; `/conta/perfil` é o perfil, com versões por modo. O código e a navegação já separam oportunidades, interesses, conversas, compromissos e avisos. | Faça uma entrada orientada à próxima ação. Não transforme “Seu perfil” na única utilidade da primeira tela. |
| Busca e contratação | Rotas de vagas, publicação, candidaturas e profissionais; o roadmap descreve filtros, estados e ranking explicável. Há mapa em código, mas a integração de produção está desligada. | Reaproveite o fluxo e os filtros reais. Lista primeiro; “Mapa” só quando configurado e com pesquisa equivalente em lista. |
| Dados e segurança | PostgreSQL/Drizzle, regras de função, restrição de dois modos no banco, Google com lista explícita de e-mails verificados e noindex. Não pressupor que integraram Maps, Push, verificação telefônica ou pagamentos. | Refatorar UI sem enfraquecer autorização, idempotência, privacidade, cache ou integridade do banco. |
| **[Rev. 2]** Segredos e pasta | `.env.local` e `client_secret_*.json` estão na raiz do app, dentro do OneDrive. O `SSD_GAPS.md` diz que um segredo Google foi exposto e precisa ser rotacionado. Há arquivos alheios ao app (`Projetos/`, `.xlsx`, `.docx`, `LP`, `LP2`, `LP3`, `.winmd`). O `.dockerignore` em allowlist e o `outputFileTracingExcludes` já protegem o pacote de release. | Fase 0: rotacionar no Google Cloud, mover segredos para fora do OneDrive, mover arquivos pessoais para outra pasta. A proteção do pacote é boa e deve ser mantida. |
| **[Rev. 2]** Git e CI | Pasta `.git` sem commit e sem remoto. Testes rodam com `node --test` (84 passando na última rodada registrada), lint e typecheck existem. Não há CI. | Primeiro commit limpo, repositório privado no GitHub, CI rodando lint, typecheck, testes e build a cada push. |
| **[Rev. 2]** Limites de uso | Já existem limites persistentes para publicar vaga (5 a cada 10 min) e demonstrar interesse (20 por min), migração 0017, e para mensagens (20 por min por conversa). Upload de foto e consulta de CEP ainda não têm limite. | Completar com foto, CEP, login e denúncia; adicionar regra de rate limit no Cloudflare como segunda camada. |
| **[Rev. 2]** Endereço | `vacancies.workplace_address` guarda o endereço do local de trabalho em texto puro, e o mapa usa coordenadas com consentimento. Em evento ou buffet, o “local de trabalho” pode ser a casa de um cliente. | Mostrar só bairro antes da confirmação; endereço completo apenas para a pessoa com compromisso confirmado. Não guardar endereço residencial de trabalhador, só bairro e cidade. |
| **[Rev. 2]** LGPD | Sem política de privacidade, termos, exclusão de conta pelo usuário ou exportação de dados. | Portão do recorte L, antes de qualquer usuário real. |
| **[Rev. 2]** Confiança pós-turno | Fase 4 parcial: seleção, aceite e cancelamento antes do início existem. Faltam relatos pós-turno, avaliações, contestação e confiabilidade. | Recorte T, com as decisões do §13. |
| Limite deste diagnóstico | Revisão da home e entrada públicas, do checkout e dos aceites anteriores. Não foi coletado tráfego, conversão, métricas de mercado, captura de cliente autenticado ou opinião de usuários para este documento. | Chame a estratégia de hipótese. Claude deve produzir a referência visual antes/depois com fixtures e instrumentação aprovada. |

## 3. Benchmark: o que transferir e o que deixar de fora

Pesquisa em documentação do próprio produto, não em alegação de ranking ou em telas protegidas. As escolhas para Freela Limeira abaixo são inferências de design, não promessas de resultado.

| Referência | O padrão que vale levar | Tradução para Novomec | O que não copiar |
|---|---|---|---|
| [Instawork: app de profissionais](https://help.instawork.com/en/articles/9676230-instawork-mobile-app) e [publicação de turnos](https://help.instawork.com/en/articles/4819315-how-do-i-post-a-shift) | Turnos com função, data, local, valor e revisão para a empresa. | Em cada cartão, leia função + horário + valor sem expandir. No lado de contratação, mostre como o anúncio ficará antes de publicar. | Modelo americano de pagamento, seguro, backup ou alegações de preenchimento. |
| [Indeed Flex: reserva de turnos](https://indeedflex.com/blog/for-flexers/how-to-book-shifts/) | Diferencia oferta, confirmação e trabalhos do usuário. | “Você demonstrou interesse” → “Você foi selecionado” → “Confirme os termos”. Uma linha do tempo explica em qual etapa a pessoa está. | Prazos ou penalidades da concorrência. |
| [Indeed: descoberta e filtros](https://www.indeed.com/career-advice/finding-a-job/tips-on-how-to-get-better-search-results-on-indeed.com) | Preferências úteis para busca e filtros do contexto; alertas com intenção expressa. | Pergunte função e disponibilidade só quando gerarem valor; chips para o que já existe na consulta. Guardar busca é hipótese da próxima fase. | Currículo como barreira para ver resultados; cadastrar preferências que não influenciam nada. |
| [LinkedIn: filtros](https://www.linkedin.com/help/linkedin/answer/a507441/filter-and-sort-job-search-results?lang=en) e [acompanhamento](https://www.linkedin.com/help/linkedin/answer/a8684146) | Descoberta, filtro e acompanhamento são diferentes. | “Vagas”, “Interesses” e “Compromissos” representam estados reais do serviço, com links e texto próprios. | Rede social, feeds, ranking opaco e filtros em excesso. |
| [Wellfound: busca](https://help.wellfound.com/article/777-setting-up-a-search) e [remuneração](https://help.wellfound.com/article/743-compensation-salary-expectations-job-promote) | Valor de remuneração tem lugar explícito perto da decisão. | Valor em reais e unidade junto do horário; nunca fabricar “até”, faixa ou média sem dados. | Jargão de startup, equity e emprego remoto como eixo de navegação. |
| [Infojobs: estado das candidaturas](https://blog.infojobs.com.br/candidatos/como-acompanhar-suas-candidaturas-no-infojobs/) e [gestão de vagas](https://supportcenter.infojobs.com.br/hc/pt-br/articles/41245591960081-Como-renovar-e-ativar-vagas-da-minha-empresa) | Status e área do anunciante em português próximo dos usuários brasileiros. | Linha por vaga com interessados e ação seguinte. “Usar como modelo” pode vir depois, se recorrência for real. | Painéis de currículo e taxas de sucesso sem validação local. |
| [Airbnb: filtros e preço total](https://www.airbnb.com/help/article/479) | Preço, disponibilidade e localização ajudam a decidir antes do clique. | Mostrar total e unidade do turno; não trocar a lista por um mapa. | Taxas escondidas, mapa obrigatório, escala de avaliações copiada. |
| [Apple HIG: tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars) e [GOV.UK: radios](https://design-system.service.gov.uk/components/radios/) | Destinos principais estáveis e rotulados; escolha exclusiva semântica. | Barra inferior curta no celular; rail no desktop; rádio real para o modo. | Ícone sem rótulo, navegação surpresa e efeito de vidro como padrão. |

**Por que não temos de “ganhar” por quantidade de recursos:** a densidade local de vagas úteis, clareza do valor e confiança no compromisso são melhor aposta que amplitude visual. Benchmark serve para embasar decisões; valide a compreensão em Limeira antes de escalar.

## 4. Direção visual e sistema de design

### 4.1 Tokens iniciais

Preserve o DNA do SSD. Os nomes abaixo são funcionais: mude token sem caçar hexadecimal em cada página. Use em camadas: primitive → semântico → componente. Consolide aos poucos; não reescreva todo `globals.css` num único diff.

| Token | Valor inicial | Uso |
|---|---:|---|
| background/canvas | #FAF7F0 | Fundo quente da landing e app; nunca amarelar texto. |
| surface/default | #FFFFFF | Cartões, formulários, detalhes e sheets. |
| surface/subtle | #F2F5EF | Filtros ativos suaves, grupos e fundos auxiliares; proposta. |
| text/primary | #20241F | Corpo e títulos operacionais; foco em leitura. |
| text/secondary | #5C665E | Metadados de apoio, não texto desabilitado. |
| brand/ink | #123B2A | Títulos de marca, início e rodapé editorial. |
| action/primary | #176B4A | Botão primário com branco. Hover #10583B, proposta a validar. |
| action/focus | #176B4A | Outline de 2–3 px com offset; sobre verde escuro, indicador branco ou duplo. |
| accent/warm | #D99A2B | Pequenos acentos decorativos; não usar como texto miúdo nem único sinal. |
| accent/text | #8A5109 | Texto âmbar escuro sobre fundo claro; proposta. |
| border/decorative | #E4DED2 | Divisões de agrupamento e contorno estético. |
| border/control | #7A8278 | Contorno de campos e limites funcionais quando necessário; proposta. |
| status/danger | #B42318 | Erro + texto + ícone; nunca só cor. |
| status/success | #16794C | Sucesso em texto/ícone com par de contraste validado. |

Pares calculados pela fórmula WCAG (sem transparência ou efeitos): branco em verde de ação **6,48:1**; grafite no fundo quente **14,72:1**; secundário no fundo quente **5,58:1**; âmbar de texto no fundo quente **6,02:1**; âmbar decorativo no branco **2,44:1**, portanto não serve como texto normal. Testar a composição real, não só os tokens.

Valide pares na implementação, inclusive foco, disabled, links, placeholders, seleção e texto sobre fotografia. Uma borda suave não basta para identificar o limite de um campo. Alvo de projeto: **44–48 px** de toque, mais confortável que o mínimo aplicável da WCAG; texto comum pelo menos **4,5:1**, texto grande e contornos funcionais aplicáveis pelo menos **3:1**. Evite off-white com texto cinza claro. [WCAG 2.2](https://www.w3.org/TR/WCAG22/) e [reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow).

### 4.2 Escala, composição e detalhes

- **Sora:** H1 34–60 px com `clamp()`, altura de linha 1,05–1,15, peso 650–700 onde a fonte suportar; H2 26–40 px; cartão H3 18–22 px. Evite caixa alta em títulos longos. **Inter:** corpo 16–18 px/1,5+, metadado útil 14 px/1,4. Labels 14–16 px. Horas e valores usam números tabulares quando legível. Não force line breaks em traduções ou nomes.
- **Mobile:** 16 px de gutter em 360, 20 em 390–430; grid de 4 colunas; espaços 4/8/12/16/20/24/32/40/56/72 px. **Desktop:** contêiner ~1200 px, clear space 48–64 px, grid de 12 colunas, gaps 24 px; detalhe de leitura com largura de 60–72 caracteres. Considere 768/1024/1280 como pontos de composição, não como garantia de dispositivo.
- **Superfícies:** raio 16 no cartão, 12 no botão, 8 no input pequeno, 999 no chip. Sombra ambiente curta apenas em sobreposição e elevação real; não dobre sombra e borda em cada elemento. Não empilhe cartões dentro de cartões sem necessidade.
- **Fotografia:** editorial de cozinha, preparação de salão ou bastidor de evento; gente de verdade com autorização e tratamento natural. Não sorrir para banco de imagem, não usar marcas de terceiros, uniformes identificáveis ou fotos reais de usuários como fixture. Se usar ilustração sintética, trate como ilustração, não como testemunho nem estabelecimento parceiro. Reserve dimensões e versões responsivas; alt descreve o conteúdo quando informativo, vazio quando decorativo.
- **Ícones:** linha consistente 18–22 px, acompanhada de rótulo em navegação. Proposta Lucide conforme SSD, só depois de revisar dependência e bundle. Não use emoji de navegação. **Movimento:** 150–220 ms em opacidade e deslocamento mínimo; desligar movimento não pode eliminar informação. Sem scroll jacking, parallax e zoom automático. Feedback de ação não depende de hover.
- **Sem dark mode, IA ou 3D na primeira entrega.** Modo escuro é segunda matriz de QA; propor depois de comprovar contraste e estabilidade. Se Gio quiser um momento expressivo para a hero, teste uma imagem editorial primeiro. O SSD permite cena WebGL decorativa com fallback; minha recomendação é não usá-la. Todo o conteúdo e CTA devem funcionar sem JavaScript extra de animação.
- **Critério visual:** em 360 px, a hero apresenta marca, proposta e ação principal sem scroll excessivo; a imagem não desloca o botão para baixo. Em 1440 px, não estique texto nem crie vazios: dê proporção entre apresentação, foto e exemplo da vaga. Em todo viewport, o primeiro item ou ação útil aparece antes de módulos cosméticos.

### 4.3 Biblioteca de componentes a entregar

`BrandHeader`, `PublicHero`, `RoleEntry`, `DesktopAppNav`, `MobileAppNav`, `PageHeading`, `NextAction`, `ShiftCard`, `ShiftTermsSummary`, `FilterToolbar`, `FilterSheet`, `StatusBadge`, `Timeline`, `EmptyState`, `ErrorSummary`, `InlineIssue`, `ConfirmDialog` e `FormPending`. Nomes são propostas, não exigência de reestruturação imediata.

Para cada componente liste tamanho, uso, atributos semânticos e estados: normal, hover quando pertinente, foco, pressionado, desabilitado com motivo, carregando, erro e sucesso. Crie exemplos fictícios no playground local autorizado ou em fixtures/testes que nunca entram no pacote de produção. `StatusBadge` recebe o estado do domínio; não inventa tradução diferente em cada tela. O diálogo de confirmação devolve foco ao acionador, não fecha silenciosamente a operação e mostra os termos em texto.

## 5. Landing pública: wireframe, texto e comportamento

**Ordem da home:** cabeçalho → hero → exemplo da diária → como funciona → confiança/limites → FAQ curto → CTA final → rodapé. Em mobile, texto e CTA antes da imagem. Em desktop, 7/5 ou 6/6 na hero; cartão de exemplo pode se sobrepor visualmente à foto, sem cobrir texto ou ser clicável se for fictício. Não colocar navegação do app na home.

| Posição | Texto proposto | Comportamento |
|---|---|---|
| Header | Marca **Freela Limeira** · “Como funciona” · “Entrar” | Link de marca volta para home. “Como funciona” é âncora. Se preservar literalmente a exigência da versão atual do SSD, usar “Entre agora” no CTA. Não criar um menu hambúrguer para dois links. |
| Hero, selo | **Diárias e vagas · Limeira e região** | Texto, não badge de verificação. |
| Hero, título | **Encontre seu próximo turno em Limeira.** | Um único H1. Responsivo. Variante para testar após aprovação: “Diárias em Limeira, com o combinado à vista.” |
| Hero, subtítulo | **Veja a função, o horário e o valor antes de demonstrar interesse. Se você contrata, publique uma diária com tudo que a pessoa precisa saber.** | Sem promessa de disponibilidade, velocidade de contratação ou pagamento. |
| Hero, CTA principal | **Ver vagas** | Navega para a listagem pública `/vagas` se seguir acessível e houver permissão do SSD/direção de produto; caso contrário, preservar **Entre agora** em `/entrar` e mostrar público limitado. Nunca abrir formulário de cadastro de surpresa. |
| Hero, CTA secundário | **Quero contratar** | Leva à entrada `/entrar`. Pré-selecionar só após validação e manter controle editável; o nome do CTA não dá permissão. Se o SSD ainda estiver vigente com CTA único, usar link de âncora para “Para quem contrata” até aprovação. |
| Prova de produto | **Você vê o combinado antes de aceitar.** | Cartão visual **Exemplo ilustrativo**: “Auxiliar de cozinha · Centro, Limeira · 17h–23h · R$ 120 pela diária”. Escolha foto não associada a estabelecimento real. Não chamar de vaga aberta, não adicionar CTA, não indexar nem usar como dado público real. |
| Passos, bloco 1 | **Encontre uma oportunidade.** Compare função, bairro, horário e valor. | Ilustração simples e texto. |
| Passos, bloco 2 | **Demonstre interesse.** Acompanhe o retorno no seu painel. | Diferenciar candidatura de reserva. |
| Passos, bloco 3 | **Confirme o combinado.** Quando os dois lados confirmam, o turno aparece em Compromissos. | Texto acompanha os estados atuais. |
| B2B | **Precisa de alguém para um turno?** Publique função, horário, valor e o que a pessoa precisa saber. Veja quem demonstrou interesse e selecione uma pessoa. | Prévia do painel sem dados reais; botão para o fluxo já permitido. Não prometer equipe pronta. |
| Confiança | **Um combinado claro evita surpresa.** Função, horário e valor ficam juntos. Seleção não é confirmação: o compromisso depende do aceite. | Não mostrar selo “empresa verificada” sem sistema e critério. Nunca chamar confirmação de pagamento ou presença verificada. **[Rev. 2]** Quando o recorte T estiver no ar, este bloco passa a ser o do SSD: **Compareceu · Pagou · Era como combinado**, explicando que o histórico vem dos relatos dos dois lados depois de cada turno confirmado. |
| Final | **Qual é seu próximo passo?** “Ver vagas” e “Quero contratar” | Máximo dois destinos, consistentes com hero e com acordo do SSD. |
| Rodapé | **Freela Limeira · Limeira e região** · Privacidade · Termos · Ajuda | Links só para páginas reais aprovadas. Sem contagem inventada de usuários, parceiros, avaliações ou bandeiras de pagamento. |

**FAQ sugerido** (só publique se as respostas baterem com o estado real):
- **Demonstrar interesse confirma a diária?** Não. A vaga ainda precisa da seleção do contratante e do aceite do profissional.
- **A Novomec recebe o pagamento?** Não. Confira o valor anunciado e combine o pagamento com o contratante. A plataforma não processa ou garante o pagamento nesta versão.
- **Meu contato aparece na vaga?** Não. Não mostre contato em vitrine, nem endereço residencial. Se o compartilhamento contextual estiver habilitado futuramente, explique no momento de autorizar.
- **Posso trabalhar e contratar com a mesma conta?** A conta usa um modo de cada vez. Não publique a regra de troca enquanto os efeitos sobre trabalho em andamento não estiverem definidos.
- **Quem pode entrar agora?** Enquanto o acesso for restrito: “A prévia está aberta. O acesso à conta é limitado aos participantes autorizados.” Não vender fila de espera se não existir.

**Indexação:** manter o noindex atual até aprovação específica e revisão. Não colocar vaga de exemplo em sitemap nem em JSON-LD, não comprar tráfego para um cadastro fechado. [Google Search Central: JobPosting](https://developers.google.com/search/docs/appearance/structured-data/job-posting?hl=pt-br).

### 5.1 Wireframe de referência: densidade e ordem

```text
DESKTOP ~1440                                 MOBILE ~360
[Marca]      Como funciona          Entrar    [Marca]               Entrar
                                               
[Diárias e vagas · Limeira e região]         [Diárias · Limeira e região]
[H1: próximo turno em Limeira]  [Foto]       [H1 em 2 a 3 linhas]
[Subtítulo em até 3 linhas]     [Exemplo]     [Subtítulo]
[Ver vagas] [Quero contratar]                [Ver vagas: largura total]
                                               [Quero contratar: secundário]
[Veja a função, o horário e o valor]           [Foto ou cartão exemplo]
[1 Encontre] [2 Demonstre] [3 Confirme]        [Três passos com títulos]
[Para quem contrata] [Confiança e limites]    [Para quem contrata]
[FAQ curto] [CTA final] [Rodapé]              [Confiança, FAQ, CTA, rodapé]
```

Componha as duas larguras de propósito; não encolha o desktop. Se o usuário chega por compartilhamento de vaga, o detalhe é a sua landing: valor/horário/ação aparecem sem depender da home. O exemplo da hero não deve ser confundido com o resultado de busca.

## 6. Depois de entrar: navegação que muda com o papel, não com o humor da tela

- **Visitante:** header público leve. Acesso direto a detalhes públicos, se a política atual permitir; ao clicar em ação privada, ofereça entrada com retorno interno validado e sem redirecionamento externo. Não colocar menu do app atrás de um hambúrguer da landing.
- **Mobile até ~767 px:** quatro destinos principais, ícone + texto, barra inferior estável e respeitando `safe-area-inset-bottom`. Perfil e Sair no avatar/topo. Barra não cobre CTA, conteúdo, teclado, avisos ou foco. Em fluxo focado pode virar header com Voltar, desde que não esconda a saída ou mude a posição sem aviso; navegação não substitui formulário.
- **Desktop a partir de ~1024 px:** navegação lateral esquerda de 220–248 px, fixa ou sticky de maneira acessível; topbar com contexto, avisos e conta. Em telas intermediárias, barra inferior ou rail compacto com rótulo; não meter um sidebar de 250 px em 768 px só por estética. Conteúdo principal é para ação e detalhe, não quatro colunas de números.
- **Trabalhar:** `Início · Vagas · Interesses · Compromissos`. “Conversas” acessível por topo ou dentro de interesse/compromisso; testes de uso podem justificar promovê-la.  
  **Contratar:** `Início · Minhas vagas · Conversas · Compromissos`. “Publicar vaga” é ação, não seção; botão no topo e no vazio. “Encontrar profissionais” é atalho contextual de `Minhas vagas`, não promessa de contratação instantânea.
- **Avisos** são diferentes de conversa e aparecem no sino com rótulo acessível e contagem quando útil; no máximo um badge por destino, sem vermelho para estados neutros. Mantenha `aria-current="page"`. Back/forward deve restaurar filtros, foco e próximo estado previsível.
- **Uma conta, um modo**: use `fieldset`/ `legend` e dois rádios nativos. CTA somente quando uma opção for escolhida. Login de retorno deve preservar o modo salvo. Renderização filtra atalhos; autorização real continua em cada consulta e mutação. O usuário não pode trocar papel por parâmetro, estado no cliente ou cookie legado. Não crie novo atalho “trocar o modo”. A troca existente em perfil mantém histórico; a política para itens em andamento continua pendente.

### 6.1 Primeiro frame autenticado e próximo passo

| Situação | Primeiro bloco visível | Abaixo do bloco |
|---|---|---|
| Novo profissional | **Veja diárias que combinam com seu trabalho.** · “Ver vagas” primário se a política permitir; se ação exigir perfil, “Complete seu perfil para demonstrar interesse”. | Checklist curto em função, cidade/bairro e disponibilidade conforme o mínimo real. Mostre “Falta sua função”, não barra gamificada. |
| Profissional voltando, ação urgente | **Você foi selecionado para uma diária.** · “Revisar e confirmar” | Termos congelados, prazo do estado real e rota de compromisso. Nunca exiba “Confirmado” antes do aceite. |
| Profissional sem pendência | **Encontre seu próximo turno.** · “Ver vagas” | “Seus interesses recentes”, próximos compromissos e até 3 sugestões explicadas. Nada de recomendação inventada se o filtro não encontrou vagas. |
| Novo contratante | **Publique sua primeira diária.** Se cadastro obrigatório estiver incompleto, **Complete os dados do estabelecimento** antes. | Resumo do que será pedido, exemplo fictício e opção de voltar sem perder o trabalho já digitado quando isso for suportado. |
| Contratante voltando, candidaturas abertas | **Você tem candidaturas para revisar.** · “Revisar candidaturas” | Lista de vagas em andamento, interesse mais recente, próximo turno e ações reais por estado. |
| Contratante sem pendência | **Organize seus próximos turnos.** · “Publicar vaga” | Minhas vagas com estado e seguimento, sem KPIs vazios. Valores e números, quando disponíveis, explicam a ação em vez de decorar. |

**Prioridade do próximo passo:** compromisso que exige ação com prazo próximo → candidatura que precisa de revisão/resposta → bloqueio de onboarding para a próxima tarefa → busca/publicação. Nada de nudge artificial. Mostre uma ação principal e uma secundária útil, sem transformar a home em formulário permanente. Após o usuário tomar ação, atualize estado e data real, não a manchete por sorteio.

### 6.2 Tela a tela: do emprego ao combinado

#### Descoberta — `/vagas` e `/vagas/[id]`

- Barra de busca com label visível **“Função ou palavra-chave”** e placeholder “Ex.: auxiliar de cozinha”. Filtros visíveis e rastreáveis: função, data, cidade/bairro e tipo, alinhados ao backend disponível. Proponha faixa de valor somente depois de suportar a unidade correta. Chips que removem um filtro sem limpar os outros; “Limpar filtros” separado.
- No celular, `Filtros (n)` abre sheet/modal acessível ou página curta, com “Aplicar filtros” e retorno à lista. Desktop usa toolbar horizontal para filtros essenciais; painel lateral somente se o número de filtros justificar. Representar filtros e paginação na URL, sem endereços residenciais ou parâmetros sensíveis. Preservar seleção ao voltar de um detalhe; manter links paginados e funcionamento com JS lento.
- **Cartão de turno:** função (título), tipo, data, início/fim, valor + unidade, estabelecimento se autorizado, bairro/cidade, estado real e “Ver detalhes”. Exibir “Data a confirmar” ou ausência equivalente somente quando o estado comportar isso; não deixar “R$ 0,00” para valor ausente. Sem mapa pesado, avatares decorativos nem vaga de exemplo no resultado real.
- **Detalhe:** resumo legível com valor e unidade, horário, local permitido, responsabilidades e requisitos objetivos, etapas e aviso de pagamento. Um CTA principal “Demonstrar interesse” quando elegível; “Entrar para demonstrar interesse” para visitante; “Interesse registrado” após confirmação do servidor. Não expandir endereço, telefone ou mensagens só porque o usuário abrir o detalhe. “Esta vaga foi encerrada” com volta à lista se fechar entre buscas.
- **Vazio sem oferta:** “Ainda não há vagas abertas com essa combinação.” Ações: remover filtro individual, “Limpar filtros”, “Ver outras vagas” quando houver base. **Erro:** “Não conseguimos carregar as vagas. Seus filtros foram mantidos.” + “Tentar de novo”. Não simular mapa nem dados na ausência de resultado. Mapa é opção, equivalente em lista e sem pedir GPS por padrão.

#### Interesses do profissional — `/vagas/interesses`

Lista útil por estado. Linha tem função, data e próxima ação. Estados de UI espelham os estados reais; rótulos possíveis: “Aguardando retorno”, “Selecionado: confirme até [prazo real]”, “Interesse retirado”, “Vaga encerrada”. Nunca escrever “Recusado” se o backend só registra vaga fechada. Retirar interesse deve declarar o efeito antes do envio; retorno da ação anuncia sucesso/erro e preserva leitura. Não prometer que retirada devolve a cota.

#### Publicação do contratante — `/vagas/nova`

Proponho três grupos na mesma página mobile no V1; evolua para passos apenas se o formulário estiver longo ou o teste mostrar abandono.
1. **O trabalho:** função, tipo, requisitos relacionados à função.
2. **Quando e quanto:** data, início, fim, prazo de candidatura, remuneração/unidade. Mostrar o fuso aplicável, tratar passagem da meia-noite e moeda com regras testadas. Não adivinhar unidade da vaga fixa.
3. **Local e revisão:** estabelecimento/local autorizado, resumo exato de como aparecerá, confirmação explícita “Publicar vaga”.
Preservar entrada em erro; mensagem em cima com links aos campos e mensagens específicas ao lado. “Salvar rascunho” ou reutilizar modelos só se houver armazenamento e política de expiração; não persistir sensível no navegador. Usar o mesmo resumo de termos usado na seleção para evitar divergências entre anúncio e compromisso.

#### Minhas vagas e candidatos — `/vagas/minhas` e `/vagas/minhas/[id]/candidaturas`

Painel por vaga com estados operacionais e contagem real; próximos turnos no topo, não por aparência. No desktop, lista e painel de detalhe podem coexistir; no mobile, lista → detalhe navegável com URL e voltar padrão. Cartão de candidato mostra função, disponibilidade e compatibilidade explicável, apenas dados aprovados. “Selecionar profissional” abre confirmação com resumo: “A seleção encerra a vaga e envia o combinado para [nome permitido] aceitar.” Nada de comparar pessoas por idade, foto, endereço ou reputação fictícia. A seleção deve respeitar capacidade 1 e transação atuais.

#### Compromissos — `/compromissos`

Separar “Precisa de ação”, “Confirmados” e “Histórico” quando o domínio permitir. O cabeçalho de cada compromisso deve carregar função, data, local permitido e valor congelado. Linha do tempo específica: seleção → aceite pendente → confirmação, ou cancelamento. Cada mudança descreve quem precisa agir e até quando, pelo horário real. Cancelamento antes do início segue a regra atual. **[Rev. 2]** Depois do início, não improvise botão de falta nos recortes A a C; o registro pós-turno entra pelo recorte T, com o fluxo do §6.4 e as decisões do §13 aprovadas. Nenhuma alteração da vaga publicada pode atualizar retroativamente os termos aceitos. **[Rev. 2]** O endereço completo do local só aparece aqui, para quem tem compromisso confirmado; antes disso, bairro e cidade.

#### Conversas, perfil e avisos — `/conversas`, `/conta/perfil`, `/avisos`

- **Conversas:** aceitar solicitação e compartilhar contato são atos diferentes. Mostre estado pendente, recusado, aceito, encerrado e bloqueado com o que é possível fazer. Caixa de entrada compacta com recência e assunto permitido; o painel de conversa mostra claramente a vaga vinculada. Nunca ecoe texto livre em push; não “desbloquear” se a regra não existir. Mensagens de participantes autorizados e comprometimento de tela não dependem de socket: sem infraestrutura nova sem motivo medido.
- **Perfil:** função, disponibilidade e dados mínimos; diferencie o que é público do que é privado. Para contratante, estabelecimento e cidade/bairro primeiro. Imagem opcional, com aviso de privacidade e erro de formato/tamanho. Não fazer onboarding pedir CPF, celular ou geolocalização por conveniência.
- **Avisos:** novos e lidos com texto/estado, data, agrupamento e link útil para a entidade. Exemplo: “Você tem uma nova candidatura. Ver vaga.” Não use notificações como feed de engajamento. Push real, Maps, verificação telefônica e revisão de reputação são liberações separadas.

### 6.3 Microcopy transversal e estados

| Caso | Mensagem sugerida | Ação |
|---|---|---|
| Validação de modo | “Escolha como você quer participar: trabalhar ou contratar.” | Foco no grupo de rádios. |
| Tentativa sem autorização | “Esta conta não tem acesso a essa ação.” | Voltar a uma área permitida. Sem detalhes de outro usuário. |
| Login limitado | “Esta conta ainda não tem acesso à prévia.” | Repetir com conta autorizada, sem revelar a lista. |
| Erro temporário de autenticação | “Não foi possível entrar agora. Tente novamente.” | Preservar modo quando seguro; não expor códigos/URLs OAuth. |
| Interesse recebido | “Interesse enviado. Você pode acompanhar o retorno em Interesses.” | Link explícito para estado. |
| Perda de conexão | “Você está sem conexão. Volte a ficar online para enviar.” | Voltar ao online. Não prometer envio em fila inexistente. |
| Duplicata ou concorrência | “A situação desta vaga mudou. Atualize para ver o estado atual.” | Revalidar a tela, não repetir a ação automaticamente. |
| Proteção de dados | “O número só aparece nesta conversa se você autorizar.” | Pedir consentimento específico apenas se a função estiver habilitada. |
| Ação irreversível | “Cancelar este compromisso?” e efeito real em uma frase. | Confirmação textual e opção clara de voltar. |

Estados de carregamento fazem reserva de espaço; erro não vira vazio; vazio não vira demonstração fake; confirmação crítica só aparece após resposta do servidor. Toast é complemento, não único canal. Erro de formulário fica ligado via `aria-describedby` e no resumo. Testar leitor de tela, navegação por teclado, gestos e texto ampliado.

### 6.4 [Rev. 2] Depois do turno: compareceu, pagou, era como combinado

Este é o coração do produto. A base está no blueprint (avaliações cegas, D2 e a fórmula D4); aqui está o fluxo de tela e o que proponho para as lacunas. Os pontos marcados com **(decisão)** estão no §13 e não entram no código sem o aceite do Gio.

**Quando abre:** o relato abre para os dois lados **2 horas depois do horário de término congelado** do compromisso confirmado **(decisão)**, com aviso na caixa interna (e por e-mail, se o §13 aprovar). Fica aberto por **7 dias**. Compromisso cancelado antes do início não gera relato.

**Contratante relata sobre o profissional (uma tela, 3 toques):**
1. **A pessoa compareceu?** Compareceu · Avisou que não iria · Faltou sem avisar.
2. Se compareceu: **Chegou no horário?** Sim · Atrasou pouco · Atrasou muito. **Fez o que foi combinado?** Sim · Em parte · Não.
3. Comentário privado opcional, que só a moderação vê se houver denúncia.

**Profissional relata sobre o contratante:**
1. **O pagamento saiu como combinado?** Sim · Ainda não venceu · Não. Se “ainda não venceu”, o app pergunta de novo na data de vencimento informada (regra do blueprint).
2. **A função era a anunciada?** Sim · Não. **Horário e condições foram respeitados?** Sim · Não.
3. Comentário privado opcional.

**Regras:**
- **Relato cego:** ninguém vê o do outro até os dois enviarem ou até 7 dias depois que ambos puderem relatar (já está no blueprint).
- **Silêncio não vira nota.** Quem não relata não pune ninguém.
- **Contestação (decisão):** quem recebe “Faltou sem avisar” ou “Não pagou” pode contestar em até **7 dias** após a revelação, com texto curto. Enquanto contestado, o relato sai do cálculo e vai para a fila do admin (§6.5). O admin decide com o que as duas partes enviaram e registra o motivo; a versão anterior fica preservada.
- **Cancelamento em cima da hora (decisão, muda a D2):** hoje o cancelamento antes do início nunca afeta a reputação. Isso abre uma brecha: cancelar 5 minutos antes não conta, enquanto faltar conta. Proponho: cancelamento com **menos de 12 horas** de antecedência conta como **“Avisou que não iria”** para quem cancelou (peso 0,5 na presença, como no blueprint); com 12 horas ou mais, segue sem efeito. Vale para os dois lados: contratante que cancela em cima da hora também registra.
- **Como aparece:** contagens, não estrelas. “18 turnos confirmados · 17 presenças · 1 aviso · 0 faltas” por função, e “12 contratações · 10 pagamentos como combinado de 11 avaliados” para o contratante. Sem relato elegível: **Sem histórico**, neutro.
- **Ranking:** a nota D4 do blueprint só entra na ordenação quando a pessoa tiver pelo menos 3 relatos elegíveis de contrapartes diferentes **(decisão)**; antes disso, ela concorre pela base neutra e pela reserva de exposição para perfis novos (1 a cada 5 posições), já previstas.
- **Proibido:** IA decidindo confiabilidade, nota vinda de fora da plataforma, punição automática (suspensão só por decisão humana registrada), mostrar comentário privado publicamente.

**Telas:** cartão “Como foi o turno de ontem?” no topo do Início enquanto houver relato pendente (prioridade logo abaixo de compromisso com prazo, no §6.1); estado no compromisso (“Relato enviado · aguardando o outro lado”, “Revelado”, “Em contestação”); bloco de histórico no perfil público dentro do app e no cartão do candidato.

**Testes:** relato fora da janela, relato por quem não é parte, duplo envio, revelação nos dois caminhos, contestação tirando do cálculo, recálculo determinístico com versão da fórmula, cancelamento com 11h59 e 12h00 de antecedência.

### 6.5 [Rev. 2] Conta, privacidade, administração e Pix

**Privacidade e conta (LGPD), antes de qualquer usuário real:**
- Páginas **/privacidade** e **/termos** em português simples: quais dados, para quê, por quanto tempo, com quem (Google para login, AWS para hospedagem e e-mail, Cloudflare para rede), direitos do titular e canal de contato. Pela Resolução CD/ANPD nº 2/2022, agente de pequeno porte pode dispensar a indicação de encarregado, mas precisa manter um canal de comunicação com o titular. Revisão por profissional da área antes de publicar.
- **Excluir minha conta** em `/conta/perfil`: confirmação em texto, revoga sessões e inscrições de push, apaga foto, telefone, disponibilidade e perfil; vagas abertas são canceladas; compromissos e relatos já existentes ficam **anonimizados** (“Conta excluída”) para não quebrar o histórico da outra parte. Prazos de retenção (por exemplo, registros de auditoria por 6 meses) são decisão do §13.
- **Baixar meus dados:** arquivo JSON com perfil, vagas, interesses, compromissos, relatos e mensagens enviadas pela própria pessoa.
- **Consentimento:** aceite dos termos no primeiro login, com versão e data gravadas.
- **Minimização:** não pedir CPF, data de nascimento nem endereço residencial. Trabalhador informa bairro e cidade.

**Administração e denúncias:**
- Botão **Denunciar** em vaga, perfil, conversa e relato, com motivo de lista (golpe, assédio, informação falsa, discriminação, outro) e texto opcional.
- Área **/admin** restrita a contas listadas na configuração do servidor e marcadas no banco; nada no cliente decide permissão. Fila de denúncias e contestações, com ações: ocultar vaga, suspender conta, invalidar relato, encerrar conversa. Toda ação exige motivo e entra em trilha de auditoria imutável; a pessoa afetada recebe aviso.
- O admin só vê mensagens de uma conversa quando ela foi denunciada, e só o trecho anexado à denúncia.

**Pix de apoio, estático e voluntário:**
- Página **/apoie** com QR Code e “copia e cola” gerados a partir de um código Pix estático fixo (sem valor, sem integração, sem confirmação automática).
- Usar **chave aleatória ou CNPJ**, nunca CPF ou telefone pessoal do Gio.
- Texto claro: apoio não dá vantagem em ranking, destaque nem acesso (regra do SSD).

## 7. Lente de produto e negócios

### North Star e mapeamento

**Métrica proposta:** número de compromissos confirmados bilateralmente por semana, na região e nas categorias do piloto. É uma proxy de liquidez do produto, não de trabalho executado ou pagamento. Como guardrails: cancelamento antes do início por compromisso confirmado, relatos autorizados de abuso e proporção de oportunidades expiradas sem seleção. Defina um período e população antes de comparar; evite um número “melhor da semana” sem denominador.

| Métrica | Definição operacional inicial | Por que usar |
|---|---|---|
| Vaga com interesse válido | Vagas publicadas que recebem ≥1 interesse válido antes do limite ÷ vagas elegíveis da mesma coorte. | Mede liquidez local. Excluir fixtures e entradas duplicadas; registrar data de publicação. |
| Tempo ao primeiro interesse | Mediana/p75 de publicação à primeira candidatura válida entre as vagas que receberam alguma; reporte também a proporção sem interesse. | Evita selecionar só casos positivos. |
| Seleção → confirmação | Compromissos confirmados ÷ seleções elegíveis da época. | Identifica fricção no aceite. |
| Primeiro valor do profissional | Percentual de novos profissionais autorizados que veem um detalhe compatível e demonstram interesse em até sete dias. | Melhor que page view; meta é hipótese. |
| Primeiro valor do contratante | Percentual de novos contratantes autorizados que publicam uma vaga completa em até sete dias. | Mostra se perfil/publicação é viável. |
| Saúde/qualidade | Inclua latência p75, erros de ação, abandono do login, falha por etapa, não duplicação, relatórios de abuso quando houver processo. | Não aumente conversão às custas de reclamações, exposição ou instabilidade. |

**Como medir:** eventos idempotentes do domínio para `vacancy_published`, `interest_created`, `candidate_selected`, `commitment_accepted`, `commitment_cancelled`; interações de UX propostas `public_cta_clicked`, `search_filter_applied`, `login_started`, `login_succeeded`, `onboarding_completed`. Medir de forma agregada; não coletar e-mails, telefones, queries livres, coordenadas precisas, texto de chat, cookies ou URIs OAuth. Priorizar o evento de domínio já persistido; não instalar SDK externo nem adicionar custo sem autorização. Formalizar finalidade, retenção, responsáveis e opt-out quando aplicável antes de instrumentar terceiros. [LGPD oficial](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709compilado.htm).

### Sequência de crescimento sugerida, não autorizada para execução automática

0. **[Rev. 2] Comece pelos contratantes.** Em mercado local de duas pontas, quem trava é a oferta de vagas. Feche 5 a 10 estabelecimentos de Limeira que contratam toda semana antes de chamar profissionais em massa; com vaga real na tela, os profissionais vêm pelos grupos de WhatsApp onde já estão (divulgação manual, nunca automação nem importação de grupo, regra do SSD). Cada vaga compartilhada vira um link com prévia bonita (Open Graph da vaga, sem dado pessoal), que é o melhor canal de aquisição que existe para esse público.
1. **Oferta de qualidade primeiro.** Piloto futuro em uma microárea de Limeira e duas funções com frequência observável. Hipótese para planejar, não compromisso: conversar com 5–8 contratantes e 8–12 freelancers, organizar uma oferta real antes de investir em vídeo/SEO ou mídia. Não fazer outreach automaticamente.
2. **Roteiro qualitativo.** Dê a tarefa “ache um turno com valor, dia e bairro” e “publique uma diária para amanhã” sem ensinar a interface. Registre tempo, sucesso, bloqueios, compreensão de seleção versus confirmação. Compare baseline e preview com as mesmas tarefas, em celular real quando possível. Uma pergunta final: “O que acontece agora?”.
3. **Primeiras apostas de funcionalidade depois da base:** buscas salvas e disponibilidade melhor preenchida; depois rascunhos/modelos para contratação recorrente; depois mapa útil e opt-in de alertas; somente depois histórico verificável, moderação e mensuração da recorrência. Para cada item, uma hipótese, prova, risco e teste, não backlog infinito.
4. **Monetização:** testar primeiro disposição a pagar do lado contratante após repetição e qualidade de preenchimento. Hipóteses: plano para recorrência, destaque de vaga com sinalização explícita, ferramenta operacional. Nada de cobrar freelancer para candidatar, lançar Pix/cobrança/contratos ou ranquear usuários por pagamento nesta fase. Validar com Gio orçamento, enquadramento trabalhista/privacidade e responsabilidade por pagamentos antes de qualquer piloto real; não transformar esta sugestão em orientação jurídica.
5. **Confiança [Rev. 2]:** passa a ser o recorte T, antes do piloto (fluxo no §6.4). Métricas novas: proporção de compromissos confirmados com os dois relatos em 7 dias, taxa de “faltou sem avisar”, taxa de “não pagou” e tempo de resolução de contestação. Texto original, que continua valendo para as regras: a trilha de estados e termos congelados é base; relato de falta, quem pode contestar, prazos de retenção, regras do piloto e acesso administrativo precisam decisões D6/D8. Não inventar reputação, não usar dados de fora para ranquear, não aplicar punição automática. Para sugestão de trabalho textual com IA no futuro, texto rascunhado e revisão humana; sem decisão sobre identidade ou confiabilidade, classificação discriminatória ou envio de registros privados a modelos.

**Três experimentos com baixo custo:** título com localização versus título com “combinado” (compreensão primeiro); rota “Ver vagas” versus “Entre agora” (após autorização, olhar valor alcançado, não só cliques); painel de próxima ação versus “perfil” como início (tempo e sucesso em tarefa). Não proclame vencedor por amostra pequena ou compare tráfego de origens diferentes.

## 8. Arquitetura e tecnologia: excelência medível sem reescrever o que funciona

### 8.1 Contrato técnico identificado

No checkout: Next.js App Router 16.5.1, React 19, TypeScript estrito, Drizzle 0.45.4, PostgreSQL, Auth.js v5 beta.32 e dependências locais de imagem/Push; confirme versões no lockfile. A especificação prevê Tailwind, shadcn/Radix, Zod, React Hook Form, Vitest, Playwright, Lucide e outros quando necessários. Parte da base hoje usa CSS global, validações e harnesses próprios. **Não declare que essas bibliotecas já estão instaladas, nem introduza todas de uma vez**. Registre diferenças em relação ao SSD; comece sem upgrade amplo. Use tecnologia nova se melhorar um requisito concreto e quando dependência, licença, tamanho de bundle, suporte e segurança forem compreendidos.

| Decisão | Recomendo | Evitar |
|---|---|---|
| Renderização | Server Components para conteúdo de entrada e consultas sem interação cliente; Client Components mínimos para filtro, sheets, estado de formulário e feedback. CSS responsivo antes de usar `window.innerWidth`. | Converter todo `/app` em cliente; duplicar carregamento do banco. |
| Formulário | Elementos nativos, validação autoritativa no servidor, `useActionState` quando compatível, ação assíncrona com status e revalidação precisos. | Carregar biblioteca só por um campo; confiar em validação do cliente. |
| Feedback | Atualização otimista só para estado reversível e de baixo risco (por exemplo, leitura/salvamento se houver rollback). Para publicar, selecionar, aceitar e cancelar, esperar persistência. | Mostrar “Confirmado” ou “Publicado” se o servidor ainda não respondeu. |
| Estado | Query params validados para descoberta pública; estado local leve para interação; persistência no servidor quando necessário. | Guardar tokens, sessão, chat ou dados de cadastro em localStorage. Não sincronizar dois stores para a mesma informação. |
| Camadas | Separar apresentação das consultas/serviços/regras existentes; DTO público mínimo; serviço de consulta compartilhado para card e detalhe; use módulos server-only em acessos sensíveis. | Consulta direta ao banco em componentes cliente; normalização diferente em card e confirmação. |
| Dados concorrentes | Transações, constraints, titularidade e verificações de estado a cada escrita. Preserve migrações e limites. Teste ação repetida, clique duplo e duas seleções concorrentes. | Introduzir microserviços, filas, banco novo ou cache compartilhado sem prova de gargalo. |
| Busca | SQL/índices existentes, paginação, ordenação estável e relevância explicável por função/cidade/data/compatibilidade. Meça `EXPLAIN` em dados sintéticos antes de criar índice. | Motor externo de busca e ranking por IA para uma região pequena. |
| Evolução do design | Tokens e componentes pequenos, próximos do uso, preferindo HTML semântico e CSS nativo. Revisar impacto na navegação e atalhos antes de retirar versões antigas. | Clonar componentes de um concorrente, trocar todas as rotas ou misturar mudanças de negócio num PR visual. |

**[Rev. 2] Decisões de stack que proponho registrar em `docs/DECISIONS.md` como divergência aprovada do SSD §2:**

| Tema | Fica / entra | Não entra (e por quê) |
|---|---|---|
| Estilo | **CSS Modules + tokens em variáveis CSS** em `globals.css` (camadas primitive → semântico → componente). Remover Tailwind das dependências se, depois da revisão, continuar sem uso. | shadcn/ui e migração para Tailwind: reescrever todas as telas sem ganho para o usuário. Componentes próprios pequenos, seguindo o §4.3. |
| Componentes interativos | Elementos nativos primeiro (`<dialog>`, `<details>`, `popover`); **Radix só por componente** quando o nativo não resolver acessibilidade (por exemplo, menu com navegação por setas). | Motion, Sonner, Vaul e Embla: CSS dá conta das transições de 150 a 220 ms, toast é complemento e o sheet de filtros pode ser `<dialog>`. Reavaliar só com caso concreto. |
| Validação | **Zod** nos Server Actions e rotas, um schema por entrada, compartilhado com o cliente quando fizer sentido. | React Hook Form: só se um formulário específico ficar complexo demais para `useActionState`. |
| Ícones | **Lucide**, importação por ícone. | Emoji como ícone. |
| Testes | Manter `node --test` para domínio (já tem 84 testes). **Adicionar Playwright** para as jornadas críticas e capturas 360/1440 px, rodando no CI com PostgreSQL descartável. **axe-core** dentro do Playwright para acessibilidade automática. | Vitest: trocar o runner agora não muda a qualidade. |
| 3D | Nada. | Three.js / R3F: peso e risco de desempenho para um efeito decorativo. A versão 1 já recomendava não usar; aqui fica decidido. |
| Login | **Manter Auth.js v5 (beta.32), fixado na versão exata.** O projeto Auth.js passou a ser mantido pela equipe do Better Auth em 2025 e o v5 nunca saiu do beta. | Migrar agora para Better Auth: o login funciona, tem testes e é a parte mais sensível. Revisar a cada trimestre; migrar só se parar de receber correção de segurança. |
| Busca | PostgreSQL com **`unaccent` + `pg_trgm`** para “garcom” achar “garçom” e tolerar erro de digitação; índices medidos com `EXPLAIN`. | Motor de busca externo (Elasticsearch, Meilisearch): desnecessário para o volume de Limeira e pesa na VPS. |
| Mapa | **Proposta (decisão §13): MapLibre GL + arquivo PMTiles da região de Limeira gerado do OpenStreetMap via Protomaps**, servido como arquivo estático pela própria VPS, carregado só no clique. | Google Maps: chave, conta de cobrança e envio de dados de navegação ao Google para um mapa de uma cidade. A lista equivalente continua obrigatória nos dois casos. |
| Notificações | Caixa interna (fonte principal) + Web Push opt-in, como já existe. **Proposta (decisão §13): e-mail transacional via Amazon SES** só para eventos com prazo (você foi selecionado, relato pendente, contestação), com texto fixo e sem dado pessoal, e opção de desligar. | WhatsApp pela plataforma: o SSD proíbe, e a API oficial cobra por mensagem e exige modelos aprovados. Fica como hipótese futura, não neste plano. |
| Observabilidade | Logs estruturados em JSON no journald sem PII, com código de erro e id de correlação; health check externo (Cloudflare ou serviço gratuito de uptime) avisando por e-mail; eventos de domínio no próprio PostgreSQL para as métricas do §7. Ferramenta de erros auto-hospedada (GlitchTip) só se a VPS aguentar, ver §14. | SaaS de analytics ou de erros com dados de usuários sem aprovação. |
| Backup | **Depois do lançamento (decisão do Gio):** `pg_dump` + fotos, cifrados, num bucket S3 fora da VPS, com expiração e teste de restauração. | Backup só na mesma máquina: se a VPS cair, vai junto. |
| CI e build | **GitHub Actions** no repositório privado: lint, typecheck, testes, Playwright e `build:release` geram o pacote com SHA-256; a VPS só recebe o pacote pronto. | Compilar na VPS: Next.js consome muita memória no build e pode derrubar o site e o Conecta que dividem a máquina. |
| Segurança HTTP | Cabeçalhos **CSP**, `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy` e `Permissions-Policy` definidos no Next ou no nginx, com teste automático. Regras gratuitas de rate limit do Cloudflare em `/api/auth` e nas ações de escrita. | Afrouxar a CSP para caber um script de terceiro. |

### 8.2 Desempenho, dados e acessibilidade

**Metas de campo**, quando houver amostra suficiente: LCP ≤ 2,5 s, INP ≤ 200 ms e CLS ≤ 0,1 no percentil 75, segmentado por dispositivo. Não alegar resultados de campo com um teste de laboratório. [web.dev: Web Vitals](https://web.dev/articles/vitals). Guardrails propostos de laboratório: mesmo preset mobile, mesma conexão/dataset, três corridas com mediana, nenhuma regressão material de bundle/LCP. Meta de projeto inicial: imagem de hero de até ~150 KB na variante mobile de referência; fontes WOFF2 locais e no máximo duas famílias, um recurso variável por família onde possível; nada de vídeo autoplay. Meça total inicial por rota, tamanho de JS transferido, tarefas longas e resposta da origem; registre valores antes/depois e dispositivos. Alterar orçamento exige justificativa, não esconder bundle pesado atrás do efeito visual.

Use `next/image` com `sizes` e dimensões, fontes variáveis locais ou módulo de fontes já usado, subset Latin que inclua português, fallback e política de build reproduzível, incluindo funcionamento no AL2023. Priorize só o hero LCP efetivo, não todos os cards. Carregue mapa e componentes pesados por intenção. Preserve HTML útil sem hidratação completa. [Next.js: checklist](https://nextjs.org/docs/app/guides/production-checklist) · [React: useActionState](https://react.dev/reference/react/useActionState) · [Lighthouse](https://developer.chrome.com/docs/lighthouse).

**Acessibilidade WCAG 2.2 AA como objetivo**, sem proclamar conformidade por score. Teste zoom 200% e reflow equivalente a 320 CSS px, teclado Tab/Shift+Tab/Enter/Esc, foco não encoberto, skip link, heading order, alertas, labels persistentes e operações sem drag obrigatório. Teste daltonismo por não depender de cor. Priorize NVDA no Windows e leitor nativo mobile se disponível; diga o que não foi possível. Erro no topo e inline, foco no alvo, campo com valores preservados. [GOV.UK: erro de formulário](https://design-system.service.gov.uk/components/error-message/).

**Cache e privacidade:** assets imutáveis com hash quando apropriado; nunca cache compartilhado de auth, sessão, páginas privadas, RSC privado ou APIs com dados de usuário. Preserve `no-store` e proteções de origem, logs com dados mínimos, service worker em allowlist só para ícones, manifesto e fallback neutro. Não afrouxe políticas do Cloudflare ou desligue filtro de origem para resolver redirecionamento. Preserve o callback exatamente: `https://novomec.com.br/api/auth/callback/google`. Não grave token em HTML, query, JS cliente, logs, analytics, screenshot, ZIP ou saída da IA. Não inicialize API não aprovada, não copie sessão do navegador e não rode seed em banco ativo.

**Confiança operacional:** o navegador não é fonte de identidade ou autorização. Derive usuário da sessão no servidor, aplique autorização por rota e entidade, valide payload, preserve consentimento contextual de telefone e não exponha endereço residencial. Registre erros com códigos controlados e correlação sem PII; erros esperados sem stack ou SQL para visitante. Centralize estados e labels documentados. Qualquer alteração de sessão/identidade exige testes permitida, não listada, não verificada, sessão expirada e contas em ambos os modos fictícios. Nunca faça os dois modos na conta real de Gio só para “testar”.

### 8.3 Outras lentes e o que fica explícito

- **SEO futuro:** metadados sem exagero, Open Graph, canonical, textos em português, domínios e rotas preservados. Quando Gio liberar indexação, usar `JobPosting` somente em página individual de vaga real e elegível, com o que aparece na tela; nunca em lista, fixture, vaga fechada ou perfis. Definir política de expiração/removal e sitemap, testar Rich Results e Search Console autorizados. Não pressupor job rich results para toda diária. [Google JobPosting](https://developers.google.com/search/docs/appearance/structured-data/job-posting?hl=pt-br).
- **Eventos e monitoramento:** priorizar saúde/latência, erros da jornada, noindex e regressões de cache. Telemetria de pessoas e novos SaaS dependem de aprovação. Mantenha runbook e rollback, não emitir consultas SQL com nomes ou e-mails para provar conversão.
- **Dependências e segurança de supply chain:** `npm ci` com lockfile, revisar avisos do npm específicos e patch compatível antes de atualização, não disparar `npm audit fix --force`. Migrações pequenas e preservação de dados. Se fizer alteração ampla de infra, apresentar alternativa mínima e motivo. Se validação funcional falhar, corrige a causa no checkout e não faz bypass em produção.
- **Regras futuras:** não decidir retenção, relatórios, intervenção humana, disputas/no-show, pagamento, mudança de modo com compromissos vivos, publicação de endereços ou abertura de cadastro na revisão visual. D6/D8 continuam gates. Propostas não substituem decisões já registradas.

## 9. Onde está tudo: handoff de acesso sem segredos

| Recurso | Como usar / o que preservar |
|---|---|
| Checkout no Windows | `C:\Users\Yam\OneDrive\Desktop\Novomec` (equivale a `$HOME\OneDrive\Desktop\Novomec` quando `$HOME` for o mesmo Windows). Abra essa pasta no Claude Code local. Um Claude na nuvem não herda o filesystem ou o Chrome do Windows. Se estiver na nuvem, entregue um pacote-fonte sanitizado ou clone privado autorizado em vez de mandar o diretório inteiro. |
| Documentação canônica | `AGENTS.md`, `SSD.md`, `brainstorm.md`, `docs/PRODUCT_BLUEPRINT.md`, `docs/DECISIONS.md`, `docs/ROADMAP.md`, `docs/ACEITE_FASES.md`. Para QA: `docs/QA_ROTEIRO_NAVEGADOR.md`, `docs/QA_ROTEIRO_FASE3.md`, `docs/QA_ROTEIRO_FASE4.md`, `docs/QA_ROTEIRO_PWA.md`, `docs/QA_ROTEIRO_SEO.md`. |
| Arquivos que encontrar primeiro | `src/app/page.tsx` landing; `src/app/globals.css` tema; `src/app/entrar/` entrada; `src/app/conta/` painel e perfil; `src/app/vagas/` descoberta, gestão e detalhes; `src/app/profissionais/`, `conversas/`, `avisos/`, `compromissos/`; `src/auth.ts`, `src/domain/`, `src/server/`, `drizzle/`. Não presuma que o layout aninhado precisa mudar. |
| Site público | `https://novomec.com.br/`, `/entrar`, `/api/health`. Somente o Google de teste está liberado. Domínio www redireciona para o principal. Não remover `noindex`, reativar demo, copiar fotos ou testar dados reais. Não acessar nem alterar `conecta.novomec.com.br`. |
| AWS usada pelo projeto | VPS existente `vps-lab-projetos`, EC2 `i-002555097376d3a48`, região `us-east-2`, Amazon Linux 2023 x86_64, Node 24 e PostgreSQL 16. Último IP observado `18.226.9.67`, sujeito a mudança; conferir no console da conta autorizada antes de uso. SSH `ec2-user`, porta 22 hoje. A tarefa de redesign não exige SSH nem console. |
| Entrada e processos existentes | Túnel Cloudflare dedicado `novomec-aws` → `nginx-novomec.service` no loopback 3183 → `freelimeira-public.service` no loopback 3182. Conector `cloudflared-novomec.service`. Prévia técnica independente em 3181 (`freelimeira-native.service`). PostgreSQL local. Não alterar os registros DNS, tokens ou o túnel do Conecta, nem abrir portas públicas. |
| Primeiro acesso em produção | Código versionado em `/opt/freelimeira-public/releases`; `/opt/freelimeira-public/current` aponta para a versão ativa. Banco separado `freelimeira_public`. Release conhecida em 11/12: `first-access-20261211-1931` com migração de modo exclusivo, OAuth restrito e callback verificado. Confirme `current` e a saúde na hora se o operador autorizar. |
| Runbooks | `deploy/linux/native/FIRST-ACCESS.md`, `FIRST-ACCESS-TUNNEL.md`, `POST-DEPLOY.md`, `GOOGLE-FIRST-TEST.md`, `ACCOUNT-MODE.md` e `RUNBOOK.md`. Não execute automaticamente um script escrito para a prévia contra produção. Alguns testes de ingress pressupõem Google **desligado**; não desligue a produção para satisfazer uma asserção. Para testar esse cenário use fixture, ou atualize a sonda para o modo atual e valide antes. |
| Acesso não secreto | Nome de host, domínio, região, usuário e paths acima são orientação. Não foi necessário transferir segredos para fazer o planejamento. Em outra máquina, Gio autoriza os acessos diretamente nessa ferramenta ou por uma sessão SSH aprovada. Conta cloud não recebe a chave do Windows nem as cookies do Chrome. |

**Não há “todos os tokens” neste documento, de propósito.** Jamais leia, mostre, envie, anexe, cole ou mova `.env.local`, `client_secret_*.json`, credencial OAuth, token Cloudflare, conteúdo de chave SSH, cookies, senhas, códigos MFA, dados de usuários ou o arquivo de ambiente real da VPS. Nem como “contexto pro Claude”, nem para fabricar fixtures. A pasta tem arquivos pessoais e materiais de outros projetos; não faça `zip` dela. O empacotamento allowlistado já existe, e deve ser validado antes de compartilhar. Se você precisar renomear algum arquivo secreto fora do app ou rever sua localização, isso é operação separada e precisa de Gio.

**SSH operacional, apenas autorizado posteriormente:** use a chave **já configurada** no ambiente aprovado, por agente SSH ou referência ao arquivo local, sem abrir seu conteúdo. Verifique a chave pública do host com o runbook/console autorizado; nunca use `StrictHostKeyChecking=no`. Um comando somente leitura de exemplo, com alias que o operador deve resolver explicitamente:

```powershell
# Somente após autorização operacional e com host key verificada.
$hostAlias = 'alias-ssh-aprovado'  # Substitua pelo alias já validado pelo operador.
ssh -o BatchMode=yes -o StrictHostKeyChecking=yes $hostAlias 'systemctl is-active freelimeira-public.service nginx-novomec.service cloudflared-novomec.service'
```

Se não houver alias/agent/ACL próprio e suficiente, a alternativa é **entregar o pacote sanitizado com SHA para Gio ou WALL-E fazerem o deploy**. Não transfira a identidade do operador nem reaproveite credencial antiga; só use credenciais delegadas com escopo mínimo quando o operador as conceder, e nunca num Markdown.


No Windows que já tem o acesso, a chave operacional costuma estar referenciada em `$HOME\.ssh\aws-projetos-lab.pem`. **O caminho não é a chave.** Se o operador aprovar SSH e confirmar que o endereço ainda é o da instância certa e que a chave do host já está fixada no arquivo de hosts confiável, o equivalente direto é:

```powershell
# Leitura apenas, após verificar endereço e identidade no console autorizado.
ssh -i "$HOME\.ssh\aws-projetos-lab.pem" -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=yes ec2-user@18.226.9.67 'systemctl is-active freelimeira-public.service nginx-novomec.service cloudflared-novomec.service'
```

Caso a confiança esteja em um arquivo de known_hosts separado, o operador indica seu caminho local com `UserKnownHostsFile`. Se o SSH pedir para aceitar uma chave desconhecida ou alterada, não aceite automaticamente. Se houver autenticação manual, use o console ou a sessão aprovada, não solicite valor secreto no chat.

### 9.1 Primeira execução no Windows

```powershell
Set-Location -LiteralPath "$HOME\OneDrive\Desktop\Novomec"
Get-Location
node --version
npm --version
# Se houver checkout Git acessível e verificado:
git status --short
Get-Content -LiteralPath .\package.json
# Com ferramenta e credenciais apropriadas no ambiente, inicie Claude Code na pasta.
claude
```

Se Git não estiver acessível na sua sessão, investigue as permissões sem criar outro repositório por cima, sem reset, sem ignorar alterações locais e sem sobrescrever autoria. Esta auditoria confirmou a pasta e os arquivos, mas não conseguiu verificar o estado da árvore Git da sessão. Confirme se o executável `claude` está disponível; a entrega não instala a ferramenta nem escolhe modelo na conta por você.

Antes de `db:setup`, `db:migrate`, `db:seed` ou fixtures: leia o script associado e confirme **host loopback + banco descartável**, de preferência com cópia de trabalho isolada, sem herdar `.env.local` opaco. Use `.env.example` para entender **nomes**, não para completar segredos. Crie credenciais locais sintéticas diferentes. Com lockfile verificado, `npm ci`; depois rode `npm run lint`, `npm run typecheck`, `npm test` e `npm run build:qa`. `npm run dev` usa localhost e porta padrão da configuração se estiver livre. Não acessar dados reais para preencher a tela. Primeiro confira a existência do script no `package.json` e seu ambiente; os docs antigos listam comandos propostos que nem sempre existem. Se rodar isolamento com mocks de Google/CEP, use o harness da repo e identidades fictícias, nunca simule login em produção.

## 10. Critérios de aceite e protocolo de teste

| ID | Cenário essencial | Passa quando |
|---|---|---|
| LP-01 | Home 320/360/390/768/1024/1440, com teclado, zoom e rede lenta | H1 único, promessa e CTA claros, sem scroll horizontal, foco não fica sob header/barra, CTAs reais e imagem não bloquear renderização. |
| AUTH-01 | Seleção do modo | Form não aceita nenhum/ambos. Escolha por teclado funcional com radio; servidor rejeita valores inválidos. Conta de retorno mantém modo. |
| AUTH-02 | Primeiro login protegido | Em mock OIDC, conta permitida (e-mail verificado e vínculo correto) entra e sai; fora da lista ou sem verificação não produz usuário, vínculo ou sessão. Em produção, confirmar real apenas com conta de teste autorizada e sem registrar dados de identidade. |
| WRK-01 | Profissional | Busca → filtro → detalhe → interesse → acompanhamento → seleção → confirmação com termos congelados. Preserva estado no voltar; má conexão retorna erro verdadeiro; não consegue publicar sem papel. |
| HIR-01 | Contratante | Ação inicial → perfil mínimo → publicar → ver candidatura → selecionar → acompanhar aceite. Não consegue executar ação de trabalhador pela URL/POST. Repetições e concorrência não geram dois compromissos. |
| TST-01 | Estados e privacidade | Carregando, vazio, erro, encerrado, vencido, offline, limitação e falta de acesso têm estado textual, ação útil e não expõem terceiros. Dois bloqueios não revelam contato. |
| PERF-01 | Acesso, rede e peso | Fluxos críticos ficam navegáveis em Android Chrome, iOS Safari/desktop quando disponíveis; reportar os não testados. Capturas 360/1440 e pares de contraste. Teste automático + teclado manual + leitor de tela + movimento reduzido. |
| OPS-01 | Preview e release | Build standalone reproduzível, SHA igual ao reportado, arquivo sanitizado sem segredos, demo indisponível em produção, health, sitemap/noindex e compatibilidade de migração antes de mudança pública. |
| OPS-02 | Proteção após publicação (se autorizada) | Domínio canonical, www, OAuth/401 conforme contrato, health e app continuam, Conecta preservado, nenhum redirect indevido, captura pública sem PII e rollback exercitado em preview. |

**QA de entrega:** rode `npm run verify:profiles`, `verify:vacancies`, `verify:discovery`, `verify:commitments`, `verify:conversations`, `verify:pwa` e `verify:seo` quando o roteiro exigir e só com ambiente isolado; use os scripts de navegador existentes como ponto de partida (`scripts/verify-browser-qa.mjs`, `scripts/verify-domain-auth.mjs`, `scripts/verify-tunnel-ingress.mjs`) conforme o runbook. Testes locais em dois papéis fictícios não equivalem a dois logins reais. Checkbox de aceite marca só o que foi efetivamente testado. Inclua comando, ambiente, status, uma evidência e restrição. Para auditoria visual, capture vazio/erro/cheio com normalidade e preferências reduzidas, sem esconder falhas fora do frame.

## 11. Plano de entrega: o que Claude pode fazer sem travar

**[Rev. 2] Ordem nova:** 0 → A → B → C → T → L → O → D → piloto → E. Os recortes T, L e O são novos. O que exige o Gio fora do código está marcado com 👤.

| Recorte | Implementar agora | Entrega e gate |
|---|---|---|
| **0 · Higiene [Rev. 2]** | 👤 Rotacionar o client secret no Google Cloud e apagar o antigo. 👤 Mover `.env.local` e o JSON do Google para fora do OneDrive (por exemplo `%LOCALAPPDATA%\Novomec\secrets`, onde já ficam o banco e as fotos) e ajustar o carregamento. Mover arquivos pessoais (`Projetos/`, `.xlsx`, `.docx`, `LP*`, `.winmd`) para outra pasta. Ampliar o `.gitignore` (`.playwright-mcp/`, `.superpowers/`). Primeiro commit limpo; 👤 criar repositório **privado** no GitHub e ligar; CI com lint, typecheck, testes e build. Combinar com o WALL-E: um agente escreve por vez, cada um no seu branch. Idealmente, 👤 mover o projeto inteiro para fora do OneDrive (por exemplo `C:\dev\Novomec`), já que o Git passa a ser o backup do código. | Varredura de segredos (gitleaks ou equivalente) limpa antes do primeiro push; CI verde; login Google local funcionando com o segredo novo. |
| A · Landing e sistema visual | Baseline, tokens, header/hero, cartões e copy, estados acessíveis. Estrutura pública com foco em primeira ação e sem alterar regra/rotas. | Preview A em 360/1440, contraste e tempos antes/depois. Se CTA “Ver vagas” divergir do SSD, mantenha no protótipo e marque para aprovação; produção fica intacta. |
| B · Entrada e primeira tela | Navegação responsiva por modo, rotas existentes, painel por próxima ação, perfis mínimos. | Duas sessões fictícias, uma por modo. Provar exclusividade e retorno com modo salvo. |
| C · Fluxos principais | Busca/detalhe/filtros, publicação com revisão, interesses/candidaturas e compromisso; polir avisos e conversas sem ampliar permissões. | Matriz de estados, testes de domínio/integrados, revisão em mobile. Cobrir concorrência e controle de acesso no servidor. |
| **T · Confiança pós-turno [Rev. 2]** | Relatos cegos dos dois lados, revelação, contestação, cancelamento em cima da hora (se aprovado), contagens no perfil e no cartão do candidato, nota D4 versionada entrando na ordenação. Fluxo no §6.4. | 👤 Decisões do §13 aprovadas antes de começar. Testes de domínio de todas as regras, jornada Playwright completa (publicar → selecionar → aceitar → relatar → revelar → contestar), recálculo determinístico. |
| **L · Conta, privacidade, admin e Pix [Rev. 2]** | `/privacidade`, `/termos`, aceite versionado, excluir conta com anonimização, baixar meus dados, denúncias, `/admin` com trilha, `/apoie` com Pix estático. Fluxo no §6.5. | 👤 Texto jurídico revisado, prazos de retenção e chave Pix definidos. Teste de exclusão mostrando que a outra parte mantém o histórico anonimizado; admin negado para conta comum por URL e por POST. |
| **O · Operação [Rev. 2]** | Cabeçalhos de segurança, rate limit restante (foto, CEP, login, denúncia), logs estruturados com teto de tamanho, limpeza de versões antigas no deploy, uptime externo, e-mail transacional se aprovado, mapa MapLibre se aprovado. Backup e disco ficam para a fase pós-lançamento (§14). | 👤 Autorização para SES, se aprovado. Deploy e rollback exercitados na prévia. |
| D · Acabamento e entrega | Medidas de campo/lab conforme base, auditoria de acessibilidade, arquivo de decisão, plano de rollback, empacotamento. | Checklist e pacote sanitizado + SHA. Somente depois de revisão do Gio pedir autorização de mudança pública. |
| **Piloto [Rev. 2]** | 👤 Abrir o login para 5 a 10 estabelecimentos e os profissionais que eles trouxerem, em Limeira, duas ou três funções. Acompanhar as métricas do §7 semanalmente. | Só depois de 0, T, L e O no ar. Sem tráfego pago. |
| E · Expansão, não incluída | Salvar busca, modelos de vaga, alertas reais, SEO indexável com páginas por função e cidade, verificação de telefone por código, outras cidades e monetização. **[Rev. 2]** “Confiança pós-turno” saiu daqui e virou o recorte T; o mapa virou opção no recorte O. | Cada item precisa de demanda comprovada, política e aceite. Não esconder como parte de “refatoração”. |

**Abertura do trabalho (primeiro checkpoint):** confirmação de caminho e versão do checkout (ou razão verificável de falta de acesso), lista das rotas afetadas, capturas do estado inicial nas duas larguras, limites do ambiente, esboço de layout antes do código e lista de arquivos que vão mudar. **Handoff final:** resumo em uma página, link local exato, capturas antes/depois, testes e contagens, divergências/decisões registradas, limitações, arquivo de release e SHA se empacotado. Não peça opinião sobre cada ícone: quando precisar de decisão, apresente duas opções, escolha recomendada e consequência.

**Se Gio aprovar deploy em outro momento:** prepare package allowlistado com `npm run package:linux` conforme CLI do script e runbook; confira SHA-256 fora da origem, verifique conteúdo sem segredos/fixtures e valide de novo no Linux. Faça backup de banco e armazenamento, confirme capacidade, classifique compatibilidade da migração e do artefato anterior. Passe por ambiente isolado antes de tocar árvore ativa. No primeiro acesso já publicado, use runbook nativo da unidade certa, troca reversível, health local e externo; não altere token, Cloudflare, DNS, Google ou serviços vizinhos se a alteração for só UI. Clique/ação irreversível, ajuste de público/Google ou tratamento de dados reais sempre pede escopo explícito. Não reinicie a VPS para trocar UI.

## 12. Prompt inicial colável

> **[Rev. 2]** Leia este Renovação.md (incluindo a seção “O que mudei e por quê” e as decisões do §13) e as fontes canônicas do projeto antes de editar. Faça a renovação do Freela Limeira no checkout local existente, primeiro em preview com dados fictícios. Comece pela Fase 0 (higiene, Git e CI), depois A: fundação visual e landing. Em seguida, faça B e C em mudanças verificáveis, e então T, L e O conforme as decisões aprovadas, mantendo sign-in Google restrito, um único modo por conta, termos congelados e permissões no servidor. Entregue primeiro um protótipo a 360 e 1440 px, depois evidência de cada jornada. Use a stack instalada e justifique dependências. Não copie segredos, não faça deploy/commit/push, não altere DNS nem Conecta e não abra o cadastro. Trabalhe de forma autônoma nas mudanças reversíveis; se uma decisão afetar regras, dados reais ou produção, explique a melhor opção e peça aceite só naquele ponto. Ao concluir, diga o que eu consigo abrir agora, o que passou nos testes, o que não foi verificado e o que depende de mim.

### Referências adicionais

- [W3C: WCAG 2.2](https://www.w3.org/TR/WCAG22/) — requisitos normativos, distinção entre mínimo e alvo confortável.
- [Apple: sidebars](https://developer.apple.com/design/human-interface-guidelines/sidebars) — composição quando há espaço; a implementação continua web.
- [GOV.UK: task list](https://design-system.service.gov.uk/components/task-list/) — próximos passos de um serviço complexo, sem reinventar navegação.
- [Next.js: metadata e OG](https://nextjs.org/docs/app/getting-started/metadata-and-og-images) — mantenha configuração no App Router; elegibilidade de indexação é decisão separada.
- [React: useOptimistic](https://react.dev/reference/react/useOptimistic) — ferramenta para feedback reversível, não prova de compromisso confirmado.
- [Google: público do app OAuth](https://support.google.com/cloud/answer/15549945) — não usar o rótulo Testing como única barreira para escopos básicos.
- [Claude Code: configuração e permissões](https://code.claude.com/docs/en/settings) — configure o ambiente e as ferramentas localmente. Não use modo de ignorar toda permissão para fugir de aprovação.

**O teste decisivo da renovação:** em um celular comum, sem conhecer o sistema, alguém deve conseguir dizer “entendi a diária, o que acontece se eu clicar e como vejo se deu certo”. Do outro lado, quem contrata deve conseguir publicar, conferir quem se interessou e distinguir seleção de compromisso confirmado. A interface ganhou quando fica mais fácil fazer isso, não quando fica mais difícil enxergar onde clicar.


## 13. [Rev. 2] Decisões que dependem do Gio

Cada item tem a minha recomendação. Nenhum entra no código sem aceite registrado em `docs/DECISIONS.md`.

**Aceite registrado em 13/12/2026:** segundo o coordenador do projeto, Giovani aceitou R1–R13 com as recomendações abaixo ao responder “Siga com o plano” em 11/12/2026, às 20:09 UTC. R2–R6 estão detalhadas em `docs/DECISIONS.md`.

| # | Decisão | Minha recomendação | Alternativa |
|---|---|---|---|
| R1 | Ordem do plano | Fase 0 primeiro, depois A → B → C → T → L → O → D → piloto. | Manter a ordem da versão 1 (A primeiro) e deixar confiança para depois do piloto. |
| R2 | Confiança pós-turno antes do piloto | Sim, recorte T com o fluxo do §6.4. | Piloto só com seleção e aceite, sem histórico. |
| R3 | Janela do relato | Abre 2 h após o término congelado, fica aberta 7 dias. | Abrir no término; janela de 3 ou 14 dias. |
| R4 | Contestação | Até 7 dias após a revelação; relato contestado sai do cálculo até decisão humana. | Sem contestação no piloto (só denúncia). |
| R5 | Cancelamento em cima da hora (muda a D2) | Menos de 12 h antes do início conta como “avisou que não iria” para quem cancelou, nos dois lados. | Manter a D2: cancelamento antes do início nunca conta. |
| R6 | Nota no ranking | Só a partir de 3 relatos elegíveis de contrapartes diferentes; contagens aparecem desde o primeiro. | Usar a nota D4 desde o primeiro relato. |
| R7 | Mapa | Trocar Google Maps por MapLibre + Protomaps servido pela VPS. | Manter Google Maps (exige chave de produção, conta de cobrança e Map ID). |
| R8 | E-mail transacional | Amazon SES só para avisos com prazo, texto fixo, com opção de desligar. | Só caixa interna e Web Push. |
| R9 | Stack | Divergências do §8.1 registradas (sem shadcn/Tailwind/Three.js; com Zod, Playwright, Lucide, axe). | Seguir o SSD §2 à risca. |
| R10 | Retenção | Conta excluída: dados pessoais apagados em até 30 dias; compromissos e relatos anonimizados mantidos; auditoria de moderação por 6 meses; backups expiram em 30 dias. | Outros prazos definidos com orientação jurídica. |
| R11 | Chave Pix de apoio | Chave aleatória (ou CNPJ, se existir). | CPF ou telefone, que expõem dado pessoal do Gio. |
| R12 | Nome público | Escolher um e alinhar SSD, landing e e-mails: **Freela Limeira** (mais curto, já na landing) ou **Freelancer Limeira** (SSD). | Manter os dois como hoje. |
| R13 | Pasta do projeto | Sair do OneDrive para uma pasta local com Git + GitHub privado. | Ficar no OneDrive, só com segredos movidos para fora. |

## 14. [Rev. 2] Hardware da VPS e o que depende dele

**Informado pelo Gio em 11/12/2026:** EC2 **m7i-flex.large**, com 2 vCPUs e 7,6 GiB de RAM visíveis no Linux, e **disco de 20 GiB** (5,3 GiB em uso e cerca de 15 GiB livres na checagem). Amazon Linux 2023, Node 24 e PostgreSQL 16. Rodam ali o Novomec (produção na 3182, prévia na 3181), nginx e cloudflared. **O Conecta Escola não roda nessa EC2**: fica no servidor local, com túnel Cloudflare separado.

**Decisão do Gio (11/12/2026):** primeiro colocar a aplicação nova no ar, validar, aprovar e receber os usuários; depois avaliar o uso de recursos do servidor. **Backup estruturado e aumento de disco ficam para depois do lançamento.** Memória e CPU sobram para Limeira; o disco é o ponto a observar.

### 14.1 Agora, antes do lançamento (custo zero, sem infraestrutura nova)

| Recurso | Escolha | Motivo |
|---|---|---|
| Build | **Só no CI (GitHub Actions).** A VPS recebe o pacote pronto com SHA-256. | Não gastar disco nem CPU de produção compilando. |
| Versões antigas do app | Manter a atual e **as 2 anteriores** para rollback; o script de deploy apaga as demais depois do health check. | Versões acumuladas são o jeito mais comum de encher 20 GiB sem perceber. |
| Logs | journald com `SystemMaxUse=500M`; logrotate do nginx com 7 a 14 dias, comprimido. | Teto fixo, para log não derrubar o banco por falta de disco. |
| PostgreSQL | Configuração atual; ajustar `shared_buffers` e afins só depois de medir o uso real. | Seguir a decisão de lançar e medir primeiro. |
| Prévia (3181) | Pode continuar no ar. Conferir que usa banco e pasta de fotos próprios, separados da produção. | Isolamento entre prévia e produção. |
| Ferramenta de erros e analytics | Logs estruturados, uptime externo gratuito e eventos de domínio no próprio PostgreSQL (§7). Sem GlitchTip nem Umami por enquanto. | Nada que ocupe disco ou exija serviço novo. |
| Mapa próprio (PMTiles da região) | Possível, se R7 for aprovada: arquivo estático de poucos MB servido pelo nginx. | Peso desprezível. |

### 14.2 Depois do lançamento, com uso real

Quando o Gio decidir, nesta ordem:
1. **Medir** separadamente o espaço do PostgreSQL (bancos e WAL), das fotos, dos logs e das versões antigas do app, e acompanhar CPU e memória no CloudWatch básico.
2. **Backup:** a cópia no disco da VPS é só temporária; a de recuperação fica fora da VPS (bucket S3 em outra região, com expiração), com **restauração testada**.
3. **Disco:** aumentar o volume EBS se a medição pedir; ajustar limites do banco e retenção com os números reais.
4. **Observabilidade extra** (GlitchTip, Umami) só se a medição mostrar folga.

**Registro de risco (uma vez, sem reabrir a decisão):** até o passo 2, uma falha do disco ou da instância perde os dados dos usuários, inclusive o histórico de confiança. Se o Gio quiser uma rede de segurança mínima no lançamento sem mudar a decisão, a opção mais barata é ativar **snapshots automáticos do volume EBS pelo Data Lifecycle Manager** (alguns centavos por mês, sem script nem serviço novo na VPS). Fica como sugestão, não como portão.
