import React, { useEffect, useState } from 'react';
import { Lock, Plus, Trash2, Users } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { TrustedContact, UserProfile } from '../types/shieldly';

export function ContactsView({ user }: { user: UserProfile }) {
  const [contacts, setContacts] = useState<TrustedContact[]>([]);
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState(user.isMinor ? 'Parent / Guardian' : 'IT Administrator');
  const [organization, setOrganization] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [isTrustedAdult, setIsTrustedAdult] = useState(user.isMinor);
  const [notifyConsent, setNotifyConsent] = useState(false);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadContacts = async () => {
    try {
      const res = await apiRequest<{ contacts: TrustedContact[] }>('/api/contacts');
      setContacts(res.contacts);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadContacts();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await apiRequest('/api/contacts', {
        method: 'POST',
        body: JSON.stringify({
          name,
          relationship,
          organization,
          email,
          phone,
          isTrustedAdult,
          notifyConsent,
          notes,
        }),
      });
      setName('');
      setOrganization('');
      setEmail('');
      setPhone('');
      setNotes('');
      await loadContacts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save contact.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/api/contacts/${id}`, { method: 'DELETE' });
    await loadContacts();
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6">
        <h1 className="font-display text-2xl font-bold text-white">Trusted Circle & Organization Contacts</h1>
        <p className="mt-1 text-sm text-slate-300">
          {user.isMinor
            ? 'Keep trusted adults, parents, guardians, or school coordinators ready if you need help handling an online threat.'
            : 'Store IT administrators, security contacts, bank fraud lines, or trusted family contacts for rapid escalation.'}
        </p>

        <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-blue-500/30 bg-blue-500/10 p-3 text-xs text-blue-200">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
          <span>
            Privacy consent control: SHIELDLY never sends your private incident reports to any contact automatically
            without your explicit action.
          </span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <form onSubmit={handleAdd} className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6 lg:col-span-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-white">Add Contact</h2>
          {error && <p className="text-xs text-red-400">{error}</p>}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Jordan Patel or Campus Security Desk"
              className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Role / Relationship</label>
              <select
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
              >
                <option value="Parent / Guardian">Parent / Guardian</option>
                <option value="Trusted Adult">Trusted Adult</option>
                <option value="School / College Coordinator">School / College Coordinator</option>
                <option value="IT Administrator">IT Administrator</option>
                <option value="Security Team">Security Team</option>
                <option value="Bank / Emergency Support">Bank / Emergency Support</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Organization (optional)</label>
              <input
                type="text"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Email (optional)</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Phone (optional)</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={isTrustedAdult}
              onChange={(e) => setIsTrustedAdult(e.target.checked)}
              className="rounded border-[#1E2D4A]"
            />
            Mark as primary Trusted Adult / Escalation Contact
          </label>

          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={notifyConsent}
              onChange={(e) => setNotifyConsent(e.target.checked)}
              className="rounded border-[#1E2D4A]"
            />
            I consent to exporting incident summaries to share with this contact
          </label>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Notes (optional)</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] p-2.5 text-xs text-white focus:border-blue-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            {saving ? 'Saving...' : 'Add Trusted Contact'}
          </button>
        </form>

        <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6 lg:col-span-7">
          <div className="flex items-center gap-2 mb-4">
            <Users className="h-4 w-4 text-cyan-400" />
            <h2 className="font-display text-base font-semibold text-white">Saved Contacts ({contacts.length})</h2>
          </div>

          {contacts.length === 0 ? (
            <p className="text-sm text-slate-400">
              No contacts saved yet. Add a parent, guardian, IT administrator, or security contact on the left.
            </p>
          ) : (
            <div className="divide-y divide-[#1E2D4A]">
              {contacts.map((c) => (
                <div key={c.id} className="flex items-start justify-between gap-4 py-4 first:pt-0 last:pb-0">
                  <div>
                    <p className="text-sm font-semibold text-white">
                      {c.name}{' '}
                      {c.isTrustedAdult && (
                        <span className="text-xs font-normal text-cyan-400">· Primary Escalation</span>
                      )}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {c.relationship}
                      {c.organization ? ` · ${c.organization}` : ''}
                    </p>
                    <p className="mt-1 font-mono text-xs text-slate-300">
                      {[c.email, c.phone].filter(Boolean).join(' · ') || 'No direct email/phone listed'}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Sharing consent: {c.notifyConsent ? 'Authorized by user' : 'Manual only'}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${c.name}`}
                    onClick={() => void handleDelete(c.id)}
                    className="rounded-lg border border-[#1E2D4A] p-2 text-slate-400 hover:border-red-500/50 hover:text-red-400 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
