import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { presentInternalNotification } from "../src/domain/internal-notification.ts";
import type { InternalNotificationKind } from "../src/db/schema.ts";

const id = "b52dc7c7-56f1-40fc-b181-23ab74217f57";
const cases: Array<[InternalNotificationKind, string, string]> = [
  ["candidatura_recebida", `/vagas/minhas/${id}/candidaturas`, "Nova candidatura"],
  ["conversa_solicitada", `/conversas/${id}`, "Solicitação de conversa"],
  ["conversa_aceita", `/conversas/${id}`, "Conversa aceita"],
  ["conversa_recusada", `/conversas/${id}`, "Solicitação recusada"],
  ["conversa_encerrada", `/conversas/${id}`, "Conversa encerrada"],
  ["mensagem_recebida", `/conversas/${id}`, "Nova mensagem"],
  ["compromisso_proposto", "/compromissos", "Proposta de compromisso"],
  ["compromisso_confirmado", "/compromissos", "Compromisso confirmado"],
  ["compromisso_cancelado", "/compromissos", "Compromisso cancelado"],
];

test("avisos têm texto genérico, rotas internas tipadas e nenhum conteúdo livre", () => {
  for (const [kind, href, title] of cases) {
    const result = presentInternalNotification(kind, id);
    assert.equal(result.href, href);
    assert.equal(result.title, title);
    assert.doesNotMatch(`${result.title} ${result.message}`, /@|\+55|telefone|whatsapp|R\$|Rua|avenida/i);
    assert.doesNotMatch(result.href ?? "", /https?:|javascript:|@|\?/i);
  }
  assert.equal(presentInternalNotification("mensagem_recebida", "../../segredo").href, null);
});

test("rota de avisos distingue vazio, não lido, lido e mantém ações nativas de teclado", () => {
  const page = readFileSync(new URL("../src/app/avisos/page.tsx", import.meta.url), "utf8");
  const actions = readFileSync(new URL("../src/app/avisos/notification-actions.tsx", import.meta.url), "utf8");
  const service = readFileSync(new URL("../src/server/internal-notifications.ts", import.meta.url), "utf8");
  const account = readFileSync(new URL("../src/app/conta/page.tsx", import.meta.url), "utf8");
  assert.match(page, /Nenhum aviso por enquanto/);
  assert.match(page, /Não lido/);
  assert.match(page, /"Lido"/);
  assert.match(page, /<nav[^>]+aria-label=/);
  assert.match(actions, /Marcar todos como lidos/);
  assert.match(actions, /Marcar como lido/);
  assert.match(actions, /resolveNotificationFocusTarget/);
  assert.match(actions, /onSubmit=\{markOwnAction\}/);
  assert.doesNotMatch(actions, /autoFocus/);
  assert.match(page, /id="notification-list-heading" tabIndex=\{-1\}/);
  assert.match(account, /href="\/avisos" aria-label=\{unreadText \? `Avisos: /);
  assert.match(service, /eq\(internalNotifications\.recipientUserId, userId\)/);
  assert.match(service, /eq\(internalNotifications\.id, notificationId\)/);
  assert.doesNotMatch(service, /phoneShareConsents|privatePhoneContacts|encryptedPhone|conversationMessages\.body/);
});
