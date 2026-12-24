import { describe, expect, it } from "vitest";
import { formatLocationSummary } from "@/features/locations/locationsApi";

describe("Location helpers", () => {
  it("formats full location summary cleanly without duplicates", () => {
    expect(
      formatLocationSummary({
        area_name: "Financial District",
        city_name: "Gachibowli",
        district_name: "Rangareddy",
        state_name: "Telangana",
        country_name: "India",
      })
    ).toBe("Financial District, Gachibowli, Rangareddy, Telangana, India");
  });

  it("omits empty parts and deduplicates matching names", () => {
    expect(
      formatLocationSummary({
        city_name: "Hyderabad",
        district_name: "Hyderabad",
        state_name: "Telangana",
        country_name: "India",
      })
    ).toBe("Hyderabad, Telangana, India");
  });
});
