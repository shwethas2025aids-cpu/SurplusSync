const express = require('express');
const {
  getOwnProfile,
  updateOwnProfile,
  deleteOwnProfile,
  getPublicBusinessProfile,
} = require('../controllers/userController');
const { protect } = require('../middleware/authMiddleware');
const { validate, validateObjectId } = require('../middleware/validateMiddleware');
const { uploadSingleLogo } = require('../middleware/uploadMiddleware');
const { updateProfileSchema } = require('../validation/userValidation');

const router = express.Router();

// Own profile management (must be declared before /:id)
router.get('/profile', protect, getOwnProfile);
router.put('/profile', protect, uploadSingleLogo, validate(updateProfileSchema), updateOwnProfile);
router.delete('/profile', protect, deleteOwnProfile);

// Public business profile view
router.get('/:id', validateObjectId('id'), getPublicBusinessProfile);

module.exports = router;

