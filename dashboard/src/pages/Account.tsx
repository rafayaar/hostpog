import { useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../lib/store';
import { Avatar } from '../components/Avatar';
import { Button, Card, CardHeader, Field, Input, PageHeader } from '../components/ui';

export default function Account() {
  const { user, setUser, reloadTeam } = useApp();
  const [name, setName] = useState(user.name);
  const [avatar, setAvatar] = useState(user.avatar_url || '');
  const [pw, setPw] = useState({ currentPassword: '', password: '' });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  return (
    <div className="max-w-[680px] mx-auto px-4 py-5 sm:px-8 sm:py-8">
      <PageHeader title="Account settings" />
      <Card className="mb-4">
        <CardHeader title="Profile" sub="Visitors see your first name and photo when you reply." />
        <div className="px-5 pb-5 space-y-4">
          <div className="flex items-center gap-4">
            <Avatar name={name || user.name} src={avatar || null} size={56} />
            <div className="flex-1">
              <Field label="Photo URL">
                <Input value={avatar} onChange={(e) => setAvatar(e.target.value)} placeholder="https://…/me.jpg" />
              </Field>
            </div>
          </div>
          <Field label="Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <div className="flex items-center justify-end gap-3">
            {msg && <span className="text-[12.5px] text-ok">{msg}</span>}
            <Button
              variant="primary"
              onClick={async () => {
                const d = await api('/api/me', { method: 'PATCH', body: { name, avatar_url: avatar } });
                setUser(d.user);
                reloadTeam();
                setMsg('Saved');
                setTimeout(() => setMsg(''), 2000);
              }}
            >
              Save profile
            </Button>
          </div>
        </div>
      </Card>
      <Card>
        <CardHeader title="Password" />
        <div className="px-5 pb-5 space-y-4">
          <Field label="Current password">
            <Input type="password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} />
          </Field>
          <Field label="New password" hint="At least 8 characters.">
            <Input type="password" value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} />
          </Field>
          <div className="flex items-center justify-end gap-3">
            {err && <span className="text-[12.5px] text-bad">{err}</span>}
            <Button
              variant="dark"
              disabled={!pw.password}
              onClick={async () => {
                setErr('');
                try {
                  await api('/api/me', { method: 'PATCH', body: pw });
                  setPw({ currentPassword: '', password: '' });
                  setMsg('Password changed');
                } catch (e: any) {
                  setErr(e.message);
                }
              }}
            >
              Change password
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
