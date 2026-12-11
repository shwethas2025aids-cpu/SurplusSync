const express = require('express');
const { getMyActivities } = require('../controllers/activityController');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validateMiddleware');
const { activityQuerySchema } = require('../validation/messageValidation');

const router = express.Router();

router.use(protect);

router.get('/', validate(activityQuerySchema, 'query'), getMyActivities);

module.exports = router;

