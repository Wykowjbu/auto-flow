import { useEffect, useState } from 'react';
import JSZip from 'jszip';
import FlowCanvas from './components/FlowCanvas.jsx';
import NodePalette from './components/NodePalette.jsx';
import { NODE_KINDS } from './constants/nodeCatalog.js';
import { useWorkflowStore } from './store/workflowStore.js';
import {
  dedupeAssets,
  downloadAssetWithName,
  fileExtensionFromMime,
  getNodeOutputAssets,
} from './utils/workflow.js';

const THEME_STORAGE_KEY = 'media-flow-theme';
const SIDEBAR_STORAGE_KEY = 'media-flow-sidebar-collapsed';

export default function App() {
  const runFlow = useWorkflowStore((state) => state.runFlow);
  const resetAllResults = useWorkflowStore((state) => state.resetAllResults);
  const clearCanvas = useWorkflowStore((state) => state.clearCanvas);
  const isRunningFlow = useWorkflowStore((state) => state.isRunningFlow);
  const nodes = useWorkflowStore((state) => state.nodes);
  const previewAsset = useWorkflowStore((state) => state.previewAsset);
  const closePreviewAsset = useWorkflowStore((state) => state.closePreviewAsset);
  const [theme, setTheme] = useState(() => localStorage.getItem(THEME_STORAGE_KEY) ?? 'dark');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true',
  );
  const [isDownloadingAll, setIsDownloadingAll] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, String(sidebarCollapsed));
  }, [sidebarCollapsed]);

  async function handleDownloadAll() {
    const assets = dedupeAssets(
      nodes
        .filter((node) => node.data.kind !== NODE_KINDS.UPLOAD)
        .flatMap((node) => getNodeOutputAssets(node)),
    );
    if (!assets.length) {
      window.alert('Chua co image/video nao de download.');
      return;
    }

    setIsDownloadingAll(true);

    try {
      const zip = new JSZip();
      let imageIndex = 0;
      let videoIndex = 0;

      for (const asset of assets) {
        const extension = fileExtensionFromMime(asset.mimeType, asset.name);
        const source = asset.url ?? asset.dataUrl;
        const response = await fetch(source);
        const buffer = await response.arrayBuffer();

        if (asset.kind === 'video') {
          videoIndex += 1;
          zip.file(`videos/video-${videoIndex}.${extension}`, buffer);
          continue;
        }

        imageIndex += 1;
        zip.file(`images/image-${imageIndex}.${extension}`, buffer);
      }

      const blob = await zip.generateAsync({ type: 'blob' });
      const zipUrl = URL.createObjectURL(blob);
      try {
        await downloadAssetWithName(
          {
            kind: 'binary',
            mimeType: 'application/zip',
            name: 'media-flow-assets.zip',
            dataUrl: zipUrl,
          },
          'media-flow-assets.zip',
        );
      } finally {
        URL.revokeObjectURL(zipUrl);
      }
    } finally {
      setIsDownloadingAll(false);
    }
  }

  function handleResetOutputs() {
    if (!window.confirm('Ban co chac muon reset output cua tat ca cac node khong?')) {
      return;
    }

    resetAllResults();
  }

  function handleClearCanvas() {
    if (!window.confirm('Ban co chac muon xoa toan bo workflow hien tai khong?')) {
      return;
    }

    clearCanvas();
  }

  return (
    <div className={`app-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      <NodePalette
        collapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed((current) => !current)}
      />

      <main className="workspace">
        <header className="workspace-toolbar">
          <div className="workspace-actions">
            <button type="button" className="ghost-button" onClick={handleClearCanvas}>
              Clear canvas
            </button>

            <button type="button" className="secondary-button" onClick={handleResetOutputs}>
              Reset outputs
            </button>

            <button
              type="button"
              className="secondary-button"
              onClick={handleDownloadAll}
              disabled={isDownloadingAll}
            >
              {isDownloadingAll ? 'Downloading...' : 'Download all'}
            </button>

            <button
              type="button"
              className="primary-button"
              onClick={() => runFlow()}
              disabled={isRunningFlow}
            >
              {isRunningFlow ? 'Running flow...' : 'Run full flow'}
            </button>
          </div>

          <div className="theme-switch" role="group" aria-label="Theme switch">
            <button
              type="button"
              className={`theme-button ${theme === 'dark' ? 'active' : ''}`}
              onClick={() => setTheme('dark')}
            >
              Dark
            </button>
            <button
              type="button"
              className={`theme-button ${theme === 'light' ? 'active' : ''}`}
              onClick={() => setTheme('light')}
            >
              Light
            </button>
          </div>
        </header>

        <section className="workspace-stage">
          <FlowCanvas theme={theme} />
        </section>
      </main>

      {previewAsset ? (
        <div className="preview-modal-backdrop" onClick={closePreviewAsset}>
          <div className="preview-modal" onClick={(event) => event.stopPropagation()}>
            <button type="button" className="preview-close" onClick={closePreviewAsset}>
              Close
            </button>
            {previewAsset.kind === 'video' ? (
              <video
                className="preview-modal-media"
                src={previewAsset.url ?? previewAsset.dataUrl}
                controls
                autoPlay
              />
            ) : (
              <img
                className="preview-modal-media"
                src={previewAsset.url ?? previewAsset.dataUrl}
                alt={previewAsset.name}
              />
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
