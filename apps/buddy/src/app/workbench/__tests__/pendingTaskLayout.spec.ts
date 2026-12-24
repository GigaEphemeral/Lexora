import { describe, expect, it } from 'vitest'
import { createLayout } from '@/workbench/common/workbench'
import {
  collectPendingTaskIds,
  isPendingTaskActivity,
  missingPendingTaskIds,
  nonPendingMainViewIds,
  visiblePendingTaskIds,
} from '../pendingTaskLayout'

function layoutWithTasks(...ids: string[]) {
  const layout = createLayout()
  let root = layout.root
  const views: typeof layout.views = {}
  for (const [index, id] of ids.entries()) {
    const viewId = `view-${id}`
    views[viewId] = {
      id: viewId,
      type: 'task',
      location: 'main',
      resource: { scheme: 'task', id, data: {} },
      title: id,
      state: {},
    }
    if (index === 0) {
      root = { ...root, view: viewId }
      continue
    }
    const pane = { kind: 'pane' as const, id: `pane-${id}`, view: viewId }
    root = {
      kind: 'split',
      id: `split-${id}`,
      axis: 'horizontal',
      ratio: 0.5,
      first: root,
      second: pane,
    }
  }
  return { ...layout, root, views, activePane: root.kind === 'pane' ? root.id : layout.activePane }
}

describe('pendingTaskLayout', () => {
  it('classifies pending activities', () => {
    expect(isPendingTaskActivity('awaiting_approval')).toBe(true)
    expect(isPendingTaskActivity('awaiting_answer')).toBe(true)
    expect(isPendingTaskActivity('running')).toBe(false)
    expect(isPendingTaskActivity('idle')).toBe(false)
  })

  it('collects pending ids from the activity map', () => {
    expect(collectPendingTaskIds(new Map([
      ['a', 'idle'],
      ['b', 'awaiting_approval'],
      ['c', 'running'],
      ['d', 'awaiting_answer'],
    ]))).toEqual(['b', 'd'])
  })

  it('finds missing pending tasks and non-pending panes', () => {
    const layout = layoutWithTasks('keep', 'noise')
    const pending = ['keep', 'missing']
    expect([...visiblePendingTaskIds(layout, new Set(pending))]).toEqual(['keep'])
    expect(missingPendingTaskIds(layout, pending)).toEqual(['missing'])
    expect(nonPendingMainViewIds(layout, new Set(pending))).toEqual(['view-noise'])
  })

  it('refuses to close non-pending panes when no pending pane is visible', () => {
    const layout = layoutWithTasks('noise')
    expect(nonPendingMainViewIds(layout, new Set(['missing']))).toEqual([])
  })
})
