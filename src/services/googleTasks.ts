import type { GoogleTaskItem, GoogleTaskList } from '../types';
import { toGoogleTaskDueRfc3339 } from '../utils/workspaceHelpers';

const TASKS_API_BASE = 'https://tasks.googleapis.com/tasks/v1';

export async function listGoogleTaskLists(accessToken: string): Promise<GoogleTaskList[]> {
  const res = await fetch(`${TASKS_API_BASE}/users/@me/lists?maxResults=20`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Tasks API error (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await res.json()) as { items?: GoogleTaskList[] };
  return Array.isArray(data.items) ? data.items : [];
}

export async function listGoogleTasks(
  accessToken: string,
  taskListId = '@default'
): Promise<GoogleTaskItem[]> {
  const params = new URLSearchParams({
    showCompleted: 'true',
    showHidden: 'false',
    maxResults: '50',
  });

  const res = await fetch(
    `${TASKS_API_BASE}/lists/${encodeURIComponent(taskListId)}/tasks?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Unable to fetch Google Tasks (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await res.json()) as { items?: GoogleTaskItem[] };
  return Array.isArray(data.items) ? data.items : [];
}

export async function createGoogleTask(
  accessToken: string,
  taskListId: string,
  input: { title: string; notes?: string; dueLocal?: string }
): Promise<GoogleTaskItem> {
  const payload: Record<string, string> = {
    title: input.title.trim(),
  };
  if (input.notes?.trim()) {
    payload.notes = input.notes.trim();
  }
  const due = input.dueLocal ? toGoogleTaskDueRfc3339(input.dueLocal) : undefined;
  if (due) {
    payload.due = due;
  }

  const res = await fetch(`${TASKS_API_BASE}/lists/${encodeURIComponent(taskListId)}/tasks`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to create Google Task (${res.status}): ${errText.slice(0, 200)}`);
  }

  return (await res.json()) as GoogleTaskItem;
}

export async function updateGoogleTaskStatus(
  accessToken: string,
  taskListId: string,
  taskId: string,
  status: 'needsAction' | 'completed'
): Promise<GoogleTaskItem> {
  const body =
    status === 'completed'
      ? { status: 'completed', completed: new Date().toISOString() }
      : { status: 'needsAction', completed: null };

  const res = await fetch(
    `${TASKS_API_BASE}/lists/${encodeURIComponent(taskListId)}/tasks/${encodeURIComponent(taskId)}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to update Google Task (${res.status}): ${errText.slice(0, 200)}`);
  }

  return (await res.json()) as GoogleTaskItem;
}

export async function deleteGoogleTask(
  accessToken: string,
  taskListId: string,
  taskId: string
): Promise<void> {
  const res = await fetch(
    `${TASKS_API_BASE}/lists/${encodeURIComponent(taskListId)}/tasks/${encodeURIComponent(taskId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to delete Google Task (${res.status}): ${errText.slice(0, 200)}`);
  }
}
