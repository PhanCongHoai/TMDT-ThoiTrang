-- Migration: Việt hóa toàn bộ tên sản phẩm AURALIÈ Haute Couture
SET NOCOUNT ON;

UPDATE dbo.products SET name = CASE id
  -- Danh mục 1: Áo Vest & Blazer
  WHEN 1  THEN N'Bộ Vest May Đo Hai Hàng Khuy Cổ Điển'
  WHEN 2  THEN N'Bộ Blazer Đen Phối Boots Cổ Cao'
  WHEN 3  THEN N'Áo Tuxedo Nhung Cashmere Hoàng Gia'
  WHEN 4  THEN N'Áo Blazer Len Cừu Ý May Đo Thủ Công'
  WHEN 21 THEN N'Áo Blazer Lụa Satin Trắng Ngà Ve Nhọn'
  WHEN 22 THEN N'Bộ Suit Xanh Đêm Kẻ Sọc Mảnh'
  WHEN 23 THEN N'Áo Tuxedo Dạ Tiệc Nhung Đỏ Rượu Vang'
  WHEN 24 THEN N'Áo Blazer Hai Hàng Khuy Họa Tiết Răng Sói'
  WHEN 25 THEN N'Bộ Suit Len Nguyên Chất Xám Than'
  WHEN 26 THEN N'Áo Tuxedo Lụa Gấm Ngọc Lục Bảo'

  -- Danh mục 2: Váy & Đầm Dạ Hội
  WHEN 5  THEN N'Đầm Lụa Tơ Tằm Dáng Trench Tối Giản'
  WHEN 6  THEN N'Đầm Dạ Hội Nhung Ngọc Lục Bảo Auralia'
  WHEN 7  THEN N'Đầm Dạ Hội Lụa Satin Xanh Đêm'
  WHEN 8  THEN N'Đầm Cocktail Lụa Voan Dập Ly'
  WHEN 27 THEN N'Đầm Đuôi Cá Lụa Đỏ Son Hoàng Gia'
  WHEN 28 THEN N'Đầm Dập Ly Đính Pha Lê Màu Champagne'
  WHEN 29 THEN N'Đầm Lệch Vai Lụa Crepe Đen Huyền Bí'
  WHEN 30 THEN N'Đầm Trễ Vai Dạ Hội Xanh Sapphire'
  WHEN 31 THEN N'Đầm Lụa Hở Lưng Trắng Ngọc Trai'
  WHEN 32 THEN N'Đầm Xếp Ly Ánh Kim Vàng Hồng'

  -- Danh mục 3: Áo Khoác Thu Đông
  WHEN 9  THEN N'Áo Len Cashmere Dáng Rộng Cao Cấp'
  WHEN 10 THEN N'Áo Khoác Dạ Ngắn May Đo Xanh Đêm'
  WHEN 11 THEN N'Áo Măng Tô Cashmere Dáng Dài Alpine'
  WHEN 12 THEN N'Áo Khoác Dạ Lông Cừu Hai Mặt Dáng Dài'
  WHEN 33 THEN N'Áo Khoác Dạ Đai Eo Màu Nâu Camel'
  WHEN 34 THEN N'Áo Choàng Len Cashmere Cổ Lọ Màu Yến Mạch'
  WHEN 35 THEN N'Áo Khoác Da Lót Lông Cừu Đen Biker'
  WHEN 36 THEN N'Áo Măng Tô Dạ Họa Tiết Răng Sói'
  WHEN 37 THEN N'Áo Khoác Phao Lông Vũ Chần Bông Đơn Sắc'
  WHEN 38 THEN N'Áo Khoác Dạ Ngắn Hai Hàng Khuy Trắng Ngà'

  -- Danh mục 4: Túi Xách Da Cao Cấp
  WHEN 13 THEN N'Túi Xách Da Bò Thuộc Nâu Di Sản'
  WHEN 14 THEN N'Túi Tote Da Đà Điểu Họa Tiết Monogram'
  WHEN 15 THEN N'Túi Đeo Chéo Nắp Gập Mini Auralia'
  WHEN 16 THEN N'Ví Cầm Tay Dự Tiệc Vân Da Cá Sấu'
  WHEN 39 THEN N'Túi Xách Kelly Vân Cá Sấu Đỏ Rượu Vang'
  WHEN 40 THEN N'Túi Nắp Gập Da Cừu Chần Bông Đen Tuyền'
  WHEN 41 THEN N'Túi Tote Da Bê Hạt Mịn Màu Xám Nâu'
  WHEN 42 THEN N'Ví Dự Tiệc Nhung Ngọc Lục Bảo Đính Đá'
  WHEN 43 THEN N'Túi Đeo Vai Dáng Yên Ngựa Da Nâu Caramel'
  WHEN 44 THEN N'Túi Kẹp Nách Vân Thằn Lằn Trắng Ngà'
  WHEN 51 THEN N'Túi Tote Da Trăn Monogram (Bản Thử Nghiệm)'

  -- Danh mục 5: Giày & Phụ Kiện
  WHEN 17 THEN N'Giày Boots Da Bò Khóa Vàng 18K Hoàng Gia'
  WHEN 18 THEN N'Giày Lười Loafer Da Bê Ý Thủ Công'
  WHEN 19 THEN N'Nhẫn Cài Khăn Lụa Mạ Vàng 18K'
  WHEN 20 THEN N'Giày Cao Gót Mũi Nhọn Da Bê Cổ Điển'
  WHEN 45 THEN N'Giày Cao Gót Lụa Satin Đính Pha Lê'
  WHEN 46 THEN N'Giày Chelsea Boots Da Bê Nâu Cognac'
  WHEN 47 THEN N'Khăn Choàng Lụa Tơ Tằm Monogram Vàng 24K'
  WHEN 48 THEN N'Giày Boots Da Lộn Cổ Cao Đen Tuyền'
  WHEN 49 THEN N'Cặp Khuy Măng Sét Chế Tác Mạ Vàng 18K'
  WHEN 50 THEN N'Giày Sandal Quai Mảnh Da Bóng Đỏ Đô'
  ELSE name
END
WHERE id IN (
  1,2,3,4,21,22,23,24,25,26,
  5,6,7,8,27,28,29,30,31,32,
  9,10,11,12,33,34,35,36,37,38,
  13,14,15,16,39,40,41,42,43,44,51,
  17,18,19,20,45,46,47,48,49,50
);
GO
