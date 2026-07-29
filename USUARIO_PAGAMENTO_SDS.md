# USUÁRIO, TENANCY, ATIVAÇÃO E PAGAMENTOS — SDS

**Arquivo:** `USUARIO_PAGAMENTO_SDS.md`  
**Tipo:** Software Design Specification  
**Status:** Especificação normativa para implementação  
**Produto:** NovoMec  
**Site informado:** `www.novomec.com.br`  
**Produto Stripe de teste:** `prod_UyXz90PDUdKIkV`  
**Produto Stripe:** Billing / assinaturas recorrentes  
**Stack:** Next.js + React + TypeScript + Tailwind CSS + shadcn/ui + Prisma + SQLite  
**Escopo atual:** desenvolvimento, integração e testes locais  
**Fora do escopo atual:** deploy, VPS, domínio em produção e troca para chaves live  
**Documentos relacionados:** `SDD_fullstack.md`, `SDD_identidade.md`, `SDD_QA.md` e `SDD_mobile_first.md`

---

# 0. Objetivo

Este documento especifica a implementação completa de:

1. cadastro de empresas assinantes;
2. ativação de conta por código enviado por e-mail;
3. autenticação segura;
4. usuários, papéis e permissões;
5. tenant próprio para cada empresa;
6. isolamento dos dados de cada tenant;
7. integração com Stripe Billing;
8. assinatura recorrente por Stripe Checkout;
9. gerenciamento pelo Stripe Customer Portal;
10. sincronização de pagamentos por webhook;
11. bloqueio por falta de pagamento;
12. reativação automática após pagamento;
13. preservação integral do tenant durante inadimplência;
14. trilha de auditoria;
15. testes locais completos.

O fluxo principal deverá ser:

```text
Cadastro da empresa
        ↓
Envio do código de ativação
        ↓
Validação do e-mail
        ↓
Criação do tenant
        ↓
Definição da senha
        ↓
Pagamento no Stripe Checkout
        ↓
Webhook confirma o pagamento
        ↓
Acesso completo liberado
```

Na renovação:

```text
Stripe gera a fatura
        ↓
Pagamento confirmado
        ↓
invoice.paid
        ↓
Novo período de acesso registrado
```

Em caso de falha:

```text
Pagamento falha
        ↓
invoice.payment_failed
        ↓
Aviso e tentativa de recuperação
        ↓
Período pago termina
        ↓
Acesso operacional bloqueado
        ↓
Tenant e dados são preservados
        ↓
Cliente atualiza/paga
        ↓
invoice.paid
        ↓
Acesso restaurado automaticamente
```

---

# 1. Decisões arquiteturais obrigatórias

## 1.1 Stripe é a fonte financeira

A Stripe é a fonte de verdade para:

- Customer;
- Product;
- Price;
- Checkout Session;
- Subscription;
- Invoice;
- PaymentIntent;
- pagamento;
- falha de pagamento;
- cancelamento;
- renovação.

O banco local mantém uma réplica operacional mínima para:

- autorização;
- bloqueio;
- exibição de status;
- auditoria;
- correlação;
- tolerância a indisponibilidade temporária.

A aplicação não deve permitir que o front-end declare uma assinatura como paga.

## 1.2 Webhook é a confirmação

A página de sucesso do Checkout não libera acesso por conta própria.

```text
Redirect de sucesso ≠ pagamento confirmado
```

Acesso somente poderá ser alterado por:

- webhook Stripe validado; ou
- rotina administrativa de reconciliação que consulta a Stripe no servidor.

## 1.3 Product não substitui Price

O produto configurado é:

```env
STRIPE_PRODUCT_ID="prod_UyXz90PDUdKIkV"
```

Para criar uma assinatura, é obrigatório possuir um Price recorrente:

```text
price_...
```

O sistema deverá usar:

```env
STRIPE_PRICE_ID="price_..."
```

ou, preferencialmente para evolução de catálogo:

```env
STRIPE_PRICE_LOOKUP_KEY="novomec_standard_monthly"
```

O backend deverá verificar que o Price:

- existe;
- está ativo;
- é recorrente;
- pertence ao produto `prod_UyXz90PDUdKIkV`;
- está no mesmo modo da chave usada;
- possui moeda e intervalo esperados.

O front-end nunca poderá informar livremente um Price arbitrário.

## 1.4 Nenhum dado de cartão no NovoMec

O NovoMec não deverá:

- armazenar número de cartão;
- armazenar CVC;
- criar formulário próprio de cartão nesta fase;
- registrar dados completos do meio de pagamento;
- receber a chave secreta no navegador.

Checkout e Customer Portal hospedados pela Stripe deverão ser usados.

## 1.5 Tenant não é apagado por inadimplência

Inadimplência altera acesso, não existência.

```text
PAYMENT_REQUIRED → bloqueia funções operacionais
```

Ela não deverá:

- apagar a empresa;
- apagar usuários;
- apagar clientes da oficina;
- apagar veículos;
- apagar consultas;
- apagar checklists;
- apagar fotos;
- apagar histórico.

Exclusão de dados é outro processo, explícito e auditável.

---

# 2. Terminologia

Para evitar conflito com “cliente da oficina”:

| Termo | Significado |
|---|---|
| Assinante | empresa que paga pelo NovoMec |
| Tenant | espaço isolado do assinante |
| Proprietário | usuário principal do tenant |
| Membro | usuário vinculado ao tenant |
| Cliente da oficina | consumidor atendido pela oficina |
| Customer Stripe | objeto `cus_...` |
| Subscription Stripe | objeto `sub_...` |
| Invoice Stripe | objeto `in_...` |
| Price Stripe | objeto `price_...` |
| Product Stripe | objeto `prod_...` |

---

# 3. Arquitetura multi-tenant

## 3.1 Modelo recomendado para SQLite local

Adotar arquitetura de dois planos:

```text
CONTROL PLANE
control.db
├── autenticação
├── usuários
├── tenants
├── memberships
├── sessões
├── ativação
├── billing
├── webhooks
└── auditoria

DATA PLANE
data/tenants/<tenant-id>/tenant.db
├── clientes da oficina
├── veículos
├── consultas
├── checklists
├── evidências
├── recomendações
└── demais dados operacionais
```

Cada tenant deverá possuir seu próprio arquivo SQLite.

Essa decisão fornece separação física local entre empresas, além do isolamento lógico.

## 3.2 Estrutura de diretórios

```text
data/
├── control/
│   └── control.db
├── tenant-template/
│   └── tenant-template.db
└── tenants/
    └── <uuid-do-tenant>/
        ├── tenant.db
        └── storage/
```

Regras:

- o identificador do tenant deve ser UUID/CUID gerado no servidor;
- o caminho nunca deve vir do cliente;
- nomes de empresa nunca devem compor o caminho;
- arquivos devem ficar fora de `public`;
- o tenant suspenso permanece no mesmo local;
- acesso ao diretório deve ser restrito ao processo da aplicação;
- não usar placa, CNPJ, e-mail ou slug como nome de arquivo.

## 3.3 Dois Prisma Clients

Estrutura recomendada:

```text
prisma/
├── control/
│   ├── schema.prisma
│   └── migrations/
└── tenant/
    ├── schema.prisma
    └── migrations/

src/
├── control-db/
│   └── client.ts
└── tenant-db/
    ├── client-factory.ts
    ├── migration.ts
    └── provisioning.ts
```

Gerar clientes distintos:

```text
ControlPrismaClient
TenantPrismaClient
```

Nenhum código client-side poderá importar qualquer Prisma Client.

## 3.4 Resolução segura do banco

O fluxo deverá ser:

```text
Sessão válida
   ↓
activeTenantId
   ↓
Membership validada
   ↓
TenantRegistry consultado no control.db
   ↓
storageKey recuperado
   ↓
caminho absoluto calculado pelo servidor
   ↓
TenantPrismaClient criado ou reutilizado
```

É proibido:

```ts
getTenantDb(request.body.tenantPath)
```

É obrigatório:

```ts
getTenantDb(session.activeTenantId)
```

## 3.5 Cache de clientes Prisma

Como poderá haver vários arquivos SQLite:

- usar cache LRU;
- limitar clientes abertos;
- desconectar clientes ociosos;
- remover cache em migração;
- evitar criar cliente a cada query;
- tratar hot reload local;
- testar concorrência.

## 3.6 Provisionamento do tenant

Serviço:

```text
TenantProvisioningService
```

Etapas:

1. criar registro `Tenant` com status `PROVISIONING`;
2. reservar `storageKey`;
3. criar diretório;
4. criar banco a partir do template migrado ou aplicar migrations;
5. validar schema;
6. criar dados iniciais;
7. marcar `PENDING_PAYMENT`;
8. registrar auditoria.

Em falha:

- marcar `PROVISIONING_FAILED`;
- não liberar login operacional;
- remover arquivos incompletos quando seguro;
- preservar logs;
- permitir retry idempotente.

## 3.7 Migração de todos os tenants

Criar comando:

```bash
npm run tenant:migrate-all
```

O comando deverá:

- enumerar tenants ativos e suspensos;
- criar backup local antes da alteração destrutiva;
- aplicar migrations em sequência;
- registrar versão;
- continuar ou parar conforme estratégia;
- produzir relatório;
- não ignorar tenants inadimplentes.

Tenant suspenso também precisa receber migrations para poder ser reativado.

---

# 4. Modelo de identidade e acesso

## 4.1 Papéis

Papéis de plataforma:

```text
PLATFORM_ADMIN
PLATFORM_SUPPORT
```

Papéis do tenant:

```text
OWNER
ADMIN
TECHNICIAN
VIEWER
```

Permissões mínimas:

| Ação | Owner | Admin | Technician | Viewer |
|---|---:|---:|---:|---:|
| Gerenciar cobrança | Sim | Opcional | Não | Não |
| Gerenciar membros | Sim | Sim | Não | Não |
| Configurar tenant | Sim | Sim | Não | Não |
| Realizar checklist | Sim | Sim | Sim | Não |
| Consultar histórico | Sim | Sim | Sim | Sim |
| Excluir dados críticos | Sim | Configurável | Não | Não |

## 4.2 Membership

Um usuário poderá participar de um ou mais tenants.

A sessão deverá conter ou resolver:

```text
userId
sessionId
activeTenantId
membershipId
role
```

O `activeTenantId` não concede acesso sozinho. A membership deverá ser validada no servidor.

## 4.3 Superadmin

Acesso de plataforma não deverá consultar dados operacionais automaticamente.

Quando suporte precisar abrir um tenant:

- exigir ação explícita;
- registrar motivo;
- criar sessão de suporte temporária;
- preferir somente leitura;
- mostrar banner;
- auditar início e fim.

---

# 5. Fluxo de cadastro

## 5.1 Modos suportados

### Cadastro público

O interessado acessa:

```text
/cadastro
```

### Cadastro pelo administrador NovoMec

O administrador acessa:

```text
/admin/assinantes/novo
```

Ambos usam o mesmo serviço de domínio.

## 5.2 Dados iniciais

Campos mínimos:

- nome da empresa;
- nome do responsável;
- e-mail;
- telefone opcional;
- CNPJ/CPF opcional, conforme decisão de negócio;
- aceite dos termos;
- aceite da política de privacidade.

Não solicitar senha antes de verificar o e-mail, salvo decisão posterior documentada.

## 5.3 RegistrationIntent

O primeiro envio cria:

```text
RegistrationIntent
```

Ele não cria imediatamente o banco do tenant.

Campos:

```text
id
companyName
ownerName
emailNormalized
phoneNormalized?
documentEncrypted?
source
status
createdAt
expiresAt
verifiedAt?
ipHash?
userAgentSummary?
```

Estados:

```text
STARTED
CODE_SENT
EMAIL_VERIFIED
TENANT_PROVISIONING
PENDING_PASSWORD
PENDING_PAYMENT
COMPLETED
EXPIRED
REJECTED
```

## 5.4 Duplicidade

Antes de enviar o código:

- normalizar e-mail;
- pesquisar usuário existente;
- pesquisar convite existente;
- pesquisar intent ativa;
- não revelar detalhes indevidos.

Mensagem pública:

```text
Se o endereço puder ser utilizado, enviaremos as instruções.
```

O cadastro autenticado pelo administrador pode receber mensagem detalhada.

---

# 6. Código de ativação

## 6.1 Formato

Usar código numérico de seis dígitos para conveniência mobile:

```text
482 917
```

Segurança obrigatória:

- gerado com CSPRNG;
- validade de 15 minutos;
- armazenado somente como hash;
- uso único;
- vinculado ao intent e ao e-mail;
- máximo de cinco tentativas;
- cooldown de reenvio de 60 segundos;
- limite por e-mail;
- limite por IP;
- invalidação dos códigos anteriores após reenvio;
- auditoria sem registrar o código.

## 6.2 Hash

O banco nunca deverá guardar:

```text
activationCode = "482917"
```

Guardar:

```text
codeHash
codeSalt
expiresAt
attemptCount
consumedAt
```

Pode ser usado HMAC-SHA-256 com pepper server-side ou hash seguro equivalente.

## 6.3 Verificação

A verificação deverá ser transacional:

1. localizar challenge ativo;
2. conferir expiração;
3. conferir bloqueio;
4. comparar hash em tempo constante;
5. incrementar tentativa em falha;
6. consumir challenge em sucesso;
7. marcar e-mail verificado;
8. avançar o intent;
9. impedir reutilização.

## 6.4 Reenvio

O reenvio:

- invalida challenge anterior;
- não cria múltiplos e-mails em paralelo;
- respeita rate limit;
- mantém o mesmo RegistrationIntent;
- não provisiona múltiplos tenants.

## 6.5 Link de ativação

O e-mail pode incluir botão com token opaco além do código.

O botão é conveniência. O código continua disponível.

Token do link:

- alta entropia;
- hash no banco;
- expiração;
- uso único;
- não conter dados pessoais;
- não conter senha;
- não conter tenant path.

---

# 7. E-mail de ativação

## 7.1 Biblioteca

Usar React Email ou template equivalente compatível com renderização server-side.

Estrutura:

```text
emails/
├── activation-email.tsx
├── payment-failed-email.tsx
├── access-restored-email.tsx
└── components/
```

## 7.2 Template visual

Aplicar identidade NovoMec:

- cinza escuro quente;
- mostarda no CTA;
- laranja em detalhes técnicos;
- texto claro;
- card central;
- logo;
- responsividade;
- versão HTML;
- versão texto puro.

Conteúdo:

```text
Ative sua conta NovoMec

Olá, <nome>.

Use este código para confirmar seu e-mail:

482 917

O código expira em 15 minutos.

[ATIVAR MINHA CONTA]

Se você não solicitou este cadastro, ignore esta mensagem.
```

## 7.3 Assunto

```text
Seu código de ativação NovoMec
```

Não incluir o código no assunto.

## 7.4 Ambiente local

Criar adapter:

```ts
interface EmailProvider {
  send(message: EmailMessage): Promise<EmailDeliveryResult>;
}
```

Implementações:

```text
LocalFileEmailProvider
SmtpEmailProvider
ResendEmailProvider — opcional futuro
```

No desenvolvimento local, `LocalFileEmailProvider` deverá:

- renderizar HTML;
- renderizar texto;
- gravar em `data/dev-mail/`;
- criar registro `EmailOutbox`;
- permitir visualização em rota somente de desenvolvimento.

Rota:

```text
/dev/mailbox
```

Requisitos:

- inexistente ou 404 fora de desenvolvimento;
- não exibir segredos;
- acesso apenas local;
- permitir abrir o template;
- permitir copiar o código somente em desenvolvimento.

## 7.5 Outbox

Tabela central:

```text
EmailOutbox
```

Campos:

```text
id
template
recipientMasked
recipientEncrypted?
subject
provider
status
attempts
lastErrorCode?
createdAt
sentAt?
```

O código de ativação em texto puro não deverá ficar persistido na outbox.

---

# 8. Criação do tenant e usuário proprietário

## 8.1 Após verificar e-mail

Etapas:

1. verificar idempotência;
2. criar `User`;
3. criar `Tenant`;
4. criar `TenantMembership` como `OWNER`;
5. provisionar tenant DB;
6. marcar `emailVerifiedAt`;
7. gerar etapa de definição de senha;
8. marcar tenant `PENDING_PAYMENT`.

## 8.2 Estados do tenant

```text
PROVISIONING
PROVISIONING_FAILED
PENDING_PAYMENT
ACTIVE
PAYMENT_REQUIRED
SUSPENDED_MANUAL
CANCELED
ARCHIVED
```

`PAYMENT_REQUIRED` bloqueia operação, mas mantém os dados.

## 8.3 Slug

O slug:

- é amigável;
- não é fronteira de segurança;
- pode ser alterado;
- não identifica o arquivo SQLite;
- deve ser único;
- deve ser normalizado.

A segurança sempre depende do ID interno e da membership.

---

# 9. Senha e autenticação

## 9.1 Senha

Requisitos:

- mínimo recomendado de 12 caracteres;
- permitir passphrases;
- máximo razoável para evitar abuso;
- não exigir trocas periódicas arbitrárias;
- não truncar silenciosamente;
- não registrar;
- não enviar por e-mail.

Hash:

```text
Argon2id
```

Usar biblioteca madura e parâmetros calibrados no notebook.

## 9.2 Sessão

Usar token opaco:

- 32 bytes aleatórios;
- token enviado somente no cookie;
- hash SHA-256 armazenado;
- rotação após login;
- revogação no logout;
- expiração ociosa;
- expiração absoluta.

Cookie:

```text
HttpOnly
SameSite=Lax
Path=/
Secure=true somente sob HTTPS
```

Nome sugerido:

```text
novomec_session
```

## 9.3 Proteção CSRF

Para mutações:

- validar Origin/Host;
- não alterar dados por GET;
- usar token CSRF quando aplicável;
- manter SameSite;
- proteger Route Handlers;
- não confiar apenas em UI.

## 9.4 Rate limiting

Aplicar em:

- cadastro;
- ativação;
- reenvio;
- login;
- recuperação de senha;
- criação de Checkout Session;
- Customer Portal.

Como o sistema é local, criar provider de rate limit em SQLite/memória com interface substituível.

## 9.5 Recuperação de senha

Fluxo semelhante à ativação:

- resposta neutra;
- token de uso único;
- expiração;
- invalidar sessões após redefinição;
- auditar;
- não revelar existência da conta.

---

# 10. Controle de acesso por pagamento

## 10.1 Estados internos de billing

```text
NOT_STARTED
CHECKOUT_PENDING
INCOMPLETE
TRIALING
ACTIVE
PAST_DUE
PAYMENT_REQUIRED
UNPAID
PAUSED
CANCELED
ERROR
```

## 10.2 Campos centrais

```text
BillingAccount
├── tenantId
├── stripeCustomerId
├── stripeSubscriptionId
├── stripeProductId
├── stripePriceId
├── stripeSubscriptionStatus
├── billingStatus
├── currentPeriodStart
├── currentPeriodEnd
├── accessUntil
├── cancelAtPeriodEnd
├── canceledAt
├── lastInvoiceId
├── lastPaidInvoiceId
├── lastPaymentFailedAt
├── lastWebhookAt
└── reconciliationRequired
```

## 10.3 `accessUntil`

O acesso operacional deverá ser derivado de um período pago ou trial confirmado.

`accessUntil` deverá ser atualizado por:

- `invoice.paid`;
- início de trial válido;
- ajuste administrativo auditado, se autorizado.

Não estender acesso por:

- redirect do Checkout;
- estado client-side;
- botão clicado;
- `checkout.session.completed` sem validação financeira;
- simples existência de Customer;
- simples existência de Subscription.

## 10.4 Matriz de acesso

| Stripe/local | Acesso |
|---|---|
| `trialing`, trial ainda válido | Completo |
| `active`, `accessUntil` futuro | Completo |
| `past_due`, período pago ainda válido | Completo com aviso |
| `past_due`, período pago expirado | Somente cobrança |
| `incomplete` | Somente cobrança |
| `incomplete_expired` | Somente cobrança |
| `unpaid` | Somente cobrança |
| `paused` | Somente cobrança |
| `canceled`, período ainda válido | Completo até `accessUntil` |
| `canceled`, período expirado | Somente cobrança |
| suspensão manual | Bloqueado conforme motivo |

## 10.5 Modo somente cobrança

Rotas permitidas:

```text
/conta
/cobranca
/cobranca/sucesso
/cobranca/erro
/api/stripe/checkout
/api/stripe/portal
/logout
/suporte
```

Rotas operacionais bloqueadas:

```text
/app
/consultas
/checklists
/clientes
/veiculos
/configuracoes-operacionais
```

A interface deverá mostrar:

```text
Pagamento necessário

Seus dados continuam preservados.
Atualize o pagamento para recuperar o acesso.

[REGULARIZAR PAGAMENTO]
```

## 10.6 Gating no servidor

Não depender somente de `middleware.ts`.

Criar:

```ts
requireAuthenticatedUser()
requireTenantMembership()
requireTenantOperationalAccess()
requireTenantBillingAccess()
requireTenantRole()
```

O layout protegido deve executar a verificação em runtime Node.

Toda Server Action e Route Handler também deve verificar acesso.

Exemplo:

```ts
export async function createChecklist(input: unknown) {
  const context = await requireTenantOperationalAccess();
  const data = checklistSchema.parse(input);
  const db = await getTenantDb(context.tenantId);

  return db.inspection.create({
    data: {
      ...data,
      createdByUserId: context.userId
    }
  });
}
```

## 10.7 Tenant suspenso

Ao bloquear:

- não abrir o tenant DB para rotas operacionais;
- permitir leitura de informações de cobrança no control DB;
- manter backups;
- manter migrations;
- não renomear o diretório;
- não remover fotos;
- registrar `suspendedAt`.

---

# 11. Configuração Stripe

## 11.1 Variáveis

Criar `.env.example`:

```env
APP_URL="http://localhost:3000"

STRIPE_SECRET_KEY="sk_test_COLE_LOCALMENTE"
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY="pk_test_COLE_LOCALMENTE"
STRIPE_WEBHOOK_SECRET="whsec_GERADO_PELO_STRIPE_CLI"

STRIPE_PRODUCT_ID="prod_UyXz90PDUdKIkV"
STRIPE_PRICE_ID="price_PREENCHER"
STRIPE_PRICE_LOOKUP_KEY="novomec_standard_monthly"

STRIPE_MODE="test"
BILLING_GRACE_PERIOD_DAYS="0"

SESSION_SECRET="GERAR_LOCALMENTE"
ACTIVATION_CODE_PEPPER="GERAR_LOCALMENTE"
```

Regras:

- `.env.local` no `.gitignore`;
- nenhuma chave secreta em markdown, código ou commit;
- somente a publicável pode usar prefixo `NEXT_PUBLIC_`;
- webhook secret é diferente da API secret;
- test e live nunca podem ser misturados.

## 11.2 Descobrir o Price

Com Stripe CLI autenticado:

```bash
stripe prices list \
  --product prod_UyXz90PDUdKIkV \
  --active true \
  --limit 20
```

Selecionar o Price recorrente correto e gravar em:

```env
STRIPE_PRICE_ID="price_..."
```

Se não houver Price, criá-lo no Stripe Dashboard dentro do produto, definindo:

- valor;
- moeda;
- recorrência;
- intervalo;
- nome interno;
- lookup key.

Não criar um novo Price a cada Checkout.

## 11.3 Cliente Stripe server-only

Arquivo:

```text
src/billing/stripe.ts
```

Responsabilidades:

- validar env;
- instanciar SDK oficial;
- fixar API version testada;
- configurar retries limitados;
- nunca exportar para Client Components;
- fornecer helpers tipados.

## 11.4 Validação do catálogo

Na inicialização ou comando:

```bash
npm run billing:validate-catalog
```

Validar:

- Product;
- Price;
- associação;
- recorrência;
- atividade;
- moeda;
- intervalo;
- livemode;
- lookup key.

Falha deverá impedir criação de Checkout, não derrubar páginas sem cobrança.

---

# 12. Customer Stripe

## 12.1 Momento de criação

Criar Customer apenas quando:

- tenant foi ativado;
- proprietário está autenticado;
- checkout será iniciado;
- ainda não existe `stripeCustomerId`.

## 12.2 Idempotência

Usar chave:

```text
customer:create:<tenantId>
```

ou UUID persistido por operação.

## 12.3 Metadados

Permitidos:

```text
tenantId
app=novomec
environment=test
```

Evitar:

- CNPJ completo;
- placa;
- dados de clientes da oficina;
- senha;
- activation code;
- tenant database path.

## 12.4 Duplicidade

Antes de criar:

1. verificar `stripeCustomerId` local;
2. se ausente, criar com idempotency key;
3. persistir em transação;
4. em estado indeterminado, reconciliar antes de repetir.

---

# 13. Stripe Checkout

## 13.1 Endpoint

```text
POST /api/stripe/checkout
```

Pré-condições:

- sessão válida;
- membership Owner ou permissão de billing;
- e-mail verificado;
- tenant provisionado;
- tenant não arquivado;
- rate limit;
- catálogo válido.

## 13.2 Parâmetros

Criar Checkout Session no servidor:

```ts
{
  mode: "subscription",
  customer: stripeCustomerId,
  line_items: [
    {
      price: validatedPriceId,
      quantity: 1
    }
  ],
  client_reference_id: tenantId,
  success_url:
    `${APP_URL}/cobranca/sucesso?session_id={CHECKOUT_SESSION_ID}`,
  cancel_url:
    `${APP_URL}/cobranca`,
  metadata: {
    tenantId
  },
  subscription_data: {
    metadata: {
      tenantId
    }
  }
}
```

Configurações opcionais somente após decisão:

- promoção;
- tax;
- trial;
- coleta de endereço;
- termos customizados.

## 13.3 Price no front-end

O front-end poderá mostrar informações retornadas pelo backend, mas não poderá enviar um Price ID arbitrário.

Para plano único:

```text
backend escolhe o Price configurado
```

## 13.4 Idempotency key

Usar operação persistida:

```text
checkout:<tenantId>:<checkoutAttemptId>
```

Cliques repetidos não devem criar várias assinaturas.

## 13.5 Assinatura existente

Antes do Checkout:

- se existir assinatura ativa, redirecionar para portal;
- se existir checkout aberto válido, reutilizar quando possível;
- se existir assinatura incompleta, oferecer concluir pagamento;
- se existir assinatura cancelada, criar novo Checkout;
- impedir múltiplas assinaturas simultâneas para o mesmo tenant.

## 13.6 Página de sucesso

A página:

```text
/cobranca/sucesso
```

deve mostrar:

```text
Estamos confirmando sua assinatura.
```

Ela deverá consultar o estado local com polling limitado.

Não deverá atualizar banco diretamente com base no `session_id`.

Estados:

- confirmando;
- ativo;
- ação necessária;
- ainda processando;
- erro recuperável.

---

# 14. Customer Portal

## 14.1 Endpoint

```text
POST /api/stripe/portal
```

Pré-condições:

- usuário autenticado;
- permissão de billing;
- Customer pertence ao tenant;
- return URL allowlisted.

## 14.2 Uso

O portal deverá permitir, conforme configuração do Dashboard:

- atualizar método de pagamento;
- visualizar faturas;
- pagar fatura;
- baixar documentos de cobrança;
- cancelar;
- alterar plano futuramente.

## 14.3 Segurança

Nunca aceitar do cliente:

```text
customerId
returnUrl arbitrária
```

Recuperar `customerId` do banco pelo tenant autenticado.

`return_url` deverá vir de constante server-side.

---

# 15. Webhook Stripe

## 15.1 Endpoint

```text
POST /api/stripe/webhook
```

Runtime:

```text
Node.js
```

## 15.2 Corpo bruto

A verificação exige o corpo bruto.

Exemplo conceitual em Route Handler:

```ts
export const runtime = "nodejs";

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");

  if (!signature) {
    return new Response("Missing signature", { status: 400 });
  }

  const rawBody = await request.text();

  const event = stripe.webhooks.constructEvent(
    rawBody,
    signature,
    env.STRIPE_WEBHOOK_SECRET
  );

  await processStripeWebhook(event);

  return Response.json({ received: true });
}
```

Não executar `request.json()` antes da verificação.

## 15.3 Eventos necessários

Assinar somente:

```text
checkout.session.completed
customer.subscription.created
customer.subscription.updated
customer.subscription.deleted
customer.subscription.paused
customer.subscription.resumed
invoice.paid
invoice.payment_failed
invoice.payment_action_required
invoice.finalization_failed
invoice.updated
```

Opcional:

```text
invoice.upcoming
customer.subscription.trial_will_end
entitlements.active_entitlement_summary.updated
```

## 15.4 Inbox idempotente

Tabela:

```text
StripeWebhookEvent
```

Campos:

```text
id
stripeEventId UNIQUE
eventType
stripeObjectId
stripeCustomerId?
tenantId?
eventCreatedAt
status
attempts
lastErrorCode?
lastErrorMessageSanitized?
receivedAt
processingStartedAt?
processedAt?
```

Estados:

```text
RECEIVED
PROCESSING
PROCESSED
FAILED_RETRYABLE
FAILED_PERMANENT
IGNORED
```

## 15.5 Eventos duplicados

Ao receber evento já existente:

- `PROCESSED`: responder 200;
- `PROCESSING`: evitar concorrência e responder conforme lease;
- `FAILED_RETRYABLE`: tentar novamente;
- `RECEIVED`: processar;
- `FAILED_PERMANENT`: responder 200 somente após triagem explícita.

Não aplicar a mesma renovação duas vezes.

## 15.6 Eventos fora de ordem

O processador não deve depender da sequência.

Para eventos críticos:

- recuperar Subscription atual na Stripe;
- recuperar Invoice quando necessário;
- reconciliar estado;
- comparar IDs;
- não voltar `accessUntil` para data antiga;
- não sobrescrever estado mais recente com snapshot antigo.

## 15.7 Transação local

Ao processar:

1. adquirir lease do evento;
2. resolver tenant por metadata/customer/subscription;
3. buscar estado atual na Stripe se necessário;
4. atualizar `BillingAccount`;
5. atualizar `Tenant.status`;
6. registrar auditoria;
7. marcar evento processado.

## 15.8 Resposta e retry

Erros transitórios:

- conexão;
- 429;
- 5xx;
- lock temporário.

Devem resultar em processamento retryable.

Erros permanentes:

- Customer sem correlação;
- Product inesperado;
- Price não autorizado;
- assinatura de outra conta.

Devem gerar alerta e não liberar acesso.

---

# 16. Mapeamento dos eventos

## 16.1 `checkout.session.completed`

Ações:

- validar modo `subscription`;
- resolver tenant por `client_reference_id` e metadata;
- validar Customer;
- persistir Subscription ID;
- buscar Subscription atual;
- marcar checkout concluído;
- não liberar acesso sem estado financeiro/trial válido;
- registrar auditoria.

## 16.2 `customer.subscription.created`

Ações:

- validar Customer;
- validar Product/Price;
- persistir status;
- persistir período;
- persistir `cancel_at_period_end`;
- calcular acesso apenas conforme regras.

## 16.3 `customer.subscription.updated`

Ações:

- sincronizar status;
- Price;
- período;
- cancelamento no fim;
- trial;
- pause;
- mudança de plano;
- não reduzir `accessUntil` por evento antigo.

## 16.4 `invoice.paid`

Evento principal para renovação.

Ações:

1. validar Customer;
2. resolver Subscription;
3. validar Product/Price;
4. verificar `invoice.paid`;
5. obter período atual;
6. definir `accessUntil`;
7. atualizar `lastPaidInvoiceId`;
8. definir billing `ACTIVE`;
9. definir tenant `ACTIVE`, salvo suspensão manual;
10. registrar reativação se estava bloqueado;
11. enviar e-mail de acesso restaurado opcional.

## 16.5 `invoice.payment_failed`

Ações:

- marcar `PAST_DUE`;
- registrar tentativa;
- registrar `lastPaymentFailedAt`;
- manter acesso somente até `accessUntil`;
- mostrar banner;
- oferecer portal;
- nunca apagar dados.

## 16.6 `invoice.payment_action_required`

Ações:

- marcar ação necessária;
- mostrar CTA para portal/Checkout;
- não presumir pagamento;
- bloquear se o período pago expirou.

## 16.7 `customer.subscription.deleted`

Ações:

- marcar `CANCELED`;
- registrar cancelamento;
- manter acesso somente até `accessUntil`, caso ainda válido;
- após expiração, modo somente cobrança;
- preservar tenant.

## 16.8 `paused`

Ações:

- marcar `PAUSED`;
- bloquear operação;
- oferecer regularização;
- preservar dados.

## 16.9 `resumed`

Ações:

- buscar assinatura;
- reconciliar pagamento;
- liberar apenas quando condição de acesso for atendida.

---

# 17. Reconciliação

Webhooks podem falhar ou chegar fora de ordem.

Criar serviço:

```text
BillingReconciliationService
```

Comando:

```bash
npm run billing:reconcile
```

Modos:

```bash
npm run billing:reconcile -- --tenant <tenant-id>
npm run billing:reconcile -- --all
```

A rotina deverá:

- consultar Subscription;
- consultar última Invoice;
- validar Customer;
- validar Product/Price;
- recalcular estado;
- atualizar local;
- registrar divergência;
- nunca conceder acesso a produto não autorizado.

Executar também:

- ao abrir página de billing, com debounce;
- após erro indeterminado;
- em ferramenta administrativa;
- antes de uma decisão manual de suporte.

---

# 18. Tratamento de erros Stripe

## 18.1 Referência

Usar como referência normativa:

```text
https://docs.stripe.com/api/errors
```

## 18.2 HTTP

| Código | Tratamento |
|---:|---|
| 400 | erro de integração ou parâmetro |
| 401 | chave inválida; falha de configuração |
| 402 | solicitação válida, pagamento falhou |
| 403 | chave sem permissão |
| 404 | recurso inexistente ou modo incorreto |
| 409 | conflito/idempotência |
| 424 | dependência externa falhou |
| 429 | rate limit; retry com backoff |
| 500–504 | estado possivelmente indeterminado; reconciliar |

## 18.3 Tipos

Tratar:

```text
card_error
invalid_request_error
authentication_error
permission_error
rate_limit_error
idempotency_error
api_connection_error
api_error
```

## 18.4 Mensagem ao usuário

Nunca mostrar:

- stack;
- secret;
- request payload completo;
- `request_log_url`;
- IDs internos desnecessários;
- mensagem técnica crua.

Exemplo:

```text
Não foi possível iniciar o pagamento.
Tente novamente. Se o problema continuar, fale com o suporte.
```

## 18.5 Log técnico

Registrar:

- categoria;
- `code`;
- `decline_code` quando seguro;
- HTTP status;
- Stripe request ID;
- operação;
- tenant ID;
- tentativa;
- mensagem sanitizada.

## 18.6 Erro indeterminado

Em falha de rede ou 5xx durante criação:

- não repetir cegamente;
- repetir com a mesma idempotency key;
- consultar estado;
- aguardar webhook;
- marcar `reconciliationRequired`.

---

# 19. Idempotência

Usar idempotency key em todas as operações Stripe `POST` relevantes:

```text
customer:create:<tenantId>
checkout:create:<checkoutAttemptId>
portal:create:<portalAttemptId>
subscription:change:<changeId>
invoice:pay:<attemptId>
```

A chave deve:

- possuir alta unicidade;
- ser persistida;
- corresponder ao mesmo payload;
- nunca ser reutilizada para operação diferente;
- ser correlacionada no audit log.

Operações locais também devem ser idempotentes:

- provisionamento;
- ativação;
- processamento de webhook;
- reativação;
- envio de e-mail.

---

# 20. Interface do usuário

## 20.1 Cadastro mobile-first

Etapas curtas:

```text
1. Empresa
2. Confirmar e-mail
3. Criar senha
4. Assinatura
5. Pronto
```

## 20.2 Tela do código

```text
Confirme seu e-mail

Enviamos um código para:
ta***@empresa.com.br

[ _ ][ _ ][ _ ][ _ ][ _ ][ _ ]

[CONFIRMAR CÓDIGO]

Reenviar em 00:54
```

Requisitos:

- colar código completo;
- avanço automático;
- backspace correto;
- teclado numérico;
- não criar seis inputs inacessíveis sem suporte;
- permitir leitor de tela;
- erro inline;
- código mascarado nos logs.

## 20.3 Billing

Tela:

```text
Plano NovoMec

Status: Pagamento necessário
Próxima renovação: —
Último pagamento: —

Seus dados estão preservados.

[ASSINAR AGORA]
[GERENCIAR PAGAMENTO]
```

## 20.4 Banner de inadimplência

Quando ainda dentro do período pago:

```text
Não conseguimos renovar sua assinatura.
Atualize o pagamento para evitar interrupção.
```

Após expiração:

```text
Acesso temporariamente bloqueado

Seus dados continuam seguros e preservados.
Regularize a assinatura para voltar a usar o NovoMec.

[REGULARIZAR PAGAMENTO]
```

## 20.5 Reativação

```text
Pagamento confirmado

Seu acesso foi restaurado.
[ENTRAR NO NOVOMEC]
```

## 20.6 Estado cancelado

Se `cancel_at_period_end`:

```text
Sua assinatura será encerrada em <data>.
Você mantém acesso até essa data.
```

---

# 21. Modelagem Prisma — control plane

Exemplo conceitual. A IA deve adaptar à versão do Prisma.

```prisma
enum UserStatus {
  PENDING
  ACTIVE
  DISABLED
  LOCKED
}

enum TenantStatus {
  PROVISIONING
  PROVISIONING_FAILED
  PENDING_PAYMENT
  ACTIVE
  PAYMENT_REQUIRED
  SUSPENDED_MANUAL
  CANCELED
  ARCHIVED
}

enum TenantRole {
  OWNER
  ADMIN
  TECHNICIAN
  VIEWER
}

enum BillingStatus {
  NOT_STARTED
  CHECKOUT_PENDING
  INCOMPLETE
  TRIALING
  ACTIVE
  PAST_DUE
  PAYMENT_REQUIRED
  UNPAID
  PAUSED
  CANCELED
  ERROR
}

model User {
  id                 String   @id @default(cuid())
  email              String   @unique
  emailNormalized    String   @unique
  name               String
  passwordHash       String?
  status             UserStatus @default(PENDING)
  emailVerifiedAt    DateTime?
  createdAt          DateTime @default(now())
  updatedAt          DateTime @updatedAt

  memberships        TenantMembership[]
  sessions           Session[]
}

model Tenant {
  id                 String   @id @default(cuid())
  name               String
  slug               String   @unique
  storageKey         String   @unique
  status             TenantStatus
  provisionedAt      DateTime?
  suspendedAt        DateTime?
  createdAt          DateTime @default(now())
  updatedAt          DateTime @updatedAt

  memberships        TenantMembership[]
  billing            BillingAccount?
}

model TenantMembership {
  id                 String   @id @default(cuid())
  tenantId           String
  userId             String
  role               TenantRole
  createdAt          DateTime @default(now())

  tenant             Tenant @relation(fields: [tenantId], references: [id])
  user               User   @relation(fields: [userId], references: [id])

  @@unique([tenantId, userId])
  @@index([userId])
}

model Session {
  id                 String   @id @default(cuid())
  userId             String
  tokenHash          String   @unique
  activeTenantId     String?
  expiresAt          DateTime
  lastSeenAt         DateTime
  revokedAt          DateTime?
  createdAt          DateTime @default(now())

  user               User @relation(fields: [userId], references: [id])

  @@index([userId, expiresAt])
}

model ActivationChallenge {
  id                 String   @id @default(cuid())
  registrationId     String
  codeHash           String
  attempts           Int      @default(0)
  expiresAt          DateTime
  consumedAt         DateTime?
  invalidatedAt      DateTime?
  createdAt          DateTime @default(now())

  @@index([registrationId, expiresAt])
}

model BillingAccount {
  id                       String   @id @default(cuid())
  tenantId                 String   @unique
  stripeCustomerId         String?  @unique
  stripeSubscriptionId     String?  @unique
  stripeProductId          String?
  stripePriceId            String?
  stripeSubscriptionStatus String?
  billingStatus            BillingStatus @default(NOT_STARTED)
  currentPeriodStart       DateTime?
  currentPeriodEnd         DateTime?
  accessUntil              DateTime?
  cancelAtPeriodEnd        Boolean  @default(false)
  canceledAt               DateTime?
  lastInvoiceId            String?
  lastPaidInvoiceId        String?
  lastPaymentFailedAt      DateTime?
  lastWebhookAt            DateTime?
  reconciliationRequired   Boolean  @default(false)
  createdAt                DateTime @default(now())
  updatedAt                DateTime @updatedAt

  tenant                   Tenant @relation(fields: [tenantId], references: [id])
}

model StripeWebhookEvent {
  id                       String   @id @default(cuid())
  stripeEventId            String   @unique
  eventType                String
  stripeObjectId           String?
  stripeCustomerId         String?
  tenantId                 String?
  status                   String
  attempts                 Int      @default(0)
  eventCreatedAt           DateTime?
  receivedAt               DateTime @default(now())
  processingStartedAt      DateTime?
  processedAt              DateTime?
  lastErrorCode            String?
  lastErrorMessage         String?

  @@index([status, receivedAt])
  @@index([stripeCustomerId])
}

model AuditLog {
  id                       String   @id @default(cuid())
  tenantId                 String?
  actorUserId              String?
  action                   String
  entityType               String
  entityId                 String?
  metadataJson             String?
  createdAt                DateTime @default(now())

  @@index([tenantId, createdAt])
}
```

Adicionar modelos:

```text
RegistrationIntent
PasswordResetChallenge
EmailOutbox
RateLimitBucket
CheckoutAttempt
PortalAttempt
SupportSession
TenantSchemaVersion
```

---

# 22. Tenant DB

O schema operacional deve permanecer separado.

Todo registro que referencia usuário deve guardar ID do control plane somente como string de auditoria.

Exemplo:

```prisma
model WorkshopCustomer {
  id          String   @id @default(cuid())
  name        String
  phone       String?
  email       String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}

model VehicleQuery {
  id              String   @id @default(cuid())
  plateNormalized String
  resultJson      String
  createdByUserId String
  createdAt       DateTime @default(now())

  @@index([plateNormalized, createdAt])
}

model Inspection {
  id              String   @id @default(cuid())
  vehicleQueryId  String?
  status          String
  createdByUserId String
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt
}
```

Não duplicar Stripe IDs no tenant DB.

---

# 23. Auditoria

Auditar:

- cadastro iniciado;
- código enviado;
- código validado;
- falha de ativação;
- tenant provisionado;
- senha definida;
- login;
- logout;
- membro adicionado;
- checkout criado;
- portal criado;
- webhook processado;
- pagamento confirmado;
- falha de pagamento;
- bloqueio;
- reativação;
- cancelamento;
- acesso de suporte;
- alteração manual.

Não registrar:

- senha;
- código;
- secret;
- CVC;
- número de cartão;
- corpo integral sensível.

---

# 24. Segurança

## 24.1 Chaves

- secret somente server-side;
- publicável pode ir ao navegador;
- webhook secret separado;
- não logar env;
- não retornar secret em erro;
- não versionar `.env.local`.

## 24.2 Tenant isolation

Testes obrigatórios:

- usuário A não lê tenant B;
- troca de slug não troca tenant;
- ID de recurso de outro tenant falha;
- Customer Stripe de outro tenant falha;
- portal não aceita Customer do payload;
- checkout não aceita Price externo;
- suporte exige sessão auditada.

## 24.3 Redirect

`success_url`, `cancel_url` e `return_url` deverão ser allowlisted.

Não aceitar URL completa do front-end.

## 24.4 Metadata

Metadata não é controle de autorização.

Ela serve para correlação. Sempre validar no banco.

## 24.5 Logs

Mascarar:

- e-mail;
- documento;
- telefone;
- IDs quando não necessários.

## 24.6 Fotos e arquivos

Tenant suspenso mantém storage isolado.

Toda leitura deve verificar tenant operacional.

---

# 25. Testes

## 25.1 Unitários

Cobrir:

- normalização de e-mail;
- geração e hash do código;
- expiração;
- tentativas;
- rate limit;
- transição de estados;
- matriz de acesso;
- cálculo de `accessUntil`;
- mapeamento de status Stripe;
- validação Product/Price;
- sanitização de erros;
- idempotency keys.

## 25.2 Integração

Cobrir:

- cadastro;
- ativação;
- tenant provisioning;
- definição de senha;
- login;
- criação de Customer;
- criação de Checkout;
- webhook com assinatura;
- evento duplicado;
- evento fora de ordem;
- pagamento;
- falha;
- bloqueio;
- reativação;
- portal;
- cross-tenant.

## 25.3 E2E

Fluxo:

```text
Cadastrar
→ abrir mailbox local
→ copiar código
→ ativar
→ definir senha
→ iniciar Checkout
→ pagar em test mode
→ webhook
→ acessar app
```

Outro fluxo:

```text
assinatura ativa
→ invoice.payment_failed
→ período expira
→ bloqueio
→ portal
→ pagamento
→ invoice.paid
→ acesso restaurado
```

## 25.4 Stripe CLI

Listener local:

```bash
stripe listen \
  --events checkout.session.completed,customer.subscription.created,customer.subscription.updated,customer.subscription.deleted,customer.subscription.paused,customer.subscription.resumed,invoice.paid,invoice.payment_failed,invoice.payment_action_required,invoice.finalization_failed,invoice.updated \
  --forward-to localhost:3000/api/stripe/webhook
```

Copiar `whsec_...` para `.env.local`.

## 25.5 Eventos simulados

Usar:

```bash
stripe trigger checkout.session.completed
stripe trigger invoice.paid
stripe trigger invoice.payment_failed
```

Eventos genéricos disparados pela CLI podem não conter a correlação real do tenant. Para teste completo, realizar Checkout real em test mode ou usar fixtures controladas.

## 25.6 Test clocks

Usar Stripe Billing Test Clocks/Simulations para:

- renovação mensal;
- falha;
- retries;
- cancelamento;
- fim de trial;
- reativação;
- mudança de período.

## 25.7 Webhook

Casos:

- assinatura válida;
- assinatura inválida;
- corpo modificado;
- sem header;
- secret errado;
- replay;
- duplicado;
- ordem invertida;
- Product inesperado;
- Price inesperado;
- Customer sem tenant;
- lock SQLite;
- retry.

## 25.8 Multi-tenant

Teste crítico:

```gherkin
Funcionalidade: Isolamento físico de tenants

  Cenário: Usuário tenta abrir recurso de outra empresa
    Dado que estou autenticado no tenant A
    E existe um recurso somente no tenant B
    Quando envio o ID do recurso do tenant B
    Então o sistema deve negar a operação
    E o banco do tenant B não deve ser aberto
    E nenhuma informação do recurso deve ser retornada
```

## 25.9 Pagamento

```gherkin
Funcionalidade: Bloqueio por inadimplência

  Cenário: Período pago termina sem renovação
    Dado que o tenant possui acesso até uma data
    E a renovação falhou
    Quando a data de acesso termina
    Então as rotas operacionais devem ser bloqueadas
    E a página de cobrança deve permanecer disponível
    E todos os dados do tenant devem permanecer preservados
```

## 25.10 Reativação

```gherkin
Cenário: Pagamento posterior restaura o acesso
  Dado que o tenant está bloqueado por pagamento
  Quando a Stripe envia invoice.paid válido
  Então o novo accessUntil deve ser persistido
  E o tenant deve voltar para ACTIVE
  E o usuário deve recuperar acesso sem novo cadastro
```

---

# 26. Scripts

```json
{
  "scripts": {
    "billing:validate-catalog": "tsx scripts/billing/validate-catalog.ts",
    "billing:reconcile": "tsx scripts/billing/reconcile.ts",
    "billing:test-state": "vitest run tests/billing",
    "tenant:provision": "tsx scripts/tenant/provision.ts",
    "tenant:migrate-all": "tsx scripts/tenant/migrate-all.ts",
    "tenant:verify-all": "tsx scripts/tenant/verify-all.ts",
    "mail:preview": "next dev",
    "qa:billing": "vitest run tests/billing && playwright test tests/e2e/billing"
  }
}
```

Ajustar aos scripts existentes.

---

# 27. Estrutura de código

```text
app/
├── (public)/
│   ├── cadastro/
│   ├── ativar/
│   └── login/
├── (billing)/
│   ├── cobranca/
│   └── cobranca/sucesso/
├── (app)/
│   └── layout.tsx
├── admin/
├── dev/mailbox/
└── api/
    └── stripe/
        ├── checkout/route.ts
        ├── portal/route.ts
        └── webhook/route.ts

src/
├── auth/
├── activation/
├── registration/
├── tenants/
├── tenant-db/
├── billing/
│   ├── stripe.ts
│   ├── catalog.ts
│   ├── checkout.ts
│   ├── portal.ts
│   ├── access-policy.ts
│   ├── reconciliation.ts
│   ├── webhook-handler.ts
│   └── event-handlers/
├── email/
├── audit/
├── security/
└── env/

emails/
├── activation-email.tsx
├── payment-failed-email.tsx
└── access-restored-email.tsx

scripts/
├── billing/
├── tenant/
└── security/

tests/
├── auth/
├── activation/
├── tenant-isolation/
├── billing/
├── webhooks/
└── e2e/
```

---

# 28. Ordem de implementação

## Fase 1 — Control plane

- schema;
- User;
- Tenant;
- Membership;
- Session;
- Audit;
- env.

## Fase 2 — Ativação

- RegistrationIntent;
- challenge;
- template;
- mailbox local;
- verify;
- password.

## Fase 3 — Tenant físico

- tenant schema;
- template DB;
- provisioning;
- client factory;
- isolation tests;
- migrate-all.

## Fase 4 — Access control

- login;
- roles;
- layouts;
- actions;
- billing-only mode.

## Fase 5 — Stripe catalog

- SDK;
- Product;
- Price;
- validator;
- Customer;
- idempotência.

## Fase 6 — Checkout e Portal

- endpoints;
- UI;
- success state;
- portal.

## Fase 7 — Webhooks

- raw body;
- signature;
- inbox;
- handlers;
- reconciliation;
- audit.

## Fase 8 — Billing state

- `accessUntil`;
- block;
- banners;
- reactivation;
- cancellation.

## Fase 9 — QA

- unit;
- integration;
- Stripe CLI;
- Test Clocks;
- E2E;
- security.

---

# 29. Critérios de aceite

## Cadastro e ativação

- [ ] cadastro público funciona;
- [ ] cadastro administrativo funciona;
- [ ] código possui expiração;
- [ ] código é hash;
- [ ] máximo de tentativas;
- [ ] reenvio possui cooldown;
- [ ] template é responsivo;
- [ ] texto puro existe;
- [ ] mailbox local existe somente em desenvolvimento;
- [ ] ativação é idempotente.

## Tenant

- [ ] cada assinante possui tenant próprio;
- [ ] cada tenant possui SQLite próprio;
- [ ] banco não é escolhido pelo request;
- [ ] membership é validada;
- [ ] cross-tenant falha;
- [ ] tenant suspenso permanece migrável;
- [ ] tenant não é apagado por inadimplência.

## Autenticação

- [ ] senha com Argon2id;
- [ ] sessão opaca;
- [ ] cookie HttpOnly;
- [ ] logout revoga;
- [ ] CSRF tratado;
- [ ] rate limit;
- [ ] recuperação de senha segura.

## Stripe

- [ ] Product configurado é `prod_UyXz90PDUdKIkV`;
- [ ] Price recorrente foi configurado;
- [ ] Price pertence ao Product;
- [ ] Checkout é criado no servidor;
- [ ] Customer é idempotente;
- [ ] front-end não escolhe Price;
- [ ] Portal usa Customer do tenant;
- [ ] nenhum dado de cartão é armazenado;
- [ ] test/live não são misturados.

## Webhook

- [ ] raw body;
- [ ] assinatura verificada;
- [ ] secret correto;
- [ ] eventos mínimos;
- [ ] duplicidade;
- [ ] ordem arbitrária;
- [ ] reconciliação;
- [ ] Product/Price validados;
- [ ] erro retryable;
- [ ] auditoria.

## Acesso

- [ ] `invoice.paid` estende acesso;
- [ ] falha não apaga tenant;
- [ ] acesso termina após período pago;
- [ ] billing permanece acessível;
- [ ] pagamento posterior reativa;
- [ ] cancelamento respeita fim do período;
- [ ] suspensão manual prevalece;
- [ ] UI não é a única proteção.

## QA

- [ ] unitários;
- [ ] integração;
- [ ] E2E;
- [ ] Stripe CLI;
- [ ] Test Clocks;
- [ ] tenant isolation;
- [ ] webhook replay;
- [ ] estados de erro;
- [ ] mobile-first;
- [ ] acessibilidade.

---

# 30. Definition of Done

A implementação está pronta localmente somente quando:

1. uma nova empresa consegue se cadastrar;
2. o e-mail é renderizado no mailbox local;
3. o código ativa a conta;
4. um tenant físico é criado;
5. o proprietário define a senha;
6. o login funciona;
7. o Checkout usa o Price recorrente correto;
8. o pagamento test mode produz webhook;
9. o webhook ativa o tenant;
10. o tenant acessa somente seu banco;
11. uma falha de renovação altera o status;
12. o período expirado bloqueia rotas;
13. o banco do tenant continua intacto;
14. o pagamento posterior reativa;
15. o Customer Portal funciona;
16. eventos duplicados não duplicam efeitos;
17. eventos fora de ordem não corrompem estado;
18. nenhuma chave secreta chega ao navegador;
19. toda mudança crítica possui audit log;
20. todos os testes críticos passam.

---

# 31. Restrições finais para a IA implementadora

Não implementar deploy.  
Não usar chaves live.  
Não incluir secrets no código.  
Não confiar na página de sucesso.  
Não liberar acesso apenas por `checkout.session.completed`.  
Não aceitar Customer ID do navegador.  
Não aceitar Price arbitrário.  
Não armazenar cartão.  
Não apagar tenant por inadimplência.  
Não usar slug como fronteira de segurança.  
Não compartilhar o mesmo arquivo de dados entre tenants nesta arquitetura.  
Não ignorar eventos duplicados ou fora de ordem.  
Não usar UI como única proteção de acesso.  
Não criar assinatura duplicada para o mesmo tenant.  
Não tratar Product ID como Price ID.

A implementação deverá ser entregue completa, testada localmente e alinhada aos demais SDDs do NovoMec.

---

# 32. Referências oficiais Stripe

- API Errors: `https://docs.stripe.com/api/errors`
- Error handling: `https://docs.stripe.com/error-handling`
- Products and Prices: `https://docs.stripe.com/products-prices/how-products-and-prices-work`
- Checkout subscriptions: `https://docs.stripe.com/payments/checkout/build-subscriptions`
- Checkout Session API: `https://docs.stripe.com/api/checkout/sessions/create`
- Subscription webhooks: `https://docs.stripe.com/billing/subscriptions/webhooks`
- Webhooks: `https://docs.stripe.com/webhooks`
- Subscription object/status: `https://docs.stripe.com/api/subscriptions/object`
- Customer Portal: `https://docs.stripe.com/customer-management/integrate-customer-portal`
- Stripe CLI: `https://docs.stripe.com/stripe-cli/use-cli`
- Billing testing: `https://docs.stripe.com/billing/testing`
- Test clocks: `https://docs.stripe.com/billing/testing/test-clocks`
- Idempotent requests: `https://docs.stripe.com/api/idempotent_requests`
