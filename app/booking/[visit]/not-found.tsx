/** A link we didn't make, or one an email app cut short (#84). */
export default function VisitNotFound() {
  return (
    <main
      id="main-content"
      data-book
      className="bg-canvas flex min-h-screen items-center justify-center px-4 py-16"
    >
      <div className="max-w-md text-center">
        <h1 className="text-ink-strong mb-2 text-xl font-semibold">
          This link doesn’t open an appointment
        </h1>
        <p className="text-ink-soft">
          Open it again from the salon’s email, in case it was cut short. If it
          still doesn’t work, call the salon and they can look your appointment
          up.
        </p>
      </div>
    </main>
  );
}
