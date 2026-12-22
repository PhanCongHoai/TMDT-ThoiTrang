```mermaid
erDiagram
    ROLE ||--o{ USER : "phan quyen"
    USER ||--o{ ORDER : "dat hang"
    USER ||--o{ PRODUCT_REVIEW : "viet danh gia"
    USER ||--o{ WISHLIST : "luu yeu thich"
    USER ||--o{ AI_CHAT_SESSION : "so huu"
    USER ||--o{ CUSTOMER_VOUCHER : "so huu voucher"

    CATEGORY ||--o{ PRODUCT : "phan loai"
    PRODUCT ||--o{ PRODUCT_VARIANT : "co bien the"
    PRODUCT ||--o{ PRODUCT_IMAGE : "co hinh anh"
    PRODUCT ||--o{ IMAGE_EMBEDDING : "co vector anh"
    PRODUCT ||--o{ PRODUCT_REVIEW : "duoc danh gia"
    PRODUCT ||--o{ WISHLIST : "duoc yeu thich"

    ORDER ||--o{ ORDER_ITEM : "gom san pham"
    PRODUCT_VARIANT ||--o{ ORDER_ITEM : "duoc dat"
    ORDER ||--o{ PAYMENT_TRANSACTION : "co giao dich"
    ORDER ||--o{ REFUND_RECORD : "co hoan tien"
    ORDER_ITEM ||--o{ REFUND_RECORD : "hoan theo dong hang"
    PAYMENT_TRANSACTION ||--o{ REFUND_RECORD : "hoan theo giao dich"

    INVENTORY_IMPORT ||--o{ INVENTORY_UNIT : "nhap kho"
    PRODUCT_VARIANT ||--o{ INVENTORY_UNIT : "co don vi ton"
    INVENTORY_UNIT ||--o{ INVENTORY_ALLOCATION : "duoc phan bo"
    ORDER ||--o{ INVENTORY_ALLOCATION : "giu ton kho"
    ORDER_ITEM ||--o{ INVENTORY_ALLOCATION : "giu dong hang"

    VOUCHER_TEMPLATE ||--o{ VOUCHER_CAMPAIGN : "trien khai"
    VOUCHER_CAMPAIGN ||--o{ VOUCHER_BATCH : "co dot phat"
    VOUCHER_BATCH ||--o{ CUSTOMER_VOUCHER : "cap voucher"
    ORDER ||--o{ CUSTOMER_VOUCHER : "su dung voucher"
```
