import { useEffect, useState } from 'react';
import { User, AtSign, Phone, MapPin, Building2, Shield } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Field, Input, Textarea } from '@/components/ui/Input';
import { LoadingScreen } from '@/components/ui/Feedback';
import { useToast } from '@/hooks/useToast';
import { getMyProfile } from '@/services/customerPortalService';
import { updateCustomer } from '@/services/customerService';
import { supabase } from '@/lib/supabase';
import type { Customer } from '@/types';

export default function CustomerProfile() {
  const { toast } = useToast();
  const [profile, setProfile] = useState<Customer | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', mobile: '', email: '', address: '' });
  const [username, setUsername] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const p = await getMyProfile();
        setProfile(p);
        if (p) {
          setForm({ name: p.customer_name, mobile: p.mobile, email: p.email ?? '', address: p.address ?? '' });
          // Fetch the auth profile to get the username
          const { data: authUser } = await supabase.auth.getUser();
          if (authUser.data?.user) {
            const { data: prof } = await supabase
              .from('profiles')
              .select('username')
              .eq('id', authUser.data.user.id)
              .maybeSingle();
            if (prof?.username) setUsername(prof.username);
          }
        }
      } catch {
        // non-fatal
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleSave = async () => {
    if (!profile) return;
    setSaving(true);
    try {
      await updateCustomer(profile.id, {
        customerName: form.name.trim(),
        mobile: form.mobile.trim(),
        email: form.email.trim(),
        address: form.address.trim(),
      });
      toast('Profile updated.', 'success');
      setProfile({ ...profile, customer_name: form.name.trim(), mobile: form.mobile.trim(), email: form.email.trim(), address: form.address.trim() });
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <AppShell role="customer"><LoadingScreen label="Loading profile…" /></AppShell>;

  return (
    <AppShell role="customer">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">My Profile</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Update your contact details.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Contact details" />
          <CardBody className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Full name"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
              <Field label="Phone number"><Input value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} /></Field>
              <Field label="Email (optional)"><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
              <Field label="Warehouse">
                <Input value={profile?.warehouse?.name ?? 'Not assigned'} disabled />
              </Field>
            </div>
            <Field label="Address">
              <Textarea rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </Field>
            <Button onClick={handleSave} loading={saving}>Save changes</Button>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Account" />
          <CardBody className="space-y-3 text-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-100 text-lg font-semibold text-teal-700 dark:bg-teal-950/50 dark:text-teal-300">
                {profile?.customer_name?.charAt(0).toUpperCase() ?? '?'}
              </div>
              <div>
                <p className="font-medium text-slate-900 dark:text-slate-100">{profile?.customer_name}</p>
                <p className="text-xs text-slate-400">{profile?.customer_code}</p>
              </div>
            </div>
            <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <p className="flex items-center gap-2 text-slate-600 dark:text-slate-300"><AtSign className="h-4 w-4 text-slate-400" />{username || '—'}</p>
              <p className="flex items-center gap-2 text-slate-600 dark:text-slate-300"><Phone className="h-4 w-4 text-slate-400" />{profile?.mobile || '—'}</p>
              <p className="flex items-center gap-2 text-slate-600 dark:text-slate-300"><Building2 className="h-4 w-4 text-slate-400" />{profile?.warehouse?.name ?? 'Not assigned'}</p>
              <p className="flex items-center gap-2 text-slate-600 dark:text-slate-300"><Shield className="h-4 w-4 text-slate-400" />Customer account</p>
            </div>
          </CardBody>
        </Card>
      </div>
    </AppShell>
  );
}
