import { makeGenericPushPayload, WEB_PUSH_MAX_TTL_SECONDS, type PushSubscriptionInput } from "../domain/web-push.ts";

export type GenericPushTransport = (
  subscription: PushSubscriptionInput,
  payload: string,
  options: { TTL: number; urgency: "normal"; topic: "freelimeira-aviso" },
) => Promise<unknown>;

export function sendGenericPush(
  transport: GenericPushTransport,
  subscription: PushSubscriptionInput,
  remainingSeconds: number,
) {
  const TTL = Math.max(0, Math.min(WEB_PUSH_MAX_TTL_SECONDS, Math.floor(remainingSeconds)));
  if (TTL <= 0) throw new Error("Push delivery window expired.");
  return transport(subscription, JSON.stringify(makeGenericPushPayload()), {
    TTL,
    urgency: "normal",
    topic: "freelimeira-aviso",
  });
}
