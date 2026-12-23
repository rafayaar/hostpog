import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MessageSquarePlus } from 'lucide-react';
import { api } from '../lib/api';
import { useApp } from '../lib/store';
import { Button, Modal } from './ui';

/** Write to a visitor first. It opens their chat on the site, or waits for their next visit. */
export function MessageVisitor({ personId, name, online, size, className }: { personId: string; name: string; online?: boolean; size?: 'sm'; className?: string }) {
  const { project } = useApp();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const send = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const r = await api<{ conversationId: string }>(`/api/projects/${project.id}/persons/${personId}/messages`, { body: { body: text } });
      setOpen(false);
      setText('');
      nav(`/inbox/${r.conversationId}`);
    } catch (e: any) {
      setError(e.message || 'Could not send the message');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button size={size} className={className} icon={<MessageSquarePlus className="size-4" />} onClick={() => setOpen(true)}>
        Send message
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Message ${name}`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={busy} disabled={!text.trim()} onClick={send}>
              Send
            </Button>
          </>
        }
      >
        <textarea
          autoFocus
          rows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === 'Enter' && send()}
          placeholder="Hi! I noticed you were looking at pricing. Can I help with anything?"
          className="w-full rounded-xl bg-canvas px-3.5 py-3 text-[14px] leading-relaxed outline-none resize-none shadow-[inset_0_0_0_1px_var(--color-line)] focus:shadow-[inset_0_0_0_1px_var(--color-brand),0_0_0_3px_rgba(232,89,12,.14)]"
        />
        <p className="text-[12.5px] text-muted mt-2">
          {online
            ? 'They are on your site now, so the chat opens with your message right away.'
            : 'It shows up in the chat on your site the next time they visit, and right away if they are there now.'}
        </p>
        {error && <p className="text-[12.5px] text-bad mt-2">{error}</p>}
      </Modal>
    </>
  );
}
