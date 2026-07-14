# Arquitetura de curadoria tecnica

## Decisao

O Novomec nao usa IA generativa para escolher filtro, viscosidade, capacidade ou norma de oleo.
Essas decisoes sao feitas pelo motor deterministico `deterministico-v1`.

Fluxo da consulta:

1. Validar e normalizar a placa.
2. Procurar a identidade do veiculo no armazenamento local.
3. Quando a placa nao existe, consultar o provedor externo uma unica vez e persistir a identidade.
4. Recalcular filtros e oleo em cada consulta usando as fontes tecnicas atuais do banco.
5. Comparar marca, modelo, ano e motor com regras explicitas.
6. Bloquear resultados ambiguos, conflitantes, fora do ano ou com motor contraditorio.
7. Exibir o estado da curadoria e sua proveniencia.
8. Quando faltar oleo aprovado, procurar evidencias tecnicas locais e abrir uma pesquisa pendente.

O armazenamento de placas e um historico local, nao uma barreira para placas novas. Dados tecnicos
salvos anteriormente em `dados_ia` nao sao reutilizados como fonte de verdade.

## Duas trilhas de dados

`oleo_specs` e `oleo_capacidade` formam a trilha de recomendacoes. Somente uma correspondencia
verificada de marca, modelo, ano e motor pode aparecer como recomendacao.

`fontes_tecnicas` e `evidencias_tecnicas` formam a trilha documental. Cada registro guarda URL,
fabricante, versao, paginas, data de consulta e hash do PDF. Um manual oficial pode aparecer como
referencia, mas permanece separado da recomendacao ate uma revisao promover seus dados.

O sincronizador usa uma lista fechada de dominios oficiais, HTTPS, limite de tamanho e validacao de
PDF. A consulta por placa le apenas o banco e os metadados locais; nao faz pesquisa web em tempo de
execucao. Isso evita resultados variaveis, fontes patrocinadas e indisponibilidade externa.

Quando nao ha recomendacao aprovada, `pesquisas_tecnicas` recebe uma chave por veiculo e motor, sem
armazenar a placa. Consultas repetidas atualizam a mesma pendencia em vez de duplicar registros.

## Aplicabilidade documental

- Manual oficial que cobre o ano e o motor: evidencia compativel, ainda sujeita a promocao.
- Manual oficial ate tres anos distante: evidencia de ano proximo, nunca recomendacao automatica.
- Motor, cilindrada ou valvulas contraditorias: evidencia descartada.
- Evidencias equivalentes com especificacoes diferentes: estado `conflito`.

Para a Zafira modelo 2005, o acervo oficial localizado cobre 2008. Os valores SAE 5W-30, 4,5 L com
filtro e 4,25 L sem filtro aparecem apenas como referencia de ano proximo, com link para as paginas
130-133 e aviso de confirmacao para o ano correto.

O campo de motor passa por normalizacao de identidade: nomes de marca, modelo e versao sao
removidos, preservando somente dados como cilindrada e valvulas.

## Estados

| Estado | Significado | Pode exibir como recomendacao |
|---|---|---|
| confirmado | fonte verificada e correspondencia forte | sim |
| recomendado | fonte verificada e correspondencia aceitavel | sim, com contexto |
| requer_validacao | fonte nao verificada ou identidade incompleta | nao |
| conflito | fontes equivalentes divergem | nao |
| indisponivel | nenhuma fonte passou os criterios | nao |

## Papel opcional da IA

A IA pode atuar somente como auditora textual para apontar campo ausente ou contradicao aparente.
O prompt proibe completar dados tecnicos, e uma barreira no codigo remove qualquer codigo de filtro
ou especificacao que o modelo tente devolver. A aplicacao Next atual nao depende dessa chamada.

## Falha segura

- Uma aplicacao aproximada nao vira correspondencia exata.
- Oleos de outro veiculo ou de uma placa similar nunca sao reaproveitados.
- Empates com valores diferentes geram `conflito`.
- Fonte nao verificada nao aparece como recomendacao.
- Consultas simultaneas da mesma placa compartilham uma chamada externa em andamento.
- A chamada de placa tem timeout limitado e erro sanitizado.
- A gravacao usa `upsert`, mantendo a operacao idempotente.
- Evidencias mantem URL, paginas e hash do documento para auditoria.
- A fila de pesquisa nao guarda placa ou chassi.
- Referencias cruzadas legadas sem categoria, fonte e revisao ficam ocultas. Somente equivalencias
  marcadas como verificadas e da mesma categoria do filtro podem aparecer na interface.
