/**
 * Map a backend Notification or Activity `relatedEntity` to a frontend route path.
 * Returns null if no route applies.
 * @param {{ entityType?: string, entityId?: string }|null|undefined} relatedEntity
 * @param {{ role?: string }|null} [user]
 */
export function resolveRelatedEntityLink(relatedEntity, user = null) {
  if (!relatedEntity || !relatedEntity.entityType) {
    return null;
  }

  const { entityType, entityId } = relatedEntity;

  if (entityType === 'PurchaseRequest' && entityId) {
    return `/requests/${entityId}`;
  }
  if (entityType === 'Inventory' && entityId) {
    return `/inventory/${entityId}`;
  }
  if (entityType === 'BuyerRequirement' && entityId) {
    return `/requirements/${entityId}`;
  }
  if (entityType === 'Transaction' && entityId) {
    return `/transactions/${entityId}`;
  }
  if (entityType === 'Message') {
    return '/messages';
  }
  if (entityType === 'User') {
    return user?.role === 'admin' ? '/admin' : '/profile';
  }

  return null;
}

