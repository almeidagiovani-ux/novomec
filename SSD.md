# SSD.md — Freelancer Limeira
## Software Specification Document — fonte única de verdade do produto

**Produto:** Freelancer Limeira  
**Domínio/projeto local:** Novomec / novomec.com.br  
**Status:** especificação obrigatória para desenvolvimento  
**Última atualização:** 11/12/2026 — Web Push opt-in e SEO técnico local  
**Regra central:** nenhuma tela, componente, biblioteca ou fluxo pode divergir deste documento sem decisão registrada e aprovada por Giovani.

---

## 1. Visão do produto

O Freelancer Limeira conecta trabalhadores freelancer e contratantes de Limeira e região, inicialmente bares, restaurantes, buffets, eventos, casas noturnas, alimentação e entretenimento.

A promessa é verificável:

> Encontre quem comparece. Trabalhe para quem paga.

O produto indica pessoas por função, disponibilidade, bairro/cidade e histórico bilateral confirmado. Ele não promete emprego, falta zero, pagamento garantido ou risco zero.

### Princípios inegociáveis

1. Confiança vem de histórico confirmado, não de texto livre ou promessa.
2. A conversa pode sair para o WhatsApp; a plataforma não prende pagamento nem conversa.
3. Telefone só aparece com autorização explícita, no contexto certo e de forma revogável.
4. Nenhuma reputação nasce de serviço não confirmado.
5. Simplicidade para quem está no celular, com pressa e pouca paciência para formulário.
6. Visual premium não pode custar velocidade, acessibilidade ou clareza.
7. Toda exceção precisa de estado claro, responsável e próximo passo.

---

## 2. Stack obrigatória

### Base

- Next.js App Router, versão estável mais recente compatível com o projeto.
- React + TypeScript estrito.
- Tailwind CSS.
- PostgreSQL.
- Drizzle ORM e migrações versionadas.
- Auth.js com login Google e sessão revogável.
- Zod para validação compartilhada entre cliente e servidor.
- React Hook Form para formulários complexos.
- TanStack Query apenas onde houver estado remoto interativo real; Server Components e Server Actions são o padrão.

### Interface

- shadcn/ui como base de componentes acessíveis, customizados pelo design system do produto; proibido visual genérico sem customização.
- Radix UI por baixo dos componentes interativos.
- Lucide para ícones; proibido emoji como ícone de interface.
- Motion for React para microinterações e transições de estado.
- Sonner para toasts.
- Vaul para drawers mobile quando o padrão fizer sentido.
- Embla apenas se houver carrossel real e necessário.

### Visual avançado

- Three.js / React Three Fiber permitido somente em uma cena hero leve, decorativa e com fallback estático.
- WebGL nunca pode bloquear conteúdo, CTA, login ou navegação.
- Respeitar `prefers-reduced-motion`, economia de dados e aparelhos fracos.
- Proibido WebGL em telas operacionais, formulários, listas e fluxos de contratação.

### Qualidade

- Vitest para domínio e unidade.
- Testing Library para componentes críticos.
- Playwright para fluxos ponta a ponta e capturas de regressão visual.
- ESLint, Prettier e TypeScript sem erros.
- Lighthouse CI ou medição equivalente nas rotas públicas principais.

### Proibições

- Nenhuma biblioteca nova sem justificativa registrada.
- Nenhum LLM decidindo identidade, permissão, ranking ou confiabilidade.
- Nenhuma API não oficial de WhatsApp, automação de disparo, raspagem ou importação de membros de grupo.
- Nenhum dado real em seed, teste ou captura.

---

## 3. Identidade visual

### Direção

Premium, humana e local. Referência de qualidade: produtos de consumo bem acabados, sem estética genérica de dashboard SaaS, sem gradiente roxo, sem neon e sem cara de template.

### Paleta

- Fundo principal: off-white quente `#FAF7F0`.
- Superfície: branco quente `#FFFFFF`.
- Verde-garrafa: `#123B2A`.
- Verde de ação: `#176B4A`.
- Âmbar discreto: `#D99A2B`.
- Grafite: `#20241F`.
- Texto secundário: `#5C665E`.
- Borda: `#E4DED2`.
- Erro: `#B42318`.
- Sucesso: `#16794C`.

### Tipografia

- Títulos: Sora.
- Interface e texto: Inter.
- Escala fluida, line-height confortável e no máximo dois pesos por tela.

### Forma e profundidade

- Cartões claros, bordas suaves e sombra curta.
- Raio principal de 16px; botões de 12px; chips totalmente arredondados.
- Botões grandes, alvo mínimo de 44px.
- Fotos reais de pessoas trabalhando; proibido banco de imagem genérico com sorriso corporativo.
- Espaçamento em grade de 4px, com respiro generoso no mobile.

### Movimento

- Transições de 150–250ms.
- Entrada de conteúdo discreta, sem salto de layout.
- Skeleton apenas quando houver espera real.
- Toda animação precisa ter alternativa com movimento reduzido.

---

## 4. Experiência e arquitetura de informação

### Landing page pública

Objetivo único: conversão para **Entre agora**.

Estrutura:

1. Topo simples: marca e CTA.
2. Hero: problema, solução e CTA central.
3. Como funciona em três passos.
4. Autoridade pelo método: **Compareceu · Pagou · Era como combinado**.
5. CTA final repetido.

Sem formulário na landing, sem prova social inventada, sem números fictícios e sem texto longo.

### Áreas autenticadas

- Início personalizado por modo ativo.
- Vagas.
- Pessoas indicadas.
- Conversas/interesses.
- Compromissos.
- Avaliações pendentes.
- Perfil e disponibilidade.
- Configurações e privacidade.

Navegação mobile inferior com no máximo cinco destinos. Desktop com navegação lateral ou superior consistente.

---

## 5. Funcionalidades completas

### Conta e modos

- Login somente Google.
- Cada conta ativa usa exatamente um modo, trabalhador ou contratante. A escolha no Google inicia a conta nova ou pendente. O retorno preserva o modo salvo.
- A edição explícita do perfil substitui o modo ativo e preserva os dados anteriores. O efeito de uma troca sobre itens em andamento aguarda decisão de produto. Uma conta legada com os dois modos requer resolução aprovada antes de migrar.
- Onboarding curto, progressivo e retomável.
- Perfil estruturado, sem upload de currículo.
- Foto com validação de conteúdo, reprocessamento, remoção de EXIF, máximo de 5 MB e 1024px.

### Trabalhador

- Funções pré-cadastradas sem limite.
- Nível por função: iniciante, intermediário ou experiente.
- Disponibilidade recorrente, inclusive travessia da meia-noite.
- Exceções datadas.
- Bairro/cidade.
- Linha de perfil montada a partir dos campos estruturados.

### Contratante

- Estabelecimento principal.
- Criação de vaga diária ou fixa.
- Capacidade da vaga no modelo, interface inicial fixa em 1.
- Estados da vaga: aberta, cancelada e expirada nas fases iniciais.

### Descoberta e indicação

- Lista e detalhe públicos quando apropriado.
- Filtros por função, disponibilidade, bairro/cidade e tipo de vaga.
- Indicações explicadas: cada recomendação mostra os sinais usados.
- Reputação neutra para quem ainda não tem histórico; proibido inventar nota.
- Reserva de exposição para perfis novos compatíveis, sem esconder o critério.

#### Mapa de estabelecimentos — decisão aprovada por Giovani

- O mapa usa Google Maps real e permanece sincronizado com uma lista acessível equivalente.
- **Vagas abertas agora** inclui somente vagas com status aberta e prazo vigente.
- **Costumam contratar** inclui um estabelecimento com pelo menos três vagas distintas publicadas na plataforma dentro da janela móvel dos últimos 90 dias, contados pela data de publicação; o instante exato do limite de 90 dias é incluído e datas futuras são excluídas. Uma vaga publicada conta mesmo se depois foi cancelada ou expirou. A regra independe de haver uma vaga aberta agora.
- As duas condições são independentes: um lugar pode aparecer nos dois grupos. A interface diferencia os grupos por rótulo além da cor.
- Mostrar somente localização pública e autorizada do estabelecimento. Nunca usar nem expor endereço residencial de perfil.
- A localização do mapa vem de coordenadas comerciais informadas pelo contratante, em conjunto, com validação de latitude e longitude. Só podem ser salvas quando o contratante autorizar explicitamente a publicação do local comercial da vaga; sem consentimento, não entram no mapa. Não usar GPS do trabalhador nem solicitar GPS do visitante nesta etapa; manter Limeira como centro. Não geocodificar endereço sem decisão aprovada.
- A camada aberta e a recorrente são filtráveis separadamente; uma vaga aberta também pode pertencer ao histórico recorrente.
- Uma Demo Key sem custo foi autorizada para um teste temporário em loopback com dados fictícios; o WALL-E confirmou cartografia Google, marcadores e sincronização com a lista. O processo temporário foi encerrado. Não há chave ou Map ID de produção configurados, nem autorização de cobrança. Na prévia sem configuração, apresentar a lista disponível e indicar claramente que o mapa não está configurado; não desenhar mapa falso. Carregar a API somente após ação explícita.

### Interesse, conversa e compromisso

- Interesse explícito dos dois lados.
- Uma conversa pode ser solicitada somente dentro de uma candidatura existente e ativa ou selecionada. O contratante legítimo da vaga ou o trabalhador da candidatura pode iniciar a solicitação; apenas a contraparte pode aceitar ou recusar.
- Cada candidatura admite um único registro de conversa nesta etapa. Solicitação, aceite, recusa e encerramento guardam estado, autor e data em histórico auditável. Qualquer participante pode encerrar uma conversa aceita. Recusa e encerramento são terminais nesta etapa; não há reabertura.
- Conversa tem estado próprio e não é criada automaticamente por interesse, seleção ou aceite de compromisso. Solicitar não significa consentimento da contraparte; só o aceite explícito grava a aceitação. Nenhum desses estados altera a candidatura ou os termos do compromisso.
- Mensagens internas só podem ser enviadas por uma das duas partes enquanto a conversa estiver aceita e aberta e não existir bloqueio entre a dupla. Uma conversa encerrada preserva as mensagens anteriores para consulta e fica somente leitura; conversa solicitada ou recusada não aceita mensagens.
- O chat desta etapa aceita somente texto simples, até 2.000 caracteres por mensagem, sem anexos ou formatação. O histórico usa cursor, em páginas de até 30 mensagens; a caixa de entrada retorna no máximo 50 conversas por vez. Há limite técnico provisório de 20 envios por participante por conversa a cada minuto, sujeito a revisão antes do piloto.
- Mensagem é privada às duas partes daquela candidatura e nunca aparece em busca, página pública ou SEO. O servidor confere sessão, modo ativo, participação, estado e bloqueio em cada envio. O conteúdo não entra em logs nem na trilha de auditoria de estado.
- Um participante pode bloquear o envio entre a dupla a partir de uma conversa aceita. O bloqueio impede mensagens nas conversas presentes e futuras entre essas contas, preserva as mensagens anteriores e não encerra nem altera candidatura ou compromisso. A política de desbloqueio ainda precisa de decisão; não há ação de desbloquear nesta etapa.
- Mensagens internas não liberam telefone, e-mail de login ou WhatsApp. A autorização de contato permanece separada e revogável conforme a regra de privacidade; esta etapa não implementa telefone, códigos ou envio por WhatsApp.
- Seleção e aceite bilateral antes de compromisso.
- O contratante seleciona uma candidatura ativa e a vaga fica fechada para novas candidaturas; a seleção cria uma proposta pendente de aceite.
- Só a pessoa selecionada pode aceitar a proposta antes do início. O compromisso fica confirmado após os dois registros.
- Congelar na proposta versão, data, horário, local autorizado, função e valor do período acordado; registrar seleção e aceite em histórico auditável.
- Vaga fixa cobre somente o primeiro período acordado.
- Qualquer participante pode cancelar antes do início agendado; o servidor calcula o limite pelo horário de início congelado. Registrar quem cancelou e quando, sem afetar reputação. O compromisso cancelado permanece no histórico e não reabre automaticamente a vaga.
- Depois do início, não registrar ausência ou desistência como cancelamento pré-início. A ocorrência pertence ao fluxo futuro de avaliação/contestação; evidências, prazos e tratamento ainda precisam de decisão antes da implementação.

### Telefone e WhatsApp

- Telefone somente com autorização explícita do titular.
- Para esta etapa, “conversa aceita” significa conversa aceita e ainda aberta; “compromisso aceito” significa compromisso confirmado pelos dois lados. Solicitação de conversa, seleção de candidatura e proposta aguardando aceite não habilitam exibição.
- A autorização é independente de candidatura, seleção, compromisso e mensagens; deve ser concedida separadamente para cada conversa ou compromisso.
- Revogável para exibições futuras.
- Nunca em listagem, busca, página pública, log, notificação ou SEO.
- Confirmação por códigos manuais de seis dígitos, validade de 10 minutos, uso único e limite de tentativas.
- A plataforma nunca envia mensagem por WhatsApp.

**Estado do recorte local:** a pessoa pode declarar um número, guardado normalizado e cifrado, e autorizar ou revogar sua exibição em um contexto elegível. A verificação por código, a confirmação bilateral do número, disputas e qualquer regra para exibição após o horário do compromisso ainda não foram implementadas ou decididas. Até uma decisão específica, o código usa o estado de conversa aberta/aceita ou compromisso confirmado como limite de elegibilidade; não presume que o titular confirmou a identidade do número.

### Reputação

- Avaliações cegas dos dois lados.
- Revelação quando ambos avaliarem ou sete dias após ambos poderem avaliar.
- Confiabilidade determinística, auditável e explicável por atuação e função.
- Pagamento com vencimento posterior só fica elegível no vencimento.
- Serviço não confirmado não gera reputação.

### Notificações e PWA

- Caixa de entrada interna autenticada para avisos de candidatura, transições de conversa, nova mensagem e transições de compromisso já registradas pela plataforma. O aviso de mensagem é genérico e nunca inclui o texto.
- Persistir destinatário, evento de origem, data e estado de leitura; deduplicar pelo evento e limitar cada consulta às atualizações mais recentes. Só o destinatário pode consultar e alterar seu estado de leitura.
- Avisos usam texto fixo e rotas internas protegidas; não expõem telefone, e-mail, endereço, conteúdo privado ou texto livre da vaga. A caixa interna funciona sem Web Push.
- Web Push começa desligado e só pede permissão após clique explícito do titular. A inscrição é por dispositivo, vinculada à sessão autenticada, revogável e guardada cifrada; a aplicação guarda um hash do endpoint para localizar a inscrição, nunca o endpoint em claro.
- Inscrição e fila de entrega ficam indisponíveis fora de produção ou sem configuração completa e explícita. Push usa apenas avisos já persistidos para candidatura, transição de conversa/mensagem e compromisso; o conteúdo enviado é fixo e genérico, sem texto livre, título de vaga, corpo de mensagem, telefone, e-mail, endereço ou identificador de conta/evento. O clique sempre abre `/avisos`.
- O processador de entrega é explícito, nunca dispara em desenvolvimento, não registra endpoints, chaves, payload nem erro bruto e descarta inscrição inválida. A caixa de avisos continua sendo a fonte principal e funciona sem suporte, permissão ou configuração de Push.
- PWA instalável, com ícones, splash e comportamento offline gracioso para telas já carregadas.
- O cache offline tem lista pública explícita e mínima: apenas manifesto, ícones públicos e uma página neutra de indisponibilidade. Nunca armazenar documento HTML de navegação, rotas privadas, respostas de API/RSC, cookies/sessão, avisos, conversas/mensagens, contatos, perfis ou fotos privadas em Cache Storage.
- Sem conexão, a tela que já está aberta pode permanecer visível em memória; isso não significa que seus dados foram salvos offline. Uma navegação sem rede mostra somente a página neutra, sem dados da conta. Não prometer uso offline de recursos autenticados.
- O service worker usa nomes de cache versionados e apaga, na ativação, somente versões antigas cujo prefixo pertence à aplicação; caches de outros aplicativos são preservados. Atualização e limpeza precisam de verificação reproduzível sem exibir dados privados.
- Nenhuma notificação pode expor telefone.

### Doação

- Pix estático e copiável, voluntário.
- Sem integração, validação automática ou vantagem em ranking, destaque ou acesso.

### SEO

- Páginas reais por função/cidade somente quando houver conteúdo ou vagas úteis.
- Metadados, Open Graph e dados estruturados sem expor dados pessoais.
- A origem pública é opcional e só pode vir de `PUBLIC_SITE_URL` HTTPS explicitamente configurada para produção; não inferir domínio de `AUTH_URL`, localhost, nome do projeto ou preview.
- Sem origem pública configurada, a landing e todas as páginas ficam `noindex`, `robots.txt` bloqueia rastreamento e o sitemap não lista URLs. Não incluir fixtures, demonstrações, páginas privadas, busca de profissionais ou rotas operacionais no índice.
- Quando a origem pública estiver configurada, permitir indexação somente da landing e de detalhes de vagas vigentes, públicas e não demonstrativas. Metadados de vaga usam campos estruturados e o catálogo de funções; não usam nome de pessoa, contato, endereço preciso nem texto livre. Listagens e dados de perfil continuam fora do índice. O sitemap começa somente pela landing; incluir outras páginas depende de conteúdo útil e verificado.
- Sem tráfego pago como premissa do MVP.

---

## 6. Dados, privacidade e segurança

- Autorização sempre pela sessão e titularidade do recurso.
- Validação no servidor para toda entrada.
- Rate limit em autenticação, códigos, interesses e criação de vagas.
- Logs sem telefone, token, código ou dado pessoal desnecessário.
- Bloqueio impede novas mensagens entre as contas, revoga exibição futura de telefone e invalida códigos ativos. Mensagens e dados pessoais não entram em logs nem em eventos de auditoria.
- Auditoria para compromisso, cancelamento, avaliação e contestação.
- Migrações testadas em banco vazio e sobre a versão anterior.
- Seed idempotente somente com dados fictícios.

---

## 7. Performance e acessibilidade

### Orçamentos

- LCP abaixo de 2,5s em rede móvel razoável.
- CLS abaixo de 0,1.
- INP abaixo de 200ms nas interações principais.
- Imagens responsivas, comprimidas e com dimensões reservadas.
- JavaScript inicial mínimo; WebGL carregado tardiamente e fora do caminho crítico.

### Acessibilidade

- Contraste mínimo WCAG AA.
- Foco visível.
- Navegação completa por teclado.
- Rótulos reais em formulários e mensagens de erro ligadas ao campo.
- Alvos de toque mínimos de 44px.
- Nenhuma informação transmitida só por cor.

---

## 8. QA obrigatório

Nenhuma fase é aprovada só porque compila.

### Portões de qualidade

1. Lint, typecheck, testes e build aprovados.
2. Fluxos críticos cobertos por Playwright.
3. Capturas mobile e desktop das telas alteradas.
4. Comparação visual com a identidade deste documento.
5. Teste em largura de 360px, tablet e desktop.
6. Teste de teclado, foco e movimento reduzido.
7. Teste de estados vazio, carregando, erro, sucesso e sem permissão.
8. Revisão de textos: português claro, sem promessa absoluta e sem jargão desnecessário.

### Critério de reprovação imediata

- Tela com cara de template genérico.
- CTA escondido ou competindo com outro CTA.
- Texto cortado, sobreposição ou salto de layout.
- Componente sem estado de foco, erro ou carregamento.
- Dado pessoal exposto fora do contexto autorizado.
- Animação que atrasa a tarefa principal.

---

## 9. Processo de desenvolvimento

1. Ler este SSD, o blueprint, as decisões e o roadmap antes de codar.
2. Trabalhar em fases pequenas, com escopo e critérios de aceite explícitos.
3. Não antecipar funcionalidade de fase futura sem aprovação.
4. Registrar qualquer divergência como decisão pendente; não improvisar.
5. Entregar relatório com arquivos alterados, testes executados, capturas e pendências.
6. Commit, push, deploy, custo, conta externa e dado real exigem aprovação de Giovani.

---

## 10. Definição de pronto

Uma entrega só está pronta quando:

- cumpre o escopo da fase;
- segue a identidade visual e os padrões de interação;
- passa nos portões de QA;
- não expõe dado pessoal indevidamente;
- funciona no celular antes de impressionar no desktop;
- outra pessoa consegue entender o que foi feito pelo relatório e pelas capturas.
