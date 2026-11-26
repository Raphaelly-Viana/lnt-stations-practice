
import { useEffect, useState } from 'react';
import { getFiles } from '../storage';

function FileList({
  files,
  onPreview,
  selectedStation,
  selectedFolder,
  onRename,
  onDelete,
  onMove,
  onDownload
}) {
  const [thumbnails, setThumbnails] = useState({});
  const [activeMenu, setActiveMenu] = useState(null);
  const [movingFile, setMovingFile] = useState(null);
  const [destination, setDestination] = useState('');

  const fileSignature = JSON.stringify(files);

  const photoFolders = [
    'Before Changeover Photos',
    'New Photos',
    'Site Visit'
  ];

  const documentFolders = [
    'Drawings & As-builts',
    'PDFs to Complete'
  ];

  const availableFolders = (
    photoFolders.includes(selectedFolder)
      ? photoFolders
      : documentFolders
  ).filter(folder => folder !== selectedFolder);

  // Load image thumbnails from IndexedDB.
  useEffect(() => {
    let cancelled = false;
    const urls = [];

    async function loadThumbnails() {
      setThumbnails({});

      if (!selectedStation || !selectedFolder) return;

      try {
        const storedFiles = await getFiles(
          selectedStation,
          selectedFolder
        );

        if (cancelled) return;

        const previews = {};

        storedFiles.forEach(file => {
          if (
            file.type?.startsWith('image/') &&
            file.content instanceof Blob
          ) {
            const url = URL.createObjectURL(file.content);

            previews[file.name] = url;
            urls.push(url);
          }
        });

        setThumbnails(previews);
      } catch (error) {
        console.error('Error loading thumbnails:', error);
      }
    }

    loadThumbnails();

    return () => {
      cancelled = true;
      urls.forEach(url => URL.revokeObjectURL(url));
    };
  }, [fileSignature, selectedStation, selectedFolder]);

  // Reset file menus when navigating between folders.
  useEffect(() => {
    setActiveMenu(null);
    setMovingFile(null);
    setDestination('');
  }, [selectedStation, selectedFolder]);

  // Close the menu before running a file action.
  function runAction(action, fileName) {
    setActiveMenu(null);
    action(fileName);
  }

  // Open the destination folder selector.
  function openMoveDialog(fileName) {
    setActiveMenu(null);
    setMovingFile(fileName);
    setDestination('');
  }

  // Move the selected file to another folder.
  async function confirmMove() {
    if (!movingFile || !destination) return;

    await onMove(movingFile, destination);

    setMovingFile(null);
    setDestination('');
  }

  if (files.length === 0) {
    return (
      <p className="gallery-empty">
        No files uploaded yet.
      </p>
    );
  }

  return (
    <>
      <div className="file-gallery-grid">
        {files.map(fileName => (
          <div
            className="file-card-wrapper"
            key={fileName}
          >
            {/* Open the file preview. */}
            <button
              type="button"
              className="file-card"
              onClick={() => onPreview(fileName)}
              title={fileName}
            >
              {thumbnails[fileName] ? (
                <img
                  src={thumbnails[fileName]}
                  alt={fileName}
                  className="file-thumbnail"
                />
              ) : (
                <div className="file-document-icon">
                  📄
                </div>
              )}

              <span className="file-card-name">
                {fileName}
              </span>
            </button>

            {/* File management menu. */}
            <button
              type="button"
              className="file-menu-button"
              title="File options"
              aria-label={`Options for ${fileName}`}
              aria-expanded={activeMenu === fileName}
              onClick={() =>
                setActiveMenu(
                  activeMenu === fileName
                    ? null
                    : fileName
                )
              }
            >
              ⋮
            </button>

            {activeMenu === fileName && (
              <div className="file-action-menu">
                <button
                  type="button"
                  onClick={() =>
                    runAction(onRename, fileName)
                  }
                >
                  Rename
                </button>

                {selectedFolder !== 'Completed PDFs' &&
                  availableFolders.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        openMoveDialog(fileName)
                      }
                    >
                      Move
                    </button>
                  )}

                <button
                  type="button"
                  onClick={() =>
                    runAction(onDownload, fileName)
                  }
                >
                  Download
                </button>

                <button
                  type="button"
                  className="delete-file-action"
                  onClick={() =>
                    runAction(onDelete, fileName)
                  }
                >
                  Delete
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Move file dialog. */}
      {movingFile && (
        <div className="file-modal-overlay">
          <div
            className="file-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="move-file-title"
          >
            <h3 id="move-file-title">Move File</h3>

            <p>{movingFile}</p>

            <label htmlFor="destination-folder">
              Destination folder
            </label>

            <select
              id="destination-folder"
              value={destination}
              onChange={event =>
                setDestination(event.target.value)
              }
            >
              <option value="">
                Select a folder
              </option>

              {availableFolders.map(folder => (
                <option key={folder} value={folder}>
                  {folder}
                </option>
              ))}
            </select>

            <div className="file-modal-actions">
              <button
                type="button"
                className="file-cancel-button"
                onClick={() => setMovingFile(null)}
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={!destination}
                onClick={confirmMove}
              >
                Move File
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default FileList;
