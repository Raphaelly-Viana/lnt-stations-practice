
import { useEffect, useState } from 'react';
import { openDatabase } from '../storage';

const REQUIRED_PDFS = 7;

// Generate permanent station IDs.
const stations = Array.from({ length: 40 }, (_, index) =>
  `Station ${String(index + 1).padStart(2, '0')}`
);

function StationList({ onSelectStation, stationNames = {} }) {
  const [search, setSearch] = useState('');
  const [stationProgress, setStationProgress] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Load station progress from local storage.
  useEffect(() => {
    let cancelled = false;

    async function loadProgress() {
      try {
        const db = await openDatabase();

        const files = await new Promise((resolve, reject) => {
          const transaction = db.transaction('files', 'readonly');
          const request = transaction.objectStore('files').getAll();

          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        }).finally(() => db.close());

        const results = {};

        for (const station of stations) {
          const pending = new Set(
            files
              .filter(file =>
                file.station === station &&
                file.folder === 'PDFs to Complete'
              )
              .map(file => file.name)
          ).size;

          const completed = new Set(
            files
              .filter(file =>
                file.station === station &&
                file.folder === 'Completed PDFs'
              )
              .map(file => file.name)
          ).size;

          let snags = [];

          try {
            snags = JSON.parse(
              localStorage.getItem(`lnt-snags-${station}`) || '[]'
            );

            if (!Array.isArray(snags)) {
              throw new Error('Invalid snag records.');
            }
          } catch {
            results[station] = { unavailable: true };
            continue;
          }

          const openSnags = snags.filter(
            snag => !snag.completedAt
          ).length;

          const total = Math.max(
            REQUIRED_PDFS,
            pending + completed
          );

          const percent = Math.min(
            100,
            Math.round(completed / total * 100)
          );

          const readyForReview =
            completed >= REQUIRED_PDFS &&
            pending === 0 &&
            openSnags === 0;

          const status = readyForReview
            ? 'Ready for Review'
            : completed === 0 && snags.length === 0
              ? 'Not Started'
              : 'In Progress';

          results[station] = {
            pending,
            completed,
            total,
            percent,
            openSnags,
            readyForReview,
            status
          };
        }

        if (!cancelled) {
          setStationProgress(results);
          setError('');
        }

      } catch (err) {
        console.error('Unable to load station progress:', err);

        if (!cancelled) {
          setError('Unable to load station progress.');
        }

      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadProgress();

    return () => {
      cancelled = true;
    };
  }, []);

  // Search by custom name or permanent station ID.
  const filteredStations = stations.filter(station => {
    const displayName = stationNames[station]?.trim() || station;
    const searchText = search.trim().toLowerCase();

    return (
      displayName.toLowerCase().includes(searchText) ||
      station.toLowerCase().includes(searchText)
    );
  });

  return (
    <div className="station-list">

      <h2>All Stations</h2>

      <input
        type="text"
        placeholder="Search station..."
        value={search}
        onChange={event => setSearch(event.target.value)}
      />

      <p>{filteredStations.length} stations found</p>

      {error && <p role="alert">{error}</p>}

      <div className="station-grid">

        {filteredStations.map(station => {
          const progress = stationProgress[station];
          const displayName =
            stationNames[station]?.trim() || station;

          return (
            <button
              type="button"
              className="station-progress-card"
              key={station}
              onClick={() => onSelectStation(station)}
            >

              <div className="station-card-heading">
                <strong>{displayName}</strong>
                <span>›</span>
              </div>

              {loading ? (
                <small>Loading progress...</small>
              ) : !progress || progress.unavailable ? (
                <small>Progress unavailable</small>
              ) : (
                <>
                  <div className="station-progress-label">
                    <span>PDF Progress</span>
                    <strong>
                      {progress.completed}/{progress.total}
                    </strong>
                  </div>

                  <div className="station-progress-track">
                    <div
                      className="station-progress-fill"
                      style={{
                        width: `${progress.percent}%`,
                        backgroundColor:
                          progress.percent === 100
                            ? '#27834b'
                            : '#e51f19'
                      }}
                    />
                  </div>

                  <div className="station-progress-label">
                    <span>{progress.percent}% completed</span>
                    <span>{progress.pending} pending</span>
                  </div>

                  <div className="station-card-footer">

                    <span style={{
                      color: progress.openSnags
                        ? '#b45309'
                        : '#64748b'
                    }}>
                      {progress.openSnags} Open Snags
                    </span>

                    <span style={{
                      color: progress.readyForReview
                        ? '#27834b'
                        : '#64748b'
                    }}>
                      {progress.status}
                    </span>

                  </div>
                </>
              )}

            </button>
          );
        })}

      </div>
    </div>
  );
}

export default StationList;
