const { Activity } = require('../models/Activity');

/**
 * Record an activity feed entry in MongoDB and emit it to the user's private room.
 */
async function logActivity({
  user,
  actor = null,
  type,
  title,
  description,
  relatedEntity = undefined,
}) {
  if (!user) {
    return null;
  }

  const activity = await Activity.create({
    user,
    actor,
    type,
    title,
    description,
    relatedEntity,
  });

  const { emitToUser } = require('../sockets/socketManager');
  emitToUser(user, 'activity:new', { activity });

  return activity;
}

/**
 * Record the same activity event for multiple involved business accounts.
 */
async function logActivityForParticipants(userIds, payload) {
  const uniqueIds = [...new Set(userIds.filter(Boolean).map((id) => String(id)))];
  if (uniqueIds.length === 0) {
    return [];
  }

  return Promise.all(
    uniqueIds.map((user) =>
      logActivity({
        user,
        ...payload,
      })
    )
  );
}

module.exports = {
  logActivity,
  logActivityForParticipants,
};
