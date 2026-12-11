# Freela Limeira — entrega técnica da Fase 2 e revisão da LP

## Escopo implementado

- Onboarding obrigatório quando faltam dados mínimos e edição posterior dos modos trabalhador, contratante ou ambos.
- Campos comuns: nome de exibição, cidade (Limeira por padrão), bairro e apresentação curta de até 160 caracteres.
- Catálogo local com dez funções iniciais, níveis por função e vínculos preservados quando uma função ou modo é desativado.
- Várias janelas semanais por dia, turnos que cruzam a meia-noite e exceções por data.
- Estabelecimento do contratante, preservado ao desativar esse modo.
- Upload opcional de foto JPG, PNG ou WebP até 2 MB. A imagem é decodificada e reprocessada para JPEG 512×512, sem metadados, guardada em `%LOCALAPPDATA%\Novomec\photos` por padrão e servida apenas à conta autenticada proprietária.
- Validação e escrita transacional no servidor. IDs de conta nunca são aceitos do formulário; o titular vem da sessão.
- Catálogo carregado nos bancos locais `novomec_demo`, `novomec_dev` e `novomec_test`; contas fictícias só existem no banco demo.

## Arquivos principais

- Esquema/migrações: `src/db/schema.ts`, `drizzle/0002_odd_shinko_yamashiro.sql`, `drizzle/0003_faithful_firelord.sql`.
- Regras e persistência: `src/domain/profile-rules.ts`, `src/server/profile.ts`, `src/server/profile-photo.ts`.
- Onboarding e conta: `src/app/conta/page.tsx`, `src/app/conta/perfil/page.tsx`, `src/app/conta/perfil/profile-form.tsx`, `src/app/conta/perfil/actions.ts`.
- Foto protegida: `src/app/api/conta/foto/route.ts`.
- Semente e verificação local: `scripts/seed.ts`, `scripts/verify-profile.ts`, `scripts/verify-local.ps1`.

## Verificações executadas

- Migrações aplicadas nos três bancos locais. O catálogo foi semeado no banco demo duas vezes para confirmar idempotência e também nos bancos dev e test.
- `npm test`: 40 testes passaram; inclui seleção de múltiplas funções, níveis separados, cinco exemplos por grupo, preço/horário da diária, estado ativo da última seção e contrato de carregamento sob interação da galeria.
- `npm run typecheck`, `npm run lint` e `npm run build`: passaram nesta rodada.
- `powershell -NoProfile -File scripts/verify-local.ps1 -Origin http://127.0.0.1:3000`: passou para visitante, resposta SSR da landing com só a foto inicial, onboarding demo dos dois modos e revogação das sessões.
- `npm run verify:profiles`: passou com PostgreSQL local e sessões temporárias; além dos fluxos já cobertos, a conta de demonstração recebeu endereços totalmente fictícios e a resposta HTTP de `/conta` foi conferida para garantir que rua, número, complemento e CEP não aparecem. Cidade e bairro permanecem visíveis. Upload e privacidade da foto continuam cobertos; os registros e o arquivo de teste são removidos pelo script.
- Não houve navegador, captura, Lighthouse nem medição de transferência/LCP/CLS nesta rodada, conforme a orientação vigente. Giovanni valida aparência, teclado e tamanhos 390/1440 px.

## Limites e pendências

- O login Google real e callback/PKCE não foram testados. Um segredo anteriormente colado no chat deve ser rotacionado antes de novo teste; atualize apenas `.env.local`, sem compartilhar o valor no chat.
- A conversa do Muse expôs apenas o resumo e parte do anexo integral da Fase 2. A implementação seguiu o roadmap, o blueprint e os critérios recuperados. Na revisão, comparar esta entrega ao texto integral e indicar qualquer critério adicional antes de enviar a próxima fase.
- Não foram implementados telefone/WhatsApp, vagas, busca, interesses, compromissos, avaliações, chat, push, administração, Pix, SEO ou publicação.

## Revisão técnica da LP (2026-12-10)

- A hero mantém apenas a primeira foto no HTML inicial. As duas cenas restantes são montadas depois que a pessoa passa o ponteiro na imagem, foca ou aciona “Ver outra cena”; assim a navegação por teclado funciona e a imagem não fica trocando automaticamente quando a pessoa prefere movimento reduzido.
- No desktop a galeria alterna as imagens enquanto o ponteiro permanece sobre a foto; ao sair, pausa. Em movimento reduzido não há rotação automática. O padrão de doodles de comida continua ilustrativo e estático.
- O conteúdo principal segue renderizado no servidor. Cinco exemplos por categoria e os dois cartões fictícios (trabalhador e contratante, com horário/valor da diária) foram mantidos.
- Baseline registrado na rodada anterior, antes da mudança, em build de produção local, contexto novo e viewport 1440×900: 295.886 bytes de imagens transferidas no total; três pedidos de imagens da hero; registros de LCP de laboratório de aproximadamente 264 e 280 ms; CLS 0. Isso não é dado de campo. Após a mudança não foi feita nova medição porque a orientação atual proíbe iniciar navegador; logo, não há comparação numérica antes/depois. O HTML servidor e o script HTTP confirmam que só a primeira cena fica no carregamento inicial.
- A composição visual final não foi conferida. Giovanni valida layout, contraste, foco e encaixe nos tamanhos 390 e 1440 px.
- O mapa Google Maps real solicitado foi anotado para a Fase 3; não foi iniciado nesta rodada. A chave e os termos de custo precisam de configuração apropriada antes de carregar o provedor.

## Ajustes do onboarding (2026-12-09)

- A configuração do perfil agora está separada em abas de dados básicos, contratado e contratante. As duas modalidades podem permanecer ativas ao mesmo tempo; os dados de uma modalidade desativada continuam preservados.
- O perfil profissional mostra todo o catálogo ativo agrupado por categoria. Cada função pode ser marcada separadamente e recebe seu próprio nível de experiência.
- Os endereços pessoal e comercial incluem CEP, rua, número, complemento, bairro, cidade e UF. O CEP é consultado e validado pelo servidor com o ViaCEP; cidade e UF vêm do resultado validado. O complemento é opcional.
- O endereço completo é restrito à conta do titular. O perfil público continua exibindo somente cidade e bairro.
- O padrão ilustrado de alimentos também aparece no onboarding. A navegação da LP é ocultada nas rotas de conta/administração, e o botão de sessão ativa leva a “Minha conta”.
- A migração aditiva `drizzle/0004_slim_mockingbird.sql` foi aplicada no banco local. Nesta atualização, `npm run typecheck` e `npm run lint` passaram; não foi feita conferência visual no navegador.
