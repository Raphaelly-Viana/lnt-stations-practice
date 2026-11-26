
import { useRef } from 'react';

function FileUpload({
  selectedFile,
  onFileSelect,
  onUpload,
  selectedFolder
}) {
  // References to hidden file inputs
  const cameraInputRef = useRef(null);
  const fileInputRef = useRef(null);

  // Identify the type of folder
  const isPhotoFolder = [
    'Before Changeover Photos',
    'New Photos',
    'Site Visit'
  ].includes(selectedFolder);

  // Handle the selected file
  function handleFileChange(event) {
    const file = event.target.files?.[0];

    if (file) {
      onFileSelect(file);
    }

    // Allow selecting the same file again
    event.target.value = '';
  }

  return (
    <div className="file-upload">

      {/* Upload section title */}
      <h3>
        {isPhotoFolder ? 'Add Photos' : 'Add Documents'} 
        
      </h3>

      <div className="upload-actions">

        {isPhotoFolder ? (
          <>
            {/* Open the device camera */}
            <button
              type="button"
              className="upload-action-button"
              onClick={() => cameraInputRef.current?.click()}
            >
              <span className="upload-button-content">
                <span aria-hidden="true">📷</span>
                Take a Photo
              </span>
            </button>

            {/* Select a photo from the device */}
            <button
              type="button"
              className="upload-action-button"
              onClick={() => fileInputRef.current?.click()}
            >
              <span className="upload-button-content">
                <span aria-hidden="true">🖼️</span>
                Add Photo
              </span>
            </button>
          </>
        ) : (
          /* Select a PDF document */
          <button
            type="button"
            className="upload-action-button"
            onClick={() => fileInputRef.current?.click()}
          >
            <span className="upload-button-content">
              <span aria-hidden="true">📄</span>
              Upload PDF
            </span>
          </button>
        )}

      </div>

      {/* Camera input for photo folders */}
      {isPhotoFolder && (
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          style={{ display: 'none' }}
        />
      )}

      {/* File input based on folder type */}
      <input
        ref={fileInputRef}
        type="file"
        accept={isPhotoFolder ? 'image/*' : '.pdf,application/pdf'}
        onChange={handleFileChange}
        style={{ display: 'none' }}
      />

      {/* Selected file information */}
      {selectedFile && (
        <div className="selected-file">
          <p>
            <strong>Selected file:</strong> {selectedFile.name}
          </p>

          <p>
            File size: {(selectedFile.size / 1024).toFixed(2)} KB
          </p>

          {/* Save the file using the existing function */}
          <button
            type="button"
            className="save-file-button"
            onClick={onUpload}
          >
            Add File
          </button>
        </div>
      )}

    </div>
  );
}

export default FileUpload;
