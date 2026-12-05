import { describe, it, expect } from "vitest";
import { getReviewRecordIssue } from "../utils/submissionLifecycle";

describe("Submission review record consistency", () => {
  const section = { id: 1, status: "Under Review" };
  const submission = { componentId: 1, version: 1, status: "Under Review" };
  it("flags a missing submission", () => {
    expect(getReviewRecordIssue(section, [])).toMatch(/No submission record/);
  });
  it("does not accept a submission from another section", () => {
    expect(getReviewRecordIssue(section, [{ ...submission, componentId: 2 }])).toMatch(/No submission record/);
  });
  it("flags mismatched statuses", () => {
    expect(getReviewRecordIssue(section, [{ ...submission, status: "Submitted" }])).toMatch(/inconsistent/);
  });
  it("accepts matching records", () => {
    expect(getReviewRecordIssue(section, [submission])).toBeNull();
  });
  it("checks the latest version rather than an older matching version", () => {
    expect(getReviewRecordIssue(section, [submission, { ...submission, version: 2, status: "Resubmitted" }])).toMatch(/inconsistent/);
  });
  it("accepts equivalent numeric and string section IDs", () => {
    expect(getReviewRecordIssue(section, [{ ...submission, componentId: "1" }])).toBeNull();
  });
  it("does not flag pending sections as missing review records", () => {
    expect(getReviewRecordIssue({ ...section, status: "Pending" }, [])).toBeNull();
  });
  it.each(["Submitted", "Resubmitted"])("validates %s records", (status) => {
    expect(getReviewRecordIssue({ ...section, status }, [])).toMatch(/No submission record/);
    expect(getReviewRecordIssue({ ...section, status }, [{ ...submission, status }])).toBeNull();
  });
});
