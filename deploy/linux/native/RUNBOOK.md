# Prévia privada nativa — AL2023

O [roteiro de primeiro acesso no domínio](FIRST-ACCESS.md) descreve uma instalação pública separada da prévia em loopback.

Preparação local, não validada na VPS. Usa PostgreSQL 16 existente, Node 24 e Nginx existente; não instala Docker, muda configuração global do PostgreSQL, DNS, firewall ou domínio. Leia integralmente antes de executar. O operador precisa de sudo. O pacote é código-fonte: `npm ci` instala os binários Linux do lockfile na própria VPS. Não copie `node_modules` do Windows.

## Limites e pré-requisitos

- VPS informada: AL2023 x86_64, Node 24.23/npm 11.21, PostgreSQL 16.16, Nginx 1.30, 2 vCPU, 7,6 GiB RAM e ~18 GB livres. Capacidade ainda não medida: confira espaço para pelo menos duas releases, dependências, cache e backups; interrompa se faltar espaço.
- Os comandos assumem `/usr/bin/node`, `/usr/bin/npm`, `runuser`, `systemd-run`, `postgres` como usuário de serviço e socket local de administrador. Confirme `command -v node npm psql pg_dump nginx` e `node -v; npm -v; psql --version; nginx -v; uname -m; df -h /opt /var`. Ajuste os caminhos somente após conferir a instalação. Se Node não estiver em `/usr/bin/node`, adapte o unit e scripts antes de iniciar.
- `sudo ss -ltnp | grep ':5432'`: confirme que o PostgreSQL não está ouvindo em interface pública. Se houver `0.0.0.0:5432`, `[::]:5432` ou outro endereço externo, pare e trate com o responsável; não altere a configuração existente de outros aplicativos. Confirme que 3180 e 3181 estão livres com `sudo ss -ltnp | grep -E ':(3180|3181) ' || true`.
- Inspeção estática das 16 migrações não identificou recurso específico do PostgreSQL 17. Usam `gen_random_uuid()`, disponível no PostgreSQL 16. Compatibilidade efetiva depende da migração completa em base vazia 16 e comparação em base anterior: ainda não foi executada.
- O seed com contas fictícias foi excluído. A migração `0016_function_catalog.sql` instala 33 funções canônicas sem alterar registros existentes. Em bases antigas, uma colisão de nome ou código preserva o registro existente e pode impedir a inserção daquela função; confira o catálogo após migrar. Não executar o seed de desenvolvimento na VPS. Login e jornadas completas ainda precisam de teste próprio.

## Instalação e banco isolado

Copie o pacote e seu SHA verificado por canal aprovado. Defina `TAG` com nome novo e `ARQUIVO`/`SHA` com os valores recebidos. Execute a partir de um diretório temporário extraído para acessar os scripts iniciais:

```bash
TAG=preview-001
ARQUIVO=/caminho/ao/pacote.tar.gz
SHA=COLE_AQUI_O_SHA256_DO_PACOTE
echo "$SHA  $ARQUIVO" | sha256sum -c -
BOOTSTRAP=$(mktemp -d /tmp/freelimeira-native-bootstrap.XXXXXX)
tar -xOf "$ARQUIVO" ./deploy/linux/archive-check.py > "$BOOTSTRAP/archive-check.py"
python3 "$BOOTSTRAP/archive-check.py" release "$ARQUIVO"
tar -xzf "$ARQUIVO" -C "$BOOTSTRAP"
sudo bash "$BOOTSTRAP/deploy/linux/native/prepare.sh"
sudo bash "$BOOTSTRAP/deploy/linux/native/install-release.sh" "$ARQUIVO" "$TAG" "$SHA"
sudo bash "/opt/freelimeira-native/releases/$TAG/deploy/linux/native/build.sh" "$TAG"
```

O build usa `npm ci --include=dev --include=optional`, valida carregamento de Sharp na arquitetura e compila isolado sem segredos. Requer acesso ao registry para dependências e Python 3 para validar o arquivo antes da extração. O código pronto é de propriedade root, e o processo roda como usuário dedicado. Falhas de dependência ou Sharp encerram o build; não prossiga. O build pode consumir alguns GB temporários e tempo de CPU. Sem acesso ao registry, providencie cache/npm mirror legítimo; não copie binários Windows.

Crie apenas uma role e banco novos. Se qualquer nome já existir, pare; não sobrescreva a base existente:

```bash
sudo -u postgres psql -v ON_ERROR_STOP=1 -c "CREATE ROLE freelimeira_native LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;"
sudo -u postgres psql -c '\password freelimeira_native'
sudo -u postgres createdb -O freelimeira_native freelimeira_native
sudo -u postgres psql -v ON_ERROR_STOP=1 -c 'REVOKE CONNECT ON DATABASE freelimeira_native FROM PUBLIC;'
```

Digite a senha somente no prompt e use valor aleatório sem caracteres especiais de URL, por exemplo 64 caracteres hexadecimais. Configure a mesma senha em `/etc/freelimeira-native/app.env` (arquivo root 0600), sem enviar valores para o chat. Gere `AUTH_SECRET` com `openssl rand -hex 32` e `CONTACT_PHONE_ENCRYPTION_KEY` com `openssl rand -base64 32 | tr '+/' '-_' | tr -d '='`. Mantenha os dois campos Google vazios; AUTH_URL é apenas placeholder local de smoke. Confira que a autenticação TCP de `freelimeira_native` em `127.0.0.1` já é permitida pelo `pg_hba.conf`, sem alterar regras de outros apps. O unit impõe demo, indexação, Maps e Push desligados.

Instale o unit somente após revisar o arquivo e a porta:

```bash
sudo install -o root -g root -m 0644 "/opt/freelimeira-native/releases/$TAG/deploy/linux/native/freelimeira.service" /etc/systemd/system/freelimeira-native.service
sudo systemctl daemon-reload
sudo bash "/opt/freelimeira-native/releases/$TAG/deploy/linux/native/activate.sh" "$TAG"
curl -fsS http://127.0.0.1:3181/api/health
```

`activate.sh` exige serviço parado, roda a migração como usuário sem privilégios e faz health check após iniciar. No primeiro uso a base é vazia; registre saída e versão do banco. Para atualizações, pare o app e crie o backup antes de migrar. Se a migração falhar ou health não retornar 200, interrompa a operação: não declare rollback do banco automático.

## Smoke privado por SSH

O teste pode ser feito diretamente pela porta de loopback da aplicação, sem Nginx, DNS ou porta pública. No computador do operador:

```bash
ssh -N -L 127.0.0.1:3180:127.0.0.1:3181 USUARIO@HOST_DA_VPS
```

Em outro terminal local, `curl -i http://127.0.0.1:3180/` e `curl -i http://127.0.0.1:3180/api/health`. Confirme home 200, health 200, `noindex` e ausência de `Sitemap` público. O caminho `/entrar` pode mostrar a tela, mas Google não está configurado; não teste login. O túnel é confidencial enquanto o SSH estiver ativo. Caso deseje Nginx, revise `nginx-preview.conf`, inclua o bloco em contexto `http`, faça `sudo nginx -t` e somente então recarregue o serviço. Nesse caso encaminhe o túnel para a porta remota 3180. Não alterar o Nginx sem verificar conflitos da VPS.

OAuth real é etapa posterior: precisa de origem HTTPS legítima, callback autorizado e credenciais fora do pacote, além de revisão do bloqueio do Nginx e da política de acesso. Nunca usar login fictício em produção.

## Backup, restauração e rollback

Antes de cada migração, em janela de manutenção:

```bash
sudo systemctl stop freelimeira-native
sudo bash "/opt/freelimeira-native/releases/$TAG/deploy/linux/native/backup.sh"
```

O backup `0600` em `/var/backups/freelimeira-native` cobre dump e fotos enquanto o app está parado; guarde cópia cifrada em local independente aprovado. O script usa `pg_dump` pela conta local postgres sem revelar senha. Teste restauração em base e pasta novas:

```bash
sudo bash "/opt/freelimeira-native/releases/$TAG/deploy/linux/native/restore-verify.sh" /var/backups/freelimeira-native/ARQUIVO.tar.gz freelimeira_restore_teste
```

Confira integridade e permissões da cópia; ela não troca o banco ativo. O restore requer o arquivo `.sha256` correspondente. Se falhar, inspecione o banco/pasta isolados antes de tentar novamente; o script não apaga dados. Para voltar somente o código após revisar compatibilidade das migrações:

```bash
sudo MIGRATIONS_BACKWARD_COMPATIBLE=true bash "/opt/freelimeira-native/releases/$TAG/deploy/linux/native/rollback.sh" TAG_ANTERIOR
```

Se o schema não for compatível, restaure o backup numa base nova e planeje troca de conexão/fotos em manutenção. Nunca faça downgrade automático do banco, remova dados existentes ou reutilize conta/dados da prévia Windows.
