import { Link } from 'react-router-dom';
import { Empty, formatDate, daysUntil } from '../../components/ui';

export default function ProjectRequirementsSummary({ data = {} }) {
  const active = item => item.archived !== true && item.active !== false;
  const tasks = (data.tasks || []).filter(item => active(item) && item.status !== 'Done');
  const feedback = (data.feedback || []).filter(item => active(item) && item.status === 'Open');
  const unresolved = feedback.filter(item => String(item.type).toLowerCase() === 'feedback');
  const clarifications = feedback.filter(item => String(item.type).toLowerCase() === 'clarification');
  const sections = (data.components || []).filter(item => active(item) && item.status !== 'Approved');
  const deadlines = [...sections.map(item => ({...item, kind: 'Section', label: item.name})), ...tasks.map(item => ({...item, kind: 'Task', label: item.title || item.name || 'Revision task'}))].filter(item => item.due).sort((a,b) => a.due.localeCompare(b.due));
  return <section className="card sw-card">
    <div className="sw-card-heading"><h3>Project follow-ups</h3></div>
    <div className="sw-followups">
      <Link to="/dashboard/team/tasks"><strong>{tasks.length}</strong> Outstanding tasks</Link>
      <Link to="/dashboard/feedback/all"><strong>{unresolved.length}</strong> Unresolved feedback</Link>
      <Link to="/dashboard/feedback/clarifications"><strong>{clarifications.length}</strong> Open clarifications</Link>
    </div>
    <div className="sw-card-heading"><h3>Deadlines</h3></div>
    <div className="aura-card-scroll" tabIndex={0} role="region" aria-label="Project deadlines">
      {deadlines.length ? deadlines.map(item => <Link key={`${item.kind}-${item.id}`} className="sw-flow-row" to={item.kind === 'Task' ? '/dashboard/team/tasks' : '/dashboard/components/list'}><span className="sw-row-content"><strong>{item.label}</strong><small className="muted">{item.kind} · {formatDate(item.due)}</small></span><small className={daysUntil(item.due)<0?'danger':'muted'}>{daysUntil(item.due)<0?'Overdue':daysUntil(item.due)===0?'Due today':'Upcoming'}</small></Link>) : <Empty text="No outstanding deadlines."/>}
    </div>
  </section>;
}
