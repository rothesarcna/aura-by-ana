import { Link } from "react-router-dom";
import { Empty, StatusBadge, formatDate } from "../../components/ui";
import { sectionDetailsRoute } from "../../utils/sectionNavigation";
import { getSectionWorkflow } from "../../utils/sectionWorkflow";

export default function SectionFlowList({ components, permissions, data }) {
  const rows = components.map(component => ({ component, flow: getSectionWorkflow(component, permissions, data.feedback || [], data) })).sort((a,b) => a.flow.rank - b.flow.rank);
  return <section className="card sw-card">
    <div className="sw-card-heading"><div><h3>Project Sections</h3><p className="muted">Follow the next step for each section.</p></div><Link to="/dashboard/components/list">View all →</Link></div>
    {rows.length === 0 ? <Empty text="No sections yet. Open Project Sections to get started." /> : <div className="aura-card-scroll" tabIndex={0} aria-label="Project sections" role="region">
      {rows.map(({component, flow}) => <div className="sw-flow-row" key={component.id}>
        <div className="sw-row-content"><strong>{component.name}</strong><small className="muted">{flow.description}</small>{component.due && <small className="muted">Due {formatDate(component.due)}</small>}</div>
        <StatusBadge status={component.status}/><Link className="btn small" to={`${sectionDetailsRoute(component.id)}&panel=${flow.panel}`}>{flow.action}</Link>
      </div>)}
    </div>}
  </section>;
}
