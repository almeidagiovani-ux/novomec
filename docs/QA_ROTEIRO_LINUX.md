# QA — pacote Linux e pendências de prévia

Data: 11/12/2026. Nenhum navegador foi aberto nesta rodada. As validações de PWA/SEO/Web Push abaixo são HTTP, build, testes e inspeção de código; elas não substituem a revisão visual/instalação do WALL-E.

## O que ficou preparado

- deploy/linux/RUNBOOK.md contém a topologia, versões, configuração privada, migração, healthcheck, backup/restauração isolada e rollback.
- Dockerfile cria build standalone do Next e runtime como UID/GID 10001; Compose prende a app a 127.0.0.1:3000, não publica Postgres, mantém fotos e banco em caminhos persistentes, e força demo, Maps, Push e indexação pública desligados.
- scripts/package-linux.mjs gera arquivo da allowlist e SHA-256. Para testar sem mudar o checkout:

    npm run build:release
    npm run package:linux

  O resultado padrão vai a %TEMP%. Verifique o hash mostrado e o manifesto interno; não use arquivo de segredo como entrada.

## Verificações locais sem navegador

1. npm test, npm run lint e npm run typecheck.
2. npm run verify:pwa com VERIFY_ORIGIN=http://127.0.0.1:<porta>, se houver servidor loopback disponível. Testa allowlist Cache Storage e eventos sintéticos do worker; não instala o PWA no sistema.
3. npm run verify:seo na mesma origem. Confirma copy, noindex, robots, sitemap vazio e rotas protegidas; não envia conteúdo a buscadores.
4. npm run verify:web-push somente se o PostgreSQL demo local estiver ativo. Usa endpoint .invalid e transporte fake; jamais testa permissão/entrega real.
5. GET /api/health deve responder 200 {"status":"ok"} com PostgreSQL disponível; 503 {"status":"unavailable"} sem banco, sem detalhe interno. / deve responder 200; /avisos redireciona visitante para /entrar; manifest, sw.js, ícones, robots e sitemap respondem localmente.

## Reteste manual do WALL-E — 360 px e desktop

Use somente fixtures fictícias existentes; não rode seed/limpeza geral. A prévia original deve estar em http://127.0.0.1:3000 quando ativa. Se estiver offline, aguarde a instrução de restabelecimento; não substitua pela porta 3000 da VPS.

### PWA

- Em 360 px e desktop, instale a prévia e confira nome/ícones e abertura standalone.
- Confirme no Cache Storage que só estão manifesto, página offline neutra e três ícones; não pode haver HTML/API/RSC, conta, avisos, conversas, foto ou perfil.
- Com rede offline, navegação mostra página neutra e não expõe dados; ao voltar online, a página retoma rede sem alterar avisos, conversas ou candidatura.

### SEO

- Em 360 px e desktop, confira copy atual da landing e os CTAs já aceitos.
- No HTML da home: título/descrição e noindex; em robots: Disallow: /; sitemap vazio sem origem pública.
- Rotas privadas permanecem protegidas. Não configure PUBLIC_SITE_URL, canonical ou indexação nesta etapa.

### Web Push

- Em /avisos, compare o layout de 360 px e desktop; carregar a tela não deve disparar prompt nem criar inscrição.
- Prévia sem configuração declara Push desligado e mantém caixa interna funcional.
- Não tente ativar permissão, enviar Push ou editar chaves: o teste real depende de configuração autorizada futura. Para QA automatizada atual, use somente npm run verify:web-push com sessão e fixture descartáveis.

## Estado da evidência

| Item | Evidência local | Pendente |
| --- | --- | --- |
| Build Linux | Build Next standalone no checkout e arquivo gerado por allowlist | Build de container e execução em Linux: Docker ausente |
| SEO local | WALL-E aceitou landing/metadados em 360/1440 anteriormente; roteiro HTTP verify:seo | Domínio real, Search Console e indexação |
| PWA | Teste do worker/cache sintético e HTTP verify:pwa | Instalação, offline e retorno online no navegador; revisão 360/desktop atual |
| Web Push | Desligado por padrão; testes com transporte falso e endpoint .invalid | Permissão, inscrição/entrega/revogação visual no navegador; nenhuma chave/configuração real |
| VPS | Runbook, scripts, allowlist e manifestos preparados | AWS, DNS, firewall, proxy, TLS e credenciais ficam com o proprietário |
