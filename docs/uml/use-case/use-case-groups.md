# Sơ đồ Use Case theo nhóm chức năng – AURALIE

Các sơ đồ dưới đây dùng Mermaid để có thể chỉnh sửa trực tiếp trong Markdown. Phạm vi được chia thành các nhóm nghiệp vụ chính của hệ thống AURALIE.

## 1. Khám phá và duyệt sản phẩm

```mermaid
flowchart LR
    customer([Khách hàng])

    subgraph system[Hệ thống AURALIE – Khám phá sản phẩm]
        browse([Xem danh mục sản phẩm])
        search([Tìm kiếm và lọc nâng cao])
        detail([Xem chi tiết sản phẩm])
        size([Tra cứu bảng size may đo])
        reviews([Xem đánh giá sản phẩm])
        blog([Đọc tin tức thời trang])
        recommend([Xem sản phẩm gợi ý])
        visual([Tìm kiếm bằng hình ảnh])
        tempCart([Quản lý giỏ hàng tạm])
    end

    customer --> browse
    customer --> search
    customer --> detail
    customer --> reviews
    customer --> blog
    customer --> recommend
    customer --> visual
    customer --> tempCart
    size -. "mở rộng" .-> detail
```

## 2. Giỏ hàng, đặt hàng và thanh toán

```mermaid
flowchart LR
    customer([Khách hàng đã đăng nhập])
    sepay[[Cổng thanh toán SePay / VietQR]]

    subgraph system[Hệ thống AURALIE – Đặt hàng và thanh toán]
        cart([Đồng bộ và quản lý giỏ hàng])
        checkout([Đặt hàng])
        address([Xác thực địa chỉ nhận hàng])
        shipping([Tính phí và phương thức giao hàng])
        coupon([Áp dụng mã giảm giá / voucher])
        qr([Thanh toán QR SePay])
        cod([Thanh toán tiền mặt COD])
        confirm([Xác nhận trạng thái thanh toán])
    end

    customer --> cart
    customer --> checkout
    checkout -. "bao gồm" .-> address
    checkout -. "bao gồm" .-> shipping
    coupon -. "mở rộng" .-> checkout
    qr -. "mở rộng" .-> checkout
    cod -. "mở rộng" .-> checkout
    qr --> sepay
    sepay --> confirm
```

## 3. Tài khoản và tương tác hội viên

```mermaid
flowchart LR
    guest([Khách chưa đăng nhập])
    member([Khách hàng thành viên])

    subgraph system[Hệ thống AURALIE – Tài khoản và tương tác]
        register([Đăng ký tài khoản])
        login([Đăng nhập / Google Login])
        reset([Quên và đặt lại mật khẩu])
        logout([Đăng xuất])
        wishlist([Quản lý danh sách yêu thích])
        consult([Gửi yêu cầu tư vấn may đo])
        wallet([Xem ví voucher])
        claim([Nhận voucher theo chiến dịch])
        notification([Xem và đánh dấu thông báo])
        chat([Tư vấn với AURALIE AI])
        feedback([Gửi phản hồi chất lượng AI])
    end

    guest --> register
    guest --> login
    guest --> reset
    member --> logout
    member --> wishlist
    member --> consult
    member --> wallet
    member --> claim
    member --> notification
    member --> chat
    feedback -. "mở rộng" .-> chat
```

## 4. Hồ sơ và quản lý đơn hàng

```mermaid
flowchart LR
    member([Khách hàng thành viên])

    subgraph system[Hệ thống AURALIE – Hồ sơ và đơn hàng]
        profile([Cập nhật hồ sơ cá nhân])
        orders([Tra cứu lịch sử đơn hàng])
        tracking([Theo dõi trạng thái giao hàng])
        cancel([Hủy đơn hàng chờ xử lý])
        refund([Gửi yêu cầu hoàn tiền])
        review([Đánh giá sản phẩm đã mua])
        vip([Tra cứu điểm và hạng hội viên VIP])
        warranty([Tra cứu thẻ bảo hành may đo])
        password([Đổi mật khẩu])
    end

    member --> profile
    member --> orders
    member --> review
    member --> vip
    member --> warranty
    member --> password
    tracking -. "mở rộng" .-> orders
    cancel -. "mở rộng" .-> orders
    refund -. "mở rộng" .-> orders
```

## 5. Quản trị danh mục, sản phẩm và kho

```mermaid
flowchart LR
    admin([Quản trị viên])

    subgraph system[Hệ thống AURALIE – Danh mục, sản phẩm và kho]
        products([Quản lý sản phẩm và biến thể])
        visibility([Bật / tắt hiển thị sản phẩm])
        categories([Quản lý danh mục])
        inventory([Tra cứu tồn kho])
        adjust([Điều chỉnh tồn kho])
        importBatch([Nhập lô hàng])
        units([Theo dõi từng đơn vị hàng])
        history([Tra cứu lịch sử biến động kho])
        returns([Xử lý hàng hoàn về kho])
    end

    admin --> products
    admin --> categories
    admin --> inventory
    admin --> adjust
    admin --> importBatch
    admin --> units
    admin --> history
    admin --> returns
    visibility -. "mở rộng" .-> products
```

## 6. Quản trị đơn hàng, thanh toán và hoàn tiền

```mermaid
flowchart LR
    admin([Quản trị viên])
    sepay[[SePay / Ngân hàng]]

    subgraph system[Hệ thống AURALIE – Vận hành đơn hàng]
        manageOrders([Tra cứu và lọc đơn hàng])
        status([Cập nhật trạng thái đơn hàng])
        release([Giải phóng đơn hết hạn])
        reconcile([Đối soát giao dịch thanh toán])
        resolve([Xử lý giao dịch SePay chưa khớp])
        refundReport([Tra cứu yêu cầu hoàn tiền])
        approveRefund([Duyệt / từ chối hoàn tiền])
        cashflow([Xem báo cáo dòng tiền])
        export([Xuất báo cáo doanh thu])
    end

    admin --> manageOrders
    admin --> status
    admin --> release
    admin --> reconcile
    admin --> refundReport
    admin --> approveRefund
    admin --> cashflow
    admin --> export
    resolve -. "mở rộng" .-> reconcile
    sepay --> reconcile
```

## 7. Quản trị khách hàng, nội dung và marketing

```mermaid
flowchart LR
    admin([Quản trị viên])

    subgraph system[Hệ thống AURALIE – Khách hàng và marketing]
        customers([Quản lý tài khoản khách hàng])
        membership([Điều chỉnh hạng hội viên])
        accountStatus([Khóa / mở tài khoản])
        reviews([Duyệt và xóa đánh giá])
        inquiries([Xử lý liên hệ khách hàng])
        newsletter([Xem danh sách đăng ký bản tin])
        templates([Quản lý mẫu voucher])
        campaigns([Quản lý chiến dịch voucher])
        issue([Phát voucher thủ công / theo chiến dịch])
        revoke([Thu hồi voucher chưa sử dụng])
        audit([Tra cứu lịch sử voucher])
    end

    admin --> customers
    admin --> membership
    admin --> accountStatus
    admin --> reviews
    admin --> inquiries
    admin --> newsletter
    admin --> templates
    admin --> campaigns
    admin --> issue
    admin --> revoke
    admin --> audit
    membership -. "mở rộng" .-> customers
    accountStatus -. "mở rộng" .-> customers
    issue -. "mở rộng" .-> campaigns
    revoke -. "mở rộng" .-> audit
```

## 8. Phân tích hành vi và AI

```mermaid
flowchart LR
    admin([Quản trị viên])
    ai[[AI Service]]

    subgraph system[Hệ thống AURALIE – Phân tích và AI]
        dashboard([Xem dashboard tổng quan])
        analytics([Phân tích hành vi và phễu chuyển đổi])
        realtime([Theo dõi dữ liệu thời gian thực])
        journey([Xem hành trình khách hàng])
        forecast([Xem dự báo nhu cầu sản phẩm])
        lowStock([Phát hiện rủi ro sắp hết hàng])
        quality([Đánh giá chất lượng tư vấn AI])
        train([Huấn luyện mô hình])
        evaluate([Đánh giá mô hình])
        rollback([Rollback mô hình])
        aiAudit([Tra cứu audit AI])
    end

    admin --> dashboard
    admin --> analytics
    admin --> realtime
    admin --> journey
    admin --> forecast
    admin --> quality
    admin --> train
    admin --> evaluate
    admin --> rollback
    admin --> aiAudit
    lowStock -. "bao gồm" .-> forecast
    ai --> forecast
    ai --> quality
    ai --> train
    ai --> evaluate
```

## Tài liệu hình ảnh hiện có

- [Nhóm 1 – Khám phá sản phẩm](./UC_01_STOREFRONT_DISCOVERY.png)
- [Nhóm 2 – Giỏ hàng và thanh toán](./UC_02_CART_CHECKOUT.png)
- [Nhóm 3 – Tài khoản và tương tác](./UC_03_AUTH_INTERACTION.png)
- [Nhóm 4 – Hồ sơ và đơn hàng](./UC_04_PROFILE_ORDERS.png)
- [Nhóm 5 – Quản trị danh mục, sản phẩm và kho](./UC_05_ADMIN_CATALOG_INVENTORY.png) · [bản vector SVG](./UC_05_ADMIN_CATALOG_INVENTORY.svg)
- [Nhóm 6 – Quản trị đơn hàng, thanh toán và hoàn tiền](./UC_06_ADMIN_ORDERS_PAYMENTS.png) · [bản vector SVG](./UC_06_ADMIN_ORDERS_PAYMENTS.svg)
- [Nhóm 7 – Quản trị khách hàng, nội dung và marketing](./UC_07_ADMIN_CUSTOMERS_MARKETING.png) · [bản vector SVG](./UC_07_ADMIN_CUSTOMERS_MARKETING.svg)
- [Nhóm 8 – Phân tích hành vi và AI](./UC_08_ADMIN_ANALYTICS_AI.png) · [bản vector SVG](./UC_08_ADMIN_ANALYTICS_AI.svg)
