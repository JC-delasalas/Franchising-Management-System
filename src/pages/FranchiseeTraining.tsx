import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, GraduationCap } from 'lucide-react';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Panel, EmptyState, ErrorState, RowsSkeleton } from '@/components/app-shell/primitives';
import { Button } from '@/components/ui/button';
import { FileTable, useMyBranches, useSharedFiles } from '@/components/franchisee-resources/resources';

/**
 * Franchisee training.
 * There is no training-module / completion table yet (LMS is out of MVP scope),
 * so this page lists reference materials from file_storage and says plainly
 * that course tracking isn't set up — no invented progress or certificates.
 */
const FranchiseeTraining = () => {
  const branches = useMyBranches();
  const brandIds = useMemo(
    () => (branches.data ? Array.from(new Set(branches.data.map((b) => b.franchise?.id).filter(Boolean) as string[])) : undefined),
    [branches.data]
  );
  const files = useSharedFiles(['operations', 'training'], brandIds);
  const loading = branches.isLoading || files.isLoading;

  return (
    <>
      <PageHeader
        title="Training"
        description="Operating procedures and reference materials for you and your branch staff."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link to="/franchisee/support-requests?topic=training">Request a training session</Link>
          </Button>
        }
      />
      <PageBody>
        <Panel
          title="Reference materials"
          description="Manuals and procedures shared by head office"
          footer="Keep a printed copy of the current operations manual at each branch."
        >
          {branches.isError || files.isError ? (
            <ErrorState onRetry={() => { branches.refetch(); files.refetch(); }} />
          ) : loading ? (
            <RowsSkeleton rows={2} />
          ) : (files.data?.length ?? 0) === 0 ? (
            <EmptyState
              compact
              icon={BookOpen}
              title="No materials shared yet"
              description="When head office shares manuals or procedures for your brands, they will be listed here."
            />
          ) : (
            <FileTable files={files.data!} />
          )}
        </Panel>

        <Panel title="Courses and completion" description="Online modules with progress tracking">
          <EmptyState
            icon={GraduationCap}
            title="No online courses yet"
            description="Course tracking hasn’t been set up for your brands. Ask head office for the next training schedule or to enrol new staff."
            action={{ label: 'Request a training session', href: '/franchisee/support-requests?topic=training' }}
          />
        </Panel>
      </PageBody>
    </>
  );
};

export default FranchiseeTraining;
