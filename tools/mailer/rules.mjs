// What a reply can mean. Mailer's agent chooses one, and it only sorts and prepares: a person presses the button. Pure, and the browser loads this file too.
// green: the button that fits. null: as without a meaning. answer: whether Claude may write one. says: what Claude is told
export const MEANINGS = [
  { id: 'yes', name: 'Yes to the sample', green: 'sample', answer: false, says: 'accepts the free sample that our last email offered, and nothing else' },
  { id: 'interested', name: 'Interested', green: null, answer: true, says: 'wants to know more, or to talk' },
  { id: 'question', name: 'Asks something', green: 'use', answer: true, says: 'asks something' },
  { id: 'worry', name: 'Has a worry', green: 'use', answer: true, says: 'a doubt about price, trust or need, or has somebody already' },
  { id: 'later', name: 'Later', green: 'save', answer: true, says: 'not now, and not no' },
  { id: 'other', name: 'Someone else', green: 'use', answer: true, says: 'names another person' },
  { id: 'booked', name: 'Has booked', green: 'done', answer: false, says: 'says they chose a time' },
  { id: 'no', name: 'No', green: 'no', answer: false, says: 'a plain no' },
  { id: 'stop', name: 'Stop', green: 'stop', answer: false, says: 'wants no more emails' },
  { id: 'careful', name: 'Read this yourself', green: 'none', answer: false, says: 'angry, complains, threatens, or speaks of the law' },
];
export const meaningOf = (id) => MEANINGS.find(m => m.id === id) ?? null;
