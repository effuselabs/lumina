import { usePrivacy } from '@/components/device/use-privacy';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DeskRequestError } from '@/lib/desk/desk-client';
import { emailReceipt } from '@/lib/desk/sale-client';
import { useState } from 'react';

/**
 * Send the client their receipt (#284): in one press to the address they
 * booked with, or to one they give at the desk.
 */
export function EmailReceipt({
  businessId,
  saleId,
  to,
}: {
  businessId: string;
  saleId: string;
  to: string | null;
}) {
  const privacy = usePrivacy();
  const [typing, setTyping] = useState(false);
  const [address, setAddress] = useState('');
  const [sending, setSending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const send = async (other?: string) => {
    setSending(true);
    setProblem(null);
    setSentTo(null);
    try {
      await emailReceipt(businessId, saleId, other);
      setSentTo(privacy.email(other ?? to ?? ''));
      setTyping(false);
      setAddress('');
    } catch (error) {
      setProblem(
        error instanceof DeskRequestError
          ? error.userMessage
          : 'The receipt didn’t send. Check the connection and try again.'
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <section aria-label="Receipt" className="mt-4 grid gap-2 text-sm">
      {typing ? (
        <form
          aria-label="Email the receipt"
          className="border-line bg-surface grid gap-3 rounded-lg border p-4"
          onSubmit={event => {
            event.preventDefault();
            send(address);
          }}
        >
          <label className="grid gap-1.5">
            <span className="text-ink-strong font-medium">
              Email for the receipt
            </span>
            <Input
              type="email"
              autoComplete="off"
              autoFocus
              required
              maxLength={254}
              value={address}
              onChange={event => setAddress(event.target.value)}
            />
          </label>
          <div className="flex gap-2">
            <Button type="submit" variant="secondary" loading={sending}>
              Send receipt
            </Button>
            <Button variant="ghost" onClick={() => setTyping(false)}>
              Don’t send
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            loading={sending}
            onClick={() => (to ? send() : setTyping(true))}
          >
            Email receipt
          </Button>
          {to && (
            <Button
              variant="ghost"
              onClick={() => {
                setSentTo(null);
                setTyping(true);
              }}
            >
              Another address
            </Button>
          )}
        </div>
      )}
      {to && !typing && !sentTo && !problem && (
        <p className="text-ink-muted break-words">
          Goes to {privacy.email(to)}
        </p>
      )}
      <p role="status" className="text-ink-success break-words empty:hidden">
        {sentTo && `Receipt sent to ${sentTo}`}
      </p>
      {problem && (
        <p role="alert" className="text-ink-error">
          {problem}
        </p>
      )}
    </section>
  );
}
