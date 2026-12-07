import { useMemo } from 'react'

export function OrgUnitTree({ units, selectedId, onSelect }) {
  const roots = useMemo(() => {
    const map = new Map()
    units.forEach((u) => map.set(u.id, { ...u, children: [] }))
    const roots = []
    units.forEach((u) => {
      const node = map.get(u.id)
      if (u.parentId && map.has(u.parentId)) {
        map.get(u.parentId).children.push(node)
      } else {
        roots.push(node)
      }
    })
    return roots
  }, [units])

  return (
    <div>
      {roots.map((node) => (
        <TreeNode
          key={node.id}
          node={node}
          depth={0}
          selectedId={selectedId}
          onSelect={onSelect}
        />
      ))}
    </div>
  )
}

function TreeNode({ node, depth, selectedId, onSelect }) {
  const isSelected = node.id === selectedId
  return (
    <div>
      <div
        className={`row ${isSelected ? 'nav-link active' : ''}`}
        style={{
          cursor: 'pointer',
          padding: '4px 8px',
          paddingInlineStart: 8 + depth * 18,
          borderRadius: 8,
          margin: '2px 0',
          opacity: node.isActive === false ? 0.55 : 1,
        }}
        onClick={() => onSelect?.(node)}
      >
        {depth > 0 ? <span className="muted small">↳</span> : null}
        <span className={`badge badge-${isSelected ? 'primary' : 'muted'}`}>{node.code}</span>
        <span>{node.name}</span>
        {node.isActive === false ? <span className="small muted">(غیرفعال)</span> : null}
      </div>
      {node.children?.map((child) => (
        <TreeNode
          key={child.id}
          node={child}
          depth={depth + 1}
          selectedId={selectedId}
          onSelect={onSelect}
        />
      ))}
    </div>
  )
}
