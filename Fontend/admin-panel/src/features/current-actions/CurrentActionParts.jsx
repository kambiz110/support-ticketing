import { Badge } from '../../components/ui'
import { Icon } from '../../components/icons'
import { formatDate } from '../../lib/format'
import { actionStatusMap } from './currentActionUtils'

export function ActionKindChip({ kind }) {
  const isTask = kind === 'task'
  return (
    <span className={`chip action-kind-chip ${isTask ? 'is-task' : 'is-request'}`}>
      <Icon name={isTask ? 'checklist' : 'inbox'} size={15} />
      <span>{isTask ? 'وظیفه' : 'درخواست'}</span>
    </span>
  )
}

export function ActionStatusBadge({ item }) {
  return <Badge map={actionStatusMap(item.kind)} value={item.status} />
}

export function ActionDeadline({ item }) {
  if (!item.dueDate) return <span className="muted">—</span>

  return (
    <span className={`action-deadline${item.isOverdue ? ' is-overdue' : ''}`}>
      <Icon name="clock" size={15} />
      <span>{formatDate(item.dueDate)}</span>
      {item.isOverdue ? <span className="deadline-chip is-overdue">عقب‌افتاده</span> : null}
    </span>
  )
}
