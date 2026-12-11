# Aceite pós-deploy do primeiro acesso da Novomec

O [verificador](post-deploy-check.mjs) usa Node 24, faz apenas GET, valida TLS em HTTPS e não segue redirecionamentos. Cada consulta começa sem sessão. A sonda de CSRF confere os atributos em memória e descarta os valores. O relatório mostra verificações e códigos HTTP sem imprimir corpos, cookies ou tokens. Os códigos de saída são 0 para as sondas aprovadas, 1 para falha, 2 para uso incorreto e 3 para a etapa que conferiu a restrição anônima e aguarda a sonda autorizada.

## 1. Prévia, primeiro acesso e túnel por loopback

Execute no host após a instalação, a partir da pasta deste roteiro. Use o modo da prévia que corresponde à entrada a verificar.

| Entrada da prévia | Modo |
| --- | --- |
| Acesso direto em 3181 com `AUTH_URL=http://127.0.0.1:3180` | `preview loopback-split` |
| Acesso direto em 3181 com `AUTH_URL=http://127.0.0.1:3181` | `preview 3181` |
| Acesso direto em 3181 com origem HTTPS configurada | `preview https "$origin"` |
| Origem 3180 testada no app em 3181 com cabeçalho Host 3180 | `preview` ou `preview 3180` |
| Proxy opcional em 3180 | `preview-proxy`, somente se o proxy estiver ativo |

Use `first-access https` se a origem do app na porta 3182 já for a URL HTTPS do túnel.

```bash
node post-deploy-check.mjs preview loopback-split
node post-deploy-check.mjs preview-proxy
node post-deploy-check.mjs first-access loopback
# Quando AUTH_URL em 3182 for HTTPS
node post-deploy-check.mjs first-access https
node post-deploy-check.mjs tunnel-origin qa
# Após preparar o vhost canônico
node post-deploy-check.mjs tunnel-origin canonical
systemctl is-active freelimeira-native.service freelimeira-public.service
systemctl is-active cloudflared-novomec.service
sudo ss -ltnp '( sport = :3180 or sport = :3181 or sport = :3182 or sport = :3183 )'
```

As portas em uso devem escutar só em loopback, com 3181 na unidade da prévia, 3182 na unidade de primeiro acesso e 3183 no Nginx da entrada do túnel. `tunnel-origin` usa somente o endereço local com Host, esquema e IP sintéticos. Rode cada variante quando seu hostname estiver no include e no `AUTH_URL` correspondente. Acrescente `--alias-configurado` ao modo `tunnel-origin qa` somente se o alias temporário fizer parte do include.

### Prévia em 3181 com origem HTTP em 3180

Confirme que o processo ativo usa `AUTH_URL=http://127.0.0.1:3180`. O modo `preview loopback-split` consulta `http://127.0.0.1:3181` com seu Host natural, mantém as seis checagens básicas e exige 307 em `/entrar`, com destino exato `http://127.0.0.1:3180/entrar`, e 421 em `/api/auth/providers` e `/api/auth/csrf`. A sonda compara o destino sem segui-lo. As duas portas são fixas e o modo não aceita endereços adicionais.

### Prévia em 3181 com origem HTTPS

Use este modo somente após confirmar que o processo ativo de `freelimeira-native.service` usa `AUTH_URL` em HTTPS. No AL2023, o comando abaixo lê o ambiente efetivo do processo e mostra somente a origem, depois de validar que o valor não contém credenciais, caminho, parâmetros ou fragmento. Ele deixa de fora as demais variáveis, inclusive chaves e senhas.

```bash
pid=$(systemctl show --property=MainPID --value freelimeira-native.service)
[[ $pid =~ ^[1-9][0-9]*$ ]] || exit 1
origin=$(sudo /usr/bin/node -e '
  const { readFileSync } = require("node:fs");
  try {
    const env = readFileSync("/proc/" + process.argv[1] + "/environ", "utf8").split("\0");
    const values = env.filter(entry => entry.startsWith("AUTH_URL="));
    if (values.length !== 1) throw new Error();
    const value = values[0].slice("AUTH_URL=".length);
    const url = new URL(value);
    if (url.protocol !== "https:" || ![url.origin, url.origin + "/"].includes(value)) throw new Error();
    console.log(url.origin);
  } catch {
    console.error("A prévia ativa não confirmou uma origem AUTH_URL HTTPS válida.");
    process.exitCode = 1;
  }
' "$pid") || exit 1
node post-deploy-check.mjs preview https "$origin"
```

A sonda consulta somente `http://127.0.0.1:3181`. Das seis checagens básicas, mantém todas e acrescenta três. `/entrar` deve responder 307 com `Location` exatamente igual à origem HTTPS informada seguida de `/entrar`. `/api/auth/providers` e `/api/auth/csrf` devem responder 421. O destino é comparado sem ser acessado. O resultado comprova a proteção da origem da prévia, enquanto o estado do Google e os cookies HTTPS são verificados nas sondas do túnel. O modo `preview-proxy` continua exigindo 404 nos endpoints de autenticação.

## 2. Hostname temporário restrito

Execute de uma estação autorizada depois que o operador configurar e restringir `qa-novomec.novomec.com.br` no túnel dedicado. Primeiro, a sonda anônima exige bloqueio de home, health, robots e CSRF. Se alguma rota retornar conteúdo sem passar pelo Access, pare o aceite.

```bash
node post-deploy-check.mjs qa-edge
```

Para completar a etapa automatizada, use `CF_ACCESS_CLIENT_ID` e `CF_ACCESS_CLIENT_SECRET` no ambiente do processo com um token de serviço já autorizado especificamente para essa aplicação Access. Carregue os valores por gerenciador de segredos ou entrada protegida, fora da linha de comando, do projeto e do relatório. As consultas com token só ocorrem depois que as anônimas passam e só vão para o hostname temporário por HTTPS. Se a política permitir somente pessoas autenticadas, o operador autorizado pode conferir a tabela abaixo em sessão própria e registrar apenas os resultados. [Cloudflare Access — service tokens](https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/)

## 3. Domínio após o corte autorizado

`canonical-edge` consulta o DNS e a borda efetivos do domínio e do alias. Execute somente depois do corte aprovado e da confirmação de uma rota independente para o Conecta Escola. A sonda local `tunnel-origin canonical` dispensa o corte e pode rodar antes.

```bash
node post-deploy-check.mjs canonical-edge --corte-autorizado
```

| Prova | Resultado esperado |
| --- | --- |
| Home e banco | Freela Limeira 200, `noindex, nofollow` no HTML e no cabeçalho do proxy. Health 200 com `{"status":"ok"}`, `no-store` e `noindex, nofollow`. Health ou CSRF servido de cache reprova a checagem. |
| Indexação e demo | `robots.txt` bloqueia `/`, sitemap vazio, `/dev/demo` e `/api/demo` 404. |
| Login desativado | `/entrar` informa Google indisponível, providers retorna `{}` e `/conta` anônimo redireciona para `/entrar`. O proxy opcional da prévia bloqueia `/entrar` e endpoints de autenticação com 404. O backend 3182 com origem HTTPS recusa endpoints Auth.js acessados direto por HTTP. |
| Cookies | Em HTTPS, `__Host-authjs.csrf-token` com `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/` e sem `Domain`. Em HTTP loopback, sem `Secure` ou prefixo `__Host-`. A sonda anônima não deve criar cookie de sessão. |
| Redirecionamento | No túnel, HTTP normal e alias HTTPS retornam 308 para o HTTPS canônico, preservando caminho e consulta. Na borda, o HTTP pode receber 301 por uma regra HTTPS existente. Callback pelo alias HTTPS retorna 421. Callback entregue à origem local como HTTP também retorna 421. |

## Conecta Escola

Registre uma linha de base **no servidor que já hospeda o Conecta**, antes de configurar o novo hostname ou cortar os registros. Peça ao operador local os nomes reais das unidades, o listener, o vhost e uma rota anônima de leitura com marcador estável. Identifique também a entrada independente que continuará servindo o Conecta após o corte. O HTTP 200 do domínio compartilhado, sozinho, não identifica qual aplicação respondeu.

```bash
# Use somente valores já confirmados pelo operador do Conecta.
systemctl show "$CONECTA_UNIT" -p LoadState -p ActiveState -p SubState -p MainPID -p ActiveEnterTimestamp
systemctl show "$CONECTA_TUNNEL_UNIT" -p LoadState -p ActiveState -p SubState -p MainPID -p ActiveEnterTimestamp
sudo ss -ltnp
sudo sha256sum -- "$CONECTA_VHOST_FILE"
set -o pipefail
curl -q --noproxy '*' --max-time 10 -fsS -H "Host: $CONECTA_HOST" "$CONECTA_LOOPBACK_SMOKE_URL" |
  grep -F -- "$CONECTA_PUBLIC_MARKER" >/dev/null
curl -q --max-time 10 -fsS "$CONECTA_INDEPENDENT_SMOKE_URL" |
  grep -F -- "$CONECTA_PUBLIC_MARKER" >/dev/null
```

No primeiro curl, use HTTP de loopback com o Host correto. Se a origem só responder HTTPS, mantenha a validação de certificado e use `curl --resolve` com hostname e listener informados pelo operador. Repita os mesmos comandos depois e compare unidade ativa, PID, horário de ativação, listener, checksum do vhost e marcador da aplicação. Para conectores sem systemd, registre a identidade e o tempo de execução pelo gerenciador existente. Interrompa o aceite se houver divergência sem explicação ou se faltar a rota independente após o corte. Preserve serviço, origem, túnel, token e configuração do Conecta.

## Limites do aceite

- O roteiro verifica acesso anônimo e CSRF com Google desligado. OAuth real exige cliente Web aprovado, segredo válido guardado no host, público e tela de consentimento válidos e a URI exata `https://novomec.com.br/api/auth/callback/google`. Teste depois PKCE, state, callback, cookies de sessão, retorno para `/conta` e saída com conta autorizada. [Google OAuth para aplicações web](https://developers.google.com/identity/protocols/oauth2/web-server)
- O piloto depende de aprovação de Giovani para público e convites, retenção e moderação conforme D6 e D8, limites provisórios e autorização do corte. A restrição de acesso deve ser verificada no ponto de entrada. `noindex` é uma instrução de indexação.
- Registre data, release, modo, contagem e resultado por etapa, comportamento do Conecta e exceções. Guarde somente os resultados da sonda, sem valores de cabeçalhos, sessões, credenciais ou consultas de OAuth.
