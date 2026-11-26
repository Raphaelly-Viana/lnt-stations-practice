/* Folder cards with live file counts. */
function FolderList({ folders, onSelectFolder, counts = {} }) {
  const folderIcons = {
    'Drawings & As-builts': '📐',
    'Before Changeover Photos': '📷',
    'New Photos': '📸',
    'PDFs to Complete': '📝',
    'Completed PDFs': '📄',
    'Site Visit': '📋'
  };
  return (
    <div className="folder-section">
      <h3>Folders</h3>
      <div className="folder-grid">
        {folders.map(folder => (
          <button type="button" key={folder} className="folder-card" onClick={() => onSelectFolder(folder)}>
            <span className="folder-icon" aria-hidden="true">{folderIcons[folder] || '📁'}</span>
            <span className="folder-name">
              {folder}
              <span className="folder-count">{counts[folder] == null ? 'Loading…' : `${counts[folder]} ${counts[folder] === 1 ? 'file' : 'files'}`}</span>
            </span>
            <span className="folder-arrow" aria-hidden="true">›</span>
          </button>
        ))}
      </div>
    </div>
  );
}
export default FolderList;
