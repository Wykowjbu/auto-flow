import { memo, useMemo } from 'react';
import { Handle, Position, useNodeId } from '@xyflow/react';
import {
  GEMINI_IMAGE_MODELS,
  IMAGE_ASPECT_RATIOS,
  IMAGE_SIZES,
  IMAGEN_MODELS,
  NODE_KINDS,
  NODE_LIBRARY_BY_KIND,
  PERSON_GENERATION_OPTIONS,
  VIDEO_MODELS,
  VIDEO_ASPECT_RATIOS,
  VIDEO_RESOLUTIONS,
} from '../constants/nodeCatalog.js';
import { useWorkflowStore } from '../store/workflowStore.js';
import {
  downloadAssetWithName,
  downloadAssetsArchive,
  fileExtensionFromMime,
  fileToDataUrl,
  formatTimestamp,
  getDurationOptions,
  humanFileSize,
  inferAssetKind,
} from '../utils/workflow.js';

function HandleGroup({ handles, position, accent }) {
  if (!handles.length) {
    return null;
  }

  return handles.map((handle, index) => {
    const total = handles.length + 1;
    return (
      <Handle
        key={handle.id}
        id={handle.id}
        type={position === Position.Right ? 'source' : 'target'}
        position={position}
        title={handle.label}
        style={{
          background: accent,
          width: 12,
          height: 12,
          top: `${((index + 1) / total) * 100}%`,
        }}
      />
    );
  });
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 6v12l10-6z" fill="currentColor" stroke="none" />
    </svg>
  );
}

function ChevronIcon({ open }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={open ? 'm6 14 6-6 6 6' : 'm6 10 6 6 6-6'} />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 7h16M10 11v6M14 11v6M7 7l1 12h8l1-12M9 7V5h6v2" />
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

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 7l10 10M17 7 7 17" />
    </svg>
  );
}

function HistoryResetIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 12a8 8 0 1 0 2.34-5.66L4 9M4 4v5h5" />
    </svg>
  );
}

function IconButton({ title, onClick, disabled = false, danger = false, active = false, children }) {
  return (
    <button
      type="button"
      className={`icon-button nodrag ${danger ? 'danger' : ''} ${active ? 'active' : ''}`.trim()}
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
    >
      {children}
    </button>
  );
}

function PreviewGallery({ items, onOpenPreview }) {
  if (!items?.length) {
    return <p className="overview-empty">Output preview sẽ hiện ở đây sau khi node chạy xong.</p>;
  }

  return (
    <div className="preview-grid nowheel">
      {items.map((item, index) => (
        <article key={item.assetId ?? item.id ?? `${item.name}-${index}`} className="preview-card">
          <button
            type="button"
            className="preview-media-button"
            onClick={() => onOpenPreview(item)}
            title="Mo preview lon"
            aria-label="Mo preview lon"
          >
            {item.kind === 'image' ? (
              <img src={item.url ?? item.dataUrl} alt={item.name} />
            ) : (
              <video src={item.url ?? item.dataUrl} muted preload="metadata" />
            )}
          </button>
          <div className="preview-meta">
            <strong>{item.name}</strong>
            <span>{item.mimeType}</span>
          </div>
        </article>
      ))}
    </div>
  );
}

function StatusIndicator({ status }) {
  if (status === 'running') {
    return (
      <div className="node-status-icon running" aria-label="Running" title="Running">
        <div className="spinner spinner-small" aria-hidden="true" />
      </div>
    );
  }

  if (status === 'success') {
    return (
      <div className="node-status-icon success" aria-label="Success" title="Success">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20 6 9 17l-5-5" />
        </svg>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="node-status-icon error" aria-label="Error" title="Error">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 7l10 10M17 7 7 17" />
        </svg>
      </div>
    );
  }

  return <div className="node-status-icon idle" aria-label="Idle" title="Idle" />;
}

function renderModelOptions(kind) {
  switch (kind) {
    case NODE_KINDS.IMAGEN_GENERATION:
      return IMAGEN_MODELS;
    case NODE_KINDS.TEXT_TO_VIDEO:
    case NODE_KINDS.IMAGE_TO_VIDEO:
      return VIDEO_MODELS;
    case NODE_KINDS.UPLOAD:
    case NODE_KINDS.MERGE_VIDEOS:
      return [];
    default:
      return GEMINI_IMAGE_MODELS;
  }
}

const WorkflowNode = memo(function WorkflowNode({ data, selected }) {
  const nodeId = useNodeId();
  const patchNodeData = useWorkflowStore((state) => state.patchNodeData);
  const patchNodeSettings = useWorkflowStore((state) => state.patchNodeSettings);
  const setNodeUpload = useWorkflowStore((state) => state.setNodeUpload);
  const runNode = useWorkflowStore((state) => state.runNode);
  const clearNodeOutput = useWorkflowStore((state) => state.clearNodeOutput);
  const clearMultiTurnHistory = useWorkflowStore((state) => state.clearMultiTurnHistory);
  const toggleNodeDetails = useWorkflowStore((state) => state.toggleNodeDetails);
  const openPreviewAsset = useWorkflowStore((state) => state.openPreviewAsset);
  const deleteNode = useWorkflowStore((state) => state.deleteNode);

  const definition = NODE_LIBRARY_BY_KIND[data.kind];
  const durationOptions = useMemo(() => getDurationOptions(data.model), [data.model]);
  const modelOptions = useMemo(() => renderModelOptions(data.kind), [data.kind]);
  const isNoteNode = data.kind === NODE_KINDS.NOTE;
  const isUploadNode = data.kind === NODE_KINDS.UPLOAD;
  const isMergeVideosNode = data.kind === NODE_KINDS.MERGE_VIDEOS;
  const showsAiFields = !isUploadNode && !isMergeVideosNode;
  const outputItems = data.outputs?.items ?? [];

  async function handleUploadChange(event) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    const dataUrl = await fileToDataUrl(file);
    const asset = {
      id: `local-${crypto.randomUUID()}`,
      kind: inferAssetKind(file.type, file.name),
      mimeType: file.type,
      name: file.name,
      size: file.size,
      dataUrl,
    };

    setNodeUpload(nodeId, asset);
  }

  async function handleDownloadOutput() {
    if (!outputItems.length) {
      return;
    }

    if (outputItems.length === 1) {
      const asset = outputItems[0];
      const extension = fileExtensionFromMime(asset.mimeType, asset.name);
      const fallbackName = `${asset.kind === 'video' ? 'video' : 'image'}.${extension}`;
      await downloadAssetWithName(asset, asset.name || fallbackName);
      return;
    }

    await downloadAssetsArchive(outputItems, `${data.kind}-${nodeId}.zip`);
  }

  if (isNoteNode) {
    return (
      <div className={`workflow-node-shell note-node-shell ${selected ? 'selected' : ''}`}>
        <HandleGroup handles={definition.handles.targets} position={Position.Left} accent={data.accent} />
        <HandleGroup handles={definition.handles.sources} position={Position.Right} accent={data.accent} />

        <header className="workflow-node-header">
          <div className="node-title-group">
            <span className="node-title-accent" style={{ background: data.accent }} />
            <h3>{data.shortTitle}</h3>
          </div>
          <div className="node-header-actions">
            <IconButton title="Xoa note" danger onClick={() => deleteNode(nodeId)}>
              <TrashIcon />
            </IconButton>
          </div>
        </header>

        <section className="note-node-body">
          <textarea
            className="note-textarea nodrag nowheel"
            rows={8}
            value={data.noteText}
            onChange={(event) => patchNodeData(nodeId, { noteText: event.target.value })}
            placeholder="Ghi chu nhanh cho workflow..."
          />
        </section>
      </div>
    );
  }

  return (
    <div className={`workflow-node-shell node-state-${data.status} ${selected ? 'selected' : ''}`}>
      <HandleGroup handles={definition.handles.targets} position={Position.Left} accent={data.accent} />
      <HandleGroup handles={definition.handles.sources} position={Position.Right} accent={data.accent} />

      <header className="workflow-node-header">
        <div className="node-title-group">
          <span className="node-title-accent" style={{ background: data.accent }} />
          <h3>{data.shortTitle}</h3>
        </div>
        <div className="node-header-actions">
          <IconButton
            title={data.status === 'running' ? 'Node dang chay' : 'Run node'}
            onClick={() => runNode(nodeId)}
            disabled={data.status === 'running'}
          >
            <PlayIcon />
          </IconButton>
          <IconButton
            title={data.detailsOpen ? 'An settings' : 'Mo settings'}
            onClick={() => toggleNodeDetails(nodeId)}
            active={data.detailsOpen}
          >
            <ChevronIcon open={data.detailsOpen} />
          </IconButton>
          <IconButton title="Xoa node" danger onClick={() => deleteNode(nodeId)}>
            <TrashIcon />
          </IconButton>
          <StatusIndicator status={data.status} />
        </div>
      </header>

      {data.error ? (
        <section className="node-section node-section-tight">
          <div className="node-feedback error">{data.error}</div>
        </section>
      ) : null}

      {!data.error && data.outputs?.text ? (
        <section className="node-section node-section-tight">
          <div className="node-feedback">{data.outputs.text}</div>
        </section>
      ) : null}

      <section className="node-section preview-section">
        <div className="section-heading">
          <div className="preview-heading-copy">
            <h4>Preview</h4>
            <span>{outputItems.length} asset(s)</span>
            {data.outputs?.updatedAt ? <small>{formatTimestamp(data.outputs.updatedAt)}</small> : null}
          </div>
          {outputItems.length ? (
            <div className="preview-actions">
              <IconButton title="Download output" onClick={handleDownloadOutput}>
                <DownloadIcon />
              </IconButton>
              <IconButton title="Clear output" danger onClick={() => clearNodeOutput(nodeId)}>
                <CloseIcon />
              </IconButton>
            </div>
          ) : null}
        </div>
        <PreviewGallery items={outputItems} onOpenPreview={openPreviewAsset} />
      </section>

      {data.detailsOpen ? (
        <section className="node-section">
          {showsAiFields ? (
            <>
              <label className="field">
                <span>API key</span>
                <input
                  className="nodrag"
                  type="password"
                  placeholder="AIza..."
                  value={data.apiKey}
                  onChange={(event) => patchNodeData(nodeId, { apiKey: event.target.value })}
                />
              </label>

              <label className="field">
                <span>Model AI</span>
                <select
                  className="nodrag"
                  value={data.model}
                  onChange={(event) => patchNodeData(nodeId, { model: event.target.value })}
                >
                  {modelOptions.map((model) => (
                    <option key={model} value={model}>
                      {model}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Prompt</span>
                <textarea
                  className="nodrag nowheel"
                  rows={4}
                  value={data.prompt}
                  onChange={(event) => patchNodeData(nodeId, { prompt: event.target.value })}
                />
              </label>
            </>
          ) : null}

          {isUploadNode ? (
            <label className="field upload-field">
              <span>Upload image/video</span>
              <input
                className="nodrag"
                type="file"
                accept="image/*,video/*"
                onChange={handleUploadChange}
              />
              {data.uploadedAsset ? (
                <div className="upload-meta">
                  <strong>{data.uploadedAsset.name}</strong>
                  <span>
                    {data.uploadedAsset.mimeType} • {humanFileSize(data.uploadedAsset.size)}
                  </span>
                </div>
              ) : null}
            </label>
          ) : null}

          {isMergeVideosNode ? (
            <div className="details-stack">
              <label className="field">
                <span>Merge API URL</span>
                <input
                  className="nodrag"
                  type="url"
                  placeholder="http://localhost:3000"
                  value={data.settings.mergeApiBaseUrl ?? ''}
                  onChange={(event) =>
                    patchNodeSettings(nodeId, { mergeApiBaseUrl: event.target.value })
                  }
                />
              </label>
              <p className="overview-empty">
                Noi toi da 5 video vao cac cong Video 1 - Video 5. Node se goi API merge theo
                dung thu tu handle.
              </p>
            </div>
          ) : null}

          {[
            NODE_KINDS.IMAGE_GENERATION,
            NODE_KINDS.IMAGE_EDITING,
            NODE_KINDS.MULTI_TURN_IMAGE_EDITING,
          ].includes(data.kind) ? (
            <div className="field-grid two-columns">
              <label className="field">
                <span>Aspect ratio</span>
                <select
                  className="nodrag"
                  value={data.settings.aspectRatio}
                  onChange={(event) => patchNodeSettings(nodeId, { aspectRatio: event.target.value })}
                >
                  {IMAGE_ASPECT_RATIOS.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Image size</span>
                <select
                  className="nodrag"
                  value={data.settings.imageSize}
                  onChange={(event) => patchNodeSettings(nodeId, { imageSize: event.target.value })}
                >
                  {IMAGE_SIZES.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}

          {data.kind === NODE_KINDS.IMAGEN_GENERATION ? (
            <div className="field-grid two-columns">
              <label className="field">
                <span>Aspect ratio</span>
                <select
                  className="nodrag"
                  value={data.settings.aspectRatio}
                  onChange={(event) => patchNodeSettings(nodeId, { aspectRatio: event.target.value })}
                >
                  {IMAGE_ASPECT_RATIOS.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Image size</span>
                <select
                  className="nodrag"
                  value={data.settings.imageSize}
                  onChange={(event) => patchNodeSettings(nodeId, { imageSize: event.target.value })}
                >
                  {IMAGE_SIZES.filter((value) => value !== 'auto').map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Number of images</span>
                <input
                  className="nodrag"
                  type="number"
                  min="1"
                  max="4"
                  value={data.settings.numberOfImages}
                  onChange={(event) =>
                    patchNodeSettings(nodeId, { numberOfImages: Number(event.target.value || 1) })
                  }
                />
              </label>

              <label className="field">
                <span>Person generation</span>
                <select
                  className="nodrag"
                  value={data.settings.personGeneration}
                  onChange={(event) =>
                    patchNodeSettings(nodeId, { personGeneration: event.target.value })
                  }
                >
                  {PERSON_GENERATION_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}

          {[NODE_KINDS.TEXT_TO_VIDEO, NODE_KINDS.IMAGE_TO_VIDEO].includes(data.kind) ? (
            <div className="field-grid two-columns">
              <label className="field">
                <span>Aspect ratio</span>
                <select
                  className="nodrag"
                  value={data.settings.aspectRatio}
                  onChange={(event) => patchNodeSettings(nodeId, { aspectRatio: event.target.value })}
                >
                  {VIDEO_ASPECT_RATIOS.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Resolution</span>
                <select
                  className="nodrag"
                  value={data.settings.resolution}
                  onChange={(event) => patchNodeSettings(nodeId, { resolution: event.target.value })}
                >
                  {VIDEO_RESOLUTIONS.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Duration</span>
                <select
                  className="nodrag"
                  value={data.settings.durationSeconds}
                  onChange={(event) =>
                    patchNodeSettings(nodeId, { durationSeconds: Number(event.target.value) })
                  }
                >
                  {durationOptions.map((value) => (
                    <option key={value} value={value}>
                      {value}s
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Person generation</span>
                <select
                  className="nodrag"
                  value={data.settings.personGeneration}
                  onChange={(event) =>
                    patchNodeSettings(nodeId, { personGeneration: event.target.value })
                  }
                >
                  {PERSON_GENERATION_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}

          {data.kind === NODE_KINDS.MULTI_TURN_IMAGE_EDITING ? (
            <div className="details-stack">
              <div className="section-heading">
                <div className="preview-heading-copy">
                  <h4>Turn history</h4>
                  <span>{data.turns.length} turn(s)</span>
                </div>
                <div className="preview-actions">
                  <IconButton title="Reset turns" onClick={() => clearMultiTurnHistory(nodeId)}>
                    <HistoryResetIcon />
                  </IconButton>
                </div>
              </div>
              <div className="turn-list nowheel">
                {data.turns.length ? (
                  data.turns.map((turn) => (
                    <article key={turn.id} className="turn-card">
                      <strong>{turn.prompt}</strong>
                      <span>{turn.summary}</span>
                      <small>{formatTimestamp(turn.createdAt)}</small>
                    </article>
                  ))
                ) : (
                  <p className="overview-empty">Turn history sẽ xuất hiện ở đây sau mỗi lần Run.</p>
                )}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
});

export default WorkflowNode;
