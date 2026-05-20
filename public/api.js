const API_URL = window.location.origin + '/api';

const api = {
  users: {
    create: async (email, name) => {
      const res = await fetch(`${API_URL}/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, name })
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    }
  },
  
  companies: {
    list: async () => {
      const res = await fetch(`${API_URL}/companies`);
      if (!res.ok) throw new Error('Erreur de chargement');
      return res.json();
    }
  },
  
  transactions: {
    buy: async (user_id, company_id, quantity) => {
      const res = await fetch(`${API_URL}/transactions/buy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id, company_id, quantity })
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    
    sell: async (user_id, company_id, quantity) => {
      const res = await fetch(`${API_URL}/transactions/sell`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id, company_id, quantity })
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    
    history: async (user_id) => {
      const res = await fetch(`${API_URL}/transactions/${user_id}`);
      if (!res.ok) throw new Error('Erreur de chargement');
      return res.json();
    }
  },
  
  portfolios: {
    get: async (user_id) => {
      const res = await fetch(`${API_URL}/portfolios/${user_id}`);
      if (!res.ok) throw new Error('Erreur de chargement');
      return res.json();
    }
  }
};
