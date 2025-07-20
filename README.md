# 🛒 FreshPrice Server

A powerful RESTful API server for **FreshPrice**, a real-time local market price tracking web application.  
Built with **Node.js**, **Express**, **MongoDB**, **JWT Auth**, and **Stripe** for secure payment processing.

---

## 🚀 Features

- ✅ JWT-based Authentication & Role Authorization
- 👥 User, Admin & Vendor Role Management
- 📦 Product CRUD with verification and filtering
- 📢 Advertisement Management
- 🧾 Order Processing with Stripe Payments
- ⭐ Vendor Applications & Reviews
- 📈 Dashboard Statistics & Price Graphs
- 👁️ Watchlist Management
- 🔍 Price Trends, Item Search, and Market Grouping

---

## 🛠️ Tech Stack

- **Node.js** + **Express**
- **MongoDB Atlas**
- **JWT Authentication**
- **Stripe API** for Payments
- **Dotenv**, **CORS**, **Cookie-parser**

---

## 📁 Environment Variables

Create a `.env` file at the root with the following:

```env
PORT=3000
MONGODB_URI=your_mongodb_uri
ACCESS_TOKEN_SECRET=your_jwt_secret
STRIPE_SECRET_KEY=your_stripe_secret_key
```

---

## 📦 Install & Run

```bash
# Install dependencies
npm install

# Run the server
npm start
```

Server will run at: `http://localhost:3000`

---

## 📌 API Endpoints Overview

### 🔐 Auth

| Method | Endpoint      | Description             |
|--------|---------------|-------------------------|
| POST   | `/jwt`        | Generate JWT Token      |

---

### 👥 Users

| Method | Endpoint             | Description                    |
|--------|----------------------|--------------------------------|
| POST   | `/user`              | Register/Login User            |
| GET    | `/user/role/:email`  | Get user role (JWT required)   |
| GET    | `/admin/users`       | Paginated users (Admin only)   |
| PATCH  | `/users/:id`         | Update user role (Admin only)  |

---

### 🧑‍💼 Vendors

| Method | Endpoint                         | Description                        |
|--------|----------------------------------|------------------------------------|
| GET    | `/admin/vendors`                 | Get vendors (Admin only)          |
| PATCH  | `/admin/vendor/status/:id`       | Update vendor status (Admin only) |
| GET    | `/self/vendor/info?email=...`    | Get vendor by email               |
| POST   | `/featured-vendors`              | Apply to become vendor            |
| GET    | `/featured-vendors`              | Get verified vendors              |
| GET    | `/featured-vendors/:email`       | Check vendor application          |

---

### 📦 Products

| Method | Endpoint                         | Description                         |
|--------|----------------------------------|-------------------------------------|
| POST   | `/products`                      | Add product (Vendor)                |
| GET    | `/products?vendor=...`           | Vendor's products (JWT)            |
| GET    | `/products/:id`                  | Get product details                 |
| PATCH  | `/products/:id`                  | Update product                      |
| DELETE | `/products/:id`                  | Delete product                      |
| GET    | `/total/products`                | Public: paginated verified products |
| GET    | `/lowest-price-product`          | 8 lowest priced products            |
| GET    | `/products/price-history/:id`    | Price history of product            |

---

### 📢 Advertisements

| Method | Endpoint              | Description                 |
|--------|-----------------------|-----------------------------|
| POST   | `/advertisements`     | Create advertisement        |
| GET    | `/ads?vendorEmail=...`| Get ads by vendor           |
| PUT    | `/ads/:id`            | Update ad                   |
| DELETE | `/ads/:id`            | Delete ad                   |
| GET    | `/advertisements`     | Public approved ads         |

---

### 🛒 Orders

| Method | Endpoint                     | Description                   |
|--------|------------------------------|-------------------------------|
| POST   | `/order`                     | Place new order               |
| GET    | `/orders/:userEmail`         | Get user's orders             |
| GET    | `/admin/orders`              | Admin: paginated orders       |
| GET    | `/admin/recent-orders`       | Admin: recent 6 orders        |

---

### 💳 Payments (Stripe)

| Method | Endpoint                 | Description                     |
|--------|--------------------------|---------------------------------|
| POST   | `/create-payment-intent` | Create Stripe payment intent    |

---

### ⭐ Reviews

| Method | Endpoint                | Description              |
|--------|-------------------------|--------------------------|
| POST   | `/reviews`              | Add product review       |
| GET    | `/reviews/:productId`   | Get product reviews      |

---

### 👁️ Watchlist

| Method | Endpoint                            | Description                |
|--------|-------------------------------------|----------------------------|
| POST   | `/watchlist/add`                    | Add to watchlist           |
| GET    | `/watchlist/:userEmail`             | Get user's watchlist       |
| DELETE | `/watchlist/:userEmail/:productId`  | Remove from watchlist      |

---

### 📊 Admin Dashboard

| Method | Endpoint                       | Description                          |
|--------|--------------------------------|--------------------------------------|
| GET    | `/admin/statistics`           | Get dashboard card stats             |
| GET    | `/admin/statistics/graph`     | Get graph data (monthly)             |

---

### 🔍 Smart Features

| Method | Endpoint                            | Description                      |
|--------|-------------------------------------|----------------------------------|
| GET    | `/grouped-by-market`                | Products grouped by market       |
| GET    | `/distinct-item-names?search=...`   | Autocomplete item names          |
| GET    | `/products/price-trends/:itemName`  | Price trend for item (vendors)   |

---

## 📎 License

This project is licensed under the **MIT License**.

---

## 🧑‍💻 Author

**Mohammed Shohel RaJ**  
Frontend + Full-Stack Developer  
[GitHub](https://github.com/mshohelraj)

---

