import { describe, it, expect } from "vitest";
import { cn } from "@/lib/utils";

describe("cn", () => {
  it("mescla classes condicionais", () => {
    expect(cn("a", false && "b", "c")).toBe("a c");
  });

  it("resolve conflitos do Tailwind mantendo a última", () => {
    expect(cn("px-2", "px-4")).toBe("px-4");
  });
});
