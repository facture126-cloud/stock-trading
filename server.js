const express = require('express');
const cors = require('cors');
const path = require('path');
const { Pool } = require('pg');
const axios = require('axios');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// Servir les fichiers statiques (web frontend)
app.use(express.static(path.join(__dirname, 'public')));

// Configuration PostgreSQL
const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'password',
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'stock_trading',
  ssl: process.env.DATABASE_URL ? { rejectUnauthorized: false } : false
});

// Alternative: utiliser DATABASE_URL si fourni
if (process.env.DATABASE_URL) {
  const pool2 = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });
  pool = pool2;
}

const REVOLUT_API_KEY = process.env.REVOLUT_API_KEY;
const REVOLUT_API_URL = 'https://api.revolut.com/2.0';

// Initialiser la base de données
async function initDB() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        name VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT NOW()
      );
      
      CREATE TABLE IF NOT EXISTS companies (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        price_per_share DECIMAL(10, 2) NOT NULL,
        available_shares INT NOT NULL,
        created_at TIMESTAMP DEFAULT NOW()
      );
      
      CREATE TABLE IF NOT EXISTS transactions (
        id SERIAL PRIMARY KEY,
        user_id INT NOT NULL REFERENCES users(id),
        company_id INT NOT NULL REFERENCES companies(id),
        type VARCHAR(10) NOT NULL,
        quantity INT NOT NULL,
        price_per_share DECIMAL(10, 2) NOT NULL,
        total_amount DECIMAL(12, 2) NOT NULL,
        revolut_transaction_id VARCHAR(255),
        status VARCHAR(20) DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT NOW(),
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (company_id) REFERENCES companies(id)
      );
      
      CREATE TABLE IF NOT EXISTS portfolios (
        id SERIAL PRIMARY KEY,
        user_id INT NOT NULL REFERENCES users(id),
        company_id INT NOT NULL REFERENCES companies(id),
        quantity INT NOT NULL,
        average_price DECIMAL(10, 2) NOT NULL,
        updated_at TIMESTAMP DEFAULT NOW(),
        UNIQUE(user_id, company_id),
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (company_id) REFERENCES companies(id)
      );
    `);
    console.log('✅ Base de données initialisée');
  } catch (err) {
    console.error('❌ Erreur initialisation DB:', err);
  }
}

// API Routes
app.post('/api/users', async (req, res) => {
  try {
    const { email, name } = req.body;
    const result = await pool.query(
      'INSERT INTO users (email, name) VALUES ($1, $2) RETURNING *',
      [email, name]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/companies', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM companies');
    res.json(result.rows);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/transactions/buy', async (req, res) => {
  try {
    const { user_id, company_id, quantity } = req.body;
    
    const companyResult = await pool.query(
      'SELECT * FROM companies WHERE id = $1',
      [company_id]
    );
    const company = companyResult.rows[0];
    const totalAmount = company.price_per_share * quantity;
    
    const txResult = await pool.query(
      `INSERT INTO transactions (user_id, company_id, type, quantity, price_per_share, total_amount, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [user_id, company_id, 'buy', quantity, company.price_per_share, totalAmount, 'completed']
    );
    
    const portfolioCheck = await pool.query(
      'SELECT * FROM portfolios WHERE user_id = $1 AND company_id = $2',
      [user_id, company_id]
    );
    
    if (portfolioCheck.rows.length > 0) {
      const existing = portfolioCheck.rows[0];
      const newQuantity = existing.quantity + quantity;
      const newAveragePrice = (existing.average_price * existing.quantity + totalAmount) / newQuantity;
      
      await pool.query(
        'UPDATE portfolios SET quantity = $1, average_price = $2 WHERE user_id = $3 AND company_id = $4',
        [newQuantity, newAveragePrice, user_id, company_id]
      );
    } else {
      await pool.query(
        'INSERT INTO portfolios (user_id, company_id, quantity, average_price) VALUES ($1, $2, $3, $4)',
        [user_id, company_id, quantity, company.price_per_share]
      );
    }
    
    res.json(txResult.rows[0]);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/transactions/sell', async (req, res) => {
  try {
    const { user_id, company_id, quantity } = req.body;
    
    const portfolioCheck = await pool.query(
      'SELECT * FROM portfolios WHERE user_id = $1 AND company_id = $2',
      [user_id, company_id]
    );
    
    if (portfolioCheck.rows.length === 0 || portfolioCheck.rows[0].quantity < quantity) {
      return res.status(400).json({ error: 'Quantité insuffisante' });
    }
    
    const companyResult = await pool.query(
      'SELECT * FROM companies WHERE id = $1',
      [company_id]
    );
    const company = companyResult.rows[0];
    const totalAmount = company.price_per_share * quantity;
    
    const txResult = await pool.query(
      `INSERT INTO transactions (user_id, company_id, type, quantity, price_per_share, total_amount, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [user_id, company_id, 'sell', quantity, company.price_per_share, totalAmount, 'completed']
    );
    
    const newQuantity = portfolioCheck.rows[0].quantity - quantity;
    if (newQuantity === 0) {
      await pool.query('DELETE FROM portfolios WHERE user_id = $1 AND company_id = $2', [user_id, company_id]);
    } else {
      await pool.query('UPDATE portfolios SET quantity = $1 WHERE user_id = $2 AND company_id = $3', [newQuantity, user_id, company_id]);
    }
    
    res.json(txResult.rows[0]);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/portfolios/:user_id', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT p.*, c.name, c.price_per_share FROM portfolios p
       JOIN companies c ON p.company_id = c.id
       WHERE p.user_id = $1`,
      [req.params.user_id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/transactions/:user_id', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT t.*, c.name FROM transactions t
       JOIN companies c ON t.company_id = c.id
       WHERE t.user_id = $1 ORDER BY t.created_at DESC`,
      [req.params.user_id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/companies', async (req, res) => {
  try {
    const { name, description, price_per_share, available_shares } = req.body;
    const result = await pool.query(
      'INSERT INTO companies (name, description, price_per_share, available_shares) VALUES ($1, $2, $3, $4) RETURNING *',
      [name, description, price_per_share, available_shares]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Route pour la page d'accueil
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, async () => {
  await initDB();
  console.log(`🚀 Serveur démarré sur le port ${PORT}`);
});
