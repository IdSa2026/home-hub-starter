// Home Hub — src/lib/seeds.js
// Plumbing: storage, AI requests, sound, starter data.
import { C } from "../ui/theme.js";

export const SEED_MEMBERS = [
  { id: "m1", name: "Alex", color: 0, photo: null },
  { id: "m2", name: "Sam", color: 3, photo: null },
];

export const CHORE_LIBRARY = [
  { title: "Brush teeth", emoji: "🪥", section: "Morning" },
  { title: "Get dressed", emoji: "👕", section: "Morning" },
  { title: "Make bed", emoji: "🛏️", section: "Morning" },
  { title: "Breakfast dishes", emoji: "🥣", section: "Morning" },
  { title: "Homework", emoji: "📚", section: "Afternoon" },
  { title: "Feed pets", emoji: "🐾", section: "Afternoon" },
  { title: "Tidy room", emoji: "🧸", section: "Afternoon" },
  { title: "Set the table", emoji: "🍽️", section: "Evening" },
  { title: "Bath / shower", emoji: "🛁", section: "Evening" },
  { title: "Pack bag", emoji: "🎒", section: "Evening" },
  { title: "Take out rubbish", emoji: "🗑️", section: "Chores" },
  { title: "Water plants", emoji: "🪴", section: "Chores" },
  { title: "Vacuum", emoji: "🧹", section: "Chores" },
  { title: "Laundry", emoji: "🧺", section: "Chores" },
  // Ideas by age (v1.23.0) — "toddler" (1–3) and "child" (4–12); the editor offers them to the right kids.
  { title: "Pack toys away", emoji: "🧸", section: "Evening", age: "toddler" },
  { title: "Shoes by the door", emoji: "👟", section: "Afternoon", age: "toddler" },
  { title: "Clothes in the basket", emoji: "🧺", section: "Evening", age: "toddler" },
  { title: "Wash hands", emoji: "🧼", section: "Morning", age: "toddler" },
  { title: "Brush teeth with help", emoji: "🪥", section: "Morning", age: "toddler" },
  { title: "Help feed the pets", emoji: "🐾", section: "Afternoon", age: "toddler" },
  { title: "Make my bed", emoji: "🛏️", section: "Morning", age: "child" },
  { title: "Help set the table", emoji: "🍽️", section: "Evening", age: "child" },
  { title: "Pack my school bag", emoji: "🎒", section: "Evening", age: "child" },
  { title: "Tidy my room", emoji: "🧸", section: "Afternoon", age: "child" },
  { title: "Reading time", emoji: "📖", section: "Evening", age: "child" },
  { title: "Plate to the sink", emoji: "🍽️", section: "Evening", age: "child" },
];

export const SEED_CHORES = [
  { id: "c1", title: "Brush teeth", emoji: "🪥", section: "Morning", stars: 10, assignedTo: "all", order: 0 },
  { id: "c2", title: "Get dressed", emoji: "👕", section: "Morning", stars: 10, assignedTo: "all", order: 1 },
  { id: "c3", title: "Make bed", emoji: "🛏️", section: "Morning", stars: 10, assignedTo: "all", order: 2 },
  { id: "c4", title: "Homework", emoji: "📚", section: "Afternoon", stars: 20, assignedTo: "all", order: 0, repeat: { type: "weekly", days: [0, 1, 2, 3, 4] } },
  { id: "c5", title: "Set the table", emoji: "🍽️", section: "Evening", stars: 10, assignedTo: "all", order: 0 },
  { id: "c6", title: "Take out rubbish", emoji: "🗑️", section: "Chores", stars: 15, assignedTo: "all", order: 0, repeat: { type: "weekly", days: [2] } },
];

export const SEED_REWARDS = [
  { id: "rw1", title: "30 min extra screen time", emoji: "📱", cost: 50 },
  { id: "rw2", title: "Pick Friday dinner", emoji: "🍕", cost: 80 },
  { id: "rw3", title: "Stay up 30 min later", emoji: "🌙", cost: 100 },
  { id: "rw4", title: "Choose the family movie", emoji: "🎬", cost: 120 },
  { id: "rw5", title: "$5 pocket money", emoji: "💰", cost: 150 },
];

export const SEED_RECIPES = [
  {
    id: "r-pesto", title: "Weeknight pesto pasta", cuisine: "Italian", effort: "quick", servings: 4, minutes: 20,
    tint: C.mint, meals: ["Dinner"],
    ingredients: [
      { name: "Spaghetti", amount: 400, unit: "g", category: "Pantry" },
      { name: "Basil pesto", amount: 190, unit: "g", category: "Pantry" },
      { name: "Cherry tomatoes", amount: 250, unit: "g", category: "Produce" },
      { name: "Parmesan", amount: 60, unit: "g", category: "Dairy" },
    ],
    steps: [
      "Boil spaghetti in well-salted water until just al dente.",
      "Halve the tomatoes and warm briefly in a wide pan.",
      "Toss pasta with pesto, tomatoes and a splash of pasta water.",
      "Serve with grated parmesan.",
    ],
  },
  {
    id: "r-chicken", title: "Sheet-pan lemon chicken", cuisine: "Mediterranean", effort: "easy", servings: 4, minutes: 45,
    tint: C.butter, meals: ["Dinner"],
    ingredients: [
      { name: "Chicken thighs", amount: 8, unit: "pieces", category: "Meat" },
      { name: "Baby potatoes", amount: 700, unit: "g", category: "Produce" },
      { name: "Lemon", amount: 2, unit: "whole", category: "Produce" },
      { name: "Olive oil", amount: 3, unit: "tbsp", category: "Pantry" },
    ],
    steps: [
      "Heat oven to 200°C. Halve potatoes and lemons.",
      "Toss everything with oil, salt and pepper on one tray.",
      "Roast 40 minutes until chicken is golden and cooked through.",
    ],
  },
  {
    id: "r-oats", title: "Overnight oats", cuisine: "Australian", effort: "quick", servings: 2, minutes: 5,
    tint: C.peach, meals: ["Breakfast"],
    ingredients: [
      { name: "Rolled oats", amount: 100, unit: "g", category: "Pantry" },
      { name: "Milk", amount: 250, unit: "ml", category: "Dairy" },
      { name: "Yoghurt", amount: 120, unit: "g", category: "Dairy" },
      { name: "Berries", amount: 150, unit: "g", category: "Produce" },
    ],
    steps: [
      "Stir oats, milk and yoghurt together in a jar.",
      "Chill overnight.",
      "Top with berries before serving.",
    ],
  },
  {
    id: "r-wrap", title: "Rainbow lunch wraps", cuisine: "Australian", effort: "quick", servings: 4, minutes: 15,
    tint: C.mint, meals: ["Lunch"],
    ingredients: [
      { name: "Tortilla wraps", amount: 4, unit: "pieces", category: "Bakery" },
      { name: "Hummus", amount: 150, unit: "g", category: "Pantry" },
      { name: "Grated carrot", amount: 150, unit: "g", category: "Produce" },
      { name: "Baby spinach", amount: 60, unit: "g", category: "Produce" },
    ],
    steps: [
      "Spread hummus over each wrap.",
      "Layer carrot and spinach, then roll tightly.",
      "Halve and pack.",
    ],
  },
  {
    id: "r-muffin", title: "Banana snack muffins", cuisine: "Australian", effort: "easy", servings: 12, minutes: 30,
    tint: C.blush, meals: ["Snacks"],
    ingredients: [
      { name: "Ripe bananas", amount: 3, unit: "whole", category: "Produce" },
      { name: "Flour", amount: 250, unit: "g", category: "Pantry" },
      { name: "Sugar", amount: 120, unit: "g", category: "Pantry" },
      { name: "Egg", amount: 1, unit: "whole", category: "Dairy" },
    ],
    steps: [
      "Heat oven to 180°C and line a muffin tin.",
      "Mash bananas, mix in egg and sugar, then fold in flour.",
      "Bake 20–25 minutes until springy.",
    ],
  },
];
