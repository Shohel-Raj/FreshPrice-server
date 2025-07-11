require('dotenv').config()
const express = require('express')
const cors = require('cors')
const cookieParser = require('cookie-parser')
const { MongoClient, ServerApiVersion, ObjectId, } = require('mongodb')
const jwt = require('jsonwebtoken')
const port = process.env.PORT || 3000
const app = express()
// middleware
const corsOptions = {
  origin: ['http://localhost:5173', 'http://localhost:5174'],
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
async function run() {
  const db = client.db('FreshPrice')
  const usersCollection = db.collection('users')
  const addCollection = db.collection('advertisements')
  const productCollection = db.collection('Productts')
  const vendorCollection = db.collection('Vendor')

  try {
    // Connect the client to the server	(optional starting in v4.7)
    await client.connect();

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


    app.get('/users', async (req, res) => {
      try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const skip = (page - 1) * limit;
        const emailToSkip = req.query.email;

        const filter = emailToSkip ? { email: { $ne: emailToSkip } } : {};

        const totalUsers = await usersCollection.countDocuments(filter);
        const users = await usersCollection
          .find(filter)
          .skip(skip)
          .limit(limit)
          .toArray();

        res.status(200).json({
          users,
          totalUsers,
          currentPage: page,
          totalPages: Math.ceil(totalUsers / limit),
        });
      } catch (error) {
        console.error('Error fetching users:', error);
        res.status(500).json({ message: 'Internal server error' });
      }
    });


    // get a user's role
    app.get('/user/role/:email', async (req, res) => {
      const email = req.params.email
      const result = await usersCollection.findOne({ email })
      if (!result) return res.status(404).send({ message: 'User Not Found.' })
      res.send({ role: result?.role })
    })


    // admin use role update 
    app.patch('/users/:id', async (req, res) => {
      const { id } = req.params;
      const { role } = req.body;

      const status = (role === 'admin' || role === 'vendor') ? 'verified' : 'not-verified';

      const result = await usersCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: { role, status } }
      );

      res.send(result);
    });

    // ---------------------------------------user end-points start ---------------------------------



    // ---------------------------------------products end-points start ---------------------------------

    app.post('/products', async (req, res) => {
      const productData = req.body;
      const result = await productCollection.insertOne(productData);
      res.send(result)
    })
    app.get('/products', async (req, res) => {
      const vendorEmail = req.query.vendor;
      // return  console.log(vendorEmail);
      const result = await productCollection.find({ vendorEmail }).toArray();
      res.send(result);
    });

    // patch ads 
    app.patch('/products/:id', async (req, res) => {
      const id = req.params.id;
      const updateData = req.body;
      const result = await productCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: updateData }
      );
      res.send(result);
    });

    // delete product 
    app.delete('/products/:id', async (req, res) => {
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

        const query = {};

        // ✅ Only apply date filter if valid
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




    // ---------------------------------------ads end-points start ---------------------------------
    // save vendor added advertisement to db
    app.post('/advertisements', async (req, res) => {
      const advertisement = req.body;
      const result = await addCollection.insertOne(advertisement);
      res.send(result)
    })

    // Get ads by vendor (requires vendorEmail in query)
    app.get('/ads', async (req, res) => {
      const { vendorEmail } = req.query;
      const result = await addCollection.find({ email: vendorEmail }).toArray();
      res.send(result);
    });

    // update ads 
    app.put('/ads/:id', async (req, res) => {
      const id = req.params.id;
      const updateData = req.body;
      const result = await addCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: updateData }
      );
      res.send(result);
    });

    // delete ads 
    app.delete('/ads/:id', async (req, res) => {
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
    app.post('/featured-vendors', async (req, res) => {
      const Vendor = req.body;
      const result = await vendorCollection.insertOne(Vendor);
      res.send(result)
    })


    app.get('/featured-vendors', async (req, res) => {
      try {
        const limit = parseInt(req.query.limit) || 6;

        // Assuming you have a vendorCollection set up
        const vendors = await vendorCollection.find({
          $or: [
            { vendorStatus : 'verified' },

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


    // Send a ping to confirm a successful connection
    await client.db('admin').command({ ping: 1 })
    console.log(
      'Pinged your deployment. You successfully connected to MongoDB!'
    )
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
