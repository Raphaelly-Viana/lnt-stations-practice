
import { useState, useEffect } from 'react';
import {
  saveFile,
  getFiles,
  renameFile,
  deleteFile,
  moveFile,
  cleanDuplicateFiles
} from './storage';
import './styles/App.css';
import Header from './components/Header';
import StationList from './components/StationList';
import FolderList from './components/FolderList';
import StationDashboard from './components/StationDashboard';
import FileUpload from './components/FileUpload';
import FileList from './components/FileList';
import FilePreview from './components/FilePreview';
import DropboxConnection from './components/DropboxConnection';

function App() {
  const [notice, setNotice] = useState(null);
  const [selectedStation, setSelectedStation] = useState(null);
  const [selectedFolder, setSelectedFolder] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadedFiles, setUploadedFiles] = useState({});
  const [previewFile, setPreviewFile] = useState(null);
  const [previewType, setPreviewType] = useState(null);
  const [previewName, setPreviewName] = useState(null);

  // Load custom station names from local storage.
  const [stationNames, setStationNames] = useState(() => {
    try {
      return JSON.parse(
        localStorage.getItem('lnt-station-names') || '{}'
      );
    } catch {
      return {};
    }
  });

  // Keep the existing six-folder structure.
  const folders = [
    'Drawings & As-builts',
    'Before Changeover Photos',
    'New Photos',
    'PDFs to Complete',
    'Completed PDFs',
    'Site Visit'
  ];

  const key = `${selectedStation} - ${selectedFolder}`;
  const files = [...new Set(uploadedFiles[key] || [])];

  const currentFileIndex = files.indexOf(previewName);

  const hasPrevious = currentFileIndex > 0;
  const hasNext =
    currentFileIndex >= 0 &&
    currentFileIndex < files.length - 1;

  // Display a temporary success notification.
  function notify(message) {
    setNotice({ message });
  }

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  // Navigate directly to the station list.
  function goToAllStations() {
    setSelectedFile(null);
    setSelectedFolder(null);
    setSelectedStation(null);
  }

  // Change the display name without changing the station ID.
  function handleEditStation() {
    if (!selectedStation) return;

    const newName = window.prompt(
      'Enter station name:',
      stationNames[selectedStation] || selectedStation
    );

    if (newName === null) return;

    const trimmedName = newName.trim();

    if (!trimmedName) {
      alert('Station name cannot be empty.');
      return;
    }

    const updatedNames = {
      ...stationNames,
      [selectedStation]: trimmedName
    };

    setStationNames(updatedNames);

    localStorage.setItem(
      'lnt-station-names',
      JSON.stringify(updatedNames)
    );
  }

  // Close the document and return to the current folder.
  function closePreview() {
    if (previewFile) {
      URL.revokeObjectURL(previewFile);
    }

    setPreviewFile(null);
    setPreviewType(null);
    setPreviewName(null);
  }

  // Navigate back one level at a time.
  function handleBack() {
    if (previewFile) {
      closePreview();
      return;
    }

    setSelectedFile(null);

    if (selectedFolder) {
      setSelectedFolder(null);
    } else {
      setSelectedStation(null);
    }
  }

  // Download the currently selected file.
  function handleDownload() {
    if (!previewFile || !previewName) return;

    const link = document.createElement('a');
    link.href = previewFile;
    link.download = previewName;

    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  // Load files whenever the station or folder changes.
  useEffect(() => {
    if (!selectedStation) return;

    let cancelled = false;

    async function loadFiles() {
      try {

        await cleanDuplicateFiles();
        
        const folderNames = selectedFolder ? [selectedFolder] : folders;
        const entries = await Promise.all(folderNames.map(async folder => {
          const records = await getFiles(selectedStation, folder);
          return [`${selectedStation} - ${folder}`, records.map(file => file.name)];
        }));
        if (cancelled) return;
        setUploadedFiles(previous => ({ ...previous, ...Object.fromEntries(entries) }));
      } catch (error) {
        console.error('Error loading files:', error);
      }
    }

    loadFiles();

    return () => {
      cancelled = true;
    };
  }, [selectedStation, selectedFolder]);

  // Start each navigation screen at the top.
  useEffect(() => {
    window.scrollTo({
      top: 0,
      behavior: 'instant'
    });
  }, [selectedStation, selectedFolder, previewFile]);

  // Open a file in its own dedicated preview screen.
  async function handlePreview(fileName) {
    try {
      const savedFiles = await getFiles(
        selectedStation,
        selectedFolder
      );

      const file = savedFiles.find(
        item => item.name === fileName
      );

      if (!file) {
        alert('File not found.');
        return;
      }

      if (previewFile) {
        URL.revokeObjectURL(previewFile);
      }

      const url = URL.createObjectURL(file.content);

      setPreviewType(file.type);
      setPreviewFile(url);
      setPreviewName(file.name);
    } catch (error) {
      console.error('Error opening file:', error);
      alert('Could not open the file.');
    }
  }

  // Upload a file to the selected station and folder.
  async function handleUpload() {
    if (!selectedFile || !selectedStation || !selectedFolder) {
      return;
    }

    try {
      await saveFile(
        selectedStation,
        selectedFolder,
        selectedFile
      );
    } catch (error) {
      console.error('Error saving file:', error);

      if (error.message === 'This file already exists.') {
        alert('This file already exists in this folder.');
      } else {
        alert('Could not save the file. Please try again.');
      }

      return;
    }

    const folderKey = `${selectedStation} - ${selectedFolder}`;

    setUploadedFiles(previousFiles => {
      const existingFiles = previousFiles[folderKey] || [];

      return {
        ...previousFiles,
        [folderKey]: existingFiles.includes(selectedFile.name)
          ? existingFiles
          : [...existingFiles, selectedFile.name]
      };
    });

    setSelectedFile(null);
    notify("File uploaded successfully.");
  }

  // Refresh affected folders after a file operation.
  async function refreshFolders(station, folderNames) {
    const entries = await Promise.all(folderNames.map(async folder => {
      const records = await getFiles(station, folder);
      return [`${station} - ${folder}`, records.map(file => file.name)];
    }));
    setUploadedFiles(previous => ({ ...previous, ...Object.fromEntries(entries) }));
  }

  // Rename a file without changing its original extension.
  async function handleRename(fileName) {
    const newName = window.prompt('Enter new file name:', fileName);
    if (newName === null || newName.trim() === fileName) return;
    try {
      await renameFile(selectedStation, selectedFolder, fileName, newName);
      await refreshFolders(selectedStation, [selectedFolder]);
      notify("File renamed successfully.");
    } catch (error) {
      alert(error.message || 'Unable to rename file.');
    }
  }

  // Delete a file only after explicit confirmation.
  async function handleDelete(fileName) {
    if (!window.confirm(`Permanently delete "${fileName}"?`)) return;
    try {
      await deleteFile(selectedStation, selectedFolder, fileName);
      await refreshFolders(selectedStation, [selectedFolder]);
      notify("File deleted successfully.");
    } catch (error) {
      alert(error.message || 'Unable to delete file.');
    }
  }

  // Move a file to an eligible folder in the same station.
  async function handleMove(fileName, destinationFolder) {
    try {
      await moveFile(selectedStation, selectedFolder, destinationFolder, fileName);
      await refreshFolders(selectedStation, [selectedFolder, destinationFolder]);
      const remaining = await getFiles(selectedStation, selectedFolder);
      if (!remaining.some(file => file.name === fileName)) {
        notify("File moved successfully.");
      }
    } catch (error) {
      alert(error.message || 'Unable to move file.');
    }
  }

  // Download a file directly from the gallery.
  async function handleGalleryDownload(fileName) {
    try {
      const records = await getFiles(selectedStation, selectedFolder);
      const file = records.find(item => item.name === fileName);
      if (!file) throw new Error('File not found.');
      const url = URL.createObjectURL(file.content);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      alert(error.message || 'Unable to download file.');
    }
  }

  // Refresh both PDF folders after completing a document.
  async function handleCompletedPDF() {
    closePreview();
    setSelectedFile(null);
    notify("PDF completed successfully.");

    try {
      const pendingFiles = await getFiles(
        selectedStation,
        'PDFs to Complete'
      );

      const completedFiles = await getFiles(
        selectedStation,
        'Completed PDFs'
      );

      setUploadedFiles(previousFiles => ({
        ...previousFiles,
        [`${selectedStation} - PDFs to Complete`]:
          pendingFiles.map(file => file.name),
        [`${selectedStation} - Completed PDFs`]:
          completedFiles.map(file => file.name)
      }));
    } catch (error) {
      console.error('Error refreshing PDF folders:', error);
    }
  }

  return (
    <div className={previewFile ? 'document-workspace' : ''}>
  <Header compact={!!previewFile} />
  {!selectedStation && <DropboxConnection />}
      {notice && <div className="success-notice" role="status">✓ {notice.message}</div>}

      {!selectedStation ? (
        <StationList
          onSelectStation={setSelectedStation}
          stationNames={stationNames}
        />
      ) : (
        <div className={`station-page ${previewFile ? 'document-mode' : ''}`}>

          {/* Main navigation */}
          <div className="station-navigation">
            <button
              className="back-button"
              onClick={handleBack}
            >
              {previewFile ? '← Back to Files' : '← Back'}
            </button>

            {!previewFile && (
              <button
                className="edit-station-button"
                onClick={handleEditStation}
              >
                Edit Station
              </button>
            )}
          </div>

          {!previewFile && (
            <nav className="station-breadcrumb" aria-label="Breadcrumb" style={{ borderBottom: '1px solid #dce2e9', paddingBottom: 14, marginBottom: 20 }}>
              <button type="button" onClick={goToAllStations}>All Stations</button>
              <span aria-hidden="true">›</span>
              {selectedFolder ? (
                <>
                  <button type="button" onClick={() => { setSelectedFile(null); setSelectedFolder(null); }}>
                    {stationNames[selectedStation] || selectedStation}
                  </button>
                  <span aria-hidden="true">›</span>
                  <span aria-current="page">{selectedFolder}</span>
                </>
              ) : <span aria-current="page">{stationNames[selectedStation] || selectedStation}</span>}
            </nav>
          )}
          {/* Keep the station title only in the document preview. */}
          {previewFile && (
            <div className="station-heading">
              <h2>{stationNames[selectedStation] || selectedStation}</h2>
            </div>
          )}

          {previewFile ? (

            /* Dedicated document or photo screen */
            <div className="station-folder-content">

              <div className="document-filename" title={previewName}>
  {previewName}
</div>

              <FilePreview
                key={previewFile}
                previewFile={previewFile}
                previewType={previewType}
                station={selectedStation}
                canEdit={selectedFolder === 'PDFs to Complete'}
                originalName={previewName}
                onCompleted={handleCompletedPDF}
                hasPrevious={hasPrevious}
                hasNext={hasNext}
                onPrevious={() => {
                  if (hasPrevious) {
                    handlePreview(files[currentFileIndex - 1]);
                  }
                }}
                onNext={() => {
                  if (hasNext) {
                    handlePreview(files[currentFileIndex + 1]);
                  }
                }}
                onDownload={handleDownload}
                onClose={closePreview}
              />
            </div>

          ) : selectedFolder ? (

            /* Folder gallery and upload screen */
            <div className="station-folder-content">

              <h3>{selectedFolder}</h3>

              <FileUpload
                selectedFile={selectedFile}
                onFileSelect={setSelectedFile}
                onUpload={handleUpload}
                selectedFolder={selectedFolder}
              />

              <div className="gallery-section">
                <h3 className="gallery-heading">
                  {selectedFolder.includes('Photos') ||
                   selectedFolder === 'Site Visit'
                    ? 'Photo Gallery'
                    : 'Files'}
                </h3>

                <FileList
                  files={files}
                  onPreview={handlePreview}
                  onRename={handleRename}
                  onDelete={handleDelete}
                  onMove={handleMove}
                  onDownload={handleGalleryDownload}
                  folders={folders}
                  selectedStation={selectedStation}
                  selectedFolder={selectedFolder}
                />
              </div>
            </div>

          ) : (

            /* Station folder selection screen */
            <>
            <StationDashboard key={selectedStation} station={selectedStation}
              pending={uploadedFiles[`${selectedStation} - PDFs to Complete`] ? new Set(uploadedFiles[`${selectedStation} - PDFs to Complete`]).size : null}
              completed={uploadedFiles[`${selectedStation} - Completed PDFs`] ? new Set(uploadedFiles[`${selectedStation} - Completed PDFs`]).size : null}
            />
            <FolderList
              folders={folders}
              onSelectFolder={setSelectedFolder}
              counts={Object.fromEntries(folders.map(folder => {
                const names = uploadedFiles[`${selectedStation} - ${folder}`];
                return [folder, names ? new Set(names).size : null];
              }))}
            />
            </>

          )}
        </div>
      )}
    </div>
  );
}



export default App;
