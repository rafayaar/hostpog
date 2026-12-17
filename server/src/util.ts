export function parseUA(ua = '') {
  let browser = 'Other';
  if (/Edg\//.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/.test(ua)) browser = 'Opera';
  else if (/Firefox\//.test(ua)) browser = 'Firefox';
  else if (/Chrome\//.test(ua)) browser = 'Chrome';
  else if (/Safari\//.test(ua)) browser = 'Safari';

  let os = 'Other';
  if (/iPhone|iPad|iPod/.test(ua)) os = 'iOS';
  else if (/Android/.test(ua)) os = 'Android';
  else if (/Mac OS X/.test(ua)) os = 'macOS';
  else if (/Windows/.test(ua)) os = 'Windows';
  else if (/Linux/.test(ua)) os = 'Linux';

  const device = /iPad|Tablet/.test(ua) ? 'Tablet' : /Mobi|iPhone|Android/.test(ua) ? 'Mobile' : 'Desktop';
  return { browser, os, device };
}

export function pathOf(url?: string | null) {
  if (!url) return null;
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

export const defaultWidget = {
  enabled: true,
  brandColor: '#E8590C',
  theme: 'light' as 'light' | 'dark' | 'auto',
  position: 'right' as 'left' | 'right',
  offsetX: 24,
  offsetY: 24,
  launcherStyle: 'circle' as 'circle' | 'pill',
  launcherLabel: 'Chat with us',
  launcherIcon: 'chat' as 'chat' | 'dots' | 'help' | 'headset' | 'wave' | 'custom',
  launcherIconUrl: '',
  launcherSize: 60,
  radius: 18,
  headerStyle: 'brand' as 'brand' | 'soft' | 'minimal',
  teamName: 'Support',
  title: 'Hi there 👋',
  subtitle: 'Ask us anything. We usually reply in a few minutes.',
  welcomeMessage: 'Hey! How can we help you today?',
  replyTime: 'Usually replies in a few minutes',
  offlineMessage: "We're away right now, but leave a message and we'll reply by email.",
  inputPlaceholder: 'Write a message…',
  showAgentAvatars: true,
  customAvatars: [] as string[],
  emailCapture: 'after' as 'off' | 'after' | 'before',
  proactive: { enabled: false, message: 'Have a question? We are right here.', delay: 8 },
  sound: true,
  showBranding: true,
  hideOnMobile: false,
  font: 'system' as 'system' | 'rounded' | 'serif',
  recordSessions: true,
  maskAllInputs: true,
  autocaptureClicks: true,
};

export type WidgetSettings = typeof defaultWidget;

export function mergeWidget(stored: any): WidgetSettings {
  return {
    ...defaultWidget,
    ...(stored || {}),
    proactive: { ...defaultWidget.proactive, ...(stored?.proactive || {}) },
  };
}

export function clampStr(v: unknown, max = 2000) {
  if (typeof v !== 'string') return null;
  return v.slice(0, max);
}
