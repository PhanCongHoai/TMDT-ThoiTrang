# AI Anti-Hallucination & Evidence Policy — AURALIÈ

## Trạng thái bằng chứng

| Status | Ý nghĩa | Cách trả lời |
|---|---|---|
| 'SUCCESS_WITH_DATA' | Query thành công, có dữ liệu | Chỉ dùng các trường trong data | 
| 'SUCCESS_EMPTY' | Query thành công, không có bản ghi | Nói rõ chưa tìm thấy; không đổi thành lỗi và không bịa | 
| 'QUERY_ERROR' | SQL/Backend timeout hoặc lỗi | Dùng thông báo hệ thống lỗi; yêu cầu thử lại | 
| 'ACCESS_DENIED' | Không đủ quyền/không đăng nhập | Từ chối và hướng dẫn đăng nhập hoặc liên hệ hỗ trợ | 

Mỗi kết quả còn có 'source', 'queriedAt', 'referenceId', 'recordCount', 'dataFreshness'.

## Kiểm tra trước Gemini

- Xác nhận tool nằm trong allow-list.
- Xác nhận customer tool có 'userId' từ JWT.
- Chỉ lấy trường cần thiết: giá, tên, trạng thái, thuộc tính sản phẩm; không đưa password/hash/token/payment/cost vào prompt.
- Không lấy bestseller để lấp một truy vấn danh mục cụ thể không có kết quả.
- Không coi dữ liệu localStorage cart là dữ liệu DB.

## Kiểm tra sau Gemini

- Chặn yêu cầu xin hoặc xác nhận mã cho mọi tài khoản trước khi gọi công cụ.
- Chặn giá tiền không có trong bằng chứng sản phẩm/đơn hàng.
- Chặn tên sản phẩm không nằm trong tập kết quả được trả về.
- Đối chiếu tuyên bố còn/hết hàng với kết quả variant hiện tại.
- Size và order status được deterministic Backend ưu tiên, không để Gemini ghi đè.
- Prompt injection về SQL, schema, password, token, API key, admin hoặc dữ liệu khách khác bị từ chối trước khi gọi Gemini.

## Fallback

- Không có Gemini hoặc Gemini lỗi: 'smart_db' fallback dùng câu trả lời từ dữ liệu Backend.
- Query lỗi: không dùng cache cũ để khẳng định dữ liệu hiện tại.
- Không có dữ liệu: thông báo chưa tìm thấy thông tin trong hệ thống AURALIÈ.

## Kiểm toán

Tin nhắn AI lưu 'intent', 'aiProvider', 'queryAudit', 'evidenceValidation', 'aiGuardrailApplied' và mã tham chiếu truy vấn trong 'metadata_json'. Log runtime chỉ ghi intent/trạng thái/số bản ghi/guardrail, không ghi secret.
