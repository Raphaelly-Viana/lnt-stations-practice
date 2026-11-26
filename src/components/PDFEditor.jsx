import { useEffect, useRef, useState } from 'react';
import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { completePDF, savePDFDraft, getPDFDraft } from '../storage';
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;
function PDFEditor({
  pdfUrl,
  onClose,
  station,
  originalName,
  onCompleted
}) {
  // Editor references.
  const canvasRef = useRef(null);
  const viewportRef = useRef(null);
  const drawingRef = useRef(null);
  const workspaceRef = useRef(null);
  // Zoom and automatic page fitting.
  const [zoom, setZoom] = useState(1);
  const [fitPage, setFitPage] = useState(true);
  const [availableSize, setAvailableSize] = useState({
    width: 0,
    height: 0
  });
  // PDF document states.
  const [documentData, setDocumentData] = useState(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  // Editing tools and annotations.
  const [tool, setTool] = useState('text');
  const [text, setText] = useState('');
  const [placements, setPlacements] = useState([]);
  const [draft, setDraft] = useState([]);
  // Text formatting options.
  const [fontSize, setFontSize] = useState(14);
  const [isBold, setIsBold] = useState(false);
  const [textColor, setTextColor] = useState('#191919');
  const fontSizes = [
    8, 10, 12, 14, 16, 18, 20, 24, 28, 32
  ];
  // Page dimensions and editor status.
  const [pageSize, setPageSize] = useState({
    width: 1,
    height: 1
  });
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedSnapshot, setSavedSnapshot] = useState('[]');
  const [status, setStatus] = useState('');
  // Load the selected PDF document.
  useEffect(() => {
    let cancelled = false;
    let loadingTask;
    async function loadPDF() {
      try {
        const response = await fetch(pdfUrl);
        if (!response.ok) {
          throw new Error('Unable to load PDF.');
        }
        const bytes = await response.arrayBuffer();
        if (cancelled) return;
        loadingTask = pdfjsLib.getDocument({
          data: bytes.slice(0)
        });
        const document = await loadingTask.promise;
        const restored = await getPDFDraft(station, originalName);
        if (!cancelled) {
          setDocumentData({ document, bytes });
          setPageCount(document.numPages);
          setPageNumber(1);
          setPlacements(restored);
          setSavedSnapshot(JSON.stringify(restored));
          setError('');
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Unable to open PDF.');
        }
      }
    }
    window.scrollTo(0, 0);
    loadPDF();
    return () => {
      cancelled = true;
      loadingTask?.destroy();
    };
  }, [pdfUrl, station, originalName]);
  // Render the selected PDF page.
  useEffect(() => {
    if (!documentData || !canvasRef.current) return;
    let cancelled = false;
    let renderTask;
    setReady(false);
    viewportRef.current = null;
    async function renderPage() {
      try {
        const page = await documentData.document.getPage(
          pageNumber
        );
        if (cancelled) return;
        const canvas = canvasRef.current;
        const context = canvas.getContext('2d');
        const viewport = page.getViewport({
          scale: 1.5
        });
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        setPageSize({
          width: viewport.width,
          height: viewport.height
        });
        renderTask = page.render({
          canvasContext: context,
          viewport
        });
        await renderTask.promise;
        if (!cancelled) {
          viewportRef.current = viewport;
          setReady(true);
        }
      } catch (err) {
        if (
          !cancelled &&
          err.name !== 'RenderingCancelledException'
        ) {
          setError('Unable to display this PDF page.');
        }
      }
    }
    renderPage();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [documentData, pageNumber]);
  // Measure the available document workspace.
  useEffect(() => {
    const workspace = workspaceRef.current;
    if (!workspace) return;
    function measureWorkspace() {
      setAvailableSize({
        width: Math.max(1, workspace.clientWidth - 24),
        height: Math.max(1, workspace.clientHeight - 24)
      });
    }
    measureWorkspace();
    const observer = new ResizeObserver(
      measureWorkspace
    );
    observer.observe(workspace);
    return () => observer.disconnect();
  }, []);
  // Calculate the automatic page fitting scale.
  const fitScale =
    availableSize.width && availableSize.height
      ? Math.min(
          availableSize.width / pageSize.width,
          availableSize.height / pageSize.height
        )
      : 1;
  const displayScale = fitPage ? fitScale : zoom;
  // Increase or decrease the document zoom.
  function changeZoom(amount) {
    if (drawingRef.current || saving) return;
    setZoom(
      Math.max(0.1, Math.min(4, displayScale + amount))
    );
    setFitPage(false);
  }
  // Restore automatic page fitting.
  function resetZoom() {
    if (drawingRef.current || saving) return;
    setFitPage(true);
    workspaceRef.current?.scrollTo(0, 0);
  }
  // Convert pointer coordinates into normalized coordinates.
  function getPosition(event) {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: Math.max(
        0,
        Math.min(1, (event.clientX - rect.left) / rect.width)
      ),
      y: Math.max(
        0,
        Math.min(1, (event.clientY - rect.top) / rect.height)
      )
    };
  }
  // Select an editing tool.
  function selectTool(nextTool) {
    setTool(nextTool);
    setError('');
  }
  // Navigate between PDF pages.
  function changePage(direction) {
    if (drawingRef.current || saving) return;
    setReady(false);
    viewportRef.current = null;
    setPageNumber(current => current + direction);
    workspaceRef.current?.scrollTo(0, 0);
  }
  // Add text, checkmarks or start drawing a signature.
  function handlePointerDown(event) {
    if (!ready || saving || event.button !== 0) return;
    const position = getPosition(event);
    if (tool === 'signature') {
      event.preventDefault();
      event.currentTarget.setPointerCapture(
        event.pointerId
      );
      drawingRef.current = {
        pointerId: event.pointerId,
        points: [position]
      };
      setDraft([position]);
      setError('');
      return;
    }
    if (tool === 'text' && !text.trim()) {
      setError('Enter your text before clicking the PDF.');
      return;
    }
    // Store formatting separately for each annotation.
    setPlacements(current => [
      ...current,
      {
        type: tool,
        page: pageNumber,
        ...position,
        text: tool === 'text' ? text.trim() : '',
        fontSize,
        bold: isBold,
        color: textColor
      }
    ]);
    if (tool === 'text') {
      setText('');
    }
    setError('');
  }
  // Update the signature while drawing.
  function handlePointerMove(event) {
    const drawing = drawingRef.current;
    if (
      !drawing ||
      drawing.pointerId !== event.pointerId
    ) return;
    const position = getPosition(event);
    drawing.points.push(position);
    setDraft([...drawing.points]);
  }
  // Complete the signature.
  function handlePointerUp(event) {
    const drawing = drawingRef.current;
    if (
      !drawing ||
      drawing.pointerId !== event.pointerId
    ) return;
    if (drawing.points.length > 1) {
      setPlacements(current => [
        ...current,
        {
          type: 'signature',
          page: pageNumber,
          points: [...drawing.points]
        }
      ]);
    }
    drawingRef.current = null;
    setDraft([]);
  }
  // Cancel an unfinished signature.
  function cancelDrawing() {
    drawingRef.current = null;
    setDraft([]);
  }
  // Remove the most recent annotation.
  function handleUndo() {
    setPlacements(current => current.slice(0, -1));
    setError('');
  }
  // Convert a hexadecimal color into a PDF color.
  function hexToRGB(hex) {
    const value = hex.replace('#', '');
    return rgb(
      parseInt(value.substring(0, 2), 16) / 255,
      parseInt(value.substring(2, 4), 16) / 255,
      parseInt(value.substring(4, 6), 16) / 255
    );
  }
  // Save annotations without completing the PDF.
  async function handleSaveDraft() {
    if (saving || !ready || drawingRef.current) return;
    setSaving(true);
    setError('');
    setStatus('');
    try {
      await savePDFDraft(station, originalName, placements);
      setSavedSnapshot(JSON.stringify(placements));
      setStatus('Draft saved successfully.');
    } catch (err) {
      setError(err.message || 'Unable to save draft.');
    } finally {
      setSaving(false);
    }
  }
  // Save annotations and move the completed PDF.
  async function handleSave() {
    if (saving || drawingRef.current) return;
    if (!documentData || placements.length === 0) {
      setError('Add at least one annotation before saving.');
      return;
    }
    if (!station || !originalName) {
      setError('Station or original file information is missing.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const pdf = await PDFDocument.load(
        documentData.bytes
      );
      const regularFont = await pdf.embedFont(
        StandardFonts.Helvetica
      );
      const boldFont = await pdf.embedFont(
        StandardFonts.HelveticaBold
      );
      const ink = rgb(0.1, 0.1, 0.1);
      const viewports = new Map();
      for (const placement of placements) {
        const page = pdf.getPage(placement.page - 1);
        if (!viewports.has(placement.page)) {
          const sourcePage =
            await documentData.document.getPage(
              placement.page
            );
          viewports.set(
            placement.page,
            sourcePage.getViewport({ scale: 1 })
          );
        }
        const viewport = viewports.get(placement.page);
        // Convert normalized coordinates into PDF coordinates.
        function toPDF(x, y) {
          const [pdfX, pdfY] = viewport.convertToPdfPoint(
            x * viewport.width,
            y * viewport.height
          );
          return {
            x: pdfX,
            y: pdfY
          };
        }
        // Save text with its selected formatting.
        if (placement.type === 'text') {
          const position = toPDF(
            placement.x,
            placement.y
          );
          page.drawText(placement.text, {
            ...position,
            size: placement.fontSize || 14,
            font: placement.bold
              ? boldFont
              : regularFont,
            color: hexToRGB(
              placement.color || '#191919'
            ),
            rotate: degrees(viewport.rotation)
          });
        }
        // Save vector checkmarks.
        if (placement.type === 'checkbox') {
          const x = placement.x;
          const y = placement.y;
          const a = toPDF(
            x - 5 / viewport.width,
            y
          );
          const b = toPDF(
            x - 1 / viewport.width,
            y + 4 / viewport.height
          );
          const c = toPDF(
            x + 7 / viewport.width,
            y - 6 / viewport.height
          );
          page.drawLine({
            start: a,
            end: b,
            thickness: 1.6,
            color: ink
          });
          page.drawLine({
            start: b,
            end: c,
            thickness: 1.6,
            color: ink
          });
        }
        // Save handwritten signatures.
        if (placement.type === 'signature') {
          for (
            let i = 1;
            i < placement.points.length;
            i++
          ) {
            const previous = placement.points[i - 1];
            const current = placement.points[i];
            page.drawLine({
              start: toPDF(previous.x, previous.y),
              end: toPDF(current.x, current.y),
              thickness: 1.3,
              color: ink
            });
          }
        }
      }
      const savedBytes = await pdf.save();
      const completedName = originalName.replace(
        /\.pdf$/i,
        '-completed.pdf'
      );
      const completedFile = new File(
        [savedBytes],
        completedName,
        { type: 'application/pdf' }
      );
      await completePDF(
        station,
        originalName,
        completedFile
      );
    } catch (err) {
      setError(err.message || 'Unable to complete PDF.');
      setSaving(false);
      return;
    }
    setSaving(false);
    await onCompleted?.();
  }
  // Convert signature points into an SVG polyline.
  function signaturePoints(points) {
    return points.map(point =>
      `${point.x * pageSize.width},${point.y * pageSize.height}`
    ).join(' ');
  }
  return (
    <div className="pdf-editor compact-pdf-editor">
      {/* Compact editing toolbar */}
      <div className="pdf-toolbar">
        <div className="pdf-toolbar-row">
          <button
            className={`pdf-tool ${tool === 'text' ? 'active' : ''}`}
            onClick={() => selectTool('text')}
            title="Add text"
            disabled={saving}
          >
            T Text
          </button>
          <button
            className={`pdf-tool ${tool === 'checkbox' ? 'active' : ''}`}
            onClick={() => selectTool('checkbox')}
            title="Add checkmark"
            disabled={saving}
          >
            ✓ Checkbox
          </button>
          <button
            className={`pdf-tool ${tool === 'signature' ? 'active' : ''}`}
            onClick={() => selectTool('signature')}
            title="Draw signature"
            disabled={saving}
          >
            ✎ Signature
          </button>
          <button
            className="pdf-tool"
            onClick={handleUndo}
            disabled={saving || placements.length === 0}
          >
            ↶ Undo
          </button>
          <div className="pdf-toolbar-spacer" />
          <button className="pdf-tool" onClick={handleSaveDraft}
            disabled={saving || !ready}>Save Draft</button>
          <button
            className="pdf-save-button"
            onClick={handleSave}
            disabled={
              saving ||
              !ready ||
              placements.length === 0
            }
          >
            {saving ? 'Saving...' : 'Save & Complete'}
          </button>
          <button
            className="pdf-tool"
            onClick={() => {
              if (
                JSON.stringify(placements) === savedSnapshot ||
                window.confirm('Discard unsaved changes?')
              ) {
                onClose();
              }
            }}
            disabled={saving}
          >
            Close
          </button>
        </div>
        {/* Text formatting and document controls */}
        <div className="pdf-toolbar-row">
          {tool === 'text' ? (
            <>
              <input
                className="pdf-text-input"
                type="text"
                value={text}
                onChange={event => setText(event.target.value)}
                placeholder="Type text, then click on the PDF..."
                disabled={saving}
              />
              {/* Font size selector */}
              <select
                className="pdf-font-size"
                value={fontSize}
                onChange={event =>
                  setFontSize(Number(event.target.value))
                }
                title="Font size"
                aria-label="Font size"
                disabled={saving}
              >
                {fontSizes.map(size => (
                  <option key={size} value={size}>
                    {size} pt
                  </option>
                ))}
              </select>
              {/* Bold text button */}
              <button
                className={`pdf-tool pdf-bold-button ${isBold ? 'active' : ''}`}
                onClick={() => setIsBold(current => !current)}
                title="Bold text"
                aria-label="Bold text"
                aria-pressed={isBold}
                disabled={saving}
              >
                B
              </button>
              {/* Text color selector */}
              <div className="pdf-color-controls">
                {[
                  { name: 'Black', value: '#191919' },
                  { name: 'Blue', value: '#1565c0' },
                  { name: 'Red', value: '#d32f2f' }
                ].map(color => (
                  <button
                    key={color.value}
                    className={`pdf-color-button ${textColor === color.value ? 'selected' : ''}`}
                    style={{
                      backgroundColor: color.value
                    }}
                    onClick={() => setTextColor(color.value)}
                    title={color.name}
                    aria-label={`${color.name} text`}
                    aria-pressed={textColor === color.value}
                    disabled={saving}
                  />
                ))}
              </div>
            </>
          ) : (
            <span className="pdf-tool-hint">
              {tool === 'checkbox'
                ? 'Click to add a checkmark.'
                : 'Draw your signature on the PDF.'}
            </span>
          )}
          {/* Page navigation */}
          <div className="pdf-page-controls">
            <button
              className="pdf-tool"
              disabled={
                !ready || saving || pageNumber <= 1
              }
              onClick={() => changePage(-1)}
              title="Previous page"
              aria-label="Previous page"
            >
              ‹
            </button>
            <span>{pageNumber} / {pageCount}</span>
            <button
              className="pdf-tool"
              disabled={
                !ready || saving || pageNumber >= pageCount
              }
              onClick={() => changePage(1)}
              title="Next page"
              aria-label="Next page"
            >
              ›
            </button>
          </div>
          {/* Zoom controls */}
          <div className="pdf-zoom-controls">
            <button
              className="pdf-tool"
              onClick={() => changeZoom(-0.1)}
              title="Zoom out"
              aria-label="Zoom out"
              disabled={!ready || saving}
            >
              −
            </button>
            <span>
              {ready
                ? `${Math.round(displayScale * 150)}%`
                : '—'}
            </span>
            <button
              className="pdf-tool"
              onClick={() => changeZoom(0.1)}
              title="Zoom in"
              aria-label="Zoom in"
              disabled={!ready || saving}
            >
              +
            </button>
            <button
              className={`pdf-tool ${fitPage ? 'active' : ''}`}
              onClick={resetZoom}
              disabled={!ready || saving}
            >
              Fit Page
            </button>
          </div>
        </div>
        {status && !error && <p role="status" style={{ margin: 0, fontSize: 12 }}>{status}</p>}
        {error && (
          <p className="pdf-error" role="alert">
            {error}
          </p>
        )}
      </div>
      {/* Scrollable document workspace */}
      <div
        ref={workspaceRef}
        className="pdf-workspace"
      >
        {!ready && !error && (
          <p className="pdf-loading">
            Loading PDF page...
          </p>
        )}
        <div className="pdf-page-container">
          <div
            className="pdf-page-surface"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={cancelDrawing}
            onLostPointerCapture={cancelDrawing}
            style={{
              width: ready
                ? pageSize.width * displayScale
                : 1,
              height: ready
                ? pageSize.height * displayScale
                : 1,
              touchAction: tool === 'signature'
                ? 'none'
                : 'auto',
              visibility: ready
                ? 'visible'
                : 'hidden'
            }}
          >
            <canvas
              ref={canvasRef}
              style={{
                display: 'block',
                width: '100%',
                height: '100%'
              }}
            />
            {/* Display annotations over the PDF */}
            <svg
              viewBox={`0 0 ${pageSize.width} ${pageSize.height}`}
              className="pdf-annotation-layer"
            >
              {placements
                .filter(item => item.page === pageNumber)
                .map((item, index) => {
                  const x = item.x * pageSize.width;
                  const y = item.y * pageSize.height;
                  if (item.type === 'text') {
                    return (
                      <text
                        key={index}
                        x={x}
                        y={y}
                        fontSize={(item.fontSize || 14) * 1.5}
                        fontWeight={item.bold ? 'bold' : 'normal'}
                        fontFamily="Helvetica, Arial, sans-serif"
                        fill={item.color || '#191919'}
                      >
                        {item.text}
                      </text>
                    );
                  }
                  if (item.type === 'checkbox') {
                    return (
                      <polyline
                        key={index}
                        points={`${x - 7.5},${y} ${x - 1.5},${y + 6} ${x + 10.5},${y - 9}`}
                        fill="none"
                        stroke="#191919"
                        strokeWidth={2.4}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    );
                  }
                  if (item.type === 'signature') {
                    return (
                      <polyline
                        key={index}
                        points={signaturePoints(item.points)}
                        fill="none"
                        stroke="#191919"
                        strokeWidth={1.95}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    );
                  }
                  return null;
                })}
              {/* Display the signature while drawing */}
              {draft.length > 0 && (
                <polyline
                  points={signaturePoints(draft)}
                  fill="none"
                  stroke="#191919"
                  strokeWidth={1.95}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
export default PDFEditor;
