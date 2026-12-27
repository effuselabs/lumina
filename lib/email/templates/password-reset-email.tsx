import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Link,
  Preview,
  Text,
} from '@react-email/components';
import {
  button,
  container,
  h1,
  main,
  paragraph,
  plainLink,
  small,
} from './letter';

export interface PasswordResetEmailProps {
  name: string | null;
  /** The account's, for someone with more than one. */
  email: string;
  link: string;
}

export const PASSWORD_RESET_SUBJECT = 'Choose a new Lumina password';

const greeting = (name: string | null) => (name ? `Hi ${name},` : 'Hi,');
const asked = (email: string) =>
  `Someone asked for a new password for ${email}. If that was you, choose one now. It signs you out everywhere you’re signed in with the old one.`;
const SMALL =
  'The link works once, and for one hour. If you didn’t ask for it, ignore this email: your password stays as it is.';

/** A link to choose a new password (#166). */
export default function PasswordResetEmail({
  name,
  email,
  link,
}: PasswordResetEmailProps) {
  return (
    <Html lang="en">
      <Head />
      <Preview>The link works once, and for one hour.</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={h1}>Choose a new password</Heading>
          <Text style={paragraph}>{greeting(name)}</Text>
          <Text style={paragraph}>{asked(email)}</Text>
          <Button href={link} style={button}>
            Choose a password
          </Button>
          <Text style={small}>
            Or open this link:{' '}
            <Link href={link} style={plainLink}>
              {link}
            </Link>
          </Text>
          <Text style={small}>{SMALL}</Text>
        </Container>
      </Body>
    </Html>
  );
}

/** The same email for a reader that shows no HTML. */
export const passwordResetText = ({
  name,
  email,
  link,
}: PasswordResetEmailProps): string =>
  [greeting(name), asked(email), `Choose a new password:\n${link}`, SMALL].join(
    '\n\n'
  );
