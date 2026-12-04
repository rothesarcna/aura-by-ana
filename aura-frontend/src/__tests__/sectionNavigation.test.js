import {
  describe,
  expect,
  it,
} from "vitest";

import {
  sameSectionId,
  resolveSection,
  sectionRoute,
  sectionDetailsRoute,
  filterSectionRecords,
} from "../utils/sectionNavigation";

const components = [
  {
    id: 1,
    name: "Introduction",
    archived: false,
  },
  {
    id: 2,
    name: "Methodology",
    archived: false,
  },
  {
    id: 3,
    name: "Archived section",
    archived: true,
  },
];

const records = [
  { id: 11, componentId: 1 },
  { id: 12, componentId: "1" },
  { id: 13, componentId: 2 },
  { id: 14, componentId: null },
];

describe("Section navigation", () => {
  it("matches numeric and string section IDs", () => {
    expect(sameSectionId(1, "1")).toBe(true);
  });

  it("rejects different IDs", () => {
    expect(sameSectionId(1, 2)).toBe(false);
  });

  it("rejects missing IDs", () => {
    expect(sameSectionId(null, null)).toBe(false);
  });

  it("rejects empty IDs", () => {
    expect(sameSectionId("", "")).toBe(false);
  });

  it("resolves an active section", () => {
    expect(resolveSection(components, "1"))
      .toEqual(components[0]);
  });

  it("rejects archived sections", () => {
    expect(resolveSection(components, 3))
      .toBeNull();
  });

  it("rejects unavailable sections", () => {
    expect(resolveSection(components, 999))
      .toBeNull();
  });

  it("rejects missing section context", () => {
    expect(resolveSection(components, ""))
      .toBeNull();
  });

  it("handles an empty project", () => {
    expect(resolveSection([], 1))
      .toBeNull();
  });

  it("adds section context to feedback routes", () => {
    expect(
      sectionRoute("/dashboard/feedback/all", 1)
    ).toBe(
      "/dashboard/feedback/all?componentId=1"
    );
  });

  it("adds section context to task routes", () => {
    expect(
      sectionRoute("/dashboard/team/tasks", 2)
    ).toBe(
      "/dashboard/team/tasks?componentId=2"
    );
  });

  it("adds section context to resources", () => {
    expect(
      sectionRoute("/dashboard/files/by-component", 2)
    ).toBe(
      "/dashboard/files/by-component?componentId=2"
    );
  });

  it("preserves existing query parameters", () => {
    expect(
      sectionRoute("/dashboard/feedback/all?status=Open", 1)
    ).toBe(
      "/dashboard/feedback/all?status=Open&componentId=1"
    );
  });

  it("replaces previous section context", () => {
    expect(
      sectionRoute("/dashboard/team/tasks?componentId=1", 2)
    ).toBe(
      "/dashboard/team/tasks?componentId=2"
    );
  });

  it("preserves global navigation without context", () => {
    expect(
      sectionRoute("/dashboard/feedback/all", "")
    ).toBe("/dashboard/feedback/all");
  });

  it("generates the correct section return route", () => {
    expect(sectionDetailsRoute(2))
      .toBe("/dashboard/components/details?id=2");
  });

  it("returns to the section list without an ID", () => {
    expect(sectionDetailsRoute(null))
      .toBe("/dashboard/components/list");
  });

  it("filters records by their section", () => {
    expect(
      filterSectionRecords(records, 1)
    ).toEqual([
      records[0],
      records[1],
    ]);
  });

  it("excludes unrelated and unassigned records", () => {
    expect(
      filterSectionRecords(records, 2)
    ).toEqual([records[2]]);
  });

  it("returns no records for an unmatched section", () => {
    expect(
      filterSectionRecords(records, 999)
    ).toEqual([]);
  });

  it("preserves all records without a section filter", () => {
    expect(
      filterSectionRecords(records, "")
    ).toEqual(records);
  });

  it("handles an empty collection", () => {
    expect(
      filterSectionRecords([], 1)
    ).toEqual([]);
  });
});