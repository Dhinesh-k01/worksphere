import { useCallback, useState } from 'react';
import { AxiosError } from 'axios';
import { useToast } from '../components/common/ToastProvider';
import { PendingTransition, StatusChangeDialog } from '../components/tasks/StatusChangeDialog';
import { useAuth } from '../context/AuthContext';
import { TASK_STATUS_LABELS, TaskItem, taskService, TaskStatus } from '../services/taskService';
import { usePermission } from './usePermission';

/**
 * UI hint for whether the current user may drag/move a task. The backend is
 * the source of truth and re-validates every transition.
 */
export const useCanMoveTask = () => {
  const { user } = useAuth();
  const { hasPermission } = usePermission();
  return useCallback(
    (task: Pick<TaskItem, 'assigneeId' | 'reporterId' | 'assignedBy' | 'projectId'>) => {
      if (!hasPermission('task.status.update')) return false;
      if (hasPermission('task.status.manage')) return true;
      const me = user?.employeeId;
      if (!me) return false;
      return (
        task.reporterId?._id === me ||
        task.assignedBy?._id === me ||
        task.projectId?.managerId === me ||
        task.projectId?.teamLeaderId === me
      );
    },
    [user?.employeeId, hasPermission]
  );
};

export const useTaskTransition = (onChanged: (task: TaskItem) => void | Promise<void>) => {
  const { showSuccess, showError } = useToast();
  const [pending, setPending] = useState<PendingTransition | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestMove = useCallback(
    (task: Pick<TaskItem, '_id' | 'title' | 'status'>, toStatus: TaskStatus) => {
      if (task.status === toStatus) return;
      setError(null);
      setPending({ taskId: task._id, taskTitle: task.title, fromStatus: task.status, toStatus });
    },
    []
  );

  const confirm = useCallback(
    async (reason: string) => {
      if (!pending) return;
      setSaving(true);
      setError(null);
      try {
        const updated = await taskService.updateStatus(pending.taskId, {
          status: pending.toStatus,
          reason,
          expectedStatus: pending.fromStatus,
        });
        showSuccess(`Moved to ${TASK_STATUS_LABELS[pending.toStatus]}`);
        setPending(null);
        await onChanged(updated);
      } catch (err) {
        const axiosErr = err as AxiosError<{ message?: string; details?: Array<{ message: string }> }>;
        const message =
          axiosErr.response?.data?.details?.[0]?.message ||
          axiosErr.response?.data?.message ||
          'Failed to update task status';
        // Keep the dialog open (task stays in its original column) and explain why.
        setError(message);
        showError(message);
        if (axiosErr.response?.status === 409) {
          // Status changed elsewhere: refresh so the board shows the real state.
          setPending(null);
          await onChanged({ _id: pending.taskId } as TaskItem);
        }
      } finally {
        setSaving(false);
      }
    },
    [pending, onChanged, showSuccess, showError]
  );

  const dialog = (
    <StatusChangeDialog
      transition={pending}
      saving={saving}
      error={error}
      onCancel={() => {
        setPending(null);
        setError(null);
      }}
      onConfirm={confirm}
    />
  );

  return { requestMove, savingTaskId: saving ? pending?.taskId ?? null : null, dialog };
};
