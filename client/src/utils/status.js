/**
 * Shared submission status map + registration/promotion helpers
 */

export const statusMap = {
  pending: { label: '待审核', cls: 'bg-amber-100 text-amber-700' },
  approved: { label: '已通过', cls: 'bg-emerald-100 text-emerald-700' },
  rejected: { label: '已驳回', cls: 'bg-red-100 text-red-700' },
};

export const statusOf = (status) => statusMap[status] || statusMap.pending;

export const registrationBadge = (status) => (
  status === 'cancelled'
    ? { label: '已取消', cls: 'bg-red-100 text-red-700' }
    : { label: '已报名', cls: 'bg-emerald-100 text-emerald-700' }
);

export const promotionBadge = (status) => (
  status === 'advanced'
    ? { label: '晋级', cls: 'bg-emerald-100 text-emerald-700' }
    : status === 'eliminated'
      ? { label: '淘汰', cls: 'bg-red-100 text-red-700' }
      : { label: '待定', cls: 'bg-amber-100 text-amber-700' }
);