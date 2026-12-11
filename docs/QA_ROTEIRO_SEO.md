# QA manual — copy da landing e SEO local

Data: 11/12/2026. O WALL-E pode revisar a prévia no navegador; o agente não abre navegador, headless, Playwright nem gera capturas.

## Prévia

- Use [`http://127.0.0.1:3000`](http://127.0.0.1:3000). Não configure um domínio para esta revisão.
- Não use conta real, não rode seed/limpeza, não submeta a sitemap a nenhum buscador e não acesse serviços externos.

## Copy e proposta

- Confirme que o passo 3 diz que conversa depende do aceite da outra parte e o compromisso da seleção/aceite dos dois lados.
- Confira que a landing identifica o ambiente como prévia local e preserva o mesmo layout e os dois CTAs “Entre agora”.
- Confirme que pagamentos, avaliações e histórico confirmado de comparecimento não são anunciados como disponíveis.
- Verifique que “Compareceu · Pagou · Era como combinado” está explicado como princípio de confiança, não como garantia ou dado de reputação existente.

## Indexação local

- Abra `/robots.txt`: sem uma origem HTTPS de produção explicitamente configurada, deve haver `Disallow: /` e nenhum endereço de sitemap.
- Abra `/sitemap.xml`: não deve listar URLs, domínio, vaga ou fixture local.
- Em `<head>` da home, confira título/descrição corretos e `noindex, nofollow` enquanto a prévia não tiver origem pública.
- Nas rotas `/conta`, `/avisos`, `/compromissos`, `/conversas`, `/profissionais`, `/vagas/nova`, `/vagas/interesses`, `/vagas/minhas` e `/vagas/mapa`, confirme que o acesso continua protegido quando aplicável e a metadata não pede indexação.
- Se revisar uma URL fictícia de vaga em desenvolvimento, seus metadados devem continuar `noindex`. Não altere o estado, a origem pública, nem as fixtures.

## Limites

- Nenhum domínio real foi configurado. O sitemap local fica vazio; não há submissão a buscadores nem validação em serviço de Search Console.
- Páginas de cidade/função, schema.org/dados estruturados e inclusão de vagas reais no sitemap permanecem fora desta entrega.
