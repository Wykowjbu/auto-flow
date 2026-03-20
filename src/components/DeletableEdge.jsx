import { memo } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  MarkerType,
  getSmoothStepPath,
} from '@xyflow/react';
import { useWorkflowStore } from '../store/workflowStore.js';

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 7l10 10M17 7 7 17" />
    </svg>
  );
}

const edgeMarker = {
  type: MarkerType.ArrowClosed,
  width: 18,
  height: 18,
};

const DeletableEdge = memo(function DeletableEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  selected,
  style,
}) {
  const deleteEdge = useWorkflowStore((state) => state.deleteEdge);
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 18,
    offset: 20,
  });

  return (
    <>
      <BaseEdge id={id} path={edgePath} style={style} markerEnd={edgeMarker} />
      <EdgeLabelRenderer>
        <button
          type="button"
          className={`edge-delete-button nodrag nopan ${selected ? 'selected' : ''}`.trim()}
          style={{
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
          }}
          title="Xoa ket noi"
          aria-label="Xoa ket noi"
          onClick={(event) => {
            event.stopPropagation();
            deleteEdge(id);
          }}
        >
          <CloseIcon />
        </button>
      </EdgeLabelRenderer>
    </>
  );
});

export default DeletableEdge;
