import { useState } from "react";
import { StatusBadge } from "../../components/ui";
import { STATUSES } from "../../data/mockData";

/*
 * Help & Guide = ONE page of collapsible cards (no sub-pages, no tabs).
 * Click a card title to open or close it, or use Expand all / Collapse all.
 */

const GUIDES = [
  {
    id: "getting-started",
    title: "Getting Started",
    intro: "AURA connects academic feedback, revision tasks, submissions, and adviser decisions in one workflow.",
    steps: [
      "Open a project from your homepage.",
      "Use Overview to see progress, deadlines, and items that need attention.",
      "Open Project Sections and select the section you want to work on.",
      "Follow the recommended next step in the section workspace.",
      "Use the workspace panels to access related academic records.",
    ],
  },
  {
    id: "manage-projects",
    title: "Managing Project Sections",
    intro: "Organize your academic work into chapters, documents, prototypes, and other deliverables.",
    steps: [
      "Open Project Sections to browse your academic deliverables.",
      "Students with permission can add or edit sections.",
      "Select a section to view its progress and connected records.",
      "Section progress updates automatically from completed tasks.",
      "Use Resources for supporting files and links.",
    ],
  },
  {
    id: "record-feedback",
    title: "Managing Feedback",
    intro: "Keep academic feedback connected to the section it concerns.",
    steps: [
      "Open the Feedback panel inside a project section.",
      "Use the available feedback controls to view or record comments.",
      "Review feedback details and previous versions when available.",
      "Create revision tasks linked to the relevant feedback.",
      "Resolve feedback when its concerns have been addressed.",
    ],
  },
  {
    id: "manage-revisions",
    title: "Completing Revision Tasks",
    intro: "Turn academic feedback into actionable work.",
    steps: [
      "Open the Next Actions panel in your project section.",
      "Review the task description, assignee, priority, and deadline.",
      "Update the status of tasks you have permission to manage.",
      "Mark completed work as Done.",
      "Complete all remaining revision tasks before resubmitting work.",
    ],
  },
  {
    id: "request-clarification",
    title: "Requesting Clarification",
    intro: "Ask for clarification when academic feedback or requirements are unclear.",
    steps: [
      "Open the Clarifications panel in the relevant section.",
      "Use the available clarification request controls.",
      "Describe what you need the adviser to explain.",
      "Review the response when it becomes available.",
      "Use the response to guide your revision tasks.",
    ],
  },
  {
    id: "approval-workflow",
    title: "Submission and Adviser Review",
    intro: "Academic submissions and adviser decisions determine the formal status of a section.",
    steps: [
      "Students open Submission & Review to submit completed work.",
      "Instructors use Submission Reviews to inspect submitted work.",
      "The adviser can mark work Under Review, For Revision, or Approved as permitted.",
      "If revisions are required, students review feedback and complete the linked tasks.",
      "Students resubmit revised work for another review.",
      "Previous submissions and review decisions remain available in the section history.",
    ],
  },
];

const MEANING = {
  Pending: "Work has not been submitted yet.",
  Submitted: "Submitted and waiting for the adviser.",
  "Under Review": "The adviser is reviewing it.",
  "For Revision": "The adviser asked for changes. Finish the revision tasks.",
  Resubmitted: "You fixed the issues and submitted it again.",
  Approved: "The adviser accepted it. No more work needed.",
};

const FAQ = [
  ["What does AURA stand for?", "Academic Updates, Revisions, and Actions."],
  ["What is the Next Action System?", "It turns adviser feedback into clear revision tasks so you know exactly what to do next."],
  ["Can I resubmit before finishing all tasks?", "No. Resubmit is enabled only when every revision task is ticked."],
  ["Can I connect a file to more than one component?", "A file connects to one component at a time. Add a link to the same document if it belongs to several."],
  ["Where do I see what changed between versions?", "Revision History → Changes Made, or the Revision Timeline for a commit-style view."],
];

const SECTION_IDS = [...GUIDES.map((g) => g.id), "statuses", "faq", "contact"];

function HelpCard({ id, title, open, onToggle, children }) {
  return (
    <details className="help-card" open={!!open[id]} onToggle={(e) => onToggle(id, e.currentTarget.open)}>
      <summary>{title}</summary>
      <div className="help-body">{children}</div>
    </details>
  );
}

export default function Help() {
  const [open, setOpen] = useState({ "getting-started": true });
  const [sent, setSent] = useState(false);
  const [form, setForm] = useState({ subject: "", message: "" });

  const toggle = (id, value) => setOpen((o) => (o[id] === value ? o : { ...o, [id]: value }));
  const setAll = (value) => setOpen(Object.fromEntries(SECTION_IDS.map((id) => [id, value])));

  return (
    <div className="help-page">
      <div className="page-head">
        <h1>Help &amp; Guide</h1>
        <p>Learn how to turn adviser feedback into clear revision tasks.</p>
      </div>

      <div className="btn-row" style={{ margin: "0 0 14px" }}>
        <button type="button" className="btn ghost small" onClick={() => setAll(true)}>Expand all</button>
        <button type="button" className="btn ghost small" onClick={() => setAll(false)}>Collapse all</button>
      </div>

      {GUIDES.map((g) => (
        <HelpCard key={g.id} id={g.id} title={g.title} open={open} onToggle={toggle}>
          <p>{g.intro}</p>
          <ol className="steps">{g.steps.map((s) => <li key={s}>{s}</li>)}</ol>
        </HelpCard>
      ))}

      <HelpCard id="statuses" title="Understanding Revision Statuses" open={open} onToggle={toggle}>
        <table className="table">
          <thead><tr><th>Status</th><th>What it means</th></tr></thead>
          <tbody>
            {STATUSES.map((s) => (
              <tr key={s}><td><StatusBadge status={s} /></td><td>{MEANING[s]}</td></tr>
            ))}
          </tbody>
        </table>
      </HelpCard>

      <HelpCard id="faq" title="Frequently Asked Questions" open={open} onToggle={toggle}>
        {FAQ.map(([q, a]) => (
          <details key={q} className="faq">
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </HelpCard>

      <HelpCard id="contact" title="Contact Support" open={open} onToggle={toggle}>
        {sent ? (
          <div className="alert success">Message sent. We'll get back to you soon. (Demo: not actually sent yet.)</div>
        ) : (
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              if (form.subject.trim() && form.message.trim()) setSent(true);
            }}
          >
            <label>Subject<input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></label>
            <label>Message<textarea rows={5} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></label>
            <button className="btn" type="submit">Send</button>
          </form>
        )}
      </HelpCard>
    </div>
  );
}