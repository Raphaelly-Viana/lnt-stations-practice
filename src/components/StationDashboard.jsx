
import { useState } from 'react';

const REQUIRED_PDFS = 7;

export default function StationDashboard(props) {
  return <Dashboard key={props.station} {...props} />;
}

function Dashboard({ station, pending, completed }) {
  const storageKey = `lnt-snags-${station}`;

  // Load snag records for the current station.
  const [snags, setSnags] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) || '[]');
    } catch {
      return [];
    }
  });

  const [description, setDescription] = useState('');
  const [owner, setOwner] = useState('');
  const [action, setAction] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [handoverExpanded, setHandoverExpanded] = useState(false);

  // Calculate station progress.
  const open = snags.filter(s => !s.completedAt).length;
  const resolved = snags.length - open;

  const loaded = pending != null && completed != null;
  const total = loaded ? pending + completed : null;

  const expectedTotal = Math.max(REQUIRED_PDFS, total || 0);

  const percent = loaded
    ? Math.min(100, Math.round(completed / expectedTotal * 100))
    : 0;

  const documentsReady =
    loaded && completed >= REQUIRED_PDFS && pending === 0;

  const readyForReview = documentsReady && open === 0;

  // Save snag records locally.
  function save(next) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setSnags(next);
      return true;
    } catch {
      alert('Unable to save snag records.');
      return false;
    }
  }

  // Add a new snag.
  function add(event) {
    event.preventDefault();

    if (!description.trim()) return;

    const newSnag = {
      id: crypto.randomUUID(),
      description: description.trim(),
      owner: owner.trim(),
      action: action.trim(),
      createdAt: new Date().toISOString(),
      completedAt: null
    };

    if (save([...snags, newSnag])) {
      setDescription('');
      setOwner('');
      setAction('');
    }
  }

  // Complete or reopen a snag.
  function toggle(id) {
    save(snags.map(s =>
      s.id === id
        ? {
            ...s,
            completedAt: s.completedAt
              ? null
              : new Date().toISOString()
          }
        : s
    ));
  }

  return (
    <section className="station-dashboard">

      {/* Station progress cards */}
      <div className="dashboard-grid">

        <div className="dashboard-stat">
          <span>PDF Progress</span>
          <strong>
            {loaded
              ? `${completed} / ${expectedTotal}`
              : 'Loading…'}
          </strong>
          <progress max="100" value={percent} />
          <small>
            {loaded ? `${percent}% completed` : 'Loading PDFs'}
          </small>
        </div>

        <div className="dashboard-stat">
          <span>Pending PDFs</span>
          <strong>{pending ?? '—'}</strong>
          <small>Awaiting completion</small>
        </div>

        <div className="dashboard-stat">
          <span>Open Snags</span>
          <strong className={open ? 'snag-open' : ''}>
            {open}
          </strong>
          <small>Outstanding work</small>
        </div>

        <div className="dashboard-stat">
          <span>Completed Snags</span>
          <strong>{resolved}</strong>
          <small>Resolved items</small>
        </div>

      </div>

      {/* Handover summary */}
      <button
        type="button"
        className="snag-toggle"
        aria-expanded={handoverExpanded}
        onClick={() => setHandoverExpanded(current => !current)}
      >
        Handover Summary
        <span>{handoverExpanded ? '−' : '+'}</span>
      </button>

      {handoverExpanded && (
        <div className="snag-panel">

          <div className="dashboard-stat">
            <span>Station Status</span>

            <strong style={{
              color: readyForReview ? '#27834b' : '#b45309',
              fontSize: '20px'
            }}>
              {!loaded
                ? 'Loading…'
                : readyForReview
                  ? 'Ready for Handover Review'
                  : 'In Progress'}
            </strong>

            <small>
              Final handover requires verification and approval.
            </small>
          </div>

          <div className="dashboard-grid">

            <div className="dashboard-stat">
              <span>Required Quality Plans</span>
              <strong>{REQUIRED_PDFS}</strong>
            </div>

            <div className="dashboard-stat">
              <span>Completed PDFs</span>
              <strong>{completed ?? '—'}</strong>
            </div>

            <div className="dashboard-stat">
              <span>Missing Documents</span>
              <strong>
                {loaded
                  ? Math.max(0, REQUIRED_PDFS - total)
                  : '—'}
              </strong>
            </div>

            <div className="dashboard-stat">
              <span>Outstanding Snags</span>
              <strong>{open}</strong>
            </div>

          </div>

          <article className="snag-record">
            <strong>Handover Checklist</strong>

            <div>
              {documentsReady ? '✓' : '○'} Quality Plans completed
            </div>

            <div>
              {loaded && pending === 0 ? '✓' : '○'} No pending PDFs
            </div>

            <div>
              {open === 0 ? '✓' : '○'} No open snags
            </div>

            <div>
              ○ Final verification and approval
            </div>

            <small>
              Document counts do not verify individual Quality Plan
              identities or inspection results.
            </small>
          </article>

        </div>
      )}

      {/* Snag list */}
      <button
        type="button"
        className="snag-toggle"
        aria-expanded={expanded}
        onClick={() => setExpanded(current => !current)}
      >
        Snag List
        <span>{expanded ? '−' : '+'}</span>
      </button>

      {expanded && (
        <div className="snag-panel">

          <form className="snag-form" onSubmit={add}>

            <label>
              Description
              <textarea
                required
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Describe outstanding work"
              />
            </label>

            <label>
              Assigned to
              <input
                value={owner}
                onChange={e => setOwner(e.target.value)}
                placeholder="Name"
              />
            </label>

            <label>
              Next action
              <input
                value={action}
                onChange={e => setAction(e.target.value)}
                placeholder="Required action"
              />
            </label>

            <button type="submit">Add Snag</button>

          </form>

          {!snags.length && <p>No snags recorded.</p>}

          {snags.map(s => (
            <article className="snag-record" key={s.id}>

              <strong>{s.description}</strong>

              <small>
                {s.completedAt ? 'Completed' : 'Open'}
                {' · Added '}
                {new Date(s.createdAt).toLocaleDateString('en-NZ')}
              </small>

              {s.owner && (
                <div>Assigned to: {s.owner}</div>
              )}

              {s.action && (
                <div>Next action: {s.action}</div>
              )}

              {s.completedAt && (
                <small>
                  Completed{' '}
                  {new Date(s.completedAt).toLocaleDateString('en-NZ')}
                </small>
              )}

              <button type="button" onClick={() => toggle(s.id)}>
                {s.completedAt ? 'Reopen' : 'Mark Complete'}
              </button>

            </article>
          ))}

        </div>
      )}

    </section>
  );
}
