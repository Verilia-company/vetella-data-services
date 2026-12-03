export const rubric=[
  ['Label correctness',35,'Compare decisions with adjudicated reference examples.'],
  ['Boundary and structure accuracy',25,'Check geometry, offsets, intervals and relationships against the specification.'],
  ['Coverage and exception handling',15,'Check required items, unknowns and difficult cases.'],
  ['Export integrity and reproducibility',15,'Verify the schema, units, identifiers and reproducibility.'],
  ['Privacy and delivery discipline',10,'Check permitted sources, minimization and exception reporting.']
];
export const gates=['Source use and personal data are authorized','Labels are backed by the supplied evidence','The reviewer could independently verify the output'];
export const reviewStates=['Awaiting assignment','Task assigned','Awaiting assessment','Fresh task required','Awarded'];
