# Task, Project Progress & Team Chat Improvements — Progress

## PHASE 1: Codebase Audit — Completed
### Findings
- **Task Status Permissions (`backend/src/services/taskStatus.service.ts`, `frontend/src/hooks/useTaskTransition.tsx`, `TasksPage.tsx`, `KanbanBoard.tsx`)**:
  - Currently `evaluatePermission` and `useCanMoveTask` allow `isAssignee` to change task status as long as they have `task.status.update`.
  - Requirement: Assigned employees must see status as read-only by default; only the Task Assigner (`reporterId`/`assignedBy`/`createdBy`), Project Manager, Team Leader, or users with explicit `task.status.manage` permission can change status.
- **Project Chat Navigation (`TasksPage.tsx`, `KanbanBoard.tsx`)**:
  - Currently there is no direct Project Chat button in the Task Table or Kanban cards.
  - Requirement: Create a reusable `TaskChatButton` / `openProjectChat` utility that verifies access / retrieves the project conversation and navigates to `/chat?c=<conversationId>` (or `/chat?projectId=<projectId>`), stopping event propagation on Kanban cards.
- **Reason Column Wrapping (`TasksPage.tsx`)**:
  - Currently the `Reason` column uses `noWrap` with `maxWidth: 220`, truncating with `...`.
  - Requirement: Wrap complete text onto multiple lines (`whiteSpace: 'normal'`, `overflowWrap: 'anywhere'`, `wordBreak: 'normal'`) with expandable row height.
- **Project Progress (`backend/src/models/Project.model.ts`, `task.service.ts`, `taskStatus.service.ts`, `project.service.ts`, `ProjectsPage.tsx`)**:
  - Currently `Project.progress` is manually edited via a slider and not recalculated from task completion.
  - Requirement: Centralize `calculateProjectProgress(projectId)` using MongoDB aggregation (`completed / totalEligible * 100`), trigger it on every task create/update/status-change/move/delete, store `progress`, `completedTaskCount`, `totalTaskCount` (or derive & persist), broadcast `project:progress:updated`, and display rich progress UI across project table/cards/details/dashboard.
- **Chat Group Exit (`backend/src/models/Chat.model.ts`, `chat.service.ts`, `socket.ts`, `ChatPage.tsx`, `ConversationMembersPanel.tsx`)**:
  - Currently `ConversationMember` only tracks `lastReadAt` and `lastReadMessageId`, and membership is derived solely from `Project` (`managerId`, `teamLeaderId`, `memberIds`). `Message` only supports `text | image | file`.
  - Requirement: Extend `ConversationMember` with `membershipStatus: 'active' | 'left' | 'removed'`, `joinedAt`, `leftAt`, `addedBy`, `removedBy`; extend `Message.messageType` with `'system'`; allow users to leave a project chat group (without removing them from project tasks), persist a centered system message, revoke Socket.IO room & API access for departed users, and allow authorized managers to re-add them.

---

## PHASE 2: Task Status Permissions in Table & Kanban Views — Completed
- Updated `backend/src/services/taskStatus.service.ts` (`evaluatePermission`) so assigned employees cannot change task status without `task.status.manage` permission; only Task Assigners (`reporterId`/`assignedBy`/`createdBy`), Project Managers, Team Leaders, or `task.status.manage` holders can transition status.
- Updated `frontend/src/hooks/useTaskTransition.tsx` (`useCanMoveTask`) and `frontend/src/pages/tasks/TasksPage.tsx` so unauthorized assigned employees see a read-only `StatusChip` with tooltip in the table and disabled dragging in `KanbanBoard.tsx`.

## PHASE 3: Project Chat Navigation in Task Table & Kanban Cards — Completed
- Created reusable `frontend/src/components/tasks/TaskChatButton.tsx` (`openProjectChat` + `TaskChatButton`) that verifies permission, retrieves the project conversation ID, and navigates directly to `/chat?c=<conversationId>`, stopping event propagation on Kanban cards.
- Integrated `TaskChatButton` into `TasksPage.tsx` (table `Chat` column) and `KanbanBoard.tsx` (bottom row of task cards).

## PHASE 4: Reason Column Text Wrapping — Completed
- Updated `TasksPage.tsx` `Reason` column to wrap full text onto multiple lines (`whiteSpace: 'normal'`, `overflowWrap: 'anywhere'`, `wordBreak: 'normal'`) without ellipsis truncation.

## PHASE 5: Automatic Project Progress Calculation — Completed
- Added `completedTaskCount` and `totalTaskCount` to `backend/src/models/Project.model.ts`.
- Created centralized `backend/src/services/projectProgress.service.ts` (`calculateProjectProgress` / `recalculate`) using MongoDB aggregation (`completed / totalEligible * 100`), emitting `project:progress:updated`, recording `AuditLog` (`project.progress_recalculated`), and notifying managers/leaders at 100% completion.
- Integrated `projectProgressService.recalculate` into `task.service.ts` (`createTask`) and `taskStatus.service.ts` (`transition`), and disabled manual `progress` overrides in `project.service.ts`.

## PHASE 6: Project Progress UI Across Views — Completed
- Updated `frontend/src/services/projectService.ts` and `frontend/src/pages/projects/ProjectsPage.tsx` to display progress percentage, completed/total/remaining task counts, 100% completion badge, live Socket.IO `project:progress:updated` updates, and replaced the manual slider with an automatic-calculation notice.

## PHASE 7: Leave Group Functionality — Completed
- Extended `ConversationMember` in `backend/src/models/Chat.model.ts` with `membershipStatus` (`'active' | 'left' | 'removed'`), `joinedAt`, `leftAt`, `addedBy`, `removedBy`.
- Added `POST /api/v1/chat/conversations/:conversationId/leave` and `POST /api/v1/chat/conversations/:conversationId/members/readd` in `chat.routes.ts`, `chat.controller.ts`, and `chat.service.ts`.
- Added **Leave Group** button with confirmation dialog and **Former Group Members** re-add UI in `ConversationMembersPanel.tsx` and `ChatPage.tsx`, preserving project & task assignments.

## PHASE 8: Persisted System Messages — Completed
- Extended `Message` (`messageType: 'system'`, `systemEvent`) in `backend/src/models/Chat.model.ts` and `createSystemMessage` in `chat.service.ts` to persist `"<Name> left the group."`, `"<Name> was added to the group."`, and `"<Name> was removed from the group."` in MongoDB.
- Updated `ChatPanel.tsx` to render `system` messages as centered system pills.

## PHASE 9: Socket.IO Synchronization & Access Control — Completed
- Added `removeUserFromConversationRoom` in `backend/src/sockets/socket.ts` to immediately evict departed/removed users from active Socket.IO conversation rooms.
- Enforced `membershipStatus` checks in `chatService.authorize`, `getProjectConversation`, `listConversations`, and `sendMessage`, blocking departed users from reading, sending, reacting, or receiving real-time events.

## PHASE 10: Integration Tests, Builds & Verification — Completed
- Added `backend/src/tests/taskProjectChatImprovements.test.ts` (2/2 passing).
- Verified `backend` build (`tsc`) and `frontend` build (`tsc -b && vite build`) both pass with exit code 0.
