# Ensaio de publicação do primeiro acesso

## Resultado local de 11/12/2026

O ensaio usou o pacote fonte `freelimeira-linux-2026-12-11T17-38-52-677Z-fc00295e.tar.gz` e conferiu SHA-256 `97d95686d229b53422738b21b2867180003a322dee71a6feae4abbe9e9a71599`. A compilação standalone foi feita a partir da cópia extraída após `npm ci --offline`. O catálogo carregou 33 funções na base PostgreSQL 17 descartável. Foi usado Nginx 1.30.9 portátil para Windows, sem registro como serviço. O computador não tem distribuição Linux no WSL e a virtualização necessária ao WSL 2 está desativada. [Nginx para Windows](https://nginx.org/en/docs/windows.html)

| Verificação | Resultado |
| --- | --- |
| Sintaxe e servidor | `nginx -t` passou. Nginx e standalone escutaram somente em loopback. TLS 1.3 validou o certificado de teste e o nome do host. Um nome fora dos SANs foi recusado. |
| Host e esquema | `www` e HTTP redirecionaram navegação comum com 308. Callback pelo alias ou sem TLS recebeu 421. O host desconhecido recebeu 421 do vhost de guarda, adicionado ao ensaio como exige o roteiro. |
| Cabeçalhos | O Node recebeu host canônico, `https`, porta externa 443 e IP do peer. O cabeçalho `Forwarded` foi removido. Valores enviados pelo cliente foram substituídos. |
| Rotas e indexação | Home e health 200, health com `no-store`, `X-Robots-Tag` e metadados `noindex`, robots bloqueando rastreio e sitemap vazio. Rotas de demo responderam 404 pelo proxy e direto no standalone. |
| Login | Página apresentou a indisponibilidade do Google, providers respondeu `{}` e o envio do formulário redirecionou para `GoogleUnavailable` sem setar cookie. Visitante em `/conta` recebeu 307. |
| Limite e logs | O limite de autenticação devolveu 429 durante o teste. Os logs de acesso omitiram os parâmetros de consulta. |
| Rollback de configuração | Com o backend ainda ativo, retirar só o include da aplicação, validar e recarregar o Nginx fez o host canônico cair na guarda. O vhost vizinho continuou em 200. |

O comando terminou com código 0 e 32 verificações aprovadas. O arquivo `resultado.json` inclui também o registro de encerramento do Nginx. A chave privada descartável foi removida ao terminar. A execução valida o comportamento no Nginx Windows. O AL2023 ainda precisa confirmar o serviço systemd, permissões, Nginx instalado e ingresso efetivo.

## Reproduzir

Use o pacote conferido, extraído em uma pasta temporária. Compile nela com `npm ci --offline --no-fund --no-audit` e `npm run build:release`. Copie `public` para `.next-release/standalone/public` e o conteúdo de `.next-release/static` para `.next-release/standalone/.next-release/static`.

Suba PostgreSQL descartável em `127.0.0.1:55439`, usuário `ingress_qa` e base vazia `freelimeira_ingress_qa`, seguindo o método de instância separada descrito no [roteiro local](QA_ROTEIRO_NAVEGADOR.md). Aplique as migrações do pacote usando essa base. A URL descartável esperada pelo verificador é `postgres://ingress_qa@127.0.0.1:55439/freelimeira_ingress_qa`.

No checkout, indique o diretório extraído e os executáveis de Nginx e OpenSSL. As portas locais 3182, 8087 e 8443 devem estar livres.

```powershell
node scripts/verify-first-access-proxy.mjs CAMINHO_DO_PACOTE_EXTRAIDO CAMINHO_DO_NGINX CAMINHO_DO_OPENSSL
```

O script adapta só o certificado, os caminhos de log e as portas do exemplo Nginx. Usa SNI e `Host` explícitos com destino em 127.0.0.1 e confiança restrita ao certificado fornecido à requisição. As consultas do verificador dispensam DNS e mudanças no arquivo hosts. Ele inicia e encerra os próprios processos. Ao terminar, encerre a instância descartável do PostgreSQL.

## Ativação quando autorizada

1. Registre a release anterior, os includes e os vhosts vigentes. Prepare o usuário de serviço, a base, fotos e cache próprios da aplicação. Faça backup e aplique as migrações da release verificada. Inicie apenas `freelimeira-public.service` em 3182 com `AUTH_URL=https://novomec.com.br` e Google ainda desabilitado. Confira health pelo loopback. [Primeiro acesso](../deploy/linux/native/FIRST-ACCESS.md)
2. Separe o include do Freela, os certificados de produção e a guarda para host desconhecido. Confira a configuração efetiva sem conflitos com os vhosts existentes. Rode `nginx -t` antes do reload e confira tanto a nova rota quanto os sites que já estavam de pé. Use as sondas `curl --resolve` do roteiro FIRST-ACCESS antes de liberar o ingresso.
3. Se a entrada passar pela Cloudflare, confirme TLS `Full (strict)` com certificado válido para os hosts atendidos, proteção da origem, cache excluído para sessão e autenticação, e restauração do IP do visitante apenas de proxies confiáveis. Um certificado Cloudflare Origin CA exige confiança explícita em sondas diretas da origem. Confirme as mesmas respostas pela entrada efetiva. [TLS na Cloudflare](https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/full-strict/) · [Cabeçalhos da Cloudflare](https://developers.cloudflare.com/fundamentals/reference/http-headers/)
4. Habilite OAuth somente quando o público do piloto e as credenciais Web estiverem autorizados. Registre exatamente `https://novomec.com.br/api/auth/callback/google`. Teste com conta aprovada, incluindo retorno, criação de sessão e sair. Mantenha `noindex` durante a primeira liberação conforme o roteiro. [Google OAuth](https://developers.google.com/identity/protocols/oauth2/web-server)

## Rollback

1. Restaure ou retire somente o include do Freela conforme o estado anterior. Valide com `nginx -t`. Se passar, recarregue o Nginx e cheque os vhosts existentes e o host do Freela.
2. Se for necessário, pare somente `freelimeira-public.service`. Para voltar a outra release, confirme compatibilidade das migrações, restaure o link `current` e valide o health antes de retomar a rota. Preserve a prévia privada, o banco e os diretórios compartilhados.
3. Para incompatibilidade de esquema, recupere o backup em outro banco e valide antes de trocar a conexão. Se mudanças na entrada da Cloudflare fizerem parte de uma publicação futura, restaure somente as configurações registradas para essa publicação.
