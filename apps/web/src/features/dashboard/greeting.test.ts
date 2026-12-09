import { describe, expect, it } from "vitest";
import { greetingForHour, startOfTodayIso } from "./greeting";

describe("greetingForHour", () => {
  it.each([[0, "Good morning"], [11, "Good morning"], [12, "Good afternoon"], [17, "Good afternoon"], [18, "Good evening"], [23, "Good evening"]])(
    "hour %i", (hour, expected) => expect(greetingForHour(hour)).toBe(expected),
  );
});

describe("startOfTodayIso", () => {
  it("is local midnight of the given day, stable through the day", () => {
    const morning = startOfTodayIso(new Date(2026, 11, 9, 0, 5));
    expect(startOfTodayIso(new Date(2026, 11, 9, 23, 59))).toBe(morning);
    expect(new Date(morning).getHours()).toBe(0);
    expect(startOfTodayIso(new Date(2026, 11, 10, 1))).not.toBe(morning);
  });
});
