/** A link we didn't make, one cut short, or a client who is gone (#282). */
export default function EmailChoicesNotFound() {
  return (
    <main
      id="main-content"
      data-book
      className="bg-canvas flex min-h-screen items-center justify-center px-4 py-16"
    >
      <div className="max-w-md text-center">
        <h1 className="text-ink-strong mb-2 text-xl font-semibold">
          This link doesn’t open your email choices
        </h1>
        <p className="text-ink-soft">
          Open it again from the salon’s email, in case it was cut short. If it
          still doesn’t work, ask the salon to stop the emails for you.
        </p>
      </div>
    </main>
  );
}
