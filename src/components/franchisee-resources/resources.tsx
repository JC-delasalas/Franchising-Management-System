import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FileImage, FileText, FileVideo, File as FileIcon } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { date, dateTime } from '@/lib/format';

/**
 * Shared data + presentation for franchisee resource pages
 * (training, marketing materials, contract & package, support).
 * Data comes from franchise_locations / franchises / file_storage; RLS scopes
 * franchisees to their own branches, and to files that are network-wide or theirs.
 */

export interface BranchRow {
  id: string;
  name: string;
  location_code: string | null;
  city: string | null;
  status: string;
  opening_date: string | null;
  franchise: {
    id: string;
    name: string;
    royalty_rate: number | null;
    marketing_fee_rate: number | null;
    franchise_fee: number | null;
    territory: string | null;
    support_provided: string[] | null;
    contact_email: string | null;
    contact_phone: string | null;
  } | null;
}

export interface FileRow {
  id: string;
  filename: string;
  original_filename: string | null;
  file_size: number | null;
  mime_type: string | null;
  category: string | null;
  description: string | null;
  version: number;
  franchise_id: string | null;
  updated_at: string;
  franchise: { name: string } | null;
}

export function useMyBranches() {
  return useQuery({
    queryKey: ['resources', 'branches'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('franchise_locations')
        .select(
          'id, name, location_code, city, status, opening_date, franchise:franchises(id, name, royalty_rate, marketing_fee_rate, franchise_fee, territory, support_provided, contact_email, contact_phone)'
        )
        .order('name');
      if (error) throw error;
      return (data ?? []) as unknown as BranchRow[];
    },
  });
}

/** Files shared by head office in the given categories, limited to network-wide files and the user's brands. */
export function useSharedFiles(categories: string[], brandIds: string[] | undefined) {
  return useQuery({
    queryKey: ['resources', 'files', categories, brandIds],
    enabled: brandIds !== undefined,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('file_storage')
        .select('id, filename, original_filename, file_size, mime_type, category, description, version, franchise_id, updated_at, franchise:franchises(name)')
        .eq('is_active', true)
        .in('category', categories)
        .order('updated_at', { ascending: false });
      if (error) throw error;
      const rows = (data ?? []) as unknown as FileRow[];
      const mine = new Set(brandIds);
      return rows.filter((f) => !f.franchise_id || mine.has(f.franchise_id));
    },
  });
}

export const fileSize = (bytes: number | null) => {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const fileKind = (mime: string | null, name: string) => {
  const ext = name.split('.').pop()?.toUpperCase() ?? '';
  if (mime?.startsWith('image/')) return { label: ext || 'Image', Icon: FileImage };
  if (mime?.startsWith('video/')) return { label: ext || 'Video', Icon: FileVideo };
  if (mime === 'application/pdf') return { label: 'PDF', Icon: FileText };
  return { label: ext || 'File', Icon: FileIcon };
};

const displayName = (f: FileRow) => (f.original_filename ?? f.filename).replace(/\.[a-z0-9]+$/i, '');

/**
 * Files are listed from the database; the binaries are distributed by head office.
 * Until storage download is wired up, the row action asks head office for a copy
 * through the support page instead of offering a download that would fail.
 */
export const FileTable: React.FC<{ files: FileRow[]; showBrand?: boolean }> = ({ files, showBrand = true }) => (
  <Table>
    <TableHeader>
      <TableRow>
        <TableHead>File</TableHead>
        {showBrand && <TableHead className="hidden md:table-cell">Brand</TableHead>}
        <TableHead className="hidden sm:table-cell">Type</TableHead>
        <TableHead className="hidden sm:table-cell text-right">Size</TableHead>
        <TableHead className="hidden lg:table-cell">Updated</TableHead>
        <TableHead className="text-right">
          <span className="sr-only">Actions</span>
        </TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {files.map((f) => {
        const kind = fileKind(f.mime_type, f.original_filename ?? f.filename);
        const name = displayName(f);
        return (
          <TableRow key={f.id}>
            <TableCell>
              <div className="flex items-start gap-3">
                <kind.Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-medium">
                    {name}
                    {f.version > 1 && <span className="ml-1.5 text-xs font-normal text-muted-foreground">v{f.version}</span>}
                  </p>
                  {f.description && <p className="mt-0.5 text-xs text-muted-foreground">{f.description}</p>}
                </div>
              </div>
            </TableCell>
            {showBrand && (
              <TableCell className="hidden text-muted-foreground md:table-cell">{f.franchise?.name ?? 'All brands'}</TableCell>
            )}
            <TableCell className="hidden text-muted-foreground sm:table-cell">{kind.label}</TableCell>
            <TableCell className="num hidden text-right text-muted-foreground sm:table-cell">{fileSize(f.file_size)}</TableCell>
            <TableCell className="hidden whitespace-nowrap text-muted-foreground lg:table-cell" title={dateTime(f.updated_at)}>
              {date(f.updated_at)}
            </TableCell>
            <TableCell className="text-right">
              <Button asChild size="sm" variant="outline">
                <Link to={`/franchisee/support-requests?topic=documents&subject=${encodeURIComponent(`Copy of ${name}`)}`}>
                  Request a copy
                </Link>
              </Button>
            </TableCell>
          </TableRow>
        );
      })}
    </TableBody>
  </Table>
);
