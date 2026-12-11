# Prévia privada Linux — Freela Limeira

Para a VPS AL2023 existente, use o [runbook nativo](native/RUNBOOK.md). O caminho Docker abaixo é opcional e não foi instalado nem validado nessa VPS.

Estado: preparado no checkout local; nenhuma VPS, AWS, DNS, proxy, imagem Docker ou migração Linux foi acionada. Este guia não autoriza publicação no domínio principal.

## Versões e limites conhecidos

- O package-lock usa lockfile v3 e fixa Next.js 16.5.1, React 19.3.1, Drizzle ORM 0.45.4, Auth.js 5.0.0-beta.32, Postgres.js 3.4.11 e Sharp 0.35.6.
- Next declara Node >=20.9.0. O runtime preparado usa node:24.20.0-bookworm-slim, a mesma versão principal e patch instalada no checkout em 11/12/2026. O PostgreSQL Linux é 17.12-bookworm, alinhado aos binários locais. Tags de imagem Docker ainda precisam ter seus digests aprovados e registrados quando a VPS for preparada; não foi possível verificar ou baixar imagens porque Docker não está instalado neste computador.
- Baseline sugerido, ainda não medido sob carga: Linux x86_64, 2 vCPU, 4 GB RAM e 40 GB de SSD persistente, além do espaço planejado para fotos e cópias de segurança. Aumente recursos conforme uso observado.
- Não existe commit Git de origem neste checkout. Cada pacote inclui SOURCE-MANIFEST.sha256; a automação mostra o SHA-256 do arquivo .tar.gz. Guarde esse hash junto da release. Ele rastreia exatamente os arquivos locais empacotados, mas não substitui assinatura ou commit confiável.

## Topologia

    Internet/VPN — HTTPS (proxy do host; não ativado pelo Compose)
                             │
                      127.0.0.1:3000
                             │
              Next.js standalone, UID/GID 10001
                      ┌──────┴──────┐
                 rede DB interna   saída HTTPS
                      │
          PostgreSQL 17.12, sem porta publicada

    Fotos: /var/lib/freelimeira/photos
    Banco: /var/lib/freelimeira/postgres
    Backups: /var/backups/freelimeira
    Segredos: /etc/freelimeira/*.env (fora da release)

O Compose não abre 80/443. Antes de habilitar qualquer proxy, restrinja ingressos à VPN ou a uma allowlist aprovada no firewall do host. Depois configure HTTPS no proxy do host com Caddyfile, preserve X-Robots-Tag e encaminhe somente para 127.0.0.1:3000. O nome PREVIEW_HOST é obrigatório no arquivo protegido /etc/freelimeira/proxy.env; não há domínio presumido neste repositório. Não encaminhe HTTP diretamente à aplicação.

## Criar e conferir o pacote no checkout

No Windows, Node e npm compatíveis com o lockfile:

    npm ci
    npm run build:release
    npm run package:linux

build:release gera .next-release/standalone separado de .next (prévia) e .next-qa. O empacotador grava um arquivo novo em %TEMP% por padrão, ou aceita npm run package:linux -- --out <caminho-novo.tar.gz>. Ele calcula manifestos e recusa caminhos proibidos. Não passe como destino um arquivo existente. Copie para a VPS somente o arquivo gerado e seu SHA-256 por um canal seguro aprovado.

O arquivo é construído a partir de uma allowlist, não do diretório todo. Contém código de produto, recursos públicos, migrações e automação operacional; transforma o package.json empacotado para disponibilizar apenas build e migração. Exclui .env*, arquivos client_secret_*.json, .next*, node_modules, rota /dev, endpoint /api/demo, imagem da demo, db:seed, seeds, fixtures, testes e scripts de QA. A distribuição nunca recebe o .env.local do checkout.

## Preparar host e configuração

Pré-requisitos no Linux: Docker Engine, Docker Compose v2.17 ou posterior, Python 3, bash, curl, tar, sha256sum, awk, stat e openssl. Execute ações com usuário administrativo apenas para instalar Docker/proxy, criar diretórios e controlar containers; o app roda dentro do container como 10001:10001. PostgreSQL usa o usuário interno da imagem e os dados persistem fora do container.

1. Confira o SHA-256 recebido e instale o pacote em /opt/freelimeira/releases/<tag>:

    bash deploy/linux/install-release.sh /caminho/freelimeira-linux.tar.gz <tag> <sha256-com-64-hex>

2. No diretório da release verificada, prepare diretórios e exemplos sem iniciar serviços:

    sudo bash deploy/linux/prepare-host.sh

   O script cria /etc/freelimeira/app.env, db.env e proxy.env apenas se não existirem, com permissão 0600; preserva qualquer arquivo existente. Cria as pastas persistentes com permissões dedicadas. A imagem oficial Postgres 17 usa UID/GID 999 para o diretório no baseline preparado.

3. Edite os arquivos em /etc/freelimeira, nunca dentro da release. Gere AUTH_SECRET e senhas de banco com openssl rand -hex 32. CONTACT_PHONE_ENCRYPTION_KEY requer exatamente 32 bytes codificados em Base64 URL-safe; gere com openssl rand -base64 32 | tr '+/' '-_' | tr -d '='. Não envie segredos ao chat nem os grave no repositório. Codifique a senha ao formar DATABASE_URL. app.env deve usar AUTH_URL=https://<host-privado-aprovado>, credenciais OAuth Google aprovadas para esse callback e PUBLIC_SITE_URL vazio. db.env separa a senha do administrador de APP_DB_PASSWORD. Preserve DEMO_MODE=false, PHONE_CONSENT_TEST_MODE=false, Maps vazio e todos os WEB_PUSH_* vazios com WEB_PUSH_ENABLED=false. Dê chmod 600 /etc/freelimeira/*.env.

   Os valores OAuth ainda dependem de configuração e credenciais aprovadas pelo proprietário. O deploy recusa arquivos de exemplo, valores vazios e políticas divergentes. Nenhum login Google real foi testado nesta preparação.

## Migrar e iniciar

Depois de proteger o host e configurar os arquivos acima:

    cd /opt/freelimeira/releases/<tag>
    sudo RELEASE_TAG=<tag> bash deploy/linux/deploy.sh

O script verifica as políticas sem imprimir valores, constrói imagens versionadas, aguarda o PostgreSQL, cria backup pré-migração, executa drizzle-kit migrate em um container one-shot sem código de seed, inicia o app e exige HTTP 200 em /api/health. O endpoint devolve só status e testa SELECT 1; nunca retorna detalhes do banco. A aplicação fica acessível no host apenas em loopback. PostgreSQL não tem ports.

Para o Caddy do host, carregue PREVIEW_HOST de /etc/freelimeira/proxy.env no serviço systemd, valide o Caddyfile e aplique firewall/VPN antes de iniciar o proxy. Uma opção de configuração systemd é:

    [Service]
    EnvironmentFile=/etc/freelimeira/proxy.env

Certificado público automático requer hostname e condições de validação próprias. Para preview estritamente privado, use uma autoridade de confiança da VPN ou certificado interno aprovado; não exponha uma porta pública apenas para obter TLS.

O banco recebe um administrador e uma role própria da aplicação. A role de app é dona somente do banco freelimeira; nunca use a senha administrativa no DATABASE_URL. O init script de roles roda apenas ao inicializar um diretório PostgreSQL vazio. Se reutilizar uma pasta de dados, revise roles e ownership manualmente; não apague nem recrie o volume.

## Fotos, segurança e indexação

- Fotos ficam em /var/lib/freelimeira/photos, montadas em /var/lib/freelimeira/photos no app e graváveis pelo UID 10001. Não monte public/, pasta de release ou diretório web compartilhado para esse fim.
- Banco em /var/lib/freelimeira/postgres, acessível somente na rede Docker interna. App tem saída de rede necessária às integrações; não exponha a porta do PostgreSQL.
- PUBLIC_SITE_URL vazio e o proxy acrescenta X-Robots-Tag: noindex, nofollow, noarchive, nosnippet. robots.txt bloqueia rastreamento e sitemap.xml não terá URLs. Não configure domínio principal nem indexação nesta prévia.
- Compose sobrescreve DEMO_MODE=false, Maps vazio e Web Push desligado. Nenhum dispatcher de Push é executado. Mapas e envio real continuam fora desta prévia.
- Não habilite Web Push, mapa ou indexação sem nova decisão e configuração separada. O envio de notificações real ainda depende de configuração VAPID autorizada e teste manual.

## Backup e restauração isolada

O deploy cria snapshot do banco e das fotos antes da migração. Para cópia manual:

    sudo bash deploy/linux/backup.sh

O arquivo e .sha256 ficam com modo 0600 sob /var/backups/freelimeira. Se a aplicação estiver ativa, o script a pausa durante o snapshot do banco e das fotos e só retorna após o health check; planeje uma curta janela de manutenção. Ele tenta restaurar o serviço mesmo se a cópia falhar. Armazene cópia criptografada em local independente definido pelo proprietário; nenhuma localização externa foi configurada aqui. Após o primeiro deploy, o script lê a tag registrada para backups manuais.

Restaure primeiro em banco e diretório de fotos novos, sem trocar o app ativo:

    sudo bash deploy/linux/restore-verify.sh /var/backups/freelimeira/<arquivo>.tar.gz freelimeira_restore_teste

O comando valida hash/caminhos, cria banco com prefixo freelimeira_restore_ e grava fotos numa pasta separada. Depois confira a contagem e integridade pelo operador. Não existe troca automática da DATABASE_URL nem sobrescrita de dados ativos.

## Rollback

As imagens anteriores ficam com tags imutáveis por release. O arquivo /var/lib/freelimeira/previous-release registra a tag anterior após um deploy saudável. Para voltar somente a aplicação, após conferir que as migrações são retrocompatíveis:

    sudo RELEASE_TAG=<tag-anterior> MIGRATIONS_BACKWARD_COMPATIBLE=true bash deploy/linux/rollback-app.sh

O script recusa por padrão. Migração não é revertida automaticamente. Se houver incompatibilidade, restaure o backup para um banco novo com restore-verify.sh, valide separadamente e faça a troca de conexão em janela controlada. Nunca rode down -v, remova diretórios de dados ou sobrescreva a base atual como atalho de rollback.

## Pendências antes de qualquer execução

- Docker não existe no computador de desenvolvimento; docker compose config, build de imagens Linux, permissões de montagem, init da role e healthcheck em container não foram executados.
- Sem acesso a AWS, nenhum host, firewall, domínio, DNS, proxy, certificado, backup remoto ou custo foi alterado.
- Ainda falta o proprietário fornecer host privado, credenciais OAuth autorizadas e segredos ao Linux por canal local seguro. Não passe valores aqui.
- O build standalone local e o pacote allowlisted são verificáveis neste checkout, mas sem uma origem Git commitada ou digests de imagens não há atestado de origem/ambiente completo.
- QA manual de PWA (instalação, offline e retorno online) e de Web Push (permissionamento/inscrição/entrega/revogação) continua pendente; a configuração nesta prévia está desligada. Reteste em 360 px e desktop no roteiro docs/QA_ROTEIRO_LINUX.md.
