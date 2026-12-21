export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const res = await fetch(path, {
    method: opts.method || (opts.body ? 'POST' : 'GET'),
    headers: opts.body ? { 'content-type': 'application/json' } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    credentials: 'same-origin',
    signal: opts.signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/api/auth')) window.dispatchEvent(new Event('hostpog:unauthorized'));
    throw new ApiError(res.status, data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export type User = { id: string; email: string; name: string; avatar_url: string | null; role: string; online?: boolean };
export type Project = { id: string; name: string; public_key: string; site_url: string | null; widget: WidgetSettings; created_at: string };

export type WidgetSettings = {
  enabled: boolean;
  brandColor: string;
  theme: 'light' | 'dark' | 'auto';
  position: 'left' | 'right';
  offsetX: number;
  offsetY: number;
  launcherStyle: 'circle' | 'pill';
  launcherLabel: string;
  launcherIcon: 'chat' | 'dots' | 'help' | 'headset' | 'wave' | 'custom';
  launcherIconUrl: string;
  launcherSize: number;
  radius: number;
  headerStyle: 'brand' | 'soft' | 'minimal';
  teamName: string;
  title: string;
  subtitle: string;
  welcomeMessage: string;
  replyTime: string;
  offlineMessage: string;
  inputPlaceholder: string;
  showAgentAvatars: boolean;
  customAvatars: string[];
  emailCapture: 'off' | 'after' | 'before';
  proactive: { enabled: boolean; message: string; delay: number };
  sound: boolean;
  showBranding: boolean;
  hideOnMobile: boolean;
  font: 'system' | 'rounded' | 'serif';
  recordSessions: boolean;
  maskAllInputs: boolean;
  autocaptureClicks: boolean;
};

export type Conversation = {
  id: string;
  project_id: string;
  person_id: string;
  session_id: string | null;
  status: 'open' | 'resolved';
  assignee_id: string | null;
  assignee_name?: string | null;
  assignee_avatar?: string | null;
  last_message_at: string;
  last_message_preview: string | null;
  last_message_sender: string | null;
  unread_agent: number;
  unread_visitor: number;
  visitor_last_read_at: string | null;
  agent_last_read_at: string | null;
  person_name: string | null;
  person_email: string | null;
  distinct_id: string;
  person_properties?: Record<string, any>;
  online?: boolean;
  created_at: string;
};

export type Message = {
  id: string;
  conversation_id: string;
  sender: 'visitor' | 'agent' | 'bot' | 'system' | 'note';
  user_id: string | null;
  body: string;
  created_at: string;
  agent_name?: string | null;
  agent_avatar?: string | null;
  url?: string | null;
};

export type Session = {
  id: string;
  person_id: string;
  started_at: string;
  last_activity: string;
  duration: number;
  entry_url: string | null;
  last_url: string | null;
  referrer: string | null;
  browser: string | null;
  os: string | null;
  device: string | null;
  screen: string | null;
  country: string | null;
  timezone: string | null;
  pageviews: number;
  event_count: number;
  clicks: number;
  has_recording: boolean;
  person_name?: string | null;
  person_email?: string | null;
  distinct_id?: string;
  has_chat?: boolean;
};

export type EventRow = {
  id: number;
  name: string;
  url: string | null;
  path: string | null;
  properties: Record<string, any>;
  ts: string;
  session_id: string | null;
  person_id: string | null;
  person_name?: string | null;
  person_email?: string | null;
  distinct_id?: string;
};
