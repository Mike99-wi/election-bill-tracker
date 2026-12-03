import { describe, it, expect } from "vitest";
import { nthWeekday, weekdayAfter, weekdayBefore, tuesdayAfterFirstMonday, businessDaysAfter, addDays } from "@/lib/calendar/dates";

describe("calendar date helpers", () => {
  it("finds nth weekdays and Tuesday after the first Monday", () => {
    expect(nthWeekday(2027, 12, 1, 2)).toBe("2027-12-13"); // 2nd Monday in December 2027
    expect(nthWeekday(2028, 2, 2, 4)).toBe("2028-02-22"); // 4th Tuesday in February 2028
    expect(tuesdayAfterFirstMonday(2028, 11)).toBe("2028-11-07");
    expect(tuesdayAfterFirstMonday(2028, 6)).toBe("2028-06-06");
  });
  it("steps to weekdays before and after a date", () => {
    expect(weekdayAfter("2028-11-07", 4, 3)).toBe("2028-11-23"); // 3rd Thursday after
    expect(weekdayAfter("2028-11-07", 2, 1)).toBe("2028-11-14"); // first Tuesday after a Tuesday
    expect(weekdayBefore("2028-08-08", 2, 15)).toBe("2028-04-25"); // 15th Tuesday before
    expect(addDays("2028-03-21", -90)).toBe("2027-12-22");
  });
  it("skips weekends and Veterans Day (observed) for business days", () => {
    expect(businessDaysAfter("2028-11-07", 3)).toBe("2028-11-13"); // Nov 10, 2028 is Veterans Day observed
    expect(businessDaysAfter("2028-03-07", 3)).toBe("2028-03-10");
  });
});
