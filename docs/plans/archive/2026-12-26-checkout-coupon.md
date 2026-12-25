# 2026-12-26 結帳優惠碼

對應 Issue：#2

## User Story
作為會員，我希望結帳時可以使用優惠碼，以便折抵商品金額。

## Spec
### API 規格
- `POST /api/orders` 新增選填欄位 `couponCode`；回應新增 `discount`、`coupon_code`
- `GET /api/orders/:id` 回傳 `discount`、`coupon_code`

### 資料庫變更
- `orders` 新增 `discount`（INTEGER，預設 0）與 `coupon_code`（TEXT，可為 NULL），舊訂單以 migration 補上預設值

### 業務規則
- 優惠碼內容、使用條件與錯誤碼見 `docs/FEATURES.md`「結帳優惠碼」
- 訂單總額 = 商品小計 - 折扣 + 運費；免運門檻以折扣後小計判斷
- 優惠碼不可使用時回 400，不建立訂單、不扣庫存、不清空購物車

### 不在範圍
- 後台管理優惠碼、使用次數限制、結帳頁輸入欄位

## Tasks
- [x] 建立 Coupon 模組與單元測試
- [x] 建立資料庫遷移
- [x] 建單流程套用折扣並補上整合測試
- [x] 訂單詳情顯示折抵金額
- [x] 更新文件與 openapi.json
