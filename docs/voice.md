# Voice and brand

How Lumina speaks, and what it says about itself: on the home page, in the
app, in emails, in release notes. How it looks is
[`visual-language.md`](visual-language.md).

It is written from what already sounds right in the product, from Effuse Labs'
own site, and from four separate AI reviews of the home page. No salon owner
has read it yet; the first who does should be asked what sounds wrong. The
discussion is in [#127](https://github.com/effuselabs/lumina/issues/127).
`__tests__/copy/voice.test.ts` holds the parts a test can hold.

## What Lumina is

**In one line:** Lumina is booking and front-desk software for salons and
barbershops. You can run your own copy and keep your own data.

**Who it speaks to, in this order:**

1. The owner of a small salon or barbershop, often behind a chair themselves,
   reading on a phone between clients.
2. The stylist, barber or front-desk person who will use it all day.
3. The person who might run it or contribute to it. They are welcome, and
   they come third: anything technical waits until the first two have what
   they need.

**What it promises,** in words that stay inside what the code and the licence
do:

- **One calendar.** Online bookings, phone calls and walk-ins share it, so a
  stylist can't be booked twice for the same time.
- **Your own copy.** The software is free to run, and your client list stays
  on your server. Say "run your own copy", not "own the software": the AGPL
  gives the right to use, change and share it, not the title to it.
- **Nothing hidden.** The code, the plan and what doesn't work yet are public.

**Its name** comes from light, and its mark is First Light: the sun coming up
before the salon opens. The design carries that. The words don't talk about
light, glow, radiance or beauty.

**Lumina and Effuse Labs.** Effuse Labs builds Lumina and says why. Lumina
says what it does. They share values and plain speech, and Lumina has its own
subject: the salon's day. "We" on Lumina's public pages means Effuse Labs, the
company. It never means "our team" or "our experts". Inside the app there is
no "we".

## Who it sounds like

A good front-desk manager: someone who has the whole day in their head, tells
you what you need in one sentence, and doesn't fuss.

| Lumina is                                                          | Lumina isn't                              |
| ------------------------------------------------------------------ | ----------------------------------------- |
| **Plain.** Says the thing in the words a salon uses                | Dumbed down, or clever                    |
| **Specific.** "Ana's balayage, 2 PM, with Mika"                    | "Streamline your appointments"            |
| **Straight.** Says what doesn't work yet, before it is asked       | Defensive, or apologizing for it          |
| **Calm.** One thing at a time, no exclamation marks                | Urgent, breathless, or cold               |
| **On the salon's side.** Explains what a choice does for their day | Selling to them, or talking about "users" |

## Tone, by where it is

The voice stays. How much it says changes.

| Where                     | What the reader needs       | So                                                                | For example                                        |
| ------------------------- | --------------------------- | ----------------------------------------------------------------- | -------------------------------------------------- |
| Home page                 | To see their own day in it  | Warm and concrete. Shows the thing, then says what it is          | "It lands on your stylist's calendar."             |
| Booking page, client mail | To book and get on with it  | The salon's voice, not ours. Lumina is a small credit at the foot | "You're booked"                                    |
| In the app                | To finish what they started | Shortest of all. Verbs on buttons, what happens in the hint       | "Shown on your booking page. Optional."            |
| Something went wrong      | To know what to do next     | What happened, then what to do                                    | "Those hours couldn't be saved. Try again."        |
| Nothing here yet          | A first step                | An invitation with its action                                     | "Clients can book once there's something to book." |
| Release notes             | To know if it touches them  | What a salon would notice, then the link                          | "Drag a visit to another stylist, and undo it."    |
| Docs and code             | To do it, and to know why   | As precise as it takes. Reasons stay with the rule                | "Closed unless this is exactly the string `true`." |

**Bad news** (an outage, a lost booking, data someone else saw, a higher
price) goes in this order: what happened, who it affects, what to do now, and
when the next update comes. If it was our fault, say sorry once, in the first
two sentences. Don't soften it with "some users may have experienced".

## Words

| Say                                      | Not                                     | Because                                                    |
| ---------------------------------------- | --------------------------------------- | ---------------------------------------------------------- |
| salon, or salon or barbershop            | business, tenant, organization          | It's what they call it                                     |
| client                                   | customer, guest, end user               | Same                                                       |
| staff; stylist, or stylist or barber     | employee, resource, service provider    | Staff for everyone; the salon's own job title if we know   |
| appointment; visit once it is under way  | event, record                           | A visit is a person who came in                            |
| the front desk, then the desk            | POS, front-of-house module              | A small shop may not have one: say the calendar if it fits |
| sales                                    | takings, revenue, financials            | "Takings" is British. Salons here say sales                |
| services                                 | the menu, catalogue, offerings          | A bare "menu" could be anything                            |
| last name, over the phone, cut and style | surname, down the phone, cut and finish | How it's said in Canada                                    |
| run it yourself                          | self-host, deploy (except in docs)      | Said to an owner first                                     |
| works today, before launch, planned      | coming soon, roadmap, beta              | Says which one it is                                       |

**Pre-release** means the software isn't ready for a real salon's clients.
**Early access** is what a salon can ask for: to be told when it is.

**Never, unless it is measured or true today:** seamless, effortless,
powerful, intelligent, AI-powered, all-in-one, revolutionary, streamline,
elevate, unlock, empower, trusted by.

**People.** Name a service by its length or its work ("short cut", "skin
fade"), never by gender. Keep the accents in names. Let examples include
textured hair, barbers, and names from more than one place. "They" for anyone
whose pronouns nobody gave.

## Sounding like a person

Copy reads as generated when every sentence has the same trick in it. Look
for these and rewrite:

- Three of everything: "fast, simple and secure".
- "It's not X, it's Y", and "X, not Y" as a closing line.
- A short dramatic pair: "Your day. Organized."
- An ending that sums up what was just said.

| Before                                                               | After                                                                              |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| "Moves that can't double-book"                                       | "Move an appointment without double-booking"                                       |
| "Lumina's own day, on its own calendar. Above the gold line is done" | "Everything above the 'Now' line is built. Everything below it still needs work"   |
| "Nobody can raise the price or switch it off"                        | "The software is free. If you run it yourself, you pay for the server it sits on." |

One sentence in the voice's own rhythm, such as the home page's headline, is
plenty for a page.

## Mechanics

- Canadian spelling: colour, centre, licence (the noun), cancelled.
- Sentence case for everything, buttons and headings included.
- Contractions, always. One idea in a sentence, in sentences of different
  lengths.
- Buttons are a verb and the thing: "Book an appointment", "Save hours". The
  same words follow the action through, so Save becomes Saved. One action has
  one name everywhere it appears.
- An instruction doesn't need "please". An error doesn't say "oops",
  "invalid" or "failed to".
- Times as people say them: "2 PM", "2–4:30 PM". Money in the salon's
  currency.
- A number is there because somebody counted or measured it.
- Lumina is in English only. Don't suggest otherwise, or that it is ready for
  a salon in Quebec, until it is and someone qualified has said so.
- A privacy policy, terms, cancellation rule or consent gets a legal check
  before it is published. The app never states a salon's policy for it: a
  cancellation notice is the salon's to set. Marketing consent stays apart
  from booking mail.

## Before a claim goes public

1. It is true of the code on `main` today, and a test would notice if it
   stopped being true.
2. If it isn't built, it is under "Before launch" with its issue, or under
   "What else is planned" with its size and a row in [`PLAN.md`](PLAN.md). No
   dates.
3. A salon owner could read it aloud to another owner without explaining it.
4. Examples are marked as examples.
5. Anything that commits Lumina or Effuse Labs (a price, a date, where hosted
   records are kept) is Jeremy's to decide first.
