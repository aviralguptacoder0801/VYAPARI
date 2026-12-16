import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  Circle,
  ListChecks,
  Lock,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { AssistantTodo, GoogleTaskItem, GoogleTaskList } from '../types';
import {
  createGoogleTask,
  deleteGoogleTask,
  listGoogleTaskLists,
  listGoogleTasks,
  updateGoogleTaskStatus,
} from '../services/googleTasks';
import { mapGoogleTaskToAssistantTodoInput } from '../utils/workspaceHelpers';

interface Props {
  workspaceToken: string | null;
  userEmail: string | null;
  onSignIn: () => Promise<void>;
  isLoggingIn: boolean;
  localPendingTodos: AssistantTodo[];
  onImportToAssistant: (
    input: Omit<AssistantTodo, 'id' | 'status' | 'reminded'>
  ) => Promise<AssistantTodo>;
}

type PendingTaskMutation =
  | { type: 'create'; title: string; notes: string; dueLocal: string; listTitle: string }
  | { type: 'pushLocal'; todo: AssistantTodo; listTitle: string }
  | { type: 'toggle'; task: GoogleTaskItem; nextStatus: 'needsAction' | 'completed' }
  | { type: 'delete'; task: GoogleTaskItem };

export const GoogleTasksSyncPanel: React.FC<Props> = ({
  workspaceToken,
  userEmail,
  onSignIn,
  isLoggingIn,
  localPendingTodos,
  onImportToAssistant,
}) => {
  const [taskLists, setTaskLists] = useState<GoogleTaskList[]>([]);
  const [selectedListId, setSelectedListId] = useState<string>('@default');
  const [tasks, setTasks] = useState<GoogleTaskItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // New Google Task form
  const [newTitle, setNewTitle] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [newDueDate, setNewDueDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Mandatory confirmation dialog for every mutating Google Tasks API call
  const [pendingAction, setPendingAction] = useState<PendingTaskMutation | null>(null);
  const [executing, setExecuting] = useState(false);

  const selectedListTitle =
    taskLists.find((l) => l.id === selectedListId)?.title ?? 'My Tasks';

  const loadTaskListsAndTasks = async (targetListId?: string) => {
    if (!workspaceToken) return;
    setLoading(true);
    setError(null);
    try {
      const lists = await listGoogleTaskLists(workspaceToken);
      setTaskLists(lists);
      const effectiveListId =
        targetListId ||
        (lists.some((l) => l.id === selectedListId) ? selectedListId : lists[0]?.id ?? '@default');
      setSelectedListId(effectiveListId);
      const fetchedTasks = await listGoogleTasks(workspaceToken, effectiveListId);
      setTasks(fetchedTasks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sync Google Tasks.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (workspaceToken) {
      void loadTaskListsAndTasks();
    }
  }, [workspaceToken]);

  const handleSelectList = async (listId: string) => {
    setSelectedListId(listId);
    if (!workspaceToken) return;
    setLoading(true);
    setError(null);
    try {
      const fetchedTasks = await listGoogleTasks(workspaceToken, listId);
      setTasks(fetchedTasks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Google Tasks list.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmMutation = async () => {
    if (!pendingAction || !workspaceToken) return;
    setExecuting(true);
    setError(null);
    setNotice(null);
    try {
      if (pendingAction.type === 'create') {
        const created = await createGoogleTask(workspaceToken, selectedListId, {
          title: pendingAction.title,
          notes: pendingAction.notes,
          dueLocal: pendingAction.dueLocal,
        });
        setTasks((prev) => [created, ...prev]);
        setNewTitle('');
        setNewNotes('');
        setNotice(`Created "${created.title}" in Google Tasks (${pendingAction.listTitle}).`);
      } else if (pendingAction.type === 'pushLocal') {
        const created = await createGoogleTask(workspaceToken, selectedListId, {
          title: pendingAction.todo.title,
          notes: pendingAction.todo.notes || 'Synced from VYAPARI Personal Assistant',
          dueLocal: pendingAction.todo.dueAt,
        });
        setTasks((prev) => [created, ...prev]);
        setNotice(`Synced "${created.title}" to Google Tasks (${pendingAction.listTitle}).`);
      } else if (pendingAction.type === 'toggle') {
        const updated = await updateGoogleTaskStatus(
          workspaceToken,
          selectedListId,
          pendingAction.task.id,
          pendingAction.nextStatus
        );
        setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
        setNotice(
          pendingAction.nextStatus === 'completed'
            ? `Marked "${updated.title}" complete in Google Tasks.`
            : `Reopened "${updated.title}" in Google Tasks.`
        );
      } else if (pendingAction.type === 'delete') {
        await deleteGoogleTask(workspaceToken, selectedListId, pendingAction.task.id);
        setTasks((prev) => prev.filter((t) => t.id !== pendingAction.task.id));
        setNotice(`Deleted "${pendingAction.task.title}" from Google Tasks.`);
      }
      setPendingAction(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Tasks update failed.');
      setPendingAction(null);
    } finally {
      setExecuting(false);
    }
  };

  const handleImportTask = async (task: GoogleTaskItem) => {
    setError(null);
    try {
      await onImportToAssistant(mapGoogleTaskToAssistantTodoInput(task));
      setNotice(`Imported "${task.title}" into your Personal Assistant To-Do & Reminders.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to import task.');
    }
  };

  if (!workspaceToken) {
    return (
      <div className="p-5 space-y-4">
        <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
          <ListChecks className="w-5 h-5 text-teal-700 dark:text-teal-400" />
          <h3 className="text-sm font-semibold">Connect Google Tasks</h3>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          Sign in with Google to view your Google Task lists, check off deliverables, import tasks into your voice Personal Assistant reminders, or push voice-captured To-Dos directly to Google Tasks.
        </p>

        <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-md p-3.5 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
          <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
            Privacy &amp; Explicit Confirmation
          </div>
          <p>• Access tokens remain strictly in browser RAM and clear immediately on sign-out.</p>
          <p>• Creating, completing, or deleting any Google Task requires your explicit confirmation.</p>
        </div>

        <button
          type="button"
          onClick={() => void onSignIn()}
          disabled={isLoggingIn}
          className="gsi-material-button"
        >
          <div className="gsi-material-button-content-wrapper">
            <div className="gsi-material-button-icon">
              <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: 'block' }}>
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                <path fill="none" d="M0 0h48v48H0z" />
              </svg>
            </div>
            <span className="gsi-material-button-contents">
              {isLoggingIn ? 'Connecting Google...' : 'Sign in with Google'}
            </span>
          </div>
        </button>
      </div>
    );
  }

  const openTasks = tasks.filter((t) => t.status !== 'completed');
  const completedTasks = tasks.filter((t) => t.status === 'completed');

  return (
    <div className="p-4 space-y-5">
      {/* Task List Selector & Sync Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <label htmlFor="google-task-list-select" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Task List:
          </label>
          <select
            id="google-task-list-select"
            value={selectedListId}
            onChange={(e) => void handleSelectList(e.target.value)}
            className="text-xs border border-slate-300 dark:border-slate-700 rounded px-2.5 py-1.5 bg-white dark:bg-slate-800 font-medium text-slate-800 dark:text-slate-100"
          >
            {taskLists.length === 0 ? (
              <option value="@default" className="dark:bg-slate-900">My Tasks</option>
            ) : (
              taskLists.map((list) => (
                <option key={list.id} value={list.id} className="dark:bg-slate-900">
                  {list.title}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="flex items-center gap-2">
          {userEmail && <span className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:inline">{userEmail}</span>}
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadTaskListsAndTasks(selectedListId)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Sync Tasks
          </button>
        </div>
      </div>

      {error && (
        <div className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 rounded-md px-3 py-2 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/60 rounded-md px-3 py-2">
          {notice}
        </div>
      )}

      {/* Create New Google Task Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!newTitle.trim()) return;
          setPendingAction({
            type: 'create',
            title: newTitle.trim(),
            notes: newNotes.trim(),
            dueLocal: newDueDate,
            listTitle: selectedListTitle,
          });
        }}
        className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-md p-3.5 space-y-2.5"
      >
        <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
          Add Task to Google Tasks ({selectedListTitle})
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <div className="sm:col-span-7">
            <label htmlFor="gtask-title-input" className="sr-only">
              Google Task title
            </label>
            <input
              id="gtask-title-input"
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g., Approve Q3 GST reconciliation & GSTR-3B payment"
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="gtask-due-input" className="sr-only">
              Due date
            </label>
            <input
              id="gtask-due-input"
              type="date"
              value={newDueDate}
              onChange={(e) => setNewDueDate(e.target.value)}
              className="w-full px-2 py-1.5 text-xs font-mono-num border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={!newTitle.trim()}
              className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </div>
        </div>
        <input
          type="text"
          value={newNotes}
          onChange={(e) => setNewNotes(e.target.value)}
          placeholder="Optional task notes..."
          aria-label="Google Task notes"
          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
        />
      </form>

      {/* Open Google Tasks */}
      <div className="space-y-2">
        <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide">
          Active Google Tasks ({openTasks.length})
        </h3>
        {loading ? (
          <div className="text-xs text-slate-500 dark:text-slate-400 py-4">Syncing with Google Tasks...</div>
        ) : openTasks.length === 0 ? (
          <p className="text-xs text-slate-400 dark:text-slate-500 py-2">No open tasks in {selectedListTitle}.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
            {openTasks.map((task) => (
              <div
                key={task.id}
                className="p-3 flex items-start justify-between gap-3 bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/60"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() =>
                      setPendingAction({ type: 'toggle', task, nextStatus: 'completed' })
                    }
                    aria-label={`Mark Google Task "${task.title}" complete`}
                    className="mt-0.5 text-slate-400 dark:text-slate-500 hover:text-teal-700 dark:hover:text-teal-400 shrink-0"
                  >
                    <Circle className="w-4 h-4" />
                  </button>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 break-words">
                      {task.title}
                    </div>
                    {task.notes && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 break-words">{task.notes}</p>
                    )}
                    {task.due && (
                      <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400 mt-1">
                        Due {task.due.slice(0, 10)}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleImportTask(task)}
                    title="Import into Personal Assistant reminders"
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 rounded hover:bg-teal-100 dark:hover:bg-teal-900/60 whitespace-nowrap"
                  >
                    <ArrowDownToLine className="w-3 h-3" />
                    Remind Me
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingAction({ type: 'delete', task })}
                    aria-label={`Delete Google Task "${task.title}"`}
                    className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Quick Push Local Assistant To-Dos -> Google Tasks */}
      {localPendingTodos.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide">
            Push Assistant Reminders to Google Tasks
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {localPendingTodos.slice(0, 4).map((todo) => (
              <div
                key={todo.id}
                className="flex items-center justify-between gap-2 px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-md bg-slate-50/70 dark:bg-slate-800/70"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">{todo.title}</div>
                  <div className="text-[10px] font-mono-num text-slate-500 dark:text-slate-400">
                    {todo.dueAt.slice(0, 10)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setPendingAction({
                      type: 'pushLocal',
                      todo,
                      listTitle: selectedListTitle,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                >
                  <ArrowUpFromLine className="w-3 h-3" />
                  Push
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Completed Google Tasks */}
      {completedTasks.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
            Completed in Google Tasks ({completedTasks.length})
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-md bg-slate-50/50 dark:bg-slate-800/40">
            {completedTasks.slice(0, 8).map((task) => (
              <div key={task.id} className="p-2.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setPendingAction({ type: 'toggle', task, nextStatus: 'needsAction' })
                  }
                  className="flex items-center gap-2 text-left min-w-0"
                >
                  <CheckCircle2 className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                  <span className="text-xs text-slate-500 dark:text-slate-400 line-through truncate">{task.title}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPendingAction({ type: 'delete', task })}
                  aria-label={`Delete completed Google Task "${task.title}"`}
                  className="p-1 text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Mandatory Explicit Confirmation Dialog for Mutating Google Tasks Operations */}
      {pendingAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gtasks-confirm-title"
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-md w-full p-6 space-y-4">
            <h3 id="gtasks-confirm-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {pendingAction.type === 'create'
                ? 'Confirm Creating Google Task'
                : pendingAction.type === 'pushLocal'
                ? 'Confirm Sync to Google Tasks'
                : pendingAction.type === 'toggle'
                ? pendingAction.nextStatus === 'completed'
                  ? 'Confirm Completing Google Task'
                  : 'Confirm Reopening Google Task'
                : 'Confirm Deleting Google Task'}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {pendingAction.type === 'create'
                ? `Create task "${pendingAction.title}" in your Google Tasks list "${pendingAction.listTitle}"?`
                : pendingAction.type === 'pushLocal'
                ? `Push reminder "${pendingAction.todo.title}" to your Google Tasks list "${pendingAction.listTitle}"?`
                : pendingAction.type === 'toggle'
                ? `Update "${pendingAction.task.title}" status to ${
                    pendingAction.nextStatus === 'completed' ? 'completed' : 'needs action'
                  } in Google Tasks?`
                : `Permanently delete "${pendingAction.task.title}" from your Google Tasks? This action cannot be undone.`}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={executing}
                onClick={() => setPendingAction(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={executing}
                onClick={() => void handleConfirmMutation()}
                className={`px-4 py-2 text-sm font-medium text-white rounded-md disabled:opacity-50 ${
                  pendingAction.type === 'delete'
                    ? 'bg-red-700 hover:bg-red-800'
                    : 'bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500'
                }`}
              >
                {executing ? 'Executing...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
