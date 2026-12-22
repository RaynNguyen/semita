export type Email = { id: string; from: string; subject: string; body: string }

// Fictional. Gmail is not connected.
export const emails: Email[] = [
  { id: 'test', from: 'Statistics teacher', subject: 'Unit 4 test date',
    body: 'Hi everyone,\n\nThe gym is booked for assembly next week. The Unit 4 Statistics test moves from Monday, January 18 to Friday, January 15. It covers the same topics, and you can still bring your calculator.\n\nCome to office hours if you want to go over standard error.' },
  { id: 'chem', from: 'Chemistry teacher', subject: 'Before Thursday’s lab',
    body: 'Hello all,\n\nWe start titrations this week. Please hand in your titration pre-lab by Thursday, January 14. One page is enough.\n\nGoggles are in the usual cupboard.' },
  { id: 'span', from: 'Spanish teacher', subject: 'Friday’s quiz',
    body: 'Hola,\n\nThe vocab quiz on Friday, January 15 is cancelled. We will use the time for conversation practice instead.\n\nThere is nothing extra to prepare.' },
  { id: 'library', from: 'School library', subject: 'New on the shelves',
    body: 'Hello readers,\n\nA new set of graphic novels has arrived, along with more science magazines. Stop by and have a look whenever you like.\n\nThank you for keeping the reading corner tidy.' },
]
