import assert from "node:assert/strict";
import { test } from "node:test";
import { describeHours } from "../../src/product/business-hours/format";

test("opening hours read naturally in both languages", () => {
  const hours = {
    start: "09:00",
    end: "17:00",
    days: [1, 2, 3, 4, 5, 6],
    byDay: { "6": { start: "10:00", end: "14:00" } },
  };
  assert.match(describeHours(hours, "en"), /^Mon\.? to Fri\.? 09:00 to 17:00; Sat\.? 10:00 to 14:00$/);
  assert.match(describeHours(hours, "fr"), /^lun\. à ven\. 09:00 à 17:00; sam\. 10:00 à 14:00$/);
  assert.match(describeHours({ start: "00:00", end: "00:00", days: [0, 6] }, "en"), /Sat\.?, Sun\.? 24 hours/);
});
