/**
 * What a column of someone else's client list goes into (#248). Every system
 * names its columns its own way, so the headings are matched by the words
 * they are made of, and the owner can put a wrong guess right.
 */
export const IMPORT_FIELDS = {
  firstName: 'First name',
  lastName: 'Last name',
  fullName: 'Full name',
  phone: 'Phone',
  email: 'Email',
  notes: 'Notes',
  health: 'Allergies and health',
  emailOffers: 'Said yes to offers by email',
  emailOffersAt: 'When they said yes to email',
  emailOffersFrom: 'Where they said yes to email',
  textOffers: 'Said yes to offers by text',
  textOffersAt: 'When they said yes to texts',
  textOffersFrom: 'Where they said yes to texts',
  reminders: 'Reminders by email',
  since: 'Client since',
  address: 'Address',
  city: 'City',
  state: 'Province or state',
  zipCode: 'Postal code',
} as const;

export type ImportField = keyof typeof IMPORT_FIELDS;
export const IMPORT_FIELD_NAMES = Object.keys(IMPORT_FIELDS) as [
  ImportField,
  ...ImportField[],
];

/** Headings as other systems write them, reduced to their letters. */
const ALSO: Record<ImportField, string[]> = {
  firstName: ['first', 'fname', 'givenname', 'forename', 'clientfirstname'],
  lastName: ['last', 'lname', 'surname', 'familyname', 'clientlastname'],
  fullName: ['name', 'client', 'clientname', 'customer', 'customername'],
  phone: [
    'phonenumber',
    'mobile',
    'mobilephone',
    'mobilenumber',
    'cell',
    'cellphone',
    'cellnumber',
    'telephone',
    'telephonenumber',
    'homephone',
    'primaryphone',
    'contactnumber',
  ],
  email: ['emailaddress', 'mail', 'primaryemail', 'emailid'],
  notes: ['note', 'clientnotes', 'clientnote', 'memo', 'comments', 'comment'],
  health: [
    'allergies',
    'allergy',
    'medical',
    'medicalnotes',
    'health',
    'healthnotes',
    'medicalconditions',
  ],
  emailOffers: [
    'acceptsmarketing',
    'acceptsemailmarketing',
    'emailmarketing',
    'emailoptin',
    'emailsubscriptionstatus',
    'emailsubscribed',
    'marketingoptin',
    'marketingemails',
  ],
  emailOffersAt: [],
  emailOffersFrom: [],
  textOffers: [
    'acceptssmsmarketing',
    'acceptstextmarketing',
    'smsmarketing',
    'smsoptin',
    'textoptin',
    'textmarketing',
    'smssubscribed',
  ],
  textOffersAt: [],
  textOffersFrom: [],
  reminders: ['emailreminders'],
  since: [
    'added',
    'dateadded',
    'customersince',
    'createdat',
    'created',
    'datecreated',
    'firstvisit',
  ],
  address: ['streetaddress', 'streetaddress1', 'address1', 'addressline1'],
  city: ['town'],
  state: ['province', 'state', 'region'],
  zipCode: ['postcode', 'zip', 'zipcode', 'postalcodezip'],
};

const letters = (heading: string) =>
  heading
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const FIELD_OF = new Map<string, ImportField>(
  IMPORT_FIELD_NAMES.flatMap(field =>
    [IMPORT_FIELDS[field], ...ALSO[field]].map(
      words => [letters(words), field] as const
    )
  )
);

/** The field each heading looks like, or null to leave the column out. */
export function guessColumns(headings: string[]): (ImportField | null)[] {
  const guesses = headings.map(each => FIELD_OF.get(letters(each)) ?? null);
  // With the name in its own two columns, "Client" or "Name" repeats them.
  return guesses.includes('firstName')
    ? guesses.map(each => (each === 'fullName' ? null : each))
    : guesses;
}
