// Coupon rules. Amounts are integer NT dollars.
const COUPONS = Object.freeze({
  FLOWER100: Object.freeze({ active: true, minSubtotal: 800, amountOff: 100 }),
  SPRING10: Object.freeze({ active: true, minSubtotal: 0, percentOff: 10, maxDiscount: 300 }),
  SUMMER50: Object.freeze({ active: false, minSubtotal: 0, amountOff: 50 })
});

function calculateDiscount(coupon, subtotal) {
  if (coupon.amountOff) return coupon.amountOff;
  return Math.min(Math.round(subtotal * coupon.percentOff / 100), coupon.maxDiscount);
}

/**
 * Apply an optional coupon code to an item subtotal.
 * Returns { couponCode, discount }, or { error, message } when the code cannot be used.
 * A missing or blank code means no coupon.
 */
function applyCoupon(code, subtotal) {
  const couponCode = (code ?? '').trim().toUpperCase();
  if (couponCode === '') return { couponCode: null, discount: 0 };

  if (!Object.hasOwn(COUPONS, couponCode)) {
    return { error: 'COUPON_INVALID', message: '優惠碼無效' };
  }

  const coupon = COUPONS[couponCode];
  if (!coupon.active) {
    return { error: 'COUPON_EXPIRED', message: '優惠碼已失效' };
  }
  if (subtotal < coupon.minSubtotal) {
    return { error: 'COUPON_NOT_ELIGIBLE', message: `商品小計需滿 ${coupon.minSubtotal} 元才能使用此優惠碼` };
  }

  return { couponCode, discount: calculateDiscount(coupon, subtotal) };
}

module.exports = { applyCoupon };
