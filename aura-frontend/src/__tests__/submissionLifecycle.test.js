import { describe, it, expect } from "vitest";

import {
  getSubmissionHistory,
  getLatestSubmission,
  getOpenTaskCount,
  validateSubmission,
  validateReview,
  getReviewSourceLabel,
  getSubmissionActionLabel,
  getSubmissionStatus,
} from "../utils/submissionLifecycle";

import {
  getProjectPermissions,
} from "../utils/projectPermissions";

/* ========================================
   TEST FIXTURES
======================================== */

const OWNER = {
  id: "1",
  role: "student",
};

const STUDENT = {
  id: "2",
  role: "student",
};

const ADVISER = {
  id: "3",
  role: "adviser",
};

const OUTSIDER = {
  id: "4",
  role: "student",
};

const PROJECT = {
  id: "101",
  ownerId: OWNER.id,
};

const MEMBERS = [
  {
    id: "11",
    userId: OWNER.id,
    registered: true,
    active: true,
    accountRole: "student",
  },
  {
    id: "12",
    userId: STUDENT.id,
    registered: true,
    active: true,
    accountRole: "student",
  },
];

const ADVISER_MEMBER = {
  id: "13",
  userId: ADVISER.id,
  registered: true,
  active: true,
  accountRole: "adviser",
};

const WITH_ADVISER = [
  ...MEMBERS,
  ADVISER_MEMBER,
];

const section = (
  status = "Pending",
  overrides = {}
) => ({
  id: "201",
  projectId: PROJECT.id,
  status,
  archived: false,
  openTaskCount: 0,
  ...overrides,
});

const submission = (
  version = 1,
  status = "Submitted",
  overrides = {}
) => ({
  id: String(300 + version),
  componentId: "201",
  version,
  status,
  reference: `https://example.com/version-${version}`,
  ...overrides,
});

const task = (
  status = "To Do",
  overrides = {}
) => ({
  id: "401",
  componentId: "201",
  status,
  archived: false,
  ...overrides,
});

const permissions = (
  user = OWNER,
  members = MEMBERS
) =>
  getProjectPermissions(
    user,
    PROJECT,
    members
  );

const submit = (overrides = {}) =>
  validateSubmission({
    component: section(),
    submissions: [],
    tasks: [],
    permissions: permissions(),
    reference: "https://example.com/document",
    notes: "Initial submission",
    ...overrides,
  });

const review = (overrides = {}) =>
  validateReview({
    component: section("Submitted"),
    submissions: [submission()],
    tasks: [],
    permissions: permissions(),
    status: "Approved",
    note: "External adviser approved the work.",
    expectedSubmissionId: submission().id,
    reviewerName: "External Academic Adviser",
    ...overrides,
  });

/* ========================================
   SUBMISSION HISTORY
======================================== */

describe("submission history", () => {
  it("filters submissions by section", () => {
    const records = [
      submission(1),
      submission(2),
      submission(3, "Submitted", {
        componentId: "999",
      }),
    ];

    expect(
      getSubmissionHistory(records, "201")
    ).toHaveLength(2);
  });

  it("sorts submission versions newest first", () => {
    const records = [
      submission(1),
      submission(3),
      submission(2),
    ];

    expect(
      getSubmissionHistory(records, "201")
        .map(item => item.version)
    ).toEqual([3, 2, 1]);
  });

  it("does not mutate the original submission array", () => {
    const records = [
      submission(1),
      submission(3),
      submission(2),
    ];

    getSubmissionHistory(records, "201");

    expect(
      records.map(item => item.version)
    ).toEqual([1, 3, 2]);
  });

  it("returns the latest submission", () => {
    const records = [
      submission(1, "For Revision"),
      submission(2, "Resubmitted"),
    ];

    expect(
      getLatestSubmission(records, "201")
    ).toMatchObject({
      version: 2,
      status: "Resubmitted",
    });
  });

  it("returns null when no submission exists", () => {
    expect(
      getLatestSubmission([], "201")
    ).toBeNull();
  });

  it("normalizes numeric and string section IDs", () => {
    expect(
      getLatestSubmission(
        [submission(1)],
        201
      )
    ).not.toBeNull();
  });
});

/* ========================================
   OPEN TASK VALIDATION
======================================== */

describe("submission task restrictions", () => {
  it("counts unfinished section tasks", () => {
    expect(
      getOpenTaskCount(section(), [
        task("To Do"),
        task("In Progress"),
        task("Needs Clarification"),
        task("Done"),
      ])
    ).toBe(3);
  });

  it("excludes archived tasks", () => {
    expect(
      getOpenTaskCount(section(), [
        task("To Do", {
          archived: true,
        }),
      ])
    ).toBe(0);
  });

  it("excludes tasks belonging to another section", () => {
    expect(
      getOpenTaskCount(section(), [
        task("To Do", {
          componentId: "999",
        }),
      ])
    ).toBe(0);
  });

  it("respects the server-reported unfinished count", () => {
    expect(
      getOpenTaskCount(
        section("For Revision", {
          openTaskCount: 4,
        }),
        [task("Done")]
      )
    ).toBe(4);
  });
});

/* ========================================
   SUBMISSION PERMISSIONS
======================================== */

describe("submission permissions", () => {
  it("allows the project owner to submit", () => {
    expect(
      permissions().canSubmitWork
    ).toBe(true);
  });

  it("allows a registered student member to submit", () => {
    expect(
      permissions(STUDENT).canSubmitWork
    ).toBe(true);
  });

  it("prevents registered advisers from submitting student work", () => {
    expect(
      permissions(
        ADVISER,
        WITH_ADVISER
      ).canSubmitWork
    ).toBe(false);
  });

  it("prevents outsiders from submitting", () => {
    expect(
      permissions(OUTSIDER).canSubmitWork
    ).toBe(false);
  });

  it("allows owners to record external decisions", () => {
    const result = permissions();

    expect(
      result.canRecordExternalReview
    ).toBe(true);

    expect(result.reviewSource)
      .toBe("EXTERNAL_ADVISER");
  });

  it("prevents ordinary student members from reviewing", () => {
    expect(
      permissions(STUDENT)
        .canReviewSubmission
    ).toBe(false);
  });

  it("allows a registered adviser to review", () => {
    const result = permissions(
      ADVISER,
      WITH_ADVISER
    );

    expect(
      result.canReviewAsAdviser
    ).toBe(true);

    expect(result.reviewSource)
      .toBe("REGISTERED_ADVISER");
  });

  it("prevents owners from bypassing an active registered adviser", () => {
    const result = permissions(
      OWNER,
      WITH_ADVISER
    );

    expect(
      result.hasRegisteredAdviser
    ).toBe(true);

    expect(
      result.canReviewSubmission
    ).toBe(false);
  });

  it("does not count inactive advisers as active reviewers", () => {
    const result = permissions(
      OWNER,
      [
        ...MEMBERS,
        {
          ...ADVISER_MEMBER,
          active: false,
        },
      ]
    );

    expect(
      result.canRecordExternalReview
    ).toBe(true);
  });

  it("does not grant authority through an academic role label", () => {
    const result = permissions(
      STUDENT,
      MEMBERS.map(member => ({
        ...member,
        role: "Adviser",
      }))
    );

    expect(
      result.canReviewSubmission
    ).toBe(false);
  });
});

/* ========================================
   INITIAL SUBMISSION
======================================== */

describe("initial submission validation", () => {
  it("accepts a valid initial submission", () => {
    expect(submit()).toBeNull();
  });

  it("rejects an archived section", () => {
    expect(
      submit({
        component: section("Pending", {
          archived: true,
        }),
      })
    ).toMatch(/active project section/i);
  });

  it("rejects unauthorized submissions", () => {
    expect(
      submit({
        permissions: permissions(OUTSIDER),
      })
    ).toMatch(/permission/i);
  });

  it("rejects a blank reference", () => {
    expect(
      submit({
        reference: "   ",
      })
    ).toMatch(/reference or document link/i);
  });

  it("rejects references exceeding 500 characters", () => {
    expect(
      submit({
        reference: "x".repeat(501),
      })
    ).toMatch(/500 characters/i);
  });

  it.each(["chapter1.pdf", "javascript:alert(1)", "https://", "https://user:pass@example.com"])("rejects invalid document link %s", (reference) => {
    expect(submit({ reference })).toMatch(/valid HTTP or HTTPS document link/i);
  });

  it("rejects notes exceeding 2000 characters", () => {
    expect(
      submit({
        notes: "x".repeat(2001),
      })
    ).toMatch(/2000 characters/i);
  });

  it("rejects duplicate submissions", () => {
    expect(
      submit({
        component: section("Submitted"),
        submissions: [submission()],
      })
    ).toMatch(/not accepting submissions/i);
  });

  it("rejects inconsistent pending submission history", () => {
    expect(
      submit({
        submissions: [submission()],
      })
    ).toMatch(/reconciliation/i);
  });

  it("allows an initial submission with unfinished tasks", () => {
    expect(
      submit({
        tasks: [task("To Do")],
      })
    ).toBeNull();
  });

  it.each([
    "Under Review",
    "Resubmitted",
    "Approved",
  ])(
    "rejects submissions in %s status",
    status => {
      expect(
        submit({
          component: section(status),
        })
      ).toMatch(/not accepting submissions/i);
    }
  );
});

/* ========================================
   RESUBMISSION
======================================== */

describe("resubmission validation", () => {
  it("allows resubmission after all tasks are completed", () => {
    expect(
      submit({
        component: section("For Revision"),
        submissions: [
          submission(1, "For Revision"),
        ],
        tasks: [task("Done", { feedbackId: "501" })],
        feedback: [{ id: "501", sourceSubmissionId: "301" }],
      })
    ).toBeNull();
  });

  it("blocks resubmission without a task linked to the latest feedback", () => {
    expect(submit({ component: section("For Revision"), submissions: [submission(1, "For Revision")], tasks: [task("Done")] })).toMatch(/latest submission feedback/i);
  });

  it("blocks resubmission with unfinished tasks", () => {
    expect(
      submit({
        component: section("For Revision"),
        submissions: [
          submission(1, "For Revision"),
        ],
        tasks: [task("In Progress")],
      })
    ).toMatch(/remaining tasks/i);
  });

  it("blocks resubmission when history is missing", () => {
    expect(
      submit({
        component: section("For Revision"),
        submissions: [],
      })
    ).toMatch(/inconsistent/i);
  });

  it("blocks resubmission when the latest status is inconsistent", () => {
    expect(
      submit({
        component: section("For Revision"),
        submissions: [
          submission(1, "Submitted"),
        ],
      })
    ).toMatch(/inconsistent/i);
  });

  it("blocks resubmission using the server task count", () => {
    expect(
      submit({
        component: section("For Revision", {
          openTaskCount: 2,
        }),
        submissions: [
          submission(1, "For Revision"),
        ],
        tasks: [],
      })
    ).toMatch(/remaining tasks/i);
  });
});

/* ========================================
   REVIEW VALIDATION
======================================== */

describe("submission review validation", () => {
  it("accepts a valid external adviser decision", () => {
    expect(review()).toBeNull();
  });

  it("rejects external decisions without notes", () => {
    expect(
      review({
        note: " ",
      })
    ).toMatch(/external adviser/i);
  });

  it("rejects review by an ordinary student", () => {
    expect(
      review({
        permissions: permissions(STUDENT),
      })
    ).toMatch(/permission/i);
  });

  it("rejects review without a submission record", () => {
    expect(
      review({
        submissions: [],
      })
    ).toMatch(/submit the section/i);
  });

  it("rejects inconsistent submission and section statuses", () => {
    expect(
      review({
        submissions: [
          submission(1, "Under Review"),
        ],
      })
    ).toMatch(/inconsistent/i);
  });

  it("blocks approval while tasks remain unfinished", () => {
    expect(
      review({
        tasks: [task("To Do")],
      })
    ).toMatch(/remaining tasks/i);
  });

  it("excludes approval from available decisions when server tasks remain", () => {
    const allowed = permissions()
      .getAllowedReviewStatuses(
        section("Submitted", {
          openTaskCount: 2,
        })
      );

    expect(allowed).toContain("For Revision");

    expect(allowed).not.toContain("Approved");
  });

  it("allows registered adviser approval without optional notes", () => {
    expect(
      review({
        permissions: permissions(
          ADVISER,
          WITH_ADVISER
        ),
        note: "",
      })
    ).toBeNull();
  });

  it("requires registered advisers to provide revision instructions", () => {
    expect(
      review({
        permissions: permissions(
          ADVISER,
          WITH_ADVISER
        ),
        status: "For Revision",
        note: "",
      })
    ).toMatch(/revision instructions/i);
  });

  it("rejects review notes exceeding 1000 characters", () => {
    expect(
      review({
        note: "x".repeat(1001),
      })
    ).toMatch(/1000 characters/i);
  });

  it("allows review of a resubmitted section", () => {
    expect(
      review({
        component: section("Resubmitted"),
        submissions: [
          submission(1, "For Revision"),
          submission(2, "Resubmitted"),
        ],
        expectedSubmissionId: submission(2).id,
      })
    ).toBeNull();
  });

  it("allows approval after entering Under Review", () => {
    expect(
      review({
        component: section("Under Review"),
        submissions: [
          submission(1, "Under Review"),
        ],
      })
    ).toBeNull();
  });

  it("does not allow direct submission through review", () => {
    expect(
      review({
        status: "Submitted",
      })
    ).toMatch(/decision is not available/i);
  });

  it("does not allow direct resubmission through review", () => {
    expect(
      review({
        status: "Resubmitted",
      })
    ).toMatch(/decision is not available/i);
  });

  it("treats Approved as a terminal status", () => {
    expect(
      permissions()
        .getAllowedReviewStatuses(
          section("Approved")
        )
    ).toEqual([]);
  });
});

/* ========================================
   DISPLAY LABELS AND STATUS MAPPING
======================================== */

describe("submission display helpers", () => {
  it("labels registered adviser decisions correctly", () => {
    expect(
      getReviewSourceLabel(
        "REGISTERED_ADVISER"
      )
    ).toBe("Registered adviser");
  });

  it("labels external adviser decisions correctly", () => {
    expect(
      getReviewSourceLabel(
        "EXTERNAL_ADVISER"
      )
    ).toBe("External adviser decision");
  });

  it("does not invent an unknown reviewer source", () => {
    expect(
      getReviewSourceLabel(null)
    ).toBe("Review source not recorded");
  });

  it("labels initial submissions correctly", () => {
    expect(
      getSubmissionActionLabel(
        section("Pending")
      )
    ).toBe("Submit Work");
  });

  it("labels resubmissions correctly", () => {
    expect(
      getSubmissionActionLabel(
        section("For Revision")
      )
    ).toBe("Resubmit Work");
  });

  it("maps Pending to Submitted", () => {
    expect(
      getSubmissionStatus(
        section("Pending")
      )
    ).toBe("Submitted");
  });

  it("maps For Revision to Resubmitted", () => {
    expect(
      getSubmissionStatus(
        section("For Revision")
      )
    ).toBe("Resubmitted");
  });

  it("does not map Approved to another submission status", () => {
    expect(
      getSubmissionStatus(
        section("Approved")
      )
    ).toBeNull();
  });
});

/* ========================================
   STRICT SUBMISSION REVIEW SECURITY
======================================== */

describe("strict submission review security", () => {
  it.each([undefined, null, ""])(
    "rejects missing submission ID: %s",
    (expectedSubmissionId) => {
      expect(
        review({ expectedSubmissionId })
      ).toBe("Select the submission being reviewed.");
    }
  );

  it.each([
    0,
    -1,
    1.5,
    "abc",
    "0",
    "-1",
    true,
    [],
    {},
    Number.MAX_SAFE_INTEGER + 1,
  ])(
    "rejects invalid submission ID: %s",
    (expectedSubmissionId) => {
      expect(
        review({ expectedSubmissionId })
      ).toBe("Invalid expected submission ID.");
    }
  );

  it("rejects a nonexistent submission ID", () => {
    expect(
      review({
        expectedSubmissionId: "999999",
      })
    ).toContain("submission has changed");
  });

  it("rejects a submission from another section", () => {
    const other = submission(2, "Submitted", {
      componentId: "999",
    });

    expect(
      review({
        submissions: [submission(), other],
        expectedSubmissionId: other.id,
      })
    ).toContain("submission has changed");
  });

  it("rejects an outdated submission version", () => {
    const first = submission(1, "For Revision");
    const latest = submission(2, "Resubmitted");

    expect(
      review({
        component: section("Resubmitted"),
        submissions: [first, latest],
        expectedSubmissionId: first.id,
      })
    ).toContain("submission has changed");
  });

  it("accepts the current submission ID", () => {
    expect(
      review({
        expectedSubmissionId: submission().id,
      })
    ).toBeNull();
  });

  it("accepts a numeric current submission ID", () => {
    expect(
      review({
        expectedSubmissionId: Number(submission().id),
      })
    ).toBeNull();
  });

  it.each([undefined, null, "", "   "])(
    "rejects missing external reviewer: %s",
    (reviewerName) => {
      expect(
        review({ reviewerName })
      ).toBe("Enter the external adviser name.");
    }
  );

  it("rejects external reviewer names over 150 characters", () => {
    expect(
      review({
        reviewerName: "A".repeat(151),
      })
    ).toBe(
      "Reviewer name cannot exceed 150 characters."
    );
  });

  it("accepts the maximum reviewer name length", () => {
    expect(
      review({
        reviewerName: "A".repeat(150),
      })
    ).toBeNull();
  });

  it("accepts a registered adviser without an external name", () => {
    expect(
      review({
        permissions: permissions(ADVISER, WITH_ADVISER),
        reviewerName: null,
      })
    ).toBeNull();
  });

  it("rejects owner review when a registered adviser exists", () => {
    expect(
      review({
        permissions: permissions(OWNER, WITH_ADVISER),
      })
    ).not.toBeNull();
  });

  it("accepts a review after targeting the latest version", () => {
    const first = submission(1, "For Revision");
    const latest = submission(2, "Resubmitted");

    expect(
      review({
        component: section("Resubmitted"),
        submissions: [first, latest],
        expectedSubmissionId: latest.id,
      })
    ).toBeNull();
  });
});
