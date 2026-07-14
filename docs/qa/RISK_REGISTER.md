# Registro de riscos

| ID | Risco | Classe | Controle atual | Risco residual |
|---|---|---|---|---|
| R-001 | filtro de versao parecida aplicado ao veiculo errado | Critico | marca/modelo/ano/motor, limiar e conflito | catalogo pode ter descricao incompleta |
| R-002 | oleo de outra placa reutilizado | Critico | fallback por placa similar removido | base pode nao possuir o veiculo |
| R-003 | IA inventar codigo ou oleo | Critico | IA fora do caminho critico e saida tecnica descartada | auditoria textual ainda depende de terceiro no legado |
| R-004 | duas fontes discordarem | Critico | conflito bloqueia a recomendacao | revisao humana ainda e necessaria |
| R-005 | placa nova nao ser salva | Alto | API em miss e `upsert` idempotente | provedor externo pode ficar indisponivel |
| R-006 | resposta interna vazar detalhes | Alto | erro HTTP sanitizado e request id | logs locais precisam de politica de retencao futura |
| R-007 | migration nao criar banco novo | Alto | nomes de indice validos e teste desde zero | migration aplicada localmente teve checksum anterior |
| R-008 | fonte tecnica ficar desatualizada | Critico | proveniencia exibida | vigencia ainda nao e campo estruturado |

