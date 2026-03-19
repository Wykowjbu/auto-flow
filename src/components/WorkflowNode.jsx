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
          <a
            className="link-button"
            href={item.url ?? item.dataUrl}
            download={item.name}
            target="_blank"
            rel="noreferrer"
            onClick={(event) => event.stopPropagation()}
          >
            Download
          </a>
        </article>
      ))}
    </div>
  );
}

function StatusIndicator({ status }) {
  if (status === 'running') {
    return (
      <div className="node-status-icon running" aria-label="Running">
        <div className="spinner spinner-small" aria-hidden="true" />
      </div>
    );
  }

  if (status === 'success') {
    return (
      <div className="node-status-icon success" aria-label="Success">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20 6 9 17l-5-5" />
        </svg>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="node-status-icon error" aria-label="Error">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 7l10 10M17 7 7 17" />
        </svg>
      </div>
    );
  }

  return <div className="node-status-icon idle" aria-label="Idle" />;
}

function renderModelOptions(kind) {
  switch (kind) {
    case NODE_KINDS.IMAGEN_GENERATION:
      return IMAGEN_MODELS;
    case NODE_KINDS.TEXT_TO_VIDEO:
    case NODE_KINDS.IMAGE_TO_VIDEO:
      return VIDEO_MODELS;
    case NODE_KINDS.UPLOAD:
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
  const incomingConnections = useWorkflowStore((state) =>
    state.edges.filter((edge) => edge.target === nodeId).length,
  );

  const definition = NODE_LIBRARY_BY_KIND[data.kind];
  const durationOptions = useMemo(() => getDurationOptions(data.model), [data.model]);
  const modelOptions = useMemo(() => renderModelOptions(data.kind), [data.kind]);
  const isNoteNode = data.kind === NODE_KINDS.NOTE;
  const isExecutable = ![NODE_KINDS.NOTE].includes(data.kind);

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

  return (
    <div className={`workflow-node-shell node-state-${data.status} ${selected ? 'selected' : ''}`}>
      <HandleGroup handles={definition.handles.targets} position={Position.Left} accent={data.accent} />
      <HandleGroup handles={definition.handles.sources} position={Position.Right} accent={data.accent} />

      <header className="workflow-node-header">
        <div className="node-title-group">
          <span className="node-title-accent" style={{ background: data.accent }} />
          <h3>{data.shortTitle}</h3>
        </div>
        <StatusIndicator status={data.status} />
      </header>

      <section className="node-section">
        <div className="section-row compact">
          <span className="connection-hint">{incomingConnections} input connection(s)</span>
          <span>Last run: {formatTimestamp(data.outputs?.updatedAt)}</span>
        </div>

        <div className="node-actions">
          {isExecutable ? (
            <button
              type="button"
              className="primary-button nodrag"
              onClick={() => runNode(nodeId)}
              disabled={data.status === 'running'}
            >
              {data.status === 'running' ? 'Running...' : 'Run node'}
            </button>
          ) : null}

          <button
            type="button"
            className="secondary-button nodrag"
            onClick={() => toggleNodeDetails(nodeId)}
          >
            {data.detailsOpen ? 'Hide details' : 'Details'}
          </button>

          {!isNoteNode ? (
            <button
              type="button"
              className="secondary-button nodrag"
              onClick={() => clearNodeOutput(nodeId)}
            >
              Clear output
            </button>
          ) : null}

          {data.kind === NODE_KINDS.MULTI_TURN_IMAGE_EDITING ? (
            <button
              type="button"
              className="ghost-button nodrag"
              onClick={() => clearMultiTurnHistory(nodeId)}
            >
              Reset turns
            </button>
          ) : null}
        </div>

        {data.error ? <div className="node-feedback error">{data.error}</div> : null}
        {!data.error && data.outputs?.text ? <div className="node-feedback">{data.outputs.text}</div> : null}
      </section>

      <section className="node-section">
        <div className="section-heading">
          <h4>Preview</h4>
          <span>{isNoteNode ? 'Text note' : `${data.outputs?.items?.length ?? 0} asset(s)`}</span>
        </div>
        {isNoteNode ? (
          <div className="note-preview">{data.noteText || 'No note yet.'}</div>
        ) : (
          <PreviewGallery items={data.outputs?.items ?? []} onOpenPreview={openPreviewAsset} />
        )}
      </section>

      {data.detailsOpen ? (
        <section className="node-section">
          {isNoteNode ? (
            <label className="field">
              <span>Note text</span>
              <textarea
                className="nodrag nowheel"
                rows={6}
                value={data.noteText}
                onChange={(event) => patchNodeData(nodeId, { noteText: event.target.value })}
              />
            </label>
          ) : null}

          {data.kind !== NODE_KINDS.UPLOAD && !isNoteNode ? (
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

          {data.kind === NODE_KINDS.UPLOAD ? (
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
          ) : null}
        </section>
      ) : null}
    </div>
  );
});

export default WorkflowNode;
