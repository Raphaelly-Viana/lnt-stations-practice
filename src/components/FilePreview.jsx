
import { useState } from 'react';
import PDFEditor from './PDFEditor';

function FilePreview({
  previewFile,
  previewType,
  station,
  originalName,
  canEdit,
  onCompleted,
  onClose,
  onPrevious,
  onNext,
  onDownload,
  hasPrevious,
  hasNext
}) {
  // Controls the PDF editing mode.
  const [showPDFEditor, setShowPDFEditor] = useState(false);

  if (!previewFile) return null;

  const isPDF = previewType === 'application/pdf';
  const isImage = previewType?.startsWith('image/');

  return (
    <div className="file-preview">

      {showPDFEditor && isPDF ? (

        // Display the PDF editor.
        <PDFEditor
          pdfUrl={previewFile}
          station={station}
          originalName={originalName}
          onCompleted={onCompleted}
          onClose={() => setShowPDFEditor(false)}
        />

      ) : (
        <>
          {/* Keep document actions above the viewer. */}
          <div className="preview-actions">

            <button
              onClick={onPrevious}
              disabled={!hasPrevious}
            >
              ← Previous
            </button>

            <button
              onClick={onNext}
              disabled={!hasNext}
            >
              Next →
            </button>

            {isPDF && canEdit && (
              <button
                className="fill-pdf-button"
                onClick={() => setShowPDFEditor(true)}
              >
                Fill PDF
              </button>
            )}

            <button onClick={onDownload}>
              Download
            </button>

            <button onClick={onClose}>
              Close
            </button>

          </div>

          {/* Display the document using the available screen space. */}
          {isPDF ? (
            <iframe
              src={previewFile}
              title="PDF Preview"
              className="document-frame"
            />
          ) : isImage ? (
            <div className="document-image-container">
              <img
                src={previewFile}
                alt="Selected station photo"
                className="document-image"
              />
            </div>
          ) : (
            <p>Preview is not available for this file type.</p>
          )}
        </>
      )}
    </div>
  );
}

export default FilePreview;
