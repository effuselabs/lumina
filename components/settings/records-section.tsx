'use client';

import { Button } from '@/components/ui/button';
import { downloadSalon } from '@/lib/settings/settings-client';
import { Download } from 'lucide-react';
import Link from 'next/link';
import { SaveStatus, Section, useSave } from './section';

/**
 * Everything the salon has put in, to take away (#287), and where to bring a
 * client list in (#248). The owner's, like the records.
 */
export function RecordsSection({
  businessId,
  businessSlug,
}: {
  businessId: string;
  businessSlug: string;
}) {
  const { state, run } = useSave();

  const download = () =>
    run(async () => {
      const url = URL.createObjectURL(await downloadSalon(businessId));
      const link = document.createElement('a');
      link.href = url;
      link.download = `${businessSlug}-${new Date().toLocaleDateString('en-CA')}.zip`;
      link.click();
      // Safari reads it after the click has returned.
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    });

  return (
    <Section
      title="Your records"
      description="Everything in Lumina, in files a spreadsheet opens: clients, visits past and to come, sales, services, products and staff. They hold clients’ private details, so keep them somewhere safe."
      aside={state.kind === 'failed' && <SaveStatus state={state} />}
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <Button
          variant="outline"
          onClick={download}
          disabled={state.kind === 'saving'}
        >
          <Download className="size-4" aria-hidden="true" />
          {state.kind === 'saving' ? 'Gathering…' : 'Download everything'}
        </Button>
        <Link
          href={`/dashboard/${businessSlug}/clients/import`}
          className="text-ink-strong decoration-line-strong hover:decoration-ink-strong text-sm underline underline-offset-4 pointer-coarse:py-3"
        >
          Bring in a client list
        </Link>
      </div>
    </Section>
  );
}
