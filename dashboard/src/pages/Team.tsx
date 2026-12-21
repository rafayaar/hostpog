import { useState } from 'react';
import { Trash2, UserPlus } from 'lucide-react';
import { api } from '../lib/api';
import { useApp } from '../lib/store';
import { Avatar } from '../components/Avatar';
import { Badge, Button, Card, Field, Input, Modal, PageHeader, Segmented } from '../components/ui';

export default function Team() {
  const { team, reloadTeam, user, onlineAgents } = useApp();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'agent' });
  const [error, setError] = useState('');
  const canManage = user.role === 'owner' || user.role === 'admin';

  return (
    <div className="max-w-[880px] mx-auto px-4 py-5 sm:px-8 sm:py-8">
      <PageHeader
        title="Team"
        sub="Everyone here can answer chats and see analytics. Teammates with the dashboard open show as online in the widget."
        right={canManage && <Button variant="primary" icon={<UserPlus className="size-4" />} onClick={() => setOpen(true)}>Add teammate</Button>}
      />
      <Card className="overflow-hidden">
        {team.map((t) => (
          <div key={t.id} className="flex items-center gap-3 px-4 sm:px-5 py-3.5 border-b border-line-2 last:border-0">
            <Avatar name={t.name} src={t.avatar_url} size={36} online={onlineAgents.includes(t.id)} />
            <div className="flex-1 min-w-0">
              <div className="text-[13.5px] font-medium flex items-center gap-2">
                {t.name} {t.id === user.id && <span className="text-muted font-normal">(you)</span>}
              </div>
              <div className="text-[12.5px] text-muted truncate">{t.email}</div>
            </div>
            <Badge tone={t.role === 'owner' ? 'brand' : 'neutral'} className="capitalize">
              {t.role}
            </Badge>
            <span className="max-sm:hidden text-[12px] w-16 text-right">{onlineAgents.includes(t.id) ? <span className="text-ok">Online</span> : <span className="text-faint">Offline</span>}</span>
            {canManage && t.role !== 'owner' && t.id !== user.id ? (
              <Button
                variant="ghost"
                size="sm"
                icon={<Trash2 className="size-3.5" />}
                onClick={async () => {
                  if (!confirm(`Remove ${t.name} from the team?`)) return;
                  await api(`/api/team/${t.id}`, { method: 'DELETE' });
                  reloadTeam();
                }}
              />
            ) : (
              <span className="w-7" />
            )}
          </div>
        ))}
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Add a teammate"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={async () => {
                setError('');
                try {
                  await api('/api/team', { body: form });
                  reloadTeam();
                  setOpen(false);
                  setForm({ name: '', email: '', password: '', role: 'agent' });
                } catch (e: any) {
                  setError(e.message);
                }
              }}
            >
              Add teammate
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Name">
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus />
          </Field>
          <Field label="Email">
            <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Field label="Temporary password" hint="Share it with them privately. They can change it under Account settings.">
            <Input type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </Field>
          <Field label="Role">
            <Segmented value={form.role} onChange={(v) => setForm({ ...form, role: v })} options={[{ value: 'agent', label: 'Agent' }, { value: 'admin', label: 'Admin' }]} />
          </Field>
          {error && <div className="text-[13px] text-bad">{error}</div>}
        </div>
      </Modal>
    </div>
  );
}
