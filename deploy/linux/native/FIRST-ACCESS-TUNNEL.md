# Primeiro acesso por túnel dedicado à Novomec

Use a variante `nginx-tunnel.conf.example` quando a entrada chegar pelo Cloudflare Tunnel. Os registros de `novomec.com.br` e `www.novomec.com.br` atualmente encaminham ao Conecta Escola, segundo a conferência do operador. Deixe esse túnel, seus serviços, configuração e token intactos. O ensaio começa com um hostname de teste autorizado e separado.

| Trecho | Configuração |
| --- | --- |
| Visitante → Cloudflare | HTTPS no hostname autorizado. |
| Cloudflare → conector na AWS | Túnel gerenciado remotamente e dedicado à Novomec. O conector inicia a conexão de saída em 7844 via TCP ou UDP, conforme o protocolo. |
| Conector → Nginx da mesma máquina | `http://127.0.0.1:3183`, com o Host original. |
| Nginx → primeiro acesso | `http://127.0.0.1:3182` pelo serviço próprio `freelimeira-public.service`. |

As portas 3182 e 3183 ficam em loopback. O túnel dispensa portas de entrada novas e usa TLS até a Cloudflare. O trecho final até o Nginx é HTTP local. Preserve o acesso administrativo existente. [Conceitos do Tunnel](https://developers.cloudflare.com/tunnel/concepts/) · [Conectividade e saída](https://developers.cloudflare.com/tunnel/configuration/)

## Configuração

1. Prepare a release e o banco do primeiro acesso pelo [roteiro principal](FIRST-ACCESS.md). Mantenha `AUTH_GOOGLE_ID` e `AUTH_GOOGLE_SECRET` vazios. O ambiente público inicial fica sem demo, Maps, Push ou indexação.
2. Revise o exemplo `cloudflared-novomec.service.example` e ajuste o caminho do binário à instalação existente. Use usuário e grupo exclusivos para essa unidade. Para `--token-file`, o conector de túnel gerenciado remotamente precisa ser versão 2025.4.0 ou posterior. Guarde apenas o token do novo túnel em `/etc/cloudflared-novomec/token`. Uma opção é diretório `root:cloudflared-novomec` 0750 e arquivo do mesmo grupo 0640. Mantenha o token fora da linha de comando, do pacote e dos logs. [Parâmetros do cloudflared](https://developers.cloudflare.com/tunnel/reference/run-parameters/#token-file)
3. Inclua somente a variante do túnel para esses hosts. O Nginx precisa do módulo `http_realip_module`, verificável com `nginx -V`. Confira portas e vhosts existentes, rode `nginx -t` e recarregue. Outros sites podem usar seus próprios includes. Confirme que Nginx 3183 e Node 3182 escutam só em `127.0.0.1` e que nenhuma outra rota de ingresso alcança essas portas.
4. No túnel novo, use o destino `http://127.0.0.1:3183`, com `HTTP Host Header` vazio para preservar cada hostname. Use uma regra final de 404 se houver configuração explícita de catch-all. Confira certificado válido na borda e mantenha as opções SSL/TLS da zona existentes. Alterações globais podem afetar o Conecta. [Parâmetros da origem](https://developers.cloudflare.com/tunnel/reference/origin-parameters/#httphostheader) · [Aplicações publicadas](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/routing-to-tunnel/)

O Nginx interpreta o protocolo informado pela borda, valida o host e restaura o IP de `CF-Connecting-IP` apenas do peer local. Ele rejeita o IP ausente ou inválido, em vez de usar a cota do conector para todo mundo. A cota de autenticação usa o IP normalizado pelo Nginx, compartilhado entre `/entrar` e `/api/auth/*`. A variante pressupõe conector no mesmo host e confiança nos processos locais capazes de acessar essa porta. [Cabeçalhos da Cloudflare](https://developers.cloudflare.com/fundamentals/reference/http-headers/) · [Nginx realip](https://nginx.org/en/docs/http/ngx_http_realip_module.html)

## Ordem de teste antes de trocar o domínio

Use a [checagem pós-deploy](POST-DEPLOY.md) para registrar as respostas esperadas em cada entrada e comparar o Conecta antes e depois.

1. Em loopback, teste os hosts finais e os cabeçalhos esperados enquanto os DNS continuam como estão. O verificador local no checkout cobre este passo. Em AL2023, valide também a unidade systemd e o módulo realip. Use somente o teste manual de localhost para enviar cabeçalhos sintéticos.
2. Escolha um subdomínio temporário autorizado, por exemplo `qa-novomec.novomec.com.br`, com acesso restrito aos testadores aprovado antes de expor a rota. Faça uma cópia do include com esse hostname no lugar do canônico em cada ocorrência. Para testar o alias, use também `www.qa-novomec.novomec.com.br` somente se estiver coberto pelo certificado da borda e pela mesma política de acesso. O alias longo pode exigir `server_names_hash_bucket_size 64;` no contexto `http` se `nginx -t` apontar tamanho insuficiente. Ajuste a configuração efetiva existente em vez de declarar a diretiva duas vezes. No serviço separado em 3182, use temporariamente `AUTH_URL=https://qa-novomec.novomec.com.br`. O hostname de teste é o único DNS novo necessário para o smoke principal.
3. Pelo hostname de teste, confirme TLS na borda, health, host e esquema encaminhados, CSRF com `Secure`, `HttpOnly`, `SameSite=Lax` e sem `Domain`, login indisponível, noindex, robots, sitemap vazio e 404 de demo. Teste de duas origens autorizadas para verificar cotas independentes. Confirme que a borda sobrescreve o protocolo informado pelo cliente e entrega um único IP de visitante verificável em `CF-Connecting-IP`. Se houver Workers, regras de transformação ou Pseudo IPv4 em modo de sobrescrever cabeçalhos, confira o efeito sobre esses campos. Confira regras de cache por hostname e mantenha autenticação e respostas privadas fora do cache.
4. Somente em janela aprovada, registre o estado atual de `@` e `www` e confirme onde o Conecta continuará acessível. Prepare a configuração final com `AUTH_URL=https://novomec.com.br` e as duas rotas do túnel novo. Algumas ações do painel criam DNS automaticamente. Trate a criação dessas rotas finais como parte do corte aprovado. Confira saúde, redirects e cookies pela entrada real após a troca.

A separação serve também para OAuth. Ao autorizar o login posteriormente, use um cliente Web com callback exato `https://novomec.com.br/api/auth/callback/google` e teste com conta aprovada. O teste temporário de cookies usa o CSRF do Auth.js com Google desligado. [Google OAuth](https://developers.google.com/identity/protocols/oauth2/web-server)

## Rollback restrito à Novomec

Durante o teste temporário, retire apenas as rotas, registros DNS e política de acesso temporários da Novomec. No host, restaure ou retire o include da Novomec com `nginx -t` seguido de reload. Encerre somente o conector `cloudflared-novomec` e o serviço `freelimeira-public`, se necessário.

Após um corte autorizado, restaure exatamente os registros anteriores de `@` e `www`, incluindo alvo e estado de proxy, e cheque a entrada do Conecta. Retire somente os encaminhamentos do túnel dedicado à Novomec. Preserve o túnel do Conecta e todos os demais registros. O rollback de ingresso independe de alterações no banco.
