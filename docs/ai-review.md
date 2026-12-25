# AI Review：訂單、付款、運費、購物車

- **日期**：2026-12-25
- **對象**：commit `c2a38ee` 的現有程式碼（沒有 diff）
- **狀態**：11 項問題已全部修正（2026-12-26），處理方式見「修正結果」；以下「問題明細」與「測試結果」為修正前的紀錄

## 結論

共 11 項問題：高 3、中 4、低 4。修正前測試全部通過，但有一個測試被跳過，剛好遮住免運門檻的錯誤（第 3 項）。

| # | 嚴重度 | 問題 | 位置 | 發現者 | 已重現 |
|---|--------|------|------|--------|--------|
| 1 | 高 | 會員可以讀取他人訂單 | `src/routes/orderRoutes.js:351` | 兩者 | ✅ |
| 2 | 高 | 購物車數量可改成小數並成功下單 | `src/routes/cartRoutes.js:296-299` | 兩者 | ✅ |
| 3 | 高 | 小計剛好 1,500 元沒有免運，對應測試被跳過 | `src/utils/shipping.js:40`、`tests/shipping.test.js:29` | 兩者 | ✅ |
| 4 | 中 | 綠界回應缺少 CheckMacValue 時略過簽章驗證 | `src/services/paymentService.js:15` | 兩者 | ✅ |
| 5 | 中 | 關鍵行為沒有測試 | 見內文 | 兩者 | 不適用 |
| 6 | 中 | 可沿用公開的預設管理員密碼與 JWT 密鑰啟動 | `src/database.js:117`、`server.js:6` | security-reviewer | 僅讀碼 |
| 7 | 中 | 頁面渲染錯誤洩漏伺服器路徑與模板原始碼 | `src/routes/pageRoutes.js:9` | security-reviewer | ✅ |
| 8 | 低 | 合併購物車後，數量可能仍高於庫存 | `src/routes/authRoutes.js:34` | code-reviewer | ✅ |
| 9 | 低 | 訂單頁的付款提示依網址參數，可能與實際狀態不符 | `public/js/pages/order-detail.js:9` | code-reviewer | 僅讀碼 |
| 10 | 低 | 兩個測試的斷言太弱 | `tests/adminOrders.test.js:50`、`tests/orders.test.js:64` | code-reviewer | 僅讀碼 |
| 11 | 低 | API 文件與實際回應不一致 | 見內文 | code-reviewer | 僅讀碼 |

## 修正結果

| # | 處理方式 | 驗證 |
|---|----------|------|
| 1 | 改用 `findOrderForUser`，他人訂單回 404 | `tests/orders.test.js` |
| 2 | PATCH 改用 `parsePositiveInteger`；開發資料庫沒有既存的小數資料 | `tests/cart.test.js` |
| 3 | 門檻改為 `>= 1500`，移除 `it.skip`；另外兩處改測 2,000 元的測試也改回邊界值 1,500 元 | `tests/shipping.test.js` |
| 4 | 已付款回應一律驗證 CheckMacValue | `tests/integration/order-checkout.integration.test.js` |
| 5 | 補齊清單中的所有測試 | 各測試檔 |
| 6 | 正式環境沿用範本密鑰或預設密碼時拒絕啟動；角色改讀資料庫 | `tests/productionConfig.test.js`、`tests/adminOrders.test.js` |
| 7 | 渲染錯誤改回固定訊息，`payment` 參數改用白名單 | `tests/pages.test.js` |
| 8 | 合併時一律更新為庫存上限；庫存為 0 時保留會員原有品項，由結帳檢查擋下 | `tests/cart.test.js` |
| 9 | 提示文字以 `order.status` 為準 | 以模擬的 Vue 環境執行頁面腳本，未在瀏覽器測試 |
| 10 | 篩選測試加入 `paid` 訂單並檢查筆數；空購物車檢查 `CART_EMPTY` | 同左 |
| 11 | 補齊 JSDoc、`openapi.json` 與 `docs/` | `npm run openapi` |

修正後：`npm run test:unit` 72 個、`npm run test:integration` 10 個，全部通過，沒有跳過。

「需要人決定或確認」中的項目沒有處理。

第 1～4 項後來再次驗證：把錯誤放回程式碼時，對應的測試都會失敗，見 `docs/plans/archive/2026-12-26-verify-five-errors.md`。

## 測試結果（修正前）

由 test-runner 執行：

| 套件 | 結果 | 通過 | 失敗 | 跳過 |
|------|------|------|------|------|
| `npm run test:unit` | PASS | 54 | 0 | 1 |
| `npm run test:integration` | PASS | 10 | 0 | 0 |

跳過的是 `tests/shipping.test.js:29`「商品小計 1,500 元時免基本運費」，整個 `tests/` 只有這一處跳過。

## 問題明細

### 1. [高] 會員可以讀取他人訂單

- **位置**：`src/routes/orderRoutes.js:351`
- **原因**：`GET /api/orders/:id` 用 `findOrderById` 查詢，沒有比對 `user_id`。同檔的付款與查詢付款端點都用 `findOrderForUser`。
- **重現**：會員 B 用自己的 Token 查詢會員 A 的訂單，得到 200，內含 A 的 Email。
- **應有行為**：回 404 `NOT_FOUND`（`docs/FEATURES.md`「GET /api/orders/:id」）。
- **影響**：洩漏收件人姓名、Email、地址與品項。訂單 id 是 UUID，不能直接猜，但會出現在訂單頁與付款頁的網址中。
- **建議**：改用 `findOrderForUser(req.params.id, req.user.userId)`。

### 2. [高] 購物車數量可改成小數並成功下單

- **位置**：`src/routes/cartRoutes.js:296-299`
- **原因**：`PATCH /api/cart/:itemId` 只檢查是不是數字，沒有像 POST 一樣使用 `parsePositiveInteger`。
- **重現**：

  | 送出的 `quantity` | 實際結果 | 應有結果 |
  |-------------------|----------|----------|
  | `0.01` | 200，存入 0.01 | 400 `VALIDATION_ERROR` |
  | `true`、`[2]` | 200 | 400 `VALIDATION_ERROR` |
  | `0`、`-1`、`null`、`""` | 500 `INTERNAL_ERROR` | 400 `VALIDATION_ERROR` |

  單價 700 元的商品改成 0.01 件後，建單成功：小計 7 元、超商運費 60 元、總額 67 元，庫存從 10 變成 9.99。
- **影響**：會員可以壓低應付金額，並讓庫存變成小數。`docs/CHANGELOG.md` 寫已改為嚴格正整數驗證，實際上只有 POST 套用。
- **建議**：改用 `parsePositiveInteger`，結果為 `null` 時回 400。修正後也要檢查現有資料庫是否已有小數的數量或庫存。

### 3. [高] 小計剛好 1,500 元沒有免運，對應測試被跳過

- **位置**：`src/utils/shipping.js:40`、`tests/shipping.test.js:29`
- **原因**：判斷式寫成 `subtotal > 1500`，應為 `>=`。唯一檢查這個門檻的測試被 `it.skip` 跳過，所以 CI 不會變紅。
- **重現**：750 元商品買 2 件、宅配，運費 120 元，總額 1,620 元。
- **應有行為**：運費 0 元，總額 1,500 元（`docs/FEATURES.md`「商品小計滿 1,500 元」）。
- **影響**：結帳頁（`public/js/pages/checkout.js:28`）用 `>=`，顯示 1,500 元，實際卻向顧客收 1,620 元。
- **建議**：改成 `>=`，並移除 `.skip`，測試的期望值不要動。
- **補充**：同檔「免基本運費」與「仍收所有附加費」兩處測試使用 2,000 元，避開了邊界，應改測 1,500 元。這點在審查後才補上。

### 4. [中] 綠界回應缺少 CheckMacValue 時略過簽章驗證

- **位置**：`src/services/paymentService.js:15`
- **原因**：條件是 `tradeInfo.CheckMacValue && !verifyCheckMacValue(...)`，欄位不存在時整段跳過。
- **重現**：模擬 `TradeStatus=1` 且編號與金額正確的回應。簽章錯誤時回 500、訂單維持 `pending`，符合規格；拿掉簽章欄位後回 200，訂單變成 `paid`。
- **應有行為**：回 500 `ECPAY_QUERY_ERROR`，訂單維持 `pending`。
- **建議**：拿掉 `tradeInfo.CheckMacValue &&`。`verifyCheckMacValue` 遇到缺少的簽章已會回傳 `false`。
- **嚴重度說明**：code-reviewer 評為 Blocker，因為違反付款驗證規格；security-reviewer 評為 Low，因為回應是伺服器經 HTTPS 向綠界取得，會員無法控制。這裡取中，但修正只有一行，建議和高嚴重度項目一起處理。

### 5. [中] 關鍵行為沒有測試

以下行為出錯時，現有測試都不會失敗：

- 用他人 Token 查詢訂單（第 1 項）
- PATCH 購物車數量為 0、負數、小數、`null`（第 2 項）
- 已付款回應缺少 `CheckMacValue`（第 4 項），或 `MerchantTradeNo` 不符
- 加入或修改購物車時超過庫存，應回 `STOCK_INSUFFICIENT`
- 刪除 `pending` 訂單中的商品，應回 409
- 購物車帶無效 JWT 加上 `X-Session-Id`，應回 401
- 存取他人的購物車項目，應回 404

**建議**：修正第 1、2、4 項時，先寫會失敗的測試再改程式。

### 6. [中] 可沿用公開的預設管理員密碼與 JWT 密鑰啟動

- **位置**：`src/database.js:117`、`server.js:6`、`src/middleware/authMiddleware.js:27-31`
- **原因**：
  - 沒設定 `ADMIN_PASSWORD` 時，會用文件上公開的預設密碼建立管理員。
  - 啟動時只檢查 `JWT_SECRET` 有沒有值，不會擋下 `.env.example` 的範例字串。沿用它的話，會員可以自行簽出管理員 Token，因為角色取自 Token，不是資料庫。
- **前提**：部署時沿用預設值。只在本機開發時風險很低。
- **建議**：正式環境使用預設值時拒絕啟動，並改從資料庫讀取使用者角色。

### 7. [中] 頁面渲染錯誤洩漏伺服器路徑與模板原始碼

- **位置**：`src/routes/pageRoutes.js:9`，同樣寫法在 `:17` 與 `app.js:50`；觸發點在 `src/routes/pageRoutes.js:56`
- **原因**：渲染失敗時直接回傳 `err.message`。
- **重現**：不登入送出 `GET /orders/x?payment[toString]=x`，得到 500，內容含模板的絕對路徑與原始碼片段。沒有個資或密鑰。
- **建議**：改回固定訊息，詳細錯誤只寫入伺服器 log；`payment` 只接受已知的字串值。

### 8. [低] 合併購物車後，數量可能仍高於庫存

- **位置**：`src/routes/authRoutes.js:34`
- **重現**：會員車內 5 件、庫存降為 3、訪客車 1 件，登入後仍是 5 件。
- **應有行為**：3 件（`docs/FEATURES.md`「以目前庫存為上限」）。
- **影響**：結帳時會被庫存檢查擋下，不會超賣，但使用者要自己調整。
- **建議**：數量與上限不同時就更新，並決定庫存為 0 時如何處理。

### 9. [低] 訂單頁的付款提示可能與實際狀態不符

- **位置**：`public/js/pages/order-detail.js:9`、`views/pages/order-detail.ejs:10-16`
- **情境**：從綠界返回的網址帶 `?payment=pending`，付款成功後重新整理，仍顯示「付款處理中」。反過來，未付款訂單的網址帶 `?payment=success`，會顯示「付款成功」。
- **建議**：提示文字以 `order.status` 為準，網址參數只用來觸發查詢。

### 10. [低] 兩個測試的斷言太弱

- `tests/adminOrders.test.js:50`：篩選 `pending` 時資料庫只有 `pending` 訂單，篩選失效也會通過。建議加入 `paid` 訂單並檢查筆數。
- `tests/orders.test.js:64`：空購物車只檢查有 `error` 欄位。建議檢查值為 `CART_EMPTY`。

### 11. [低] API 文件與實際回應不一致

- `GET /api/orders` 的 schema 缺 `is_remote_area`、`is_express`（`src/routes/orderRoutes.js:242-258`）。
- 訂單與購物車端點沒有列出 401，後台訂單端點沒有列出 401、403。
- `POST /api/orders/:id/check-payment` 的 200 沒有回應 schema。
- `PATCH /api/cart/:itemId` 的 400 只寫「庫存不足」，缺數量驗證錯誤。
- `docs/TESTING.md:123` 的排除清單漏列 `tests/acceptance/**`。
- `docs/FEATURES.md:17`、`docs/TESTING.md` 寫 55 項 Unit 測試，實際執行 54 項；第 3 項修正後就會一致。

**建議**：補齊 JSDoc 後執行 `npm run openapi`，再更新文件。

## 需要人決定或確認

- **偏遠地區由會員自行勾選**：會員填偏遠地址但不勾選，就能少付 200 元。規格沒有要求依地址核對，需確認是否接受。
- **「季節鮮花訂閱」的商品描述**：`src/database.js` 寫「訂閱期間享免運優惠」，系統卻照一般規則收運費，需確認是文案錯誤還是漏做功能。
- **正式環境的綠界設定**：`ECPAY_ENV` 預設為 staging。正式站若沒改，會員可用測試付款把訂單變成已付款。
- **綠界回應的編碼**：商品名稱含 `&`、`+`、`%` 時，回應解析可能讓驗章失敗，需在 staging 實測。
- **測試是否曾被刪除或放寬**：repo 只有一個 commit，無法比對，也無法確認 `tests/acceptance/` 是否與助教版本相同。

## 建議修正順序

1. 第 1、2、3、4 項，連同第 5 項對應的測試。改動都很小，卻直接影響個資、金額或付款狀態。
2. 第 7、8、9 項，以及第 5 項其餘的測試。
3. 第 10、11 項。
4. 第 6 項在部署到正式環境前完成。

## 審查方式

- **security-reviewer**：權限、身分驗證、金流驗證、輸入驗證。結論 `FAIL`。
- **code-reviewer**：業務邏輯、規格、測試品質。結論 `REQUEST CHANGES`。
- **test-runner**：執行 unit 與 integration。結論 `PASS`。
- 兩個 reviewer 只能讀檔，因此主對話另外用記憶體 SQLite 與模擬的綠界回應重現問題，沒有使用開發資料庫，也沒有連到綠界。標示「僅讀碼」的項目沒有實際執行驗證。
- 兩個 reviewer 的分級方式不同，本文件合併重複項目後統一改為高、中、低。
- 優惠碼、取消訂單、我的訂單篩選分頁尚未開發，不在這次範圍內，也沒有執行驗收測試與 E2E。
