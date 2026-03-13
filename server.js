require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
const session = require('express-session');
const cookieParser = require('cookie-parser');

const Lead = require('./models/Lead');
const Setting = require('./models/Setting');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(session({
    secret: process.env.SESSION_SECRET || 'secret',
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false, maxAge: 1000 * 60 * 60 * 24 } // 1 day
}));

// Configure EJS for SSR Admin Panel
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('✅ Connected to MongoDB'))
  .catch(err => console.error('❌ MongoDB connection error:', err));


// --- HELPER FUNCTION: Get/Set Settings ---
async function getSetting(key, defaultValue) {
    let setting = await Setting.findOne({ key });
    if (!setting) {
        setting = await Setting.create({ key, value: defaultValue });
    }
    return setting.value;
}
async function updateSetting(key, value) {
    await Setting.findOneAndUpdate({ key }, { value }, { upsert: true });
}


// --- API ROUTES FOR REACT FRONTEND ---

// 1. Get Settings (WhatsApp Link & record Page View)
app.get('/api/settings', async (req, res) => {
    try {
        const link = await getSetting('whatsappLink', 'https://chat.whatsapp.com/default_link_here');
        
        // Track unique view (rudimentary counter, can be improved)
        const currentViews = await getSetting('pageViews', 0);
        await updateSetting('pageViews', parseInt(currentViews) + 1);

        res.json({ whatsappLink: link });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Server error' });
    }
});

// 2. Submit Lead Form
app.post('/api/leads', async (req, res) => {
    try {
        const { name, whatsapp, email } = req.body;
        
        // Save to DB
        const newLead = new Lead({ name, whatsapp, email });
        await newLead.save();

        // Fetch current whatsapp link to redirect
        const waLink = await getSetting('whatsappLink', 'https://chat.whatsapp.com/default_link_here');

        res.json({ success: true, redirectUrl: waLink });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to submit lead processing.' });
    }
});


// --- ADMIN PANEL ROUTES (SERVER-SIDE RENDERED) ---

// Auth Middleware
const requireAdmin = (req, res, next) => {
    if (req.session.isAdmin) {
        return next();
    }
    res.redirect('/admin/login');
};

app.get('/admin/login', (req, res) => {
    if (req.session.isAdmin) return res.redirect('/admin');
    res.render('login', { error: req.session.error || null });
    req.session.error = null; // clear error after showing
});

app.post('/admin/login', (req, res) => {
    const { username, password } = req.body;
    if (username === process.env.ADMIN_USERNAME && password === process.env.ADMIN_PASSWORD) {
        req.session.isAdmin = true;
        res.redirect('/admin');
    } else {
        req.session.error = 'Invalid username or password';
        res.redirect('/admin/login');
    }
});

app.post('/admin/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/admin/login');
});

// Admin Dashboard
app.get('/admin', requireAdmin, async (req, res) => {
    try {
        const leads = await Lead.find().sort({ createdAt: -1 });
        const whatsappLink = await getSetting('whatsappLink', '');
        const pageViews = await getSetting('pageViews', 0);
        
        const success = req.session.success || null;
        req.session.success = null;

        res.render('admin', { leads, whatsappLink, pageViews, success });
    } catch (error) {
        res.status(500).send('Error loading dashboard');
    }
});

// Update WhatsApp Link
app.post('/admin/settings', requireAdmin, async (req, res) => {
    try {
        const { whatsappLink } = req.body;
        await updateSetting('whatsappLink', whatsappLink);
        req.session.success = 'WhatsApp link updated successfully!';
        res.redirect('/admin');
    } catch (error) {
        res.status(500).send('Error updating settings');
    }
});

app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
