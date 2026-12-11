import assert from "node:assert/strict";
import { test } from "node:test";

const { updateFunctionLevel, updateFunctionSelection } = await import("../src/domain/profile-form-state.ts");

test("funções podem ser marcadas, combinadas e desmarcadas sem apagar as demais", () => {
  let selected = new Set<string>();
  selected = updateFunctionSelection(selected, "cumim", true);
  selected = updateFunctionSelection(selected, "garcom", true);
  assert.deepEqual([...selected].sort(), ["cumim", "garcom"]);
  selected = updateFunctionSelection(selected, "cumim", false);
  assert.deepEqual([...selected], ["garcom"]);
});

test("níveis de experiência são guardados individualmente por função", () => {
  const levels: Record<string, string> = updateFunctionLevel({}, "cumim", "iniciante");
  const both = updateFunctionLevel(levels, "garcom", "experiente");
  assert.deepEqual(both, { cumim: "iniciante", garcom: "experiente" });
  assert.deepEqual(updateFunctionLevel(both, "cumim", "intermediario"), { cumim: "intermediario", garcom: "experiente" });
});
