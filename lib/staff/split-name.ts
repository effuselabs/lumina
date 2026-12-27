/** "Sarah Jane Doe" → Sarah / Jane Doe. A single word is a first name. */
export function splitName(name: string): {
  firstName: string;
  lastName: string;
} {
  const [firstName, ...rest] = name.trim().split(/\s+/);
  return { firstName: firstName || name, lastName: rest.join(' ') };
}
