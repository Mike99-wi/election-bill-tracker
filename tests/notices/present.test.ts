import { describe, it, expect } from "vitest";
import { noticeCategory, daysLeft, daysLeftLabel } from "@/lib/notices/present";

describe("notice presentation", () => {
  it("groups the reader's free-text types into a few categories", () => {
    expect(noticeCategory("Proposed rule", "x")).toBe("rule");
    expect(noticeCategory("Emergency rule", "x")).toBe("rule");
    expect(noticeCategory(null, "Notice of intended action: voter registration")).toBe("rule");
    expect(noticeCategory("Scope statement", "x")).toBe("scope");
    expect(noticeCategory("Hearing", "x")).toBe("hearing");
    expect(noticeCategory("Guidance document", "x")).toBe("guidance");
    expect(noticeCategory("Procedures manual draft", "x")).toBe("guidance");
    expect(noticeCategory("AG opinion request", "x")).toBe("ag");
    expect(noticeCategory(null, "Request for attorney general opinion on drop boxes")).toBe("ag");
    expect(noticeCategory("Notice", "Something else")).toBe("other");
  });

  it("counts days left and labels them", () => {
    expect(daysLeft("2026-12-15", "2026-12-02")).toBe(13);
    expect(daysLeftLabel(0)).toBe("Due today");
    expect(daysLeftLabel(1)).toBe("1 day left");
    expect(daysLeftLabel(13)).toBe("13 days left");
  });
});
