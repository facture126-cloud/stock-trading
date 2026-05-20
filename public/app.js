class App {
  constructor() {
    this.user = null;
    this.currentPage = 'companies';
    this.companies = [];
    this.portfolio = [];
    this.history = [];
    this.init();
  }

  init() {
    const stored = localStorage.getItem('user');
    if (stored) {
      this.user = JSON.parse(stored);
      this.render();
    } else {
      this.showLoginPage();
    }
  }

  showLoginPage() {
    document.getElementById('app').innerHTML = `
      <div class="login-container">
        <div class="login-card">
          <h1>📈 Stock Trading</h1>
          <form id="loginForm">
            <div class="form-group">
              <input 
                type="email" 
                id="email" 
                placeholder="Email" 
                required
                class="form-input"
              >
            </div>
            <div class="form-group">
              <input 
                type="text" 
                id="name" 
                placeholder="Nom" 
                required
                class="form-input"
              >
            </div>
            <button type="submit" class="btn btn-primary">Se connecter</button>
            <div id="error" class="error-message" style="display:none;"></div>
          </form>
        </div>
      </div>
    `;

    document.getElementById('loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('email').value;
      const name = document.getElementById('name').value;
      
      try {
        this.user = await api.users.create(email, name);
        localStorage.setItem('user', JSON.stringify(this.user));
        this.render();
      } catch (err) {
        const errorDiv = document.getElementById('error');
        errorDiv.textContent = err.message;
        errorDiv.style.display = 'block';
      }
    });
  }

  render() {
    const navbar = `
      <div class="navbar">
        <div class="navbar-brand">📈 Stock Trading</div>
        <div class="navbar-menu">
          <button class="nav-button ${this.currentPage === 'companies' ? 'active' : ''}" 
                  onclick="app.setPage('companies')">Entreprises</button>
          <button class="nav-button ${this.currentPage === 'portfolio' ? 'active' : ''}" 
                  onclick="app.setPage('portfolio')">Portefeuille</button>
          <button class="nav-button ${this.currentPage === 'history' ? 'active' : ''}" 
                  onclick="app.setPage('history')">Historique</button>
          <span class="nav-user">${this.user.name}</span>
          <button class="nav-button btn-logout" onclick="app.logout()">Déconnexion</button>
        </div>
      </div>
    `;

    let content = '';
    switch(this.currentPage) {
      case 'companies':
        content = this.renderCompaniesPage();
        break;
      case 'portfolio':
        content = this.renderPortfolioPage();
        break;
      case 'history':
        content = this.renderHistoryPage();
        break;
    }

    document.getElementById('app').innerHTML = navbar + '<div class="container">' + content + '</div>' +
      '<div id="tradeModal" class="modal"></div>';
  }

  renderCompaniesPage() {
    return `
      <div class="card">
        <div class="card-title">Entreprises disponibles</div>
        <div id="companiesList" class="card-content">
          <div class="loading">
            <div class="spinner"></div>
            Chargement des entreprises...
          </div>
        </div>
      </div>
    `;
  }

  renderPortfolioPage() {
    return `
      <div class="card">
        <div class="card-title">Mon Portefeuille</div>
        <div id="portfolioTotal" style="font-size: 1.5rem; font-weight: bold; margin-bottom: 20px; color: #28a745;">
          Valeur totale: <span id="totalValue">0.00</span>€
        </div>
        <div id="portfolioList" class="card-content">
          <div class="loading">
            <div class="spinner"></div>
            Chargement du portefeuille...
          </div>
        </div>
      </div>
    `;
  }

  renderHistoryPage() {
    return `
      <div class="card">
        <div class="card-title">Historique des Transactions</div>
        <div id="historyList"></div>
      </div>
    `;
  }

  setPage(page) {
    this.currentPage = page;
    this.render();
    this.loadPageData();
  }

  loadPageData() {
    switch(this.currentPage) {
      case 'companies':
        this.loadCompanies();
        break;
      case 'portfolio':
        this.loadPortfolio();
        break;
      case 'history':
        this.loadHistory();
        break;
    }
  }

  async loadCompanies() {
    try {
      this.companies = await api.companies.list();
      const list = document.getElementById('companiesList');
      
      list.innerHTML = this.companies.map(company => `
        <div class="card-item">
          <div class="card-item-header">
            <div class="card-item-title">${company.name}</div>
          </div>
          <div class="card-item-subtitle">${company.description || ''}</div>
          <div class="card-item-details">
            <div class="card-item-detail">
              <span class="card-item-label">Prix/part:</span>
              <span class="card-item-value price">${company.price_per_share.toFixed(2)}€</span>
            </div>
            <div class="card-item-detail">
              <span class="card-item-label">Parts disponibles:</span>
              <span class="card-item-value">${company.available_shares}</span>
            </div>
          </div>
          <button class="btn btn-success" onclick="app.openBuyModal(${company.id}, '${company.name}', ${company.price_per_share})">
            Acheter
          </button>
        </div>
      `).join('');
    } catch (err) {
      document.getElementById('companiesList').innerHTML = 
        `<div class="error-message">Erreur: ${err.message}</div>`;
    }
  }

  async loadPortfolio() {
    try {
      this.portfolio = await api.portfolios.get(this.user.id);
      const list = document.getElementById('portfolioList');
      
      const total = this.portfolio.reduce((sum, item) => 
        sum + (item.quantity * item.price_per_share), 0
      );
      document.getElementById('totalValue').textContent = total.toFixed(2);
      
      if (this.portfolio.length === 0) {
        list.innerHTML = '<p style="grid-column: 1/-1; text-align: center; color: #999;">Votre portefeuille est vide</p>';
        return;
      }
      
      list.innerHTML = this.portfolio.map(item => `
        <div class="card-item">
          <div class="card-item-header">
            <div class="card-item-title">${item.name}</div>
            <span class="badge" style="background: #e7f3ff; color: #007bff;">x${item.quantity}</span>
          </div>
          <div class="card-item-details">
            <div class="card-item-detail">
              <span class="card-item-label">Prix moyen:</span>
              <span class="card-item-value">${item.average_price.toFixed(2)}€</span>
            </div>
            <div class="card-item-detail">
              <span class="card-item-label">Valeur actuelle:</span>
              <span class="card-item-value price">${(item.quantity * item.price_per_share).toFixed(2)}€</span>
            </div>
          </div>
          <button class="btn btn-danger" onclick="app.openSellModal(${item.company_id}, '${item.name}', ${item.price_per_share}, ${item.quantity})">
            Vendre
          </button>
        </div>
      `).join('');
    } catch (err) {
      document.getElementById('portfolioList').innerHTML = 
        `<div class="error-message">Erreur: ${err.message}</div>`;
    }
  }

  async loadHistory() {
    try {
      this.history = await api.transactions.history(this.user.id);
      const list = document.getElementById('historyList');
      
      if (this.history.length === 0) {
        list.innerHTML = '<p style="text-align: center; color: #999;">Aucune transaction</p>';
        return;
      }
      
      list.innerHTML = `
        <table class="table">
          <thead>
            <tr>
              <th>Entreprise</th>
              <th>Type</th>
              <th>Quantité</th>
              <th>Prix/part</th>
              <th>Montant</th>
              <th>Statut</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            ${this.history.map(tx => `
              <tr>
                <td>${tx.name}</td>
                <td><span class="badge ${tx.type === 'buy' ? 'badge-buy' : 'badge-sell'}">
                  ${tx.type === 'buy' ? '🔵 Achat' : '🔴 Vente'}</span></td>
                <td>${tx.quantity}</td>
                <td>${tx.price_per_share.toFixed(2)}€</td>
                <td><strong>${tx.total_amount.toFixed(2)}€</strong></td>
                <td><span class="badge ${tx.status === 'completed' ? 'badge-completed' : 'badge-pending'}">
                  ${tx.status}</span></td>
                <td>${new Date(tx.created_at).toLocaleDateString('fr-FR')}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    } catch (err) {
      document.getElementById('historyList').innerHTML = 
        `<div class="error-message">Erreur: ${err.message}</div>`;
    }
  }

  openBuyModal(companyId, name, price) {
    this.openTradeModal(companyId, name, price, 'buy');
  }

  openSellModal(companyId, name, price, maxQuantity) {
    this.openTradeModal(companyId, name, price, 'sell', maxQuantity);
  }

  openTradeModal(companyId, name, price, type, maxQuantity = null) {
    const modal = document.getElementById('tradeModal');
    modal.innerHTML = `
      <div class="modal-content">
        <div class="modal-header">
          <div class="modal-title">${type === 'buy' ? 'Acheter' : 'Vendre'} ${name}</div>
          <button class="modal-close" onclick="document.getElementById('tradeModal').classList.remove('active')">✕</button>
        </div>
        
        <form id="tradeForm">
          <div class="form-group">
            <label>Quantité</label>
            <input type="number" id="quantity" min="1" value="1" class="form-input" required>
            ${maxQuantity ? `<small style="color: #666;">Max: ${maxQuantity}</small>` : ''}
          </div>
          
          <div class="form-group" style="background: #f9f9f9; padding: 15px; border-radius: 4px;">
            <div style="display: flex; justify-content: space-between; margin-bottom: 10px;">
              <span>Prix unitaire:</span>
              <strong>${price.toFixed(2)}€</strong>
            </div>
            <div style="display: flex; justify-content: space-between; border-top: 1px solid #ddd; padding-top: 10px;">
              <span>Montant total:</span>
              <strong id="totalAmount" style="color: #007bff; font-size: 1.2rem;">${price.toFixed(2)}€</strong>
            </div>
          </div>
          
          <div class="modal-footer">
            <button type="submit" class="btn btn-primary">
              ${type === 'buy' ? 'Confirmer l\'achat' : 'Confirmer la vente'}
            </button>
            <button type="button" class="btn" style="background: #f0f0f0; color: #333;" 
                    onclick="document.getElementById('tradeModal').classList.remove('active')">
              Annuler
            </button>
          </div>
        </form>
      </div>
    `;

    modal.classList.add('active');

    document.getElementById('quantity').addEventListener('input', (e) => {
      const qty = parseInt(e.target.value) || 0;
      const total = qty * price;
      document.getElementById('totalAmount').textContent = total.toFixed(2) + '€';
    });

    document.getElementById('tradeForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const quantity = parseInt(document.getElementById('quantity').value);
      
      if (maxQuantity && quantity > maxQuantity) {
        alert('Quantité insuffisante');
        return;
      }

      try {
        if (type === 'buy') {
          await api.transactions.buy(this.user.id, companyId, quantity);
        } else {
          await api.transactions.sell(this.user.id, companyId, quantity);
        }
        
        modal.classList.remove('active');
        this.setPage(this.currentPage);
        alert('Transaction effectuée avec succès!');
      } catch (err) {
        alert('Erreur: ' + err.message);
      }
    });
  }

  logout() {
    localStorage.removeItem('user');
    this.user = null;
    this.showLoginPage();
  }
}

const app = new App();
