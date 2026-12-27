'use client';

import { Button } from '@/components/ui/button';
import { fieldBase, fieldTone } from '@/components/ui/field-styles';
import {
  type ClientImportPlan,
  ClientRequestError,
  importClientList,
} from '@/lib/clients/clients-client';
import {
  IMPORT_FIELDS,
  IMPORT_FIELD_NAMES,
  type ImportField,
} from '@/lib/clients/import-columns';
import { cn } from '@/lib/utils';
import { FileUp } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

const count = (many: number, one = 'client', more = 'clients') =>
  `${many.toLocaleString('en-US')} ${many === 1 ? one : more}`;

/** The file's words, whichever way the other system saved them. */
async function textOf(file: File): Promise<string> {
  const bytes = await file.arrayBuffer();
  const [first, second] = new Uint8Array(bytes.slice(0, 2));
  if (first === 0xff && second === 0xfe)
    return new TextDecoder('utf-16le').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    // Excel's older "CSV" isn't UTF-8: read as if it were, Zoë loses her ë.
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

type Stage =
  | { at: 'choose' }
  | { at: 'check'; name: string; file: string; plan: ClientImportPlan }
  | { at: 'done'; added: number };

/**
 * Bringing a client list in (#248): choose the file, see who comes in and
 * who doesn't, then say so. Nothing is saved until then.
 */
export function ClientImport({
  businessId,
  clientsHref,
}: {
  businessId: string;
  clientsHref: string;
}) {
  const [stage, setStage] = useState<Stage>({ at: 'choose' });
  const [doing, setDoing] = useState<'reading' | 'adding' | null>(null);
  const busy = doing !== null;
  const [failure, setFailure] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const latest = useRef(0);

  // Each step starts at its heading, which a screen reader announces.
  useEffect(() => {
    if (stage.at !== 'choose') heading.current?.focus();
  }, [stage.at]);

  const attempt = async (
    what: 'reading' | 'adding',
    work: () => Promise<void>
  ) => {
    setDoing(what);
    setFailure(null);
    try {
      await work();
    } catch (error) {
      setFailure(
        error instanceof ClientRequestError
          ? error.userMessage
          : 'That file couldn’t be read. Save it as CSV and try again.'
      );
    } finally {
      setDoing(null);
    }
  };

  const choose = (chosen: File | undefined) =>
    chosen &&
    attempt('reading', async () => {
      if (/\.(xlsx?|numbers|ods|pdf)$/i.test(chosen.name)) {
        throw new ClientRequestError(
          `“${chosen.name}” isn’t a CSV file. Open it in your spreadsheet, save it as CSV, and choose that.`
        );
      }
      const file = await textOf(chosen);
      const { plan } = await importClientList(businessId, { file });
      setStage({ at: 'check', name: chosen.name, file, plan });
    });

  const move = (index: number, field: ImportField | null) => {
    if (stage.at !== 'check') return;
    const { file, name, plan } = stage;
    const columns = plan.columns.map((column, each) =>
      each === index ? { ...column, field } : column
    );
    // The choice shows at once; the counts follow, and only the newest may.
    setStage({ ...stage, plan: { ...plan, columns } });
    const turn = ++latest.current;
    void attempt('reading', async () => {
      const next = await importClientList(businessId, {
        file,
        columns: columns.map(column => column.field),
      });
      if (turn === latest.current)
        setStage({ at: 'check', name, file, plan: next.plan });
    });
  };

  const confirm = () =>
    stage.at === 'check' &&
    attempt('adding', async () => {
      const { added } = await importClientList(businessId, {
        file: stage.file,
        columns: stage.plan.columns.map(column => column.field),
        confirm: true,
      });
      setStage({ at: 'done', added: added ?? 0 });
    });

  return (
    <div className="mx-auto max-w-3xl">
      <header className="mb-8">
        <Link
          href={clientsHref}
          className="text-ink-soft hover:text-ink-strong text-sm underline underline-offset-4 pointer-coarse:inline-block pointer-coarse:py-3"
        >
          Clients
        </Link>
        <h1 className="font-display text-ink-strong mt-1 text-3xl leading-tight font-normal">
          Bring in a client list
        </h1>
      </header>

      {failure && (
        <p
          role="alert"
          className="border-line-error bg-tint-error text-ink-error mb-6 rounded-lg border px-4 py-3 text-sm"
        >
          {failure}
        </p>
      )}

      {stage.at === 'choose' && (
        <div className="space-y-6">
          <p className="text-ink max-w-prose">
            Export your clients from the system you use now, as a CSV file. You
            see who will be added before anything is saved, and nobody already
            in your book is changed.
          </p>
          <div
            onDragOver={event => event.preventDefault()}
            onDrop={event => {
              event.preventDefault();
              void choose(event.dataTransfer.files[0]);
            }}
            className="border-line-strong flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-10 text-center"
          >
            <input
              ref={picker}
              id="client-list"
              type="file"
              accept=".csv,.tsv,.txt,text/csv"
              aria-label="Client list, as a CSV file"
              className="sr-only"
              tabIndex={-1}
              onChange={event => {
                void choose(event.target.files?.[0]);
                // The same file again, once put right, is a change too.
                event.target.value = '';
              }}
            />
            <Button disabled={busy} onClick={() => picker.current?.click()}>
              <FileUp className="size-4" aria-hidden="true" />
              {busy ? 'Reading…' : 'Choose a file'}
            </Button>
            <p className="text-ink-soft text-sm">
              Up to 10,000 clients. The first line names the columns.
            </p>
          </div>
        </div>
      )}

      {stage.at === 'check' && (
        <div className="flex flex-col gap-10" aria-busy={busy}>
          <section aria-labelledby="import-check">
            <h2
              id="import-check"
              ref={heading}
              tabIndex={-1}
              className="text-ink-strong text-xl font-semibold outline-hidden"
            >
              {stage.plan.adding > 0
                ? `${count(stage.plan.adding)} will be added`
                : 'Nobody to add'}
            </h2>
            <p role="status" className="text-ink-soft mt-1 text-sm">
              From {stage.name}.
              {stage.plan.skipped.count > 0 &&
                ` ${count(stage.plan.skipped.count, 'line is', 'lines are')} skipped.`}{' '}
              {stage.plan.adding > 0 &&
                (stage.plan.agreed > 0
                  ? `${count(stage.plan.agreed)} said yes to offers.`
                  : 'Nobody will be sent offers: the file doesn’t say who agreed to them.')}
            </p>
            {stage.plan.examples.length > 0 && (
              <ul className="divide-line border-line mt-4 divide-y border-y text-sm">
                {stage.plan.examples.map((each, index) => (
                  <li
                    key={index}
                    className="flex flex-wrap gap-x-6 gap-y-0.5 py-2.5"
                  >
                    <span className="text-ink-strong basis-full font-medium sm:basis-48">
                      {each.name}
                    </span>
                    <span className="text-ink-soft tabular-nums">
                      {each.phone ?? 'No phone'}
                    </span>
                    <span className="text-ink-soft break-all">
                      {each.email ?? 'No email'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {stage.plan.adding > stage.plan.examples.length && (
              <p className="text-ink-soft mt-2 text-sm">
                And{' '}
                {count(
                  stage.plan.adding - stage.plan.examples.length,
                  'more',
                  'more'
                )}
                .
              </p>
            )}
            <div className="mt-5 flex flex-wrap gap-2">
              <Button
                disabled={busy || stage.plan.adding === 0}
                onClick={confirm}
              >
                {doing === 'adding'
                  ? 'Adding…'
                  : `Add ${count(stage.plan.adding)}`}
              </Button>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => setStage({ at: 'choose' })}
              >
                Choose another file
              </Button>
            </div>
          </section>

          <section aria-labelledby="import-columns">
            <h2
              id="import-columns"
              className="text-ink-strong text-lg font-semibold"
            >
              What goes where
            </h2>
            <p className="text-ink-soft mt-1 text-sm">
              If a column went to the wrong place, change it here. The numbers
              above follow.
            </p>
            <ul className="divide-line border-line mt-4 divide-y border-y">
              {stage.plan.columns.map((column, index) => (
                <li
                  key={index}
                  className="grid gap-x-6 gap-y-2 py-3 sm:grid-cols-[1fr_16rem] sm:items-center"
                >
                  <label htmlFor={`column-${index}`} className="min-w-0">
                    <span className="text-ink-strong block truncate text-sm font-medium">
                      {column.heading}
                    </span>
                    <span className="text-ink-soft block truncate text-sm">
                      {column.example || 'Empty'}
                    </span>
                  </label>
                  <select
                    id={`column-${index}`}
                    value={column.field ?? ''}
                    onChange={event =>
                      move(index, (event.target.value || null) as ImportField)
                    }
                    className={cn(
                      fieldBase,
                      fieldTone.default,
                      'h-10 px-3 pointer-coarse:h-11',
                      !column.field && 'text-ink-muted'
                    )}
                  >
                    <option value="">Leave out</option>
                    {IMPORT_FIELD_NAMES.map(field => (
                      <option key={field} value={field}>
                        {IMPORT_FIELDS[field]}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          </section>

          <Remarks
            id="import-trimmed"
            title="Coming in without everything"
            remarks={stage.plan.trimmed}
          />
          <Remarks
            id="import-skipped"
            title="Skipped"
            remarks={stage.plan.skipped}
          />
        </div>
      )}

      {stage.at === 'done' && (
        <section aria-labelledby="import-done">
          <h2
            id="import-done"
            ref={heading}
            tabIndex={-1}
            className="text-ink-strong text-xl font-semibold outline-hidden"
          >
            {count(stage.added)} added
          </h2>
          <p className="text-ink-soft mt-1 max-w-prose">
            They’re in your book, and found by name, phone or email when you
            book a visit. Nobody has been emailed.
          </p>
          <Button asChild className="mt-5">
            <Link href={clientsHref}>See your clients</Link>
          </Button>
        </section>
      )}
    </div>
  );
}

function Remarks({
  id,
  title,
  remarks,
}: {
  id: string;
  title: string;
  remarks: ClientImportPlan['skipped'];
}) {
  if (remarks.count === 0) return null;
  const more = remarks.count - remarks.first.length;
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="text-ink-strong text-lg font-semibold">
        {title} ({remarks.count.toLocaleString('en-US')})
      </h2>
      <ul className="divide-line border-line mt-3 divide-y border-y text-sm">
        {remarks.first.map(({ line, name, why }) => (
          <li key={line} className="flex flex-wrap gap-x-6 gap-y-0.5 py-2.5">
            <span className="text-ink-soft w-20 tabular-nums">Line {line}</span>
            <span className="text-ink-strong font-medium sm:w-44">{name}</span>
            <span className="text-ink-soft basis-full sm:flex-1 sm:basis-0">
              {why}
            </span>
          </li>
        ))}
      </ul>
      {more > 0 && (
        <p className="text-ink-soft mt-2 text-sm">
          And {more.toLocaleString('en-US')} more.
        </p>
      )}
    </section>
  );
}
