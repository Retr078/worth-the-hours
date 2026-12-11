import { describe, expect, it } from "vitest";
import { buildPayDetails, payBreakdown, payFormValues, type PayFormValues } from "./pay";
import type { PayDetails } from "./types";

// $52,000 a year, 40 paid hours a week, 2 weeks of paid vacation.
const details: PayDetails = {
  grossMode: "annual",
  grossMinor: 5_200_000,
  paidHoursPerWeek: 40,
  taxPercent: 20,
  workCostsMinor: 208_000,
  commuteHoursPerWeek: 5,
  prepHoursPerWeek: 3,
  paidWeeksOff: 2,
  unpaidWeeksOff: 0,
};

const breakdown = (patch: Partial<PayDetails> = {}) => {
  const result = payBreakdown({ ...details, ...patch });
  if (!result.ok) throw new Error(result.error);
  return result.value;
};

const form: PayFormValues = {
  grossMode: "annual",
  grossText: "52,000",
  paidHoursText: "40",
  taxText: "20",
  workCostsText: "2080",
  commuteText: "5",
  prepText: "3",
  paidWeeksText: "2",
  unpaidWeeksText: "",
};

describe("pay breakdown", () => {
  it("shows gross against true net, and what each factor takes off", () => {
    expect(breakdown()).toEqual({
      grossHourlyMinor: 2500,
      netHourlyMinor: 1594,
      takes: { tax: 500, costs: 100, commute: 204, prep: 102 },
      netAnnualMinor: 3_952_000,
      // 40 × 52, plus 8 × 50: no commute or prep during paid vacation.
      hoursPerYear: 2480,
    });
  });

  it("multiplies an hourly wage by the weeks actually paid", () => {
    const result = breakdown({
      grossMode: "hourly",
      grossMinor: 2500,
      taxPercent: 0,
      workCostsMinor: 0,
      commuteHoursPerWeek: 0,
      prepHoursPerWeek: 0,
      unpaidWeeksOff: 2,
    });
    expect(result.netAnnualMinor).toBe(5_000_000);
    expect(result.hoursPerYear).toBe(2000);
    expect(result.netHourlyMinor).toBe(2500);
  });

  it("takes an annual salary as what is received, over fewer hours", () => {
    expect(breakdown({ unpaidWeeksOff: 2 }).netAnnualMinor).toBe(3_952_000);
    expect(breakdown({ unpaidWeeksOff: 2 }).hoursPerYear).toBe(40 * 50 + 8 * 48);
  });

  it("fails when nothing is left after tax and costs", () => {
    expect(payBreakdown({ ...details, workCostsMinor: 4_160_000 }).ok).toBe(false);
    expect(payBreakdown({ ...details, grossMinor: 1, workCostsMinor: 0 }).ok).toBe(false);
  });
});

describe("pay form", () => {
  it("reads the form, treating blank extras as zero", () => {
    expect(buildPayDetails(form, "USD")).toEqual({ ok: true, value: details });
    const bare = buildPayDetails(
      { ...form, workCostsText: " ", commuteText: "", prepText: "0", paidWeeksText: "" },
      "USD",
    );
    expect(bare.ok && bare.value).toMatchObject({
      workCostsMinor: 0,
      commuteHoursPerWeek: 0,
      prepHoursPerWeek: 0,
      paidWeeksOff: 0,
    });
  });

  it.each([
    [{ grossText: "" }, "gross"],
    [{ paidHoursText: "0" }, "paidHours"],
    [{ paidHoursText: "" }, "paidHours"],
    [{ taxText: "" }, "tax"],
    [{ taxText: "100" }, "tax"],
    [{ workCostsText: "abc" }, "workCosts"],
    [{ commuteText: "-1" }, "commute"],
    [{ prepText: "200" }, "prep"],
    [{ paidWeeksText: "53" }, "paidWeeks"],
    [{ unpaidWeeksText: "50" }, "unpaidWeeks"],
    [{ commuteText: "130" }, "commute"],
  ])("rejects %o and names the field", (patch, field) => {
    const result = buildPayDetails({ ...form, ...patch }, "USD");
    expect(result).toMatchObject({ ok: false, field });
  });

  it("fills the form from saved details, and blanks it otherwise", () => {
    expect(buildPayDetails(payFormValues(details, "USD"), "USD")).toEqual({ ok: true, value: details });
    expect(payFormValues(undefined, "USD").grossText).toBe("");
  });
});
