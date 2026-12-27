// Built-in categories the host can pick from. These are not secret: every
// player sees the whole list as their board. What stays secret (from M3) is
// WHICH item each player was dealt, and that lives only on the server.
//
// Each list has exactly 24 cards (Leona's rule, 2026-12-17).
// M8: a room can also have ONE AI-made category, with the id CUSTOM_ID.

export interface Category {
  id: string;
  name: string;
  items: string[];
}

export const CATEGORIES: Category[] = [
  {
    id: "animals",
    name: "Animals",
    items: [
      "Lion", "Penguin", "Elephant", "Giraffe", "Dolphin", "Kangaroo", "Owl",
      "Octopus", "Panda", "Zebra", "Frog", "Eagle", "Shark", "Koala",
      "Camel", "Flamingo", "Turtle", "Wolf", "Bat", "Peacock", "Rabbit", "Squirrel",
      "Crocodile", "Hippo",
    ],
  },
  {
    id: "foods",
    name: "Foods",
    items: [
      "Pizza", "Sushi", "Taco", "Pancake", "Burger", "Ramen", "Croissant",
      "Dumpling", "Salad", "Ice cream", "Popcorn", "Curry", "Bagel",
      "Spaghetti", "Burrito", "Waffle", "Steak", "Donut", "Pretzel", "Omelette", "Lasagna",
      "Nachos", "Cupcake", "Hot dog",
    ],
  },
  {
    id: "jobs",
    name: "Jobs",
    items: [
      "Doctor", "Teacher", "Firefighter", "Chef", "Pilot", "Farmer",
      "Astronaut", "Lawyer", "Dentist", "Plumber", "Artist", "Police officer",
      "Nurse", "Engineer", "Musician", "Librarian", "Mail carrier", "Barber",
      "Scientist", "Photographer", "Mechanic", "Cashier",
      "Judge", "Architect",
    ],
  },
  {
    id: "countries",
    name: "Countries",
    items: [
      "Japan", "Brazil", "Canada", "Egypt", "France", "India", "Mexico",
      "Australia", "Italy", "Kenya", "Norway", "Peru", "China", "Greece",
      "Spain", "Thailand", "Germany", "Argentina", "Ireland", "South Korea", "Vietnam",
      "Morocco", "Iceland", "Chile",
    ],
  },
  {
    id: "sports",
    name: "Sports",
    items: [
      "Soccer", "Basketball", "Tennis", "Swimming", "Baseball", "Golf",
      "Hockey", "Volleyball", "Boxing", "Skiing", "Surfing", "Cycling",
      "Bowling", "Fencing", "Rowing", "Skateboarding", "Badminton", "Rugby",
      "Archery", "Gymnastics", "Karate", "Wrestling",
      "Snowboarding", "Table tennis",
    ],
  },
];

// Finds a category by id. Returns undefined for an unknown id.
export function findCategory(id: string): Category | undefined {
  return CATEGORIES.find((c) => c.id === id);
}

// M8
export const CARDS_PER_CATEGORY = 24;
export const CUSTOM_ID = "custom";
export const MAX_TOPIC_LENGTH = 40;

// The category a room has picked: built-in, or the room's own AI-made one.
export function pickedCategory(id: string | null, custom: Category | null): Category | undefined {
  if (id === null) return undefined;
  return id === CUSTOM_ID ? (custom ?? undefined) : findCategory(id);
}
