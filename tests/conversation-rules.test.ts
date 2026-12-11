import assert from "node:assert/strict";
import { test } from "node:test";
import { conversationRequestBlockReason, conversationTransitionBlockReason } from "../src/domain/conversation-rules.ts";

const request = {
  interestStatus: "ativo" as const,
  hirerUserId: "hirer",
  workerUserId: "worker",
  actorUserId: "hirer",
};

test("solicitação de conversa exige candidatura ativa ou selecionada entre contas diferentes", () => {
  assert.equal(conversationRequestBlockReason(request), null);
  assert.equal(conversationRequestBlockReason({ ...request, interestStatus: "selecionado" }), null);
  assert.match(conversationRequestBlockReason({ ...request, interestStatus: "retirado" }) ?? "", /não permite/);
  assert.match(conversationRequestBlockReason({ ...request, actorUserId: "terceiro" }) ?? "", /duas partes/);
  assert.match(conversationRequestBlockReason({ ...request, workerUserId: "hirer" }) ?? "", /consigo mesma/);
});

test("contraparte aceita ou recusa explicitamente; qualquer participante encerra somente conversa aceita", () => {
  const pending = {
    status: "solicitada" as const,
    requestedByUserId: "hirer",
    hirerUserId: "hirer",
    workerUserId: "worker",
    actorUserId: "worker",
  };
  assert.equal(conversationTransitionBlockReason({ ...pending, action: "aceitar" }), null);
  assert.equal(conversationTransitionBlockReason({ ...pending, action: "recusar" }), null);
  assert.match(conversationTransitionBlockReason({ ...pending, actorUserId: "hirer", action: "aceitar" }) ?? "", /contraparte/);
  assert.match(conversationTransitionBlockReason({ ...pending, actorUserId: "terceiro", action: "recusar" }) ?? "", /duas partes/);
  assert.match(conversationTransitionBlockReason({ ...pending, status: "aceita", action: "aceitar" }) ?? "", /respondida/);
  assert.equal(conversationTransitionBlockReason({ ...pending, status: "aceita", actorUserId: "hirer", action: "encerrar" }), null);
  assert.equal(conversationTransitionBlockReason({ ...pending, status: "aceita", actorUserId: "worker", action: "encerrar" }), null);
  assert.match(conversationTransitionBlockReason({ ...pending, action: "encerrar" }) ?? "", /aceita/);
  assert.match(conversationTransitionBlockReason({ ...pending, status: "recusada", action: "encerrar" }) ?? "", /aceita/);
});
