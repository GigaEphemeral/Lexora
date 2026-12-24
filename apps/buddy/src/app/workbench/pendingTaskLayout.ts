import type { TaskActivity } from '@/modules/tasks/contracts'
import type { ResourceRef, WorkbenchLayout, WorkbenchPane, WorkbenchView } from '@/workbench/common/workbench'
import { panes } from '@/workbench/common/workbench'

export function isPendingTaskActivity(activity: TaskActivity | undefined): boolean {
  return activity === 'awaiting_approval' || activity === 'awaiting_answer'
}

export function collectPendingTaskIds(activities: ReadonlyMap<string, TaskActivity>): string[] {
  return [...activities.entries()]
    .filter(([, activity]) => isPendingTaskActivity(activity))
    .map(([id]) => id)
}

export function mainTaskPanes(layout: WorkbenchLayout): Array<{ pane: WorkbenchPane, view: WorkbenchView, taskId: string }> {
  return panes(layout.root).flatMap((pane) => {
    const view = pane.view ? layout.views[pane.view] : undefined
    if (!view || view.resource.scheme !== 'task')
      return []
    return [{ pane, view, taskId: view.resource.id }]
  })
}

export function visiblePendingTaskIds(layout: WorkbenchLayout, pendingIds: ReadonlySet<string>): Set<string> {
  return new Set(mainTaskPanes(layout).filter(entry => pendingIds.has(entry.taskId)).map(entry => entry.taskId))
}

/**
 * Task / draft main views that are not pending attention.
 * Only returns closable ids when at least one pending task pane remains visible,
 * so "close others" never wipes the workspace before pending splits are opened.
 */
export function nonPendingMainViewIds(
  layout: WorkbenchLayout,
  pendingIds: ReadonlySet<string>,
): string[] {
  if (!visiblePendingTaskIds(layout, pendingIds).size)
    return []
  return panes(layout.root).flatMap((pane) => {
    const view = pane.view ? layout.views[pane.view] : undefined
    if (!view)
      return []
    if (view.resource.scheme === 'draft')
      return [view.id]
    if (view.resource.scheme === 'task' && !pendingIds.has(view.resource.id))
      return [view.id]
    return []
  })
}

export function missingPendingTaskIds(
  layout: WorkbenchLayout,
  pendingIds: readonly string[],
): string[] {
  const visible = visiblePendingTaskIds(layout, new Set(pendingIds))
  return pendingIds.filter(id => !visible.has(id))
}

export function isTaskResource(resource: ResourceRef): boolean {
  return resource.scheme === 'task'
}
