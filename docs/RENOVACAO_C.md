# Recorte C: vagas, interesses e compromissos

Plano: `docs/RENOVACAO_REV2.md` §6.2, §6.3 e §11. Nenhuma permissão, regra de negócio, rota ou esquema mudou. As telas só leem os estados que o servidor já devolve.

## O que mudou

| Tela | Mudança |
|---|---|
| `/vagas` | Busca com rótulo visível "Função ou palavra-chave" e exemplo "Ex.: auxiliar de cozinha". Painel "Filtros (n)" com função, tipo, dia, cidade e bairro, e o botão "Aplicar filtros". Cada filtro ativo vira um chip que remove só aquele filtro, e há "Limpar filtros" separado. Filtros e página ficam na URL. O cartão mostra função, tipo, dia, horário, local (bairro e cidade), valor com unidade e "Ver detalhes". Vazio com filtros: "Ainda não há vagas abertas com essa combinação.". Falha de leitura vira erro, nunca vazio: "Não conseguimos carregar as vagas. Seus filtros foram mantidos." e "Tentar de novo". |
| `/vagas/[id]` | CTA "Demonstrar interesse". Para visitante, "Entrar para demonstrar interesse". Depois da confirmação do servidor, "Interesse registrado" com link para Interesses. Retirar declara o efeito antes do envio. Vaga fechada entre a busca e o clique mostra "Esta vaga foi encerrada" (404) com volta à lista. O detalhe ganhou estilos próprios, que antes não existiam. |
| `/vagas/interesses` | Rótulos que espelham estados reais: "Aguardando retorno", "Selecionado: confirme até [início real]", "Compromisso confirmado", "Interesse retirado", "Vaga encerrada", "Prazo de confirmação encerrado". Nunca "Recusado". O que pede resposta vem primeiro. |
| `/vagas/nova` | Três grupos: 1 O trabalho, 2 Quando e quanto (com o fuso de Brasília indicado), 3 Local e revisão. Inclui o resumo "Como a vaga vai aparecer", atualizado enquanto a pessoa digita. O valor usa o mesmo `parseAmountCents` do servidor e nunca mostra "R$ 0,00". |
| `/vagas/minhas` | Grupos "Recebendo candidaturas", "Em andamento" e "Encerradas", com os próximos turnos primeiro. Cancelar declara o efeito. |
| `/vagas/minhas/[id]/candidaturas` | O botão "Selecionar profissional" vem com: "A seleção encerra a vaga e envia o combinado para [nome] aceitar." |
| `/compromissos` | Grupos "Precisa de ação", "Confirmados" e "Histórico". Cada pendência diz quem precisa agir e até quando, pelo horário real do início. |

As regras ficam em `src/domain/discovery.ts`, com testes em `tests/discovery.test.ts`.

## Divergências e limites

- **Contagem de candidaturas por vaga em Minhas vagas:** ficou de fora para não conflitar com o PR #4, que criou as regras compartilhadas de candidato revisável. Entra depois do merge, usando a mesma regra.
- **Painel de filtros no desktop:** usa o mesmo `<details>` do celular, aberto quando há filtro ativo. Funciona sem JavaScript.
- **Conversas, perfil e avisos (§6.2):** não foram tocados neste recorte.
- **Capturas dos cartões de vaga:** a base local de demonstração está sem vagas abertas. Ela também está sem a tabela `vacancy_action_limits` (migração 0017), e `npm run db:migrate` não aplica nada nela. Por isso publicar pela tela local falha com "Não foi possível publicar agora". O erro vem do banco local, não do código: a produção tem 0000–0018 aplicadas. As capturas mostram vazio, filtros, erro de vaga encerrada, nova vaga, interesses, minhas vagas e compromissos.

## Capturas

`docs/capturas/renovacao-c/`, em 1440 e 360 px. Visitante: lista, filtros, vazio e vaga encerrada. Modo trabalhar: interesses e compromissos. Modo contratar: minhas vagas, nova vaga (vazia e preenchida com a revisão) e compromissos. Todas as telas têm um único `h1` e nenhuma tem rolagem horizontal.
