# Recorte T: confiança pós-turno

Implementa o fluxo do RENOVACAO_REV2 §6.4 com as decisões R2–R6 registradas em `docs/DECISIONS.md` (13/12/2026). Não há deploy neste recorte.

## O que entra

| Parte | Onde | Regra |
| --- | --- | --- |
| Regras puras | `src/domain/trust.ts` | Janela, validação, revelação, contestação, cancelamento tardio, pesos D4, contagens. Testes em `tests/trust.test.ts`. |
| Banco | `drizzle/0019_shift_reports.sql` | Migração aditiva: `shift_reports` e `shift_report_contests`. Nenhuma coluna existente é alterada. |
| Servidor | `src/server/trust.ts` | Só as duas partes do compromisso leem ou escrevem. O relato do outro lado só sai depois da revelação, sem o comentário privado. |
| Tela do relato | `/compromissos/[id]/relato` | Três perguntas em chips, relato cego, revelação, resposta do pagamento pendente e contestação. Terceiros recebem 404. |
| Agenda | `/compromissos` | Estado do relato no cartão; relato pendente sobe para “Precisa de ação”. Textos de cancelamento seguem a R5. |
| Início | `decideNextAction` | Cartão “Como foi o turno?” logo depois das ações com prazo (aceite pendente e candidaturas para revisar). |
| Contagens | `/profissionais` e candidaturas | “18 turnos confirmados · 17 presenças · 1 aviso · 0 faltas”, ou “Sem histórico”. Sem estrelas. |
| Ordenação | `src/server/worker-discovery.ts` | Nota D4 decrescente com empate por nome; reserva de 1 em cada 5 posições para o cadastro mais recente ainda não mostrado. |

## Regras, em resumo

- **Janela (R3):** abre 2 h depois do término congelado do compromisso confirmado e fica 7 dias. Turno que vira a meia-noite usa o dia seguinte.
- **Perguntas:**
  - O contratante responde: compareceu / avisou que não iria / faltou sem avisar. Se a pessoa compareceu, responde também pontualidade e se foi como combinado.
  - O profissional responde: pagamento (sim / ainda não venceu / não), função anunciada e condições respeitadas.
  - “Ainda não venceu” pede a data do pagamento, que precisa ser futura. A resposta final vem uma única vez, a partir dessa data.
- **Relato cego:** os dois relatos aparecem no segundo envio ou quando a janela fecha. Depois de enviado, o relato não muda.
- **Contestação (R4):**
  - Só cabe para quem recebeu “faltou sem avisar” ou “não pagou”, em até 7 dias depois da revelação, uma vez por relato.
  - O relato contestado sai do cálculo e das contagens até a moderação decidir “mantido”.
  - A tela de moderação é do recorte L/O.
- **Cancelamento tardio (R5):**
  - Cancelamento a menos de 12 h do início conta como “avisou” para quem cancelou.
  - Para o profissional, entra nas contagens e na nota (0,5, com peso 0,5).
  - Para o contratante, fica registrado em `lateCancels`, que ainda não aparece na tela.
- **D4:**
  - Resultado do profissional = 0,6 × presença + 0,2 × pontualidade + 0,2 × como combinado.
  - Resultado do contratante = 0,5 × pagamento + 0,25 × função + 0,25 × condições.
  - Base neutra 0,75 com peso 3, e no máximo 3 relatos por par (os mais recentes).
  - Peso do avaliador: 0,5 com menos de 3 contrapartes anteriores, senão 1. Esse peso fica congelado no relato, com a versão `d4-v1`.
  - Sem tabela de agregado: as contagens e a nota são recalculadas dos registros.
- **R6:** a nota só ordena com 3 contrapartes diferentes; antes disso a pessoa concorre pela base neutra. As contagens aparecem desde o primeiro relato.

## Verificação

- `node --test tests/*.test.ts`: regras de domínio, Início, ordenação e o teste que garante que a migração é aditiva.
- `npm run verify:trust`:
  - Roda no banco fictício `novomec_demo`, com um `next dev` local; use `VERIFY_ORIGIN` para escolher a porta.
  - Cria contas fictícias, publica, demonstra interesse, seleciona e aceita usando as funções reais do servidor.
  - Leva o turno para anteontem, só nessa conta fictícia.
  - No navegador:
    - O Início e a agenda mostram o relato pendente.
    - O contratante relata “faltou sem avisar” e a pontualidade some.
    - O relato fica cego para o profissional, que relata “ainda não venceu”.
    - Os dois relatos aparecem juntos e o profissional contesta.
    - O contratante vê a contestação e um terceiro recebe 404.
  - Confere o peso do avaliador (0,5) e que a falta contestada fica fora das contagens.
  - Apaga tudo o que criou e salva as capturas em `docs/capturas/recorte-t/`.

## Fora deste recorte

- Tela de moderação para decidir contestações (L/O).
- Mostrar o histórico do contratante para o profissional nos cartões de vaga. As contagens do contratante já são calculadas (`hirerCountsLabel`).
- Notificações e lembretes de relato pendente.
