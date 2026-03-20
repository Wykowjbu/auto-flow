import { useCallback, useMemo, useState } from 'react';
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  useReactFlow,
} from '@xyflow/react';
import DeletableEdge from './DeletableEdge.jsx';
import WorkflowNode from './WorkflowNode.jsx';
import { useWorkflowStore } from '../store/workflowStore.js';

const nodeTypes = {
  workflowNode: WorkflowNode,
};

const edgeTypes = {
  deletable: DeletableEdge,
};

const defaultEdgeOptions = {
  animated: true,
  type: 'deletable',
  style: {
    stroke: 'var(--text-muted)',
    strokeWidth: 2,
  },
};

export default function FlowCanvas({ theme }) {
  const { screenToFlowPosition } = useReactFlow();
  const nodes = useWorkflowStore((state) => state.nodes);
  const edges = useWorkflowStore((state) => state.edges);
  const onNodesChange = useWorkflowStore((state) => state.onNodesChange);
  const onEdgesChange = useWorkflowStore((state) => state.onEdgesChange);
  const onConnect = useWorkflowStore((state) => state.onConnect);
  const setSelectedNodeId = useWorkflowStore((state) => state.setSelectedNodeId);
  const addNodeAtPosition = useWorkflowStore((state) => state.addNodeAtPosition);
  const [isDropActive, setIsDropActive] = useState(false);

  const minimapNodeColor = useMemo(
    () => (node) => node.data?.accent ?? '#8a93c7',
    [],
  );

  const handleDragOver = useCallback((event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setIsDropActive(true);
  }, []);

  const handleDragLeave = useCallback(() => {
    setIsDropActive(false);
  }, []);

  const handleDrop = useCallback(
    (event) => {
      event.preventDefault();
      const kind = event.dataTransfer.getData('application/reactflow');
      if (!kind) {
        setIsDropActive(false);
        return;
      }

      const position = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });

      addNodeAtPosition(kind, position);
      setIsDropActive(false);
    },
    [addNodeAtPosition, screenToFlowPosition],
  );

  return (
    <div className={`canvas-shell ${isDropActive ? 'drop-active' : ''}`}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        defaultEdgeOptions={defaultEdgeOptions}
        fitView
        minZoom={0.35}
        maxZoom={1.6}
        snapToGrid
        snapGrid={[20, 20]}
        onlyRenderVisibleElements
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeClick={(_, node) => setSelectedNodeId(node.id)}
        onPaneClick={() => setSelectedNodeId(null)}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <Background gap={26} size={1} color={theme === 'light' ? '#cccccc' : '#181818'} />
        <MiniMap zoomable pannable nodeColor={minimapNodeColor} />
        <Controls position="bottom-right" />
      </ReactFlow>
    </div>
  );
}
