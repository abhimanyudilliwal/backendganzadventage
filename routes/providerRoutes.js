const express = require('express');
const router = express.Router();
const { listPublicProviders } = require('../controllers/providerController');

router.get('/', listPublicProviders);

module.exports = router;
