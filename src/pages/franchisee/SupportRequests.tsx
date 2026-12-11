import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Mail, Phone } from 'lucide-react';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Panel, EmptyState, ErrorState, RowsSkeleton } from '@/components/app-shell/primitives';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useMyBranches } from '@/components/franchisee-resources/resources';

/**
 * Franchisee → head office requests.
 * There is no support-ticket table yet, so a request is composed here and sent
 * by email to the brand's head-office contact (franchises.contact_email).
 * Nothing is stored or tracked in FranchiseHub — the page says so plainly.
 */

const TOPICS: { value: string; label: string }[] = [
  { value: 'sales', label: 'Sales reports' },
  { value: 'billing', label: 'Fees and billing' },
  { value: 'orders', label: 'Supply orders and deliveries' },
  { value: 'marketing', label: 'Marketing materials' },
  { value: 'training', label: 'Training' },
  { value: 'documents', label: 'Documents and copies' },
  { value: 'contract', label: 'Contract and package' },
  { value: 'other', label: 'Something else' },
];

const SupportRequests = () => {
  const [params] = useSearchParams();
  const branches = useMyBranches();
  const [branchId, setBranchId] = useState('');
  const [topic, setTopic] = useState(TOPICS.some((t) => t.value === params.get('topic')) ? params.get('topic')! : '');
  const [subject, setSubject] = useState(params.get('subject') ?? '');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const refs = { branch: useRef<HTMLButtonElement>(null), topic: useRef<HTMLButtonElement>(null), subject: useRef<HTMLInputElement>(null), message: useRef<HTMLTextAreaElement>(null) };

  useEffect(() => {
    if (!branchId && branches.data?.length === 1) setBranchId(branches.data[0].id);
  }, [branches.data, branchId]);

  const branch = branches.data?.find((b) => b.id === branchId);
  const contacts = useMemo(() => {
    const m = new Map<string, { name: string; email: string | null; phone: string | null; branches: string[] }>();
    for (const b of branches.data ?? []) {
      if (!b.franchise) continue;
      const e = m.get(b.franchise.id) ?? { name: b.franchise.name, email: b.franchise.contact_email, phone: b.franchise.contact_phone, branches: [] };
      e.branches.push(b.name);
      m.set(b.franchise.id, e);
    }
    return Array.from(m.values());
  }, [branches.data]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!branchId) next.branch = 'Choose the branch this is about.';
    if (!topic) next.topic = 'Choose a topic.';
    if (!subject.trim()) next.subject = 'Add a short subject.';
    if (!message.trim()) next.message = 'Describe what you need.';
    setErrors(next);
    const first = (['branch', 'topic', 'subject', 'message'] as const).find((k) => next[k]);
    if (first) {
      refs[first].current?.focus();
      return;
    }
    const to = branch?.franchise?.contact_email ?? '';
    const topicLabel = TOPICS.find((t) => t.value === topic)?.label ?? topic;
    const subj = `[${branch?.location_code ?? branch?.name ?? 'Branch'}] ${topicLabel}: ${subject.trim()}`;
    const body = `Branch: ${branch?.name ?? ''}${branch?.location_code ? ` (${branch.location_code})` : ''}\nTopic: ${topicLabel}\n\n${message.trim()}\n`;
    window.location.href = `mailto:${to}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}`;
  };

  const errId = (k: string) => (errors[k] ? `${k}-error` : undefined);
  const FieldError = ({ k }: { k: string }) =>
    errors[k] ? (
      <p id={`${k}-error`} className="text-xs text-destructive">
        {errors[k]}
      </p>
    ) : null;

  return (
    <>
      <PageHeader title="Support requests" description="Ask head office for help with sales, fees, orders, materials or your contract." />
      <PageBody>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <Panel
            title="New request"
            description="Opens a pre-filled email to your brand's head office"
            footer="Requests are sent by email and answered by head office directly. They are not tracked in FranchiseHub yet."
          >
            {branches.isError ? (
              <ErrorState onRetry={() => branches.refetch()} />
            ) : branches.isLoading ? (
              <RowsSkeleton rows={4} />
            ) : (branches.data?.length ?? 0) === 0 ? (
              <EmptyState compact title="No branches linked to your account" description="Use the contact details on this page to reach head office." />
            ) : (
              <form onSubmit={submit} noValidate className="max-w-[720px] space-y-5 p-4">
                <div className="grid gap-5 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="branch">Branch</Label>
                    <Select value={branchId} onValueChange={(v) => { setBranchId(v); setErrors((e) => ({ ...e, branch: '' })); }}>
                      <SelectTrigger id="branch" ref={refs.branch} aria-invalid={!!errors.branch} aria-describedby={errId('branch')}>
                        <SelectValue placeholder="Choose a branch" />
                      </SelectTrigger>
                      <SelectContent>
                        {branches.data!.map((b) => (
                          <SelectItem key={b.id} value={b.id}>
                            {b.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError k="branch" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="topic">Topic</Label>
                    <Select value={topic} onValueChange={(v) => { setTopic(v); setErrors((e) => ({ ...e, topic: '' })); }}>
                      <SelectTrigger id="topic" ref={refs.topic} aria-invalid={!!errors.topic} aria-describedby={errId('topic')}>
                        <SelectValue placeholder="Choose a topic" />
                      </SelectTrigger>
                      <SelectContent>
                        {TOPICS.map((t) => (
                          <SelectItem key={t.value} value={t.value}>
                            {t.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError k="topic" />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="subject">Subject</Label>
                  <Input
                    id="subject"
                    ref={refs.subject}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="For example: Delivery for order arrived incomplete"
                    aria-invalid={!!errors.subject}
                    aria-describedby={errId('subject')}
                  />
                  <FieldError k="subject" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="message">Details</Label>
                  <Textarea
                    id="message"
                    ref={refs.message}
                    rows={6}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    aria-invalid={!!errors.message}
                    aria-describedby={['message-help', errId('message')].filter(Boolean).join(' ')}
                  />
                  <p id="message-help" className="text-xs text-muted-foreground">
                    Include dates, order or report numbers, and amounts if relevant. Attach photos or receipts in your email app.
                  </p>
                  <FieldError k="message" />
                </div>
                {branch && !branch.franchise?.contact_email && (
                  <p className="text-xs text-muted-foreground">
                    No head-office email is set for this brand yet, so you will need to add the recipient in your email app.
                  </p>
                )}
                <Button type="submit">Write email to head office</Button>
              </form>
            )}
          </Panel>

          <Panel title="Head office contacts" description="By brand">
            {branches.isLoading ? (
              <RowsSkeleton rows={2} />
            ) : contacts.length === 0 ? (
              <p className="px-4 py-6 text-sm text-muted-foreground">No brand contacts available.</p>
            ) : (
              <ul className="divide-y">
                {contacts.map((c) => (
                  <li key={c.name} className="space-y-1.5 px-4 py-3 text-sm">
                    <p className="font-medium">{c.name}</p>
                    <p className="text-xs text-muted-foreground">{c.branches.join(', ')}</p>
                    {c.email ? (
                      <a href={`mailto:${c.email}`} className="flex items-center gap-2 text-foreground hover:underline">
                        <Mail className="size-3.5 text-muted-foreground" aria-hidden="true" />
                        {c.email}
                      </a>
                    ) : (
                      <p className="text-muted-foreground">Email —</p>
                    )}
                    {c.phone && (
                      <a href={`tel:${c.phone}`} className="flex items-center gap-2 text-foreground hover:underline">
                        <Phone className="size-3.5 text-muted-foreground" aria-hidden="true" />
                        {c.phone}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </PageBody>
    </>
  );
};

export default SupportRequests;
