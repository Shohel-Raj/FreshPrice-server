require('dotenv').config()
const express = require('express')
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const cors = require('cors')
const cookieParser = require('cookie-parser')
const { MongoClient, ServerApiVersion, ObjectId, } = require('mongodb')
const jwt = require('jsonwebtoken')
const port = process.env.PORT || 3000
const app = express()
// middleware
const corsOptions = {
  origin: ['http://localhost:5173', 'http://localhost:5174','https://price-tracker-local.web.app'],
  credentials: true,
  optionSuccessStatus: 200,
}
app.use(cors(corsOptions))

app.use(express.json())
app.use(cookieParser())


// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(process.env.MONGODB_URI, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
})

const verifyToken = (req, res, next) => {
  const authHeader = req.headers?.authorization;


  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).send({ message: 'Unauthorized access: No token provided' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
    req.decoded = decoded; // You can now access `req.decoded.email`, `role`, etc.
    next();
  } catch (error) {
    console.error('JWT verification failed:', error.message);
    return res.status(401).send({ message: 'Unauthorized access: Invalid token' });
  }
};

async function run() {
  const db = client.db('FreshPrice')
  const usersCollection = db.collection('users')
  const addCollection = db.collection('advertisements')
  const productCollection = db.collection('Productts')
  const vendorCollection = db.collection('Vendor')
  const ordersCollection = db.collection('oders')
  const watchlistCollection = db.collection('Watchlist')
  const reviewCollection = db.collection('reviews')

  try {
    // Connect the client to the server	(optional starting in v4.7)
    // await client.connect();



    // Generate jwt token
    app.post('/jwt', async (req, res) => {
      const email = req.body
      if (!email?.email) {
        return res.status(400).send({ error: 'Invalid email' })
      }

      const token = jwt.sign({ email: email.email }, process.env.ACCESS_TOKEN_SECRET, {
        expiresIn: '365d',
      })

      // 👉 No res.cookie()
      res.send({ success: true, token })
    })
    const verifyAdmin = async (req, res, next) => {
      const email = req?.decoded?.email
      const user = await usersCollection.findOne({
        email,
      })
      if (!user || user?.role !== 'admin')
        return res
          .status(403)
          .send({ message: 'Admin only Actions!', role: user?.role })

      next()
    }
    // ---------------------------------------user end-points start ---------------------------------
    // save or update a users info in db
    app.post('/user', async (req, res) => {
      const userData = req.body
      userData.role = 'user'
      userData.status = 'not-verified'
      userData.created_at = new Date().toISOString()
      userData.last_loggedIn = new Date().toISOString()
      const query = {
        email: userData?.email,
      }
      const alreadyExists = await usersCollection.findOne(query)
      if (!!alreadyExists) {
        const result = await usersCollection.updateOne(query, {
          $set: { last_loggedIn: new Date().toISOString() },
        })
        return res.send(result)
      }

      const result = await usersCollection.insertOne(userData)
      res.send(result)
    })


    app.get('/admin/users', verifyToken, verifyAdmin, async (req, res) => {
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 10;
      const skip = (page - 1) * limit;
      const emailToSkip = req.query.email;
      const search = req.query.search || '';

      const filter = {
        email: { $ne: emailToSkip },
        $or: [
          { name: { $regex: search, $options: 'i' } },
          { email: { $regex: search, $options: 'i' } }
        ]
      };

      const totalUsers = await usersCollection.countDocuments(filter);
      const users = await usersCollection.find(filter).skip(skip).limit(limit).toArray();

      res.send({
        users,
        totalUsers,
        currentPage: page,
        totalPages: Math.ceil(totalUsers / limit)
      });
    });




    // get a user's role
    app.get('/user/role/:email', verifyToken, async (req, res) => {
      const email = req.params.email
      const result = await usersCollection.findOne({ email })
      if (!result) return res.status(404).send({ message: 'User Not Found.' })
      res.send({ role: result?.role })
    })


    // admin use role update 
    app.patch('/users/:id', verifyToken, verifyAdmin, async (req, res) => {
      const { id } = req.params;
      const { role } = req.body;

      const status = role;

      const result = await usersCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: {  status } }
      );

      res.send(result);
    });

    // GET /admin/vendors?page=1&limit=10&status=verified|pending|rejected (optional)
    app.get('/admin/vendors', verifyToken, verifyAdmin, async (req, res) => {
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 10;
      const status = req.query.status;

      const query = status ? { vendorStatus: status } : {};

      try {
        const total = await vendorCollection.countDocuments(query);
        const vendors = await vendorCollection
          .find(query)
          .skip((page - 1) * limit)
          .limit(limit)
          .toArray();

        res.send({
          vendors,
          totalPages: Math.ceil(total / limit),
          currentPage: page,
          totalItems: total,
        });
      } catch (error) {
        console.error('Failed to fetch vendors:', error);
        res.status(500).send({ error: 'Internal server error' });
      }
    });

    // PATCH /admin/vendor/status/:id
 app.patch('/admin/vendor/status/:id', verifyToken, verifyAdmin, async (req, res) => {
  const vendorId = req.params.id;
  const { status, email } = req.body;

  if (!status) {
    return res.status(400).json({ error: 'Status field is required.' });
  }

  if (!ObjectId.isValid(vendorId)) {
    return res.status(400).json({ error: 'Invalid vendor ID.' });
  }

  try {
    // Step 1: Check if vendor exists
    const vendor = await vendorCollection.findOne({ _id: new ObjectId(vendorId) });

    if (!vendor) {
      return res.status(404).json({ error: 'Vendor not found.' });
    }

    // Step 2: Update vendor status if different
    if (vendor.vendorStatus === status) {
      return res.status(409).json({ error: 'Vendor status is already set to this value.' });
    }

    await vendorCollection.updateOne(
      { _id: new ObjectId(vendorId) },
      { $set: { vendorStatus: status } }
    );

    // Step 3: Optionally update user's role to 'vendor' if not already
    if (email && status==='verified') {
      const user = await usersCollection.findOne({ email });

      if (user && user.role !== 'vendor') {
        await usersCollection.updateOne(
          { email },
          { $set: { role: 'vendor' } }
        );
      }
    }

    res.json({ success: true, message: 'Vendor status updated successfully.' });
  } catch (error) {
    console.error('Error updating vendor status:', error);
    res.status(500).json({ error: 'Internal server error.' });
  }
});
    // GET /admin/orders?page=1&limit=10&status=pending
    app.get('/admin/orders', verifyToken, verifyAdmin, async (req, res) => {
      try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const status = req.query.status;

        const filter = status ? { status } : {};
        const skip = (page - 1) * limit;

        const [orders, totalOrders] = await Promise.all([
          ordersCollection.find(filter).skip(skip).limit(limit).toArray(),
          ordersCollection.countDocuments(filter)
        ]);

        res.send({
          orders,
          totalPages: Math.ceil(totalOrders / limit),
          totalOrders
        });
      } catch (error) {
        console.error('Error fetching orders:', error);
        res.status(500).send({ error: 'Internal server error.' });
      }
    });
    app.get('/admin/recent-orders', verifyToken, verifyAdmin, async (req, res) => {
      try {
        const recentOrders = await ordersCollection
          .find({})
          .sort({ orderDate: -1 }) // newest first
          .limit(6)
          .toArray();

        res.send(recentOrders);
      } catch (error) {
        console.error('Error fetching recent orders:', error);
        res.status(500).send({ error: 'Internal server error' });
      }
    });

    app.get('/admin/statistics/graph', verifyToken, verifyAdmin, async (req, res) => {
      try {
        const pipeline = (collection, dateField) => ([
          {
            $group: {
              _id: {
                year: { $year: { $toDate: `$${dateField}` } },
                month: { $month: { $toDate: `$${dateField}` } },
              },
              count: { $sum: 1 },
            },
          },
          {
            $sort: { '_id.year': 1, '_id.month': 1 },
          },
          {
            $project: {
              _id: 0,
              year: '$_id.year',
              month: '$_id.month',
              count: 1,
            },
          },
        ]);

        const [userStats, vendorStats, productStats] = await Promise.all([
          client.db('FreshPrice').collection('users').aggregate(pipeline('users', 'created_at')).toArray(),
          client.db('FreshPrice').collection('Vendor').aggregate(pipeline('Vendor', 'createdAt')).toArray(),
          client.db('FreshPrice').collection('Productts').aggregate(pipeline('Productts', 'createdAt')).toArray(),
        ]);

        res.send({
          userStats,
          vendorStats,
          productStats,
        });
      } catch (error) {
        console.error('Graph stats error:', error);
        res.status(500).send({ error: 'Failed to generate graph stats' });
      }
    });



    // ---------------------------------------user end-points start ---------------------------------



    // ---------------------------------------products end-points start ---------------------------------


    app.get('/admin/statistics', verifyToken, verifyAdmin, async (req, res) => {
      try {
        const pendingCountPromise = productCollection.countDocuments({ status: 'pending' });
        const verifiedCountPromise = productCollection.countDocuments({ status: 'verified' });
        const userCountPromise = usersCollection.countDocuments({ role: 'user' });
        const vendorCountPromise = vendorCollection.countDocuments({ vendorStatus: 'verified' });

        // Await all counts in parallel
        const [pendingCount, verifiedCount, userCount, vendorCount] = await Promise.all([
          pendingCountPromise,
          verifiedCountPromise,
          userCountPromise,
          vendorCountPromise,
        ]);

        res.send({
          pendingProducts: pendingCount,
          verifiedProducts: verifiedCount,
          totalUsers: userCount,
          totalVendors: vendorCount,
        });
      } catch (error) {
        console.error('Failed to fetch admin statistics:', error);
        res.status(500).send({ error: 'Failed to fetch statistics' });
      }
    });



    app.get('/admin/products', verifyToken, verifyAdmin, async (req, res) => {
      try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const status = req.query.status;

        const query = {};
        if (status) {
          query.status = status;
        }

        const skip = (page - 1) * limit;

        const total = await productCollection.countDocuments(query);
        const products = await productCollection
          .find(query)
          .skip(skip)
          .limit(limit)
          .toArray();

        res.send({ total, products });
      } catch (error) {
        console.error('Failed to fetch admin products:', error);
        res.status(500).send({ error: 'Internal Server Error' });
      }
    });
    app.put('/admin/products/:id', verifyToken, verifyAdmin, async (req, res) => {
      const id = req.params.id;
      const { status, feedback = '' } = req.body;

      try {
        const result = await productCollection.updateOne(
          { _id: new ObjectId(id) },
          {
            $set: {
              status,
              feedback,
            },
          }
        );
        res.send(result);
      } catch (error) {
        console.error('Failed to update product status:', error);
        res.status(500).send({ error: 'Failed to update product' });
      }
    });

    app.delete('/admin/products/:id', verifyToken, verifyAdmin, async (req, res) => {
      const id = req.params.id;

      try {
        const result = await productCollection.deleteOne({ _id: new ObjectId(id) });
        res.send(result);
      } catch (error) {
        console.error('Failed to delete product:', error);
        res.status(500).send({ error: 'Failed to delete product' });
      }
    });




    app.post('/products', verifyToken, async (req, res) => {
      const productData = req.body;
      const result = await productCollection.insertOne(productData);
      res.send(result)
    })
    app.get('/products', verifyToken, async (req, res) => {
      const vendorEmail = req.query.vendor;
      // return  console.log(vendorEmail);
      const result = await productCollection.find({ vendorEmail }).toArray();
      res.send(result);
    });

    // patch ads 
    app.patch('/products/:id', verifyToken, async (req, res) => {
      const id = req.params.id;
      const updateData = req.body;
      const result = await productCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: updateData }
      );
      res.send(result);
    });

    // delete product 
    app.delete('/products/:id', verifyToken, async (req, res) => {
      const id = req.params.id;
      const result = await productCollection.deleteOne({ _id: new ObjectId(id) });
      res.send(result);
    });

    // ---------------------------------------products end-points end ---------------------------------
    app.get('/total/products', async (req, res) => {
      try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 12;
        const skip = (page - 1) * limit;
        const sort = req.query.sort || 'desc';
        const filterDate = req.query.date;

        const query = {
          status: 'verified', // ✅ Only fetch verified products
        };

        // ✅ Apply date filter if valid
        if (filterDate && !isNaN(new Date(filterDate))) {
          query['prices'] = {
            $elemMatch: {
              date: filterDate,
            },
          };
        }

        const sortOption = { 'prices.price': sort === 'asc' ? 1 : -1 };

        const total = await productCollection.countDocuments(query);

        const products = await productCollection
          .find(query)
          .sort(sortOption)
          .skip(skip)
          .limit(limit)
          .toArray();

        res.send({ total, products });
      } catch (err) {
        console.error('Error fetching products:', err);
        res.status(500).send({ error: 'Failed to fetch products' });
      }
    });

    app.get('/products/:id', verifyToken, async (req, res) => {
      const id = req.params.id;
      const result = await productCollection.findOne({ _id: new ObjectId(id) });
      res.send(result);
    });



    // ---------------------------------------ads end-points start ---------------------------------
    // save vendor added advertisement to db
    app.post('/advertisements', verifyToken, async (req, res) => {
      const advertisement = req.body;
      const result = await addCollection.insertOne(advertisement);
      res.send(result)
    })

    // Get ads by vendor (requires vendorEmail in query)
    app.get('/ads', verifyToken, async (req, res) => {
      const { vendorEmail, status, page = 1, limit = 10 } = req.query;

      const query = {};
      if (vendorEmail) query.vendorEmail = vendorEmail;
      if (status) query.status = status;

      const skip = (parseInt(page) - 1) * parseInt(limit);
      const total = await addCollection.countDocuments(query);

      const ads = await addCollection.find(query)
        .skip(skip)
        .limit(parseInt(limit))
        .toArray();

      res.send({ ads, total });
    });



    // update ads 
    app.put('/ads/:id', verifyToken, async (req, res) => {
      const id = req.params.id;
      const updateData = req.body;
      const result = await addCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: updateData }
      );
      res.send(result);
    });

    // delete ads 
    app.delete('/ads/:id', verifyToken, async (req, res) => {
      const id = req.params.id;
      const result = await addCollection.deleteOne({ _id: new ObjectId(id) });
      res.send(result);
    });

    // ---------------------------------------ads end-points end ---------------------------------
    // Get all active advertisements
    app.get('/advertisements', async (req, res) => {
      try {
        const ads = await addCollection
          .find({ status: 'approved' }) // only show approved ads
          .sort({ createdAt: -1 }) // newest first
          .toArray();

        res.status(200).json(ads);
      } catch (error) {
        console.error('Error fetching ads:', error);
        res.status(500).json({ message: 'Internal server error' });
      }
    });
    // ---------------------------------------vendor end-points added ---------------------------------

    app.get('/self/vendor/info', verifyToken, async (req, res) => {
      const email = req.query.email;

      if (!email) {
        return res.status(400).send({ message: 'Email query is required' });
      }

      try {
        const vendor = await vendorCollection.findOne({ email });
        if (!vendor) {
          return res.status(404).send({ message: 'Vendor not found' });
        }
        res.send(vendor);
      } catch (error) {
        res.status(500).send({ message: 'Internal server error', error });
      }
    });


    app.post('/featured-vendors', async (req, res) => {
      const Vendor = req.body;
      const result = await vendorCollection.insertOne(Vendor);
      res.send(result)
    })

    // Check if user has applied as a vendor (returns true/false)
    app.get('/featured-vendors/:email', async (req, res) => {
      const email = req.params.email;
      const vendor = await vendorCollection.findOne({ email });

      if (!vendor) {
        return res.json({ applied: false }); // <- Important: always return applied
      }

      res.json({ applied: true }); // <- only return true if vendor found
    });


    app.get('/featured-vendors', async (req, res) => {
      try {
        const limit = parseInt(req.query.limit) || 8;

        // Assuming you have a vendorCollection set up
        const vendors = await vendorCollection.find({
          $or: [
            { vendorStatus: 'verified' },

          ]
        })
          .limit(limit)
          .toArray();

        res.send(vendors);
      } catch (err) {
        console.error('Error fetching featured vendors:', err);
        res.status(500).send({ message: 'Internal Server Error' });
      }
    });

    // ---------------------------------------vendor end-points added ---------------------------------
    app.get('/grouped-by-market', async (req, res) => {
      try {
        const groupedProducts = await productCollection.aggregate([
          {
            $lookup: {
              from: 'Vendor',
              localField: 'vendorEmail',
              foreignField: 'email',
              as: 'vendorInfo',
            },
          },
          { $unwind: '$vendorInfo' },
          {
            $match: {
              $expr: {
                $eq: ['$marketName', '$vendorInfo.location'],
              },
            },
          },
          {
            $group: {
              _id: '$marketName',
              products: {
                $push: {
                  _id: '$_id',
                  vendorEmail: '$vendorEmail',
                  vendorName: '$vendorName',
                  itemName: '$itemName',
                  marketDescription: '$marketDescription',
                  itemDescription: '$itemDescription',
                  status: '$status',
                  image: '$image',
                  unitPrice: '$unitPrice',
                  date: '$date',
                  prices: '$prices',
                },
              },
            },
          },
          {
            $project: {
              _id: 0,
              marketName: '$_id',
              products: 1,
            },
          },
        ]).toArray();

        res.status(200).json(groupedProducts);
      } catch (error) {
        console.error('[GET /grouped-by-market] Aggregation error:', error);
        res.status(500).json({ message: 'Internal server error' });
      }
    });

    app.post('/create-payment-intent', async (req, res) => {
      const { amount } = req.body;

      if (!amount || amount <= 0) {
        return res.status(400).json({ error: 'Invalid amount' });
      }

      try {
        const paymentIntent = await stripe.paymentIntents.create({
          amount: Math.round(amount * 100), // Convert to cents
          currency: 'usd',
          payment_method_types: ['card'],
        });

        res.send({ clientSecret: paymentIntent.client_secret });
      } catch (error) {
        console.error('Payment Intent Error:', error);
        res.status(500).json({ error: 'Failed to create payment intent' });
      }
    });
    // save order data in orders collection in db
    app.post('/order', async (req, res) => {
      const orderData = req.body
      const result = await ordersCollection.insertOne(orderData)
      res.send(result)
    })
    app.get('/orders/:userEmail', verifyToken, async (req, res) => {
      const { userEmail } = req.params;

      try {
        const orders = await ordersCollection
          .find({ userEmail })
          .sort({ orderDate: -1 }) // newest first
          .toArray();

        res.send(orders);
      } catch (err) {
        console.error('Error fetching orders:', err);
        res.status(500).send({ error: 'Failed to get orders' });
      }
    });


    // watchlist
    app.get('/watchlist/:userEmail', async (req, res) => {
      const { userEmail } = req.params;

      try {
        const items = await watchlistCollection
          .find({ userEmail })
          .sort({ addedAt: -1 })
          .toArray();

        // Fetch full product details
        const populated = await Promise.all(
          items.map(async (item) => {
            const product = await productCollection.findOne({ _id: new ObjectId(item.productId) });

            return {
              ...item,
              product,
            };
          })
        );

        res.send(populated);
      } catch (err) {
        console.error('Error fetching watchlist with products:', err);
        res.status(500).send({ error: 'Failed to get watchlist' });
      }
    });
    app.post('/watchlist/add', async (req, res) => {
      const { userEmail, productId } = req.body;

      if (!userEmail || !productId) {
        return res.status(400).send({ error: 'Missing required fields' });
      }

      try {
        const existing = await watchlistCollection.findOne({ userEmail, productId });

        if (existing) {
          return res.status(409).send({ message: 'Already in watchlist' });
        }

        const result = await watchlistCollection.insertOne({
          userEmail,
          productId,
          addedAt: new Date(),
        });

        res.send({ success: true, insertedId: result.insertedId });
      } catch (err) {
        console.error('Error adding to watchlist:', err);
        res.status(500).send({ error: 'Failed to add to watchlist' });
      }
    });
    app.delete('/watchlist/:userEmail/:productId', async (req, res) => {
      const { userEmail, productId } = req.params;

      try {
        const result = await watchlistCollection.deleteOne({ userEmail, productId });
        if (result.deletedCount > 0) {
          res.send({ success: true });
        } else {
          res.status(404).send({ error: 'Item not found in watchlist' });
        }
      } catch (err) {
        console.error('Error deleting from watchlist:', err);
        res.status(500).send({ error: 'Failed to delete from watchlist' });
      }
    });

    // -------------------- review ------------------

    app.post('/reviews', verifyToken, async (req, res) => {
      const review = req.body;
      review.createdAt = new Date();
      const result = await reviewCollection.insertOne(review);
      res.send(result);
    });


    app.get('/reviews/:productId', verifyToken, async (req, res) => {
      const { productId } = req.params;
      const reviews = await reviewCollection
        .find({ productId })
        .sort({ createdAt: -1 })
        .toArray();
      res.send(reviews);
    });
    app.get('/products/price-history/:productId', verifyToken, async (req, res) => {
      const { productId } = req.params;

      try {

        const product = await productCollection.findOne(
          { _id: new ObjectId(productId) },
          { projection: { prices: 1 } }
        );

        if (!product) {
          return res.status(404).send({ error: 'Product not found' });
        }

        // Sort prices by createdAt ascending
        const sortedPrices = product.prices?.sort((a, b) =>
          new Date(a.createdAt) - new Date(b.createdAt)
        ) || [];

        res.send(sortedPrices);
      } catch (error) {
        console.error('Failed to fetch price history:', error);
        res.status(500).send({ error: 'Internal server error' });
      }
    });


    // ------------------- tranding for user -----------------------------

    app.get('/distinct-item-names', verifyToken, async (req, res) => {
      try {
        const search = req.query.search || '';

        const pipeline = [
          {
            $match: {
              status: 'verified',
              itemName: { $regex: search, $options: 'i' }, // optional search
            },
          },
          {
            $group: {
              _id: '$itemName',
            },
          },
          {
            $sort: { _id: 1 }, // sort alphabetically
          },
          {
            $project: {
              _id: 0,
              itemName: '$_id',
            },
          },
        ];

        const result = await productCollection.aggregate(pipeline).toArray();
        const itemNames = result.map(item => item.itemName);

        res.send(itemNames);
      } catch (err) {
        console.error('Failed to get item names:', err);
        res.status(500).send({ error: 'Failed to get item names' });
      }
    });
    app.get('/products/price-trends/:itemName', verifyToken, async (req, res) => {
      const { itemName } = req.params;

      try {
        const result = await productCollection.aggregate([
          {
            $match: {
              itemName: itemName,
              status: 'verified',
            },
          },
          {
            $unwind: '$prices',
          },
          {
            $project: {
              vendorName: 1,
              vendorEmail: 1,
              date: '$prices.date',
              price: '$prices.price',
            },
          },
          {
            $group: {
              _id: '$vendorEmail',
              vendorName: { $first: '$vendorName' },
              prices: {
                $push: {
                  date: '$date',
                  price: '$price',
                },
              },
            },
          },
        ]).toArray();

        res.send(result);
      } catch (err) {
        console.error('Failed to get price trends:', err);
        res.status(500).send({ error: 'Failed to get price trends' });
      }
    });


    app.get('/lowest-price-product', async (req, res) => {
      try {
        const lowestPriceProducts = await productCollection
          .find({ status: 'verified' }) // Optional: Only show verified items
          .sort({ unitPrice: 1 })       // 1 for ascending order (lowest first)
          .limit(8)
          .toArray();

        res.send(lowestPriceProducts);
      } catch (error) {
        console.error('Error fetching lowest priced products:', error);
        res.status(500).send({ message: 'Failed to fetch products.' });
      }
    });


    // Send a ping to confirm a successful connection
    // await client.db('admin').command({ ping: 1 })
    // console.log(
    //   'Pinged your deployment. You successfully connected to MongoDB!'
    // )
  } finally {
    // Ensures that the client will close when you finish/error
  }
}
run().catch(console.dir)

app.get('/', (req, res) => {
  res.send('Hello from FreshPrice Server..')
})

app.listen(port, () => {
  console.log(`FreshPrice is running on port ${port}`)
})
