
import { useEffect, useState } from 'react';
import {
  connectDropbox,
  handleDropboxCallback,
  isDropboxConnected,
  disconnectDropbox,
  listDropboxFiles
} from '../dropbox';

// Prevent duplicate OAuth callback requests.
let callbackPromise;

export default function DropboxConnection() {
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Restore and verify the Dropbox session.
  useEffect(() => {
    let active = true;

    async function initialize() {
      try {
        callbackPromise ??= handleDropboxCallback();
        await callbackPromise;

        if (isDropboxConnected()) {
          await listDropboxFiles();

          if (active) {
            setConnected(true);
            setMessage('Dropbox connection verified.');
          }
        }
      } catch (err) {
        disconnectDropbox();

        if (active) {
          setConnected(false);
          setError('Dropbox connection failed. Please reconnect.');
        }
      } finally {
        if (active) setBusy(false);
      }
    }

    initialize();

    return () => {
      active = false;
    };
  }, []);

  // Start Dropbox authorization.
  async function handleConnect() {
    setBusy(true);
    setError('');
    setMessage('');

    try {
      await connectDropbox();
    } catch (err) {
      setError(err.message || 'Unable to connect.');
      setBusy(false);
    }
  }

  // Verify access without modifying Dropbox files.
  async function handleTest() {
    setBusy(true);
    setError('');
    setMessage('');

    try {
      const entries = await listDropboxFiles();

      setMessage(
        `Connection successful. ${entries.length} items found.`
      );
    } catch (err) {
      disconnectDropbox();
      setConnected(false);
      setError('Connection expired or unavailable. Please reconnect.');
    } finally {
      setBusy(false);
    }
  }

  // Clear the local session.
  function handleDisconnect() {
    disconnectDropbox();
    setConnected(false);
    setMessage('');
    setError('');
  }

  return (
    <section className="dropbox-connection">
      <div className="dropbox-status">
        <span
          className="dropbox-status-dot"
          style={{
            backgroundColor: connected
              ? '#27834b'
              : '#94a3b8'
          }}
        />

        <strong>
          {busy
            ? 'Checking Dropbox...'
            : connected
              ? 'Dropbox Connected'
              : 'Dropbox Not Connected'}
        </strong>
      </div>

      <div className="dropbox-actions">
        {connected ? (
          <>
            <button
              onClick={handleTest}
              disabled={busy}
            >
              Test Connection
            </button>

            <button
              onClick={handleDisconnect}
              disabled={busy}
            >
              Disconnect
            </button>
          </>
        ) : (
          <button
            onClick={handleConnect}
            disabled={busy}
          >
            Connect Dropbox
          </button>
        )}
      </div>

      {message && (
        <small role="status" style={{ color: '#27834b' }}>
          {message}
        </small>
      )}

      {error && (
        <small role="alert" style={{ color: '#e51f19' }}>
          {error}
        </small>
      )}
    </section>
  );
}
