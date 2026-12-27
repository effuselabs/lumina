const FAILED = 'That didn’t work. Check your connection and try again.';

/** Send a form about an account. Null when it worked, or what to say. */
export async function postForm(
  url: string,
  body: Record<string, string>
): Promise<string | null> {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (response.ok) return null;
    const answer = await response.json();
    return answer.error?.userMessage ?? FAILED;
  } catch {
    return FAILED;
  }
}
