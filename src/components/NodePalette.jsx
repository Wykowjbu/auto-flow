import { useMemo } from 'react';
import { NODE_LIBRARY } from '../constants/nodeCatalog.js';

export default function NodePalette({ collapsed, onToggle }) {
  const filteredNodes = useMemo(() => NODE_LIBRARY, []);

  function handleDragStart(event, kind) {
    event.dataTransfer.setData('application/reactflow', kind);
    event.dataTransfer.effectAllowed = 'move';
  }

  return (
    <aside className={`node-palette ${collapsed ? 'collapsed' : ''}`}>
      <button type="button" className="sidebar-toggle" onClick={onToggle}>
        {collapsed ? '>>' : '<<'}
      </button>
      {!collapsed ? <div className="palette-title">Nodes</div> : null}
      <div className="library-list">
        {filteredNodes.map((node) => (
          <div
            key={node.kind}
            className="library-card nodrag"
            draggable
            onDragStart={(event) => handleDragStart(event, node.kind)}
            title={node.title}
          >
            <div className="library-topline">
              <span className="library-accent" style={{ background: node.accent }} />
              {!collapsed ? <small>{node.category}</small> : null}
            </div>
            <strong>{collapsed ? node.shortTitle.slice(0, 2) : node.title}</strong>
            {!collapsed ? <em>Drag to canvas</em> : null}
          </div>
        ))}
      </div>
    </aside>
  );
}
