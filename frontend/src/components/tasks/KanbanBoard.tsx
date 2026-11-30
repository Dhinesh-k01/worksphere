import { useState } from 'react';
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { Box, Chip, CircularProgress, Paper, Stack, Tooltip, Typography } from '@mui/material';
import DragIndicatorIcon from '@mui/icons-material/DragIndicator';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { StatusChip } from '../common/StatusChip';
import { TaskChatButton } from './TaskChatButton';
import { TaskItem, TaskStatus } from '../../services/taskService';

export const KANBAN_COLUMNS: Array<{ status: TaskStatus; label: string; accent: string }> = [
  { status: 'todo', label: 'To Do', accent: '#64748B' },
  { status: 'in_progress', label: 'In Progress', accent: '#2563EB' },
  { status: 'in_review', label: 'In Review', accent: '#D97706' },
  { status: 'completed', label: 'Completed', accent: '#16A34A' },
];

export const isTaskOverdue = (t: Pick<TaskItem, 'dueDate' | 'status'>) =>
  Boolean(t.dueDate && t.status !== 'completed' && new Date(t.dueDate) < new Date());

interface KanbanBoardProps {
  tasks: TaskItem[];
  /** Client-side hint only: the backend enforces transition permissions. */
  canMove: (task: TaskItem) => boolean;
  savingTaskId: string | null;
  onRequestMove: (task: TaskItem, toStatus: TaskStatus) => void;
  onOpenTask: (task: TaskItem) => void;
}

/**
 * Drag-and-drop Kanban. Dropping a card does NOT move it: it requests a
 * transition, the reason dialog opens, and the card only changes column after
 * the backend confirms. A failed request therefore leaves the card where it was.
 */
export const KanbanBoard = ({ tasks, canMove, savingTaskId, onRequestMove, onOpenTask }: KanbanBoardProps) => {
  const [activeTask, setActiveTask] = useState<TaskItem | null>(null);
  const sensors = useSensors(
    // Small distance so a plain click still opens the task.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor)
  );

  const handleDragStart = (e: DragStartEvent) => {
    setActiveTask((e.active.data.current?.task as TaskItem) ?? null);
  };

  const handleDragEnd = (e: DragEndEvent) => {
    const task = e.active.data.current?.task as TaskItem | undefined;
    setActiveTask(null);
    const toStatus = e.over?.id as TaskStatus | undefined;
    if (!task || !toStatus || toStatus === task.status) return;
    onRequestMove(task, toStatus);
  };

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveTask(null)}
    >
      <Box
        sx={{
          p: 2,
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' },
          gap: 2,
        }}
      >
        {KANBAN_COLUMNS.map((col) => (
          <KanbanColumn
            key={col.status}
            column={col}
            tasks={tasks.filter((t) => t.status === col.status)}
            activeTask={activeTask}
            canMove={canMove}
            savingTaskId={savingTaskId}
            onOpenTask={onOpenTask}
          />
        ))}
      </Box>
      <DragOverlay dropAnimation={null}>
        {activeTask ? <TaskCardBody task={activeTask} dragging /> : null}
      </DragOverlay>
    </DndContext>
  );
};

const KanbanColumn = ({
  column,
  tasks,
  activeTask,
  canMove,
  savingTaskId,
  onOpenTask,
}: {
  column: (typeof KANBAN_COLUMNS)[number];
  tasks: TaskItem[];
  activeTask: TaskItem | null;
  canMove: (task: TaskItem) => boolean;
  savingTaskId: string | null;
  onOpenTask: (task: TaskItem) => void;
}) => {
  const isSource = activeTask?.status === column.status;
  const { setNodeRef, isOver } = useDroppable({ id: column.status, disabled: isSource });
  const isTarget = Boolean(activeTask) && !isSource;

  return (
    <Paper
      ref={setNodeRef}
      variant="outlined"
      aria-label={`${column.label} column`}
      sx={{
        p: 1.5,
        borderRadius: 2,
        minHeight: 340,
        bgcolor: isOver ? `${column.accent}14` : '#F8FAFC',
        borderColor: isOver ? column.accent : isTarget ? `${column.accent}66` : 'divider',
        borderStyle: isTarget ? 'dashed' : 'solid',
        borderWidth: isOver ? 2 : 1,
        transition: 'background-color 120ms, border-color 120ms',
      }}
    >
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
        <Stack direction="row" spacing={1} alignItems="center">
          <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: column.accent }} />
          <Typography variant="subtitle2" fontWeight={700}>
            {column.label}
          </Typography>
        </Stack>
        <Chip label={tasks.length} size="small" />
      </Stack>
      <Stack spacing={1.25}>
        {tasks.map((t) => (
          <DraggableTaskCard
            key={t._id}
            task={t}
            movable={canMove(t)}
            saving={savingTaskId === t._id}
            onOpen={() => onOpenTask(t)}
          />
        ))}
        {tasks.length === 0 && (
          <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center', py: 3 }}>
            {isTarget ? 'Drop here' : 'No tasks'}
          </Typography>
        )}
      </Stack>
    </Paper>
  );
};

const DraggableTaskCard = ({
  task,
  movable,
  saving,
  onOpen,
}: {
  task: TaskItem;
  movable: boolean;
  saving: boolean;
  onOpen: () => void;
}) => {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task._id,
    data: { task },
    disabled: !movable || saving,
  });

  return (
    <Box
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onOpen();
        listeners?.onKeyDown?.(e);
      }}
      sx={{
        transform: CSS.Translate.toString(transform),
        opacity: isDragging ? 0.35 : 1,
        cursor: movable ? 'grab' : 'pointer',
        outline: 'none',
        '&:focus-visible > *': { borderColor: 'primary.main', boxShadow: '0 0 0 2px rgba(30,64,175,0.25)' },
      }}
      aria-roledescription={movable ? 'Draggable task' : undefined}
    >
      <TaskCardBody task={task} movable={movable} saving={saving} />
    </Box>
  );
};

const TaskCardBody = ({
  task,
  movable = true,
  saving = false,
  dragging = false,
}: {
  task: TaskItem;
  movable?: boolean;
  saving?: boolean;
  dragging?: boolean;
}) => (
  <Paper
    variant="outlined"
    sx={{
      p: 1.5,
      borderRadius: 1.5,
      position: 'relative',
      bgcolor: 'background.paper',
      boxShadow: dragging ? '0 12px 28px rgba(15,23,42,0.18)' : 'none',
      transform: dragging ? 'rotate(1.5deg)' : 'none',
      '&:hover': { borderColor: 'primary.main' },
    }}
  >
    {saving && (
      <Box
        sx={{
          position: 'absolute',
          inset: 0,
          bgcolor: 'rgba(255,255,255,0.7)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 1.5,
          zIndex: 1,
        }}
      >
        <CircularProgress size={22} />
      </Box>
    )}
    <Stack direction="row" spacing={0.5} alignItems="flex-start">
      <Typography variant="body2" fontWeight={600} sx={{ flex: 1, wordBreak: 'break-word' }}>
        {task.title}
      </Typography>
      {movable ? (
        <DragIndicatorIcon sx={{ fontSize: 18, color: 'text.disabled' }} />
      ) : (
        <Tooltip title="You can't move this task">
          <LockOutlinedIcon sx={{ fontSize: 16, color: 'text.disabled' }} />
        </Tooltip>
      )}
    </Stack>
    <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mt: 0.75 }}>
      <Typography variant="caption" color="text.secondary">
        {task.projectId?.code ?? 'PRJ'}
      </Typography>
      <StatusChip status={task.priority} />
      {isTaskOverdue(task) && <StatusChip status="overdue" />}
    </Stack>
    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mt: 0.75 }}>
      <Typography variant="caption" color="text.secondary" noWrap>
        {task.assigneeId
          ? `${task.assigneeId.firstName} ${task.assigneeId.lastName}`
          : 'Unassigned'}
      </Typography>
      {!dragging && (
        <TaskChatButton
          projectId={task.projectId?._id}
          projectName={task.projectId?.name}
          size="small"
        />
      )}
    </Stack>
  </Paper>
);
