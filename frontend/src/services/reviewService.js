import api from './api';

/**
 * Submit a review for a Completed transaction (buyer only, 1 review per transaction).
 * @route POST /api/reviews
 */
export async function createReview(payload) {
  const response = await api.post('/reviews', {
    transactionId: payload.transactionId,
    rating: Number(payload.rating),
    comment: payload.comment,
  });
  return response.data;
}

/**
 * Fetch visible reviews and 1–5 star rating distribution for a seller business.
 * @route GET /api/reviews/business/:sellerId
 */
export async function getBusinessReviews(sellerId, params = { page: 1, limit: 10 }) {
  const response = await api.get(`/reviews/business/${sellerId}`, { params });
  return response.data;
}

