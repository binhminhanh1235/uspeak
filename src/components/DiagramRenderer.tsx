import { DiagramData } from '../../shared/schema';

interface DiagramRendererProps {
  diagram: DiagramData;
}

export function DiagramRenderer({ diagram }: DiagramRendererProps) {
  const nodes = Array.isArray(diagram.nodes) ? diagram.nodes : [];
  const highlightIdx = typeof diagram.highlightIndex === 'number' ? diagram.highlightIndex : -1;

  return (
    <div className="diagram-card" data-layout={diagram.layout}>
      <div className="diagram-header">
        <div className="diagram-title-row">
          <span className="diagram-title">{diagram.title}</span>
          <span className="diagram-badge">{diagram.layout.toUpperCase()}</span>
        </div>
        {diagram.subtitle && <div className="diagram-subtitle">{diagram.subtitle}</div>}
      </div>

      {diagram.layout === 'steps' && (
        <div className="diagram-steps">
          {nodes.map((node, idx) => {
            const isHighlighted = idx === highlightIdx;
            return (
              <div key={node.id || idx} className="diagram-step-wrap">
                <div className={`diagram-node ${isHighlighted ? 'highlighted' : ''}`}>
                  <div className="diagram-node-icon">{node.icon || '✦'}</div>
                  <div className="diagram-node-label">{node.label}</div>
                  {node.sublabel && <div className="diagram-node-sub">{node.sublabel}</div>}
                </div>
                {idx < nodes.length - 1 && <span className="diagram-arrow">→</span>}
              </div>
            );
          })}
        </div>
      )}

      {diagram.layout === 'mindmap' && (
        <div className="diagram-mindmap">
          {nodes[0] && (
            <div className="diagram-mindmap-core">
              <span className="diagram-node-icon">{nodes[0].icon || '💡'}</span>
              <span className="diagram-node-label">{nodes[0].label}</span>
              {nodes[0].sublabel && <span className="diagram-node-sub">{nodes[0].sublabel}</span>}
            </div>
          )}
          <div className="diagram-mindmap-branches">
            {nodes.slice(1).map((node, idx) => {
              const isHighlighted = idx + 1 === highlightIdx;
              return (
                <div key={node.id || idx} className={`diagram-node compact ${isHighlighted ? 'highlighted' : ''}`}>
                  <span className="diagram-node-icon">{node.icon || '🔹'}</span>
                  <div className="diagram-node-label">{node.label}</div>
                  {node.sublabel && <div className="diagram-node-sub">{node.sublabel}</div>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {diagram.layout === 'compare' && (
        <div className="diagram-compare">
          <div className="diagram-compare-col left">
            {nodes
              .filter((n, i) => (n.column ? n.column === 'left' : i % 2 === 0))
              .map((node) => (
                <div key={node.id} className="diagram-node">
                  <div className="diagram-node-icon">{node.icon || '◀'}</div>
                  <div className="diagram-node-label">{node.label}</div>
                  {node.sublabel && <div className="diagram-node-sub">{node.sublabel}</div>}
                </div>
              ))}
          </div>
          <div className="diagram-compare-vs">VS</div>
          <div className="diagram-compare-col right">
            {nodes
              .filter((n, i) => (n.column ? n.column === 'right' : i % 2 === 1))
              .map((node) => (
                <div key={node.id} className="diagram-node highlighted">
                  <div className="diagram-node-icon">{node.icon || '▶'}</div>
                  <div className="diagram-node-label">{node.label}</div>
                  {node.sublabel && <div className="diagram-node-sub">{node.sublabel}</div>}
                </div>
              ))}
          </div>
        </div>
      )}

      {diagram.layout === 'cycle' && (
        <div className="diagram-cycle">
          {nodes.map((node, idx) => {
            const isHighlighted = idx === highlightIdx;
            return (
              <div key={node.id || idx} className="diagram-step-wrap">
                <div className={`diagram-node ${isHighlighted ? 'highlighted' : ''}`}>
                  <div className="diagram-node-icon">{node.icon || '↻'}</div>
                  <div className="diagram-node-label">{node.label}</div>
                  {node.sublabel && <div className="diagram-node-sub">{node.sublabel}</div>}
                </div>
                <span className="diagram-arrow">{idx < nodes.length - 1 ? '↻' : '⟲'}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
