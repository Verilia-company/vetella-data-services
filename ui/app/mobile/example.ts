// Read-only example for design review on preview deployments only.
export const example = {
  name: "Amina Kato",
  unread: 3,
  pending: 1,
  balances: ["$42.50"],
  jobs: [
    [
      "English conversation recording",
      "Speech and transcription",
      "Active",
      "In progress",
      "$4.00",
    ],
    [
      "Road sign bounding boxes",
      "Image annotation",
      "Discover",
      "Available",
      "$3.50",
    ],
    [
      "Product walkthrough",
      "Video collection",
      "Discover",
      "Training required",
      "$5.00",
    ],
    [
      "Audio quality review",
      "Speech and transcription",
      "History",
      "Submitted",
      "$2.50",
    ],
  ].map(([title, skill, group, status, reward], index) => ({
    id: String(index),
    title,
    skill,
    group,
    status,
    reward,
    window: "",
    chat: index === 0,
    limit: index === 0 ? 5 : 1,
    count: index === 0 ? 2 : index === 3 ? 1 : 0,
  })),
  learning: [
    {
      title: "Image annotation fundamentals",
      done: 4,
      max: 7,
      url: "/academy",
    },
  ],
};
