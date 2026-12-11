# QA manual — instalação e offline seguro do PWA

O teste mais recente em Chromium foi executado em um perfil e banco locais descartáveis. Consulte o [roteiro reproduzível e os resultados](QA_ROTEIRO_NAVEGADOR.md). As notas a seguir descrevem o roteiro histórico.

Data: 11/12/2026. O WALL-E faz a revisão visual e no navegador. O agente não abre navegador, headless, Playwright, nem produz capturas.

## Prévia e dados

- Prévia local: [`http://127.0.0.1:3000`](http://127.0.0.1:3000). `localhost` e loopback são contextos seguros para o service worker.
- Não execute `fixture:*`, `db:seed`, nem limpeza de fixtures para este roteiro. As fixtures fictícias de avisos e telefone devem permanecer intactas.
- Não use login Google, dados pessoais ou a Demo Key do Maps. Para conferir páginas autenticadas, use as sessões fictícias existentes em `/dev/demo`.

## Instalação e cache permitido

1. Abra a prévia e use a opção de instalar o Freela Limeira no navegador/dispositivo.
2. Confira nome, ícone, apresentação standalone e que a janela instalada abre a home local. O manifesto é servido em `/manifest.webmanifest`.
3. Nas ferramentas de desenvolvimento do navegador, confirme que `/sw.js` está ativo no escopo `/`.
4. Em Application → Cache Storage, confirme que o cache `freelimeira-pwa-shell-v1` contém somente `/offline.html`, `/manifest.webmanifest`, `/icons/pwa-192.png`, `/icons/pwa-512.png` e `/icons/apple-touch-icon.png`.
5. Confirme que não aparecem documentos de `/avisos`, `/conversas`, `/conta`, APIs, respostas RSC, dados de sessão, perfis ou fotos. Não é necessário marcar avisos como lidos nem alterar dados para este teste.

## Perda e retorno de conexão

1. Com a home já aberta, em DevTools → Network selecione Offline. Deve aparecer o aviso “Sem conexão”; a tela atual pode continuar na memória do navegador, sem indicar que seus dados foram salvos offline.
2. Recarregue a página ou navegue diretamente para uma rota local enquanto a rede simulada permanece offline. Deve aparecer a tela neutra “Sem conexão agora”, sem nomes de contas, perfil, mensagens, endereço, telefone ou conteúdo de vaga.
3. Volte a Online. O aviso de conectividade deve sumir. Atualize a página; a aplicação deve voltar a buscar dados normalmente. O retorno não deve marcar avisos como lidos, limpar mensagens ou alterar candidaturas.
4. Repita em 360 px e desktop, se possível. Navegação privada indisponível offline é comportamento esperado; nenhum conteúdo autenticado deve vir de Cache Storage.

## Atualização e remoção de caches antigos

O teste automatizado `npm run verify:pwa` simula instalação/ativação do worker com um cache antigo do próprio app e outro pertencente a terceiro. O resultado esperado é remover `freelimeira-pwa-shell-v0`, manter o cache alheio intacto e deixar apenas os cinco recursos públicos allowlistados no cache atual. O roteiro HTTP também confirma a resposta da prévia; ele não inicia navegador.

## Limites

- Este recorte não implementa Web Push, armazenamento offline autenticado, sincronização offline ou operação de ações sem conexão.
- O agente não verificou visualmente instalação, funcionamento offline no navegador, retorno online, splash ou apresentação do ícone. Esses itens ficam pendentes até o reteste do WALL-E.
