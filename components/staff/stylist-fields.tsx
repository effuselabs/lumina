import { fieldBase, fieldTone } from '@/components/ui/field-styles';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  type DraftField,
  type DraftProblem,
  PAY_KINDS,
  type PayKind,
  type StylistDraft,
  payExample,
  payKind,
} from '@/lib/staff/stylist-draft';
import { cn } from '@/lib/utils';

export const LABEL = 'text-ink mb-1 block text-sm font-medium';

/** Where a refused form sends the reader. */
export const fieldId = (field: DraftField) => `stylist-${field}`;

const PERIODS = [
  ['DAILY', 'Every day'],
  ['WEEKLY', 'Every week'],
  ['MONTHLY', 'Every month'],
] as const;

/**
 * Name, title, role and pay: the same questions whether someone is being
 * invited or their details are changing.
 */
export function StylistFields({
  draft,
  problem,
  currency,
  withRole,
  onChange,
}: {
  draft: StylistDraft;
  problem: DraftProblem | null;
  currency: string;
  /** Whether the person asking may say who is a manager. */
  withRole: boolean;
  onChange: (change: Partial<StylistDraft>) => void;
}) {
  const { shares, rents } = payKind(draft.pay);
  const example = payExample(draft, currency);

  const text = (
    field: DraftField,
    label: string,
    attributes?: React.ComponentProps<typeof Input>
  ) => {
    const wrong = problem?.field === field ? problem.message : null;
    return (
      <div className="min-w-0 flex-1">
        <label htmlFor={fieldId(field)} className={LABEL}>
          {label}
        </label>
        <Input
          id={fieldId(field)}
          value={draft[field]}
          onChange={event => onChange({ [field]: event.target.value })}
          autoComplete="off"
          error={wrong !== null}
          aria-describedby={wrong ? `${fieldId(field)}-problem` : undefined}
          {...attributes}
        />
        {wrong && (
          <p
            id={`${fieldId(field)}-problem`}
            role="alert"
            className="text-ink-error mt-1 text-sm"
          >
            {wrong}
          </p>
        )}
      </div>
    );
  };

  return (
    <>
      {text('displayName', 'Name clients see', { maxLength: 100 })}
      <div>
        <label htmlFor="stylist-title" className={LABEL}>
          Title (optional)
        </label>
        <Input
          id="stylist-title"
          value={draft.title}
          onChange={event => onChange({ title: event.target.value })}
          autoComplete="off"
          maxLength={100}
        />
      </div>

      {withRole && (
        <div>
          <label htmlFor="stylist-role" className={LABEL}>
            Role
          </label>
          <select
            id="stylist-role"
            className={cn(fieldBase, fieldTone.default, 'h-10 px-3')}
            value={draft.role}
            aria-describedby="stylist-role-note"
            onChange={event =>
              onChange({
                role: event.target.value === 'MANAGER' ? 'MANAGER' : 'STAFF',
              })
            }
          >
            <option value="STAFF">Staff</option>
            <option value="MANAGER">Manager</option>
          </select>
          <p id="stylist-role-note" className="text-ink-soft mt-1 text-sm">
            {draft.role === 'MANAGER'
              ? 'Runs the day with you: everyone’s calendar, sales, services and settings.'
              : 'Their own day, the calendar and the front desk.'}
          </p>
        </div>
      )}

      <fieldset>
        <legend className={LABEL}>How they’re paid</legend>
        <RadioGroup
          value={draft.pay}
          onValueChange={value => onChange({ pay: value as PayKind })}
          className="gap-0"
        >
          {PAY_KINDS.map(kind => (
            <label
              key={kind.id}
              htmlFor={`stylist-pay-${kind.id}`}
              className="border-line flex cursor-pointer items-start gap-3 border-t py-3 last:border-b"
            >
              <RadioGroupItem
                id={`stylist-pay-${kind.id}`}
                value={kind.id}
                aria-labelledby={`stylist-pay-${kind.id}-label`}
                aria-describedby={`stylist-pay-${kind.id}-line`}
                className="mt-0.5"
              />
              <span>
                <span
                  id={`stylist-pay-${kind.id}-label`}
                  className="text-ink-strong block text-sm font-medium"
                >
                  {kind.label}
                </span>
                <span
                  id={`stylist-pay-${kind.id}-line`}
                  className="text-ink-soft block text-sm"
                >
                  {kind.line}
                </span>
              </span>
            </label>
          ))}
        </RadioGroup>
      </fieldset>

      {shares && (
        <div className="flex gap-3">
          {text('share', 'Share they keep (%)', { inputMode: 'decimal' })}
          {text('base', 'Base pay (optional)', { inputMode: 'decimal' })}
        </div>
      )}
      {rents && (
        <div className="flex gap-3">
          {text('rent', 'Chair rental', { inputMode: 'decimal' })}
          <div className="min-w-0 flex-1">
            <label htmlFor="stylist-period" className={LABEL}>
              How often
            </label>
            <select
              id="stylist-period"
              className={cn(fieldBase, fieldTone.default, 'h-10 px-3')}
              value={draft.period}
              onChange={event =>
                onChange({
                  period: event.target.value as StylistDraft['period'],
                })
              }
            >
              {PERIODS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
      {/* Kept in place when there is nothing to say, so nothing jumps. */}
      <p aria-live="polite" className="text-ink-soft min-h-5 text-sm">
        {example}
      </p>
    </>
  );
}
