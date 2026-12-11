export type NotificationActionState = {
  status: "idle" | "success" | "error";
  scope?: "single" | "all";
  notificationId?: string;
  message?: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function resolveNotificationFocusTarget(
  state: NotificationActionState,
  ownSubmission: boolean,
  pending: boolean,
) {
  if (!ownSubmission || pending || state.status !== "success") return null;
  if (state.scope === "single" && state.notificationId && UUID.test(state.notificationId)) {
    return `notice-link-${state.notificationId}`;
  }
  if (state.scope === "all") return "notification-mark-all-status";
  return null;
}
