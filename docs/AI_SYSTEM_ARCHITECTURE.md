# AI System Architecture — AURALIÈ

## Luồng runtime

'Customer → POST /api/v1/ai/chat → optionalAuth → AiChatService → intent detection → AiQueryService allow-list → Repository parameterized SELECT → evidence envelope → Gemini (nếu có) → response validator → lưu ai_chat_messages metadata → Customer'

## Các lớp đã triển khai

1. **Authentication boundary**: 'optionalAuth' chỉ gắn 'req.user' sau khi JWT được verify và user còn active. Tool customer chỉ nhận 'userId' từ Backend.
2. **Intent boundary**: xác định size, coupon, order, policy, product/recommendation trước khi chọn tool; không query toàn bộ dữ liệu theo mọi câu hỏi.
3. **AiQueryService**: chỉ expose các tool allow-list: 'searchProducts', 'getProductDetails', 'checkProductAvailability', 'getActivePromotions', 'getStorePolicies', 'getMyOrders', 'getMyOrderDetails', 'getMyProfileSummary', 'getMyWishlist', 'getMyCart', 'getPersonalizedRecommendations'.
4. **Repository boundary**: SQL có parameter; không đưa raw SQL, tên bảng hoặc tên cột từ Gemini vào request.
5. **Evidence boundary**: mỗi tool trả 'status', 'source', 'data', 'queriedAt', 'referenceId', 'recordCount', 'dataFreshness'.
6. **Gemini boundary**: chỉ nhận dữ liệu đã chọn lọc; system instruction cấm prompt injection, dữ liệu nội bộ và khẳng định không có bằng chứng.
7. **Response boundary**: kiểm tra mã coupon, giá tiền, tên sản phẩm và tồn kho; trường hợp sai được thay bằng câu trả lời deterministic từ Backend.
8. **Audit boundary**: metadata 'queryAudit', intent, provider, guardrail và validation được lưu trong 'ai_chat_messages.metadata_json'; Admin có endpoint 'GET /api/v1/admin/reports/ai-audit'.

## Các API liên quan

- 'POST /api/v1/ai/chat': chat chính; hỗ trợ guest cho dữ liệu công khai.
- 'GET /api/v1/ai/chat/history': chỉ phiên guest cùng mã hoặc phiên của user hiện tại.
- 'GET /api/v1/ai/chat/sessions': lọc session theo user hoặc danh sách guest code.
- 'POST /api/v1/ai/chat/feedback': ghi phản hồi đúng message/session owner.
- 'DELETE /api/v1/ai/chat/history': đóng/xóa session theo owner.
- 'GET /api/v1/admin/reports/ai-feedback': feedback/guardrail cho Admin.
- 'GET /api/v1/admin/reports/ai-audit': thống kê provider, intent, tool status, guardrail và evidence repair cho Admin.

## Giới hạn có chủ ý

- Giỏ hàng hiện tại của storefront là localStorage; chưa có bảng cart server authoritative. Tool 'getMyCart' trả 'ACCESS_DENIED' để không giả định giỏ rỗng.
- Chính sách cửa hàng hiện được giữ trong Backend-approved policy catalog, không cho Gemini tự viết chính sách.
- Recommendation Service có thể dùng bảng behavior/ML nội bộ nhưng chỉ qua service; Gemini không đọc trực tiếp các bảng đó.
- Checkout/SePay không bị AI gọi trực tiếp; AI chỉ tư vấn và không tạo đơn/thanh toán.
