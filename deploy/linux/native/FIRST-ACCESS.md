# Aceite do primeiro acesso pelo domínio

Para entrada via Cloudflare Tunnel, use o [roteiro de túnel dedicado](FIRST-ACCESS-TUNNEL.md). A configuração Nginx abaixo descreve a variante com terminação TLS direta.

Para o aceite de leitura do primeiro acesso privado e do túnel, use a [checagem pós-deploy](POST-DEPLOY.md).

Após o aceite privado, para um primeiro login Google autorizado, siga o [roteiro de teste com uma conta](GOOGLE-FIRST-TEST.md).

## Separação dos ambientes

| Ambiente | Entrada e processo | Dados e integrações |
| --- | --- | --- |
| Smoke privado | SSH para `127.0.0.1:3181` ou Nginx local em `3180` | Banco e fotos da prévia. OAuth, demo, Maps, Push e indexação desativados. |
| Primeiro acesso pelo domínio | HTTPS em `novomec.com.br` com Nginx para `127.0.0.1:3182` | Base, role, usuário, fotos, cache e arquivo de ambiente próprios. Google é o único provedor. Demo, Maps, Push e indexação desativados. |

## Instalação privada em 3182

Use [first-access.sh](first-access.sh) em AL2023 x86_64 com Node 24 e npm em `/usr/bin`, PostgreSQL 16 em loopback na porta 5432, systemd, Python 3, OpenSSL, curl, tar e iproute. O instalador cria o usuário `freelimeira-public`, a role e a base `freelimeira_public`, o arquivo root 0600 em `/etc/freelimeira-public/app.env` e a unidade dedicada. Releases ficam em `/opt/freelimeira-public/releases`, fotos em `/var/lib/freelimeira-public/photos` e cache por release em `/var/cache/freelimeira-public`. O build instala as versões do lockfile e testa a carga do Sharp. O serviço usa 127.0.0.1:3182. A unidade e o arquivo de ambiente existentes só são aceitos se passarem nas verificações.

O pacote traz código-fonte. Em um host sem cache, o build precisa de saída HTTPS para o registro npm e para obter as fontes usadas pelo Next.js. Nenhuma porta de entrada é necessária. [Next.js — build standalone](https://nextjs.org/docs/app/api-reference/config/next-config-js/output)

### PostgreSQL

O administrador revisa o `pg_hba.conf` da instância existente e mantém as demais regras. O PostgreSQL avalia as regras na ordem e usa a primeira correspondente. Insira estas três linhas no topo, antes de regras gerais ou includes, para restringir a nova role ao seu banco via SCRAM no loopback. Acesso de administração via socket pelo usuário de sistema `postgres` continua conforme as regras existentes. [PostgreSQL 16 — pg_hba.conf](https://www.postgresql.org/docs/16/auth-pg-hba-conf.html)

```text
local all                freelimeira_public                     reject
host  freelimeira_public freelimeira_public 127.0.0.1/32        scram-sha-256
host  all                freelimeira_public all                 reject
```

Antes do reload, consulte `select count(*) from pg_hba_file_rules where error is not null;` como `postgres` e confirme zero. Recarregue com `sudo -u postgres psql -X -d postgres -c 'select pg_reload_conf()'`. Confira o health da prévia em 3181. O instalador verifica as regras em disco e testa a conexão efetiva com o banco dedicado e a recusa de acesso às bases da prévia e de administração. [PostgreSQL 16 — pg_hba_file_rules](https://www.postgresql.org/docs/16/view-pg-hba-file-rules.html)

### Validar, preparar e iniciar

Obtenha o SHA-256 por um canal confiável. Use caminho absoluto para o arquivo transferido e um identificador exclusivo por release. Execute o bootstrap em uma pasta nova, de propriedade do operador.

```bash
set -euo pipefail
ARCHIVE=/caminho/absoluto/freelimeira-linux.tar.gz
TAG=primeiro-acesso-01
SHA=COLE_O_SHA256_VERIFICADO

[[ $SHA =~ ^[0-9a-f]{64}$ ]]
BOOTSTRAP=$(mktemp -d)
cp -- "$ARCHIVE" "$BOOTSTRAP/release.tar.gz"
ARCHIVE="$BOOTSTRAP/release.tar.gz"
printf '%s  %s\n' "$SHA" "$ARCHIVE" | sha256sum -c -
cd "$BOOTSTRAP"
tar -xzf "$ARCHIVE" -- ./deploy/linux/archive-check.py \
  ./deploy/linux/native/first-access.sh \
  ./deploy/linux/native/freelimeira-public.service.example
INSTALLER="$BOOTSTRAP/deploy/linux/native/first-access.sh"

bash "$INSTALLER" verify "$ARCHIVE" "$TAG" "$SHA"
sudo bash "$INSTALLER" prepare "$ARCHIVE" "$TAG" "$SHA"
sudo bash "$INSTALLER" build "$TAG"
sudo bash "$INSTALLER" migrate "$TAG"
sudo bash "$INSTALLER" activate "$TAG"
sudo bash "$INSTALLER" health
curl -fsS http://127.0.0.1:3182/
curl -fsS http://127.0.0.1:3181/api/health
```

`verify` só lê o arquivo e valida SHA, lista de membros e o manifesto completo. `prepare` aceita o mesmo tag e SHA sem substituir a release, o usuário, o arquivo de ambiente ou o serviço já preparado. As credenciais Google ficam vazias e as outras chaves são geradas no host. Um erro durante a criação do banco preserva o arquivo de ambiente. Se houver recursos incompletos ou conflitantes, confira a unidade, a role, a base e o arquivo protegido antes de repetir. O instalador nunca reseta senha nem descarta dados.

O `AUTH_URL` inicial é `http://127.0.0.1:3182`. Para um ensaio de ingresso HTTPS já autorizado, passe `https://qa-novomec.novomec.com.br` ou `https://novomec.com.br` como último argumento de `prepare`. Se `app.env` já existir, edite apenas `AUTH_URL` com `sudoedit` e reinicie a unidade dedicada. Use o mesmo valor ao repetir `prepare`. Preserve as permissões do arquivo. A unidade só inicia automaticamente após reboot se o operador habilitá-la com `sudo systemctl enable freelimeira-public.service`.

Use `ssh -N -L 127.0.0.1:3182:127.0.0.1:3182 USUARIO@VPS` para revisar a home e o health no modo loopback. O health verifica a unidade, o PID que escuta exclusivamente no loopback e a consulta ao banco. Confira também `/api/auth/providers` com resposta `{}`, `/dev/demo` com 404, home com noindex e sitemap vazio. Nenhuma configuração de Nginx é necessária para esse teste.

### Atualização e rollback

Prepare e compile a nova release antes de parar a unidade. Pare apenas o primeiro acesso com `sudo bash "$INSTALLER" stop`. Para atualizar uma base existente, faça backup antes de migrar e confirme que a nova migração é compatível com a release que está em `current`. Exemplo de cópia local protegida, com o serviço parado

```bash
sudo bash -euc '
  umask 077
  backup=$(mktemp -d /var/backups/freelimeira-public.XXXXXX)
  runuser -u postgres -- pg_dump -Fc -d freelimeira_public > "$backup/database.dump"
  pg_restore -l "$backup/database.dump" > /dev/null
  tar -czf "$backup/photos.tar.gz" -C /var/lib/freelimeira-public photos
  (cd "$backup" && sha256sum database.dump photos.tar.gz > SHA256SUMS)
  printf "%s\n" "$backup"
'
sudo bash "$INSTALLER" migrate "$TAG"
sudo bash "$INSTALLER" activate "$TAG" --schema-compatible
sudo bash "$INSTALLER" health
```

Se a nova release falhar no health durante a troca, o instalador tenta voltar à anterior e confirmar sua saúde. Na primeira ativação, ele para apenas o serviço em 3182 e retira o link que criou. Para retornar depois de uma troca bem-sucedida, use `sudo bash "$INSTALLER" rollback TAG_ANTERIOR --schema-compatible`. A confirmação pressupõe revisão da compatibilidade com o esquema vigente e funciona somente para uma release já construída e migrada. O rollback troca a aplicação e mantém o PostgreSQL e as fotos. Se o esquema for incompatível, mantenha a unidade parada e ensaie a restauração do backup em banco e pasta descartáveis antes de decidir qualquer recuperação da base dedicada. Preserve `app.env` no host, inclusive a chave de criptografia, em armazenamento de configuração protegido.

Para diagnóstico consulte `sudo systemctl status freelimeira-public.service` e o health. A saída da migração fica suprimida para evitar vazamento da URL de conexão em falhas do ORM. Cheque o catálogo e o histórico de migração no banco dedicado sem imprimir o ambiente, query strings de OAuth ou valores de segredo.

## Antes de liberar o acesso

1. Confirme certificado válido no ponto de entrada e TLS até o Nginx. O exemplo assume que o próprio Nginx termina TLS. Se houver outra camada, valide TLS até a origem e restrinja a origem ao ingress autorizado antes da liberação. Garanta que o host desconhecido caia em vhost de rejeição, que `www` e HTTP redirecionem navegação comum para a URL canônica e que callbacks em host ou esquema alternativo sejam rejeitados. Valide com `nginx -t`, configuração efetiva e requisições de teste. [Nginx proxy](https://nginx.org/en/docs/http/ngx_http_proxy_module.html)
2. Defina `AUTH_URL=https://novomec.com.br` no arquivo root 0600, com `AUTH_SECRET` próprio, estável entre reinícios, e credenciais Google autorizadas, mantidas fora do pacote. Cadastre exatamente `https://novomec.com.br/api/auth/callback/google` como URI de redirecionamento de um cliente Web. Confirme o público aprovado e o estado da tela de consentimento. Use credenciais válidas geradas ou rotacionadas pelo responsável. [Auth.js — deployment](https://authjs.dev/getting-started/deployment) · [Google OAuth](https://developers.google.com/identity/protocols/oauth2/web-server)
3. O Nginx fixa `Host`, `X-Forwarded-Host` e `X-Forwarded-Proto`, substitui o IP encaminhado e remove `Forwarded`. Se houver ingress à frente, use apenas intervalos de proxy confiáveis para obter o IP do visitante antes de usar o limite por IP. Confira limite de tentativa em `/entrar` e `/api/auth/*`, registros sem query ou dados de OAuth em todas as camadas e regras de CDN que respeitem `private/no-store` e nunca armazenem autenticação ou sessão. O limite do exemplo é um valor operacional inicial para teste e inclui a Server Action em `/entrar`. [Nginx limit_req](https://nginx.org/en/docs/http/ngx_http_limit_req_module.html)
4. Confirme em HTTPS que sessão, seleção de modos, PKCE e state usam `Secure`, `HttpOnly`, `SameSite=Lax` e nenhum atributo `Domain`. Confira retorno para `/conta`, proteção das rotas privadas e revogação ao sair. As rotas demo devem responder 404. Com `PUBLIC_SITE_URL` ausente, home deve ter `noindex`, robots bloquear rastreamento e sitemap ficar vazio. Confirme `/api/health` 200 com o banco e resposta genérica 503 durante o teste isolado de falha.
5. Aplique a migração `0017_vacancy_action_limits.sql` e valide os limites provisórios de interesse e publicação no PostgreSQL 16 antes de abrir a escrita ao público. As decisões D6 e D8 ainda precisam ser fechadas para uso de dados reais e escopo do piloto. [Limites e rollback](VACANCY-LIMITS.md)

Para conferir a configuração aplicada, substitua `IP_DA_ORIGEM` pelo endereço autorizado da VPS. O certificado precisa validar normalmente.

```bash
sudo nginx -t
curl -sSI --resolve novomec.com.br:443:IP_DA_ORIGEM https://novomec.com.br/
curl -fsS --resolve novomec.com.br:443:IP_DA_ORIGEM https://novomec.com.br/api/health
curl -fsS --resolve novomec.com.br:443:IP_DA_ORIGEM https://novomec.com.br/api/auth/providers
curl -sSI --resolve www.novomec.com.br:443:IP_DA_ORIGEM https://www.novomec.com.br/entrar
curl -sSI --resolve www.novomec.com.br:443:IP_DA_ORIGEM https://www.novomec.com.br/api/auth/callback/google
curl -sSI --resolve novomec.com.br:443:IP_DA_ORIGEM https://novomec.com.br/dev/demo
```

Espere 200 na home e no health, callback canônico na resposta de providers, 308 no acesso comum via `www`, 421 no callback via `www` e 404 na demo. Repita pela entrada efetiva do piloto quando ela estiver autorizada. Confira também `/robots.txt`, `/sitemap.xml` e o redirecionamento de visitante em `/conta`.

## Aceite com WALL-E

1. Em 360 px e 1440 px, com perfis sintéticos numa instância isolada, percorra home, seleção de modo, onboarding, publicação pelo contratante, busca/detalhe/interesse pelo profissional, seleção e aceite explícito. Confira foco por Tab e Enter, ausência de overflow, os termos congelados nos dois lados e a ausência de endereço residencial e dados de contato.
2. Em navegador compatível, instale o PWA, abra uma página privada de teste, desligue a rede e faça uma nova navegação. Deve aparecer a tela offline neutra. Confira no Cache Storage que só há manifesto, ícones e tela neutra. Religue a rede e confirme recuperação. Repita em celular e desktop.
3. No domínio autorizado, teste Google real com conta de teste autorizada, cancelamento/retentativa, sessão após o retorno e sair. Teste por uma entrada alternativa permitida e confirme que a jornada começa no host canônico. Registre resultado sem compartilhar valores de cookies, códigos ou tokens. Maps e Push ficam desativados nesta rodada.

## Pendência: atualização com Google ligado (11/12/2026)

O `first-access.sh` exige `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` e `AUTH_GOOGLE_ALLOWED_EMAILS` vazios em todos os comandos (`read_config`). Por isso ele não atualiza uma produção que já tem o login Google configurado.

Na publicação do recorte A (release `recorte-a-20261211-1730`, SHA-256 `e6d31b44dbfda705e1ab32de2152e06f5e4cfd5da5e06492e23a9f739754918b`), com autorização do Giovani, o operador rodou uma cópia temporária do instalador na VPS sem só essa checagem. A cópia foi apagada depois. Todas as outras etapas seguiram o roteiro acima: verificação do SHA e do arquivo, `prepare` com `https://novomec.com.br`, `build`, parada do serviço, backup em `/var/backups/freelimeira-public.U6hZdx`, `migrate` (sem migração nova), `activate --schema-compatible` e `health`. O `app.env` não foi lido nem alterado.

Rollback: `sudo bash first-access.sh rollback first-access-20261211-1931 --schema-compatible`. A mesma checagem do Google bloqueia esse comando, então hoje ele também precisa da cópia sem a checagem.

**Resolvido no branch `renovacao/instalador-update`:** o instalador aceita dois estados do Google. "Desligado": os três valores vazios, como o `prepare` grava no primeiro acesso. "Ligado": os três preenchidos e `AUTH_URL` em HTTPS aprovado. Configuração parcial, origem em loopback com Google ligado, ID fora do formato do Google ou lista de e-mails inválida continuam bloqueando todos os comandos. Os valores só são comparados com padrões e nunca são impressos. Com isso, `prepare`, `build`, `migrate`, `activate`, `health` e `rollback` funcionam na produção atual sem cópia modificada. Testes: `python -m unittest tests/first_access_test.py`.
