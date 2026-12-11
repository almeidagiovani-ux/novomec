import assert from "node:assert/strict";
import test from "node:test";
import { resolveNotificationFocusTarget } from "../src/domain/notification-focus.ts";

const id = "b52dc7c7-56f1-40fc-b181-23ab74217f57";

test("focus is untouched on initial render, pending work, and unrelated updates", () => {
  assert.equal(resolveNotificationFocusTarget({ status: "idle" }, false, false), null);
  assert.equal(resolveNotificationFocusTarget({ status: "success", scope: "single", notificationId: id }, false, false), null);
  assert.equal(resolveNotificationFocusTarget({ status: "success", scope: "single", notificationId: id }, true, true), null);
  assert.equal(resolveNotificationFocusTarget({ status: "error", scope: "single", notificationId: id }, true, false), null);
});

test("successful individual read returns focus to that card's context link", () => {
  assert.equal(
    resolveNotificationFocusTarget({ status: "success", scope: "single", notificationId: id }, true, false),
    `notice-link-${id}`,
  );
  assert.equal(resolveNotificationFocusTarget({ status: "success", scope: "single", notificationId: "bad-id" }, true, false), null);
});

test("successful mark-all returns focus to the persistent list status", () => {
  assert.equal(
    resolveNotificationFocusTarget({ status: "success", scope: "all" }, true, false),
    "notification-mark-all-status",
  );
});
