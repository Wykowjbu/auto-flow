import { useEffect, useState } from 'react';
import FlowCanvas from './components/FlowCanvas.jsx';
import NodePalette from './components/NodePalette.jsx';
import { NODE_KINDS } from './constants/nodeCatalog.js';
import { useWorkflowStore } from './store/workflowStore.js';
import { dedupeAssets, downloadAssetsArchive, getNodeOutputAssets } from './utils/workflow.js';

const THEME_STORAGE_KEY = 'media-flow-theme';
const SIDEBAR_STORAGE_KEY = 'media-flow-sidebar-collapsed';

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 7h16M10 11v6M14 11v6M7 7l1 12h8l1-12M9 7V5h6v2" />
    </svg>
  );
}

function ResetIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 12a8 8 0 1 0 2.34-5.66L4 9M4 4v5h5" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 4v10M8 10l4 4 4-4M5 19h14" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 6v12l10-6z" fill="currentColor" stroke="none" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 4v2M12 18v2M4 12h2M18 12h2M6.34 6.34l1.41 1.41M16.24 16.24l1.42 1.42M6.34 17.66l1.41-1.42M16.24 7.76l1.42-1.42M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79Z" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 7l10 10M17 7 7 17" />
    </svg>
  );
}

function ToolbarButton({
  title,
  onClick,
  disabled = false,
  active = false,
  danger = false,
  primary = false,
  children,
}) {
  return (
    <button
      type="button"
      className={[
        'toolbar-icon-button',
        active ? 'active' : '',
        danger ? 'danger' : '',
        primary ? 'primary' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
    >
      {children}
    </button>
  );
}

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
      await downloadAssetsArchive(assets, 'media-flow-assets.zip');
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
            <ToolbarButton title="Xoa toan bo canvas" onClick={handleClearCanvas} danger>
              <TrashIcon />
            </ToolbarButton>

            <ToolbarButton title="Reset output tat ca node" onClick={handleResetOutputs}>
              <ResetIcon />
            </ToolbarButton>

            <ToolbarButton
              title={isDownloadingAll ? 'Dang tao file zip' : 'Download all'}
              onClick={handleDownloadAll}
              disabled={isDownloadingAll}
            >
              {isDownloadingAll ? <div className="spinner spinner-small" aria-hidden="true" /> : <DownloadIcon />}
            </ToolbarButton>

            <ToolbarButton
              title={isRunningFlow ? 'Flow dang chay' : 'Run full flow'}
              onClick={() => runFlow()}
              disabled={isRunningFlow}
              primary
            >
              {isRunningFlow ? <div className="spinner spinner-small" aria-hidden="true" /> : <PlayIcon />}
            </ToolbarButton>
          </div>

          <div className="theme-switch" role="group" aria-label="Theme switch">
            <ToolbarButton
              title="Dark mode"
              onClick={() => setTheme('dark')}
              active={theme === 'dark'}
            >
              <MoonIcon />
            </ToolbarButton>
            <ToolbarButton
              title="Light mode"
              onClick={() => setTheme('light')}
              active={theme === 'light'}
            >
              <SunIcon />
            </ToolbarButton>
          </div>
        </header>

        <section className="workspace-stage">
          <FlowCanvas theme={theme} />
        </section>
      </main>

      {previewAsset ? (
        <div className="preview-modal-backdrop" onClick={closePreviewAsset}>
          <div className="preview-modal" onClick={(event) => event.stopPropagation()}>
            <button
              type="button"
              className="preview-close icon-button"
              onClick={closePreviewAsset}
              aria-label="Dong preview"
              title="Dong preview"
            >
              <CloseIcon />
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
