// hostpog widget for Scriptable (iPhone and iPad).
// The key below can only read what this widget shows. Remove it in hostpog under Phone to switch the widget off.
const HOST = '__HOST__';
const KEY = '__KEY__';
const REFRESH_MINUTES = 5; // the earliest moment iOS may refresh it; iOS decides the real one

const family = config.widgetFamily || 'medium';
const color = (light, dark) => Color.dynamic(new Color(light), new Color(dark));
const INK = color('#1c1a17', '#f7f6f3');
const MUTED = color('#78736a', '#a39e94');
const BRAND = color('#d14d07', '#ff8a4c');
const GREEN = color('#15803d', '#4ade80');
const GROUND = color('#ffffff', '#1c1a17');

const fm = FileManager.local();
const cache = fm.joinPath(fm.cacheDirectory(), 'hostpog-widget.json');

async function load() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const req = new Request(`${HOST}/api/widget?tz=${encodeURIComponent(tz)}`);
    req.headers = { Authorization: `Bearer ${KEY}` };
    req.timeoutInterval = 10;
    const data = await req.loadJSON();
    if (req.response.statusCode === 401) return { error: 'This widget key was removed. Create a new one in hostpog.' };
    if (req.response.statusCode !== 200) throw new Error('bad answer');
    data.loadedAt = Date.now();
    fm.writeString(cache, JSON.stringify(data));
    return data;
  } catch (e) {
    if (fm.fileExists(cache)) return { ...JSON.parse(fm.readString(cache)), stale: true };
    return { error: "Can't reach hostpog" };
  }
}

function text(parent, value, size, col = INK, weight = 'regular') {
  const t = parent.addText(String(value));
  const font = { regular: Font.regularSystemFont, medium: Font.mediumSystemFont, semibold: Font.semiboldSystemFont, bold: Font.boldRoundedSystemFont };
  t.font = font[weight](size);
  t.textColor = col;
  t.lineLimit = 1;
  return t;
}

const row = (parent, spacing = 6) => {
  const s = parent.addStack();
  s.centerAlignContent();
  s.spacing = spacing;
  return s;
};

const column = (parent) => {
  const s = parent.addStack();
  s.layoutVertically();
  return s;
};

// When the numbers were read. The time matters: iOS may refresh the widget late.
function asOf(parent, d) {
  const s = row(parent, 3);
  if (d.stale) text(s, 'No connection,', 10, BRAND);
  const t = s.addDate(new Date(d.loadedAt));
  t.applyTimeStyle();
  t.font = Font.regularSystemFont(10);
  t.textColor = d.stale ? BRAND : MUTED;
}

function online(parent, d, size) {
  text(parent, d.online, size, d.online ? GREEN : INK, 'bold');
  text(parent, d.online === 1 ? 'visitor online' : 'visitors online', 12, MUTED, 'medium');
}

const chatsLabel = (d) => (d.unread ? `${d.unread} unread chat${d.unread === 1 ? '' : 's'}` : 'No unread chats');

function chat(parent, c) {
  const s = column(parent);
  s.url = `${HOST}/inbox/${c.id}`;
  const top = row(s, 5);
  if (c.online) text(top, '●', 8, GREEN);
  text(top, c.name, 13, INK, 'semibold');
  top.addSpacer();
  const when = top.addDate(new Date(c.at));
  when.applyTimeStyle();
  when.font = Font.regularSystemFont(11);
  when.textColor = MUTED;
  text(s, c.text, 12, MUTED);
}

function small(w, d) {
  online(w, d, 40);
  w.addSpacer();
  text(w, chatsLabel(d), 13, d.unread ? BRAND : INK, 'semibold');
  text(w, `${d.today} visit${d.today === 1 ? '' : 's'} today`, 12, MUTED);
  asOf(w, d);
}

function medium(w, d) {
  const body = w.addStack();
  body.spacing = 16;
  const left = column(body);
  left.size = new Size(104, 0);
  online(left, d, 36);
  left.addSpacer();
  text(left, `${d.today} visit${d.today === 1 ? '' : 's'} today`, 12, MUTED);
  asOf(left, d);
  const right = column(body);
  text(right, chatsLabel(d), 13, d.unread ? BRAND : INK, 'semibold');
  right.addSpacer(8);
  if (d.chats.length) {
    d.chats.slice(0, 2).forEach((c, i) => {
      if (i) right.addSpacer(8);
      chat(right, c);
    });
  } else visitors(right, d, 3);
  right.addSpacer();
}

function visitors(parent, d, max) {
  if (!d.visitors.length) return text(parent, 'Nobody on the site right now', 12, MUTED);
  d.visitors.slice(0, max).forEach((v, i) => {
    if (i) parent.addSpacer(5);
    const s = row(parent, 5);
    text(s, '●', 8, GREEN);
    text(s, v.name, 12, INK, 'medium');
    text(s, v.page, 11, MUTED);
    s.addSpacer();
  });
}

function large(w, d) {
  const top = w.addStack();
  const left = column(top);
  online(left, d, 40);
  top.addSpacer();
  const right = column(top);
  text(right, d.today, 40, INK, 'bold');
  text(right, d.today === 1 ? 'visit today' : 'visits today', 12, MUTED, 'medium');
  w.addSpacer(14);
  text(w, chatsLabel(d), 14, d.unread ? BRAND : INK, 'semibold');
  w.addSpacer(8);
  const chats = d.chats.slice(0, 3);
  chats.forEach((c, i) => {
    if (i) w.addSpacer(8);
    chat(w, c);
  });
  if (chats.length) w.addSpacer(12);
  text(w, 'On the site now', 14, INK, 'semibold');
  w.addSpacer(6);
  visitors(w, d, chats.length > 1 ? 2 : 4);
  w.addSpacer();
  asOf(w, d);
}

function lockScreen(w, d) {
  if (family === 'accessoryInline') return w.addText(`${d.online} online, ${d.unread} unread`);
  if (family === 'accessoryCircular') {
    w.addAccessoryWidgetBackground = true;
    for (const [value, size, bold] of [[d.online, 20, true], [d.unread ? `${d.unread} new` : 'online', 10, false]]) {
      const s = w.addStack();
      s.addSpacer();
      const t = s.addText(String(value));
      t.font = bold ? Font.boldRoundedSystemFont(size) : Font.mediumSystemFont(size);
      s.addSpacer();
    }
    return;
  }
  const line = (value, font) => {
    const t = w.addText(value);
    t.font = font;
    t.lineLimit = 1;
  };
  line(`${d.online} online, ${d.today} today`, Font.semiboldSystemFont(14));
  line(chatsLabel(d), Font.regularSystemFont(13));
  if (d.chats[0]) line(`${d.chats[0].name}: ${d.chats[0].text}`, Font.regularSystemFont(12));
}

async function build() {
  const d = await load();
  const w = new ListWidget();
  const lock = family.startsWith('accessory');
  if (!lock) w.backgroundColor = GROUND;
  w.url = `${HOST}/inbox`;
  w.refreshAfterDate = new Date(Date.now() + REFRESH_MINUTES * 60_000);
  if (d.error) {
    const t = w.addText(d.error);
    t.font = Font.mediumSystemFont(lock ? 11 : 13);
    if (!lock) t.textColor = MUTED;
  } else if (lock) lockScreen(w, d);
  else if (family === 'small') small(w, d);
  else if (family === 'medium') medium(w, d);
  else large(w, d);
  return w;
}

const widget = await build();
if (config.runsInWidget || config.runsInAccessoryWidget) Script.setWidget(widget);
else await widget.presentMedium();
Script.complete();
