import { REQUEST_STATUS, TASK_STATUS } from '../../lib/statusMaps'

export function actionPath(item) {
  return item.kind === 'task' ? `/tasks/${item.id}` : `/requests/${item.id}`
}

export function actionLabel(item) {
  return item.kind === 'task' ? 'وظیفه' : 'درخواست'
}

export function actionStatusMap(kind) {
  return kind === 'task' ? TASK_STATUS : REQUEST_STATUS
}
