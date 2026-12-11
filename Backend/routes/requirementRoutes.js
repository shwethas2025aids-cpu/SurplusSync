const express = require('express');
const {
  createRequirement,
  getMyRequirements,
  getRequirementById,
  updateRequirement,
  deleteRequirement,
} = require('../controllers/requirementController');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles, authorizeTradingCapability } = require('../middleware/roleMiddleware');
const { validate, validateObjectId } = require('../middleware/validateMiddleware');
const {
  createRequirementSchema,
  updateRequirementSchema,
  requirementQuerySchema,
} = require('../validation/requirementValidation');

const router = express.Router();

// All requirement routes require an authenticated member with buyer capability
router.use(protect, authorizeRoles('member'), authorizeTradingCapability('buyer'));

router.post('/', validate(createRequirementSchema), createRequirement);
router.get('/', validate(requirementQuerySchema, 'query'), getMyRequirements);
router.get('/my-requirements', validate(requirementQuerySchema, 'query'), getMyRequirements);
router.get('/:id', validateObjectId('id'), getRequirementById);
router.put('/:id', validateObjectId('id'), validate(updateRequirementSchema), updateRequirement);
router.delete('/:id', validateObjectId('id'), deleteRequirement);

module.exports = router;

