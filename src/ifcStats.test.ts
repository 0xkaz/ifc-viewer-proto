import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { compareWithGoldenExpectations, extractIfcStats } from "./ifcStats";

describe("extractIfcStats", () => {
  it("extracts the expected golden-house statistics", () => {
    const fixture = readFileSync(resolve("fixtures/golden-house.ifc"), "utf8");
    const stats = extractIfcStats(fixture);

    expect(stats.schema).toEqual(["IFC4"]);
    expect(stats.storeyCount).toBe(2);
    expect(stats.wallStandardCaseCount).toBe(9);
    expect(stats.spaceCount).toBe(4);
    expect(stats.hasMilliLengthUnit).toBe(true);
    expect(stats.globalIds).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: "IfcBuildingStorey", globalId: "2WEdyiJx55ARW3YOxRgYTw", name: "1F" }),
        expect.objectContaining({ type: "IfcWallStandardCase", globalId: "0$cYiSJLvFO8fnahF4rURt", name: "w-south" }),
        expect.objectContaining({ type: "IfcSpace", globalId: "1yZPuF6YjCFOvVO762amfB", name: "LDK" }),
      ]),
    );
  });

  it("reports failed golden comparisons when values do not match", () => {
    const stats = extractIfcStats(`
      ISO-10303-21;
      HEADER;
      FILE_SCHEMA(('IFC4'));
      ENDSEC;
      DATA;
      #1=IFCBUILDINGSTOREY('storey-1',$,'Only floor',$,$,$,$,$,$,0.);
      #2=IFCSPACE('space-1',$,'Room',$,$,$,$,$,$,$,$);
      ENDSEC;
      END-ISO-10303-21;
    `);

    expect(stats.storeyCount).toBe(1);
    expect(stats.wallStandardCaseCount).toBe(0);
    expect(stats.spaceCount).toBe(1);
    expect(stats.hasMilliLengthUnit).toBe(false);
    expect(compareWithGoldenExpectations(stats).every((result) => !result.passed)).toBe(true);
  });

  it("handles multiline entities and case-insensitive IFC entity names", () => {
    const stats = extractIfcStats(`
      DATA;
      #1=ifcsiunit(
        *,
        .LENGTHUNIT.,
        .MILLI.,
        .METRE.
      );
      #2=IfcWallStandardCase(
        'wall-1',$,'North wall',$,$,#9,#10,$,$
      );
      ENDSEC;
    `);

    expect(stats.wallStandardCaseCount).toBe(1);
    expect(stats.hasMilliLengthUnit).toBe(true);
    expect(stats.globalIds[0]).toEqual(expect.objectContaining({ globalId: "wall-1", name: "North wall" }));
  });

  it("does not split top-level fields on commas inside strings or nested lists", () => {
    const stats = extractIfcStats(`
      DATA;
      #1=IFCWALLSTANDARDCASE('wall-1',$,'Owner''s wall, east',$,$,#4,#5,$,$);
      #2=IFCPOLYLINE((#1,#2,#3,#1));
      ENDSEC;
    `);

    expect(stats.wallStandardCaseCount).toBe(1);
    expect(stats.globalIds).toEqual([
      expect.objectContaining({
        globalId: "wall-1",
        name: "Owner's wall, east",
      }),
    ]);
  });

  it("decodes IFC unicode escapes in names", () => {
    const stats = extractIfcStats(`
      DATA;
      #1=IFCSPACE('space-1',$,'\\X2\\548C5BA4\\X0\\',$,$,$,$,'washitsu',$,$,$);
      ENDSEC;
    `);

    expect(stats.spaceCount).toBe(1);
    expect(stats.globalIds[0].name).toBe("和室");
  });

  it("returns zeroed statistics for empty input", () => {
    const stats = extractIfcStats("");

    expect(stats.schema).toEqual([]);
    expect(stats.storeyCount).toBe(0);
    expect(stats.wallStandardCaseCount).toBe(0);
    expect(stats.spaceCount).toBe(0);
    expect(stats.hasMilliLengthUnit).toBe(false);
    expect(stats.globalIds).toEqual([]);
  });
});

