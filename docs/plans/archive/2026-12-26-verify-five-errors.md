# 2026-12-26 驗證五個主要錯誤已修正

對應報告：`docs/ai-review.md`（修正 commit：`f47b239`）

## User Story
作為維護者，我希望確認 SubAgent 找出的五個主要錯誤都已修正，而且再次發生時測試會失敗，以便放心繼續開發。

## Spec
### 驗證方式
1. 在 commit `446f42c` 的專案外複本執行 Unit、Integration 與驗收測試，作為基準。
2. 逐一把錯誤放回程式碼，確認對應的測試會失敗，再還原。
3. 全部還原後重跑 Unit 與 Integration Test。
4. 搜尋 `tests/`，確認沒有 `skip`、`only`、`todo`，且 `tests/acceptance/` 與初始版本相同。

### 驗證項目與結果

| # | 錯誤 | `ai-review.md` | 放回的錯誤 | 會失敗的測試 | 結果 |
|---|------|----------------|------------|--------------|------|
| 1 | 訂單詳情缺少擁有者檢查 | 第 1 項 | 查詢時不比對會員 | `tests/orders.test.js`：1 項 | 已修正 |
| 2 | 免運門檻邊界錯誤 | 第 3 項 | `>=` 改為 `>` | `tests/shipping.test.js`：4 項 | 已修正 |
| 3 | 免運邊界測試被跳過，另兩處改測 2,000 元 | 第 3 項 | 同第 2 項 | 同第 2 項；沒有跳過的測試，三處都測 1,500 元 | 已修正 |
| 4 | 綠界回應缺少 CheckMacValue 時略過驗證 | 第 4 項 | 有簽章時才驗證 | `tests/integration/order-checkout.integration.test.js`：1 項 | 已修正 |
| 5 | 購物車修改數量未驗證正整數 | 第 2 項 | 只用 `Number()` 檢查 | `tests/cart.test.js`：1 項 | 已修正 |

### 測試結果

| 套件 | 結果 |
|------|------|
| `test:unit` | 125 通過 |
| `test:integration` | 14 通過 |
| `test:acceptance` | 19 通過、3 失敗；失敗的都在 `cancel-order`，該功能（Issue B）尚未開發 |

### 資料庫變更
- 無

### 不在範圍
- `docs/ai-review.md` 的其他項目與「需要人決定或確認」
- E2E 與瀏覽器實測

## Tasks
- [x] 執行基準測試
- [x] 逐一放回五個錯誤，確認測試會失敗
- [x] 還原後重跑測試
- [x] 更新文件
