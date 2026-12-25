const { applyCoupon } = require('../src/utils/coupon');

describe('Coupon module', () => {
  it.each([
    ['undefined', undefined],
    ['null', null],
    ['空字串', ''],
    ['空白字串', '   ']
  ])('%s 視為未使用優惠碼', (_label, code) => {
    expect(applyCoupon(code, 1000)).toEqual({ couponCode: null, discount: 0 });
  });

  it.each([
    ['FLOWER100 剛好達門檻', 'FLOWER100', 800, 100],
    ['SPRING10 整除', 'SPRING10', 1000, 100],
    ['SPRING10 小數捨去', 'SPRING10', 1234, 123],
    ['SPRING10 小數進位', 'SPRING10', 1235, 124],
    ['SPRING10 未達上限', 'SPRING10', 2990, 299],
    ['SPRING10 剛好達上限', 'SPRING10', 3000, 300],
    ['SPRING10 超過上限', 'SPRING10', 3500, 300]
  ])('%s', (_label, code, subtotal, discount) => {
    expect(applyCoupon(code, subtotal)).toEqual({ couponCode: code, discount });
  });

  it.each(['flower100', 'Flower100', ' FLOWER100 '])('不分大小寫並忽略前後空白：「%s」', code => {
    expect(applyCoupon(code, 800)).toEqual({ couponCode: 'FLOWER100', discount: 100 });
  });

  it.each([
    ['未達門檻', 'FLOWER100', 799, 'COUPON_NOT_ELIGIBLE'],
    ['已失效', 'SUMMER50', 1000, 'COUPON_EXPIRED'],
    ['不存在', 'NOT-A-COUPON', 1000, 'COUPON_INVALID'],
    ['物件內建屬性名稱', 'constructor', 1000, 'COUPON_INVALID']
  ])('拒絕%s的優惠碼', (_label, code, subtotal, error) => {
    const result = applyCoupon(code, subtotal);

    expect(result.error).toBe(error);
    expect(result.message).toEqual(expect.any(String));
    expect(result).not.toHaveProperty('discount');
  });
});
