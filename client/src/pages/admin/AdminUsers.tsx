import { useEffect, useState } from 'react';
import { Search, Users } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import type { Role } from '../../lib/types';
import { ago, dateShort, initials } from '../../lib/format';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, EmptyState, ErrorState, Input, Modal, PageHeader, Select, Skeleton } from '../../components/ui';

interface AdminUser { id: number; name: string; email: string; role: Role; isActive: boolean; isDemo: boolean; city: string | null; createdAt: string; lastLoginAt: string | null; reports: number }
type Pending = { user: AdminUser; change: { role?: Role; isActive?: boolean } } | null;

export default function AdminUsers() {
  const { user: me } = useAuth();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [pending, setPending] = useState<Pending>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { const t = setTimeout(() => setDebounced(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  const { data, error, loading, reload, setData } = useAsync(() => api<{ users: AdminUser[] }>(`/admin/users?q=${encodeURIComponent(debounced)}`), [debounced]);

  const apply = async () => {
    if (!pending) return;
    setSaving(true);
    try {
      await api(`/admin/users/${pending.user.id}`, { method: 'PATCH', body: pending.change });
      setData((d) => d && { users: d.users.map((u) => (u.id === pending.user.id ? { ...u, ...pending.change } : u)) });
      toast('success', 'Access updated', pending.user.name);
      setPending(null);
    } catch (e) { toast('error', 'Could not update user', errMsg(e)); } finally { setSaving(false); }
  };

  const describe = (p: NonNullable<Pending>) =>
    p.change.role ? (p.change.role === 'admin' ? `Give ${p.user.name} administrator access? They will be able to verify and reject reports and manage users.` : `Remove administrator access from ${p.user.name}?`)
      : p.change.isActive ? `Reactivate ${p.user.name}'s account?` : `Deactivate ${p.user.name}? They will be signed out and unable to sign in until reactivated. Their reports stay on the map.`;

  return (
    <>
      <PageHeader title="Users & access" description="Manage roles and account status. You cannot change your own access." />
      <Card className="mb-4 p-3">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-400" />
          <Input className="pl-9" placeholder="Search by name or email" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </Card>
      {error && <ErrorState message={error} onRetry={reload} />}
      <Card className="overflow-hidden">
        {loading ? <div className="space-y-2 p-5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}</div> : data?.users.length === 0 ? (
          <EmptyState icon={<Users className="size-5" />} title="No users found" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-[13px]">
              <thead><tr className="border-b border-ink-700 text-left text-xs text-ink-400"><th className="px-5 py-2.5 font-medium">User</th><th className="px-3 font-medium">Role</th><th className="px-3 font-medium">Status</th><th className="px-3 font-medium">Reports</th><th className="px-3 font-medium">Joined</th><th className="px-3 font-medium">Last sign-in</th><th className="px-5 text-right font-medium">Account</th></tr></thead>
              <tbody>
                {data?.users.map((u) => {
                  const self = u.id === me?.id;
                  const locked = self || u.isDemo;
                  return (
                    <tr key={u.id} className="border-b border-ink-700/60 last:border-0">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink-700 text-[11px] font-semibold text-ink-100">{initials(u.name)}</span>
                          <span className="min-w-0"><span className="block truncate text-ink-50">{u.name}{self && <span className="ml-1.5 text-xs text-ink-400">(you)</span>}{u.isDemo && <span className="ml-1.5 rounded bg-ink-700 px-1.5 py-px text-[10px] font-medium tracking-wide text-ink-300 uppercase">Demo</span>}</span><span className="block truncate text-xs text-ink-400">{u.email}</span></span>
                        </div>
                      </td>
                      <td className="px-3">
                        <Select className="h-8 w-32 text-[12.5px]" value={u.role} disabled={locked} title={u.isDemo ? 'Shared demo accounts cannot be changed' : undefined} aria-label={`Role for ${u.name}`}
                          onChange={(e) => setPending({ user: u, change: { role: e.target.value as Role } })}>
                          <option value="citizen">Citizen</option><option value="admin">Administrator</option>
                        </Select>
                      </td>
                      <td className="px-3">{u.isActive ? <Badge tone="green" dot>Active</Badge> : <Badge tone="gray" dot>Deactivated</Badge>}</td>
                      <td className="px-3 text-ink-200 tabular">{u.reports}</td>
                      <td className="px-3 text-ink-300">{dateShort(u.createdAt)}</td>
                      <td className="px-3 text-ink-300">{u.lastLoginAt ? ago(u.lastLoginAt) : 'Never'}</td>
                      <td className="px-5 text-right">
                        <Button size="sm" variant={u.isActive ? 'ghost' : 'secondary'} disabled={locked} title={u.isDemo ? 'Shared demo accounts cannot be changed' : undefined} onClick={() => setPending({ user: u, change: { isActive: !u.isActive } })}>
                          {u.isActive ? 'Deactivate' : 'Reactivate'}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Modal open={!!pending} onClose={() => setPending(null)} title="Confirm access change"
        footer={<><Button variant="ghost" onClick={() => setPending(null)}>Cancel</Button><Button variant={pending?.change.isActive === false ? 'danger' : 'primary'} loading={saving} onClick={apply}>Confirm</Button></>}>
        <p className="text-sm leading-relaxed text-ink-200">{pending && describe(pending)}</p>
      </Modal>
    </>
  );
}
