import { useMemo } from 'react'

export function OrgUnitTree({ units, selectedId, onSelect }) {
  const roots = useMemo(() => {
    const map = new Map()
    units.forEach((u) => map.set(u.Id, { ...u, children: [] }))
    const roots = []
    units.forEach((u) => {
      const node = map.get(u.Id)
      if (u.ParentId && map.has(u.ParentId)) {
        map.get(u.ParentId).children.push(node)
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
          key={node.Id}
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
  const isActive = node.Id === selectedId
  return (
    <div>
      <div
        className={`row ${isActive ? 'nav-link active' : ''}`}
        style={{ cursor: 'pointer', padding: '4px 8px', borderRadius: 8, margin: '2px 0' }}
        onClick={() => onSelect?.(node)}
      >
        <span className={`badge badge-${isActive ? 'primary' : 'muted'}`}>{node.Code}</span>
        <span>{node.Name}</span>
      </div>
      {node.children?.map((child) => (
        <TreeNode
          key={child.Id}
          node={child}
          depth={depth + 1}
          selectedId={selectedId}
          onSelect={onSelect}
        />
      ))}
    </div>
  )
}
