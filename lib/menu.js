// The one source of prices for online orders. If a price changes, update it
// here AND in the menu section of public/index.html.
const fries = { fries: 3 };
const ranchBlue = { key: 'dressing', label: 'Dressing', choices: [{ label: 'Ranch' }, { label: 'Blue cheese' }] };

module.exports = [
  {
    category: 'Burgers & Sandwiches',
    items: [
      {
        id: 'smash-burger', name: 'Smash Burger', ...fries,
        desc: 'American cheese, caramelized onions, pickles, secret sauce, toasted bun.',
        options: [{ key: 'size', label: 'Size', choices: [{ label: 'Single', price: 12 }, { label: 'Double', price: 14 }, { label: 'Triple', price: 16 }] }],
      },
      {
        id: 'chicken-sandwich', name: 'Chicken Sandwich', price: 15, ...fries,
        desc: 'House slaw, pickles, garlic aioli, toasted bun.',
        options: [{ key: 'style', label: 'Chicken', choices: [{ label: 'Crispy' }, { label: 'Grilled' }] }],
      },
      {
        id: 'hot-dog', name: 'Hot Dog', price: 4, ...fries, desc: 'Red or brown.',
        options: [{ key: 'style', label: 'Style', choices: [{ label: 'Red' }, { label: 'Brown' }] }],
      },
      { id: 'chili-cheese-dog', name: 'Chili Cheese Dog', price: 6 },
      { id: 'corn-dog', name: 'Corn Dog', price: 5 },
    ],
  },
  {
    category: 'Lobster',
    // Seasonal: hidden from online ordering unless Sarah turns lobster season on.
    seasonal: true,
    items: [
      {
        id: 'lobster-roll', name: 'Lobster Roll', ...fries,
        desc: 'Fresh Maine lobster, lettuce, toasted bun or your way.',
        options: [
          { key: 'size', label: 'Size', choices: [{ label: 'Regular', price: 25 }, { label: 'Double', price: 50 }] },
          { key: 'style', label: 'Style', choices: [{ label: 'Butter' }, { label: 'Mayo' }] },
        ],
      },
      { id: 'lobster-blt-wrap', name: 'Lobster BLT Wrap', price: 28, desc: 'Lobster, bacon, lettuce, tomato, mayo.' },
    ],
  },
  {
    category: 'Chicken Bites',
    items: [
      {
        id: 'chicken-bites', name: 'Boneless Chicken Bites', price: 12, ...fries,
        desc: 'Tossed in our house-made, Maine-inspired sauce.',
        options: [{ key: 'flavor', label: 'Flavor', choices: [{ label: 'Maine Honey Barbecue' }, { label: 'Buffalo Maple' }, { label: 'Garlic Parmesan' }, { label: 'Plain' }] }],
      },
    ],
  },
  {
    category: 'Wraps',
    items: [
      { id: 'chicken-salad-wrap', name: 'Chicken Salad Wrap', price: 12, desc: 'Chicken salad, lettuce, tomato, cheese.' },
      {
        id: 'chicken-club-wrap', name: 'Chicken Club Wrap', price: 12, desc: 'Lettuce, tomato, bacon, ranch or blue cheese.',
        options: [{ key: 'style', label: 'Chicken', choices: [{ label: 'Grilled' }, { label: 'Fried' }] }, ranchBlue],
      },
      { id: 'buffalo-chicken-wrap', name: 'Buffalo Chicken Wrap', price: 12, desc: 'Lettuce, tomato, ranch or blue cheese.', options: [ranchBlue] },
      { id: 'blt-wrap', name: 'BLT Wrap', price: 12, desc: 'Bacon, lettuce, tomato, mayo.' },
    ],
  },
  {
    category: 'Sides',
    items: [
      { id: 'chips', name: 'Chips', price: 2 },
      { id: 'add-bacon', name: 'Add Bacon', price: 2 },
      { id: 'coleslaw', name: 'Coleslaw', price: 4 },
      { id: 'mac-cheese', name: 'Mac & Cheese', price: 5 },
      { id: 'fries', name: 'Fries', price: 8 },
      { id: 'mozz-sticks', name: 'Mozzarella Sticks', price: 8 },
      { id: 'garlic-aioli', name: 'Garlic Aioli Sauce', price: 1 },
    ],
  },
  {
    category: 'Drinks',
    items: [
      { id: 'water', name: 'Water', price: 3 },
      { id: 'gatorade', name: 'Gatorade', price: 3 },
      { id: 'soda', name: 'Soda', price: 3 },
      { id: 'red-bull', name: 'Red Bull', price: 5 },
    ],
  },
];
