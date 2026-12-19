/**
 * The sample learner repository (asha-demo/shop-inventory), bundled so the project route works
 * with no network. It is mock code written for the demo, not anyone's real project.
 */
export const SAMPLE_REPO_URL = 'https://github.com/asha-demo/shop-inventory';

export const SAMPLE_REPO: { path: string; content: string }[] = [
  {
    path: 'src/routes/items.js',
    content: `const express = require('express');
const Item = require('../models/Item');
const router = express.Router();

// List items, optionally only those below a stock level.
router.get('/', async (req, res) => {
  const below = Number(req.query.below);
  const filter = Number.isFinite(below) ? { qty: { $lt: below } } : {};
  const items = await Item.find(filter).sort({ name: 1 });
  res.json(items);
});

router.post('/', async (req, res) => {
  const { name, qty, price } = req.body;
  if (!name || qty < 0) return res.status(400).json({ error: 'name and a positive qty are needed' });
  const item = new Item({ name, qty, price });
  await item.save();
  res.status(201).json(item);
});

async function updateStock(id, change) {
  const item = await Item.findById(id);
  if (!item) throw new Error('Item not found');
  item.qty = item.qty + change;
  if (item.qty < 0) throw new Error('Stock cannot go below zero');
  await item.save();
  return item;
}

router.patch('/:id/stock', async (req, res) => {
  try {
    const item = await updateStock(req.params.id, Number(req.body.change));
    res.json(item);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = { router, updateStock };
`
  },
  {
    path: 'src/models/Item.js',
    content: `const mongoose = require('mongoose');

const itemSchema = new mongoose.Schema({
  name: { type: String, required: true },
  qty: { type: Number, default: 0 },
  price: { type: Number, default: 0 }
});

module.exports = mongoose.model('Item', itemSchema);
`
  },
  {
    path: 'public/app.js',
    content: `const list = document.querySelector('#items');
const form = document.getElementById('add-item');

async function loadItems() {
  const res = await fetch('/api/items');
  const items = await res.json();
  list.innerHTML = '';
  for (const item of items) {
    const li = document.createElement('li');
    li.textContent = item.name + ' (' + item.qty + ')';
    list.appendChild(li);
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  await fetch('/api/items', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
  form.reset();
  loadItems();
});

loadItems();
`
  },
  {
    path: 'public/index.html',
    content: `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Shop inventory</title><link rel="stylesheet" href="style.css"></head>
<body>
  <h1>Stock</h1>
  <form id="add-item"><input name="name" required><input name="qty" type="number"><button>Add</button></form>
  <ul id="items"></ul>
  <script src="app.js"></script>
</body>
</html>
`
  },
  { path: 'public/style.css', content: `body { font-family: sans-serif; max-width: 40rem; margin: 2rem auto; }\nli { padding: 4px 0; }\n` },
  {
    path: 'src/server.js',
    content: `const express = require('express');
const mongoose = require('mongoose');
const { router } = require('./routes/items');

const app = express();
app.use(express.json());
app.use(express.static('public'));
app.use('/api/items', router);

mongoose.connect(process.env.MONGODB_URI).then(() => app.listen(3000));
`
  }
];
